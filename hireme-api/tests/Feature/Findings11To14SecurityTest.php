<?php

namespace Tests\Feature;

use App\Mail\ResetPasswordMail;
use App\Models\CompanyProfile;
use App\Models\JobApplication;
use App\Models\JobListing;
use App\Models\OjtPosting;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\SupervisorProfile;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class Findings11To14SecurityTest extends TestCase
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
            'password_reset_tokens', 'personal_access_tokens',
            'job_applications', 'job_listings',
            'student_ojt_interests', 'ojt_postings', 'ojt_records', 'ojt_hour_settings',
            'portfolio_projects', 'student_achievements', 'student_experiences',
            'student_education', 'student_skills',
            'company_profiles', 'supervisor_profiles', 'graduate_profiles',
            'jobseeker_profiles', 'student_profiles', 'users',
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
            $table->timestamp('terms_accepted_at')->nullable();
            $table->string('terms_version', 20)->nullable()->default('1.0');
            $table->string('terms_ip', 45)->nullable();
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
            $table->string('school')->nullable();
            $table->string('headline')->nullable();
            $table->text('bio')->nullable();
            $table->string('location')->nullable();
            $table->string('phone')->nullable();
            $table->string('github_url')->nullable();
            $table->string('linkedin_url')->nullable();
            $table->text('requirements_drive_url')->nullable();
            $table->string('resume_type')->nullable();
            $table->text('resume_objective')->nullable();
            $table->string('cover_color')->nullable();
            $table->string('approval_status')->default('approved');
            $table->string('status')->default('active');
            $table->timestamps();
        });
        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('section')->nullable();
            $table->string('year_graduated')->nullable();
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });
        Schema::create('jobseeker_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('desired_job_title')->nullable();
            $table->string('headline')->nullable();
            $table->text('bio')->nullable();
            $table->string('location')->nullable();
            $table->string('phone')->nullable();
            $table->string('portfolio_url')->nullable();
            $table->string('linkedin_url')->nullable();
            $table->string('resume_type')->nullable();
            $table->text('resume_objective')->nullable();
            $table->boolean('profile_completed')->default(true);
            $table->timestamps();
        });
        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('position')->nullable();
            $table->string('campus')->nullable();
            $table->string('phone')->nullable();
            $table->string('company_name')->nullable();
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
            $table->integer('level')->default(3);
            $table->string('category')->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('student_education', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('school')->nullable();
            $table->string('degree')->nullable();
            $table->string('year_start')->nullable();
            $table->string('year_end')->nullable();
            $table->boolean('is_current')->default(false);
            $table->string('gpa')->nullable();
            $table->text('description')->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('student_experiences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('role')->nullable();
            $table->string('company')->nullable();
            $table->string('type')->nullable();
            $table->string('location')->nullable();
            $table->string('period_start')->nullable();
            $table->string('period_end')->nullable();
            $table->boolean('is_current')->default(false);
            $table->text('description')->nullable();
            $table->boolean('is_it_related')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('student_achievements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('title')->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });
        Schema::create('portfolio_projects', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('title')->nullable();
            $table->integer('sort_order')->default(0);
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
            $table->string('department')->nullable();
            $table->string('industry')->nullable();
            $table->string('location')->nullable();
            $table->string('schedule_type')->nullable();
            $table->string('duration')->nullable();
            $table->json('required_skills')->nullable();
            $table->integer('slots_total')->default(2);
            $table->integer('slots_remaining')->default(2);
            $table->string('status')->default('open');
            $table->timestamps();
        });
        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_posting_id');
            $table->string('status')->default('interested');
            $table->timestamps();
        });
        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('status')->default('active');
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
            $table->timestamps();
        });
    }

    public function test_finding_11_forgot_password_does_not_enumerate_emails(): void
    {
        Mail::fake();

        User::create(['name' => 'Real User', 'email' => 'real@example.ph', 'role' => 'student']);
        User::create(['name' => 'Test User', 'email' => 'real@chmsu.test', 'role' => 'student']);

        $missingReal = $this->postJson('/api/auth/forgot-password', ['email' => 'missing@example.ph']);
        $existsReal  = $this->postJson('/api/auth/forgot-password', ['email' => 'real@example.ph']);

        $missingReal->assertOk();
        $existsReal->assertOk();
        $this->assertSame($missingReal->json(), $existsReal->json());
        $this->assertFalse($existsReal->json('mail_skipped'));
        Mail::assertSent(ResetPasswordMail::class, 1);

        $missingTest = $this->postJson('/api/auth/forgot-password', ['email' => 'missing@chmsu.test']);
        $existsTest  = $this->postJson('/api/auth/forgot-password', ['email' => 'real@chmsu.test']);

        $missingTest->assertOk();
        $existsTest->assertOk();
        $this->assertSame($missingTest->json(), $existsTest->json());
        $this->assertTrue($existsTest->json('mail_skipped'));
        Mail::assertSent(ResetPasswordMail::class, 1); // still only 1 email sent
    }

    public function test_finding_12_get_ojt_postings_computes_slots_without_mutating_db(): void
    {
        $co = User::create(['name' => 'Co', 'email' => 'co@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $co->id, 'company_name' => 'Co']);
        $s1 = User::create(['name' => 'S1', 'email' => 's1@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $s1->id]);
        $s2 = User::create(['name' => 'S2', 'email' => 's2@test.ph', 'role' => 'student']);
        StudentProfile::create(['user_id' => $s2->id]);

        $posting = OjtPosting::create([
            'company_user_id' => $co->id,
            'title' => 'Intern',
            'company_name' => 'Co',
            'slots_total' => 2,
            'slots_remaining' => 2,
            'status' => 'open',
        ]);
        StudentOjtInterest::create([
            'student_user_id' => $s1->id,
            'ojt_posting_id' => $posting->id,
            'status' => 'endorsement_requested',
        ]);

        Sanctum::actingAs($s2);
        $res = $this->getJson('/api/ojt/postings')->assertOk();
        $row = collect($res->json('data'))->firstWhere('id', $posting->id);

        $this->assertSame(1, $row['occupied_slots']);
        $this->assertSame(1, $row['slots_remaining']);
        // DB row MUST remain untouched by a GET request (no unlocked saveQuietly race)
        $this->assertSame(2, $posting->fresh()->slots_remaining);
    }

    public function test_finding_13_public_profile_protects_requirements_drive_url(): void
    {
        $driveUrl = 'https://drive.google.com/drive/folders/private-reqs-123';
        $bsit = 'Bachelor of Science in Information Technology';
        $bscs = 'Bachelor of Science in Computer Science';

        $target = User::create(['name' => 'Target Stu', 'email' => 'target@test.ph', 'role' => 'student']);
        StudentProfile::create([
            'user_id' => $target->id,
            'program' => 'BSIT',
            'campus' => 'Alijis Campus',
            'requirements_drive_url' => $driveUrl,
        ]);

        $peer = User::create(['name' => 'Peer Stu', 'email' => 'peer@test.ph', 'role' => 'student']);
        $admin = User::create(['name' => 'Admin', 'email' => 'admin@test.ph', 'role' => 'admin']);

        $supInScope = User::create(['name' => 'Sup In', 'email' => 'supin@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supInScope->id, 'course' => $bsit, 'campus' => 'Alijis Campus']);

        $supWrongCampus = User::create(['name' => 'Sup Campus', 'email' => 'supc@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supWrongCampus->id, 'course' => $bsit, 'campus' => 'Talisay Campus']);

        $supWrongCourse = User::create(['name' => 'Sup Course', 'email' => 'supx@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supWrongCourse->id, 'course' => $bscs, 'campus' => 'Alijis Campus']);

        $supNoCourse = User::create(['name' => 'Sup None', 'email' => 'supn@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $supNoCourse->id, 'course' => null, 'campus' => 'Alijis Campus']);

        $coUnrelated = User::create(['name' => 'Co Unrelated', 'email' => 'cou@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $coUnrelated->id, 'company_name' => 'Unrelated Corp']);

        $coRejected = User::create(['name' => 'Co Rejected', 'email' => 'cor@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $coRejected->id, 'company_name' => 'Rejected Corp']);
        $rejPost = OjtPosting::create(['company_user_id' => $coRejected->id, 'title' => 'R', 'company_name' => 'Rejected Corp']);
        StudentOjtInterest::create(['student_user_id' => $target->id, 'ojt_posting_id' => $rejPost->id, 'status' => 'rejected_by_company']);

        $coOjt = User::create(['name' => 'Co OJT', 'email' => 'coo@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $coOjt->id, 'company_name' => 'OJT Corp']);
        $ojtPost = OjtPosting::create(['company_user_id' => $coOjt->id, 'title' => 'O', 'company_name' => 'OJT Corp']);
        StudentOjtInterest::create(['student_user_id' => $target->id, 'ojt_posting_id' => $ojtPost->id, 'status' => 'interested']);

        $coJob = User::create(['name' => 'Co Job', 'email' => 'coj@test.ph', 'role' => 'company']);
        CompanyProfile::create(['user_id' => $coJob->id, 'company_name' => 'Job Corp']);
        $job = JobListing::create(['company_user_id' => $coJob->id, 'title' => 'Dev']);
        JobApplication::create(['job_listing_id' => $job->id, 'applicant_user_id' => $target->id, 'status' => 'applied']);

        // Blocked viewers receive null
        foreach ([$peer, $supWrongCampus, $supWrongCourse, $supNoCourse, $coUnrelated, $coRejected] as $viewer) {
            Sanctum::actingAs($viewer);
            $res = $this->getJson("/api/students/{$target->id}/public-profile")->assertOk();
            $this->assertNull($res->json('data.profile.requirements_drive_url'), "Viewer {$viewer->email} must not see Drive URL");
        }

        // Authorized viewers receive the real Drive URL
        foreach ([$target, $admin, $supInScope, $coOjt, $coJob] as $viewer) {
            Sanctum::actingAs($viewer);
            $res = $this->getJson("/api/students/{$target->id}/public-profile")->assertOk();
            $this->assertSame($driveUrl, $res->json('data.profile.requirements_drive_url'), "Viewer {$viewer->email} should see Drive URL");
        }
    }

    public function test_finding_14_accept_terms_validates_version(): void
    {
        $stu = User::create(['name' => 'Terms Stu', 'email' => 'terms@test.ph', 'role' => 'student']);
        Sanctum::actingAs($stu);

        $this->postJson('/api/auth/accept-terms', ['version' => ['1.0']])->assertStatus(422);
        $this->postJson('/api/auth/accept-terms', ['version' => '999.0'])->assertStatus(422);
        $this->postJson('/api/auth/accept-terms', ['version' => str_repeat('x', 50)])->assertStatus(422);
        $this->postJson('/api/auth/accept-terms', ['version' => '<script>alert(1)</script>'])->assertStatus(422);

        // Omitted version defaults cleanly to current server version '1.0'
        $this->postJson('/api/auth/accept-terms')
            ->assertOk()
            ->assertJsonPath('user.terms_version', '1.0')
            ->assertJsonPath('user.has_accepted_terms', true);

        // Explicit valid version succeeds
        $this->postJson('/api/auth/accept-terms', ['version' => '1.0'])
            ->assertOk()
            ->assertJsonPath('user.terms_version', '1.0');

        $stu->refresh();
        $this->assertSame('1.0', $stu->terms_version);
        $this->assertNotNull($stu->terms_accepted_at);
    }
}
