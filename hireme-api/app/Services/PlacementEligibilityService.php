<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\JobApplication;
use App\Models\JobListing;
use App\Models\OjtPosting;
use App\Models\OjtPullOutRequest;
use App\Models\OjtRecord;
use App\Models\StudentOjtInterest;
use App\Models\StudentOjtRequirement;
use App\Models\User;
use Illuminate\Support\Facades\Schema;

class PlacementEligibilityService
{
    public const DEFAULT_CURRICULUM_HOURS = 600;

    public const ACTIVE_OJT_INTEREST_STATUSES = [
        'endorsement_requested',
        'endorsed',
        'interview_scheduled',
        'company_accepted',
        'ojt_confirmed',
        'ojt_started',
        'accepted',
    ];

    public static function parsePostingHours(?string $duration, int $default = self::DEFAULT_CURRICULUM_HOURS): int
    {
        if (!$duration) {
            return $default;
        }
        if (preg_match('/(\d+)\s*h(?:ours?|rs?)/i', $duration, $m)) {
            return (int) $m[1];
        }
        if (preg_match('/^\s*(\d+)\s*$/', trim($duration), $m)) {
            return (int) $m[1];
        }
        return $default;
    }

    public static function getRemainingCurriculumHours(int $studentUserId, ?int $curriculumTarget = null): array
    {
        if ($curriculumTarget === null) {
            $student = User::with('studentProfile')->find($studentUserId);
            $curriculumTarget = OjtHourSettingsService::resolveForUser($student)['total_required_hours'];
        }
        $accredited = 0.0;
        if (Schema::hasTable('ojt_pull_out_requests')) {
            $accredited = (float) OjtPullOutRequest::where('student_user_id', $studentUserId)
                ->where('status', 'approved')
                ->sum('credited_hours');
        }

        return [
            'target'     => $curriculumTarget,
            'accredited' => $accredited,
            'remaining'  => max(0, $curriculumTarget - $accredited),
        ];
    }

    public static function getRequirementStatus(int $studentUserId): array
    {
        if (!Schema::hasTable('student_ojt_requirements')) {
            return [
                'status'   => 'unassigned',
                'verified' => false,
                'message'  => 'Your OJT Coordinator must first assign, review, and verify your pre-deployment requirements packet before you can apply for OJT slots.',
            ];
        }

        $latestReq = StudentOjtRequirement::where('student_user_id', $studentUserId)
            ->orderByDesc('id')
            ->first();

        $status = $latestReq?->status ?? 'unassigned';
        $verified = $status === 'verified';

        $msg = match ($status) {
            'verified'       => 'Pre-deployment requirements verified.',
            'submitted'      => 'OJT requirements have been submitted and are awaiting review & verification by the OJT Coordinator.',
            'needs_revision' => 'OJT requirements need revision per the coordinator\'s feedback.',
            'pending'        => 'OJT requirements must be submitted and verified by the OJT Coordinator.',
            default          => 'OJT Coordinator must first assign, review, and verify the student\'s pre-deployment requirements packet.',
        };

        return [
            'status'   => $status,
            'verified' => $verified,
            'message'  => $msg,
        ];
    }

    public static function hasActiveOjt(int $userId): bool
    {
        $hasActiveInterest = false;
        if (Schema::hasTable('student_ojt_interests')) {
            $hasActiveInterest = StudentOjtInterest::where('student_user_id', $userId)
                ->whereIn('status', self::ACTIVE_OJT_INTEREST_STATUSES)
                ->exists();
        }

        if ($hasActiveInterest) {
            return true;
        }

        if (Schema::hasTable('ojt_records')) {
            return OjtRecord::where('user_id', $userId)
                ->where('status', 'active')
                ->exists();
        }

        return false;
    }

