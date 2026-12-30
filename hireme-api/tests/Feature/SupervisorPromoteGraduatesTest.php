<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\GraduateProfile;
use App\Models\OjtPullOutRequest;
use App\Models\OjtRecord;
use App\Models\StudentEducation;
use App\Models\StudentEvaluation;
use App\Models\StudentExperience;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\SupervisorProfile;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SupervisorPromoteGraduatesTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (
            DB::connection()->getDriverName() !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
        ) {
            $this->markTestSkipped('SupervisorPromoteGraduatesTest requires isolated SQLite :memory:.');
        }

        $this->rebuildTestSchema();
    }

    private function rebuildTestSchema(): void
    {
        $tables = [
            'student_education',
            'student_experiences',
            'app_notifications',
            'graduate_profiles',
            'student_ojt_requirements',
            'ojt_emergency_requests',
            'ojt_schedule_requests',
            'supervisor_hour_logs',
            'student_ojt_interests',
            'ojt_postings',
            'ojt_pull_out_requests',
            'student_evaluations',
            'time_logs',
            'ojt_records',
            'supervisor_profiles',
            'student_profiles',
            'company_profiles',
            'users',
        ];

        foreach ($tables as $t) {
            Schema::dropIfExists($t);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->boolean('onboarding_completed')->default(true);
            $table->string('avatar_url')->nullable();
            $table->timestamps();
        });

        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->timestamps();
        });

        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('position')->nullable();
            $table->timestamps();
        });

        Schema::create('student_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('campus')->nullable();
            $table->string('program')->nullable();
            $table->string('year_level')->nullable();
            $table->string('student_id')->nullable();
            $table->string('section')->nullable();
            $table->string('batch')->nullable();
            $table->string('phone')->nullable();
            $table->string('requirements_drive_url')->nullable();
            $table->string('registration_source')->default('admin');
            $table->string('status')->default('active_ojt');
            $table->timestamps();
        });

        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name');
            $table->string('supervisor_name')->nullable();
            $table->string('location')->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->unsignedInteger('required_hours')->default(600);
            $table->unsignedInteger('company_required_hours')->default(500);
            $table->unsignedInteger('supervisor_required_hours')->default(100);
            $table->decimal('completed_hours', 8, 2)->default(0);
            $table->decimal('company_hours', 8, 2)->default(0);
            $table->decimal('supervisor_hours', 8, 2)->default(0);
            $table->text('company_instructions')->nullable();
            $table->json('schedule_days')->nullable();
            $table->string('shift_start')->nullable();
            $table->string('shift_end')->nullable();
            $table->string('lunch_start')->nullable();
            $table->string('lunch_end')->nullable();
            $table->boolean('has_lunch_break')->default(true);
            $table->decimal('daily_hours', 5, 2)->nullable();
            $table->decimal('weekly_hours', 5, 2)->nullable();
            $table->boolean('allow_overtime')->default(false);
            $table->decimal('max_overtime_hours', 5, 2)->nullable();
            $table->date('estimated_end_date')->nullable();
            $table->timestamp('schedule_confirmed_at')->nullable();
            $table->string('status')->default('active');
            $table->timestamps();
        });

        Schema::create('time_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->unsignedBigInteger('ojt_record_id')->nullable();
            $table->date('log_date')->nullable();
            $table->decimal('hours_rendered', 5, 2)->default(0);
            $table->decimal('hours_credited', 5, 2)->default(0);
            $table->string('status')->default('approved');
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });

        Schema::create('student_evaluations', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('template_id')->default(1);
            $table->string('term', 20)->default('monthly');
            $table->string('month_label', 100)->nullable();
            $table->foreignId('student_user_id');
            $table->foreignId('company_user_id');
            $table->unsignedBigInteger('ojt_record_id')->nullable();
            $table->string('status', 30)->default('pending');
            $table->boolean('is_waived')->default(false);
            $table->decimal('overall_score', 5, 2)->nullable();
            $table->string('recommendation', 100)->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('status', 40)->default('pending_supervisor');
            $table->decimal('credited_hours', 8, 2)->nullable();
            $table->timestamps();
        });

        Schema::create('ojt_emergency_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('coordinator_status')->default('pending');
            $table->timestamps();
        });

        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('title');
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
            $table->string('duration')->default('600 hours');
            $table->timestamps();
        });

        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->unsignedBigInteger('ojt_posting_id')->default(1);
            $table->string('status')->default('interested');
            $table->timestamps();
        });

        Schema::create('student_ojt_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('title')->nullable();
            $table->string('status')->default('verified');
            $table->string('drive_url')->nullable();
            $table->text('supervisor_remarks')->nullable();
            $table->date('due_date')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('verified_at')->nullable();
            $table->json('items')->nullable();
            $table->timestamps();
        });

        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('student_id', 50)->nullable();
            $table->string('year_graduated')->nullable();
            $table->string('campus')->nullable();
            $table->string('course')->nullable();
            $table->string('section')->nullable();
            $table->string('employment_status')->nullable();
            $table->string('registration_source', 20)->default('admin');
            $table->string('approval_status', 20)->default('approved');
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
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

        Schema::create('student_experiences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('role');
            $table->string('company');
            $table->string('location')->nullable();
            $table->string('type')->default('OJT');
            $table->string('period_start')->nullable();
            $table->string('period_end')->nullable();
            $table->text('description')->nullable();
            $table->json('skills')->nullable();
            $table->boolean('is_current')->default(false);
            $table->boolean('is_it_related')->default(false);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('student_education', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('school');
            $table->string('degree');
            $table->string('year_start')->nullable();
            $table->string('year_end')->nullable();
            $table->boolean('is_current')->default(false);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });
    }

    private function createSupervisor(string $course = 'Bachelor of Science in Information Technology', string $campus = 'Alijis Campus'): User
    {
        $sup = User::create([
            'name'  => 'Prof. Coordinator',
            'email' => 'coord@chmsu.edu.ph',
            'role'  => 'supervisor',
        ]);
        SupervisorProfile::create([
            'user_id' => $sup->id,
            'course'  => $course,
            'campus'  => $campus,
        ]);
        return $sup;
    }

    private function createStudent(
        string $name,
        string $email,
        string $program,
        ?string $campus,
        float $hours,
        ?string $evalStatus,
        float $accreditedHours = 0
    ): User {
        $student = User::create(['name' => $name, 'email' => $email, 'role' => 'student']);
        StudentProfile::create([
            'user_id'    => $student->id,
            'program'    => $program,
            'campus'     => $campus,
            'year_level' => '4th Year',
            'student_id' => 'CHMSU-' . $student->id,
            'section'    => 'A',
            'batch'      => '2026-2027',
            'status'     => 'active_ojt',
        ]);
        $ojt = OjtRecord::create([
            'user_id'         => $student->id,
            'company_name'    => 'Partner Tech Inc.',
            'location'        => 'Bacolod City',
            'start_date'      => '2026-06-01',
            'required_hours'  => 600,
            'completed_hours' => $hours,
            'company_hours'   => min(500, $hours),
            'status'          => 'active',
        ]);
        StudentOjtInterest::create([
            'student_user_id' => $student->id,
            'ojt_posting_id'  => 1,
            'status'          => 'ojt_started',
        ]);
        if ($accreditedHours > 0) {
            OjtPullOutRequest::create([
                'student_user_id' => $student->id,
                'status'          => 'approved',
                'credited_hours'  => $accreditedHours,
            ]);
        }
        if ($evalStatus !== null) {
            StudentEvaluation::create([
                'template_id'     => 1,
                'term'            => 'monthly',
                'month_label'     => 'December 2026',
                'student_user_id' => $student->id,
                'company_user_id' => 999,
                'ojt_record_id'   => $ojt->id,
                'status'          => $evalStatus,
                'overall_score'   => $evalStatus === 'submitted' ? 4.80 : null,
                'submitted_at'    => $evalStatus === 'submitted' ? now() : null,
            ]);
        }
        StudentEducation::create([
            'user_id'    => $student->id,
            'school'     => 'CHMSU',
            'degree'     => $program,
            'year_start' => '2023',
            'is_current' => true,
        ]);
        return $student;
    }

    public function test_coordinator_can_promote_eligible_in_scope_student_and_notifies_admin(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@chmsu.edu.ph', 'role' => 'admin']);
        $sup = $this->createSupervisor();
        $student = $this->createStudent(
            'Elena Reyes',
            'elena@chmsu.edu.ph',
            'Bachelor of Science in Information Technology',
            'Alijis Campus',
            600,
            'submitted'
        );

        Sanctum::actingAs($sup);

        // Verify trainees endpoint exposes readiness metadata
        $traineesRes = $this->getJson('/api/supervisor/trainees')->assertOk();
        $row = collect($traineesRes->json('data'))->firstWhere('id', $student->id);
        $this->assertNotNull($row);
        $this->assertTrue($row['can_promote']);
        $this->assertSame('submitted', $row['evaluation_status']);
        $this->assertEquals(4.8, $row['evaluation_score']);
        $this->assertSame(1, $row['submitted_eval_count']);
        $this->assertSame('December 2026', $row['latest_eval_label']);

        // Promote student
        $res = $this->postJson('/api/supervisor/students/promote-graduates', [
            'student_ids' => [$student->id],
            'batch'       => '2026-2027',
        ]);

        $res->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('promoted_count', 1);

        $this->assertSame('graduate', $student->fresh()->role);
        $this->assertSame('alumni', $student->studentProfile->fresh()->status);
        $this->assertSame('Graduated', $student->studentProfile->fresh()->year_level);
        $this->assertSame('completed', $student->ojtRecord->fresh()->status);
        $this->assertDatabaseHas('student_ojt_interests', ['student_user_id' => $student->id, 'status' => 'completed']);

        $gp = GraduateProfile::where('user_id', $student->id)->first();
        $this->assertNotNull($gp);
        $this->assertSame('coordinator', $gp->registration_source);
        $this->assertSame($sup->id, $gp->approved_by);

        $this->assertTrue(AppNotification::where('user_id', $student->id)->where('type', 'graduation_promotion')->exists());
        $this->assertTrue(AppNotification::where('user_id', $admin->id)->where('type', 'coordinator_promoted_graduates')->exists());
        $this->assertTrue(StudentExperience::where('user_id', $student->id)->where('company', 'Partner Tech Inc.')->exists());
        $this->assertFalse(StudentEducation::where('user_id', $student->id)->first()->is_current);
    }

    public function test_scope_role_and_dual_gate_guards_are_enforced(): void
    {
        $admin = User::create(['name' => 'Admin', 'email' => 'admin2@chmsu.edu.ph', 'role' => 'admin']);
        $company = User::create(['name' => 'Comp', 'email' => 'comp@test.ph', 'role' => 'company']);
        $sup = $this->createSupervisor('Bachelor of Science in Information Technology', 'Alijis Campus');

        $otherCourse = $this->createStudent('Other Course', 'oc@chmsu.edu.ph', 'Bachelor of Science in Accountancy', 'Alijis Campus', 600, 'submitted');
        $otherCampus = $this->createStudent('Other Campus', 'oca@chmsu.edu.ph', 'Bachelor of Science in Information Technology', 'Talisay Campus', 600, 'submitted');
        $nullCampus  = $this->createStudent('Null Campus', 'nc@chmsu.edu.ph', 'Bachelor of Science in Information Technology', null, 600, 'submitted');
        $lowHours    = $this->createStudent('Low Hours', 'lh@chmsu.edu.ph', 'Bachelor of Science in Information Technology', 'Alijis Campus', 450, 'submitted');
        $pendingEval = $this->createStudent('Pending Eval', 'pe@chmsu.edu.ph', 'Bachelor of Science in Information Technology', 'Alijis Campus', 600, 'pending');
        $noEval      = $this->createStudent('No Eval', 'ne@chmsu.edu.ph', 'Bachelor of Science in Information Technology', 'Alijis Campus', 600, null);
        $accreditedOk = $this->createStudent('Accredited OK', 'ac@chmsu.edu.ph', 'Bachelor of Science in Information Technology', 'Alijis Campus', 400, 'submitted', 200);

        // Non-supervisor roles blocked by role:supervisor middleware
        foreach ([$admin, $company, $lowHours] as $nonSup) {
            Sanctum::actingAs($nonSup);
            $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$lowHours->id]])
                ->assertStatus(403);
        }

        Sanctum::actingAs($sup);

        // Out-of-scope students return 403
        $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$otherCourse->id]])->assertStatus(403);
        $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$otherCampus->id]])->assertStatus(403);
        $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$nullCampus->id]])->assertStatus(403);

        // Ineligible students return 422
        $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$lowHours->id]])->assertStatus(422);
        $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$pendingEval->id]])->assertStatus(422);
        $this->postJson('/api/supervisor/students/promote-graduates', ['student_ids' => [$noEval->id]])->assertStatus(422);

        // Mixed batch promotes only accreditedOk (400 + 200 accredited = 600h)
        $mixed = $this->postJson('/api/supervisor/students/promote-graduates', [
            'student_ids' => [$accreditedOk->id, $otherCourse->id, $lowHours->id],
        ])->assertOk()
          ->assertJsonPath('promoted_count', 1);

        $this->assertCount(1, $mixed->json('unauthorized'));
        $this->assertCount(1, $mixed->json('ineligible'));
        $this->assertSame('graduate', $accreditedOk->fresh()->role);

        // Re-promoting already graduated returns 422
        $this->postJson('/api/supervisor/students/promote-graduates', [
            'student_ids' => [$accreditedOk->id],
        ])->assertStatus(422);
    }
}
