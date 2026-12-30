<?php

namespace Tests\Feature;

use App\Models\CompanyProfile;
use App\Models\EvaluationQuestion;
use App\Models\EvaluationTemplate;
use App\Models\JobApplication;
use App\Models\JobListing;
use App\Models\OjtEmergencyRequest;
use App\Models\OjtPosting;
use App\Models\OjtPullOutRequest;
use App\Models\OjtRecord;
use App\Models\StoredFile;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\SupervisorProfile;
use App\Models\TimeLog;
use App\Models\User;
use App\Services\AuthCookieService;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Top3CriticalSecurityTest extends TestCase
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

        Storage::fake('public');
        $this->buildSchema();
    }

    private function buildSchema(): void
    {
        foreach ([
            'personal_access_tokens', 'stored_files', 'app_notifications',
            'evaluation_questions', 'evaluation_templates', 'student_evaluations',
            'supervisor_hour_logs', 'time_logs', 'ojt_emergency_requests', 'ojt_pull_out_requests',
            'job_applications', 'job_listings', 'student_ojt_interests', 'ojt_postings',
            'ojt_records', 'ojt_hour_settings', 'company_profiles', 'supervisor_profiles',
            'graduate_profiles', 'jobseeker_profiles', 'student_profiles', 'users',
        ] as $t) {
            Schema::dropIfExists($t);
        }

        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('first_name')->nullable();
            $table->string('middle_initial')->nullable();
            $table->string('last_name')->nullable();
            $table->string('email')->unique();
            $table->string('password')->nullable();
            $table->string('role')->default('student');
            $table->string('avatar_url')->nullable();
            $table->boolean('onboarding_completed')->default(true);
            $table->boolean('must_change_password')->default(false);
            $table->timestamp('terms_accepted_at')->nullable();
            $table->string('terms_version')->nullable();
            $table->string('terms_ip')->nullable();
            $table->timestamps();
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
            $table->string('year_level')->nullable();
            $table->string('section')->nullable();
            $table->string('approval_status')->default('approved');
            $table->string('status')->default('active');
            $table->foreignId('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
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
            $table->string('desired_job_title')->nullable();
            $table->string('work_preference')->nullable();
            $table->string('years_of_experience')->nullable();
            $table->timestamps();
        });
        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('position')->nullable();
            $table->string('campus')->nullable();
            $table->string('company_name')->nullable();
            $table->timestamps();
        });
        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('moa_file_path')->nullable();
            $table->string('moa_status')->default('Active');
            $table->string('status')->default('Active');
            $table->boolean('profile_completed')->default(true);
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
            $table->timestamp('endorsement_letter_sent_at')->nullable();
            $table->foreignId('endorsed_by')->nullable();
            $table->text('coordinator_note')->nullable();
            $table->timestamps();
        });
        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('location')->nullable();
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
            $table->decimal('hours_rendered', 5, 2)->default(0);
            $table->decimal('hours_credited', 5, 2)->default(0);
            $table->string('proof_image_path')->nullable();
            $table->string('status')->default('approved');
            $table->string('approval_status')->default('approved');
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
            $table->timestamps();
            $table->softDeletes();
        });
        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->foreignId('ojt_interest_id')->nullable();
            $table->string('reason_category')->default('task_mismatch');
            $table->text('reason')->nullable();
            $table->string('student_letter_path');
            $table->decimal('credited_hours', 6, 2)->default(0);
            $table->decimal('required_hours_snapshot', 6, 2)->default(600);
            $table->string('status')->default('pending_supervisor');
            $table->timestamps();
        });
        Schema::create('ojt_emergency_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_record_id')->nullable();
            $table->foreignId('ojt_interest_id')->nullable();
            $table->string('type')->default('temporary_leave');
            $table->string('category')->default('medical');
            $table->text('reason')->nullable();
            $table->string('supporting_document_path')->nullable();
            $table->string('fit_to_work_document_path')->nullable();
            $table->date('start_date')->nullable();
            $table->string('coordinator_status')->default('pending');
            $table->timestamps();
        });
        Schema::create('job_listings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('title');
            $table->string('status')->default('open');
            $table->timestamps();
        });
        Schema::create('job_applications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_listing_id');
            $table->foreignId('applicant_user_id');
            $table->string('status')->default('applied');
            $table->string('custom_resume_url')->nullable();
            $table->json('onboarding_checklist')->nullable();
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
            $table->foreignId('ojt_record_id')->nullable();
            $table->string('term')->default('monthly');
            $table->string('status')->default('submitted');
            $table->decimal('overall_score', 4, 2)->nullable();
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
        Schema::create('student_ojt_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('status')->default('pending');
            $table->timestamps();
        });
        Schema::create('stored_files', function (Blueprint $table) {
            $table->id();
            $table->string('path')->unique();
            $table->string('mime_type')->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->longText('contents_base64');
            $table->timestamps();
        });
    }

    private function putFile(string $path, string $content = 'TOP-SECRET-BYTES', string $mime = 'application/pdf'): void
    {
        Storage::disk('public')->put($path, $content);
        StoredFile::updateOrCreate(
            ['path' => $path],
            ['mime_type' => $mime, 'size' => strlen($content), 'contents_base64' => base64_encode($content)]
        );
    }

    public function test_public_self_registration_and_onboarding_block_privileged_roles(): void
    {
        foreach (['admin', 'supervisor', 'company', 'cier'] as $badRole) {
            $res = $this->postJson('/api/auth/register', [
                'name'           => 'Evil ' . $badRole,
                'email'          => "evil.{$badRole}@test.ph",
                'password'       => 'Password123!',
                'role'           => $badRole,
                'terms_accepted' => true,
            ]);
            $res->assertStatus(422);
            $this->assertDatabaseMissing('users', ['email' => "evil.{$badRole}@test.ph"]);
        }

        // Legitimate roles still register cleanly
        foreach (['student', 'graduate', 'jobseeker'] as $goodRole) {
            $res = $this->postJson('/api/auth/register', [
                'name'           => 'Valid ' . $goodRole,
                'email'          => "valid.{$goodRole}@test.ph",
                'password'       => 'Password123!',
                'role'           => $goodRole,
                'terms_accepted' => true,
            ]);
            $res->assertStatus(201);
        }

        // Self-service onboarding rejects privileged/company accounts
        foreach (['admin', 'supervisor', 'company'] as $role) {
            $u = User::create([
                'name' => "Priv {$role}",
                'email' => "priv.{$role}@test.ph",
                'role' => $role,
                'onboarding_completed' => false,
            ]);
            Sanctum::actingAs($u);
            $this->postJson('/api/auth/onboarding', ['position' => 'BSIT'])->assertStatus(403);
            $this->assertFalse((bool) $u->fresh()->onboarding_completed);
        }
    }

    public function test_supervisor_routes_enforce_role_and_fail_closed_on_null_scope(): void
    {
        $bsit = 'Bachelor of Science in Information Technology';
        $bscs = 'Bachelor of Science in Computer Science';

        $admin = User::create(['name' => 'Admin', 'email' => 'adm@test.ph', 'role' => 'admin']);
        $cier = User::create(['name' => 'CIER', 'email' => 'cier@test.ph', 'role' => 'cier']);
        $company = User::create(['name' => 'Co', 'email' => 'co@test.ph', 'role' => 'company']);
        $jobseeker = User::create(['name' => 'JS', 'email' => 'js@test.ph', 'role' => 'jobseeker']);
        $graduate = User::create(['name' => 'Grad', 'email' => 'grad@test.ph', 'role' => 'graduate']);

        $student = User::create(['name' => 'Pending Stu', 'email' => 'stu@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $student->id, 'program' => $bsit, 'campus' => 'Alijis Campus', 'approval_status' => 'pending']);
        $rec = OjtRecord::create(['user_id' => $student->id, 'status' => 'active']);
        $post = OjtPosting::create(['company_user_id' => $company->id, 'title' => 'Intern', 'company_name' => 'Co']);
        $interest = StudentOjtInterest::create(['student_user_id' => $student->id, 'ojt_posting_id' => $post->id, 'status' => 'company_accepted']);

        $otherStu = User::create(['name' => 'BSCS Stu', 'email' => 'bscs@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $otherStu->id, 'program' => $bscs, 'campus' => 'Talisay Campus', 'approval_status' => 'approved']);

        $tpl = EvaluationTemplate::create(['title' => 'Rubric', 'term' => 'monthly']);
        $q = EvaluationQuestion::create(['template_id' => $tpl->id, 'question_text' => 'Punctuality']);

        // Unauthenticated blocked
        $this->getJson('/api/supervisor/trainees')->assertStatus(401);

        // Every non-supervisor role is blocked (403)
        foreach ([$student, $graduate, $jobseeker, $company, $cier, $admin] as $actor) {
            Sanctum::actingAs($actor);
            $this->getJson('/api/supervisor/trainees')->assertStatus(403);
            $this->getJson('/api/supervisor/archive')->assertStatus(403);
            $this->postJson("/api/supervisor/trainees/{$student->id}/approve")->assertStatus(403);
            $this->postJson("/api/supervisor/trainees/{$student->id}/supervisor-hours", ['hours' => 10, 'reason' => 'Fake'])->assertStatus(403);
            $this->postJson("/api/supervisor/final-accept/{$interest->id}")->assertStatus(403);
            $this->deleteJson("/api/supervisor/evaluations/template/question/{$q->id}")->assertStatus(403);
        }

        // Verify nothing was mutated
        $this->assertSame('pending', $student->studentProfile->fresh()->approval_status);
        $this->assertSame(0.0, (float) $rec->fresh()->supervisor_hours);
        $this->assertSame('company_accepted', $interest->fresh()->status);
        $this->assertDatabaseHas('evaluation_questions', ['id' => $q->id]);

        // Supervisor with NULL course/position fails CLOSED (zero access!)
        $unscopedSup = User::create(['name' => 'Null Sup', 'email' => 'nullsup@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $unscopedSup->id, 'course' => null, 'position' => null, 'campus' => null]);
        Sanctum::actingAs($unscopedSup);

        $this->assertSame([], $this->getJson('/api/supervisor/trainees')->assertOk()->json('data'));
        $this->assertSame([], $this->getJson('/api/supervisor/archive')->assertOk()->json('data'));
        $this->postJson("/api/supervisor/trainees/{$student->id}/approve")->assertStatus(404);
        $this->postJson("/api/supervisor/trainees/{$student->id}/supervisor-hours", ['hours' => 10, 'reason' => 'Null scope'])->assertStatus(403);
        $this->getJson("/api/supervisor/monitoring/student/{$student->id}/logs")->assertStatus(403);
        $this->getJson("/api/supervisor/archive/{$student->id}")->assertStatus(403);

        // Properly scoped BSIT Alijis supervisor still sees ONLY their own scope
        $goodSup = User::create(['name' => 'Good Sup', 'email' => 'goodsup@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $goodSup->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);
        Sanctum::actingAs($goodSup);

        $rows = collect($this->getJson('/api/supervisor/trainees')->assertOk()->json('data'));
        $this->assertTrue($rows->contains('id', $student->id));
        $this->assertFalse($rows->contains('id', $otherStu->id));
    }

    public function test_sensitive_stored_documents_enforce_auth_and_ownership_while_public_assets_work(): void
    {
        $bsit = 'Bachelor of Science in Information Technology';

        $admin = User::create(['name' => 'Admin', 'email' => 'adm2@test.ph', 'role' => 'admin']);
        $cier = User::create(['name' => 'CIER', 'email' => 'cier2@test.ph', 'role' => 'cier']);
        $supAlijis = User::create(['name' => 'Alijis Sup', 'email' => 'sa@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supAlijis->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);
        $supTalisay = User::create(['name' => 'Talisay Sup', 'email' => 'st@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supTalisay->id, 'course' => $bsit, 'campus' => 'Talisay Campus']);

        $ownerCo = User::create(['name' => 'Owner Co', 'email' => 'oco@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $ownerCo->id, 'company_name' => 'Owner Co', 'moa_file_path' => 'moa-documents/owner.pdf']);
        $otherCo = User::create(['name' => 'Other Co', 'email' => 'xco@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $otherCo->id, 'company_name' => 'Other Co']);

        $ownerStu = User::create(['name' => 'Owner Stu', 'email' => 'os@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $ownerStu->id, 'program' => $bsit, 'campus' => 'Alijis Campus']);
        $otherStu = User::create(['name' => 'Other Stu', 'email' => 'xs@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $otherStu->id, 'program' => $bsit, 'campus' => 'Alijis Campus']);

        $post = OjtPosting::create(['company_user_id' => $ownerCo->id, 'title' => 'Intern', 'company_name' => 'Owner Co']);
        $interest = StudentOjtInterest::create([
            'student_user_id' => $ownerStu->id, 'ojt_posting_id' => $post->id,
            'status' => 'ojt_started', 'endorsement_letter' => 'endorsement-letters/end1.pdf',
        ]);
        $rec = OjtRecord::create(['user_id' => $ownerStu->id, 'status' => 'active']);
        TimeLog::create([
            'user_id' => $ownerStu->id, 'ojt_record_id' => $rec->id,
            'log_date' => now()->toDateString(), 'proof_image_path' => 'attendance_proofs/p1.png',
        ]);
        OjtPullOutRequest::create([
            'student_user_id' => $ownerStu->id, 'ojt_record_id' => $rec->id, 'ojt_interest_id' => $interest->id,
            'student_letter_path' => 'pull_out_letters/po1.pdf',
        ]);
        OjtEmergencyRequest::create([
            'student_user_id' => $ownerStu->id, 'ojt_record_id' => $rec->id, 'ojt_interest_id' => $interest->id,
            'supporting_document_path' => 'ojt_emergencies/med1.pdf',
            'fit_to_work_document_path' => 'ojt_emergencies/fit_to_work/ftw1.pdf',
        ]);
        $job = JobListing::create(['company_user_id' => $ownerCo->id, 'title' => 'Dev']);
        JobApplication::create([
            'job_listing_id' => $job->id, 'applicant_user_id' => $ownerStu->id,
            'custom_resume_url' => '/storage/resumes/cv1.pdf',
            'onboarding_checklist' => ['nbi_clearance' => ['file_path' => 'onboarding-documents/nbi1.pdf', 'file_url' => '/storage/onboarding-documents/nbi1.pdf']],
        ]);

        // Seed files
        $this->putFile('student-avatars/pic.png', 'AVATAR', 'image/png');
        $this->putFile('moa-documents/owner.pdf');
        $this->putFile('pull_out_letters/po1.pdf');
        $this->putFile('ojt_emergencies/med1.pdf');
        $this->putFile('ojt_emergencies/fit_to_work/ftw1.pdf');
        $this->putFile('endorsement-letters/end1.pdf');
        $this->putFile('attendance_proofs/p1.png', 'IMG', 'image/png');
        $this->putFile('resumes/cv1.pdf');
        $this->putFile('onboarding-documents/nbi1.pdf');
        $this->putFile('secret-misc/dump.sql');

        // Public avatar works unauthenticated
        $pub = $this->get('/storage/student-avatars/pic.png')->assertOk();
        $this->assertStringContainsString('public', (string) $pub->headers->get('Cache-Control'));

        // All private documents blocked when unauthenticated (401)
        $privatePaths = [
            '/storage/moa-documents/owner.pdf',
            '/storage/pull_out_letters/po1.pdf',
            '/storage/ojt_emergencies/med1.pdf',
            '/storage/ojt_emergencies/fit_to_work/ftw1.pdf',
            '/storage/endorsement-letters/end1.pdf',
            '/storage/attendance_proofs/p1.png',
            '/storage/resumes/cv1.pdf',
            '/storage/onboarding-documents/nbi1.pdf',
            '/storage/secret-misc/dump.sql',
        ];
        foreach ($privatePaths as $p) {
            $this->get($p)->assertStatus(401);
        }

        // Cross-student & cross-company & wrong-campus coordinator denied (403)
        Sanctum::actingAs($otherStu);
        foreach ($privatePaths as $p) {
            $this->get($p)->assertStatus(403);
        }
        Sanctum::actingAs($otherCo);
        foreach ($privatePaths as $p) {
            $this->get($p)->assertStatus(403);
        }
        Sanctum::actingAs($supTalisay);
        $this->get('/storage/pull_out_letters/po1.pdf')->assertStatus(403);
        $this->get('/storage/ojt_emergencies/med1.pdf')->assertStatus(403);
        $this->get('/storage/endorsement-letters/end1.pdf')->assertStatus(403);
        $this->get('/storage/attendance_proofs/p1.png')->assertStatus(403);
        $this->get('/storage/resumes/cv1.pdf')->assertStatus(403);
        $this->get('/storage/secret-misc/dump.sql')->assertStatus(403);

        // Authorized access works with Cache-Control: private, no-store
        Sanctum::actingAs($ownerStu);
        $poRes = $this->get('/storage/pull_out_letters/po1.pdf')->assertOk();
        $this->assertStringContainsString('private', (string) $poRes->headers->get('Cache-Control'));
        $this->get('/storage/ojt_emergencies/med1.pdf')->assertOk();
        $this->get('/storage/ojt_emergencies/fit_to_work/ftw1.pdf')->assertOk();
        $this->get('/storage/endorsement-letters/end1.pdf')->assertOk();
        $this->get('/storage/attendance_proofs/p1.png')->assertOk();
        $this->get('/storage/resumes/cv1.pdf')->assertOk();
        $this->get('/storage/onboarding-documents/nbi1.pdf')->assertOk();
        $this->get('/storage/moa-documents/owner.pdf')->assertStatus(403);

        Sanctum::actingAs($ownerCo);
        $this->get('/storage/moa-documents/owner.pdf')->assertOk();
        $this->get('/storage/ojt_emergencies/med1.pdf')->assertOk();
        $this->get('/storage/endorsement-letters/end1.pdf')->assertOk();
        $this->get('/storage/attendance_proofs/p1.png')->assertOk();
        $this->get('/storage/resumes/cv1.pdf')->assertOk();
        $this->get('/storage/onboarding-documents/nbi1.pdf')->assertOk();
        $this->get('/storage/pull_out_letters/po1.pdf')->assertStatus(403);

        Sanctum::actingAs($supAlijis);
        $this->get('/storage/pull_out_letters/po1.pdf')->assertOk();
        $this->get('/storage/ojt_emergencies/fit_to_work/ftw1.pdf')->assertOk();
        $this->get('/storage/moa-documents/owner.pdf')->assertOk();

        Sanctum::actingAs($cier);
        $this->get('/storage/moa-documents/owner.pdf')->assertOk();
        $this->get('/storage/pull_out_letters/po1.pdf')->assertStatus(403);

        Sanctum::actingAs($admin);
        foreach ($privatePaths as $p) {
            $this->get($p)->assertOk();
        }

        // HttpOnly cookie auth works for browser links (<a href="/storage/...">) with no Bearer header
        app('auth')->forgetGuards();
        $cookieToken = $ownerStu->createToken('cookie_test')->plainTextToken;
        $this->withUnencryptedCookie(AuthCookieService::COOKIE_NAME, $cookieToken)
            ->get('/storage/pull_out_letters/po1.pdf')
            ->assertOk();

        // Private document URL accessors & service outputs return same-origin relative /storage/... URLs
        $poModel = OjtPullOutRequest::first();
        $emModel = OjtEmergencyRequest::first();
        $intModel = StudentOjtInterest::first();
        $companies = app(\App\Services\CompanyPartnershipService::class)->listCompanies();
        $ownerCompanyRow = $companies->firstWhere('email', $ownerCo->email) ?? $companies->first();

        $this->assertSame('/storage/pull_out_letters/po1.pdf', $poModel->student_letter_url);
        $this->assertSame('/storage/ojt_emergencies/med1.pdf', $emModel->supporting_document_url);
        $this->assertSame('/storage/ojt_emergencies/fit_to_work/ftw1.pdf', $emModel->fit_to_work_url);
        $this->assertSame('/storage/endorsement-letters/end1.pdf', $intModel->endorsement_letter_url);
        $this->assertSame('/storage/moa-documents/owner.pdf', $ownerCompanyRow['moaFileUrl']);
    }
}
