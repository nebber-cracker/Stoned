<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\CompanyProfile;
use App\Models\JobApplication;
use App\Models\JobListing;
use App\Models\OjtPosting;
use App\Models\StudentOjtInterest;
use App\Models\StudentOjtRequirement;
use App\Models\StudentProfile;
use App\Models\StudentSkill;
use App\Models\SupervisorProfile;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CompanyManualInviteTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();

        if (
            DB::connection()->getDriverName() !== 'sqlite'
            || config('database.connections.sqlite.database') !== ':memory:'
        ) {
            $this->markTestSkipped('CompanyManualInviteTest requires isolated SQLite :memory:.');
        }

        $this->rebuildTestSchema();
    }

    private function rebuildTestSchema(): void
    {
        $tables = [
            'app_notifications',
            'ojt_pull_out_requests',
            'student_ojt_requirements',
            'ojt_records',
            'student_skills',
            'interviews',
            'job_applications',
            'job_listings',
            'student_ojt_interests',
            'ojt_postings',
            'supervisor_profiles',
            'graduate_profiles',
            'jobseeker_profiles',
            'student_profiles',
            'company_profiles',
            'personal_access_tokens',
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
            $table->string('avatar_url')->nullable();
            $table->boolean('onboarding_completed')->default(true);
            $table->timestamps();
        });

        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('company_name');
            $table->string('company_location')->nullable();
            $table->boolean('profile_completed')->default(true);
            $table->string('moa_status')->default('Active');
            $table->date('moa_start_date')->nullable();
            $table->date('moa_end_date')->nullable();
            $table->string('status')->default('Active');
            $table->timestamps();
        });

        Schema::create('student_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('program')->nullable();
            $table->string('campus')->nullable();
            $table->string('year_level')->nullable();
            $table->string('section')->nullable();
            $table->string('headline')->nullable();
            $table->string('status')->nullable();
            $table->timestamps();
        });

        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('year_graduated')->nullable();
            $table->string('section')->nullable();
            $table->timestamps();
        });

        Schema::create('jobseeker_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('desired_job_title')->nullable();
            $table->string('headline')->nullable();
            $table->timestamps();
        });

        Schema::create('supervisor_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('position')->nullable();
            $table->timestamps();
        });

        Schema::create('student_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('name');
            $table->integer('level')->default(50);
            $table->string('category')->nullable();
            $table->integer('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->string('company_name')->nullable();
            $table->string('department')->nullable();
            $table->string('location')->nullable();
            $table->text('required_skills')->nullable();
            $table->integer('slots_total')->default(2);
            $table->integer('slots_remaining')->default(2);
            $table->string('duration')->default('600 hours');
            $table->string('status')->default('open');
            $table->timestamps();
        });

        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('ojt_posting_id')->constrained('ojt_postings')->cascadeOnDelete();
            $table->string('status')->default('interested');
            $table->string('initiated_by', 20)->default('student');
            $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('invited_at')->nullable();
            $table->text('invite_message')->nullable();
            $table->timestamp('invite_responded_at')->nullable();
            $table->text('student_message')->nullable();
            $table->text('company_note')->nullable();
            $table->timestamp('resume_viewed_at')->nullable();
            $table->timestamp('company_accepted_at')->nullable();
            $table->timestamp('endorsement_requested_at')->nullable();
            $table->foreignId('endorsed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('endorsed_at')->nullable();
            $table->string('endorsement_letter')->nullable();
            $table->timestamps();
            $table->unique(['student_user_id', 'ojt_posting_id']);
        });

        Schema::create('student_ojt_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status')->default('pending');
            $table->timestamps();
        });

        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('company_name')->nullable();
            $table->string('status')->default('pending');
            $table->timestamps();
        });

        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status')->default('pending');
            $table->decimal('credited_hours', 8, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('job_listings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title');
            $table->string('department')->nullable();
            $table->string('location')->nullable();
            $table->string('employment_type')->default('Full-time');
            $table->text('required_skills')->nullable();
            $table->text('description')->nullable();
            $table->string('status')->default('open');
            $table->timestamps();
        });

        Schema::create('job_applications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_listing_id')->constrained('job_listings')->cascadeOnDelete();
            $table->foreignId('applicant_user_id')->constrained('users')->cascadeOnDelete();
            $table->string('status')->default('applied');
            $table->string('initiated_by', 20)->default('applicant');
            $table->foreignId('invited_by_user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('invited_at')->nullable();
            $table->text('invite_message')->nullable();
            $table->timestamp('invite_responded_at')->nullable();
            $table->integer('match_score')->default(0);
            $table->text('cover_letter')->nullable();
            $table->text('withdrawal_reason')->nullable();
            $table->text('notes')->nullable();
            $table->text('offer_details')->nullable();
            $table->string('offer_decision')->nullable();
            $table->timestamp('offer_decided_at')->nullable();
            $table->timestamps();
            $table->unique(['job_listing_id', 'applicant_user_id']);
        });

        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('type')->default('info');
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();
        });
    }

    private function createCompany(string $email, string $moaStatus = 'Active', bool $profileCompleted = true): array
    {
        $user = User::create(['name' => 'TechCorp HR', 'email' => $email, 'role' => 'company']);
        $profile = CompanyProfile::create([
            'user_id'           => $user->id,
            'company_name'      => 'TechCorp Inc.',
            'profile_completed' => $profileCompleted,
            'moa_status'        => $moaStatus,
            'moa_start_date'    => now()->subMonths(2)->toDateString(),
            'moa_end_date'      => now()->addYears(2)->toDateString(),
            'status'            => 'Active',
        ]);
        return [$user, $profile];
    }

    private function createStudent(string $name, string $email, string $reqStatus = 'verified', array $skills = ['PHP', 'Laravel']): User
    {
        $user = User::create(['name' => $name, 'email' => $email, 'role' => 'student']);
        StudentProfile::create([
            'user_id'    => $user->id,
            'program'    => 'Bachelor of Science in Information Technology',
            'campus'     => 'Alijis Campus',
            'year_level' => '4th Year',
        ]);
        foreach ($skills as $s) {
            StudentSkill::create(['user_id' => $user->id, 'name' => $s, 'level' => 75]);
        }
        if ($reqStatus !== 'unassigned') {
            StudentOjtRequirement::create([
                'student_user_id' => $user->id,
                'status'          => $reqStatus,
            ]);
        }
        return $user;
    }

    public function test_company_can_discover_invite_and_student_accepts_ojt_invitation_expiring_competing_invites(): void
    {
        [$companyA] = $this->createCompany('compa@test.ph');
        [$companyB] = $this->createCompany('compb@test.ph');
        $coord = User::create(['name' => 'BSIT Coordinator', 'email' => 'coord@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create([
            'user_id' => $coord->id,
            'course'  => 'Bachelor of Science in Information Technology',
            'campus'  => 'Alijis Campus',
        ]);

        $student = $this->createStudent('Juan Dela Cruz', 'juan@test.ph', 'verified', ['PHP', 'Laravel', 'MySQL']);
        $postingA = OjtPosting::create([
            'company_user_id' => $companyA->id,
            'title'           => 'Backend Intern',
            'company_name'    => 'TechCorp A',
            'required_skills' => ['PHP', 'Laravel'],
            'slots_total'     => 2,
            'slots_remaining' => 2,
            'duration'        => '600 hours',
            'status'          => 'open',
        ]);
        $postingB = OjtPosting::create([
            'company_user_id' => $companyB->id,
            'title'           => 'Web Intern',
            'company_name'    => 'TechCorp B',
            'required_skills' => ['PHP'],
            'slots_total'     => 2,
            'slots_remaining' => 2,
            'duration'        => '600 hours',
            'status'          => 'open',
        ]);

        // Discovery returns student with match score & ready status
        Sanctum::actingAs($companyA);
        $listRes = $this->getJson("/api/company/candidates?context=ojt&posting_id={$postingA->id}&ready_only=1");
        $listRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.0.id', $student->id)
            ->assertJsonPath('data.0.can_invite', true)
            ->assertJsonPath('data.0.requirements_verified', true);

        // Company A invites student
        $invA = $this->postJson("/api/company/ojt-postings/{$postingA->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'We would love to host you as our Backend Intern.',
        ]);
        $invA->assertCreated()
            ->assertJsonPath('data.status', 'company_invited')
            ->assertJsonPath('data.initiated_by', 'company');

        $interestAId = $invA->json('data.id');

        // Duplicate invite rejected
        $this->postJson("/api/company/ojt-postings/{$postingA->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Duplicate invite test.',
        ])->assertStatus(409);

        // Company B also invites the same student (still unaccepted)
        Sanctum::actingAs($companyB);
        $invB = $this->postJson("/api/company/ojt-postings/{$postingB->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Please join our web engineering team!',
        ])->assertCreated();
        $interestBId = $invB->json('data.id');

        // Student accepts invite A -> moves to endorsement_requested and expires invite B
        Sanctum::actingAs($student);
        $this->postJson("/api/ojt/invitations/{$interestAId}/accept", [
            'message' => 'Thank you! I accept.',
        ])->assertOk();

        $this->assertDatabaseHas('student_ojt_interests', [
            'id'           => $interestAId,
            'status'       => 'endorsement_requested',
            'initiated_by' => 'company',
        ]);
        $this->assertDatabaseHas('student_ojt_interests', [
            'id'     => $interestBId,
            'status' => 'invite_expired',
        ]);
        $this->assertTrue(AppNotification::where('user_id', $coord->id)->where('type', 'endorsement_requested')->exists());
        $this->assertTrue(AppNotification::where('user_id', $companyA->id)->where('type', 'ojt_invite_accepted')->exists());
        $this->assertTrue(AppNotification::where('user_id', $companyB->id)->where('type', 'ojt_invite_expired')->exists());
    }

    public function test_unverified_student_can_receive_invite_with_warning_but_cannot_accept_until_verified(): void
    {
        [$company] = $this->createCompany('comp@test.ph');
        $student = $this->createStudent('Maria Clara', 'maria@test.ph', 'pending');
        $posting = OjtPosting::create([
            'company_user_id' => $company->id,
            'title'           => 'QA Intern',
            'company_name'    => 'TechCorp',
            'slots_total'     => 2,
            'slots_remaining' => 2,
            'duration'        => '600 hours',
            'status'          => 'open',
        ]);

        Sanctum::actingAs($company);
        $inv = $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Please complete your docs and join us.',
        ])->assertCreated();

        $this->assertNotEmpty($inv->json('warnings'));
        $interestId = $inv->json('data.id');

        Sanctum::actingAs($student);
        $this->postJson("/api/ojt/invitations/{$interestId}/accept")
            ->assertStatus(403)
            ->assertJsonPath('code', 'REQUIREMENTS_UNVERIFIED');

        // Verify student's docs -> accept succeeds
        StudentOjtRequirement::where('student_user_id', $student->id)->update(['status' => 'verified']);
        $this->postJson("/api/ojt/invitations/{$interestId}/accept")->assertOk();
    }

    public function test_moa_idor_role_and_decline_reinvite_withdraw_guards(): void
    {
        [$noMoaComp] = $this->createCompany('nomoa@test.ph', 'Pending');
        [$otherComp] = $this->createCompany('other@test.ph', 'Active');
        $student = $this->createStudent('Jose Rizal', 'jose@test.ph', 'verified');

        $posting = OjtPosting::create([
            'company_user_id' => $otherComp->id,
            'title'           => 'UI Intern',
            'company_name'    => 'Other Corp',
            'slots_total'     => 1,
            'slots_remaining' => 1,
            'duration'        => '600 hours',
            'status'          => 'open',
        ]);

        // Student role blocked
        Sanctum::actingAs($student);
        $this->getJson('/api/company/candidates?context=ojt')->assertStatus(403);
        $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Self invite attempt',
        ])->assertStatus(403);

        // Pending MOA blocked
        Sanctum::actingAs($noMoaComp);
        $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'No MOA attempt',
        ])->assertStatus(403);
        $this->postJson('/api/company/employees', [
            'candidate_user_id' => $student->id,
            'job_listing_id'    => 999,
            'start_date'        => now()->toDateString(),
            'salary'            => '25000',
            'employment_status' => 'Probationary',
        ])->assertStatus(403);

        // IDOR check on active-MOA company targeting someone else's posting
        [$thirdComp] = $this->createCompany('third@test.ph', 'Active');
        Sanctum::actingAs($thirdComp);
        $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Cross-company attack',
        ])->assertStatus(404);

        // Valid invite -> decline -> re-invite -> withdraw
        Sanctum::actingAs($otherComp);
        $inv = $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Join our UI team!',
        ])->assertCreated();
        $id = $inv->json('data.id');

        Sanctum::actingAs($student);
        $this->postJson("/api/ojt/invitations/{$id}/decline", ['reason' => 'Already interviewing'])->assertOk();
        $this->assertDatabaseHas('student_ojt_interests', ['id' => $id, 'status' => 'invite_declined']);

        Sanctum::actingAs($otherComp);
        $reinv = $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", [
            'student_user_id' => $student->id,
            'message'         => 'Re-inviting for next batch!',
        ])->assertCreated();
        $this->assertEquals($id, $reinv->json('data.id'));

        $this->deleteJson("/api/company/ojt-postings/{$posting->id}/invites/{$id}")->assertOk();
        $this->assertDatabaseMissing('student_ojt_interests', ['id' => $id]);
    }

    public function test_job_listing_invite_accept_and_no_offer_bypass(): void
    {
        [$company] = $this->createCompany('hiring@test.ph');
        $grad = User::create(['name' => 'Ana Graduate', 'email' => 'ana@test.ph', 'role' => 'graduate']);
        StudentSkill::create(['user_id' => $grad->id, 'name' => 'React', 'level' => 80]);

        $job = JobListing::create([
            'company_user_id' => $company->id,
            'title'           => 'Frontend Engineer',
            'required_skills' => ['React'],
            'status'          => 'open',
        ]);

        Sanctum::actingAs($company);
        $inv = $this->postJson("/api/company/jobs/{$job->id}/invite-candidate", [
            'candidate_user_id' => $grad->id,
            'message'           => 'Interested in inviting you for Frontend Engineer.',
        ])->assertCreated()
          ->assertJsonPath('data.status', 'invited')
          ->assertJsonPath('data.initiated_by', 'company');

        $appId = $inv->json('data.id');

        // Cannot bypass straight to offered before candidate accepts
        $this->patchJson("/api/company/applications/{$appId}/status", ['status' => 'offered'])
            ->assertStatus(422);

        // Candidate accepts invite -> transitions to reviewed
        Sanctum::actingAs($grad);
        $this->postJson("/api/jobseeker/applications/{$appId}/accept-invite")
            ->assertOk();

        $this->assertDatabaseHas('job_applications', [
            'id'           => $appId,
            'status'       => 'reviewed',
            'initiated_by' => 'company',
        ]);
    }
}
