<?php

namespace App\Http\Controllers;

use App\Models\OjtPosting;
use App\Models\StudentOjtInterest;
use App\Models\StudentProfile;
use App\Models\AppNotification;
use App\Models\User;
use App\Services\CourseNormalizer;
use App\Services\PlacementEligibilityService;
use App\Services\RecommendationService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class OjtController extends Controller
{
    /**
     * GET /ojt/postings
     * List all non-closed OJT postings for students to browse.
     * Marks which ones the authenticated student has already shown interest in.
     */
    public function postings(Request $request)
    {
        $user = $request->user();

        $query = OjtPosting::where('status', '!=', 'closed')
                           ->where('status', '!=', 'draft')
                           ->latest();

        if ($request->filled('industry')) {
            $query->where('industry', $request->industry);
        }
        if ($request->filled('schedule_type')) {
            $query->where('schedule_type', $request->schedule_type);
        }
        if ($request->filled('status')) {
            $query->where('status', $request->status);
        }
        if ($request->filled('search')) {
            $search = mb_strtolower($request->search);
            $query->where(function ($q) use ($search) {
                $q->whereRaw('LOWER(title) LIKE ?', ["%{$search}%"])
                  ->orWhereRaw('LOWER(company_name) LIKE ?', ["%{$search}%"])
                  ->orWhereRaw('LOWER(department) LIKE ?', ["%{$search}%"])
                  ->orWhereRaw('LOWER(industry) LIKE ?', ["%{$search}%"]);
            });
        }

        $postings = $query
            ->with(['interests' => fn($q) => $q->whereIn('status', OjtPosting::OCCUPYING_STATUSES)])
            ->withCount('interests')
            ->get();

        // Which postings has this student currently applied to or been invited to?
        // Declined/expired invites stay in $myStatuses for history but should NOT block re-applying.
        $myStatuses = StudentOjtInterest::where('student_user_id', $user->id)
            ->pluck('status', 'ojt_posting_id')
            ->toArray();

        $myInterestIds = array_keys(array_filter(
            $myStatuses,
            fn ($st) => !in_array($st, ['invite_declined', 'invite_expired'], true)
        ));

        // Student skills for matching calculation
        $userSkills = \App\Models\StudentSkill::where('user_id', $user->id)
            ->pluck('name')
            ->toArray();

        return response()->json([
            'success' => true,
            'data'    => $postings->map(function ($p) use ($myInterestIds, $myStatuses, $userSkills) {
                $occupiedCount = $p->interests->count();
                $slotsTotal = (int) ($p->slots_total ?? 1);
                $slotsRemaining = max(0, $slotsTotal - $occupiedCount);
                if ($p->slots_remaining !== $slotsRemaining) {
                    $p->slots_remaining = $slotsRemaining;
                    $p->saveQuietly();
                }

                $required = $p->required_skills ?? [];
                if (is_string($required)) {
                    $required = json_decode($required, true) ?? [];
                }
                $matchResult = \App\Services\SkillNormalizer::match($userSkills, (array) $required);
                $matched     = $matchResult['matched_canonical'];
                $score       = $matchResult['match_score'];
                $rec         = RecommendationService::classify($score);

                return array_merge($p->toArray(), [
                    'slots_total'          => $slotsTotal,
                    'slots_remaining'      => $slotsRemaining,
                    'occupied_slots'       => $occupiedCount,
                    'is_full'              => $slotsRemaining <= 0,
                    'duration'             => $p->duration ?: (\App\Services\OjtHourSettingsService::getGlobal()['total_required_hours'] . ' hours'),
                    'is_interested'        => in_array($p->id, $myInterestIds),
                    'interest_status'      => $myStatuses[$p->id] ?? null,
                    'posted_date'          => $p->created_at->diffForHumans(),
                    'required_skills'      => $required,
                    'matched_skills'       => $matched,
                    'match_score'          => $score,
                    'match_tier'           => $rec['tier'],
                    'recommendation_label' => $rec['short_label'],
                    'match_recommendation' => $rec,
                ]);
            }),
        ]);
    }

    /**
     * POST /ojt/interest/{id}
     * Student expresses interest in an OJT posting.
     */
    public function expressInterest(Request $request, $id)
    {
        $user    = $request->user();
        $posting = OjtPosting::findOrFail($id);

        if ($posting->status === 'closed') {
            return response()->json(['success' => false, 'message' => 'This posting is closed.'], 422);
        }

        $eligibility = PlacementEligibilityService::evaluateOjtEligibility($user, $posting, requireVerifiedDocs: true);
        if (!$eligibility['eligible']) {
            $payload = [
                'success' => false,
                'code'    => $eligibility['blocker_code'],
                'message' => $eligibility['blocker_message'],
            ];
            if ($eligibility['blocker_code'] === 'REQUIREMENTS_UNVERIFIED') {
                $payload['requirement_status'] = $eligibility['requirement_status'];
            }
            return response()->json($payload, $eligibility['http_status']);
        }

        $existing = StudentOjtInterest::where('student_user_id', $user->id)
            ->where('ojt_posting_id', $id)
            ->first();

        if ($existing) {
            if ($existing->status === 'company_invited') {
                return response()->json([
                    'success' => false,
                    'code'    => 'INVITATION_PENDING',
                    'message' => 'This company has already invited you to this OJT slot. Open My Applications to accept or decline the invitation.',
                ], 409);
            }

            if (in_array($existing->status, ['invite_declined', 'invite_expired'], true)) {
                $existing->update([
                    'status'              => 'interested',
                    'initiated_by'        => 'student',
                    'invite_responded_at' => null,
                    'student_message'     => $request->message,
                ]);
                $interest = $existing;
            } else {
                return response()->json(['success' => false, 'message' => 'You have already expressed interest in this posting.'], 409);
            }
        } else {
            $interest = StudentOjtInterest::create([
                'student_user_id' => $user->id,
                'ojt_posting_id'  => $id,
                'status'          => 'interested',
                'initiated_by'    => 'student',
                'student_message' => $request->message,
            ]);
        }

        // Notify the company that a student applied
        AppNotification::send(
            $posting->company_user_id,
            'student_applied',
            'New OJT Application',
            "{$user->name} applied to your OJT posting \"{$posting->title}\".",
            ['interest_id' => $interest->id, 'posting_id' => $posting->id, 'student_name' => $user->name]
        );

        return response()->json(['success' => true, 'message' => 'Interest recorded. Your OJT Coordinator will review and endorse you to the company.']);
    }

    /**
     * DELETE /ojt/interest/{id}
     * Student withdraws interest (only while status is still 'interested').
     */
    public function removeInterest(Request $request, $id)
    {
        $deleted = StudentOjtInterest::where('student_user_id', $request->user()->id)
            ->where('ojt_posting_id', $id)
            ->where('status', 'interested') // can only withdraw before being endorsed
            ->delete();

        if (!$deleted) {
            return response()->json(['success' => false, 'message' => 'Cannot withdraw — you may already be endorsed.'], 422);
        }

        return response()->json(['success' => true]);
    }

    /**
     * POST /ojt/invitations/{interestId}/accept
     * Student accepts a company-initiated OJT invitation.
     * Re-validates eligibility (including verified requirements & open slots)
     * and transitions directly to endorsement_requested so the coordinator
     * can issue the official endorsement letter.
     */
    public function acceptInvitation(Request $request, $interestId)
    {
        $user = $request->user();
        $validated = $request->validate([
            'message' => ['nullable', 'string', 'max:1000'],
        ]);

        $interest = StudentOjtInterest::where('id', $interestId)
            ->where('student_user_id', $user->id)
            ->where('status', 'company_invited')
            ->with(['posting', 'student.studentProfile'])
            ->firstOrFail();

        $eligibilityError = null;
        $posting = null;

        DB::transaction(function () use ($interest, $user, $validated, &$eligibilityError, &$posting) {
            $posting = OjtPosting::where('id', $interest->ojt_posting_id)
                ->lockForUpdate()
                ->first();

            if (!$posting) {
                $eligibilityError = [
                    'success' => false,
                    'message' => 'This OJT posting is no longer available.',
                    'status'  => 404,
                ];
                return;
            }

            $eligibility = PlacementEligibilityService::evaluateOjtEligibility($user, $posting, requireVerifiedDocs: true);
            if (!$eligibility['eligible']) {
                $payload = [
                    'success' => false,
                    'code'    => $eligibility['blocker_code'],
                    'message' => $eligibility['blocker_message'],
                    'status'  => $eligibility['http_status'],
                ];
                if ($eligibility['blocker_code'] === 'REQUIREMENTS_UNVERIFIED') {
                    $payload['requirement_status'] = $eligibility['requirement_status'];
                }
                $eligibilityError = $payload;
                return;
            }

            $interest->update([
                'status'                   => 'endorsement_requested',
                'invite_responded_at'      => now(),
                'company_accepted_at'      => $interest->company_accepted_at ?? now(),
                'endorsement_requested_at' => now(),
                'student_message'          => $validated['message'] ?? $interest->student_message,
            ]);

            $posting->syncSlotsRemaining();
            PlacementEligibilityService::expireOtherPendingOjtInvites($user->id, $interest->id, $user->name);
            PlacementEligibilityService::expireOtherPendingJobInvites($user->id, null, $user->name, 'accepted an OJT placement');
            PlacementEligibilityService::expirePendingOjtInvitesForFullPosting($posting);
        });

        if ($eligibilityError !== null) {
            $httpStatus = $eligibilityError['status'];
            unset($eligibilityError['status']);
            return response()->json($eligibilityError, $httpStatus);
        }

        // Notify company
        AppNotification::send(
            $posting->company_user_id,
            'ojt_invite_accepted',
            'OJT Invitation Accepted!',
            "{$user->name} accepted your invitation for \"{$posting->title}\". Their OJT Coordinator has been notified to upload the endorsement letter.",
            ['posting_id' => $posting->id, 'interest_id' => $interest->id]
        );

        // Notify matching course coordinator(s)
        $program = $interest->student?->studentProfile?->program;
        $normalizedProgram = $program ? CourseNormalizer::normalize($program) : null;
        $allSupervisors = User::where('role', 'supervisor')->with('supervisorProfile')->get();
        $coordinators = $normalizedProgram
            ? $allSupervisors->filter(fn ($sup) => strcasecmp((string) $sup->supervisorProfile?->getAssignedCourse(), $normalizedProgram) === 0)->values()
            : collect();
        if ($coordinators->isEmpty()) {
            $coordinators = $allSupervisors;
        }
        foreach ($coordinators as $sup) {
            AppNotification::send(
                $sup->id,
                'endorsement_requested',
                'Endorsement Letter Requested (Company-Invited)',
                "{$posting->company_name} invited {$user->name} to \"{$posting->title}\" and the student accepted. Please upload the official endorsement letter.",
                ['interest_id' => $interest->id, 'posting_id' => $posting->id, 'initiated_by' => 'company']
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Invitation accepted! Your OJT Coordinator has been notified to upload your endorsement letter.',
            'data'    => $interest->fresh('posting'),
        ]);
    }

    /**
     * POST /ojt/invitations/{interestId}/decline
     * Student declines a company-initiated OJT invitation.
     */
    public function declineInvitation(Request $request, $interestId)
    {
        $user = $request->user();
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $interest = StudentOjtInterest::where('id', $interestId)
            ->where('student_user_id', $user->id)
            ->where('status', 'company_invited')
            ->with('posting')
            ->firstOrFail();

        $interest->update([
            'status'              => 'invite_declined',
            'invite_responded_at' => now(),
            'student_message'     => $validated['reason'] ?? $interest->student_message,
        ]);

        if ($interest->posting) {
            $reasonSuffix = !empty($validated['reason']) ? " Reason: {$validated['reason']}" : '';
            AppNotification::send(
                $interest->posting->company_user_id,
                'ojt_invite_declined',
                'OJT Invitation Declined',
                "{$user->name} declined your invitation for \"{$interest->posting->title}\".{$reasonSuffix}",
                ['posting_id' => $interest->ojt_posting_id, 'interest_id' => $interest->id]
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Invitation declined.',
        ]);
    }

    /**
     * GET /ojt/my-interests
     * Student's own interest records with posting details.
     */
    public function myInterests(Request $request)
    {
        $interests = StudentOjtInterest::with('posting')
            ->where('student_user_id', $request->user()->id)
            ->latest()
            ->get()
            ->map(function ($i) {
                $arr = $i->toArray();
                $arr['initiated_by'] = $i->initiated_by ?? 'student';
                $arr['invite_message'] = $i->invite_message;
                $arr['invited_at'] = $i->invited_at?->toIso8601String();
                $arr['invite_responded_at'] = $i->invite_responded_at?->toIso8601String();
                return $arr;
            });

        return response()->json(['success' => true, 'data' => $interests]);
    }
}
