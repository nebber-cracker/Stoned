<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\CompanyProfile;
use App\Models\EvaluationQuestion;
use App\Models\EvaluationTemplate;
use App\Models\OjtPosting;
use App\Models\OjtRecord;
use App\Models\StudentEvaluation;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\SupervisorProfile;
use App\Models\TimeLog;
use App\Models\User;
use App\Services\GraduatePromotionService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class MonthlyEvaluationQaRegressionTest extends TestCase
{
    private User $admin;
    private User $supBsit;
    private User $company;
    private OjtPosting $posting;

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

        $this->admin = User::create(['name' => 'Admin', 'email' => 'admin.reg@chmsu.edu.ph', 'role' => 'admin']);
        $this->supBsit = User::create(['name' => 'BSIT Coord', 'email' => 'sup.reg@chmsu.edu.ph', 'role' => 'supervisor']);
        SupervisorProfile::create([
            'user_id' => $this->supBsit->id,
            'course'  => 'Bachelor of Science in Information Technology',
            'campus'  => 'Alijis Campus',
        ]);
        $this->company = User::create(['name' => 'Acme', 'email' => 'acme.reg@example.com', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $this->company->id, 'company_name' => 'Acme Inc.']);
        $this->posting = OjtPosting::create([
            'company_user_id' => $this->company->id,
            'company_name'    => 'Acme Inc.',
            'title'           => 'IT Intern',
            'department'      => 'Engineering',
        ]);
    }

    private function buildSchema(): void
    {
        foreach ([
            'student_skills', 'student_education', 'student_experiences', 'app_notifications',
            'graduate_profiles', 'student_ojt_requirements', 'student_evaluation_answers',
            'student_evaluations', 'evaluation_questions', 'evaluation_templates',
            'student_ojt_interests', 'ojt_postings', 'ojt_pull_out_requests', 'time_logs',
            'ojt_records', 'supervisor_profiles', 'student_profiles', 'company_profiles', 'users',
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
            $table->string('avatar')->nullable();
            $table->string('avatar_url')->nullable();
            $table->timestamps();
        });
        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('company_location')->nullable();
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
            $table->string('headline')->nullable();
            $table->string('portfolio_url')->nullable();
            $table->string('school')->nullable();
            $table->string('requirements_drive_url')->nullable();
            $table->string('approval_status')->default('approved');
            $table->string('registration_source')->default('admin');
            $table->string('rejection_reason')->nullable();
            $table->string('status')->default('active_ojt');
            $table->timestamps();
        });
        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('supervisor_name')->nullable();
            $table->string('supervisor_email')->nullable();
            $table->string('location')->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->unsignedInteger('required_hours')->default(600);
            $table->decimal('completed_hours', 8, 2)->default(0);
            $table->string('shift_start')->nullable();
            $table->string('shift_end')->nullable();
            $table->unsignedInteger('daily_hours')->default(8);
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('time_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->unsignedBigInteger('ojt_record_id')->nullable();
            $table->date('log_date')->nullable();
            $table->time('time_in')->nullable();
            $table->time('time_out')->nullable();
            $table->decimal('time_in_lat', 10, 7)->nullable();
            $table->decimal('time_in_lon', 10, 7)->nullable();
            $table->decimal('time_out_lat', 10, 7)->nullable();
            $table->decimal('time_out_lon', 10, 7)->nullable();
            $table->decimal('hours_rendered', 6, 2)->default(0);
            $table->string('description')->nullable();
            $table->string('status')->default('approved');
            $table->timestamps();
        });
        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('company_name')->nullable();
            $table->string('title')->nullable();
            $table->string('department')->nullable();
            $table->timestamps();
        });
        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->unsignedBigInteger('ojt_posting_id')->nullable();
            $table->string('status')->default('ojt_started');
            $table->timestamps();
        });
        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->unsignedBigInteger('ojt_interest_id')->nullable();
            $table->unsignedBigInteger('ojt_record_id')->nullable();
            $table->string('status')->default('pending');
            $table->decimal('credited_hours', 8, 2)->default(0);
            $table->decimal('hours_rendered_snapshot', 8, 2)->default(0);
            $table->decimal('required_hours_snapshot', 8, 2)->default(600);
            $table->timestamps();
        });
        Schema::create('student_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('name');
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique();
            $table->string('student_id')->nullable();
            $table->string('year_graduated')->nullable();
            $table->string('campus')->nullable();
            $table->string('course')->nullable();
            $table->string('section')->nullable();
            $table->string('employment_status')->nullable();
            $table->string('registration_source')->nullable();
            $table->string('approval_status')->nullable();
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamps();
        });
        Schema::create('student_ojt_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('title')->nullable();
            $table->string('status')->default('approved');
            $table->json('items')->nullable();
            $table->text('supervisor_remarks')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
        });
        Schema::create('student_experiences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('role')->nullable();
            $table->string('company')->nullable();
            $table->string('location')->nullable();
            $table->string('type')->nullable();
            $table->string('period_start')->nullable();
            $table->string('period_end')->nullable();
            $table->text('description')->nullable();
            $table->json('skills')->nullable();
            $table->boolean('is_current')->default(false);
            $table->boolean('is_it_related')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('student_education', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('school')->nullable();
            $table->string('degree')->nullable();
            $table->string('year_start')->nullable();
            $table->string('year_end')->nullable();
            $table->boolean('is_current')->default(true);
            $table->timestamps();
        });
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('type');
            $table->string('title');
            $table->text('message')->nullable();
            $table->json('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });

        (require base_path('database/migrations/2026_09_28_000001_create_ojt_evaluations_tables.php'))->up();
        (require base_path('database/migrations/2026_10_14_000002_add_term_and_waiver_to_evaluations_tables.php'))->up();
        (require base_path('database/migrations/2026_11_22_192500_add_month_fields_to_student_evaluations_table.php'))->up();
        (require base_path('database/migrations/2026_12_30_000001_default_evaluation_term_to_monthly.php'))->up();
    }

    private function makeStudent(string $name, float $hours = 600): array
    {
        $slug = strtolower(preg_replace('/[^a-z0-9]+/i', '.', $name));
        $user = User::create(['name' => $name, 'email' => "{$slug}@chmsu.edu.ph", 'role' => 'student']);
        StudentProfile::create([
            'user_id'         => $user->id,
            'campus'          => 'Alijis Campus',
            'program'         => 'Bachelor of Science in Information Technology',
            'year_level'      => '4th Year',
            'section'         => 'A',
            'status'          => 'active_ojt',
            'approval_status' => 'approved',
        ]);
        $ojt = OjtRecord::create([
            'user_id'         => $user->id,
            'company_name'    => 'Acme Inc.',
            'required_hours'  => 600,
            'completed_hours' => $hours,
            'status'          => 'active',
        ]);
        StudentOjtInterest::create([
            'student_user_id' => $user->id,
            'ojt_posting_id'  => $this->posting->id,
            'status'          => 'ojt_started',
        ]);
        return [$user, $ojt];
    }

    public function test_accredited_and_timelog_hours_are_honored_everywhere_and_waive_is_retired(): void
    {
        $tpl = EvaluationTemplate::create(['title' => 'Monthly Qual', 'term' => 'monthly', 'is_active' => true]);
        $qId = EvaluationQuestion::create([
            'template_id' => $tpl->id, 'category' => 'Tech', 'question_text' => 'Quality',
            'question_type' => 'text', 'is_required' => true, 'sort_order' => 1,
        ])->id;

        // 1. 400 logged + 200 accredited = 600h, pending monthly eval
        [$accUser, $accOjt] = $this->makeStudent('Accredited Student', 400);
        DB::table('ojt_pull_out_requests')->insert([
            'student_user_id' => $accUser->id, 'status' => 'approved', 'credited_hours' => 200,
            'created_at' => now(), 'updated_at' => now(),
        ]);
        $accEval = StudentEvaluation::create([
            'template_id' => $tpl->id, 'term' => 'monthly', 'month_label' => 'December 2026',
            'student_user_id' => $accUser->id, 'company_user_id' => $this->company->id,
            'supervisor_user_id' => $this->supBsit->id, 'ojt_record_id' => $accOjt->id,
            'status' => 'pending',
        ]);

        // 2. 0 cached completed_hours + 600h approved time_logs
        [$logsUser] = $this->makeStudent('Logs Only Student', 0);
        TimeLog::create([
            'user_id' => $logsUser->id, 'hours_rendered' => 600, 'status' => 'approved',
            'log_date' => now()->toDateString(),
        ]);

        // 3. Ungraduated 600h student with 1 submitted (4.8) + 1 pending monthly -> MUST NOT appear in Archive!
        [$ungradUser] = $this->makeStudent('Active Ungraduated', 600);
        StudentEvaluation::create([
            'template_id' => $tpl->id, 'term' => 'monthly', 'month_label' => 'November 2026',
            'student_user_id' => $ungradUser->id, 'company_user_id' => $this->company->id,
            'status' => 'submitted', 'overall_score' => 4.80, 'submitted_at' => now()->subMonth(),
        ]);
        StudentEvaluation::create([
            'template_id' => $tpl->id, 'term' => 'monthly', 'month_label' => 'December 2026',
            'student_user_id' => $ungradUser->id, 'company_user_id' => $this->company->id,
            'status' => 'pending',
        ]);

        // Check retired waive endpoint returns 410 Gone for both endterm and monthly
        Sanctum::actingAs($this->supBsit);
        $this->postJson("/api/supervisor/evaluations/waive/{$accUser->id}", [
            'term' => 'endterm', 'waiver_reason' => 'Legacy',
        ])->assertStatus(410);
        $this->postJson("/api/supervisor/evaluations/waive/{$accUser->id}", [
            'term' => 'monthly', 'waiver_reason' => 'Legacy',
        ])->assertStatus(410);

        // Check EvaluationController::trainees() reports isHoursCompleted = true for 400+200 accredited student
        $evalTrainees = collect($this->getJson('/api/supervisor/evaluations/trainees')->assertOk()->json('data'))->keyBy('id');
        $this->assertTrue($evalTrainees[$accUser->id]['isHoursCompleted']);

        // Check Admin completed_600hrs filter includes BOTH 400+200 accredited AND 0-cached/600-timelogs students
        Sanctum::actingAs($this->admin);
        $compIds = collect($this->getJson('/api/admin/students?status=completed_600hrs&per_page=50')->assertOk()->json('data'))
            ->pluck('id')->all();
        $this->assertContains($accUser->id, $compIds);
        $this->assertContains($logsUser->id, $compIds);

        // Submit qualitative monthly evaluation for accredited student -> flips ojtRecord to 'completed' & notifies Admin
        Sanctum::actingAs($this->company);
        $this->postJson("/api/company/evaluations/{$accEval->id}/submit", [
            'evaluator_name'     => 'Lead',
            'evaluator_position' => 'Manager',
            'answers'            => [['question_id' => $qId, 'text_value' => 'Strong delivery']],
        ])->assertOk();

        $this->assertSame('completed', $accOjt->fresh()->status);
        $this->assertTrue(AppNotification::where('user_id', $this->admin->id)
            ->where('type', 'student_eligible_graduation')
            ->where('data->student_id', $accUser->id)
            ->exists());

        // Check Archive strictly excludes ungraduated active students (even at 600h!)
        Sanctum::actingAs($this->supBsit);
        $archBefore = collect($this->getJson('/api/supervisor/archive')->assertOk()->json('data'))->pluck('id')->all();
        $this->assertNotContains($ungradUser->id, $archBefore);
        $this->assertNotContains($accUser->id, $archBefore);

        // Promote qualitative-only accredited student -> now appears in Archive with null score & null cohort avg!
        Sanctum::actingAs($this->admin);
        $this->postJson('/api/admin/students/promote-graduates', ['student_ids' => [$accUser->id]])->assertOk();

        Sanctum::actingAs($this->supBsit);
        $archAfter = $this->getJson('/api/supervisor/archive')->assertOk();
        $archIds = collect($archAfter->json('data'))->pluck('id')->all();
        $this->assertContains($accUser->id, $archIds);
        $this->assertNotContains($ungradUser->id, $archIds);
        $this->assertNull($archAfter->json('kpis.avg_score'));
    }
}