    public static function hasCompletedOjt(int $userId): bool
    {
        if (!Schema::hasTable('ojt_records')) {
            return false;
        }

        $user = User::with('studentProfile')->find($userId);
        $isAlumni = ($user && ($user->role === 'graduate' || strtolower((string) ($user->studentProfile?->status ?? '')) === 'alumni'));
        if ($isAlumni) {
            return true;
        }

        if (Schema::hasColumn('ojt_records', 'completed_hours') && Schema::hasColumn('ojt_records', 'required_hours')) {
            $record = OjtRecord::where('user_id', $userId)->latest('id')->first();
            if ($record) {
                $curriculumTarget = OjtHourSettingsService::resolveForUser($user)['total_required_hours'];
                $rawRequired = $record->required_hours !== null ? (int) $record->required_hours : null;
                $completed = (float) ($record->completed_hours ?? 0);
                $accredited = self::getRemainingCurriculumHours($userId, $curriculumTarget)['accredited'];

                if ($rawRequired !== null && $rawRequired === 0 && $accredited >= $curriculumTarget) {
                    return true;
                }
                if ($accredited > 0 && $rawRequired !== null && $rawRequired > 0 && $rawRequired < $curriculumTarget) {
                    return $completed >= $rawRequired;
                }
                $required = ($rawRequired !== null && $rawRequired > 0) ? $rawRequired : $curriculumTarget;
                return $required > 0 && ($completed + $accredited) >= $required;
            }
        }

        if (OjtRecord::where('user_id', $userId)->where('status', 'completed')->exists()) {
            return true;
        }

        return false;
    }

    public static function isAccountApproved(User $user): array
    {
        if ($user->role === 'student') {
            $status = strtolower((string) ($user->studentProfile?->approval_status ?? 'approved'));
            if (in_array($status, ['pending', 'rejected'], true)) {
                return [
                    'approved' => false,
                    'reason'   => $status === 'rejected'
                        ? 'This student account was rejected and cannot be invited.'
                        : 'This student account is still pending approval.',
                ];
            }
        } elseif ($user->role === 'graduate') {
            $status = strtolower((string) ($user->graduateProfile?->approval_status ?? 'approved'));
            if (in_array($status, ['pending', 'rejected'], true)) {
                return [
                    'approved' => false,
                    'reason'   => $status === 'rejected'
                        ? 'This graduate account was rejected and cannot be invited.'
                        : 'This graduate account is still pending approval.',
                ];
            }
        }

        return ['approved' => true, 'reason' => null];
    }

    public static function isHired(int $userId): bool
    {
        if (!Schema::hasTable('job_applications')) {
            return false;
        }

        return JobApplication::where('applicant_user_id', $userId)
            ->where('status', 'hired')
            ->exists();
    }

