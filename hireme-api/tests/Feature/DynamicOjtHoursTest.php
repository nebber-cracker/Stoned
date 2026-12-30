<?php

namespace Tests\Feature;

use App\Models\OjtEmergencyRequest;
use App\Models\OjtHourSetting;
use App\Models\OjtPosting;
use App\Models\OjtPullOutRequest;
use App\Models\OjtRecord;
use App\Models\StudentEvaluation;
use App\Models\StudentProfile;
use App\Models\SupervisorHourLog;
use App\Models\SupervisorProfile;
use App\Models\TimeLog;
use App\Models\User;
use App\Services\GraduatePromotionService;
use App\Services\OjtHourSettingsService;
use App\Services\OjtHoursService;
use App\Services\PlacementEligibilityService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DynamicOjtHoursTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        if (
            DB::connection()->getDriverName() !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
        ) {
            $this->markTestSkipped('Requires isolated SQLite :memory:.');
        }
        $this->buildSchema();
    }

    private function buildSchema(): void
    {
        foreach ([
            'app_notifications', 'student_evaluations', 'evaluation_templates',
            'supervisor_hour_logs', 'time_logs', 'ojt_emergency_requests', 'ojt_pull_out_requests',
            'ojt_records', 'student_ojt_interests', 'ojt_postings', 'ojt_hour_settings',
            'supervisor_profiles', 'graduate_profiles', 'student_profiles', 'users',
        ] as $t) {
            Schema::dropIfExists($t);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->boolean('onboarding_completed')->default(true);
            $table->timestamps();
        });
        Schema::create('student_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('student_id')->nullable();
            $table->string('program')->nullable();
            $table->string('campus')->nullable();
            $table->string('year_level')->nullable();
            $table->string('section')->nullable();
            $table->string('approval_status')->default('approved');
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->timestamps();
        });
        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('position')->nullable();
            $table->string('campus')->nullable();
            $table->timestamps();
        });
        Schema::create('ojt_hour_settings', function (Blueprint $table) {
            $table->id();
            $table->string('scope', 20)->default('global');
            $table->string('scope_key', 380)->unique();
            $table->string('course', 255)->nullable();
            $table->string('campus', 100)->nullable();
            $table->unsignedInteger('company_required_hours')->default(500);
            $table->unsignedInteger('supervisor_required_hours')->default(100);
            $table->unsignedInteger('total_required_hours')->default(600);
            $table->foreignId('updated_by_user_id')->nullable();
            $table->text('change_reason')->nullable();
            $table->timestamps();
        });
        DB::table('ojt_hour_settings')->insert([
            'scope' => 'global', 'scope_key' => 'global', 'company_required_hours' => 500,
            'supervisor_required_hours' => 100, 'total_required_hours' => 600,
            'created_at' => now(), 'updated_at' => now(),
        ]);

        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('title');
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
            $table->string('duration')->default('600 hours');
            $table->json('preferred_courses')->nullable();
            $table->integer('slots_total')->default(2);
            $table->integer('slots_remaining')->default(2);
            $table->string('status')->default('open');
            $table->timestamps();
        });
        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_posting_id');
            $table->string('status')->default('ojt_started');
            $table->timestamps();
        });
        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
            $table->date('start_date')->nullable();
            $table->unsignedInteger('required_hours')->default(600);
            $table->unsignedInteger('company_required_hours')->default(500);
            $table->unsignedInteger('supervisor_required_hours')->default(100);
            $table->decimal('completed_hours', 6, 2)->default(0);
            $table->decimal('company_hours', 6, 2)->default(0);
            $table->decimal('supervisor_hours', 6, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->decimal('credited_hours', 6, 2)->default(0);
            $table->decimal('required_hours_snapshot', 6, 2)->default(600);
            $table->string('status')->default('approved');
            $table->timestamps();
        });
        Schema::create('ojt_emergency_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->decimal('required_hours_snapshot', 6, 2)->default(600);
            $table->string('type')->default('medical_leave');
            $table->string('coordinator_status')->default('approved');
            $table->timestamps();
        });
        Schema::create('time_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->date('log_date');
            $table->decimal('hours_rendered', 5, 2)->default(0);
            $table->decimal('hours_credited', 5, 2)->default(0);
            $table->string('approval_status')->default('approved');
            $table->string('status')->default('approved');
            $table->decimal('time_in_lat', 10, 7)->nullable();
            $table->decimal('time_in_lon', 10, 7)->nullable();
            $table->decimal('time_out_lat', 10, 7)->nullable();
            $table->decimal('time_out_lon', 10, 7)->nullable();
            $table->timestamps();
        });
        Schema::create('supervisor_hour_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->foreignId('supervisor_user_id')->nullable();
            $table->string('batch_id')->nullable();
            $table->string('title')->nullable();
            $table->text('reason');
            $table->date('activity_date');
            $table->decimal('hours', 5, 2);
            $table->decimal('base_hours', 5, 2)->nullable();
            $table->boolean('is_double_hours')->default(false);
            $table->foreignId('edited_by_user_id')->nullable();
            $table->timestamp('edited_at')->nullable();
            $table->foreignId('deleted_by_user_id')->nullable();
            $table->softDeletes();
            $table->timestamps();
        });
        Schema::create('evaluation_templates', function (Blueprint $table) {
            $table->id();
            $table->string('title')->default('Monthly Eval');
            $table->string('term')->default('monthly');
            $table->timestamps();
        });
        Schema::create('student_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('template_id')->nullable();
            $table->foreignId('student_user_id');
            $table->foreignId('company_user_id')->nullable();
            $table->string('term')->default('monthly');
            $table->string('month_label')->nullable();
            $table->string('status')->default('submitted');
            $table->decimal('overall_score', 4, 2)->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('type');
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });
    }

    private function makeStudent(string $name, string $email, string $program, string $campus, array $recOverrides = []): User
    {
        $u = User::create(['name' => $name, 'email' => $email, 'role' => 'student']);
        StudentProfile::create([
            'user_id' => $u->id, 'program' => $program, 'campus' => $campus,
            'year_level' => '4th Year', 'approval_status' => 'approved', 'status' => 'active',
        ]);
        OjtRecord::create(array_merge([
            'user_id' => $u->id, 'company_name' => 'Acme', 'required_hours' => 600,
            'company_required_hours' => 500, 'supervisor_required_hours' => 100,
            'completed_hours' => 0, 'company_hours' => 0, 'supervisor_hours' => 0, 'status' => 'active',
        ], $recOverrides));
        return $u;
    }

    public function test_admin_lowering_hours_preserves_overcap_keeps_active_unlocks_promotion_and_freezes_alumni_and_snapshots(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@test.ph', 'role' => 'admin']);
        $bsit = 'Bachelor of Science in Information Technology';

        // Student with 540h already logged (480h company + 60h coordinator) + 1 submitted monthly eval
        $over = $this->makeStudent('Over Cap', 'over@test.ph', $bsit, 'Alijis Campus', [
            'company_hours' => 480, 'supervisor_hours' => 60, 'completed_hours' => 540,
        ]);
        StudentEvaluation::create(['student_user_id' => $over->id, 'term' => 'monthly', 'status' => 'submitted', 'overall_score' => 4.5, 'submitted_at' => now()]);
        SupervisorHourLog::create([
            'student_user_id' => $over->id, 'ojt_record_id' => $over->ojtRecord->id,
            'reason' => 'Old seminar', 'activity_date' => now()->toDateString(), 'hours' => 60,
        ]);

        // Student with 200h accredited pull-out hours -> snapshot must stay frozen at 600!
        $acc = $this->makeStudent('Accredited', 'acc@test.ph', $bsit, 'Alijis Campus', [
            'required_hours' => 400, 'company_required_hours' => 300, 'supervisor_required_hours' => 100,
            'company_hours' => 100, 'supervisor_hours' => 0, 'completed_hours' => 100,
        ]);
        $po = OjtPullOutRequest::create([
            'student_user_id' => $acc->id, 'ojt_record_id' => $acc->ojtRecord->id,
            'credited_hours' => 200, 'required_hours_snapshot' => 600, 'status' => 'approved',
        ]);
        $em = OjtEmergencyRequest::create([
            'student_user_id' => $acc->id, 'ojt_record_id' => $acc->ojtRecord->id,
            'required_hours_snapshot' => 600,
        ]);

        // Already-graduated alumnus -> must NEVER be modified!
        $alum = User::create(['name' => 'Alum', 'email' => 'alum@test.ph', 'role' => 'graduate']);
        DB::table('graduate_profiles')->insert(['user_id' => $alum->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);
        $alumRec = OjtRecord::create([
            'user_id' => $alum->id, 'required_hours' => 600, 'company_required_hours' => 500,
            'supervisor_required_hours' => 100, 'completed_hours' => 600, 'status' => 'completed',
        ]);

        Sanctum::actingAs($admin);

        // Preview lowering global to 400 company + 100 coordinator = 500 total
        $prev = $this->postJson('/api/admin/ojt-hour-settings/preview', [
            'scope' => 'global', 'company_required_hours' => 400, 'supervisor_required_hours' => 100, 'apply_to_existing' => true,
        ])->assertOk()->json('data');
        $this->assertSame(2, $prev['affected_active_records']);
        $this->assertSame(1, $prev['newly_eligible_count']);
        $this->assertSame(1, $prev['over_cap_count']);
        $this->assertSame(1, $prev['excluded_alumni_count']);

        // Apply
        $this->putJson('/api/admin/ojt-hour-settings', [
            'scope' => 'global', 'company_required_hours' => 400, 'supervisor_required_hours' => 100,
            'apply_to_existing' => true, 'change_reason' => 'Revised curriculum memo 2026',
        ])->assertOk();

        // Over-cap student keeps true 540h (480 + 60), progress capped at 100%, status STAYS active, promotion UNLOCKED!
        $overRec = $over->ojtRecord->fresh();
        $this->assertSame(500, $overRec->required_hours);
        $this->assertSame(400, $overRec->company_required_hours);
        $this->assertSame(540.0, (float) $overRec->completed_hours);
        $this->assertSame(480.0, (float) $overRec->company_hours);
        $this->assertSame(60.0, (float) $overRec->supervisor_hours);
        $this->assertSame('active', $overRec->status);
        $this->assertSame(100, $overRec->progress_percent);
        $this->assertTrue(GraduatePromotionService::evaluateEligibility($over->fresh())['eligible']);

        // Accredited student gets 500 - 200 = 300 required (200 comp + 100 sup); snapshots stay 600!
        // With only 100h logged (+ 200h accredited = 300h total < 500h target), MUST NOT be eligible yet!
        $accRec = $acc->ojtRecord->fresh();
        $this->assertSame(300, $accRec->required_hours);
        $this->assertSame(200, $accRec->company_required_hours);
        $this->assertSame(100, $accRec->supervisor_required_hours);
        $this->assertSame(600.0, (float) $po->fresh()->required_hours_snapshot);
        $this->assertSame(600.0, (float) $em->fresh()->required_hours_snapshot);
        $this->assertFalse(GraduatePromotionService::evaluateEligibility($acc->fresh())['eligible']);

        // Alumni completely untouched!
        $this->assertSame(600, $alumRec->fresh()->required_hours);
        $this->assertSame('completed', $alumRec->fresh()->status);

        // New time log for already-over-cap student credits 0 additional hours without shrinking 480h!
        $log = TimeLog::create([
            'user_id' => $over->id, 'ojt_record_id' => $overRec->id,
            'log_date' => now()->toDateString(), 'hours_rendered' => 8, 'hours_credited' => 0,
            'approval_status' => 'approved', 'status' => 'approved',
        ]);
        $delta = $log->syncCreditedHours($overRec);
        $this->assertSame(0.0, $delta);
        $this->assertSame(480.0, (float) $overRec->fresh()->company_hours);
        $this->assertSame(540.0, (float) $overRec->fresh()->completed_hours);
    }

    public function test_raising_hours_above_600_blocks_early_promotion_and_flags_conflicting_postings(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin2@test.ph', 'role' => 'admin']);
        $bsit = 'Bachelor of Science in Information Technology';
        $s = $this->makeStudent('SixFifty', 'sf@test.ph', $bsit, 'Alijis Campus', [
            'company_hours' => 550, 'supervisor_hours' => 100, 'completed_hours' => 650,
        ]);
        StudentEvaluation::create(['student_user_id' => $s->id, 'term' => 'monthly', 'status' => 'submitted', 'overall_score' => 4.2, 'submitted_at' => now()]);
        OjtPosting::create([
            'company_user_id' => $admin->id, 'title' => 'Old 600h Intern', 'company_name' => 'Old Co',
            'duration' => '600 hours', 'status' => 'open',
        ]);

        Sanctum::actingAs($admin);
        $prev = $this->postJson('/api/admin/ojt-hour-settings/preview', [
            'scope' => 'global', 'company_required_hours' => 600, 'supervisor_required_hours' => 100,
        ])->assertOk()->json('data');
        $this->assertSame(1, $prev['conflicting_postings_count']);

        $this->putJson('/api/admin/ojt-hour-settings', [
            'scope' => 'global', 'company_required_hours' => 600, 'supervisor_required_hours' => 100,
            'apply_to_existing' => true, 'change_reason' => 'Raised standard to 700h',
        ])->assertOk();

        // NO hardcoded >= 600 bypass: 650h < 700h MUST be ineligible!
        $eval = GraduatePromotionService::evaluateEligibility($s->fresh());
        $this->assertFalse($eval['eligible']);
        $this->assertSame(700, $eval['required_hours']);

        // Dynamic curriculum remaining hours is 700
        $this->assertEquals(700, PlacementEligibilityService::getRemainingCurriculumHours($s->id)['remaining']);
    }

    public function test_coordinator_scoped_strictly_to_own_program_and_campus_and_zero_supervisor_hours_works(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin3@test.ph', 'role' => 'admin']);
        $bsit = 'Bachelor of Science in Information Technology';
        $bscs = 'Bachelor of Science in Computer Science';

        $coord = User::create(['name' => 'IT Alijis Coord', 'email' => 'coord@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $coord->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);

        $sAlijisIt = $this->makeStudent('IT Alijis', 'ia@test.ph', $bsit, 'Alijis Campus');
        $sTalisayIt = $this->makeStudent('IT Talisay', 'it@test.ph', $bsit, 'Talisay Campus');
        $sAlijisCs = $this->makeStudent('CS Alijis', 'ca@test.ph', $bscs, 'Alijis Campus');

        // Coordinator CANNOT call admin global endpoint
        Sanctum::actingAs($coord);
        $this->putJson('/api/admin/ojt-hour-settings', [
            'scope' => 'global', 'company_required_hours' => 400, 'supervisor_required_hours' => 0, 'change_reason' => 'Sneaky try',
        ])->assertStatus(403);

        // Even if coordinator tries passing another course/campus, controller ignores it and locks to BSIT + Alijis Campus!
        $this->putJson('/api/supervisor/ojt-hour-settings', [
            'course' => $bscs, 'campus' => 'Talisay Campus',
            'company_required_hours' => 500, 'supervisor_required_hours' => 0,
            'apply_to_existing' => true, 'change_reason' => 'Single-pool Alijis IT cohort',
        ])->assertOk();

        $this->assertSame(500, $sAlijisIt->ojtRecord->fresh()->required_hours);
        $this->assertSame(0, $sAlijisIt->ojtRecord->fresh()->supervisor_required_hours);
        $this->assertSame(600, $sTalisayIt->ojtRecord->fresh()->required_hours);
        $this->assertSame(600, $sAlijisCs->ojtRecord->fresh()->required_hours);

        // supervisor_required_hours = 0 does NOT fall back to 100!
        $svc = new OjtHoursService();
        $summary = $svc->getStudentSummary($sAlijisIt->fresh());
        $this->assertSame(0, $summary['supervisor_required_hours']);
        $addRes = $svc->addSingle($coord, $sAlijisIt->fresh(), ['hours' => 2, 'reason' => 'Seminar']);
        $this->assertFalse($addRes['success']);

        // Admin later changes global to 650 -> BSIT Alijis override stays 500!
        Sanctum::actingAs($admin);
        $prevG = $this->postJson('/api/admin/ojt-hour-settings/preview', [
            'scope' => 'global', 'company_required_hours' => 550, 'supervisor_required_hours' => 100,
        ])->assertOk()->json('data');
        $this->assertSame(1, $prevG['excluded_override_count']);

        $this->putJson('/api/admin/ojt-hour-settings', [
            'scope' => 'global', 'company_required_hours' => 550, 'supervisor_required_hours' => 100,
            'apply_to_existing' => true, 'change_reason' => 'Global bump',
        ])->assertOk();
        $this->assertSame(500, $sAlijisIt->ojtRecord->fresh()->required_hours);
        $this->assertSame(650, $sTalisayIt->ojtRecord->fresh()->required_hours);
        $this->assertSame(650, $sAlijisCs->ojtRecord->fresh()->required_hours);

        // Coordinator resets override -> inherits global 650!
        Sanctum::actingAs($coord);
        $this->deleteJson('/api/supervisor/ojt-hour-settings')->assertOk();
        $this->assertSame(650, $sAlijisIt->ojtRecord->fresh()->required_hours);
        $this->assertSame(100, $sAlijisIt->ojtRecord->fresh()->supervisor_required_hours);
    }
}
