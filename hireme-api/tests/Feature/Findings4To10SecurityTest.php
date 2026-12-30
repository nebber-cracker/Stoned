<?php

namespace Tests\Feature;

use App\Models\CompanyProfile;
use App\Models\EvaluationQuestion;
use App\Models\EvaluationTemplate;
use App\Models\OjtEmergencyRequest;
use App\Models\OjtPosting;
use App\Models\OjtPullOutRequest;
use App\Models\OjtRecord;
use App\Models\StudentEvaluation;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\SupervisorProfile;
use App\Models\TimeLog;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Findings4To10SecurityTest extends TestCase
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
            'password_reset_tokens', 'personal_access_tokens', 'app_notifications',
            'student_evaluation_answers', 'student_evaluations', 'evaluation_questions', 'evaluation_templates',
            'ojt_emergency_requests', 'ojt_pull_out_requests', 'time_logs',
            'student_ojt_interests', 'ojt_postings', 'ojt_records', 'ojt_hour_settings',
            'student_experiences', 'student_education', 'student_skills', 'company_profiles', 'supervisor_profiles',
            'graduate_profiles', 'jobseeker_profiles', 'student_profiles', 'users',
        ] as $t) {
            Schema::dropIfExists($t);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->string('avatar_url')->nullable();
            $table->boolean('onboarding_completed')->default(true);
            $table->boolean('must_change_password')->default(false);
            $table->timestamps();
        });
        Schema::create('password_reset_tokens', function (Blueprint $table) {
            $table->string('email')->primary();
            $table->string('token');
            $table->timestamp('created_at')->nullable();
        });
        Schema::create('personal_access_tokens', function (Blueprint $table) {
            $table->id();
            $table->morphs('tokenable');
            $table->string('name');
            $table->string('token', 64)->unique();
            $table->text('abilities')->nullable();
            $table->timestamp('last_used_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
        });
        Schema::create('student_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('student_id')->nullable();
            $table->string('program')->nullable();
            $table->string('campus')->nullable();
            $table->string('section')->nullable();
            $table->string('year_level')->nullable();
            $table->string('approval_status')->default('approved');
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });
        Schema::create('jobseeker_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->boolean('profile_completed')->default(true);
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
        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('moa_status')->default('Active');
            $table->string('status')->default('Active');
            $table->boolean('profile_completed')->default(true);
            $table->timestamps();
        });
        Schema::create('student_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('name');
            $table->timestamps();
        });
        Schema::create('student_education', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('school')->nullable();
            $table->timestamps();
        });
        Schema::create('student_experiences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('title')->nullable();
            $table->timestamps();
        });
        Schema::create('ojt_hour_settings', function (Blueprint $table) {
            $table->id();
            $table->string('scope', 20)->default('global');
            $table->string('scope_key', 380)->unique();
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->unsignedInteger('company_required_hours')->default(500);
            $table->unsignedInteger('supervisor_required_hours')->default(100);
            $table->unsignedInteger('total_required_hours')->default(600);
            $table->timestamps();
        });
        DB::table('ojt_hour_settings')->insert([
            'scope' => 'global', 'scope_key' => 'global',
            'company_required_hours' => 500, 'supervisor_required_hours' => 100, 'total_required_hours' => 600,
        ]);
        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('title');
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
            $table->string('duration')->nullable();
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
            $table->string('endorsement_letter')->nullable();
            $table->timestamps();
        });
        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->unsignedInteger('required_hours')->default(600);
            $table->unsignedInteger('company_required_hours')->default(500);
            $table->unsignedInteger('supervisor_required_hours')->default(100);
            $table->decimal('completed_hours', 6, 2)->default(0);
            $table->decimal('company_hours', 6, 2)->default(0);
            $table->decimal('supervisor_hours', 6, 2)->default(0);
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('time_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->date('log_date');
            $table->decimal('hours_rendered', 5, 2)->default(8);
            $table->decimal('regular_hours', 5, 2)->default(8);
            $table->decimal('overtime_hours', 5, 2)->default(2);
            $table->decimal('hours_credited', 5, 2)->default(0);
            $table->string('overtime_status')->default('pending');
            $table->string('approval_status')->default('pending_company');
            $table->string('status')->default('present');
            $table->boolean('is_timeout_ineligible')->default(false);
            $table->decimal('ineligible_hours_escrow', 5, 2)->default(0);
            $table->text('out_of_range_reason')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->text('overtime_rejection_reason')->nullable();
            $table->foreignId('approved_by_user_id')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->foreignId('overtime_approved_by')->nullable();
            $table->timestamp('overtime_approved_at')->nullable();
            $table->decimal('time_in_lat', 10, 7)->nullable();
            $table->decimal('time_in_lon', 10, 7)->nullable();
            $table->decimal('time_out_lat', 10, 7)->nullable();
            $table->decimal('time_out_lon', 10, 7)->nullable();
            $table->timestamps();
        });
        Schema::create('ojt_emergency_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->foreignId('ojt_interest_id')->nullable();
            $table->string('type')->default('permanent_withdrawal');
            $table->string('category')->default('medical');
            $table->text('reason')->nullable();
            $table->decimal('hours_rendered_snapshot', 6, 2)->default(12);
            $table->decimal('required_hours_snapshot', 6, 2)->default(600);
            $table->decimal('credited_hours', 6, 2)->nullable();
            $table->string('academic_verdict')->nullable();
            $table->string('coordinator_status')->default('pending');
            $table->text('coordinator_remarks')->nullable();
            $table->foreignId('coordinator_action_by')->nullable();
            $table->timestamp('coordinator_action_at')->nullable();
            $table->timestamps();
        });
        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->foreignId('ojt_interest_id')->nullable();
            $table->string('reason_category')->default('task_mismatch');
            $table->text('reason')->nullable();
            $table->string('student_letter_path')->default('pull_out_letters/test.pdf');
            $table->decimal('hours_rendered_snapshot', 6, 2)->default(0);
            $table->decimal('required_hours_snapshot', 6, 2)->default(600);
            $table->string('status')->default('pending_supervisor');
            $table->foreignId('supervisor_id')->nullable();
            $table->text('supervisor_remarks')->nullable();
            $table->timestamp('supervisor_action_at')->nullable();
            $table->text('generated_letter_body')->nullable();
            $table->timestamps();
        });
        Schema::create('evaluation_templates', function (Blueprint $table) {
            $table->id();
            $table->foreignId('supervisor_id')->nullable();
            $table->string('program')->nullable();
            $table->string('title');
            $table->string('term')->default('monthly');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
        Schema::create('evaluation_questions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('template_id');
            $table->string('category')->default('General');
            $table->text('question_text');
            $table->string('question_type')->default('rating');
            $table->json('options')->nullable();
            $table->integer('scale_min')->default(1);
            $table->integer('scale_max')->default(5);
            $table->boolean('is_required')->default(true);
            $table->integer('sort_order')->default(1);
            $table->timestamps();
        });
        Schema::create('student_evaluations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('template_id')->nullable();
            $table->foreignId('student_user_id');
            $table->foreignId('company_user_id')->nullable();
            $table->foreignId('supervisor_id')->nullable();
            $table->foreignId('ojt_record_id')->nullable();
            $table->string('term')->default('monthly');
            $table->string('status')->default('pending');
            $table->decimal('overall_score', 4, 2)->nullable();
            $table->timestamps();
        });
        Schema::create('student_evaluation_answers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_evaluation_id');
            $table->foreignId('evaluation_question_id');
            $table->integer('rating_value')->nullable();
            $table->text('text_value')->nullable();
            $table->timestamps();
        });
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('type');
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();
        });
    }

    public function test_finding_4_evaluation_question_ownership_and_student_scope(): void
    {
        $bsit = 'Bachelor of Science in Information Technology';
        $supA = User::create(['name' => 'Sup A', 'email' => 'sa@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supA->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);
        $supB = User::create(['name' => 'Sup B', 'email' => 'sb@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supB->id, 'course' => $bsit, 'campus' => 'Talisay Campus']);

        $stuA = User::create(['name' => 'Stu A', 'email' => 'stua@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $stuA->id, 'program' => $bsit, 'campus' => 'Alijis Campus']);
        $co = User::create(['name' => 'Co', 'email' => 'co@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $co->id, 'company_name' => 'Co Inc']);

        $tplA = EvaluationTemplate::create(['supervisor_id' => $supA->id, 'program' => $bsit, 'title' => 'Sup A Rubric']);
        $qA = EvaluationQuestion::create(['template_id' => $tplA->id, 'question_text' => 'Teamwork']);
        $evA = StudentEvaluation::create(['template_id' => $tplA->id, 'student_user_id' => $stuA->id, 'company_user_id' => $co->id, 'supervisor_id' => $supA->id, 'status' => 'pending']);

        // Sup B blocked from tampering with Sup A's template or viewing/reminding Stu A's eval
        Sanctum::actingAs($supB);
        $this->postJson("/api/supervisor/evaluations/templates/{$tplA->id}/questions", ['category' => 'General', 'question_text' => 'Injected', 'question_type' => 'rating'])->assertStatus(403);
        $this->putJson("/api/supervisor/evaluations/template/question/{$qA->id}", ['question_text' => 'Tampered'])->assertStatus(403);
        $this->deleteJson("/api/supervisor/evaluations/template/question/{$qA->id}")->assertStatus(403);
        $this->postJson("/api/supervisor/evaluations/remind/{$evA->id}")->assertStatus(403);
        $this->getJson("/api/supervisor/evaluations/{$evA->id}/details")->assertStatus(403);

        // Sup A succeeds
        Sanctum::actingAs($supA);
        $this->getJson("/api/supervisor/evaluations/{$evA->id}/details")->assertOk();
        $this->postJson("/api/supervisor/evaluations/remind/{$evA->id}")->assertOk();
        $this->putJson("/api/supervisor/evaluations/template/question/{$qA->id}", ['question_text' => 'Teamwork v2'])->assertOk();
    }

    public function test_finding_5_cross_company_attendance_and_overtime_idor_blocked(): void
    {
        $coA = User::create(['name' => 'Company A', 'email' => 'coa@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $coA->id, 'company_name' => 'Company A']);
        $coB = User::create(['name' => 'Company B', 'email' => 'cob@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $coB->id, 'company_name' => 'Company B']);

        $postA = OjtPosting::create(['company_user_id' => $coA->id, 'title' => 'A Intern', 'company_name' => 'Company A']);
        $postB = OjtPosting::create(['company_user_id' => $coB->id, 'title' => 'B Intern', 'company_name' => 'Company B']);

        $stu = User::create(['name' => 'Trainee', 'email' => 't@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $stu->id]);

        // Rejected at Company A, active at Company B
        StudentOjtInterest::create(['student_user_id' => $stu->id, 'ojt_posting_id' => $postA->id, 'status' => 'rejected_by_company']);
        StudentOjtInterest::create(['student_user_id' => $stu->id, 'ojt_posting_id' => $postB->id, 'status' => 'ojt_started']);
        $recB = OjtRecord::create(['user_id' => $stu->id, 'company_name' => 'Company B', 'status' => 'active']);
        $logB = TimeLog::create(['user_id' => $stu->id, 'ojt_record_id' => $recB->id, 'log_date' => now()->toDateString()]);

        Sanctum::actingAs($coA);
        $this->postJson("/api/company/ojt-trainees/attendance/{$logB->id}/approve")->assertStatus(403);
        $this->postJson("/api/company/ojt-trainees/attendance/{$logB->id}/reject", ['reason' => 'Sabotage'])->assertStatus(403);
        $this->postJson("/api/company/ojt-trainees/attendance/{$logB->id}/excuse", ['excuse_reason' => 'Fake excuse'])->assertStatus(403);
        $this->postJson("/api/company/ojt-trainees/attendance/{$logB->id}/approve-overtime")->assertStatus(403);
        $this->postJson("/api/company/ojt-trainees/attendance/{$logB->id}/reject-overtime", ['reason' => 'Sabotage OT'])->assertStatus(403);

        // Company B succeeds
        Sanctum::actingAs($coB);
        $this->postJson("/api/company/ojt-trainees/attendance/{$logB->id}/approve")->assertOk();
    }

    public function test_findings_6_and_7_emergency_and_pullout_scope_and_credit_cap(): void
    {
        $bsit = 'Bachelor of Science in Information Technology';
        $bscs = 'Bachelor of Science in Computer Science';

        $supAlijis = User::create(['name' => 'Alijis BSIT', 'email' => 'ab@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supAlijis->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);
        $supTalisay = User::create(['name' => 'Talisay BSIT', 'email' => 'tb@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supTalisay->id, 'course' => $bsit, 'campus' => 'Talisay Campus']);
        $supBscs = User::create(['name' => 'Talisay BSCS', 'email' => 'cb@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supBscs->id, 'course' => $bscs, 'campus' => 'Talisay Campus']);

        $stuAlias = User::create(['name' => 'Alias Stu', 'email' => 'alias@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $stuAlias->id, 'program' => 'BSIT', 'campus' => 'Alijis Campus']);
        $rec = OjtRecord::create(['user_id' => $stuAlias->id, 'company_name' => 'Acme', 'status' => 'active']);
        $em = OjtEmergencyRequest::create(['student_user_id' => $stuAlias->id, 'ojt_record_id' => $rec->id, 'hours_rendered_snapshot' => 12]);
        $po = OjtPullOutRequest::create(['student_user_id' => $stuAlias->id, 'ojt_record_id' => $rec->id, 'status' => 'pending_supervisor']);

        // Cross-program emergency review blocked (403)
        Sanctum::actingAs($supBscs);
        $this->putJson("/api/supervisor/emergency-requests/{$em->id}/review", ['action' => 'approve', 'credited_hours' => 12])->assertStatus(403);

        // Cross-campus pull-out list & recommend blocked (403 / empty)
        Sanctum::actingAs($supTalisay);
        $this->assertSame([], $this->getJson('/api/supervisor/pull-out-requests')->assertOk()->json('data'));
        $this->putJson("/api/supervisor/pull-out-requests/{$po->id}/recommend", ['action' => 'reject'])->assertStatus(403);

        // In-scope coordinator blocked from over-crediting emergency hours (> 12h snapshot)
        Sanctum::actingAs($supAlijis);
        $this->putJson("/api/supervisor/emergency-requests/{$em->id}/review", ['action' => 'approve', 'credited_hours' => 100])->assertStatus(422);
        $this->putJson("/api/supervisor/emergency-requests/{$em->id}/review", ['action' => 'approve', 'credited_hours' => 12])->assertOk();

        // In-scope coordinator sees and can recommend pull-out even when student program is alias "BSIT"
        $list = $this->getJson('/api/supervisor/pull-out-requests')->assertOk()->json('data');
        $this->assertCount(1, $list);
        $this->putJson("/api/supervisor/pull-out-requests/{$po->id}/recommend", ['action' => 'recommend'])->assertOk();
    }

    public function test_findings_8_and_9_set_password_approval_gate_and_login_no_stack_leak(): void
    {
        $pendingStu = User::create(['name' => 'Pend Stu', 'email' => 'pend@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $pendingStu->id, 'approval_status' => 'pending']);
        $token = Password::createToken($pendingStu);

        $res = $this->postJson('/api/auth/set-password', [
            'email' => 'pend@test.ph', 'token' => $token,
            'password' => 'NewPass123!', 'password_confirmation' => 'NewPass123!',
        ]);
        $res->assertStatus(403)->assertJsonPath('code', 'ACCOUNT_PENDING_APPROVAL');
        $this->assertNull($res->json('token'));

        // Simulate runtime failure inside login() with app.debug=false -> no path/file/message leak
        config(['app.debug' => false]);
        Schema::dropIfExists('users');
        $errRes = $this->postJson('/api/auth/login', ['email' => 'x@test.ph', 'password' => 'secret']);
        $errRes->assertStatus(500);
        $this->assertNull($errRes->json('file'));
        $this->assertNull($errRes->json('error'));
        $this->assertSame('Unable to process sign-in right now. Please try again.', $errRes->json('message'));
    }

    public function test_finding_10_route_level_role_middleware_enforced_without_breaking_supervisor_postings(): void
    {
        $stu = User::create(['name' => 'Stu', 'email' => 'r1@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $stu->id]);
        $grad = User::create(['name' => 'Grad', 'email' => 'r2@test.ph', 'role' => 'graduate']);
        $co = User::create(['name' => 'Co', 'email' => 'r3@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $co->id, 'company_name' => 'Co']);
        $sup = User::create(['name' => 'Sup', 'email' => 'r4@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $sup->id, 'course' => 'Bachelor of Science in Information Technology', 'campus' => 'Alijis Campus']);

        $post = OjtPosting::create(['company_user_id' => $co->id, 'title' => 'Intern', 'company_name' => 'Co', 'status' => 'open']);

        Sanctum::actingAs($stu);
        $this->getJson('/api/company/dashboard')->assertStatus(403);
        $this->getJson('/api/jobseeker/profile')->assertStatus(403);
        $this->getJson('/api/ojt/postings')->assertOk();

        Sanctum::actingAs($co);
        $this->getJson('/api/student/dashboard')->assertStatus(403);
        $this->getJson('/api/jobseeker/profile')->assertStatus(403);
        $this->getJson('/api/ojt/postings')->assertStatus(403);

        Sanctum::actingAs($sup);
        $this->getJson('/api/company/dashboard')->assertStatus(403);
        $this->getJson('/api/student/dashboard')->assertStatus(403);
        $this->getJson('/api/jobseeker/profile')->assertStatus(403);
        $this->getJson('/api/ojt/postings')->assertOk(); // Supervisor Interests page still works!
        $this->postJson("/api/ojt/interest/{$post->id}")->assertStatus(403);

        Sanctum::actingAs($grad);
        $this->getJson('/api/company/dashboard')->assertStatus(403);
        $this->getJson('/api/student/dashboard')->assertStatus(403);
        $this->getJson('/api/jobseeker/profile-completeness')->assertOk();
    }
}
