<?php

namespace Tests\Feature;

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
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BatchAttendanceAndEvaluationTest extends TestCase
{
    private User $companyUser;
    private User $otherCompanyUser;
    private User $supervisorUser;
    private User $studentUser;
    private OjtPosting $posting;
    private OjtRecord $ojtRecord;

    protected function setUp(): void
    {
        parent::setUp();

        if (
            DB::connection()->getDriverName() !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
        ) {
            $this->markTestSkipped('BatchAttendanceAndEvaluationTest requires isolated SQLite :memory:.');
        }

        $this->rebuildTestSchema();
        $this->seedFixtures();
    }

    private function rebuildTestSchema(): void
    {
        $tables = [
            'student_evaluation_answers',
            'student_evaluations',
            'evaluation_questions',
            'evaluation_templates',
            'app_notifications',
            'ojt_pull_out_requests',
            'supervisor_hour_logs',
            'time_logs',
            'ojt_records',
            'student_ojt_interests',
            'ojt_postings',
            'student_profiles',
            'graduate_profiles',
            'supervisor_profiles',
            'company_profiles',
            'users',
        ];

        foreach ($tables as $table) {
            Schema::dropIfExists($table);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->string('avatar_url')->nullable();
            $table->timestamps();
        });

        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('company_name')->nullable();
            $table->string('company_location')->nullable();
            $table->string('status')->default('Approved');
            $table->timestamps();
        });

        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->timestamps();
        });

        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('course')->nullable();
            $table->string('position')->nullable();
            $table->string('campus')->nullable();
            $table->timestamps();
        });

        Schema::create('student_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('student_id')->nullable();
            $table->string('program')->nullable();
            $table->string('year_level')->nullable();
            $table->string('section')->nullable();
            $table->string('status')->default('Active');
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });

        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->string('department')->nullable();
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
            $table->integer('slots_total')->default(5);
            $table->integer('slots_remaining')->default(5);
            $table->string('status')->default('open');
            $table->timestamps();
        });

        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('ojt_posting_id')->constrained('ojt_postings')->cascadeOnDelete();
            $table->string('status')->default('ojt_started');
            $table->unsignedBigInteger('endorsed_by')->nullable();
            $table->timestamps();
        });

        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
            $table->date('start_date')->nullable();
            $table->date('end_date')->nullable();
            $table->integer('required_hours')->default(600);
            $table->integer('company_required_hours')->default(500);
            $table->integer('supervisor_required_hours')->default(100);
            $table->decimal('company_hours', 8, 2)->default(0);
            $table->decimal('supervisor_hours', 8, 2)->default(0);
            $table->decimal('completed_hours', 8, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });

        Schema::create('time_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('ojt_record_id')->nullable()->constrained('ojt_records')->nullOnDelete();
            $table->date('log_date');
            $table->string('time_in')->nullable();
            $table->string('time_out')->nullable();
            $table->string('morning_in')->nullable();
            $table->string('morning_out')->nullable();
            $table->string('afternoon_in')->nullable();
            $table->string('afternoon_out')->nullable();
            $table->decimal('morning_hours', 8, 2)->default(0);
            $table->decimal('afternoon_hours', 8, 2)->default(0);
            $table->decimal('regular_hours', 8, 2)->default(0);
            $table->decimal('overtime_hours', 8, 2)->default(0);
            $table->decimal('hours_rendered', 8, 2)->default(0);
            $table->decimal('hours_credited', 8, 2)->default(0);
            $table->string('status')->default('valid');
            $table->string('location_validity')->default('Too Far');
            $table->decimal('distance_meters', 8, 2)->nullable();
            $table->boolean('has_geofence_exemption')->default(false);
            $table->string('approval_status')->default('pending_company');
            $table->boolean('is_timeout_ineligible')->default(false);
            $table->decimal('ineligible_hours_escrow', 8, 2)->default(0);
            $table->unsignedBigInteger('approved_by_user_id')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->string('overtime_status')->default('none');
            $table->text('overtime_reason')->nullable();
            $table->text('overtime_rejection_reason')->nullable();
            $table->timestamp('overtime_approved_at')->nullable();
            $table->unsignedBigInteger('overtime_approved_by')->nullable();
            $table->boolean('auto_morning_timeout')->default(false);
            $table->boolean('auto_afternoon_timeout')->default(false);
            $table->string('morning_validity')->nullable();
            $table->string('afternoon_validity')->nullable();
            $table->decimal('time_in_lat', 10, 7)->nullable();
            $table->decimal('time_in_lon', 10, 7)->nullable();
            $table->decimal('time_out_lat', 10, 7)->nullable();
            $table->decimal('time_out_lon', 10, 7)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->timestamps();
        });

        Schema::create('supervisor_hour_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('supervisor_user_id')->constrained('users')->cascadeOnDelete();
            $table->decimal('hours', 8, 2);
            $table->timestamps();
        });

        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->unsignedBigInteger('ojt_interest_id')->nullable();
            $table->unsignedBigInteger('ojt_record_id')->nullable();
            $table->string('status')->default('pending');
            $table->decimal('credited_hours', 8, 2)->default(0);
            $table->decimal('hours_rendered_snapshot', 8, 2)->default(0);
            $table->decimal('required_hours_snapshot', 8, 2)->default(600);
            $table->timestamps();
        });

        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type');
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamp('read_at')->nullable();
            $table->timestamps();
        });

        Schema::create('evaluation_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supervisor_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('program', 100)->nullable();
            $table->string('title', 255);
            $table->text('description')->nullable();
            $table->string('term', 20)->default('both');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('evaluation_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('template_id')->constrained('evaluation_templates')->cascadeOnDelete();
            $table->string('category', 100);
            $table->text('question_text');
            $table->string('question_type', 30)->default('rating');
            $table->json('options')->nullable();
            $table->integer('scale_min')->default(1);
            $table->integer('scale_max')->default(5);
            $table->boolean('is_required')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('student_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('template_id')->constrained('evaluation_templates')->cascadeOnDelete();
            $table->string('term', 20)->default('endterm');
            $table->string('month_label', 100)->nullable();
            $table->unsignedSmallInteger('evaluation_sequence')->default(1);
            $table->text('coordinator_notes')->nullable();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('company_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('supervisor_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('ojt_record_id')->nullable()->constrained('ojt_records')->nullOnDelete();
            $table->foreignId('ojt_posting_id')->nullable()->constrained('ojt_postings')->nullOnDelete();
            $table->string('status', 30)->default('pending');
            $table->boolean('is_waived')->default(false);
            $table->text('waiver_reason')->nullable();
            $table->decimal('weight', 4, 2)->default(1.00);
            $table->decimal('overall_score', 5, 2)->nullable();
            $table->text('general_feedback')->nullable();
            $table->string('recommendation', 255)->nullable();
            $table->string('evaluator_name', 255)->nullable();
            $table->string('evaluator_position', 255)->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('student_evaluation_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_evaluation_id')->constrained('student_evaluations')->cascadeOnDelete();
            $table->foreignId('evaluation_question_id')->constrained('evaluation_questions')->cascadeOnDelete();
            $table->integer('rating_value')->nullable();
            $table->text('text_value')->nullable();
            $table->timestamps();
        });
    }

    private function seedFixtures(): void
    {
        $this->companyUser = User::create([
            'name' => 'Acme Host Corp',
            'email' => 'acme@company.test',
            'role' => 'company',
        ]);
        CompanyProfile::create([
            'user_id' => $this->companyUser->id,
            'company_name' => 'Acme Host Corp',
            'company_location' => 'Bacolod City',
        ]);

        $this->otherCompanyUser = User::create([
            'name' => 'Other Corp',
            'email' => 'other@company.test',
            'role' => 'company',
        ]);
        CompanyProfile::create([
            'user_id' => $this->otherCompanyUser->id,
            'company_name' => 'Other Corp',
        ]);

        $this->supervisorUser = User::create([
            'name' => 'Coordinator Test',
            'email' => 'coord@chmsu.test',
            'role' => 'supervisor',
        ]);
        SupervisorProfile::create([
            'user_id' => $this->supervisorUser->id,
            'course' => 'Bachelor of Science in Information Technology',
        ]);

        $this->studentUser = User::create([
            'name' => 'Juan Dela Cruz',
            'email' => 'juan@chmsu.test',
            'role' => 'student',
        ]);
        StudentProfile::create([
            'user_id' => $this->studentUser->id,
            'student_id' => '2023-0001',
            'program' => 'Bachelor of Science in Information Technology',
            'year_level' => '4th Year',
            'section' => 'BSIT-4A',
        ]);

        $this->posting = OjtPosting::create([
            'company_user_id' => $this->companyUser->id,
            'title' => 'IT Support Intern',
            'department' => 'IT',
            'company_name' => 'Acme Host Corp',
            'location' => 'Bacolod City',
        ]);

        StudentOjtInterest::create([
            'student_user_id' => $this->studentUser->id,
            'ojt_posting_id' => $this->posting->id,
            'status' => 'ojt_started',
            'endorsed_by' => $this->supervisorUser->id,
        ]);

        $this->ojtRecord = OjtRecord::create([
            'user_id' => $this->studentUser->id,
            'company_name' => 'Acme Host Corp',
            'required_hours' => 600,
            'company_required_hours' => 500,
            'supervisor_required_hours' => 100,
            'completed_hours' => 0,
            'status' => 'active',
        ]);
    }

    public function test_company_can_batch_approve_attendance_and_overtime_and_rejects_unauthorized_logs(): void
    {
        $log1 = TimeLog::create([
            'user_id' => $this->studentUser->id,
            'ojt_record_id' => $this->ojtRecord->id,
            'log_date' => '2026-12-01',
            'morning_in' => '08:00:00',
            'morning_out' => '12:00:00',
            'afternoon_in' => '13:00:00',
            'afternoon_out' => '19:00:00',
            'regular_hours' => 8.00,
            'overtime_hours' => 2.00,
            'hours_rendered' => 10.00,
            'hours_credited' => 0.00,
            'status' => 'valid',
            'approval_status' => 'pending_company',
            'overtime_status' => 'pending',
            'has_geofence_exemption' => true,
        ]);

        $log2 = TimeLog::create([
            'user_id' => $this->studentUser->id,
            'ojt_record_id' => $this->ojtRecord->id,
            'log_date' => '2026-12-02',
            'morning_in' => '08:00:00',
            'morning_out' => '12:00:00',
            'afternoon_in' => '13:00:00',
            'afternoon_out' => '18:00:00',
            'regular_hours' => 8.00,
            'overtime_hours' => 1.00,
            'hours_rendered' => 9.00,
            'hours_credited' => 0.00,
            'status' => 'valid',
            'approval_status' => 'pending_company',
            'is_timeout_ineligible' => true,
            'ineligible_hours_escrow' => 8.00,
            'overtime_status' => 'pending',
        ]);

        Sanctum::actingAs($this->otherCompanyUser);
        $this->postJson('/api/company/ojt-trainees/attendance/batch-approve', [
            'log_ids' => [$log1->id, $log2->id],
        ])->assertStatus(403);

        Sanctum::actingAs($this->companyUser);

        // Overtime batch before regular attendance approval must fail as ineligible
        $this->postJson('/api/company/ojt-trainees/attendance/batch-approve-overtime', [
            'log_ids' => [$log1->id, $log2->id],
        ])->assertStatus(422);

        // Batch approve regular attendance
        $attRes = $this->postJson('/api/company/ojt-trainees/attendance/batch-approve', [
            'log_ids' => [$log1->id, $log2->id],
        ]);
        $attRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('approved_count', 2)
            ->assertJsonPath('total_delta_credited', 16);

        $this->assertEquals('approved', $log1->fresh()->approval_status);
        $this->assertFalse((bool) $log2->fresh()->is_timeout_ineligible);
        $this->assertEquals(16.0, (float) $this->ojtRecord->fresh()->completed_hours);

        // Batch approve overtime now that regular attendance is approved
        $otRes = $this->postJson('/api/company/ojt-trainees/attendance/batch-approve-overtime', [
            'log_ids' => [$log1->id, $log2->id],
        ]);
        $otRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('approved_count', 2)
            ->assertJsonPath('total_credited_delta', 3);

        $this->assertEquals('approved', $log1->fresh()->overtime_status);
        $this->assertEquals('approved', $log2->fresh()->overtime_status);
        $this->assertEquals(19.0, (float) $this->ojtRecord->fresh()->completed_hours);
    }

    public function test_coordinator_can_customize_monthly_evaluation_rejects_endterm_and_normalizes_scores(): void
    {
        Sanctum::actingAs($this->supervisorUser);

        // 1. Create custom monthly evaluation template
        $tplRes = $this->postJson('/api/supervisor/evaluations/templates', [
            'title' => 'BSIT Monthly Practicum Rubric',
            'description' => 'Monthly rubric for active trainees',
            'term' => 'monthly',
        ]);
        $tplRes->assertOk()->assertJsonPath('success', true);
        $templateId = $tplRes->json('data.id');

        // Add 1-10 rating, multiple choice, and required text feedback
        $q1 = $this->postJson("/api/supervisor/evaluations/templates/{$templateId}/questions", [
            'category' => 'Technical Competence',
            'question_text' => 'Technical execution quality',
            'question_type' => 'rating',
            'scale_min' => 1,
            'scale_max' => 10,
            'is_required' => true,
        ])->assertOk()->json('data.id');

        $q2 = $this->postJson("/api/supervisor/evaluations/templates/{$templateId}/questions", [
            'category' => 'Professionalism',
            'question_text' => 'Would you hire this trainee?',
            'question_type' => 'multiple_choice',
            'options' => ['Yes, immediately', 'Consider later', 'No'],
            'is_required' => true,
        ])->assertOk()->json('data.id');

        $q3 = $this->postJson("/api/supervisor/evaluations/templates/{$templateId}/questions", [
            'category' => 'Feedback',
            'question_text' => 'Specific feedback for the student',
            'question_type' => 'text',
            'is_required' => true,
        ])->assertOk()->json('data.id');

        // 2. Legacy final/endterm and midterm dispatches are strictly rejected
        $this->postJson("/api/supervisor/evaluations/send/{$this->studentUser->id}", [
            'template_id' => $templateId,
            'evaluation_type' => 'endterm',
        ])->assertStatus(422);

        $this->postJson("/api/supervisor/evaluations/send/{$this->studentUser->id}", [
            'template_id' => $templateId,
            'term' => 'midterm',
        ])->assertStatus(422);

        // 3. Complete required OJT hours (600/600) and send Monthly Evaluation cleanly
        $this->ojtRecord->update(['completed_hours' => 600, 'company_hours' => 500, 'supervisor_hours' => 100]);

        $sendRes = $this->postJson("/api/supervisor/evaluations/send/{$this->studentUser->id}", [
            'template_id' => $templateId,
            'evaluation_type' => 'monthly',
            'month_label' => 'December 2026',
            'coordinator_notes' => 'Monthly appraisal after completing 600 hours.',
        ]);
        $sendRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.term', 'monthly')
            ->assertJsonPath('data.month_label', 'December 2026');

        $evalId = $sendRes->json('data.id');

        // Duplicate pending monthly evaluation for the exact same month is blocked
        $this->postJson("/api/supervisor/evaluations/send/{$this->studentUser->id}", [
            'template_id' => $templateId,
            'month_label' => 'December 2026',
        ])->assertStatus(422);

        // 4. Company loads form and must satisfy required questions
        Sanctum::actingAs($this->companyUser);

        $this->postJson("/api/company/evaluations/{$evalId}/submit", [
            'evaluator_name' => 'Engr. Santos',
            'evaluator_position' => 'Engineering Lead',
            'answers' => [
                ['question_id' => $q1, 'rating_value' => 10, 'text_value' => null],
            ],
        ])->assertStatus(422);

        // 5. Submit complete custom evaluation (10/10 normalizes to 5.00/5.00)
        $submitRes = $this->postJson("/api/company/evaluations/{$evalId}/submit", [
            'evaluator_name' => 'Engr. Santos',
            'evaluator_position' => 'Engineering Lead',
            'recommendation' => 'Highly Recommended - Ready for immediate employment',
            'general_feedback' => 'Outstanding work ethic and fast learner.',
            'answers' => [
                ['question_id' => $q1, 'rating_value' => 10, 'text_value' => null],
                ['question_id' => $q2, 'rating_value' => null, 'text_value' => 'Yes, immediately'],
                ['question_id' => $q3, 'rating_value' => null, 'text_value' => 'Keep up the strong problem solving.'],
            ],
        ]);
        $submitRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.status', 'submitted');

        $this->assertEquals(5.0, (float) StudentEvaluation::find($evalId)->overall_score);
        $this->assertEquals('completed', $this->ojtRecord->fresh()->status);

        // 6. Coordinator trainees list no longer marks evaluated student as needing initial dispatch
        Sanctum::actingAs($this->supervisorUser);
        $traineesRes = $this->getJson('/api/supervisor/evaluations/trainees')->assertOk();
        $row = collect($traineesRes->json('data'))->firstWhere('id', $this->studentUser->id);
        $this->assertNotNull($row);
        $this->assertFalse($row['is_ready_for_eval']);
        $this->assertSame(1, $row['submitted_count']);

        // 7. Student sees evaluation cleared flag (without needing a legacy endterm row)
        Sanctum::actingAs($this->studentUser);
        $this->getJson('/api/student/evaluation')
            ->assertOk()
            ->assertJsonPath('data.is_evaluation_cleared', true)
            ->assertJsonPath('data.has_final_evaluation', false)
            ->assertJsonPath('data.running_average_score', 5);
    }

    public function test_individual_attendance_approval_and_qualitative_only_monthly_batch_dispatch(): void
    {
        $log = TimeLog::create([
            'user_id' => $this->studentUser->id,
            'ojt_record_id' => $this->ojtRecord->id,
            'log_date' => '2026-12-03',
            'morning_in' => '08:00:00',
            'morning_out' => '12:00:00',
            'afternoon_in' => '13:00:00',
            'afternoon_out' => '17:00:00',
            'regular_hours' => 8.00,
            'overtime_hours' => 0.00,
            'hours_rendered' => 8.00,
            'hours_credited' => 0.00,
            'status' => 'valid',
            'approval_status' => 'pending_company',
        ]);

        Sanctum::actingAs($this->companyUser);
        $this->postJson("/api/company/ojt-trainees/attendance/{$log->id}/approve")
            ->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('delta_credited', 8);

        $this->assertEquals(8.0, (float) $this->ojtRecord->fresh()->completed_hours);

        // Qualitative / MCQ-only monthly template + batch dispatch
        Sanctum::actingAs($this->supervisorUser);
        $tplRes = $this->postJson('/api/supervisor/evaluations/templates', [
            'title' => 'Qualitative Only Monthly Form',
            'term' => 'monthly',
        ])->assertOk();
        $tplId = $tplRes->json('data.id');

        $mcqId = $this->postJson("/api/supervisor/evaluations/templates/{$tplId}/questions", [
            'category' => 'Feedback',
            'question_text' => 'Readiness level',
            'question_type' => 'multiple_choice',
            'options' => ['Ready', 'Needs Coaching'],
            'is_required' => true,
        ])->assertOk()->json('data.id');

        // Batch endterm dispatch is strictly rejected
        $this->postJson('/api/supervisor/evaluations/send-batch', [
            'student_ids' => [$this->studentUser->id],
            'template_id' => $tplId,
            'evaluation_type' => 'endterm',
        ])->assertStatus(422);

        // Monthly batch dispatches cleanly even before 100% hours (no early-dispatch gate)
        $batchRes = $this->postJson('/api/supervisor/evaluations/send-batch', [
            'student_ids' => [$this->studentUser->id],
            'template_id' => $tplId,
            'evaluation_type' => 'monthly',
            'month_label' => 'November 2026',
        ]);
        $batchRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('sentCount', 1);

        $eval = StudentEvaluation::latest('id')->firstOrFail();
        $this->assertSame('monthly', $eval->term);
        $this->assertSame('November 2026', $eval->month_label);

        Sanctum::actingAs($this->companyUser);
        $this->postJson("/api/company/evaluations/{$eval->id}/submit", [
            'evaluator_name' => 'HR Lead',
            'evaluator_position' => 'HR Manager',
            'general_feedback' => 'Great team player.',
            'answers' => [
                ['question_id' => $mcqId, 'rating_value' => null, 'text_value' => 'Ready'],
            ],
        ])->assertOk();

        $this->assertNull($eval->fresh()->overall_score);
    }
}