    /**
     * Evaluate whether a student is eligible to participate in an OJT posting.
     *
     * When $requireVerifiedDocs is false (company invite creation), students with
     * unverified requirements can still receive an invitation with a warning so
     * they can finish uploading/verifying documents before accepting.
     */
    public static function evaluateOjtEligibility(User $student, OjtPosting $posting, bool $requireVerifiedDocs = true): array
    {
        $hoursInfo = self::getRemainingCurriculumHours($student->id);
        $postingHours = self::parsePostingHours($posting->duration);
        $reqInfo = self::getRequirementStatus($student->id);
        $warnings = [];

        $base = [
            'eligible'           => false,
            'can_invite'         => false,
            'requirement_status' => $reqInfo['status'],
            'requirements_verified' => $reqInfo['verified'],
            'remaining_hours'    => $hoursInfo['remaining'],
            'accredited_hours'   => $hoursInfo['accredited'],
            'posting_hours'      => $postingHours,
            'blocker_code'       => null,
            'blocker_message'    => null,
            'http_status'        => 422,
            'warnings'           => [],
        ];

        if ($student->role !== 'student') {
            $base['blocker_code'] = 'INVALID_ROLE';
            $base['blocker_message'] = 'Only active student accounts can be invited to OJT postings.';
            return $base;
        }

        $sp = $student->studentProfile;
        $isAlumniStudent = strtolower((string) ($sp?->status ?? '')) === 'alumni'
            || str_contains(strtolower((string) ($sp?->year_level ?? '')), 'graduat')
            || (Schema::hasTable('graduate_profiles') && $student->graduateProfile()->exists());
        if ($isAlumniStudent) {
            $base['blocker_code'] = 'INVALID_ROLE';
            $base['blocker_message'] = 'Graduated / alumni accounts cannot be invited to OJT postings.';
            return $base;
        }

        $approval = self::isAccountApproved($student);
        if (!$approval['approved']) {
            $base['blocker_code'] = 'ACCOUNT_NOT_APPROVED';
            $base['blocker_message'] = $approval['reason'];
            $base['http_status'] = 403;
            return $base;
        }

        if ($posting->status === 'closed' || $posting->status === 'draft') {
            $base['blocker_code'] = 'POSTING_NOT_OPEN';
            $base['blocker_message'] = $posting->status === 'draft'
                ? 'Publish this OJT posting before inviting students.'
                : 'This OJT posting is closed.';
            return $base;
        }

        $remainingSlots = $posting->calculateSlotsRemaining();
        if ($remainingSlots <= 0) {
            if ($posting->slots_remaining !== 0) {
                $posting->slots_remaining = 0;
                $posting->saveQuietly();
            }
            $base['blocker_code'] = 'NO_SLOTS_AVAILABLE';
            $base['blocker_message'] = 'This OJT listing has no available slots remaining.';
            return $base;
        }

        if (self::hasCompletedOjt($student->id)) {
            $base['blocker_code'] = 'OJT_COMPLETED';
            $base['blocker_message'] = 'This student has already completed their required OJT hours.';
            $base['http_status'] = 403;
            return $base;
        }

        if (self::hasActiveOjt($student->id)) {
            $base['blocker_code'] = 'ACTIVE_OJT';
            $base['blocker_message'] = 'This student already has an active or confirmed OJT placement.';
            $base['http_status'] = 403;
            return $base;
        }

        if (self::isHired($student->id)) {
            $base['blocker_code'] = 'ALREADY_HIRED';
            $base['blocker_message'] = 'This student is currently hired for a job and cannot start OJT.';
            $base['http_status'] = 403;
            return $base;
        }

        if ($postingHours < $hoursInfo['remaining']) {
            $creditNote = $hoursInfo['accredited'] > 0
                ? " ({$hoursInfo['accredited']} hours accredited from prior OJT)"
                : '';
            $base['blocker_code'] = 'INSUFFICIENT_HOURS';
            $base['blocker_message'] = "This OJT listing offers {$postingHours} hours, but the student requires at least {$hoursInfo['remaining']} remaining hours{$creditNote}.";
            return $base;
        }

        if (!$reqInfo['verified']) {
            if ($requireVerifiedDocs) {
                $base['blocker_code'] = 'REQUIREMENTS_UNVERIFIED';
                $base['blocker_message'] = $reqInfo['message'];
                $base['http_status'] = 403;
                return $base;
            }
            $warnings[] = $reqInfo['message'] . ' The student must be verified before accepting this invitation.';
        }

        $base['eligible'] = $reqInfo['verified'];
        $base['can_invite'] = true;
        $base['warnings'] = $warnings;
        $base['http_status'] = 200;
        return $base;
    }

    public static function evaluateJobEligibility(User $candidate, JobListing $job): array
    {
        $base = [
            'eligible'        => false,
            'can_invite'      => false,
            'blocker_code'    => null,
            'blocker_message' => null,
            'http_status'     => 422,
        ];

        if (!in_array($candidate->role, ['student', 'graduate', 'jobseeker'], true)) {
            $base['blocker_code'] = 'INVALID_ROLE';
            $base['blocker_message'] = 'Only student, graduate, or jobseeker accounts can be invited to job listings.';
            return $base;
        }

        $approval = self::isAccountApproved($candidate);
        if (!$approval['approved']) {
            $base['blocker_code'] = 'ACCOUNT_NOT_APPROVED';
            $base['blocker_message'] = $approval['reason'];
            $base['http_status'] = 403;
            return $base;
        }

        if ($job->status !== 'open') {
            $base['blocker_code'] = 'JOB_NOT_OPEN';
            $base['blocker_message'] = 'Only open job listings can send candidate invitations.';
            return $base;
        }

        $isAlumni = ($candidate->role === 'graduate' || $candidate->studentProfile?->status === 'alumni');
        if (!$isAlumni && self::hasActiveOjt($candidate->id)) {
            $base['blocker_code'] = 'ACTIVE_OJT';
            $base['blocker_message'] = 'This student currently has an active OJT training and cannot apply for jobs.';
            $base['http_status'] = 403;
            return $base;
        }

        if (self::isHired($candidate->id)) {
            $base['blocker_code'] = 'ALREADY_HIRED';
            $base['blocker_message'] = 'This candidate is currently employed and cannot be invited to another position.';
            $base['http_status'] = 403;
            return $base;
        }

        $base['eligible'] = true;
        $base['can_invite'] = true;
        $base['http_status'] = 200;
        return $base;
    }

    public static function getCompanyOjtInviteCap(OjtPosting $posting): int
    {
        return max((int) ($posting->slots_total ?? 1) * 3, 10);
    }

