<?php

namespace Tests\Feature;

use App\Models\AppNotification;
use App\Models\CompanyProfile;
use App\Models\JobApplication;
use App\Models\JobListing;
use App\Models\OjtPosting;
use App\Models\OjtRecord;
use App\Models\StudentOjtInterest;
use App\Models\StudentOjtRequirement;
use App\Models\StudentProfile;
use App\Models\SupervisorProfile;
use App\Models\User;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PickAndInviteQaRegressionTest extends TestCase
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
            'app_notifications', 'ojt_pull_out_requests', 'student_ojt_requirements',
            'ojt_records', 'student_skills', 'interviews', 'job_applications', 'job_listings',
            'student_ojt_interests', 'ojt_postings', 'supervisor_profiles',
            'graduate_profiles', 'jobseeker_profiles', 'student_profiles',
            'company_profiles', 'users',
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
            $table->timestamps();
        });
        Schema::create('company_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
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
            $table->foreignId('user_id');
            $table->string('program')->nullable();
            $table->string('campus')->nullable();
            $table->string('year_level')->nullable();
            $table->string('section')->nullable();
            $table->string('headline')->nullable();
            $table->string('approval_status')->default('approved');
            $table->string('status')->nullable();
            $table->timestamps();
        });
        Schema::create('graduate_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('course')->nullable();
            $table->string('campus')->nullable();
            $table->string('year_graduated')->nullable();
            $table->string('section')->nullable();
            $table->string('approval_status')->default('approved');
            $table->timestamps();
        });
        Schema::create('jobseeker_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('desired_job_title')->nullable();
            $table->string('headline')->nullable();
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
        Schema::create('student_skills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('name');
            $table->integer('level')->default(70);
            $table->timestamps();
        });
        Schema::create('ojt_postings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('title');
            $table->string('company_name')->nullable();
            $table->string('department')->nullable();
            $table->string('location')->nullable();
            $table->text('required_skills')->nullable();
            $table->integer('slots_total')->default(1);
            $table->integer('slots_remaining')->default(1);
            $table->string('duration')->default('600 hours');
            $table->string('schedule_type')->nullable();
            $table->string('industry')->nullable();
            $table->string('status')->default('open');
            $table->timestamps();
        });
        Schema::create('student_ojt_interests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->foreignId('ojt_posting_id');
            $table->string('status')->default('interested');
            $table->string('initiated_by', 20)->default('student');
            $table->foreignId('invited_by_user_id')->nullable();
            $table->timestamp('invited_at')->nullable();
            $table->text('invite_message')->nullable();
            $table->timestamp('invite_responded_at')->nullable();
            $table->text('student_message')->nullable();
            $table->text('company_note')->nullable();
            $table->timestamp('resume_viewed_at')->nullable();
            $table->timestamp('company_accepted_at')->nullable();
            $table->timestamp('endorsement_requested_at')->nullable();
            $table->foreignId('endorsed_by')->nullable();
            $table->timestamp('endorsed_at')->nullable();
            $table->string('endorsement_letter')->nullable();
            $table->timestamps();
            $table->unique(['student_user_id', 'ojt_posting_id']);
        });
        Schema::create('student_ojt_requirements', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('status')->default('verified');
            $table->timestamps();
        });
        Schema::create('ojt_records', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('company_name')->nullable();
            $table->string('status')->default('active');
            $table->decimal('completed_hours', 8, 2)->default(0);
            $table->integer('required_hours')->default(600);
            $table->timestamps();
        });
        Schema::create('ojt_pull_out_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_user_id');
            $table->string('status')->default('pending');
            $table->decimal('credited_hours', 8, 2)->default(0);
            $table->timestamps();
        });
        Schema::create('job_listings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('company_user_id');
            $table->string('title');
            $table->string('department')->nullable();
            $table->string('location')->nullable();
            $table->text('required_skills')->nullable();
            $table->string('status')->default('open');
            $table->timestamps();
        });
        Schema::create('job_applications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('job_listing_id');
            $table->foreignId('applicant_user_id');
            $table->string('status')->default('applied');
            $table->string('initiated_by', 20)->default('applicant');
            $table->foreignId('invited_by_user_id')->nullable();
            $table->timestamp('invited_at')->nullable();
            $table->text('invite_message')->nullable();
            $table->timestamp('invite_responded_at')->nullable();
            $table->integer('match_score')->default(0);
            $table->text('cover_letter')->nullable();
            $table->string('custom_resume_url')->nullable();
            $table->date('earliest_start_date')->nullable();
            $table->string('expected_salary')->nullable();
            $table->text('withdrawal_reason')->nullable();
            $table->text('notes')->nullable();
            $table->text('onboarding_checklist')->nullable();
            $table->text('offer_details')->nullable();
            $table->string('offer_decision')->nullable();
            $table->timestamp('offer_decided_at')->nullable();
            $table->timestamps();
            $table->unique(['job_listing_id', 'applicant_user_id']);
        });
        Schema::create('interviews', function (Blueprint $table) {
            $table->id();
            $table->string('type')->nullable();
            $table->date('scheduled_date')->nullable();
            $table->string('scheduled_time')->nullable();
            $table->string('duration')->nullable();
            $table->string('platform')->nullable();
            $table->string('meeting_link')->nullable();
            $table->string('interviewer_name')->nullable();
            $table->text('notes')->nullable();
            $table->unsignedBigInteger('job_application_id')->nullable();
            $table->unsignedBigInteger('company_user_id')->nullable();
            $table->string('status')->default('upcoming');
            $table->timestamps();
        });
        Schema::create('app_notifications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id');
            $table->string('type')->default('info');
            $table->string('title');
            $table->text('message');
            $table->json('data')->nullable();
            $table->boolean('is_read')->default(false);
            $table->timestamps();
        });
    }

    private function makeCompany(string $email, string $moa = 'Active', bool $completed = true): User
    {
        $u = User::create(['name' => $email, 'email' => $email, 'role' => 'company']);
        CompanyProfile::create([
            'user_id'           => $u->id,
            'company_name'      => 'Corp ' . $email,
            'profile_completed' => $completed,
            'moa_status'        => $moa,
            'moa_start_date'    => now()->subMonth()->toDateString(),
            'moa_end_date'      => now()->addYear()->toDateString(),
            'status'            => 'Active',
        ]);
        return $u;
    }

    private function makeStudent(string $name, string $email, array $spOverrides = [], string $reqStatus = 'verified'): User
    {
        $u = User::create(['name' => $name, 'email' => $email, 'role' => 'student']);
        StudentProfile::create(array_merge([
            'user_id'         => $u->id,
            'program'         => 'Bachelor of Science in Information Technology',
            'campus'          => 'Alijis Campus',
            'year_level'      => '4th Year',
            'approval_status' => 'approved',
            'status'          => 'undeployed',
        ], $spOverrides));
        StudentOjtRequirement::create(['student_user_id' => $u->id, 'status' => $reqStatus]);
        return $u;
    }

    public function test_moa_and_candidate_approval_and_completed_ojt_guards(): void
    {
        $compA = $this->makeCompany('a@test.ph', 'Active');
        $compNoMoa = $this->makeCompany('nomoa@test.ph', 'Pending');
        $compIncomplete = $this->makeCompany('inc@test.ph', 'Active', false);

        $posting = OjtPosting::create([
            'company_user_id' => $compA->id, 'title' => 'IT Intern', 'company_name' => 'Corp A',
            'slots_total' => 2, 'slots_remaining' => 2, 'duration' => '400 hours', 'status' => 'open',
        ]);
        $job = JobListing::create([
            'company_user_id' => $compA->id, 'title' => 'Junior Dev', 'status' => 'open',
        ]);

        $sOk = $this->makeStudent('Approved Student', 'ok@test.ph');
        $sPend = $this->makeStudent('Pending Student', 'pend@test.ph', ['approval_status' => 'pending']);
        $sRej = $this->makeStudent('Rejected Student', 'rej@test.ph', ['approval_status' => 'rejected']);
        $sDone = $this->makeStudent('Finished OJT', 'done@test.ph');
        OjtRecord::create(['user_id' => $sDone->id, 'company_name' => 'Old Co', 'status' => 'completed', 'completed_hours' => 600, 'required_hours' => 600]);
        $gPend = User::create(['name' => 'Pending Grad', 'email' => 'gp@test.ph', 'role' => 'graduate']);
        DB::table('graduate_profiles')->insert(['user_id' => $gPend->id, 'approval_status' => 'pending', 'course' => 'BSIT']);

        // Pending-MOA & incomplete-profile companies CANNOT browse candidate directory
        Sanctum::actingAs($compNoMoa);
        $this->getJson('/api/company/candidates?context=ojt')->assertStatus(403)->assertJsonPath('reason', 'moa_required');
        $this->getJson('/api/company/candidates?context=job')->assertStatus(403)->assertJsonPath('reason', 'moa_required');

        Sanctum::actingAs($compIncomplete);
        $this->getJson('/api/company/candidates?context=ojt')->assertStatus(403)->assertJsonPath('reason', 'profile_incomplete');

        // Active company picker excludes pending/rejected accounts and blocks completed-600h student
        Sanctum::actingAs($compA);
        $ojtList = collect($this->getJson("/api/company/candidates?context=ojt&posting_id={$posting->id}&per_page=50")->assertOk()->json('data'))->keyBy('id');
        $this->assertTrue($ojtList->has($sOk->id));
        $this->assertFalse($ojtList->has($sPend->id));
        $this->assertFalse($ojtList->has($sRej->id));
        $this->assertFalse($ojtList[$sDone->id]['can_invite']);

        // Direct API invite attempts are blocked too
        $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", ['student_user_id' => $sPend->id, 'message' => 'Try pending'])
            ->assertStatus(403)->assertJsonPath('code', 'ACCOUNT_NOT_APPROVED');
        $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", ['student_user_id' => $sRej->id, 'message' => 'Try rejected'])
            ->assertStatus(403)->assertJsonPath('code', 'ACCOUNT_NOT_APPROVED');
        $this->postJson("/api/company/ojt-postings/{$posting->id}/invite-student", ['student_user_id' => $sDone->id, 'message' => 'Try finished'])
            ->assertStatus(403)->assertJsonPath('code', 'OJT_COMPLETED');

        // Job picker excludes pending student & pending graduate
        $jobList = collect($this->getJson("/api/company/candidates?context=job&posting_id={$job->id}&per_page=50")->assertOk()->json('data'))->keyBy('id');
        $this->assertTrue($jobList->has($sOk->id));
        $this->assertFalse($jobList->has($sPend->id));
        $this->assertFalse($jobList->has($gPend->id));

        // OjtController::postings returns real stored duration (400 hours, NOT hardcoded 600!)
        Sanctum::actingAs($sOk);
        $pRes = $this->getJson('/api/ojt/postings')->assertOk();
        $row = collect($pRes->json('data'))->firstWhere('id', $posting->id);
        $this->assertSame('400 hours', $row['duration']);
    }

    public function test_single_slot_reservation_auto_expiry_cross_context_and_reapply_and_withdraw_notifs(): void
    {
        $comp = $this->makeCompany('a@test.ph', 'Active');
        $coord = User::create(['name' => 'Coord', 'email' => 'coord@test.ph', 'role' => 'supervisor']);
        SupervisorProfile::create(['user_id' => $coord->id, 'course' => 'Bachelor of Science in Information Technology', 'campus' => 'Alijis Campus']);

        $posting1 = OjtPosting::create([
            'company_user_id' => $comp->id, 'title' => 'Single Slot OJT', 'company_name' => 'Corp A',
            'slots_total' => 1, 'slots_remaining' => 1, 'duration' => '600 hours', 'status' => 'open',
        ]);
        $job = JobListing::create([
            'company_user_id' => $comp->id, 'title' => 'Dev Role', 'status' => 'open',
        ]);

        $s1 = $this->makeStudent('Student One', 's1@test.ph');
        $s2 = $this->makeStudent('Student Two', 's2@test.ph');
        $s3 = $this->makeStudent('Student Three', 's3@test.ph');

        Sanctum::actingAs($comp);
        $inv1 = $this->postJson("/api/company/ojt-postings/{$posting1->id}/invite-student", ['student_user_id' => $s1->id, 'message' => 'Invite 1'])->assertCreated()->json('data.id');
        $inv2 = $this->postJson("/api/company/ojt-postings/{$posting1->id}/invite-student", ['student_user_id' => $s2->id, 'message' => 'Invite 2'])->assertCreated()->json('data.id');
        $inv3 = $this->postJson("/api/company/ojt-postings/{$posting1->id}/invite-student", ['student_user_id' => $s3->id, 'message' => 'Invite 3'])->assertCreated()->json('data.id');
        $s1JobInv = $this->postJson("/api/company/jobs/{$job->id}/invite-candidate", ['candidate_user_id' => $s1->id, 'message' => 'Job invite'])->assertCreated()->json('data.id');

        // Company cannot "reject" its own pending OJT invite
        $this->patchJson("/api/company/applications/ojt_{$inv3}/status", ['status' => 'rejected'])->assertStatus(422);

        // Withdraw inv3 -> old invite notification cleared AND withdrawn notification sent!
        $this->assertTrue(AppNotification::where('user_id', $s3->id)->where('type', 'ojt_invitation_received')->exists());
        $this->deleteJson("/api/company/ojt-postings/{$posting1->id}/invites/{$inv3}")->assertOk();
        $this->assertFalse(AppNotification::where('user_id', $s3->id)->where('type', 'ojt_invitation_received')->exists());
        $this->assertTrue(AppNotification::where('user_id', $s3->id)->where('type', 'ojt_invite_withdrawn')->exists());

        // s2 tries expressInterest while invited -> helpful INVITATION_PENDING 409 message
        Sanctum::actingAs($s2);
        $this->postJson("/api/ojt/interest/{$posting1->id}")
            ->assertStatus(409)
            ->assertJsonPath('code', 'INVITATION_PENDING');

        // s1 accepts inv1 -> reserves slot (slots_remaining=0), expires s2's pending invite on same posting, AND expires s1's pending Job invite!
        Sanctum::actingAs($s1);
        $this->postJson("/api/ojt/invitations/{$inv1}/accept")->assertOk();
        $this->assertSame(0, $posting1->fresh()->calculateSlotsRemaining());
        $this->assertSame(0, $posting1->fresh()->slots_remaining);
        $this->assertSame('invite_expired', StudentOjtInterest::find($inv2)->status);
        $this->assertSame('invite_expired', JobApplication::find($s1JobInv)->status);

        // s2 cannot accept expired inv2 (404 since no longer company_invited)
        Sanctum::actingAs($s2);
        $this->postJson("/api/ojt/invitations/{$inv2}/accept")->assertStatus(404);

        // While interview_scheduled, the slot MUST remain reserved and student MUST stay active OJT
        StudentOjtInterest::where('id', $inv1)->update(['status' => 'interview_scheduled']);
        $this->assertSame(0, $posting1->fresh()->calculateSlotsRemaining());
        $this->assertTrue(\App\Services\PlacementEligibilityService::hasActiveOjt($s1->id));

        // Supervisor rejects s1's endorsement (reset to endorsement_requested first) -> releases slot back to 1!
        StudentOjtInterest::where('id', $inv1)->update(['status' => 'endorsement_requested']);
        Sanctum::actingAs($coord);
        $this->postJson("/api/supervisor/reject/{$inv1}")->assertOk();
        $this->assertSame(1, $posting1->fresh()->slots_remaining);

        // s2 sees is_interested=false & interest_status='invite_expired' on GET /ojt/postings (so UI shows Re-apply)
        Sanctum::actingAs($s2);
        $pRow = collect($this->getJson('/api/ojt/postings')->assertOk()->json('data'))->firstWhere('id', $posting1->id);
        $this->assertFalse($pRow['is_interested']);
        $this->assertSame('invite_expired', $pRow['interest_status']);

        // s2 can now re-apply on their own after invite_expired!
        $this->postJson("/api/ojt/interest/{$posting1->id}", ['message' => 'Applying now!'])->assertOk();
        $this->assertDatabaseHas('student_ojt_interests', [
            'id' => $inv2, 'status' => 'interested', 'initiated_by' => 'student',
        ]);
    }

    public function test_unaccepted_job_invite_blocks_all_status_bypasses_and_allows_reapply_and_withdraw_notifs(): void
    {
        $comp = $this->makeCompany('jobs@test.ph', 'Active');
        $job = JobListing::create(['company_user_id' => $comp->id, 'title' => 'Engineer', 'status' => 'open']);
        $grad = User::create(['name' => 'Grad User', 'email' => 'gu@test.ph', 'role' => 'graduate']);
        $stud = $this->makeStudent('Job Student', 'js@test.ph');

        Sanctum::actingAs($comp);
        $appId = $this->postJson("/api/company/jobs/{$job->id}/invite-candidate", [
            'candidate_user_id' => $grad->id, 'message' => 'Please consider joining us!',
        ])->assertCreated()->json('data.id');

        // ALL status jumps, interview scheduling, onboarding verify, and finalize hire MUST fail with 422
        foreach (['reviewed', 'offered', 'onboarding', 'hired', 'rejected', 'withdrawn'] as $badStatus) {
            $this->patchJson("/api/company/applications/{$appId}/status", ['status' => $badStatus])->assertStatus(422);
        }
        $this->postJson("/api/company/applications/{$appId}/interview", [
            'type' => 'Online', 'scheduled_date' => now()->addDays(2)->toDateString(), 'scheduled_time' => '10:00',
        ])->assertStatus(422);
        $this->postJson("/api/company/applications/{$appId}/onboarding-verify", [
            'document_type' => 'nbi_clearance', 'action' => 'approved',
        ])->assertStatus(422);
        $this->postJson("/api/company/applications/{$appId}/finalize-hire")->assertStatus(422);
        $this->assertSame('invited', JobApplication::find($appId)->status);

        // Graduate declines -> then re-applies cleanly via POST /jobseeker/apply/{id}
        Sanctum::actingAs($grad);
        $this->postJson("/api/jobseeker/applications/{$appId}/decline-invite", ['reason' => 'Busy'])->assertOk();
        $this->postJson("/api/jobseeker/apply/{$job->id}", ['cover_letter' => 'Ready now!'])->assertCreated();
        $this->assertDatabaseHas('job_applications', [
            'id' => $appId, 'status' => 'applied', 'initiated_by' => 'applicant',
        ]);

        // Student job invite withdraw clears old notif & sends job_invite_withdrawn; also pending invite blocks apply with INVITATION_PENDING
        Sanctum::actingAs($comp);
        $sAppId = $this->postJson("/api/company/jobs/{$job->id}/invite-candidate", [
            'candidate_user_id' => $stud->id, 'message' => 'Student role invite!',
        ])->assertCreated()->json('data.id');

        Sanctum::actingAs($stud);
        $this->postJson("/api/student/apply/{$job->id}")
            ->assertStatus(409)
            ->assertJsonPath('code', 'INVITATION_PENDING');

        Sanctum::actingAs($comp);
        $this->assertTrue(AppNotification::where('user_id', $stud->id)->where('type', 'job_invitation_received')->exists());
        $this->deleteJson("/api/company/jobs/{$job->id}/invites/{$sAppId}")->assertOk();
        $this->assertFalse(AppNotification::where('user_id', $stud->id)->where('type', 'job_invitation_received')->exists());
        $this->assertTrue(AppNotification::where('user_id', $stud->id)->where('type', 'job_invite_withdrawn')->exists());

        // Even if a company's MOA later expires, it can still withdraw a pending invite it previously sent
        $stud2 = $this->makeStudent('Late Withdraw', 'lw@test.ph');
        $lateAppId = $this->postJson("/api/company/jobs/{$job->id}/invite-candidate", [
            'candidate_user_id' => $stud2->id, 'message' => 'Before expiry!',
        ])->assertCreated()->json('data.id');
        CompanyProfile::where('user_id', $comp->id)->update(['moa_status' => 'Expired']);
        $this->deleteJson("/api/company/jobs/{$job->id}/invites/{$lateAppId}")->assertOk();
    }
}