    public static function getCompanyJobInviteCap(JobListing $job): int
    {
        return 25;
    }

    /**
     * Auto-expire other pending company_invited OJT records when a student accepts one
     * or is placed elsewhere.
     */
    public static function expireOtherPendingOjtInvites(int $studentUserId, ?int $exceptInterestId = null, ?string $studentName = null): int
    {
        $query = StudentOjtInterest::where('student_user_id', $studentUserId)
            ->where('status', 'company_invited')
            ->with('posting');

        if ($exceptInterestId !== null) {
            $query->where('id', '!=', $exceptInterestId);
        }

        $invites = $query->get();
        if ($invites->isEmpty()) {
            return 0;
        }

        $displayName = $studentName ?: (User::where('id', $studentUserId)->value('name') ?? 'The student');

        foreach ($invites as $invite) {
            $invite->update([
                'status'              => 'invite_expired',
                'invite_responded_at' => now(),
            ]);

            if ($invite->posting) {
                AppNotification::send(
                    $invite->posting->company_user_id,
                    'ojt_invite_expired',
                    'OJT Invitation Expired',
                    "{$displayName} accepted another OJT placement, so your invitation for \"{$invite->posting->title}\" has expired.",
                    ['posting_id' => $invite->ojt_posting_id, 'interest_id' => $invite->id]
                );
            }
        }

        return $invites->count();
    }

    /**
     * Auto-expire other pending invited job applications when a candidate accepts another offer/invite
     * or starts an OJT placement.
     */
    public static function expireOtherPendingJobInvites(int $candidateUserId, ?int $exceptApplicationId = null, ?string $candidateName = null, ?string $reason = null): int
    {
        if (!Schema::hasTable('job_applications')) {
            return 0;
        }

        $query = JobApplication::where('applicant_user_id', $candidateUserId)
            ->where('status', 'invited')
            ->with('jobListing');

        if ($exceptApplicationId !== null) {
            $query->where('id', '!=', $exceptApplicationId);
        }

        $invites = $query->get();
        if ($invites->isEmpty()) {
            return 0;
        }

        $displayName = $candidateName ?: (User::where('id', $candidateUserId)->value('name') ?? 'The candidate');
        $reasonPhrase = $reason ?: 'accepted another opportunity';

        foreach ($invites as $invite) {
            $invite->update([
                'status'              => 'invite_expired',
                'invite_responded_at' => now(),
            ]);

            if ($invite->jobListing) {
                AppNotification::send(
                    $invite->jobListing->company_user_id,
                    'job_invite_expired',
                    'Job Invitation Expired',
                    "{$displayName} {$reasonPhrase}, so your invitation for \"{$invite->jobListing->title}\" has expired.",
                    ['job_id' => $invite->job_listing_id, 'application_id' => $invite->id]
                );
            }
        }

        return $invites->count();
    }

    /**
     * Auto-expire remaining pending company_invited rows on a posting whose slots just hit 0.
     */
    public static function expirePendingOjtInvitesForFullPosting(OjtPosting $posting): int
    {
        if ($posting->calculateSlotsRemaining() > 0) {
            return 0;
        }

        $pending = StudentOjtInterest::where('ojt_posting_id', $posting->id)
            ->where('status', 'company_invited')
            ->get();

        if ($pending->isEmpty()) {
            return 0;
        }

        foreach ($pending as $invite) {
            $invite->update([
                'status'              => 'invite_expired',
                'invite_responded_at' => now(),
            ]);

            AppNotification::send(
                $invite->student_user_id,
                'ojt_invite_expired',
                'OJT Invitation Expired',
                "All available slots for \"{$posting->title}\" at {$posting->company_name} have been filled, so this invitation has expired.",
                ['posting_id' => $posting->id, 'interest_id' => $invite->id]
            );
        }

        return $pending->count();
    }

    /**
     * Remove stale invitation notifications for a specific withdrawn invite (DB-dialect safe).
     */
    public static function clearInvitationNotifications(int $userId, string $notifType, string $idKey, int $recordId): void
    {
        if (!Schema::hasTable('app_notifications')) {
            return;
        }

        $notifs = AppNotification::where('user_id', $userId)
            ->where('type', $notifType)
            ->get();

        foreach ($notifs as $notif) {
            $data = is_array($notif->data) ? $notif->data : [];
            if (isset($data[$idKey]) && (int) $data[$idKey] === $recordId) {
                $notif->delete();
            }
        }
    }
}
