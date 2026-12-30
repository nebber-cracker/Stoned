<?php

namespace App\Http\Controllers;

use App\Models\StudentOjtInterest;
use App\Models\OjtPosting;
use App\Models\OjtRecord;
use App\Models\TimeLog;
use App\Models\User;
use App\Models\StudentProfile;
use App\Models\GraduateProfile;
use App\Models\StudentEvaluation;
use App\Models\AppNotification;
use App\Models\StudentOjtRequirement;
use App\Models\SupervisorRequirementTemplate;
use App\Models\OjtEmergencyRequest;
use App\Models\OjtPullOutRequest;
use App\Models\OjtScheduleRequest;
use App\Models\SupervisorHourLog;
use App\Services\OjtHoursService;
use App\Mail\StudentWelcome;
use App\Services\CourseNormalizer;
use App\Services\SectionNormalizer;
use App\Services\YearLevelNormalizer;
use App\Services\StudentIdHelper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Schema;
use Carbon\Carbon;

class SupervisorController extends Controller
{
    /**
     * Get the normalized canonical course assigned to the current supervisor.
     */
    private function getSupervisorCourse(Request $request): ?string
    {
        return $request->user()->supervisorProfile?->getAssignedCourse();
    }

    /**
     * Get the campus assigned to the current supervisor.
     */
    private function getSupervisorCampus(Request $request): ?string
    {
        return $request->user()->supervisorProfile?->campus;
    }

    /**
     * Scope query strictly to supervisor's program and campus (Option A).
     */
    private function applySupervisorScope($query, ?string $course, ?string $campus, string $relation = 'student.studentProfile')
    {
        if (!$course) {
            return $query->whereRaw('1 = 0');
        }
        $aliases = \App\Services\CourseNormalizer::getAliases($course);
        $query->whereHas($relation, function ($q) use ($aliases, $campus) {
            $q->whereIn('program', $aliases);
            if ($campus) {
                $q->where(function ($sub) use ($campus) {
                    $sub->where('campus', $campus);
                    if (in_array(strtolower($campus), ['talisay campus', 'main campus'])) {
                        $sub->orWhere('campus', 'Main Campus')->orWhere('campus', 'Talisay Campus');
                    }
                });
            }
        });
        return $query;
    }

    /**
     * Check if a student profile belongs to supervisor's program and campus.
     */
    private function authorizeStudentScope(?string $course, ?string $campus, $studentProfile, bool $strictCampus = false): ?string
    {
        if (!$course) {
            return 'Unauthorized: No assigned program configured on your coordinator profile.';
        }
        $aliases = \App\Services\CourseNormalizer::getAliases($course);
        if (!in_array($studentProfile?->program, $aliases, true)) {
            return 'Unauthorized: This student does not belong to your assigned course program.';
        }

        if ($campus) {
            if (!$studentProfile?->campus) {
                if ($strictCampus) {
                    return "Unauthorized: This student does not have an assigned campus matching your {$campus}.";
                }
            } else {
                $match = ($studentProfile->campus === $campus) ||
                         (in_array(strtolower($campus), ['talisay campus', 'main campus']) && in_array(strtolower($studentProfile->campus), ['talisay campus', 'main campus']));
                if (!$match) {
                    return "Unauthorized: This student is registered in {$studentProfile->campus}, not your assigned {$campus}.";
                }
            }
        }

        return null;
    }

    /**
     * GET /supervisor/dashboard
     * Aggregate stats for the supervisor dashboard.
     */
    public function dashboard(Request $request)
    {
        app(\App\Services\OjtAbsenceService::class)->triggerSafely();

        $userId  = $request->user()->id;
        $user    = $request->user();
        $profile = $user->supervisorProfile;
        $course  = $this->getSupervisorCourse($request);
        $campus  = $this->getSupervisorCampus($request);

        // Trainees in this supervisor's assigned course (or endorsed by this supervisor if unassigned)
        $endorsedAcceptedQuery = StudentOjtInterest::whereIn('status', ['ojt_started', 'accepted']);
        if ($course) {
            $this->applySupervisorScope($endorsedAcceptedQuery, $course, $campus);
        } else {
            $endorsedAcceptedQuery->where('endorsed_by', $userId);
        }
        $endorsedAccepted = $endorsedAcceptedQuery
            ->with(['student', 'student.studentProfile', 'student.ojtRecord', 'posting'])
            ->get();

        // All endorsements in this supervisor's course
        $totalEndorsedQuery = StudentOjtInterest::whereIn('status', ['endorsed', 'ojt_started', 'accepted', 'rejected']);
        if ($course) {
            $this->applySupervisorScope($totalEndorsedQuery, $course, $campus);
        } else {
            $totalEndorsedQuery->where('endorsed_by', $userId);
        }
        $totalEndorsed = $totalEndorsedQuery->count();

        // Pending endorsement letter requests
        $pendingInterestsQuery = StudentOjtInterest::where('status', 'endorsement_requested');
        $this->applySupervisorScope($pendingInterestsQuery, $course, $campus);
        $pendingInterests = $pendingInterestsQuery->count();

        // Pending final approvals (company accepted student after interview, awaiting coordinator approval)
        $pendingApprovalsQuery = StudentOjtInterest::where('status', 'company_accepted');
        $this->applySupervisorScope($pendingApprovalsQuery, $course, $campus);
        $pendingApprovals = $pendingApprovalsQuery->count();

        // Endorsed students waiting for company to start OJT
        $pendingEndorsementsQuery = StudentOjtInterest::where('status', 'endorsed');
        if ($course) {
            $this->applySupervisorScope($pendingEndorsementsQuery, $course, $campus);
        } else {
            $pendingEndorsementsQuery->where('endorsed_by', $userId);
        }
        $pendingEndorsements = $pendingEndorsementsQuery->count();

        // Accepted (active trainees)
        $activeTrainees = $endorsedAccepted->count();

        // Rejected by company
        $rejectedByCompanyQuery = StudentOjtInterest::where('status', 'rejected');
        if ($course) {
            $this->applySupervisorScope($rejectedByCompanyQuery, $course, $campus);
        } else {
            $rejectedByCompanyQuery->where('endorsed_by', $userId);
        }
        $rejectedByCompany = $rejectedByCompanyQuery->count();

        // Recent activity feed — updates for students in this course
        $recentActivityQuery = StudentOjtInterest::whereIn('status', ['endorsed', 'ojt_started', 'accepted', 'rejected']);
        if ($course) {
            $this->applySupervisorScope($recentActivityQuery, $course, $campus);
        } else {
            $recentActivityQuery->where('endorsed_by', $userId);
        }
        $recentActivity = $recentActivityQuery
            ->with(['student', 'posting'])
            ->latest('updated_at')
            ->take(5)
            ->get()
            ->map(function ($i) {
                return [
                    'id'          => $i->id,
                    'status'      => $i->status,
                    'student_name'=> $i->student->name ?? '—',
                    'posting_title'=> $i->posting->title ?? '—',
                    'company_name'=> $i->posting->company_name ?? '—',
                    'updated_at'  => $i->updated_at->diffForHumans(),
                    'endorsed_at' => $i->endorsed_at?->format('M d, Y'),
                ];
            });

        // Active trainees details (with OJT record hours and status)
        $trainees = $endorsedAccepted->map(function ($i) {
            $sp     = $i->student->studentProfile;
            $record = $i->student->ojtRecord;

            $completedHours = 0;
            if ($record) {
                $completedHours = (float) ($record->completed_hours ?? 0);
                if ($completedHours == 0) {
                    // Scope to this OJT record only — never sum across unrelated records
                    $completedHours = (float) TimeLog::where('user_id', $i->student->id)
                        ->where('ojt_record_id', $record->id)
                        ->sum('hours_rendered');
                }
            }
            // Re-derive required hours from the posting if the stored value looks
            // corrupted (old FILTER_SANITIZE_NUMBER_INT bug made "5 months (800 hours)" → 5800)
            $storedRequired = (int) ($record?->required_hours ?? 0);
            $resolvedTarget = \App\Services\OjtHourSettingsService::resolveForUser($i->student);
            $requiredHours  = ($storedRequired > 0 && $storedRequired <= 2000)
                ? $storedRequired
                : $this->parseRequiredHours($i->posting?->duration ?? null, $resolvedTarget['total_required_hours']);

            return [
                'id'             => $i->id,
                'name'           => $i->student->name ?? '—',
                'student_email'  => $i->student->email ?? '',
                'course'         => $sp?->program ?? '—',
                'year_level'     => $sp?->year_level ?? '',
                'school'         => $sp?->school ?? '',
                'company'        => $record?->company_name ?? $i->posting?->company_name ?? '—',
                'posting_title'  => $i->posting?->title ?? '—',
                'accepted_at'    => $i->updated_at->format('M d, Y'),
                'completedHours' => $completedHours,
                'requiredHours'  => $requiredHours,
                'endDate'        => $record?->end_date?->format('M d, Y'),
                'status'         => $record?->status === 'flagged' ? 'flagged' : 'active',
            ];
        });

        // Trainees ending within 30 days
        $endingSoon = $endorsedAccepted
            ->filter(function ($i) {
                $record = $i->student->ojtRecord;
                if (!$record || !$record->end_date) return false;
                $daysLeft = (int) now()->diffInDays($record->end_date, false);
                return $daysLeft >= 0 && $daysLeft <= 30;
            })
            ->map(function ($i) {
                $sp     = $i->student->studentProfile;
                $record = $i->student->ojtRecord;
                $daysLeft = (int) now()->diffInDays($record->end_date, false);
                $completedHours = (float) ($record->completed_hours ?? 0);
                if ($completedHours == 0) {
                    $completedHours = (float) TimeLog::where('user_id', $i->student->id)
                        ->where('ojt_record_id', $record->id)
                        ->sum('hours_rendered');
                }
                $requiredHours = $record->required_hours !== null ? (int) $record->required_hours : \App\Services\OjtHourSettingsService::resolveForUser($i->student)['total_required_hours'];
                return [
                    'id'        => $i->student->id,
                    'name'      => $i->student->name ?? '—',
                    'course'    => $sp?->program ?? '—',
                    'daysLeft'  => $daysLeft,
                    'hoursLeft' => max(0, $requiredHours - $completedHours),
                ];
            })
            ->sortBy('daysLeft')
            ->values();

        // Flagged trainees count (OjtRecord status = 'flagged')
        $flaggedStudents = $endorsedAccepted->filter(
            fn ($i) => $i->student->ojtRecord?->status === 'flagged'
        )->count();

        return response()->json([
            'success' => true,
            'data' => [
                'user' => [
                    'name'     => $user->name,
                    'email'    => $user->email,
                    'initials' => collect(explode(' ', $user->name))
                        ->map(fn($w) => strtoupper(mb_substr($w, 0, 1)))
                        ->join(''),
                    'position'     => $profile?->position ?? 'OJT Coordinator',
                    'course'       => $course ?? $profile?->course ?? '',
                    'campus'       => $campus ?? $profile?->campus ?? '',
                    'company_name' => $profile?->company_name ?? '',
                ],
                'stats' => [
                    'activeTrainees'     => $activeTrainees,
                    'pendingInterests'   => $pendingInterests,
                    'pendingApprovals'   => $pendingApprovals,
                    'actionRequired'     => $pendingInterests + $pendingApprovals,
                    'totalEndorsed'      => $totalEndorsed,
                    'pendingEndorsements'=> $pendingEndorsements,
                    'rejectedByCompany'  => $rejectedByCompany,
                    'flaggedStudents'    => $flaggedStudents,
                ],
                'recentActivity' => $recentActivity,
                'trainees'       => $trainees,
                'endingSoon'     => $endingSoon,
            ],
        ]);
    }

    /**
     * GET /supervisor/interests
     * All student interests and actions that need supervisor oversight or action.
     * Includes endorsement_requested, company_accepted (awaiting final sign-off),
     * and all active pipeline stages for the supervisor's course.
     */
    public function interests(Request $request)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        $query = StudentOjtInterest::with([
            'student',
            'student.studentProfile',
            'student.ojtRequirements',
            'posting',
        ])
            ->whereIn('status', [
                'endorsement_requested',
                'company_accepted',
                'company_reviewed',
                'endorsed',
                'interview_scheduled',
                'accepted',
                'ojt_confirmed',
                'ojt_started',
            ]);

        $this->applySupervisorScope($query, $course, $campus);

        $interests = $query
            ->latest()
            ->get()
            ->map(function ($i) {
                return [
                    'id'                       => $i->id,
                    'status'                   => $i->status,
                    'initiated_by'             => $i->initiated_by ?? 'student',
                    'invited_at'               => $i->invited_at?->format('M d, Y h:i A'),
                    'invite_message'           => $i->invite_message,
                    'student_message'          => $i->student_message,
                    'created_at'               => $i->created_at->diffForHumans(),
                    'company_accepted_at'      => $i->company_accepted_at?->format('M d, Y'),
                    'endorsement_requested_at' => $i->endorsement_requested_at?->diffForHumans(),
                    'interview_scheduled_at'   => $i->interview_scheduled_at?->format('M d, Y h:i A'),
                    'interview_type'           => $i->interview_type,
                    'interview_location'       => $i->interview_location,
                    'company_note'             => $i->company_note,
                    'coordinator_note'         => $i->coordinator_note,
                    'ojt_start_date'           => $i->ojt_start_date?->format('M d, Y'),
                    'student'                  => [
                        'id'                     => $i->student->id,
                        'name'                   => $i->student->name,
                        'email'                  => $i->student->email,
                        'student_id'             => $i->student->studentProfile?->student_id ?? ('CHMSU-' . $i->student->id),
                        'section'                => $i->student->studentProfile?->section ?? 'A',
                        'year_level'             => $i->student->studentProfile?->year_level ?? '4th Year',
                        'headline'               => $i->student->studentProfile?->headline,
                        'program'                => $i->student->studentProfile?->program,
                        'location'               => $i->student->studentProfile?->location,
                        'requirements_drive_url' => $i->student->studentProfile?->requirements_drive_url,
                        'requirements'           => $i->student->ojtRequirements?->sortByDesc('id')->first(),
                    ],
                    'posting'                  => [
                        'id'              => $i->posting->id,
                        'company_user_id' => $i->posting->company_user_id,
                        'title'           => $i->posting->title,
                        'company_name'    => $i->posting->company_name,
                        'department'      => $i->posting->department,
                        'industry'        => $i->posting->industry,
                        'location'        => $i->posting->location,
                        'duration'        => $i->posting->duration ?? (\App\Services\OjtHourSettingsService::getGlobal()['total_required_hours'] . ' Hours'),
                        'contact_name'    => $i->posting->contact_name,
                        'contact_phone'   => $i->posting->contact_phone,
                        'company_color'   => $i->posting->company_color,
                        'company_initial' => $i->posting->company_initial,
                    ],
                ];
            });

        return response()->json(['success' => true, 'data' => $interests]);
    }

    /**
     * GET /supervisor/interests/count
     * Count of actions requiring supervisor attention:
     * - Endorsement letters to upload (endorsement_requested)
     * - Post-interview company acceptances awaiting final OJT sign-off (company_accepted)
     */
    public function interestCount(Request $request)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        $query = StudentOjtInterest::whereIn('status', ['endorsement_requested', 'company_accepted']);
        $this->applySupervisorScope($query, $course, $campus);
        $count = $query->count();
        return response()->json(['success' => true, 'count' => $count]);
    }

    /**
     * GET /supervisor/companies
     * Returns all registered partner companies with active posting counts.
     * Ensures only companies registered in our system are returned.
     */
    public function companies(Request $request)
    {
        $companies = User::where('role', 'company')
            ->with('companyProfile')
            ->get()
            ->map(function ($u) {
                $companyName = $u->companyProfile?->company_name ?: $u->name;
                $postingsCount = OjtPosting::where(function ($q) use ($u, $companyName) {
                    $q->where('company_user_id', $u->id)
                      ->orWhereRaw('LOWER(company_name) LIKE ?', [mb_strtolower($companyName)]);
                })->count();

                return [
                    'id'             => $u->id,
                    'name'           => $companyName,
                    'email'          => $u->email,
                    'avatar_url'     => $u->avatar_url,
                    'industry'       => $u->companyProfile?->company_type ?? 'Partner Company',
                    'location'       => $u->companyProfile?->company_location ?? '',
                    'is_active'      => ($u->companyProfile?->status ?? 'Active') === 'Active',
                    'postings_count' => $postingsCount,
                ];
            })
            ->sortBy('name')
            ->values();

        return response()->json([
            'success' => true,
            'data'    => $companies,
        ]);
    }

    /**
     * POST /supervisor/request-endorsement/{interestId}
     * OJT Coordinator requests an endorsement letter for a company-reviewed student.
     * Gate: interest must be at status company_reviewed.
     * Transitions: company_reviewed → endorsement_requested
     */
    /**
     * POST /supervisor/request-endorsement/{interestId}
     * DEPRECATED: The company now requests endorsement letters directly.
     * Coordinators upload letters via POST /supervisor/recommend/{id}.
     */
    public function requestEndorsement(Request $request, $id)
    {
        return response()->json([
            'success' => false,
            'message' => 'Endorsement letters are now requested by the company. Use the "Upload Endorsement Letter" action instead.',
        ], 403);
    }


    /**
     * POST /supervisor/final-accept/{interestId}
     * OJT Coordinator gives final OJT approval after the company has accepted the student
     * post-interview. Creates the OJT record and marks the student as accepted.
     * Gate: interest must be at status company_accepted.
     * Transitions: company_accepted → accepted
     */
    public function finalAccept(Request $request, $id)
    {
        $interest = StudentOjtInterest::with('student', 'student.studentProfile', 'posting', 'endorser')->findOrFail($id);

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if ($err = $this->authorizeStudentScope($course, $campus, $interest->student?->studentProfile)) {
            return response()->json([
                'success' => false,
                'message' => $err,
            ], 403);
        }

        if ($interest->status !== 'company_accepted') {
            return response()->json([
                'success' => false,
                'message' => 'The company must accept the student after the interview before the coordinator can give final OJT approval.',
            ], 422);
        }

        $validated = $request->validate([
            'coordinator_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $posting = $interest->posting;

        // Transition to accepted (awaiting company to set start date + instructions)
        $interest->update([
            'status'           => 'accepted',
            'endorsed_by'      => $request->user()->id,
            'coordinator_note' => $validated['coordinator_note'] ?? null,
        ]);

        $posting?->syncSlotsRemaining();

        // Notify student: coordinator approved, waiting for company instructions
        AppNotification::send(
            $interest->student_user_id,
            'ojt_approved',
            'OJT Approved by Coordinator!',
            "The OJT Coordinator has approved your OJT at {$posting->company_name}. The company will contact you soon with your OJT start date and instructions. Stay tuned!",
            ['posting_id' => $posting->id, 'interest_id' => $interest->id]
        );

        // Notify company: set the OJT start date and instructions for the student
        AppNotification::send(
            $posting->company_user_id,
            'ojt_approved',
            'OJT Coordinator Approved — Set Start Date',
            "The OJT Coordinator has approved {$interest->student->name}'s OJT for \"{$posting->title}\". Please log in and set the OJT start date and instructions for this student so they know when to report.",
            ['posting_id' => $posting->id, 'interest_id' => $interest->id]
        );

        return response()->json([
            'success' => true,
            'message' => "OJT approved for {$interest->student->name}. The company has been notified to set a start date and instructions.",
        ]);
    }


    /**
     * POST /supervisor/recommend/{interest_id}
     * Step 3 – Supervisor sends the endorsement letter to the company.
     * Accepts a file upload (PDF/image) and transitions:
     *   endorsement_requested → endorsed.
     */
    public function recommend(Request $request, $id)
    {
        $interest = StudentOjtInterest::with('posting', 'student', 'student.studentProfile')->findOrFail($id);

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if ($err = $this->authorizeStudentScope($course, $campus, $interest->student?->studentProfile)) {
            return response()->json([
                'success' => false,
                'message' => $err,
            ], 403);
        }

        if (!in_array($interest->status, ['endorsement_requested', 'company_accepted'])) {
            return response()->json(['success' => false, 'message' => 'This student is not awaiting an endorsement letter.'], 422);
        }

        // Pre-flight MOA guard: Prevent deploying new students to companies with expired MOAs
        $companyUserId = $interest->posting?->company_user_id;
        if ($companyUserId) {
            $companyProfile = \App\Models\CompanyProfile::where('user_id', $companyUserId)->first();
            if ($companyProfile) {
                $effectiveMoa = strtolower($companyProfile->getEffectiveMoaStatus());
                if (in_array($effectiveMoa, ['expired', 'rejected'], true)) {
                    $companyName = $interest->posting->company_name ?? 'this partner company';
                    return response()->json([
                        'success' => false,
                        'message' => "Cannot endorse student. {$companyName}'s MOA agreement with CHMSU has expired. Please coordinate with CIER Admin for agreement renewal before deploying new trainee cohorts.",
                        'reason'  => 'moa_expired',
                    ], 422);
                }
            }
        }

        $validated = $request->validate([
            'endorsement_letter' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
            'is_generated'       => ['nullable'],
            'contact_person'     => ['nullable', 'string', 'max:255'],
            'coordinator_note'   => ['nullable', 'string', 'max:1000'],
            'custom_body'        => ['nullable', 'string', 'max:2000'],
        ]);

        $letterPath = null;
        if ($request->hasFile('endorsement_letter')) {
            $letterPath = \App\Services\PersistentFileService::storeUploadedFile(
                $request->file('endorsement_letter'),
                'endorsement-letters'
            );
        } else {
            // Dynamically generate the official CHMSU Endorsement Memorandum PDF
            $letterPath = \App\Services\EndorsementPdfService::generateAndStore(
                $interest,
                $request->user(),
                [
                    'contact_person'   => $request->input('contact_person'),
                    'coordinator_note' => $request->input('coordinator_note'),
                    'custom_body'      => $request->input('custom_body'),
                ]
            );
        }

        $interest->update([
            'status'                     => 'endorsed',
            'endorsed_by'                => $request->user()->id,
            'endorsed_at'                => now(),
            'endorsement_letter'         => $letterPath,
            'endorsement_letter_sent_at' => now(),
            'coordinator_note'           => $request->input('coordinator_note', $interest->coordinator_note),
        ]);

        // Notify company that endorsement letter has been sent
        AppNotification::send(
            $interest->posting->company_user_id,
            'endorsement_sent',
            'Endorsement Letter Received',
            "The endorsement letter for {$interest->student->name} applying to \"{$interest->posting->title}\" has been sent by the OJT Coordinator. You can now start their OJT.",
            ['interest_id' => $interest->id, 'posting_id' => $interest->ojt_posting_id, 'student_name' => $interest->student->name]
        );

        // Notify student that their letter was sent
        AppNotification::send(
            $interest->student_user_id,
            'endorsement_sent',
            'Endorsement Letter Sent',
            "Your OJT Coordinator has sent the endorsement letter to {$interest->posting->company_name} for \"{$interest->posting->title}\". Waiting for OJT confirmation.",
            ['posting_id' => $interest->ojt_posting_id, 'interest_id' => $interest->id]
        );

        return response()->json([
            'success' => true,
            'message' => "Endorsement letter sent for {$interest->student->name} to {$interest->posting->company_name}.",
            'data'    => $interest->fresh(),
        ]);
    }

    /**
     * POST /supervisor/interests/batch-endorse
     * Batch endorse multiple students applying to the same company and OJT posting.
     */
    public function batchEndorse(Request $request)
    {
        $validated = $request->validate([
            'posting_id'         => ['required', 'integer', 'exists:ojt_postings,id'],
            'interest_ids'       => ['required', 'array', 'min:1'],
            'interest_ids.*'     => ['required', 'integer', 'exists:student_ojt_interests,id'],
            'endorsement_letter' => ['nullable', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:5120'],
            'contact_person'     => ['nullable', 'string', 'max:255'],
            'coordinator_note'   => ['nullable', 'string', 'max:1000'],
            'custom_body'        => ['nullable', 'string', 'max:2000'],
        ]);

        $posting = OjtPosting::findOrFail($validated['posting_id']);
        $course  = $this->getSupervisorCourse($request);
        $campus  = $this->getSupervisorCampus($request);

        // Fetch all target interests with relations
        $interests = StudentOjtInterest::with(['posting', 'student', 'student.studentProfile'])
            ->whereIn('id', $validated['interest_ids'])
            ->get();

        if ($interests->isEmpty()) {
            return response()->json(['success' => false, 'message' => 'No matching student interest records found.'], 404);
        }

        // 1. Cohesion Check: All interests must belong to the specified posting
        foreach ($interests as $interest) {
            if ((int)$interest->ojt_posting_id !== (int)$posting->id) {
                return response()->json([
                    'success' => false,
                    'message' => "All students in a batch endorsement must belong to the same OJT listing. Record #{$interest->id} belongs to a different posting.",
                ], 422);
            }
        }

        // 2. Supervisor Scope Check: All students must be within supervisor's program/campus
        foreach ($interests as $interest) {
            if ($err = $this->authorizeStudentScope($course, $campus, $interest->student?->studentProfile)) {
                $studentName = $interest->student?->name ?? "Student #{$interest->student_user_id}";
                return response()->json([
                    'success' => false,
                    'message' => "Unauthorized for {$studentName}: {$err}",
                ], 403);
            }
        }

        // 3. Status Eligibility Check: All must be awaiting endorsement
        $ineligible = $interests->filter(fn($i) => !in_array($i->status, ['endorsement_requested', 'company_accepted']));
        if ($ineligible->isNotEmpty()) {
            $ineligibleNames = $ineligible->map(fn($i) => $i->student?->name ?? "#{$i->id}")->join(', ');
            return response()->json([
                'success' => false,
                'message' => "The following student(s) are not awaiting an endorsement letter: {$ineligibleNames}.",
            ], 422);
        }

        // 4. Pre-flight MOA Guard: Verify company's MOA status
        $companyUserId = $posting->company_user_id;
        if ($companyUserId) {
            $companyProfile = \App\Models\CompanyProfile::where('user_id', $companyUserId)->first();
            if ($companyProfile) {
                $effectiveMoa = strtolower($companyProfile->getEffectiveMoaStatus());
                if (in_array($effectiveMoa, ['expired', 'rejected'], true)) {
                    $companyName = $posting->company_name ?? 'this partner company';
                    return response()->json([
                        'success' => false,
                        'message' => "Cannot endorse students. {$companyName}'s MOA agreement with CHMSU has expired. Please coordinate with CIER Admin for agreement renewal before deploying new trainee cohorts.",
                        'reason'  => 'moa_expired',
                    ], 422);
                }
            }
        }

        // Handle uploaded file if supervisor uploaded a single custom document for the cohort
        $uploadedLetterPath = null;
        if ($request->hasFile('endorsement_letter')) {
            $uploadedLetterPath = \App\Services\PersistentFileService::storeUploadedFile(
                $request->file('endorsement_letter'),
                'endorsement-letters'
            );
        }

        $endorsedRecords = [];
        $now = now();

        DB::transaction(function () use (
            $interests,
            $request,
            $posting,
            $uploadedLetterPath,
            $now,
            &$endorsedRecords
        ) {
            foreach ($interests as $interest) {
                // If custom file was uploaded, reuse that path; otherwise generate personalized CHMSU PDF
                $letterPath = $uploadedLetterPath ?? \App\Services\EndorsementPdfService::generateAndStore(
                    $interest,
                    $request->user(),
                    [
                        'contact_person'   => $request->input('contact_person'),
                        'coordinator_note' => $request->input('coordinator_note'),
                        'custom_body'      => $request->input('custom_body'),
                    ]
                );

                $interest->update([
                    'status'                     => 'endorsed',
                    'endorsed_by'                => $request->user()->id,
                    'endorsed_at'                => $now,
                    'endorsement_letter'         => $letterPath,
                    'endorsement_letter_sent_at' => $now,
                    'coordinator_note'           => $request->input('coordinator_note', $interest->coordinator_note),
                ]);

                // Notify individual student
                AppNotification::send(
                    $interest->student_user_id,
                    'endorsement_sent',
                    'Endorsement Letter Sent',
                    "Your OJT Coordinator has sent your endorsement letter to {$posting->company_name} for \"{$posting->title}\". Waiting for company interview/confirmation.",
                    ['posting_id' => $posting->id, 'interest_id' => $interest->id]
                );

                $endorsedRecords[] = $interest->fresh();
            }

            // Consolidated notification for the company
            $count = count($interests);
            $studentNames = $interests->map(fn($i) => $i->student?->name)->filter()->join(', ');
            $truncatedNames = strlen($studentNames) > 80 ? substr($studentNames, 0, 77) . '...' : $studentNames;

            AppNotification::send(
                $posting->company_user_id,
                'endorsement_sent',
                "Batch Endorsements Received ({$count} Trainees)",
                "The OJT Coordinator has sent endorsement letters for {$count} student(s) ({$truncatedNames}) applying to \"{$posting->title}\". You can now schedule their interviews or proceed with placement.",
                [
                    'posting_id'   => $posting->id,
                    'interest_ids' => $interests->pluck('id')->toArray(),
                    'count'        => $count,
                ]
            );
        });

        $count = count($endorsedRecords);
        $companyName = $posting->company_name ?? 'the host company';

        return response()->json([
            'success' => true,
            'message' => "Successfully sent {$count} endorsement letter(s) to {$companyName}.",
            'count'   => $count,
            'data'    => $endorsedRecords,
        ]);
    }

    /**
     * POST /supervisor/reject/{interest_id}
     * Supervisor declines to send an endorsement letter.
     */
    public function reject(Request $request, $id)
    {
        $interest = StudentOjtInterest::with('student', 'student.studentProfile', 'posting')->findOrFail($id);

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if ($err = $this->authorizeStudentScope($course, $campus, $interest->student?->studentProfile)) {
            return response()->json([
                'success' => false,
                'message' => $err,
            ], 403);
        }

        if (!in_array($interest->status, ['endorsement_requested', 'company_accepted'])) {
            return response()->json(['success' => false, 'message' => 'This record is not awaiting an endorsement letter.'], 422);
        }

        $interest->update(['status' => 'rejected']);
        $interest->posting?->syncSlotsRemaining();

        // Notify student that supervisor declined the endorsement
        AppNotification::send(
            $interest->student_user_id,
            'supervisor_rejected',
            'Endorsement Not Approved',
            "Your OJT Coordinator was unable to process your endorsement letter for \"{$interest->posting->title}\" at {$interest->posting->company_name}. Please contact your OJT Coordinator for details.",
            ['posting_id' => $interest->ojt_posting_id, 'interest_id' => $interest->id]
        );

        return response()->json(['success' => true]);
    }

    /**
     * GET /supervisor/posting/{id}/applications
     * All student applications for a specific OJT posting — all statuses.
     * Used by supervisor to see the full picture of who applied, who got recommended, who got accepted.
     */
    public function postingApplications(Request $request, $id)
    {
        OjtPosting::findOrFail($id);

        $supervisorId = $request->user()->id;
        $course       = $this->getSupervisorCourse($request);
        $campus       = $this->getSupervisorCampus($request);

        $query = StudentOjtInterest::with([
            'student',
            'student.studentProfile',
            'endorser',
        ])
            ->where('ojt_posting_id', $id);

        $this->applySupervisorScope($query, $course, $campus);

        $interestsCollection = $query
            ->orderByRaw("CASE status
                WHEN 'company_invited' THEN 0
                WHEN 'interested' THEN 1
                WHEN 'company_reviewed' THEN 2
                WHEN 'endorsement_requested' THEN 3
                WHEN 'endorsed' THEN 4
                WHEN 'interview_scheduled' THEN 5
                WHEN 'company_accepted' THEN 6
                WHEN 'accepted' THEN 7
                WHEN 'ojt_confirmed' THEN 8
                WHEN 'ojt_started' THEN 9
                WHEN 'invite_declined' THEN 10
                WHEN 'invite_expired' THEN 11
                WHEN 'rejected' THEN 12
                ELSE 13 END")
            ->latest()
            ->get();

        $schedReqByStudent = Schema::hasTable('ojt_schedule_requests')
            ? OjtScheduleRequest::whereIn('student_user_id', $interestsCollection->pluck('student_user_id')->filter()->unique())
                ->orderByDesc('id')
                ->get()
                ->groupBy('student_user_id')
            : collect();

        $interests = $interestsCollection
            ->map(function ($i) use ($supervisorId, $schedReqByStudent) {
                $sp = $i->student->studentProfile;
                $latestReq = $schedReqByStudent->get($i->student_user_id)?->first();
                $hasConfirmedSchedule = $i->schedule_confirmed_at !== null
                    || (!empty($i->schedule_days) && !empty($i->shift_start) && !empty($i->shift_end));
                $scheduleStatus = 'not_set';
                if (in_array($i->status, ['rejected', 'declined'], true)) {
                    $scheduleStatus = 'undeployed';
                } elseif ($hasConfirmedSchedule) {
                    $scheduleStatus = 'confirmed';
                } elseif ($latestReq && $latestReq->status === 'pending') {
                    $scheduleStatus = 'requested';
                }

                return [
                    'id'                         => $i->id,
                    'status'                     => $i->status,
                    'initiated_by'               => $i->initiated_by ?? 'student',
                    'invited_at'                 => $i->invited_at?->format('M d, Y h:i A'),
                    'invite_message'             => $i->invite_message,
                    'student_message'            => $i->student_message,
                    'endorsed_at'                => $i->endorsed_at?->format('M d, Y'),
                    'created_at'                 => $i->created_at->format('M d, Y'),
                    'endorsed_by_me'             => $i->endorsed_by === $supervisorId,
                    'company_note'               => $i->company_note,
                    'coordinator_note'           => $i->coordinator_note,
                    'interview_scheduled_at'     => $i->interview_scheduled_at?->format('M d, Y h:i A'),
                    'interview_scheduled_at_raw' => $i->interview_scheduled_at?->toISOString(),
                    'interview_type'             => $i->interview_type,
                    'interview_location'         => $i->interview_location,
                    'endorsement_letter_url'     => $i->endorsement_letter ? ('/storage/' . ltrim($i->endorsement_letter, '/')) : null,
                    'ojt_start_date'             => $i->ojt_start_date?->format('M d, Y'),
                    'ojt_instructions'           => $i->ojt_instructions,
                    'schedule_days'              => $i->schedule_days,
                    'shift_start'                => $i->shift_start,
                    'shift_end'                  => $i->shift_end,
                    'lunch_start'                => $i->lunch_start,
                    'lunch_end'                  => $i->lunch_end,
                    'has_lunch_break'            => (bool) ($i->has_lunch_break ?? true),
                    'daily_hours'                => (float) ($i->daily_hours ?? 8.0),
                    'weekly_hours'               => (float) ($i->weekly_hours ?? 40.0),
                    'allow_overtime'             => (bool) ($i->allow_overtime ?? false),
                    'max_overtime_hours'         => (float) ($i->max_overtime_hours ?? 0),
                    'estimated_end_date'         => $i->estimated_end_date?->format('M d, Y'),
                    'schedule_confirmed_at'      => $i->schedule_confirmed_at?->toIso8601String(),
                    'has_confirmed_schedule'     => $hasConfirmedSchedule,
                    'schedule_status'            => $scheduleStatus,
                    'schedule_request'           => $latestReq ? [
                        'id'               => $latestReq->id,
                        'status'           => $latestReq->status,
                        'request_type'     => $latestReq->request_type,
                        'supervisor_note'  => $latestReq->supervisor_note,
                        'requested_at'     => ($latestReq->last_reminded_at ?? $latestReq->created_at)?->diffForHumans(),
                        'fulfilled_at'     => $latestReq->fulfilled_at?->format('M d, Y h:i A'),
                    ] : null,
                    'student'         => [
                        'id'                     => $i->student->id,
                        'name'                   => $i->student->name,
                        'email'                  => $i->student->email,
                        'student_id'             => $sp?->student_id ?? ('CHMSU-' . $i->student->id),
                        'section'                => $sp?->section ?? 'A',
                        'program'                => $sp?->program ?? '—',
                        'year_level'             => $sp?->year_level ?? '4th Year',
                        'headline'               => $sp?->headline ?? '',
                        'location'               => $sp?->location ?? '',
                        'phone'                  => $sp?->phone ?? '',
                        'skills'                 => $sp?->skills ?? [],
                        'gpa'                    => $sp?->gpa ?? '',
                        'requirements_drive_url' => $sp?->requirements_drive_url,
                    ],
                    'endorser'        => $i->endorser ? [
                        'id'   => $i->endorser->id,
                        'name' => $i->endorser->name,
                    ] : null,
                ];
            });

        return response()->json(['success' => true, 'data' => $interests]);
    }

    /**
     * Returns student applicants for the supervisor's course from the database with their OJT info and recent logs.
     * Alumni and graduate students are excluded so only current student applicants appear.
     */
    public function trainees(Request $request)
    {
        app(\App\Services\OjtAbsenceService::class)->triggerSafely();

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        $studentsQuery = User::where('role', 'student')
            ->whereDoesntHave('graduateProfile')
            ->where(function ($q) {
                $q->whereDoesntHave('studentProfile')
                  ->orWhereHas('studentProfile', function ($sp) {
                      $sp->where(function ($sq) {
                          $sq->whereNull('status')->orWhere('status', '!=', 'alumni');
                      })->where(function ($sq) {
                          $sq->whereNull('year_level')->orWhereRaw('LOWER(year_level) NOT LIKE ?', ['%graduat%']);
                      });
                  });
            })
            ->with(['studentProfile', 'ojtRecord', 'ojtInterests.posting', 'ojtRequirements', 'studentEvaluations'])
            ->orderBy('name');

        $this->applySupervisorScope($studentsQuery, $course, $campus, 'studentProfile');

        $students = $studentsQuery->get();

        $accreditedByStudent = Schema::hasTable('ojt_pull_out_requests')
            ? OjtPullOutRequest::whereIn('student_user_id', $students->pluck('id'))
                ->where('status', 'approved')
                ->selectRaw('student_user_id, SUM(credited_hours) as total_credited')
                ->groupBy('student_user_id')
                ->pluck('total_credited', 'student_user_id')
            : collect();

        $schedReqByStudent = Schema::hasTable('ojt_schedule_requests')
            ? OjtScheduleRequest::whereIn('student_user_id', $students->pluck('id'))
                ->orderByDesc('id')
                ->get()
                ->groupBy('student_user_id')
            : collect();

        $supLogsByStudent = Schema::hasTable('supervisor_hour_logs')
            ? SupervisorHourLog::with(['supervisor:id,name', 'editedBy:id,name'])
                ->whereIn('student_user_id', $students->pluck('id'))
                ->orderByDesc('activity_date')
                ->orderByDesc('id')
                ->get()
                ->groupBy('student_user_id')
            : collect();

        $data = $students->map(function ($student) use ($schedReqByStudent, $supLogsByStudent, $accreditedByStudent) {
            $sp     = $student->studentProfile;
            $record = $student->ojtRecord;
            $accreditedHours = (float) ($accreditedByStudent->get($student->id) ?? 0);
            $promoEval = \App\Services\GraduatePromotionService::evaluateEligibility($student, $accreditedHours);

            // Get accepted/confirmed/active OJT interest for placement info
            $acceptedInterest = $student->ojtInterests
                ->filter(fn($i) => in_array($i->status, ['ojt_started', 'ojt_confirmed', 'accepted', 'endorsed']))
                ->sortByDesc('updated_at')
                ->first();

            $posting = $acceptedInterest?->posting;

            // Prefer OjtRecord for company details, fall back to posting
            $companyName    = $record?->company_name ?? $posting?->company_name ?? null;
            $companyUserId  = $posting?->company_user_id;
            if (!$companyUserId && $companyName) {
                $companyUserId = \App\Models\CompanyProfile::where('company_name', 'like', "%{$companyName}%")->value('user_id');
            }
            $startDate      = $record?->start_date?->format('M d, Y')
                           ?? $acceptedInterest?->updated_at?->format('M d, Y')
                           ?? null;
            $endDate        = $record?->end_date?->format('M d, Y') ?? null;
            $supervisorName = $record?->supervisor_name ?? null;
            $companyAddress = $record?->location ?? $posting?->location ?? null;

            $resolvedTarget = \App\Services\OjtHourSettingsService::resolveForUser($student);
            $storedRequired = (int) ($record?->required_hours ?? 0);
            $requiredHours  = ($storedRequired > 0 && $storedRequired <= 2000)
                ? $storedRequired
                : $this->parseRequiredHours($posting?->duration ?? null, $resolvedTarget['total_required_hours']);
            $companyRequiredHours = ($record && $record->company_required_hours !== null)
                ? (int) $record->company_required_hours
                : (int) $resolvedTarget['company_required_hours'];
            $supervisorRequiredHours = ($record && $record->supervisor_required_hours !== null)
                ? (int) $record->supervisor_required_hours
                : (int) $resolvedTarget['supervisor_required_hours'];

            $studentSupLogs = $supLogsByStudent->get($student->id, collect());
            // Keep true logged supervisor hours intact even if the cap was lowered afterward
            $supervisorHours = round((float) ($record?->supervisor_hours ?? $studentSupLogs->sum('hours')), 2);
            if ($studentSupLogs->isNotEmpty() && $supervisorHours == 0.0) {
                $supervisorHours = round((float) $studentSupLogs->sum('hours'), 2);
            }

            $hasPlacement   = $record !== null || $companyName !== null;
            $companyHours   = 0.0;
            if ($record) {
                $companyHours = round((float) ($record->company_hours ?? 0), 2);
                if ($companyHours == 0.0 && (float) ($record->completed_hours ?? 0) > 0 && $supervisorHours == 0.0) {
                    $companyHours = round(min((float) $companyRequiredHours, (float) $record->completed_hours), 2);
                } elseif ($companyHours == 0.0) {
                    $dtrSum = (float) TimeLog::where('user_id', $student->id)
                        ->where('ojt_record_id', $record->id)
                        ->sum('hours_credited');
                    if ($dtrSum == 0.0) {
                        $dtrSum = (float) TimeLog::where('user_id', $student->id)
                            ->where('ojt_record_id', $record->id)
                            ->where('approval_status', 'approved')
                            ->sum('hours_rendered');
                    }
                    $companyHours = round(min((float) $companyRequiredHours, $dtrSum), 2);
                }
            }
            $completedHours = round(min((float) $requiredHours, $companyHours + $supervisorHours), 2);
            $remainingSupervisorHours = max(0.0, round((float) $supervisorRequiredHours - $supervisorHours, 2));

            // Recent time logs (last 5) — scoped to this OJT record when available
            $recentLogs = TimeLog::where('user_id', $student->id)
                ->when($record, fn($q) => $q->where('ojt_record_id', $record->id))
                ->orderByDesc('log_date')
                ->take(5)
                ->get()
                ->map(function ($log) {
                    return [
                        'date'   => $log->log_date instanceof \Carbon\Carbon
                                        ? $log->log_date->format('M d')
                                        : \Carbon\Carbon::parse($log->log_date)->format('M d'),
                        'hours'  => (float) $log->hours_rendered,
                        'task'   => $log->description ?? '—',
                        'status' => $log->status ?? 'pending',
                    ];
                })->values();

            $hasActiveOjt = (
                ($record && in_array($record->status, ['active', 'in_progress', 'completed', 'ojt_started', 'pending'])) ||
                $student->ojtInterests->contains(fn($i) => in_array($i->status, ['accepted', 'ojt_confirmed', 'ojt_started', 'endorsed']))
            );

            $approvalStatus = $sp?->approval_status ?? 'approved';
            if ($approvalStatus === 'pending') {
                $status = 'Pending Approval';
            } else {
                $status = $hasActiveOjt ? 'Active OJT' : 'Undeployed';
            }

            // Resolve emergency stoppage or medical leave status
            $latestEmer = OjtEmergencyRequest::where('student_user_id', $student->id)->latest()->first();
            $emergencyStatus = 'none';
            if ($latestEmer) {
                if ($latestEmer->coordinator_status === 'pending') {
                    $status = 'Emergency Pending';
                    $emergencyStatus = 'pending';
                } elseif ($record?->status === 'on_leave' || $acceptedInterest?->status === 'on_leave') {
                    $status = 'On Medical Leave';
                    $emergencyStatus = 'on_leave';
                } elseif ($record?->status === 'withdrawn_emergency' || $acceptedInterest?->status === 'withdrawn_emergency') {
                    $status = 'Withdrawn (Emergency)';
                    $emergencyStatus = 'withdrawn_emergency';
                }
            }

            // Resolve OJT pull-out request status
            $latestPullOut = OjtPullOutRequest::where('student_user_id', $student->id)->latest()->first();
            $pullOutStatus = 'none';
            $isPulledOut = ($record?->status === 'pulled_out' || $latestPullOut?->status === 'approved');

            if ($latestPullOut) {
                if ($latestPullOut->status === 'pending_supervisor') {
                    $status = 'Pull-Out Requested';
                    $pullOutStatus = 'pending_supervisor';
                } elseif (in_array($latestPullOut->status, ['recommended_by_supervisor', 'printed_pending_signature', 'emailed_to_dean'])) {
                    $status = 'Pull-Out Recommended';
                    $pullOutStatus = $latestPullOut->status;
                } elseif ($latestPullOut->status === 'approved') {
                    $status = 'Undeployed';
                    $pullOutStatus = 'approved';
                }
            }

            if ($isPulledOut) {
                $status         = 'Undeployed';
                $pullOutStatus  = 'approved';
                $hasPlacement   = false;
                $hasActiveOjt   = false;
                $companyName    = null;
                $companyUserId  = null;
                $companyAddress = null;
                if ($latestPullOut?->credited_hours !== null) {
                    $completedHours = (float) $latestPullOut->credited_hours;
                }
            }

            $rawSection = $sp?->section ?? null;
            $cleanSection = $rawSection ? trim(preg_replace('/^(?:Section|BSIT|BSCS|BSIS|BSCpE)\s*/i', '', $rawSection)) : null;

            $latestReq = $student->ojtRequirements?->sortByDesc('id')->first();
            $hasDrive = !empty($latestReq?->drive_url) || !empty($sp?->requirements_drive_url);

            $reqStatus = $latestReq ? $latestReq->status : 'not_assigned';
            $isMissingReqs = in_array($reqStatus, ['not_assigned', 'pending', 'needs_revision']);
            $isOverdue = (bool) ($latestReq && $latestReq->due_date && $latestReq->due_date->isPast() && in_array($reqStatus, ['pending', 'needs_revision']));

            return [
                'id'             => $student->id,
                'name'           => $student->name,
                'email'          => $student->email,
                'avatar_url'     => $student->avatar_url,
                'phone'          => $sp?->phone ?? '—',
                'course'         => $sp?->program ?? '—',
                'year'           => $sp?->year_level ?? '—',
                'section'        => $cleanSection ?: '—',
                'studentId'      => $sp?->student_id ?? '—',
                'requirements_drive_url'   => $sp?->requirements_drive_url,
                'requirements_status'      => $reqStatus,
                'is_missing_requirements'  => $isMissingReqs,
                'is_requirements_overdue'  => $isOverdue,
                'requirements_status_text' => match ($reqStatus) {
                    'not_assigned'   => 'Not Assigned',
                    'pending'        => 'Not Submitted',
                    'needs_revision' => 'Revision Needed',
                    'submitted'      => 'Ready for Review',
                    'verified'       => 'Verified & Approved',
                    default          => 'Not Assigned',
                },
                'requirements'           => $latestReq ? [
                    'id'                 => $latestReq->id,
                    'title'              => $latestReq->title,
                    'status'             => $latestReq->status,
                    'is_verified'        => ($latestReq->status === 'verified'),
                    'is_submitted'       => in_array($latestReq->status, ['submitted', 'verified']),
                    'is_pending'         => ($latestReq->status === 'pending'),
                    'needs_revision'     => ($latestReq->status === 'needs_revision'),
                    'has_drive_url'      => $hasDrive,
                    'drive_url'          => $latestReq->drive_url ?: $sp?->requirements_drive_url,
                    'supervisor_remarks' => $latestReq->supervisor_remarks,
                    'due_date'           => $latestReq->due_date?->format('M d, Y'),
                    'submitted_at'       => $latestReq->submitted_at?->format('M d, Y'),
                    'verified_at'        => $latestReq->verified_at?->format('M d, Y'),
                    'items'              => $latestReq->items,
                ] : null,
                'company'        => $companyName ?: '—',
                'company_user_id'=> $companyUserId,
                'startDate'      => $startDate ?: '—',
                'endDate'        => $endDate ?: '—',
                'supervisor'     => $supervisorName ?: '—',
                'companyAddress' => $companyAddress ?: '—',
                'completedHours' => $completedHours,
                'requiredHours'  => $requiredHours,
                'accreditedHours'=> $accreditedHours,
                'totalCurriculumHours' => $promoEval['total_curriculum_hours'],
                'batch'          => $sp?->batch ?? null,
                'evaluation_status' => $promoEval['evaluation_status'],
                'evaluation_score'  => $promoEval['evaluation_score'],
                'submitted_eval_count' => $promoEval['submitted_eval_count'],
                'latest_eval_label' => $promoEval['latest_eval_label'],
                'latest_eval_date'  => $promoEval['latest_eval_date'],
                'has_pending_evaluation' => $promoEval['has_pending_evaluation'],
                'can_promote'    => $promoEval['eligible'],
                'graduation_ready' => $promoEval['eligible'],
                'ineligible_reason' => $promoEval['reason'],
                'companyHours'   => $companyHours,
                'companyRequiredHours' => $companyRequiredHours,
                'supervisorHours' => $supervisorHours,
                'supervisorRequiredHours' => $supervisorRequiredHours,
                'remainingSupervisorHours' => $remainingSupervisorHours,
                'isEligibleForSupervisorHours' => (
                    !$isPulledOut
                    && $approvalStatus !== 'pending'
                    && $emergencyStatus !== 'withdrawn_emergency'
                    && (
                        ($record && in_array($record->status, ['active', 'in_progress', 'completed', 'ojt_started', 'flagged'], true))
                        || $student->ojtInterests->contains(fn($i) => in_array($i->status, ['ojt_started', 'accepted'], true))
                    )
                ),
                'supervisorHourLogs' => $studentSupLogs->map(fn($entry) => [
                    'id'                => $entry->id,
                    'student_user_id'   => $entry->student_user_id,
                    'batch_id'          => $entry->batch_id,
                    'title'             => $entry->title,
                    'reason'            => $entry->reason,
                    'activity_date'     => $entry->activity_date?->toDateString(),
                    'activity_date_fmt' => $entry->activity_date?->format('M d, Y'),
                    'hours'             => (float) $entry->hours,
                    'added_by'          => $entry->supervisor?->name ?? 'OJT Coordinator',
                    'edited_by'         => $entry->editedBy?->name,
                    'edited_at'         => $entry->edited_at?->format('M d, Y h:i A'),
                    'is_edited'         => $entry->edited_at !== null,
                    'created_at'        => $entry->created_at?->format('M d, Y h:i A'),
                ])->values(),
                'hasPlacement'   => $hasPlacement,
                'status'         => $status,
                'approval_status' => $approvalStatus,
                'registration_source' => $sp?->registration_source ?? 'admin',
                'emergency_status' => $emergencyStatus,
                'emergency_request' => $latestEmer ? [
                    'id'                      => $latestEmer->id,
                    'type'                    => $latestEmer->type,
                    'category'                => $latestEmer->category,
                    'reason'                  => $latestEmer->reason,
                    'start_date'              => $latestEmer->start_date?->format('M d, Y'),
                    'expected_return_date'    => $latestEmer->expected_return_date?->format('M d, Y'),
                    'hours_rendered_snapshot' => (float) $latestEmer->hours_rendered_snapshot,
                    'required_hours_snapshot' => (float) $latestEmer->required_hours_snapshot,
                    'coordinator_status'      => $latestEmer->coordinator_status,
                    'coordinator_remarks'     => $latestEmer->coordinator_remarks,
                    'credited_hours'          => $latestEmer->credited_hours !== null ? (float) $latestEmer->credited_hours : null,
                    'academic_verdict'        => $latestEmer->academic_verdict,
                    'supporting_document_url' => $latestEmer->supporting_document_url,
                    'supporting_document_name'=> $latestEmer->supporting_document_name,
                    'supporting_document_path'=> $latestEmer->supporting_document_path,
                    'document_path'           => $latestEmer->supporting_document_path,
                    'fit_to_work_url'         => $latestEmer->fit_to_work_url,
                    'fit_to_work_path'        => $latestEmer->fit_to_work_document_path,
                    'fit_to_work_document_path' => $latestEmer->fit_to_work_document_path,
                    'has_fit_to_work'         => !empty($latestEmer->fit_to_work_document_path),
                    'fit_to_work_uploaded_at' => $latestEmer->updated_at?->format('M d, Y h:i A'),
                    'company_status'          => $latestEmer->company_status,
                    'assets_returned'         => (bool) $latestEmer->assets_returned,
                    'created_at'              => $latestEmer->created_at?->diffForHumans(),
                ] : null,
                'pull_out_status' => $pullOutStatus,
                'is_pulled_out'   => $isPulledOut,
                'previous_company'=> $record?->company_name ?? $posting?->company_name,
                'pull_out_request' => $latestPullOut ? [
                    'id'                      => $latestPullOut->id,
                    'reason_category'         => $latestPullOut->reason_category,
                    'reason'                  => $latestPullOut->reason,
                    'student_letter_url'      => $latestPullOut->student_letter_url,
                    'student_letter_name'     => $latestPullOut->student_letter_name,
                    'hours_rendered_snapshot' => (float) $latestPullOut->hours_rendered_snapshot,
                    'required_hours_snapshot' => (float) $latestPullOut->required_hours_snapshot,
                    'status'                  => $latestPullOut->status,
                    'supervisor_remarks'      => $latestPullOut->supervisor_remarks,
                    'supervisor_action_at'    => $latestPullOut->supervisor_action_at?->format('M d, Y h:i A'),
                    'delivery_method'         => $latestPullOut->delivery_method,
                    'dean_verdict'            => $latestPullOut->dean_verdict,
                    'credited_hours'          => $latestPullOut->credited_hours !== null ? (float) $latestPullOut->credited_hours : null,
                    'created_at'              => $latestPullOut->created_at?->diffForHumans(),
                ] : null,
                'flag'           => ($record?->status === 'flagged') ? 'Needs review' : null,
                'interest_id'          => $acceptedInterest?->id,
                'ojt_posting_id'       => $acceptedInterest?->ojt_posting_id,
                'interest_status'      => $acceptedInterest?->status,
                'ojt_instructions'     => $record?->company_instructions ?? $acceptedInterest?->ojt_instructions,
                'schedule_days'        => $record?->schedule_days ?? $acceptedInterest?->schedule_days,
                'shift_start'          => $record?->shift_start ?? $acceptedInterest?->shift_start,
                'shift_end'            => $record?->shift_end ?? $acceptedInterest?->shift_end,
                'lunch_start'          => $record?->lunch_start ?? $acceptedInterest?->lunch_start,
                'lunch_end'            => $record?->lunch_end ?? $acceptedInterest?->lunch_end,
                'has_lunch_break'      => (bool) ($record?->has_lunch_break ?? $acceptedInterest?->has_lunch_break ?? true),
                'daily_hours'          => (float) ($record?->daily_hours ?? $acceptedInterest?->daily_hours ?? 8.0),
                'weekly_hours'         => (float) ($record?->weekly_hours ?? $acceptedInterest?->weekly_hours ?? 40.0),
                'allow_overtime'       => (bool) ($record?->allow_overtime ?? $acceptedInterest?->allow_overtime ?? false),
                'max_overtime_hours'   => (float) ($record?->max_overtime_hours ?? $acceptedInterest?->max_overtime_hours ?? 0),
                'estimated_end_date'   => ($record?->estimated_end_date ?? $acceptedInterest?->estimated_end_date)?->format('M d, Y'),
                'schedule_confirmed_at' => ($record?->schedule_confirmed_at ?? $acceptedInterest?->schedule_confirmed_at)?->toIso8601String(),
                'has_confirmed_schedule' => (bool) (
                    $record?->schedule_confirmed_at
                    ?? $acceptedInterest?->schedule_confirmed_at
                    ?? (
                        !empty($record?->schedule_days ?? $acceptedInterest?->schedule_days)
                        && !empty($record?->shift_start ?? $acceptedInterest?->shift_start)
                        && !empty($record?->shift_end ?? $acceptedInterest?->shift_end)
                    )
                ),
                'schedule_status' => (function () use ($hasPlacement, $isPulledOut, $approvalStatus, $record, $acceptedInterest, $schedReqByStudent, $student) {
                    if (!$hasPlacement || $isPulledOut || $approvalStatus === 'pending') {
                        return 'undeployed';
                    }
                    $confirmed = $record?->schedule_confirmed_at
                        ?? $acceptedInterest?->schedule_confirmed_at
                        ?? (
                            !empty($record?->schedule_days ?? $acceptedInterest?->schedule_days)
                            && !empty($record?->shift_start ?? $acceptedInterest?->shift_start)
                            && !empty($record?->shift_end ?? $acceptedInterest?->shift_end)
                        );
                    if ($confirmed) {
                        return 'confirmed';
                    }
                    $latestReq = $schedReqByStudent->get($student->id)?->first();
                    if ($latestReq && $latestReq->status === 'pending') {
                        return 'requested';
                    }
                    return 'not_set';
                })(),
                'schedule_request' => (function () use ($schedReqByStudent, $student) {
                    $latestReq = $schedReqByStudent->get($student->id)?->first();
                    return $latestReq ? [
                        'id'              => $latestReq->id,
                        'status'          => $latestReq->status,
                        'request_type'    => $latestReq->request_type,
                        'supervisor_note' => $latestReq->supervisor_note,
                        'requested_at'    => ($latestReq->last_reminded_at ?? $latestReq->created_at)?->diffForHumans(),
                        'fulfilled_at'    => $latestReq->fulfilled_at?->format('M d, Y h:i A'),
                    ] : null;
                })(),
                'dailyLogs'      => $recentLogs,
                'evaluations'    => ['midterm' => 'n/a', 'final' => 'n/a'],
            ];
        });

        $schedFilter = $request->query('schedule_status');
        if ($schedFilter) {
            $data = $data->filter(function ($item) use ($schedFilter) {
                if ($schedFilter === 'missing') {
                    return in_array($item['schedule_status'], ['not_set', 'requested'], true);
                }
                return $item['schedule_status'] === $schedFilter;
            })->values();
        }

        $reqFilter = $request->query('requirements_status');
        if ($reqFilter) {
            $data = $data->filter(function ($item) use ($reqFilter) {
                if ($reqFilter === 'missing') {
                    return $item['is_missing_requirements'] === true;
                }
                if ($reqFilter === 'not_assigned') {
                    return $item['requirements_status'] === 'not_assigned';
                }
                if ($reqFilter === 'not_submitted' || $reqFilter === 'pending') {
                    return $item['requirements_status'] === 'pending';
                }
                if ($reqFilter === 'needs_revision') {
                    return $item['requirements_status'] === 'needs_revision';
                }
                if ($reqFilter === 'submitted') {
                    return $item['requirements_status'] === 'submitted';
                }
                if ($reqFilter === 'verified') {
                    return $item['requirements_status'] === 'verified';
                }
                return true;
            })->values();
        }

        $sections = $data->pluck('section')
            ->filter(fn($s) => $s && $s !== '—')
            ->unique()
            ->sort()
            ->values();

        return response()->json([
            'success'  => true,
            'data'     => $data,
            'sections' => $sections,
        ]);
    }

    /**
     * GET /supervisor/archive
     * Returns historical archived / graduated trainees for the supervisor's program and campus.
     */
    public function archive(Request $request)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        // Fetch users who have actually been promoted / graduated to Alumni (exclude active students with pending evals)
        $graduatesQuery = User::where(function ($q) {
                $q->where('role', 'graduate')
                  ->orWhereHas('graduateProfile')
                  ->orWhereHas('studentProfile', fn($sp) => $sp->where('status', 'alumni')->orWhereRaw('LOWER(year_level) LIKE ?', ['%graduat%']));
            })
            ->whereHas('ojtRecord')
            ->with([
                'studentProfile',
                'graduateProfile',
                'ojtRecord',
                'studentEvaluations' => fn($eq) => $eq->where('status', 'submitted')->orderByDesc('submitted_at'),
                'studentEvaluations.company.companyProfile',
                'ojtRequirements',
                'experiences',
            ])
            ->orderBy('name');

        if (!$course) {
            $graduatesQuery->whereRaw('1 = 0');
        } else {
            $aliases = CourseNormalizer::getAliases($course);
            $graduatesQuery->where(function ($topQ) use ($aliases, $campus) {
                $topQ->whereHas('studentProfile', function ($q) use ($aliases, $campus) {
                    $q->whereIn('program', $aliases);
                    if ($campus) {
                        $q->where(function ($sub) use ($campus) {
                            $sub->where('campus', $campus);
                            if (in_array(strtolower($campus), ['talisay campus', 'main campus'])) {
                                $sub->orWhere('campus', 'Main Campus')->orWhere('campus', 'Talisay Campus');
                            }
                        });
                    }
                })->orWhereHas('graduateProfile', function ($q) use ($aliases, $campus) {
                    $q->whereIn('course', $aliases);
                    if ($campus) {
                        $q->where(function ($sub) use ($campus) {
                            $sub->where('campus', $campus);
                            if (in_array(strtolower($campus), ['talisay campus', 'main campus'])) {
                                $sub->orWhere('campus', 'Main Campus')->orWhere('campus', 'Talisay Campus');
                            }
                        });
                    }
                });
            });
        }

        $graduates = $graduatesQuery->get();

        $mapped = $graduates->map(function ($user) {
            $sp = $user->studentProfile;
            $gp = $user->graduateProfile;
            $ojt = $user->ojtRecord;
            $evals = $user->studentEvaluations;

            // Batch Year: priority: gp.year_graduated -> sp.batch -> school year
            $batch = $gp?->year_graduated ?: ($sp?->batch ?: 'Unspecified Batch');

            // Completed hours calculation
            $completedHours = (float) ($ojt?->completed_hours ?? 0);
            if ($completedHours == 0) {
                $logsSum = (float) TimeLog::where('user_id', $user->id)
                    ->where('status', 'approved')
                    ->sum('hours_rendered');
                if ($logsSum > 0) {
                    $completedHours = $logsSum;
                }
            }
            $fallbackReq = \App\Services\OjtHourSettingsService::resolveForUser($user)['total_required_hours'];
            $requiredHours = (int) ($ojt?->required_hours ?? 0);
            if ($requiredHours <= 0) $requiredHours = $fallbackReq;

            // Evaluations calculation
            $submittedEvals = $evals->where('status', 'submitted');
            $scoredEvals = $submittedEvals->whereNotNull('overall_score');
            $avgScore = $scoredEvals->count() > 0 ? round($scoredEvals->avg('overall_score'), 2) : null;
            $latestEval = $submittedEvals->sortByDesc('submitted_at')->first();

            // Company Name & Location
            $companyName = $ojt?->company_name;
            if (!$companyName && $latestEval?->company) {
                $companyName = $latestEval->company->companyProfile?->company_name ?? $latestEval->company->name;
            }
            if (!$companyName) {
                $exp = $user->experiences?->where('type', 'Internship')->first();
                $companyName = $exp?->company;
            }
            $companyName = $companyName ?: 'Host Training Establishment';

            // Clean Section
            $rawSection = $gp?->section ?: ($sp?->section ?? null);
            $cleanSection = $rawSection ? trim(preg_replace('/^(?:Section|BSIT|BSCS|BSIS|BSCpE)\s*/i', '', $rawSection)) : '—';

            // Tracer Employment Status & Current Job Role
            $currentJob = $user->experiences?->where('is_current', true)->sortByDesc('updated_at')->first();
            $currentJobTitle = $currentJob?->role ?: null;
            $currentJobCompany = $currentJob?->company ?: null;
            $isItRelated = $currentJob ? (bool) $currentJob->is_it_related : false;

            $employmentStatus = $currentJob ? 'employed' : ($gp?->employment_status ?: 'seeking');

            // Qualitative evaluation descriptor based on CHMSU 5-point scale
            $ratingDescriptor = 'Not Graded';
            if ($avgScore !== null) {
                if ($avgScore >= 4.80) $ratingDescriptor = 'Outstanding';
                elseif ($avgScore >= 4.50) $ratingDescriptor = 'Superior';
                elseif ($avgScore >= 4.00) $ratingDescriptor = 'Very Satisfactory';
                elseif ($avgScore >= 3.50) $ratingDescriptor = 'Satisfactory';
                else $ratingDescriptor = 'Fair';
            }

            // Requirements clearance status
            $req = $user->ojtRequirements->sortByDesc('updated_at')->first();
            $reqStatus = $req?->status ?? 'verified';
            $reqItems = is_array($req?->items) ? $req->items : [];
            $approvedItemsCount = count(array_filter($reqItems, fn($it) => ($it['status'] ?? '') === 'approved'));
            $totalItemsCount = count($reqItems);

            return [
                'id'                  => $user->id,
                'name'                => $user->name,
                'email'               => $user->email,
                'phone'               => $sp?->phone ?: '—',
                'avatar'              => $user->avatar ?? $user->avatar_url ?? null,
                'student_id'          => $sp?->student_id ?: ($gp?->student_id ?: '—'),
                'program'             => $sp?->program ?: ($gp?->course ?: 'Information Technology'),
                'campus'              => $sp?->campus ?: ($gp?->campus ?: 'Alijis Campus'),
                'section'             => $cleanSection,
                'batch'               => $batch,
                'company_name'        => $companyName,
                'supervisor_name'     => $ojt?->supervisor_name ?: ($latestEval?->evaluator_name ?: '—'),
                'supervisor_position' => $latestEval?->evaluator_position ?: 'Authorized Company Mentor',
                'company_location'    => $ojt?->location ?: '—',
                'start_date'          => $ojt?->start_date ? Carbon::parse($ojt->start_date)->format('M d, Y') : '—',
                'end_date'            => $ojt?->end_date ? Carbon::parse($ojt->end_date)->format('M d, Y') : ($gp?->approved_at ? Carbon::parse($gp->approved_at)->format('M d, Y') : '—'),
                'completed_hours'     => $completedHours,
                'required_hours'      => $requiredHours,
                'progress_pct'        => min(100, round(($completedHours / max(1, $requiredHours)) * 100)),
                'evaluation_score'    => $avgScore,
                'evaluation_descriptor'=> $ratingDescriptor,
                'evaluations_count'   => $submittedEvals->count(),
                'recommendation'      => $latestEval?->recommendation ?? null,
                'general_feedback'    => $latestEval?->general_feedback ?? null,
                'employment_status'   => $employmentStatus,
                'current_job_title'   => $currentJobTitle,
                'current_job_company' => $currentJobCompany,
                'is_it_related'       => $isItRelated,
                'requirements_status' => $reqStatus,
                'approved_items_count'=> $approvedItemsCount,
                'total_items_count'   => $totalItemsCount,
                'drive_url'           => $sp?->requirements_drive_url ?: null,
                'promoted_at'         => $gp?->approved_at ? Carbon::parse($gp->approved_at)->format('M d, Y') : ($user->updated_at ? Carbon::parse($user->updated_at)->format('M d, Y') : '—'),
            ];
        });

        // Compute KPIs across this scoped cohort
        $totalGraduates = $mapped->count();
        $totalHours = round($mapped->sum('completed_hours'));
        $evalScores = $mapped->pluck('evaluation_score')->filter(fn($s) => $s !== null)->values();
        $avgScore = $evalScores->count() > 0 ? round($evalScores->avg(), 2) : null;

        $employedCount = $mapped->filter(fn($m) => in_array(strtolower($m['employment_status']), ['employed', 'freelance']))->count();
        $employmentRate = $totalGraduates > 0 ? round(($employedCount / $totalGraduates) * 100) : 0;

        // Distinct Batches & Sections for UI Filter Dropdowns
        $batches = $mapped->pluck('batch')->filter(fn($b) => !empty($b) && $b !== 'Unspecified Batch')->unique()->sortDesc()->values();
        $sections = $mapped->pluck('section')->filter(fn($s) => !empty($s) && $s !== '—')->unique()->sort()->values();

        return response()->json([
            'success' => true,
            'data'    => $mapped->values(),
            'kpis'    => [
                'total_graduates' => $totalGraduates,
                'total_hours'     => $totalHours,
                'avg_score'       => $avgScore,
                'employed_count'  => $employedCount,
                'employment_rate' => $employmentRate,
            ],
            'batches'  => $batches,
            'sections' => $sections,
        ]);
    }

    /**
     * GET /supervisor/archive/{userId}
     * Returns full historical dossier for an individual archived student.
     */
    public function archiveDetails(Request $request, $userId)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if (!$course) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: No assigned program configured on your coordinator profile.'], 403);
        }

        $user = User::with([
            'studentProfile',
            'graduateProfile',
            'ojtRecord',
            'studentEvaluations.company.companyProfile',
            'studentEvaluations.template',
            'studentEvaluations.answers.question',
            'ojtRequirements',
            'experiences',
        ])->findOrFail($userId);

        $sp = $user->studentProfile;
        $gp = $user->graduateProfile;

        // Verify scope authorization
        $studentProgram = $sp?->program ?: $gp?->course;
        $studentCampus = $sp?->campus ?: $gp?->campus;
        $aliases = CourseNormalizer::getAliases($course);
        if (!in_array($studentProgram, $aliases, true)) {
            return response()->json(['success' => false, 'message' => 'Unauthorized: Student is not under your assigned program.'], 403);
        }

        // Get time logs summary & recent logs
        $logs = TimeLog::where('user_id', $user->id)
            ->orderByDesc('log_date')
            ->take(50)
            ->get()
            ->map(fn($l) => [
                'id'             => $l->id,
                'date'           => $l->log_date ? Carbon::parse($l->log_date)->format('M d, Y') : '—',
                'hours_rendered' => (float) $l->hours_rendered,
                'time_in'        => $l->time_in ? Carbon::parse($l->time_in)->format('h:i A') : '—',
                'time_out'       => $l->time_out ? Carbon::parse($l->time_out)->format('h:i A') : '—',
                'description'    => $l->description ?? 'Regular OJT duties & tasks',
                'status'         => $l->status ?: 'approved',
            ]);

        // Get evaluations details with rubric criteria breakdown
        $evaluations = $user->studentEvaluations->where('status', 'submitted')->values()->map(function ($ev) {
            $answers = $ev->answers->map(function ($ans) {
                return [
                    'id'            => $ans->id,
                    'category'      => $ans->question?->category ?: 'Core Evaluation Competency',
                    'question_text' => $ans->question?->question_text ?: 'Performance Criterion',
                    'rating_value'  => $ans->rating_value !== null ? (float) $ans->rating_value : null,
                    'text_value'    => $ans->text_value,
                ];
            });

            return [
                'id'                 => $ev->id,
                'term'               => $ev->term,
                'month_label'        => $ev->month_label ?: 'Official Performance Appraisal',
                'overall_score'      => $ev->overall_score !== null ? (float) $ev->overall_score : null,
                'evaluator_name'     => $ev->evaluator_name ?: ($ev->company?->name ?? 'Host Supervisor'),
                'evaluator_position' => $ev->evaluator_position ?: 'Authorized Company Mentor',
                'company_name'       => $ev->company?->companyProfile?->company_name ?? ($user->ojtRecord?->company_name ?? 'Host Company'),
                'submitted_at'       => $ev->submitted_at ? Carbon::parse($ev->submitted_at)->format('M d, Y') : '—',
                'recommendation'     => $ev->recommendation ?: 'Successfully completed training competencies with commendable dedication.',
                'general_feedback'   => $ev->general_feedback,
                'status'             => $ev->status,
                'answers'            => $answers,
            ];
        });

        // Employment Tracer / Current Career Role
        $currentJob = $user->experiences?->where('is_current', true)->sortByDesc('updated_at')->first();
        $allExperiences = $user->experiences?->sortByDesc('period_start')->values()->map(fn($exp) => [
            'role'          => $exp->role,
            'company'       => $exp->company,
            'type'          => $exp->type ?: 'Full-time',
            'period'        => "{$exp->period_start} — " . ($exp->is_current ? 'Present' : ($exp->period_end ?: '—')),
            'location'      => $exp->location ?: 'Philippines',
            'description'   => $exp->description,
            'is_it_related' => (bool) $exp->is_it_related,
            'is_current'    => (bool) $exp->is_current,
        ]) ?? [];

        // Requirements packets
        $requirements = $user->ojtRequirements->map(function ($r) {
            return [
                'id'                  => $r->id,
                'title'               => $r->title ?: 'OJT Document Clearance Packet',
                'status'              => $r->status,
                'items'               => is_array($r->items) ? $r->items : [],
                'supervisor_remarks'  => $r->supervisor_remarks,
                'reviewed_at'         => $r->reviewed_at ? Carbon::parse($r->reviewed_at)->format('M d, Y') : '—',
            ];
        });

        return response()->json([
            'success' => true,
            'data'    => [
                'id'          => $user->id,
                'name'        => $user->name,
                'email'       => $user->email,
                'phone'       => $sp?->phone ?: '—',
                'avatar'      => $user->avatar ?? $user->avatar_url,
                'student_id'  => $sp?->student_id ?: ($gp?->student_id ?: '—'),
                'program'     => $studentProgram,
                'campus'      => $studentCampus,
                'section'     => $gp?->section ?: ($sp?->section ?: '—'),
                'batch'       => $gp?->year_graduated ?: ($sp?->batch ?: '—'),
                'drive_url'   => $sp?->requirements_drive_url ?: null,
                'employment'  => [
                    'status'        => $currentJob ? 'employed' : ($gp?->employment_status ?: 'seeking'),
                    'job_title'     => $currentJob?->role ?: null,
                    'company'       => $currentJob?->company ?: null,
                    'is_it_related' => $currentJob ? (bool) $currentJob->is_it_related : false,
                    'updated'       => $gp?->updated_at ? Carbon::parse($gp->updated_at)->format('M d, Y') : '—',
                ],
                'experiences' => $allExperiences,
                'ojt'         => [
                    'company'          => $user->ojtRecord?->company_name ?? 'Host Training Establishment',
                    'supervisor'       => $user->ojtRecord?->supervisor_name ?? ($evaluations->first()['evaluator_name'] ?? '—'),
                    'supervisor_email' => $user->ojtRecord?->supervisor_email ?? '—',
                    'location'         => $user->ojtRecord?->location ?? '—',
                    'start_date'       => $user->ojtRecord?->start_date ? Carbon::parse($user->ojtRecord->start_date)->format('M d, Y') : '—',
                    'end_date'         => $user->ojtRecord?->end_date ? Carbon::parse($user->ojtRecord->end_date)->format('M d, Y') : '—',
                    'completed_hours'  => (float) ($user->ojtRecord?->completed_hours ?? 0),
                    'required_hours'   => ($user->ojtRecord && $user->ojtRecord->required_hours !== null) ? (int) $user->ojtRecord->required_hours : \App\Services\OjtHourSettingsService::resolveForUser($user)['total_required_hours'],
                    'shift'            => ($user->ojtRecord?->shift_start && $user->ojtRecord?->shift_end)
                                            ? "{$user->ojtRecord->shift_start} — {$user->ojtRecord->shift_end}"
                                            : '8:00 AM — 5:00 PM',
                    'daily_hours'      => (int) ($user->ojtRecord?->daily_hours ?? 8),
                ],
                'logs'        => $logs,
                'evaluations' => $evaluations,
                'requirements'=> $requirements,
            ]
        ]);
    }

    /**
     * GET /supervisor/monitoring
     * Returns all active OJT postings with their accepted students and GPS last-seen data.
     */
    public function monitoringOverview(Request $request)
    {
        app(\App\Services\OjtAbsenceService::class)->triggerSafely();

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        // Include both legacy 'accepted' and current 'ojt_started' — they both mean the trainee is actively doing OJT
        $interestsQuery = StudentOjtInterest::whereIn('status', ['ojt_started', 'accepted'])
            ->with([
                'student',
                'student.studentProfile',
                'student.ojtRecord',
                'posting',
            ]);

        $this->applySupervisorScope($interestsQuery, $course, $campus);

        $interests = $interestsQuery->get();

        // Group by posting
        $grouped = $interests->groupBy('ojt_posting_id');

        $companies = $grouped->map(function ($group) {
            $posting  = $group->first()->posting;
            $students = $group->map(function ($interest) {
                $user    = $interest->student;
                $profile = $user?->studentProfile;
                $record  = $user?->ojtRecord;

                // Last log for GPS position — fall back to user_id query if no ojt_record
                if ($record) {
                    $lastLog = TimeLog::where('ojt_record_id', $record->id)
                        ->orderByDesc('log_date')
                        ->orderByDesc('created_at')
                        ->first();
                } else {
                    $lastLog = $user
                        ? TimeLog::where('user_id', $user->id)
                            ->orderByDesc('log_date')
                            ->orderByDesc('created_at')
                            ->first()
                        : null;
                }

                $accredited = (float) \App\Models\OjtPullOutRequest::where('student_user_id', $user?->id)
                    ->where('status', 'approved')
                    ->sum('credited_hours');

                $completed = $record?->completed_hours;
                if ($completed === null || $completed == 0) {
                    // Recompute from time logs
                    $logsSum = $record
                        ? TimeLog::where('ojt_record_id', $record->id)->sum('hours_rendered')
                        : ($user ? TimeLog::where('user_id', $user->id)->sum('hours_rendered') : 0);
                    $completed = $logsSum > 0 ? $logsSum : ($record?->completed_hours ?? 0);
                }
                $resolvedTarget = \App\Services\OjtHourSettingsService::resolveForUser($user);
                $required  = ($record && $record->required_hours !== null) ? (int) $record->required_hours : max(0, $resolvedTarget['total_required_hours'] - $accredited);

                $name     = $user?->name ?? 'Unknown';
                $initials = collect(explode(' ', $name))
                    ->map(fn($w) => strtoupper($w[0] ?? ''))
                    ->take(2)
                    ->implode('');

                return [
                    'id'              => $user?->id,
                    'name'            => $name,
                    'initials'        => $initials,
                    'course'          => $profile?->program ?? 'N/A',
                    'studentId'       => $profile?->student_id ?? '',
                    'completedHours'  => (float) $completed,
                    'requiredHours'   => (float) $required,
                    'accreditedHours' => $accredited,
                    'curriculumTarget'=> $resolvedTarget['total_required_hours'],
                    'status'          => $record?->status === 'flagged' ? 'flagged' : 'active',
                    'flag'           => null,
                    'lastSeen'       => $lastLog ? (function () use ($lastLog) {
                        $lat = $lastLog->time_out_lat ?? $lastLog->afternoon_out_lat ?? $lastLog->morning_out_lat ?? $lastLog->time_in_lat ?? $lastLog->morning_in_lat ?? $lastLog->latitude;
                        $lng = $lastLog->time_out_lon ?? $lastLog->afternoon_out_lon ?? $lastLog->morning_out_lon ?? $lastLog->time_in_lon ?? $lastLog->morning_in_lon ?? $lastLog->longitude;
                        return ($lat !== null && $lng !== null) ? [
                            'lat'  => (float) $lat,
                            'lng'  => (float) $lng,
                            'time' => $lastLog->log_date?->format('M j, Y'),
                        ] : null;
                    })() : null,
                ];
            })->values();

            return [
                'postingId'      => $posting->id,
                'postingTitle'   => $posting->title,
                'company'        => $posting->company_name,
                'companyAddress' => $posting->location,
                'lat'            => $posting->latitude,
                'lng'            => $posting->longitude,
                'color'          => $posting->company_color ?? '#4A6CF7',
                'activeCount'    => $students->count(),
                'students'       => $students,
            ];
        })->values();

        return response()->json(['data' => $companies]);
    }

    /**
     * GET /supervisor/monitoring/student/{userId}/logs
     * Returns all time log records for a specific student.
     */
    public function monitoringStudentLogs(Request $request, $userId)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        $student = User::with('studentProfile')->find($userId);
        if ($err = $this->authorizeStudentScope($course, $campus, $student?->studentProfile)) {
            return response()->json(['error' => $err], 403);
        }

        $record = OjtRecord::where('user_id', $userId)->first();

        $query = $record
            ? TimeLog::where('ojt_record_id', $record->id)
            : TimeLog::where('user_id', $userId);

        $logs = $query
            ->orderByDesc('log_date')
            ->get()
            ->map(function ($log, $idx) {
                return [
                    'id'                 => $log->id,
                    'date'               => $log->log_date?->format('M j, Y'),
                    'dayLabel'           => $log->log_date?->format('D M j'),
                    'timeIn'             => $log->time_in  ? \Carbon\Carbon::parse($log->time_in)->format('g:i A')  : null,
                    'timeOut'            => $log->time_out ? \Carbon\Carbon::parse($log->time_out)->format('g:i A') : null,
                    'morningIn'          => $log->morning_in ? \Carbon\Carbon::parse($log->morning_in)->format('g:i A') : null,
                    'morningOut'         => $log->morning_out ? \Carbon\Carbon::parse($log->morning_out)->format('g:i A') : null,
                    'afternoonIn'        => $log->afternoon_in ? \Carbon\Carbon::parse($log->afternoon_in)->format('g:i A') : null,
                    'afternoonOut'       => $log->afternoon_out ? \Carbon\Carbon::parse($log->afternoon_out)->format('g:i A') : null,
                    'morningHours'       => (float) ($log->morning_hours ?? 0),
                    'afternoonHours'     => (float) ($log->afternoon_hours ?? 0),
                    'autoMorningTimeout'   => (bool) ($log->auto_morning_timeout ?? false),
                    'autoAfternoonTimeout' => (bool) ($log->auto_afternoon_timeout ?? false),
                    'hours'              => (float) $log->hours_rendered,
                    'regularHours'       => $log->effectiveRegularHours(),
                    'overtimeHours'      => (float) ($log->overtime_hours ?? 0),
                    'overtimeStatus'     => $log->overtime_status ?? 'none',
                    'overtimeReason'     => $log->overtime_reason,
                    'overtimeRejectionReason' => $log->overtime_rejection_reason,
                    'overtimeApprovedAt' => $log->overtime_approved_at?->format('M j, Y g:i A'),
                    'isTimeoutIneligible'=> (bool) ($log->is_timeout_ineligible ?? false),
                    'timeoutIneligibleReason' => $log->timeout_ineligible_reason,
                    'ineligibleHoursEscrow'   => (float) ($log->ineligible_hours_escrow ?? 0),
                    'status'             => $log->status,
                    'task'               => $log->description,
                    'hasGeofenceExemption' => (bool) $log->has_geofence_exemption,
                    'approvalStatus'       => $log->approval_status ?? 'approved',
                    'hoursCredited'        => (float) ($log->hours_credited ?? (($log->approval_status ?? 'approved') === 'approved' ? $log->hours_rendered : 0)),
                    'outOfRangeReason'     => $log->out_of_range_reason,
                    'proofImage'           => $log->proof_image_path ? '/storage/' . ltrim($log->proof_image_path, '/') : null,
                    'rejectionReason'      => $log->rejection_reason,
                    'approvedAt'           => $log->approved_at?->format('M j, Y g:i A'),
                    'locationValidity'   => $log->distance_meters !== null
                        ? ((float) $log->distance_meters <= TimeLog::GEOFENCE_RADIUS_METERS ? 'In Site' : 'Too Far')
                        : ($log->location_validity === 'valid' ? 'In Site' : $log->location_validity),
                    'distanceMeters'     => $log->distance_meters,
                    'inLat'              => (function () use ($log) {
                        $v = $log->time_in_lat ?? $log->morning_in_lat ?? $log->afternoon_in_lat ?? $log->latitude;
                        return $v !== null ? (float) $v : null;
                    })(),
                    'inLon'              => (function () use ($log) {
                        $v = $log->time_in_lon ?? $log->morning_in_lon ?? $log->afternoon_in_lon ?? $log->longitude;
                        return $v !== null ? (float) $v : null;
                    })(),
                    'outLat'             => (function () use ($log) {
                        $v = $log->time_out_lat ?? $log->afternoon_out_lat ?? $log->morning_out_lat;
                        return $v !== null ? (float) $v : null;
                    })(),
                    'outLon'             => (function () use ($log) {
                        $v = $log->time_out_lon ?? $log->afternoon_out_lon ?? $log->morning_out_lon;
                        return $v !== null ? (float) $v : null;
                    })(),
                ];
            });

        return response()->json(['data' => $logs]);
    }

    /**
     * GET /supervisor/analytics
     * Comprehensive analytics data for the analytics page.
     */
    public function analytics(Request $request)
    {
        $userId = $request->user()->id;
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        // All interests in this supervisor's course (or endorsed by supervisor if unassigned)
        $allEndorsedQuery = StudentOjtInterest::query();
        if ($course) {
            $this->applySupervisorScope($allEndorsedQuery, $course, $campus);
        } else {
            $allEndorsedQuery->where('endorsed_by', $userId);
        }

        $allEndorsed = $allEndorsedQuery
            ->with(['student', 'student.studentProfile', 'student.ojtRecord', 'posting'])
            ->get();

        // Active trainees (ojt_started or accepted)
        $activeInterests = $allEndorsed->whereIn('status', ['ojt_started', 'accepted']);

        // All student IDs under this supervisor
        $studentIds = $activeInterests->pluck('student.id')->filter()->unique()->values();

        // ── Trainee progress data ──────────────────────────────────────────────
        $trainees = $activeInterests->map(function ($i) {
            $sp     = $i->student?->studentProfile;
            $record = $i->student?->ojtRecord;
            $accredited = (float) \App\Models\OjtPullOutRequest::where('student_user_id', $i->student?->id)
                ->where('status', 'approved')
                ->sum('credited_hours');

            $completed = (float) ($record?->completed_hours ?? 0);
            if ($completed == 0) {
                $completed = $record
                    ? (float) TimeLog::where('ojt_record_id', $record->id)->sum('hours_rendered')
                    : (float) TimeLog::where('user_id', $i->student->id)->sum('hours_rendered');
            }
            $resolvedTarget = \App\Services\OjtHourSettingsService::resolveForUser($i->student);
            $required = ($record && $record->required_hours !== null) ? (int) $record->required_hours : max(0, $resolvedTarget['total_required_hours'] - $accredited);
            $pct = $required > 0 ? min(100, round(($completed / $required) * 100)) : ($record ? 100 : 0);
            return [
                'id'              => $i->student?->id,
                'name'            => $i->student?->name ?? '—',
                'studentId'       => $sp?->student_id ?? ('STU-2026-' . str_pad($i->student?->id ?? 1, 4, '0', STR_PAD_LEFT)),
                'email'           => $i->student?->email ?? '—',
                'course'          => $sp?->program ?? '—',
                'company'         => $record?->company_name ?? $i->posting?->company_name ?? '—',
                'completedHours'  => $completed,
                'requiredHours'   => $required,
                'accreditedHours' => $accredited,
                'curriculumTarget'=> $resolvedTarget['total_required_hours'],
                'pct'             => $pct,
                'status'          => $record?->status === 'flagged' ? 'flagged' : ($pct >= 100 ? 'completed' : 'active'),
                'startDate'       => $record?->start_date?->format('M d, Y') ?? 'Feb 02, 2026',
                'endDate'         => $record?->end_date?->format('M d, Y') ?? 'May 30, 2026',
            ];
        })->values();

        // ── Endorsement funnel ─────────────────────────────────────────────────
        $allByThisSv = $allEndorsed->count();
        $pendingQuery = StudentOjtInterest::where('status', 'endorsement_requested');
        $this->applySupervisorScope($pendingQuery, $course, $campus);
        $pendingCount = $pendingQuery->count();

        $funnel = [
            'endorsed'    => $allByThisSv,
            'ojt_started' => $allEndorsed->where('status', 'ojt_started')->count(),
            'rejected'    => $allEndorsed->where('status', 'rejected')->count(),
            'pending'     => $pendingCount,
        ];

        // ── Attendance (time logs) stats ───────────────────────────────────────
        $today        = now()->toDateString();
        $weekStart    = now()->startOfWeek()->toDateString();
        $monthStart   = now()->startOfMonth()->toDateString();

        $logsToday  = TimeLog::whereIn('user_id', $studentIds)->whereDate('log_date', $today)->count();
        $logsWeek   = TimeLog::whereIn('user_id', $studentIds)->whereBetween('log_date', [$weekStart, $today])->count();
        $logsMonth  = TimeLog::whereIn('user_id', $studentIds)->whereBetween('log_date', [$monthStart, $today])->count();
        $totalHours = (float) TimeLog::whereIn('user_id', $studentIds)->sum('hours_rendered');

        // Daily log counts for the last 14 days
        $last14 = [];
        for ($d = 13; $d >= 0; $d--) {
            $date = now()->subDays($d)->toDateString();
            $last14[] = [
                'date'  => now()->subDays($d)->format('M j'),
                'count' => TimeLog::whereIn('user_id', $studentIds)->whereDate('log_date', $date)->count(),
                'hours' => (float) TimeLog::whereIn('user_id', $studentIds)->whereDate('log_date', $date)->sum('hours_rendered'),
            ];
        }

        // ── Location validity breakdown ────────────────────────────────────────
        $inSite   = TimeLog::whereIn('user_id', $studentIds)
            ->where(function ($q) {
                $q->where('location_validity', 'In Site')
                  ->orWhere('location_validity', 'valid')
                  ->orWhere(fn ($sq) => $sq->whereNotNull('distance_meters')->where('distance_meters', '<=', TimeLog::GEOFENCE_RADIUS_METERS));
            })->count();
        $tooFar   = TimeLog::whereIn('user_id', $studentIds)
            ->where(function ($q) {
                $q->where('location_validity', 'Too Far')
                  ->orWhere('location_validity', 'not_valid')
                  ->orWhere(fn ($sq) => $sq->whereNotNull('distance_meters')->where('distance_meters', '>', TimeLog::GEOFENCE_RADIUS_METERS));
            })->count();
        $noGps    = TimeLog::whereIn('user_id', $studentIds)
            ->whereNull('location_validity')
            ->whereNull('distance_meters')
            ->whereNull('latitude')
            ->whereNull('time_in_lat')
            ->count();

        // ── Hours distribution buckets ─────────────────────────────────────────
        $hoursBuckets = [
            ['label' => '0–25%',  'count' => $trainees->where('pct', '>=', 0)->where('pct', '<=', 25)->count(),  'color' => '#EF4444'],
            ['label' => '26–50%', 'count' => $trainees->where('pct', '>=', 26)->where('pct', '<=', 50)->count(), 'color' => '#F59E0B'],
            ['label' => '51–75%', 'count' => $trainees->where('pct', '>=', 51)->where('pct', '<=', 75)->count(), 'color' => '#06B6D4'],
            ['label' => '76–99%', 'count' => $trainees->where('pct', '>=', 76)->where('pct', '<=', 99)->count(), 'color' => '#4A6CF7'],
            ['label' => '100%',   'count' => $trainees->where('pct', '>=', 100)->count(),                         'color' => '#10B981'],
        ];

        // ── Course & company breakdown ─────────────────────────────────────────
        $courseDist  = $trainees->groupBy('course')->map->count()->sortDesc()->take(8);
        $companyDist = $trainees->groupBy('company')->map->count()->sortDesc()->take(8);

        // ── Top performers & flagged ───────────────────────────────────────────
        $topPerformers = $trainees->sortByDesc('pct')->take(5)->values();
        $flagged       = $trainees->where('status', 'flagged')->values();

        // ── Recent attendance logs ─────────────────────────────────────────────
        $recentLogs = TimeLog::whereIn('user_id', $studentIds)
            ->with(['user', 'user.studentProfile'])
            ->orderByDesc('log_date')
            ->orderByDesc('time_in')
            ->take(20)
            ->get()
            ->map(fn ($l) => [
                'id'             => $l->id,
                'student'        => $l->user?->name ?? '—',
                'studentId'      => $l->user?->studentProfile?->student_id ?? 'STU-2026-0001',
                'date'           => $l->log_date?->format('M j, Y'),
                'timeIn'         => $l->time_in  ? \Carbon\Carbon::parse($l->time_in)->format('g:i A')  : '—',
                'timeOut'        => $l->time_out ? \Carbon\Carbon::parse($l->time_out)->format('g:i A') : '—',
                'hours'          => (float) $l->hours_rendered,
                'distanceMeters' => $l->distance_meters !== null ? (int) $l->distance_meters : null,
                'task'           => $l->task_description ?? $l->tasks_completed ?? 'Daily OJT duties',
                'validity'       => $l->distance_meters !== null
                    ? ((float) $l->distance_meters <= TimeLog::GEOFENCE_RADIUS_METERS ? 'In Site' : 'Too Far')
                    : ($l->location_validity === 'valid' ? 'In Site' : ($l->location_validity ?? 'N/A')),
            ]);

        return response()->json([
            'success' => true,
            'data' => [
                'kpi' => [
                    'totalEndorsed'   => $allByThisSv,
                    'activeTrainees'  => $activeInterests->count(),
                    'flaggedCount'    => $flagged->count(),
                    'pendingLetters'  => $funnel['pending'],
                    'totalHoursLogged'=> round($totalHours, 1),
                    'logsToday'       => $logsToday,
                    'logsWeek'        => $logsWeek,
                    'logsMonth'       => $logsMonth,
                ],
                'funnel'       => $funnel,
                'trainees'     => $trainees,
                'hoursBuckets' => $hoursBuckets,
                'courseDist'   => $courseDist,
                'companyDist'  => $companyDist,
                'topPerformers'=> $topPerformers,
                'flagged'      => $flagged,
                'last14Days'   => $last14,
                'locationStats'=> ['inSite' => $inSite, 'tooFar' => $tooFar, 'noGps' => $noGps],
                'recentLogs'   => $recentLogs,
            ],
        ]);
    }

    /**
     * Extract required OJT hours from a posting's duration string.
     * Handles "5 months (800 hours)", "6 months / 486 hours", "800 hours", "800".
     * NEVER use FILTER_SANITIZE_NUMBER_INT — it concatenates ALL digit sequences
     * (e.g. "5 months (800 hours)" → "5800").
     */
    private function parseRequiredHours(?string $duration, ?int $default = null): int
    {
        $fallback = $default ?? \App\Services\OjtHourSettingsService::getGlobal()['total_required_hours'];
        if ($duration) {
            // Match explicit hours: "600 hours", "486 hrs", "(600 hours)", "/ 600 hrs"
            if (preg_match('/(\d+)\s*h(?:ours?|rs?)/i', $duration, $m)) {
                return (int) $m[1] ?: $fallback;
            }
            // Plain number string: "800"
            if (preg_match('/^\s*(\d+)\s*$/', trim($duration), $m)) {
                return (int) $m[1] ?: $fallback;
            }
        }
        return $fallback;
    }

    /**
     * POST /supervisor/students/import
     * Batch import students from a CSV file.
     * Scoped and validated against the supervisor's assigned course program.
     */
    public function importStudents(Request $request)
    {
        if ($request->user()->role !== 'supervisor') {
            return response()->json(['message' => 'Unauthorized: OJT Coordinator access required.'], 403);
        }

        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:4096'],
        ]);

        $assignedCourse = $this->getSupervisorCourse($request);
        $assignedCampus = $this->getSupervisorCampus($request);

        // ── Read & sanitise raw content ──────────────────────────────────────
        $content = file_get_contents($request->file('file')->getRealPath());

        // Strip UTF-8 BOM (common in Excel CSV exports)
        $content = ltrim($content, "\xEF\xBB\xBF");

        // Normalise line endings
        $content = str_replace("\r\n", "\n", $content);
        $content = str_replace("\r", "\n", $content);

        $lines = array_values(array_filter(
            array_map('trim', explode("\n", $content)),
            fn ($l) => $l !== ''
        ));

        if (count($lines) < 2) {
            return response()->json(['message' => 'CSV file is empty or has no data rows.'], 422);
        }

        // ── Parse & validate headers ─────────────────────────────────────────
        $rawHeaders = str_getcsv($lines[0]);
        $headers    = array_map(fn ($h) => strtolower(trim($h)), $rawHeaders);

        $required = ['name', 'email', 'student_id'];
        if (!$assignedCourse) {
            $required[] = 'course';
        }

        foreach ($required as $col) {
            if (! in_array($col, $headers, true)) {
                return response()->json([
                    'message' => "Missing required column: \"$col\". Please check your CSV header row.",
                ], 422);
            }
        }

        // Build column-index map
        $idx = [];
        foreach ($headers as $i => $h) {
            $idx[$h] = $i;
        }
        if (! isset($idx['year']) && isset($idx['year_level'])) {
            $idx['year'] = $idx['year_level'];
        }
        if (! isset($idx['middle_initial']) && isset($idx['middle_name'])) {
            $idx['middle_initial'] = $idx['middle_name'];
        }
        if (! isset($idx['birth_date']) && isset($idx['birthdate'])) {
            $idx['birth_date'] = $idx['birthdate'];
        }
        if (! isset($idx['birth_date']) && isset($idx['dob'])) {
            $idx['birth_date'] = $idx['dob'];
        }

        $hasNamePartCols = Schema::hasColumns('users', ['first_name', 'middle_initial', 'last_name']);
        $hasBirthDateCol = Schema::hasColumn('student_profiles', 'birth_date');

        // ── Process rows ─────────────────────────────────────────────────────
        $imported            = 0;
        $skipped             = 0;
        $errors              = [];
        $seenEmails          = [];
        $seenStudentIds      = [];
        $importedCredentials = [];
        $mailErrors          = [];
        $mailSkipped         = 0;

        $get = function (array $values, string $key) use ($idx): ?string {
            if (! isset($idx[$key])) return null;
            $val = $values[$idx[$key]] ?? null;
            return ($val !== null && trim($val) !== '') ? trim($val) : null;
        };

        for ($i = 1, $rowCount = count($lines); $i < $rowCount; $i++) {
            $rowNum = $i + 1;
            $values = str_getcsv($lines[$i]);

            $nameRaw      = $get($values, 'name');
            $name         = $nameRaw ? preg_replace('/\s+/', ' ', trim($nameRaw)) : null;
            $emailRaw     = $get($values, 'email');
            $email        = $emailRaw ? strtolower(trim($emailRaw)) : null;
            $studentId    = StudentIdHelper::sanitize($get($values, 'student_id'));
            $rawCourse    = $get($values, 'course');
            $course       = $rawCourse ? CourseNormalizer::normalize($rawCourse) : $assignedCourse;
            $year         = YearLevelNormalizer::normalize($get($values, 'year'), '4th Year');
            $section      = SectionNormalizer::normalize($get($values, 'section'));
            $campus       = $get($values, 'campus') ?: ($assignedCampus ?: 'Alijis Campus');
            $batchRaw     = $get($values, 'batch');
            $batch        = $batchRaw ? preg_replace('/\s*-\s*/', '-', trim($batchRaw)) : null;
            $birthDateRaw = $get($values, 'birth_date');
            $birthDate    = null;

            if ($birthDateRaw !== null) {
                try {
                    $birthDate = Carbon::parse($birthDateRaw)->format('Y-m-d');
                } catch (\Throwable) {
                    $errors[] = ['row' => $rowNum, 'email' => $email ?? '—', 'reason' => "Invalid birth_date format ({$birthDateRaw})"];
                    $skipped++; continue;
                }
            }

            // ── Per-row validation ───────────────────────────────────────────
            if (! $name) {
                $errors[] = ['row' => $rowNum, 'email' => $email ?? '—', 'reason' => 'Missing name'];
                $skipped++; continue;
            }
            if (! $email) {
                $errors[] = ['row' => $rowNum, 'email' => '—', 'reason' => 'Missing email'];
                $skipped++; continue;
            }
            if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => 'Invalid email format'];
                $skipped++; continue;
            }
            if (! $studentId) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => 'Missing student_id'];
                $skipped++; continue;
            }
            if (! $course) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => 'Missing course'];
                $skipped++; continue;
            }

            // Verify course matches supervisor's assigned program if supervisor has one
            if ($assignedCourse && $course !== $assignedCourse) {
                $errors[] = [
                    'row'    => $rowNum,
                    'email'  => $email,
                    'reason' => "Course does not match your assigned program ($assignedCourse)",
                ];
                $skipped++; continue;
            }

            // Duplicate detection within the same file
            if (in_array(strtolower($email), $seenEmails, true)) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => 'Duplicate email in this file'];
                $skipped++; continue;
            }
            if (in_array($studentId, $seenStudentIds, true)) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => "Duplicate student_id ($studentId) in this file"];
                $skipped++; continue;
            }

            // Database uniqueness checks
            if (User::where('email', $email)->exists()) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => 'Email already registered in system'];
                $skipped++; continue;
            }
            if (StudentProfile::where('student_id', $studentId)->exists()) {
                $errors[] = ['row' => $rowNum, 'email' => $email, 'reason' => "Student ID ($studentId) already exists in system"];
                $skipped++; continue;
            }

            $seenEmails[]     = strtolower($email);
            $seenStudentIds[] = $studentId;

            $nameParts = StudentIdHelper::parseNameParts(
                $name,
                $get($values, 'first_name'),
                $get($values, 'middle_initial'),
                $get($values, 'last_name')
            );

            // ── Create records ───────────────────────────────────────────────
            try {
                $rawId = trim((string) $studentId);
                $tempPassword = 'CHMSU@' . preg_replace('/\s+/', '', $rawId);
                if (strlen($tempPassword) < 8) {
                    $tempPassword = 'CHMSU@' . str_pad($rawId, 6, '0', STR_PAD_LEFT);
                }

                DB::transaction(function () use (
                    $name, $nameParts, $email, $studentId, $course, $year, $section, $campus, $batch, $birthDate, $tempPassword, $hasNamePartCols, $hasBirthDateCol
                ) {
                    $userAttrs = [
                        'name'                 => $name,
                        'email'                => $email,
                        'password'             => Hash::make($tempPassword),
                        'must_change_password' => true,
                        'role'                 => 'student',
                        'onboarding_completed' => true,
                    ];
                    if ($hasNamePartCols) {
                        $userAttrs['first_name']     = $nameParts['first_name'];
                        $userAttrs['middle_initial'] = $nameParts['middle_initial'];
                        $userAttrs['last_name']      = $nameParts['last_name'];
                    }
                    $user = User::create($userAttrs);

                    $profileAttrs = [
                        'user_id'             => $user->id,
                        'school'              => 'Carlos Hilado Memorial State University',
                        'campus'              => $campus ?? 'Alijis Campus',
                        'program'             => $course,
                        'year_level'          => $year ?? '4th Year',
                        'student_id'          => $studentId,
                        'section'             => $section,
                        'batch'               => $batch,
                        'status'              => 'Active',
                        'registration_source' => 'admin',
                        'approval_status'     => 'approved',
                    ];
                    if ($hasBirthDateCol && $birthDate !== null) {
                        $profileAttrs['birth_date'] = $birthDate;
                    }
                    StudentProfile::create($profileAttrs);
                });

                // Queue welcome email with credentials outside of DB transaction (skip reserved non-deliverable test domains)
                StudentWelcome::queueForRecipient(
                    email:             $email,
                    studentName:       $name,
                    studentId:         $studentId,
                    program:           $course,
                    campus:            $campus,
                    temporaryPassword: $tempPassword,
                    mailSkipped:       $mailSkipped,
                    mailErrors:        $mailErrors,
                );

                $importedCredentials[] = [
                    'name'               => $name,
                    'first_name'         => $nameParts['first_name'],
                    'middle_initial'     => $nameParts['middle_initial'],
                    'last_name'          => $nameParts['last_name'],
                    'email'              => $email,
                    'student_id'         => $studentId,
                    'birth_date'         => $birthDate,
                    'course'             => $course,
                    'section'            => $section ?? '—',
                    'temporary_password' => $tempPassword,
                ];

                $imported++;

            } catch (\Throwable $e) {
                $errors[] = [
                    'row'    => $rowNum,
                    'email'  => $email,
                    'reason' => 'Server error: ' . $e->getMessage(),
                ];
                $skipped++;
            }
        }

        $statusNote = " Credentials generated and welcome emails sent.";
        if (!empty($mailErrors)) {
            $statusNote = " (Note: Email sending encountered an issue; see mail_errors or use downloaded credentials).";
        } elseif ($mailSkipped > 0 && $mailSkipped === $imported) {
            $statusNote = " Credentials generated (welcome emails skipped for reserved test addresses).";
        } elseif ($mailSkipped > 0) {
            $statusNote = " Credentials generated ({$mailSkipped} reserved test email(s) skipped; remaining welcome emails sent).";
        }

        return response()->json([
            'success'      => true,
            'imported'     => $imported,
            'skipped'      => $skipped,
            'errors'       => $errors,
            'credentials'  => $importedCredentials,
            'mail_errors'  => $mailErrors,
            'mail_skipped' => $mailSkipped,
            'message'      => $imported > 0
                ? "Successfully imported $imported student(s)." . $statusNote
                : 'No students were imported.',
        ]);
    }

    /**
     * POST /api/supervisor/requirements/assign
     * Assign requirements packet to one or more students (or whole cohort/section) and send notifications.
     */
    public function assignRequirements(Request $request)
    {
        $supervisor = $request->user();

        $validated = $request->validate([
            'student_ids'   => 'nullable|array',
            'student_ids.*' => 'integer|exists:users,id',
            'target_all'    => 'nullable|boolean',
            'scope'         => 'nullable|string|in:all,selected,filtered,missing_only',
            'section'       => 'nullable|string|max:50',
            'interest_id'   => 'nullable|integer|exists:student_ojt_interests,id',
            'posting_id'    => 'nullable|integer|exists:ojt_postings,id',
            'title'         => 'required|string|max:255',
            'items'         => 'required|array|min:1',
            'instructions'  => 'nullable|string|max:2000',
            'due_date'         => 'nullable|date',
            'skip_verified'    => 'nullable|boolean',
            'master_drive_url' => 'nullable|string|max:1000',
        ]);

        $masterDriveUrl = !empty($validated['master_drive_url']) ? trim($validated['master_drive_url']) : null;
        if ($masterDriveUrl && !preg_match('#^https?://#i', $masterDriveUrl)) {
            $masterDriveUrl = 'https://' . $masterDriveUrl;
        }

        // Persist supervisor default master drive if provided
        if ($masterDriveUrl && $supervisor->supervisorProfile) {
            $supervisor->supervisorProfile->update(['master_drive_url' => $masterDriveUrl]);
        }

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        // Build base student pool under supervisor's program
        $baseQuery = User::where('role', 'student')
            ->whereDoesntHave('graduateProfile')
            ->where(function ($q) {
                $q->whereDoesntHave('studentProfile')
                  ->orWhereHas('studentProfile', function ($sp) {
                      $sp->where(function ($sq) {
                          $sq->whereNull('status')->orWhere('status', '!=', 'alumni');
                      })->where(function ($sq) {
                          $sq->whereNull('year_level')->orWhereRaw('LOWER(year_level) NOT LIKE ?', ['%graduat%']);
                      });
                  });
            });

        $this->applySupervisorScope($baseQuery, $course, $campus, 'studentProfile');

        if (!empty($validated['section'])) {
            $sec = trim($validated['section']);
            $baseQuery->whereHas('studentProfile', fn($sp) => $sp->where('section', 'like', "%{$sec}%"));
        }

        if (!empty($validated['student_ids'])) {
            $baseQuery->whereIn('id', $validated['student_ids']);
        } elseif (empty($validated['target_all'])) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide target student IDs or set target_all to true.',
            ], 422);
        }

        $targetStudentIds = $baseQuery->pluck('id')->all();

        if (empty($targetStudentIds)) {
            return response()->json([
                'success' => false,
                'message' => 'No eligible student trainees found matching the selected scope.',
            ], 422);
        }

        $created = [];
        $newlyAssigned = 0;
        $updatedPending = 0;
        $skippedVerified = 0;
        $skipVerified = $validated['skip_verified'] ?? true;

        $supervisorName = $supervisor->name ?: 'OJT Coordinator';
        $supPrefix = (stripos($supervisorName, 'prof') === 0 || stripos($supervisorName, 'dr') === 0 || stripos($supervisorName, 'engr') === 0) ? '' : 'Prof. ';
        $displaySupervisor = $supPrefix . $supervisorName;

        DB::transaction(function () use (
            $validated,
            $supervisor,
            $supervisorName,
            $displaySupervisor,
            $targetStudentIds,
            $skipVerified,
            $masterDriveUrl,
            &$created,
            &$newlyAssigned,
            &$updatedPending,
            &$skippedVerified
        ) {
            // Clean items once for the batch using normalized item format
            $cleanItems = StudentOjtRequirement::normalizeItemsArray($validated['items']);
            if (empty($cleanItems)) {
                return;
            }

            foreach ($targetStudentIds as $studentId) {
                // Check for existing pending/submitted requirement for this student
                $query = StudentOjtRequirement::where('student_user_id', $studentId);
                if (!empty($validated['interest_id'])) {
                    $query->where('interest_id', $validated['interest_id']);
                }
                $existing = $query->latest()->first();

                // Skip students who already have an approved and verified packet
                if ($skipVerified && $existing && $existing->status === 'verified') {
                    $skippedVerified++;
                    continue;
                }

                // Fetch current drive_url from student profile if available
                $studentUser = User::with('studentProfile')->find($studentId);
                $profileDrive = $studentUser?->studentProfile?->requirements_drive_url;

                if ($existing && in_array($existing->status, ['pending', 'needs_revision'])) {
                    $existing->update([
                        'supervisor_user_id' => $supervisor->id,
                        'interest_id'        => $validated['interest_id'] ?? $existing->interest_id,
                        'posting_id'         => $validated['posting_id'] ?? $existing->posting_id,
                        'title'              => $validated['title'],
                        'items'              => $cleanItems,
                        'instructions'       => $validated['instructions'] ?? null,
                        'due_date'           => $validated['due_date'] ?? null,
                        'status'             => $profileDrive ? 'submitted' : 'pending',
                        'master_drive_url'   => $masterDriveUrl ?: $existing->master_drive_url ?: $supervisor->supervisorProfile?->master_drive_url,
                        'drive_url'          => $profileDrive ?: $existing->drive_url,
                        'submitted_at'       => $profileDrive ? ($existing->submitted_at ?: now()) : null,
                    ]);
                    $reqRecord = $existing;
                    $updatedPending++;
                } else {
                    $reqRecord = StudentOjtRequirement::create([
                        'student_user_id'    => $studentId,
                        'supervisor_user_id' => $supervisor->id,
                        'interest_id'        => $validated['interest_id'] ?? null,
                        'posting_id'         => $validated['posting_id'] ?? null,
                        'title'              => $validated['title'],
                        'items'              => $cleanItems,
                        'instructions'       => $validated['instructions'] ?? null,
                        'due_date'           => $validated['due_date'] ?? null,
                        'status'             => $profileDrive ? 'submitted' : 'pending',
                        'master_drive_url'   => $masterDriveUrl ?: $supervisor->supervisorProfile?->master_drive_url,
                        'drive_url'          => $profileDrive,
                        'submitted_at'       => $profileDrive ? now() : null,
                    ]);
                    $newlyAssigned++;
                }

                $created[] = $reqRecord;

                // Send in-app notification to student
                $dueMsg = !empty($validated['due_date'])
                    ? ' Please submit your documents by ' . \Carbon\Carbon::parse($validated['due_date'])->format('M d, Y') . '.'
                    : '';
                $itemsCount = count($cleanItems);
                $itemNames = array_slice(array_column($cleanItems, 'name'), 0, 3);
                $itemsSummary = implode(', ', $itemNames) . ($itemsCount > 3 ? " and " . ($itemsCount - 3) . " more" : "");

                AppNotification::send(
                    $studentId,
                    'requirements_assigned',
                    'OJT Requirements Assigned: ' . $validated['title'],
                    $displaySupervisor . ' assigned ' . $itemsCount . ' requirement(s) (' . $itemsSummary . ') for your OJT.' . $dueMsg . ' Upload your files to Google Drive and submit your folder link.',
                    [
                        'requirement_id' => $reqRecord->id,
                        'supervisor_id'  => $supervisor->id,
                        'supervisor_name'=> $supervisorName,
                        'due_date'       => $validated['due_date'] ?? null,
                        'action_url'     => '#portfolio',
                    ]
                );
            }
        });

        $msgParts = [];
        if ($newlyAssigned > 0) {
            $msgParts[] = "{$newlyAssigned} new packet" . ($newlyAssigned > 1 ? 's assigned' : ' assigned');
        }
        if ($updatedPending > 0) {
            $msgParts[] = "{$updatedPending} pending packet" . ($updatedPending > 1 ? 's updated' : ' updated');
        }
        if ($skippedVerified > 0) {
            $msgParts[] = "{$skippedVerified} verified student" . ($skippedVerified > 1 ? 's skipped (protected)' : ' skipped (protected)');
        }
        $summaryMsg = count($msgParts) > 0 ? implode(', ', $msgParts) . '.' : 'No changes were needed.';

        return response()->json([
            'success' => true,
            'message' => $summaryMsg,
            'summary' => [
                'total_targeted'   => count($targetStudentIds),
                'newly_assigned'   => $newlyAssigned,
                'updated_pending'  => $updatedPending,
                'skipped_verified' => $skippedVerified,
                'errors'           => 0,
            ],
            'data'    => $created,
        ]);
    }

    /**
     * GET /api/supervisor/requirements/student/{studentId}
     * Get assigned requirements and review details for a specific student.
     */
    public function getStudentRequirements(Request $request, $studentId)
    {
        $student = User::with('studentProfile')->findOrFail($studentId);

        $requirements = StudentOjtRequirement::where('student_user_id', $studentId)
            ->with(['supervisor:id,name,email', 'posting:id,title,company_name'])
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'success'                 => true,
            'requirements'            => $requirements,
            'requirements_drive_url'  => $student->studentProfile?->requirements_drive_url,
            'master_drive_url'        => $requirements->first()?->master_drive_url ?: $request->user()->supervisorProfile?->master_drive_url,
        ]);
    }

    /**
     * PUT /api/supervisor/requirements/{id}/review
     * Review submitted requirements: mark as verified or request revision with remarks.
     */
    public function reviewRequirements(Request $request, $id)
    {
        $supervisor = $request->user();
        $validated = $request->validate([
            'status'  => 'required|in:verified,needs_revision,submitted,pending',
            'remarks' => 'nullable|string|max:1000',
        ]);

        $reqRecord = StudentOjtRequirement::with(['student'])->findOrFail($id);

        $updateData = [
            'status'             => $validated['status'],
            'supervisor_remarks' => $validated['remarks'] ?? null,
        ];

        if ($validated['status'] === 'verified') {
            $updateData['verified_at'] = now();
            // Mark all items approved
            $items = $reqRecord->items;
            foreach ($items as &$it) {
                $it['status'] = 'approved';
                $it['remarks'] = null;
                $it['reviewed_at'] = now()->toIso8601String();
            }
            $updateData['items'] = $items;
        } else {
            $updateData['verified_at'] = null;
        }

        $reqRecord->update($updateData);

        $supervisorName = $supervisor->name ?: 'OJT Coordinator';
        $supPrefix = (stripos($supervisorName, 'prof') === 0 || stripos($supervisorName, 'dr') === 0 || stripos($supervisorName, 'engr') === 0) ? '' : 'Prof. ';
        $displaySupervisor = $supPrefix . $supervisorName;

        if ($validated['status'] === 'verified') {
            AppNotification::send(
                $reqRecord->student_user_id,
                'requirements_verified',
                'OJT Requirements Approved!',
                $displaySupervisor . ' has reviewed and verified your OJT requirements folder (' . $reqRecord->title . '). You are approved for the next OJT placement stage!',
                [
                    'requirement_id' => $reqRecord->id,
                    'supervisor_id'  => $supervisor->id,
                    'supervisor_name'=> $supervisorName,
                    'action_url'     => '#ojt',
                ]
            );
        } elseif ($validated['status'] === 'needs_revision') {
            $remarkText = !empty($validated['remarks']) ? ' Remarks: "' . $validated['remarks'] . '"' : '';
            AppNotification::send(
                $reqRecord->student_user_id,
                'requirements_revision',
                'OJT Requirements Revision Requested',
                $displaySupervisor . ' reviewed your OJT requirements folder (' . $reqRecord->title . ') and requested revisions.' . $remarkText . ' Please update your Google Drive folder and resubmit.',
                [
                    'requirement_id' => $reqRecord->id,
                    'supervisor_id'  => $supervisor->id,
                    'supervisor_name'=> $supervisorName,
                    'remarks'        => $validated['remarks'] ?? null,
                    'action_url'     => '#portfolio',
                ]
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Requirement status updated to ' . ucfirst($validated['status']) . '.',
            'data'    => $reqRecord->fresh(['supervisor:id,name', 'posting:id,title']),
        ]);
    }

    /**
     * PUT /api/supervisor/requirements/{id}/item-review
     * Granular review of a single requirement item: approve, request changes, or reset.
     */
    public function reviewRequirementItem(Request $request, $id)
    {
        $supervisor = $request->user();
        $validated = $request->validate([
            'item_id' => 'required|string',
            'action'  => 'required|in:approve,request_changes,reset',
            'remarks' => 'nullable|string|max:1000',
        ]);

        if ($validated['action'] === 'request_changes' && empty(trim($validated['remarks'] ?? ''))) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide specific remarks explaining what needs to be changed.',
            ], 422);
        }

        $reqRecord = StudentOjtRequirement::with(['student'])->findOrFail($id);
        $items = $reqRecord->items;
        $matched = false;
        $targetItemName = '';

        foreach ($items as &$it) {
            if ($it['id'] === $validated['item_id'] || $it['name'] === $validated['item_id']) {
                $matched = true;
                $targetItemName = $it['name'];
                if ($validated['action'] === 'approve') {
                    $it['status'] = 'approved';
                    $it['remarks'] = null;
                    $it['reviewed_at'] = now()->toIso8601String();
                } elseif ($validated['action'] === 'request_changes') {
                    $it['status'] = 'needs_revision';
                    $it['remarks'] = trim($validated['remarks']);
                    $it['reviewed_at'] = now()->toIso8601String();
                } else {
                    $it['status'] = 'pending';
                    $it['remarks'] = null;
                    $it['reviewed_at'] = null;
                }
                break;
            }
        }

        if (!$matched) {
            return response()->json([
                'success' => false,
                'message' => 'Requirement item not found.',
            ], 404);
        }

        $reqRecord->items = $items;
        $newStatus = $reqRecord->recalculateStatus();
        $reqRecord->save();

        $supervisorName = $supervisor->name ?: 'OJT Coordinator';
        $supPrefix = (stripos($supervisorName, 'prof') === 0 || stripos($supervisorName, 'dr') === 0 || stripos($supervisorName, 'engr') === 0) ? '' : 'Prof. ';
        $displaySupervisor = $supPrefix . $supervisorName;

        // Count stats
        $approvedCount = count(array_filter($items, fn($it) => $it['status'] === 'approved'));
        $totalCount = count($items);

        // Notify student based on action
        if ($validated['action'] === 'approve') {
            if ($newStatus === 'verified') {
                AppNotification::send(
                    $reqRecord->student_user_id,
                    'requirements_verified',
                    'All OJT Requirements Approved! 🎉',
                    $displaySupervisor . ' verified all your OJT requirements (' . $reqRecord->title . '). You are officially cleared for OJT company placement!',
                    [
                        'requirement_id' => $reqRecord->id,
                        'supervisor_id'  => $supervisor->id,
                        'action_url'     => '#ojt',
                    ]
                );
            } else {
                AppNotification::send(
                    $reqRecord->student_user_id,
                    'requirement_item_approved',
                    'Requirement Approved: ' . $targetItemName,
                    $displaySupervisor . ' approved "' . $targetItemName . '" (' . $approvedCount . '/' . $totalCount . ' documents verified).',
                    [
                        'requirement_id' => $reqRecord->id,
                        'item_id'        => $validated['item_id'],
                        'action_url'     => '#portfolio',
                    ]
                );
            }
        } elseif ($validated['action'] === 'request_changes') {
            AppNotification::send(
                $reqRecord->student_user_id,
                'requirement_item_revision',
                'Changes Requested: ' . $targetItemName,
                $displaySupervisor . ' requested revisions on "' . $targetItemName . '": "' . trim($validated['remarks']) . '". Please update your file in your Google Drive subfolder.',
                [
                    'requirement_id' => $reqRecord->id,
                    'item_id'        => $validated['item_id'],
                    'remarks'        => trim($validated['remarks']),
                    'action_url'     => '#portfolio',
                ]
            );
        }

        return response()->json([
            'success'     => true,
            'message'     => 'Requirement item updated successfully.',
            'status'      => $newStatus,
            'data'        => $reqRecord->fresh(['supervisor:id,name', 'posting:id,title']),
        ]);
    }

    /**
     * PUT /api/supervisor/requirements/{id}/batch-approve
     * Batch approve all requirement items for a student at once.
     */
    public function batchApproveRequirements(Request $request, $id)
    {
        $supervisor = $request->user();
        $reqRecord = StudentOjtRequirement::with(['student'])->findOrFail($id);

        $items = $reqRecord->items;
        foreach ($items as &$it) {
            $it['status'] = 'approved';
            $it['remarks'] = null;
            $it['reviewed_at'] = now()->toIso8601String();
        }

        $reqRecord->items = $items;
        $reqRecord->status = 'verified';
        $reqRecord->verified_at = now();
        $reqRecord->supervisor_remarks = 'All requirements approved in batch verification.';
        $reqRecord->save();

        $supervisorName = $supervisor->name ?: 'OJT Coordinator';
        $supPrefix = (stripos($supervisorName, 'prof') === 0 || stripos($supervisorName, 'dr') === 0 || stripos($supervisorName, 'engr') === 0) ? '' : 'Prof. ';
        $displaySupervisor = $supPrefix . $supervisorName;

        AppNotification::send(
            $reqRecord->student_user_id,
            'requirements_verified',
            'All OJT Requirements Approved! 🎉',
            $displaySupervisor . ' approved all documents in your OJT requirements folder (' . $reqRecord->title . '). You are now cleared to apply for company placements!',
            [
                'requirement_id' => $reqRecord->id,
                'supervisor_id'  => $supervisor->id,
                'supervisor_name'=> $supervisorName,
                'action_url'     => '#ojt',
            ]
        );

        return response()->json([
            'success'     => true,
            'message'     => 'All requirements approved and student verified successfully.',
            'data'        => $reqRecord->fresh(['supervisor:id,name', 'posting:id,title']),
        ]);
    }

    /**
     * POST /api/supervisor/requirements/{id}/items
     * Dynamically add a requirement item to a student's packet.
     */
    public function addRequirementItem(Request $request, $id)
    {
        $supervisor = $request->user();
        $validated = $request->validate([
            'name'     => 'required|string|max:255',
            'required' => 'nullable|boolean',
        ]);

        $reqRecord = StudentOjtRequirement::with(['student'])->findOrFail($id);
        $items = $reqRecord->items;

        $newItem = [
            'id'          => 'req_' . substr(md5(uniqid(mt_rand(), true)), 0, 10),
            'name'        => trim($validated['name']),
            'required'    => isset($validated['required']) ? (bool)$validated['required'] : true,
            'status'      => 'pending',
            'remarks'     => null,
            'reviewed_at' => null,
        ];

        $items[] = $newItem;
        $reqRecord->items = $items;
        $reqRecord->recalculateStatus();
        $reqRecord->save();

        $supervisorName = $supervisor->name ?: 'OJT Coordinator';
        $supPrefix = (stripos($supervisorName, 'prof') === 0 || stripos($supervisorName, 'dr') === 0 || stripos($supervisorName, 'engr') === 0) ? '' : 'Prof. ';
        $displaySupervisor = $supPrefix . $supervisorName;

        AppNotification::send(
            $reqRecord->student_user_id,
            'requirements_updated',
            'Requirement Added: ' . $newItem['name'],
            $displaySupervisor . ' added "' . $newItem['name'] . '" to your OJT requirements checklist.',
            [
                'requirement_id' => $reqRecord->id,
                'item_id'        => $newItem['id'],
                'action_url'     => '#portfolio',
            ]
        );

        return response()->json([
            'success'     => true,
            'message'     => 'Requirement item added successfully.',
            'item'        => $newItem,
            'data'        => $reqRecord->fresh(['supervisor:id,name', 'posting:id,title']),
        ]);
    }

    /**
     * DELETE /api/supervisor/requirements/{id}/items/{itemId}
     * Remove a requirement item from a student's packet.
     */
    public function deleteRequirementItem(Request $request, $id, $itemId)
    {
        $supervisor = $request->user();
        $reqRecord = StudentOjtRequirement::with(['student'])->findOrFail($id);

        $items = $reqRecord->items;
        $filtered = [];
        $removedName = '';

        foreach ($items as $it) {
            if ($it['id'] === $itemId || $it['name'] === $itemId) {
                $removedName = $it['name'];
            } else {
                $filtered[] = $it;
            }
        }

        if (empty($removedName)) {
            return response()->json([
                'success' => false,
                'message' => 'Requirement item not found.',
            ], 404);
        }

        $reqRecord->items = array_values($filtered);
        $reqRecord->recalculateStatus();
        $reqRecord->save();

        $supervisorName = $supervisor->name ?: 'OJT Coordinator';
        $supPrefix = (stripos($supervisorName, 'prof') === 0 || stripos($supervisorName, 'dr') === 0 || stripos($supervisorName, 'engr') === 0) ? '' : 'Prof. ';
        $displaySupervisor = $supPrefix . $supervisorName;

        AppNotification::send(
            $reqRecord->student_user_id,
            'requirements_updated',
            'Requirement Removed: ' . $removedName,
            $displaySupervisor . ' removed "' . $removedName . '" from your OJT requirements checklist.',
            [
                'requirement_id' => $reqRecord->id,
                'action_url'     => '#portfolio',
            ]
        );

        return response()->json([
            'success'     => true,
            'message'     => 'Requirement item removed successfully.',
            'data'        => $reqRecord->fresh(['supervisor:id,name', 'posting:id,title']),
        ]);
    }

    /**
     * GET /api/supervisor/requirement-templates
     * List all personalized requirement templates owned by the authenticated supervisor.
     */
    public function getRequirementTemplates(Request $request)
    {
        $supervisor = $request->user();
        $templates = SupervisorRequirementTemplate::where('supervisor_user_id', $supervisor->id)
            ->orderBy('name')
            ->get();

        return response()->json([
            'success' => true,
            'data'    => $templates,
        ]);
    }

    /**
     * POST /api/supervisor/requirement-templates
     * Create a new personalized requirement template.
     */
    public function saveRequirementTemplate(Request $request)
    {
        $supervisor = $request->user();

        $validated = $request->validate([
            'name'                     => 'required|string|max:255',
            'title'                    => 'required|string|max:255',
            'items'                    => 'required|array|min:1',
            'instructions'             => 'nullable|string|max:2000',
            'default_master_drive_url' => 'nullable|string|max:1000',
        ]);

        $cleanItems = StudentOjtRequirement::normalizeItemsArray($validated['items']);
        if (empty($cleanItems)) {
            return response()->json([
                'success' => false,
                'message' => 'Please provide at least one valid requirement item.',
            ], 422);
        }

        $template = SupervisorRequirementTemplate::create([
            'supervisor_user_id'       => $supervisor->id,
            'name'                     => trim($validated['name']),
            'title'                    => trim($validated['title']),
            'items'                    => $cleanItems,
            'instructions'             => !empty($validated['instructions']) ? trim($validated['instructions']) : null,
            'default_master_drive_url' => !empty($validated['default_master_drive_url']) ? trim($validated['default_master_drive_url']) : null,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Personalized template "' . $template->name . '" saved successfully.',
            'data'    => $template,
        ], 201);
    }

    /**
     * PUT /api/supervisor/requirement-templates/{id}
     * Update an existing personalized requirement template.
     */
    public function updateRequirementTemplate(Request $request, $id)
    {
        $supervisor = $request->user();
        $template = SupervisorRequirementTemplate::where('supervisor_user_id', $supervisor->id)->findOrFail($id);

        $validated = $request->validate([
            'name'                     => 'sometimes|required|string|max:255',
            'title'                    => 'sometimes|required|string|max:255',
            'items'                    => 'sometimes|required|array|min:1',
            'instructions'             => 'nullable|string|max:2000',
            'default_master_drive_url' => 'nullable|string|max:1000',
        ]);

        if (isset($validated['items'])) {
            $cleanItems = StudentOjtRequirement::normalizeItemsArray($validated['items']);
            if (empty($cleanItems)) {
                return response()->json([
                    'success' => false,
                    'message' => 'Please provide at least one valid requirement item.',
                ], 422);
            }
            $template->items = $cleanItems;
        }

        if (isset($validated['name'])) {
            $template->name = trim($validated['name']);
        }
        if (isset($validated['title'])) {
            $template->title = trim($validated['title']);
        }
        if (array_key_exists('instructions', $validated)) {
            $template->instructions = !empty($validated['instructions']) ? trim($validated['instructions']) : null;
        }
        if (array_key_exists('default_master_drive_url', $validated)) {
            $template->default_master_drive_url = !empty($validated['default_master_drive_url']) ? trim($validated['default_master_drive_url']) : null;
        }

        $template->save();

        return response()->json([
            'success' => true,
            'message' => 'Template "' . $template->name . '" updated successfully.',
            'data'    => $template,
        ]);
    }

    /**
     * DELETE /api/supervisor/requirement-templates/{id}
     * Delete a personalized requirement template.
     */
    public function deleteRequirementTemplate(Request $request, $id)
    {
        $supervisor = $request->user();
        $template = SupervisorRequirementTemplate::where('supervisor_user_id', $supervisor->id)->findOrFail($id);
        $name = $template->name;
        $template->delete();

        return response()->json([
            'success' => true,
            'message' => 'Template "' . $name . '" deleted successfully.',
        ]);
    }

    /**
     * GET /api/supervisor/requirement-catalog
     * Return dynamic requirement choices categorized into stages, including supervisor-created custom items.
     */
    public function getRequirementCatalog(Request $request)
    {
        $supervisor = $request->user();

        // Base standardized document catalog
        $catalog = [
            [
                'category'    => 'Pre-Deployment & Clearance',
                'description' => 'CHED & University standard pre-internship clearance documents',
                'key'         => 'pre_deployment',
                'items'       => [
                    'Parents / Guardian Waiver (Notarized)',
                    'Medical Examination Certificate (Fit to Work)',
                    'Certificate of Registration (COR) / Study Load',
                    'Barangay or Police Clearance',
                    'OJT Training Agreement / MOA',
                    'Updated Resume / Curriculum Vitae',
                    'Good Moral Character Certificate',
                    'OJT Endorsement Letter',
                    '2x2 ID Photo (White Background)',
                    'Student Practicum Insurance Policy',
                ],
            ],
            [
                'category'    => 'In-Progress & Midterm Logs',
                'description' => 'Periodic attendance, performance, and reflective logs',
                'key'         => 'in_progress',
                'items'       => [
                    'Midterm OJT Progress Report',
                    'Midterm Daily Time Record (DTR) signed by Company Supervisor',
                    'Weekly Internship Reflective Journal (Weeks 1-6)',
                    'Host Company Supervisor Midterm Evaluation Form',
                    'OJT Attendance Logsheet',
                ],
            ],
            [
                'category'    => 'Final Clearance & Exit',
                'description' => 'Completion certification and academic endorsement requirements',
                'key'         => 'final_clearance',
                'items'       => [
                    'Certificate of OJT Completion from Host Company',
                    'Final Daily Time Record (Required Hours Completed)',
                    'Host Company Supervisor Final Performance Evaluation',
                    'Comprehensive OJT Narrative / Capstone Report',
                    'Student Practicum Exit Survey / Clearance Form',
                    'Certificate of Appearance / Deployment Order',
                ],
            ],
        ];

        // Gather all existing items in catalog to avoid duplicates
        $knownItems = [];
        foreach ($catalog as $cat) {
            foreach ($cat['items'] as $it) {
                $knownItems[mb_strtolower(trim($it))] = true;
            }
        }

        // Dynamically harvest custom items previously created by this supervisor
        $customItems = [];

        // 1. From supervisor\'s saved templates
        $templates = SupervisorRequirementTemplate::where('supervisor_user_id', $supervisor->id)->get();
        foreach ($templates as $tmpl) {
            if (is_array($tmpl->items)) {
                foreach ($tmpl->items as $it) {
                    $name = is_array($it) ? ($it['name'] ?? $it['title'] ?? '') : (string)$it;
                    $cleanName = trim($name);
                    $lower = mb_strtolower($cleanName);
                    if ($cleanName !== '' && !isset($knownItems[$lower])) {
                        $knownItems[$lower] = true;
                        $customItems[] = $cleanName;
                    }
                }
            }
        }

        // 2. From previously assigned requirements by this supervisor
        $assigned = StudentOjtRequirement::where('supervisor_user_id', $supervisor->id)
            ->latest()
            ->limit(30)
            ->get();
        foreach ($assigned as $req) {
            if (is_array($req->items)) {
                foreach ($req->items as $it) {
                    $name = is_array($it) ? ($it['name'] ?? $it['title'] ?? '') : (string)$it;
                    $cleanName = trim($name);
                    $lower = mb_strtolower($cleanName);
                    if ($cleanName !== '' && !isset($knownItems[$lower])) {
                        $knownItems[$lower] = true;
                        $customItems[] = $cleanName;
                    }
                }
            }
        }

        if (!empty($customItems)) {
            $catalog[] = [
                'category'    => 'My Custom Requirements',
                'description' => 'Custom documents created by you across templates and batches',
                'key'         => 'custom',
                'items'       => array_values($customItems),
            ];
        }

        // Flat array of all distinct items for quick lookup
        $flat = [];
        foreach ($catalog as $c) {
            foreach ($c['items'] as $item) {
                if (!in_array($item, $flat, true)) {
                    $flat[] = $item;
                }
            }
        }

        return response()->json([
            'success'    => true,
            'categories' => $catalog,
            'all_items'  => $flat,
        ]);
    }

    /**
     * GET /api/supervisor/emergency-requests
     * List all student emergency requests within the supervisor's program.
     */
    public function getEmergencyRequests(Request $request)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        $query = OjtEmergencyRequest::with([
            'student.studentProfile',
            'ojtRecord',
            'ojtInterest.posting',
            'coordinator:id,name',
        ])->latest();

        $this->applySupervisorScope($query, $course, $campus);

        $requests = $query->get()->map(function ($em) {
            return [
                'id'                      => $em->id,
                'student_id'              => $em->student_user_id,
                'student_name'            => $em->student?->name ?? 'Student',
                'student_email'           => $em->student?->email,
                'course'                  => $em->student?->studentProfile?->program ?? '—',
                'company_name'            => $em->ojtRecord?->company_name ?? $em->ojtInterest?->posting?->company_name ?? '—',
                'company_user_id'         => $em->ojtInterest?->posting?->company_user_id,
                'posting_title'           => $em->ojtInterest?->posting?->title ?? 'OJT Trainee',
                'type'                    => $em->type,
                'category'                => $em->category,
                'reason'                  => $em->reason,
                'start_date'              => $em->start_date?->format('M d, Y'),
                'expected_return_date'    => $em->expected_return_date?->format('M d, Y'),
                'actual_return_date'      => $em->actual_return_date?->format('M d, Y'),
                'hours_rendered_snapshot' => (float) $em->hours_rendered_snapshot,
                'required_hours_snapshot' => (float) $em->required_hours_snapshot,
                'coordinator_status'      => $em->coordinator_status,
                'coordinator_remarks'     => $em->coordinator_remarks,
                'coordinator_name'        => $em->coordinator?->name,
                'coordinator_action_at'   => $em->coordinator_action_at?->diffForHumans(),
                'credited_hours'          => $em->credited_hours !== null ? (float) $em->credited_hours : null,
                'academic_verdict'        => $em->academic_verdict,
                'supporting_document_url' => $em->supporting_document_url,
                'supporting_document_name'=> $em->supporting_document_name,
                'supporting_document_path'=> $em->supporting_document_path,
                'document_path'           => $em->supporting_document_path,
                'fit_to_work_url'         => $em->fit_to_work_url,
                'fit_to_work_path'        => $em->fit_to_work_document_path,
                'fit_to_work_document_path' => $em->fit_to_work_document_path,
                'has_fit_to_work'         => !empty($em->fit_to_work_document_path),
                'fit_to_work_uploaded_at' => $em->updated_at?->format('M d, Y h:i A'),
                'company_status'          => $em->company_status,
                'assets_returned'         => (bool) $em->assets_returned,
                'created_at'              => $em->created_at?->diffForHumans(),
            ];
        });

        return response()->json([
            'success' => true,
            'data'    => $requests,
        ]);
    }

    /**
     * PUT /api/supervisor/emergency-requests/{id}/review
     * Review and decide on a student emergency leave or stoppage request.
     */
    public function reviewEmergencyRequest(Request $request, $id)
    {
        $validated = $request->validate([
            'action'                   => 'required|in:approve,reject,request_consultation,clear_fit_to_work',
            'academic_verdict'         => 'nullable|in:excused_leave,incomplete_inc,official_drop',
            'credited_hours'           => 'nullable|numeric|min:0|max:1000',
            'coordinator_remarks'      => 'nullable|string|max:2000',
            'new_expected_return_date' => 'nullable|date',
        ]);

        $supervisor = $request->user();
        $emergency  = OjtEmergencyRequest::with(['student.studentProfile', 'ojtRecord', 'ojtInterest.posting'])->findOrFail($id);
        $student    = $emergency->student;
        $interest   = $emergency->ojtInterest;
        $ojtRecord  = $emergency->ojtRecord;
        $posting    = $interest?->posting;

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if ($err = $this->authorizeStudentScope($course, $campus, $student?->studentProfile, true)) {
            return response()->json(['success' => false, 'message' => $err], 403);
        }

        if (isset($validated['credited_hours']) && $validated['credited_hours'] !== null) {
            $maxCreditable = max(0.0, (float) ($emergency->hours_rendered_snapshot ?? 0));
            if ((float) $validated['credited_hours'] > $maxCreditable) {
                return response()->json([
                    'success' => false,
                    'message' => "Credited hours cannot exceed the student's rendered snapshot ({$maxCreditable} hrs).",
                ], 422);
            }
        }

        DB::transaction(function () use ($validated, $supervisor, $emergency, $student, $interest, $ojtRecord, $posting) {
            $action = $validated['action'];
            $remarks = $validated['coordinator_remarks'] ?? null;

            if ($action === 'approve') {
                if ($emergency->type === 'temporary_leave') {
                    $emergency->update([
                        'coordinator_status'    => 'approved',
                        'coordinator_remarks'   => $remarks,
                        'coordinator_action_by' => $supervisor->id,
                        'coordinator_action_at' => now(),
                        'academic_verdict'      => $validated['academic_verdict'] ?? 'excused_leave',
                        'expected_return_date'  => $validated['new_expected_return_date'] ?? $emergency->expected_return_date,
                    ]);

                    if ($interest) {
                        $interest->update(['status' => 'on_leave']);
                    }
                    if ($ojtRecord) {
                        $ojtRecord->update(['status' => 'on_leave']);
                    }

                    // Send approval notifications
                    AppNotification::send(
                        $student->id,
                        'emergency_leave_approved',
                        'Medical / Emergency Leave Approved',
                        "Your OJT Coordinator approved your leave until {$emergency->expected_return_date?->format('M d, Y')}. Attendance is safely paused; get well soon!",
                        ['emergency_id' => $emergency->id]
                    );

                    if ($posting?->company_user_id) {
                        AppNotification::send(
                            $posting->company_user_id,
                            'emergency_leave_approved_company',
                            'Trainee Leave of Absence Authorized',
                            "OJT Coordinator approved an emergency leave of absence for {$student->name} until {$emergency->expected_return_date?->format('M d, Y')}.",
                            ['emergency_id' => $emergency->id, 'student_id' => $student->id]
                        );
                    }
                } elseif ($emergency->type === 'permanent_withdrawal') {
                    $credited = isset($validated['credited_hours']) && $validated['credited_hours'] !== null
                        ? (float) $validated['credited_hours']
                        : (float) $emergency->hours_rendered_snapshot;

                    $verdict = $validated['academic_verdict'] ?? 'incomplete_inc';

                    $emergency->update([
                        'coordinator_status'    => 'approved',
                        'coordinator_remarks'   => $remarks,
                        'coordinator_action_by' => $supervisor->id,
                        'coordinator_action_at' => now(),
                        'credited_hours'        => $credited,
                        'academic_verdict'      => $verdict,
                    ]);

                    if ($interest) {
                        $interest->update(['status' => 'withdrawn_emergency']);
                    }
                    if ($ojtRecord) {
                        $ojtRecord->update([
                            'status'          => 'withdrawn_emergency',
                            'completed_hours' => $credited,
                        ]);
                    }

                    // Restore company posting slot
                    if ($posting) {
                        $posting->increment('slots_remaining');
                    }

                    // Send withdrawal notifications
                    AppNotification::send(
                        $student->id,
                        'emergency_withdrawal_finalized',
                        'OJT Stoppage & Withdrawal Finalized',
                        "Your OJT stoppage has been officially processed. {$credited} hours have been credited on your record. Academic verdict: " . ucwords(str_replace('_', ' ', $verdict)) . ".",
                        ['emergency_id' => $emergency->id, 'credited_hours' => $credited]
                    );

                    if ($posting?->company_user_id) {
                        AppNotification::send(
                            $posting->company_user_id,
                            'emergency_withdrawal_company',
                            'Trainee OJT Withdrawal Finalized',
                            "OJT Stoppage for {$student->name} has been finalized. 1 training slot has been restored to your posting \"{$posting->title}\".",
                            ['emergency_id' => $emergency->id, 'student_id' => $student->id, 'posting_id' => $posting->id]
                        );
                    }
                }
            } elseif ($action === 'clear_fit_to_work') {
                // Resume training after medical leave
                $emergency->update([
                    'cleared_to_resume_at'  => now(),
                    'actual_return_date'    => now()->toDateString(),
                    'coordinator_remarks'   => $remarks ?: 'Fit to work clearance accepted. Trainee resumed OJT training.',
                    'coordinator_action_by' => $supervisor->id,
                    'coordinator_action_at' => now(),
                ]);

                if ($interest) {
                    $interest->update(['status' => 'ojt_started']);
                }
                if ($ojtRecord) {
                    $ojtRecord->update(['status' => 'active']);
                }

                AppNotification::send(
                    $student->id,
                    'fit_to_work_cleared',
                    'Cleared to Resume OJT Training!',
                    "Your Fit-to-Work medical clearance was accepted by your Coordinator. Attendance time-in is now reactivated.",
                    ['emergency_id' => $emergency->id]
                );

                if ($posting?->company_user_id) {
                    AppNotification::send(
                        $posting->company_user_id,
                        'trainee_resumed_ojt',
                        'Trainee Resumed OJT Training',
                        "{$student->name} has been medically cleared and resumes their internship training today.",
                        ['emergency_id' => $emergency->id, 'student_id' => $student->id]
                    );
                }
            } elseif ($action === 'reject') {
                $emergency->update([
                    'coordinator_status'    => 'rejected',
                    'coordinator_remarks'   => $remarks ?: 'Emergency request was not approved per coordinator review.',
                    'coordinator_action_by' => $supervisor->id,
                    'coordinator_action_at' => now(),
                ]);

                // Restore active status
                if ($interest && $interest->status === 'stoppage_requested') {
                    $interest->update(['status' => 'ojt_started']);
                }
                if ($ojtRecord && $ojtRecord->status === 'on_leave') {
                    $ojtRecord->update(['status' => 'active']);
                }

                AppNotification::send(
                    $student->id,
                    'emergency_request_rejected',
                    'OJT Emergency Request Notice',
                    "Your emergency request was reviewed by your Coordinator. Feedback: " . ($remarks ?: 'Please reach out to your coordinator.'),
                    ['emergency_id' => $emergency->id]
                );
            } elseif ($action === 'request_consultation') {
                $emergency->update([
                    'coordinator_status'    => 'consultation_requested',
                    'coordinator_remarks'   => $remarks ?: 'Coordinator requested an academic consultation regarding your emergency request.',
                    'coordinator_action_by' => $supervisor->id,
                    'coordinator_action_at' => now(),
                ]);

                AppNotification::send(
                    $student->id,
                    'consultation_requested',
                    'Consultation Requested by Coordinator',
                    "Your OJT Coordinator requested a conference regarding your emergency notice: " . ($remarks ?: 'Please message your coordinator.'),
                    ['emergency_id' => $emergency->id]
                );
            }
        });

        return response()->json([
            'success' => true,
            'message' => 'Emergency request has been reviewed and updated.',
            'data'    => $emergency->fresh(['coordinator:id,name']),
        ]);
    }
    /* ── POST /api/supervisor/trainees/{id}/approve ── */
    public function approveStudent(Request $request, $id)
    {
        $supervisor = $request->user();
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        $studentQuery = User::where('role', 'student')->where('id', $id);
        $this->applySupervisorScope($studentQuery, $course, $campus, 'studentProfile');
        $student = $studentQuery->firstOrFail();
        $profile = $student->studentProfile;
        if (!$profile) {
            return response()->json(['message' => 'Student profile not found.'], 404);
        }

        $profile->update([
            'approval_status' => 'approved',
            'status'          => 'Active',
            'approved_by'     => $supervisor->id,
            'approved_at'     => now(),
        ]);

        try {
            \Illuminate\Support\Facades\Mail::to($student->email)->queue(new \App\Mail\StudentAccountApproved(
                studentName: $student->name,
                email:       $student->email,
                studentId:   $profile->student_id ?? 'N/A',
                program:     $profile->program ?? 'CHMSU Program',
            ));
        } catch (\Throwable $e) {
            \Log::warning('[Supervisor::approveStudent] Email queue failed: ' . $e->getMessage());
        }

        try {
            \App\Models\AppNotification::send(
                $student->id,
                'account_approved',
                'Account Approved & Activated',
                'Your CHMSU HireMe student account has been approved by your OJT Coordinator. You now have full access to the portal.',
                ['route' => '/main/']
            );
        } catch (\Throwable $e) {
            \Log::warning('[Supervisor::approveStudent] In-app notification failed: ' . $e->getMessage());
        }

        return response()->json([
            'success' => true,
            'message' => "Student {$student->name} has been approved and activated.",
        ]);
    }

    /* ── Helper: Purge student data ── */
    protected function purgeStudentData(User $student): void
    {
        \Illuminate\Support\Facades\DB::transaction(function () use ($student) {
            $userId = $student->id;

            $evaluationIds = \App\Models\StudentEvaluation::where('student_user_id', $userId)->pluck('id');
            if ($evaluationIds->isNotEmpty()) {
                \Illuminate\Support\Facades\DB::table('student_evaluation_answers')->whereIn('student_evaluation_id', $evaluationIds)->delete();
                \App\Models\StudentEvaluation::whereIn('id', $evaluationIds)->delete();
            }

            \App\Models\TimeLog::where('user_id', $userId)->delete();
            \App\Models\OjtEmergencyRequest::where('student_user_id', $userId)->delete();
            \App\Models\OjtPullOutRequest::where('student_user_id', $userId)->delete();
            \App\Models\StudentOjtRequirement::where('student_user_id', $userId)->delete();
            \App\Models\StudentOjtInterest::where('student_user_id', $userId)->delete();
            \App\Models\OjtRecord::where('user_id', $userId)->delete();

            $applicationIds = \App\Models\JobApplication::where('applicant_user_id', $userId)->pluck('id');
            if ($applicationIds->isNotEmpty()) {
                \App\Models\Interview::whereIn('job_application_id', $applicationIds)->delete();
                \App\Models\JobApplication::whereIn('id', $applicationIds)->delete();
            }

            if (\Illuminate\Support\Facades\Schema::hasTable('student_interviews')) {
                \Illuminate\Support\Facades\DB::table('student_interviews')->where('user_id', $userId)->delete();
            }
            if (\Illuminate\Support\Facades\Schema::hasTable('student_applications')) {
                \Illuminate\Support\Facades\DB::table('student_applications')->where('user_id', $userId)->delete();
            }

            \App\Models\StudentSkill::where('user_id', $userId)->delete();
            \App\Models\StudentEducation::where('user_id', $userId)->delete();
            \App\Models\StudentExperience::where('user_id', $userId)->delete();
            \App\Models\PortfolioProject::where('user_id', $userId)->delete();
            \App\Models\StudentAchievement::where('user_id', $userId)->delete();

            if (\Illuminate\Support\Facades\Schema::hasTable('alumni_peo_assessments')) {
                \Illuminate\Support\Facades\DB::table('alumni_peo_assessments')->where('user_id', $userId)->delete();
            }

            \App\Models\AppNotification::where('user_id', $userId)->delete();
            \App\Models\ChatMessage::where('sender_id', $userId)->orWhere('receiver_id', $userId)->delete();
            $student->tokens()->delete();

            \App\Models\StudentProfile::where('user_id', $userId)->delete();
            \App\Models\GraduateProfile::where('user_id', $userId)->delete();

            if ($student->avatar_url && !str_starts_with($student->avatar_url, 'http')) {
                try {
                    \App\Services\PersistentFileService::delete($student->avatar_url);
                } catch (\Throwable $e) {}
            }

            $student->delete();
        });
    }

    /* ── POST /api/supervisor/trainees/{id}/reject ── */
    public function rejectStudent(Request $request, $id)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        $studentQuery = User::where('role', 'student')->where('id', $id);
        $this->applySupervisorScope($studentQuery, $course, $campus, 'studentProfile');
        $student = $studentQuery->firstOrFail();
        $profile = $student->studentProfile;
        if (!$profile) {
            return response()->json(['message' => 'Student profile not found.'], 404);
        }

        $reason = trim($request->input('reason', 'Application rejected by OJT Coordinator.'));
        $isSelfRegistered = ($profile->registration_source === 'self');
        $wipeRequested = $request->boolean('wipe_data', true);

        if ($isSelfRegistered || $wipeRequested) {
            $studentName = $student->name;
            $studentEmail = $student->email;
            $this->purgeStudentData($student);

            return response()->json([
                'success' => true,
                'wiped'   => true,
                'message' => "Student {$studentName} registration was rejected and all submitted account data was wiped from the system.",
            ]);
        }

        $profile->update([
            'approval_status'  => 'rejected',
            'status'           => 'rejected',
            'rejection_reason' => $reason,
        ]);

        $student->tokens()->delete();

        return response()->json([
            'success' => true,
            'wiped'   => false,
            'message' => "Student {$student->name} registration has been rejected.",
        ]);
    }

    /**
     * GET /api/supervisor/schedule-requests
     * Lists OJT schedule requests scoped to the supervisor's assigned program & campus.
     */
    public function listScheduleRequests(Request $request)
    {
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        $query = OjtScheduleRequest::with([
            'student:id,name,email,avatar_url',
            'student.studentProfile:id,user_id,student_id,program,section,campus',
            'company:id,name,email',
            'company.companyProfile:id,user_id,company_name',
        ])->orderByDesc('id');

        $this->applySupervisorScope($query, $course, $campus);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $items = $query->get()->map(function ($req) {
            return [
                'id'              => $req->id,
                'student_user_id' => $req->student_user_id,
                'student_name'    => $req->student?->name ?? 'Student',
                'program'         => $req->student?->studentProfile?->program ?? '',
                'section'         => $req->student?->studentProfile?->section ?? '',
                'company_user_id' => $req->company_user_id,
                'company_name'    => $req->company?->companyProfile?->company_name ?? $req->company?->name ?? $req->company_name_snapshot ?? '—',
                'request_type'    => $req->request_type,
                'status'          => $req->status,
                'supervisor_note' => $req->supervisor_note,
                'requested_at'    => ($req->last_reminded_at ?? $req->created_at)?->diffForHumans(),
                'fulfilled_at'    => $req->fulfilled_at?->format('M d, Y h:i A'),
            ];
        });

        return response()->json([
            'success' => true,
            'data'    => $items,
        ]);
    }

    /**
     * POST /api/supervisor/schedule-requests
     * Supervisor requests OJT work schedule(s) from the host company for one or many students.
     * Groups notifications per company so batch requests do not spam partner companies.
     */
    public function requestOjtSchedules(Request $request)
    {
        $validated = $request->validate([
            'student_id'   => ['nullable', 'integer', 'exists:users,id'],
            'student_ids'  => ['nullable', 'array', 'min:1'],
            'student_ids.*'=> ['integer', 'exists:users,id'],
            'note'         => ['nullable', 'string', 'max:1000'],
            'request_type' => ['nullable', 'in:initial_schedule,missing_schedule,schedule_update'],
        ]);

        $ids = collect($validated['student_ids'] ?? []);
        if (!empty($validated['student_id'])) {
            $ids->push((int) $validated['student_id']);
        }
        $ids = $ids->map(fn ($id) => (int) $id)->filter()->unique()->values();

        if ($ids->isEmpty()) {
            return response()->json([
                'success' => false,
                'message' => 'Please select at least one student to request an OJT schedule.',
            ], 422);
        }

        $isSingle   = $ids->count() === 1;
        $course     = $this->getSupervisorCourse($request);
        $campus     = $this->getSupervisorCampus($request);
        $supervisor = $request->user();
        $note       = isset($validated['note']) ? trim($validated['note']) : null;
        if ($note === '') {
            $note = null;
        }

        $students = User::where('role', 'student')
            ->whereIn('id', $ids)
            ->with(['studentProfile', 'ojtRecord', 'ojtInterests.posting'])
            ->get()
            ->keyBy('id');

        foreach ($ids as $sid) {
            $student = $students->get($sid);
            if (!$student) {
                if ($isSingle) {
                    return response()->json(['success' => false, 'message' => 'Student not found.'], 404);
                }
                continue;
            }
            if ($err = $this->authorizeStudentScope($course, $campus, $student->studentProfile)) {
                return response()->json(['success' => false, 'message' => $err], 403);
            }
        }

        $createdOrUpdated = [];
        $skipped = [];
        $byCompany = [];
        $now = now();

        foreach ($ids as $sid) {
            $student = $students->get($sid);
            if (!$student) {
                continue;
            }

            $record = $student->ojtRecord;
            $interest = $student->ojtInterests
                ->filter(fn ($i) => in_array($i->status, ['ojt_started', 'ojt_confirmed', 'accepted', 'on_leave', 'endorsed'], true))
                ->sortByDesc('updated_at')
                ->first();

            // Exclude students who are pulled out, withdrawn, or not yet placed
            $isPulledOut = ($record?->status === 'pulled_out')
                || OjtPullOutRequest::where('student_user_id', $student->id)->where('status', 'approved')->exists();
            $isWithdrawn = ($record?->status === 'withdrawn_emergency');

            if ($isPulledOut || $isWithdrawn || (!$interest && !$record)) {
                $reason = $isPulledOut
                    ? 'Student is pulled out / awaiting redeployment.'
                    : ($isWithdrawn ? 'Student has withdrawn due to emergency.' : 'Student is not yet placed with a host company.');
                if ($isSingle) {
                    return response()->json(['success' => false, 'message' => $reason], 422);
                }
                $skipped[] = ['student_id' => $student->id, 'name' => $student->name, 'reason' => $reason];
                continue;
            }

            // Must have reached at least coordinator approval (`accepted` or beyond) or an active OjtRecord
            if ($interest && !in_array($interest->status, ['accepted', 'ojt_confirmed', 'ojt_started', 'on_leave'], true) && !$record) {
                $reason = 'Student placement must be approved before requesting a work schedule.';
                if ($isSingle) {
                    return response()->json(['success' => false, 'message' => $reason], 422);
                }
                $skipped[] = ['student_id' => $student->id, 'name' => $student->name, 'reason' => $reason];
                continue;
            }

            $companyUserId = $interest?->posting?->company_user_id;
            $companyName   = $record?->company_name ?? $interest?->posting?->company_name;

            if (!$companyUserId && $companyName) {
                $exactProfile = \App\Models\CompanyProfile::whereRaw('LOWER(company_name) = ?', [strtolower(trim($companyName))])->first();
                if ($exactProfile) {
                    $companyUserId = $exactProfile->user_id;
                } else {
                    $likeProfile = \App\Models\CompanyProfile::whereRaw('LOWER(company_name) LIKE ?', ['%' . strtolower(trim($companyName)) . '%'])->first();
                    $companyUserId = $likeProfile?->user_id;
                }
            }

            if (!$companyUserId) {
                $reason = 'No registered partner company account found for this placement.';
                if ($isSingle) {
                    return response()->json(['success' => false, 'message' => $reason], 422);
                }
                $skipped[] = ['student_id' => $student->id, 'name' => $student->name, 'reason' => $reason];
                continue;
            }

            $hasConfirmed = (bool) (
                $record?->schedule_confirmed_at
                ?? $interest?->schedule_confirmed_at
                ?? (
                    !empty($record?->schedule_days ?? $interest?->schedule_days)
                    && !empty($record?->shift_start ?? $interest?->shift_start)
                    && !empty($record?->shift_end ?? $interest?->shift_end)
                )
            );

            $reqType = $validated['request_type'] ?? (
                $hasConfirmed
                    ? 'schedule_update'
                    : ($interest?->status === 'accepted' ? 'initial_schedule' : 'missing_schedule')
            );

            $existingPending = OjtScheduleRequest::where('student_user_id', $student->id)
                ->where('company_user_id', $companyUserId)
                ->where('status', 'pending')
                ->latest('id')
                ->first();

            if ($existingPending) {
                $existingPending->update([
                    'supervisor_user_id'    => $supervisor->id,
                    'ojt_interest_id'       => $existingPending->ojt_interest_id ?? $interest?->id,
                    'ojt_record_id'         => $existingPending->ojt_record_id ?? $record?->id,
                    'request_type'          => $reqType,
                    'supervisor_note'       => $note ?? $existingPending->supervisor_note,
                    'company_name_snapshot' => $companyName ?? $existingPending->company_name_snapshot,
                    'last_reminded_at'      => $now,
                ]);
                $schedReq = $existingPending->fresh();
            } else {
                $schedReq = OjtScheduleRequest::create([
                    'student_user_id'       => $student->id,
                    'supervisor_user_id'    => $supervisor->id,
                    'company_user_id'       => $companyUserId,
                    'ojt_interest_id'       => $interest?->id,
                    'ojt_record_id'         => $record?->id,
                    'request_type'          => $reqType,
                    'status'                => 'pending',
                    'supervisor_note'       => $note,
                    'company_name_snapshot' => $companyName,
                    'last_reminded_at'      => $now,
                ]);
            }

            $createdOrUpdated[] = $schedReq;
            $byCompany[$companyUserId][] = [
                'request'     => $schedReq,
                'student'     => $student,
                'interest'    => $interest,
                'companyName' => $companyName,
            ];
        }

        if (empty($createdOrUpdated)) {
            return response()->json([
                'success' => false,
                'message' => 'None of the selected students are eligible for an OJT schedule request.',
                'data'    => ['requested_count' => 0, 'skipped_count' => count($skipped), 'skipped' => $skipped],
            ], 422);
        }

        // Send 1 grouped notification per company
        foreach ($byCompany as $companyUserId => $entries) {
            $count = count($entries);
            $first = $entries[0];
            $noteSuffix = $note ? " Note: \"{$note}\"" : '';

            if ($count === 1) {
                $st = $first['student'];
                $interest = $first['interest'];
                $targetRoute = ($interest && $interest->status === 'accepted') ? '#/applicants' : '#/ojt-trainees';
                AppNotification::send(
                    (int) $companyUserId,
                    'ojt_schedule_requested',
                    "OJT Schedule Requested: {$st->name}",
                    "{$supervisor->name} requested the official OJT work schedule for {$st->name}.{$noteSuffix}",
                    [
                        'student_id'          => $st->id,
                        'interest_id'         => $interest?->id,
                        'posting_id'          => $interest?->ojt_posting_id,
                        'schedule_request_id' => $first['request']->id,
                        'route'               => $targetRoute,
                    ]
                );
            } else {
                $names = collect($entries)->take(3)->map(fn ($e) => $e['student']->name)->join(', ');
                $more  = $count > 3 ? ' and ' . ($count - 3) . ' more' : '';
                $allAccepted = collect($entries)->every(fn ($e) => $e['interest']?->status === 'accepted');
                $targetRoute = $allAccepted ? '#/applicants' : '#/ojt-trainees';

                AppNotification::send(
                    (int) $companyUserId,
                    'ojt_schedule_requested',
                    "OJT Schedules Requested ({$count} Trainees)",
                    "{$supervisor->name} requested official OJT work schedules for {$count} trainees ({$names}{$more}).{$noteSuffix}",
                    [
                        'student_ids' => collect($entries)->map(fn ($e) => $e['student']->id)->values()->all(),
                        'route'       => $targetRoute,
                    ]
                );
            }
        }

        $reqCount = count($createdOrUpdated);
        $skipCount = count($skipped);
        $msg = $reqCount === 1
            ? "OJT schedule request sent to " . ($byCompany[array_key_first($byCompany)][0]['companyName'] ?? 'host company') . "."
            : "OJT schedule requests sent for {$reqCount} student(s)" . ($skipCount > 0 ? " ({$skipCount} undeployed/ineligible skipped)." : ".");

        return response()->json([
            'success' => true,
            'message' => $msg,
            'data'    => [
                'requested_count' => $reqCount,
                'skipped_count'   => $skipCount,
                'skipped'         => $skipped,
                'requests'        => collect($createdOrUpdated)->map(fn ($r) => [
                    'id'              => $r->id,
                    'student_user_id' => $r->student_user_id,
                    'company_user_id' => $r->company_user_id,
                    'status'          => $r->status,
                    'request_type'    => $r->request_type,
                ])->values(),
            ],
        ]);
    }

    /**
     * GET /supervisor/trainees/{studentId}/supervisor-hours
     * Returns the student's 500/100 split hour summary and supervisor hour audit history.
     */
    public function supervisorHoursIndex(Request $request, $studentId, OjtHoursService $hoursService)
    {
        $student = User::with(['studentProfile', 'ojtRecord'])->findOrFail($studentId);
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        if ($err = $this->authorizeStudentScope($course, $campus, $student->studentProfile)) {
            return response()->json(['success' => false, 'message' => $err], 403);
        }

        $eligibility = $hoursService->checkEligibility($student);
        $summary = $hoursService->getStudentSummary($student);

        $logs = SupervisorHourLog::with(['supervisor:id,name', 'editedBy:id,name'])
            ->where('student_user_id', $student->id)
            ->orderByDesc('activity_date')
            ->orderByDesc('id')
            ->get()
            ->map(fn ($entry) => $hoursService->formatEntry($entry))
            ->values();

        return response()->json([
            'success'  => true,
            'eligible' => $eligibility['eligible'],
            'reason'   => $eligibility['reason'],
            'summary'  => $summary,
            'logs'     => $logs,
        ]);
    }

    /**
     * POST /supervisor/trainees/{studentId}/supervisor-hours
     * Manually add supervisor hours (events/seminars) for a single active OJT trainee.
     */
    public function addSupervisorHours(Request $request, $studentId, OjtHoursService $hoursService)
    {
        $validated = $request->validate([
            'hours'           => 'required|numeric|min:0.25|max:100',
            'is_double_hours' => 'nullable|boolean',
            'title'           => 'nullable|string|max:150',
            'reason'          => 'required|string|max:1000',
            'activity_date'   => 'nullable|date',
        ]);

        $supervisor = $request->user();
        $student = User::with(['studentProfile', 'ojtRecord'])->findOrFail($studentId);
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        if ($err = $this->authorizeStudentScope($course, $campus, $student->studentProfile)) {
            return response()->json(['success' => false, 'message' => $err], 403);
        }

        $result = $hoursService->addSingle($supervisor, $student, $validated);
        if (!$result['success']) {
            return response()->json([
                'success'   => false,
                'message'   => $result['message'],
                'remaining' => $result['remaining'] ?? null,
            ], $result['status'] ?? 422);
        }

        return response()->json([
            'success' => true,
            'message' => "Added {$result['entry']['hours']} coordinator hrs to {$student->name}.",
            'entry'   => $result['entry'],
            'summary' => $result['summary'],
        ]);
    }

    /**
     * POST /supervisor/supervisor-hours/batch
     * Batch-add supervisor hours across multiple active OJT trainees in the supervisor's scope.
     */
    public function batchAddSupervisorHours(Request $request, OjtHoursService $hoursService)
    {
        $validated = $request->validate([
            'student_ids'     => 'required|array|min:1',
            'student_ids.*'   => 'integer|exists:users,id',
            'hours'           => 'required|numeric|min:0.25|max:100',
            'is_double_hours' => 'nullable|boolean',
            'title'           => 'nullable|string|max:150',
            'reason'          => 'required|string|max:1000',
            'activity_date'   => 'nullable|date',
        ]);

        $supervisor = $request->user();
        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        $studentIds = array_values(array_unique(array_map('intval', $validated['student_ids'])));
        $students = User::with(['studentProfile', 'ojtRecord', 'graduateProfile'])
            ->whereIn('id', $studentIds)
            ->get();

        $scopedStudents = [];
        foreach ($students as $student) {
            if ($this->authorizeStudentScope($course, $campus, $student->studentProfile) === null) {
                $scopedStudents[] = $student;
            }
        }

        if (empty($scopedStudents)) {
            return response()->json([
                'success' => false,
                'message' => 'None of the selected students belong to your assigned program or campus.',
            ], 403);
        }

        $result = $hoursService->addBatch($supervisor, $scopedStudents, $validated);
        if (!$result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
                'data'    => $result['data'] ?? null,
            ], $result['status'] ?? 422);
        }

        return response()->json([
            'success' => true,
            'message' => $result['message'],
            'data'    => $result['data'],
        ]);
    }

    /**
     * PUT /supervisor/supervisor-hours/{entryId}
     * Edit an existing supervisor hour entry and recalculate the student's totals.
     */
    public function updateSupervisorHours(Request $request, $entryId, OjtHoursService $hoursService)
    {
        $validated = $request->validate([
            'hours'           => 'required|numeric|min:0.25|max:100',
            'is_double_hours' => 'nullable|boolean',
            'title'           => 'nullable|string|max:150',
            'reason'          => 'required|string|max:1000',
            'activity_date'   => 'nullable|date',
        ]);

        $entry = SupervisorHourLog::with(['student.studentProfile', 'student.ojtRecord'])->findOrFail($entryId);
        $student = $entry->student;

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if ($student && ($err = $this->authorizeStudentScope($course, $campus, $student->studentProfile))) {
            return response()->json(['success' => false, 'message' => $err], 403);
        }

        $result = $hoursService->updateEntry($request->user(), $entry, $validated);
        if (!$result['success']) {
            return response()->json([
                'success' => false,
                'message' => $result['message'],
            ], $result['status'] ?? 422);
        }

        return response()->json([
            'success' => true,
            'message' => 'Coordinator hour entry updated successfully.',
            'entry'   => $result['entry'],
            'summary' => $result['summary'],
        ]);
    }

    /**
     * DELETE /supervisor/supervisor-hours/{entryId}
     * Remove a supervisor hour entry and recalculate the student's totals.
     */
    public function deleteSupervisorHours(Request $request, $entryId, OjtHoursService $hoursService)
    {
        $entry = SupervisorHourLog::with(['student.studentProfile', 'student.ojtRecord'])->findOrFail($entryId);
        $student = $entry->student;

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);
        if ($student && ($err = $this->authorizeStudentScope($course, $campus, $student->studentProfile))) {
            return response()->json(['success' => false, 'message' => $err], 403);
        }

        $result = $hoursService->removeEntry($request->user(), $entry);

        return response()->json([
            'success' => true,
            'message' => 'Coordinator hour entry removed.',
            'summary' => $result['summary'],
        ]);
    }

    /**
     * POST /supervisor/students/promote-graduates
     * Allow an OJT Coordinator to promote eligible students within their
     * assigned course and campus to Graduate/Alumni using the same dual-gate
     * validation and atomic workflow as Admin.
     */
    public function promoteGraduates(Request $request)
    {
        if ($request->user()->role !== 'supervisor') {
            return response()->json([
                'success' => false,
                'message' => 'Forbidden. OJT Coordinator access only.',
            ], 403);
        }

        $validated = $request->validate([
            'student_ids'       => ['required', 'array', 'min:1'],
            'student_ids.*'     => ['required', 'integer', 'exists:users,id'],
            'batch'             => ['nullable', 'string', 'max:50'],
            'employment_status' => ['nullable', 'string', 'in:looking,employed,freelance,studying'],
        ]);

        $course = $this->getSupervisorCourse($request);
        $campus = $this->getSupervisorCampus($request);

        $result = \App\Services\GraduatePromotionService::promote(
            $validated['student_ids'],
            $request->user(),
            $validated['batch'] ?? null,
            $validated['employment_status'] ?? null,
            fn (User $u) => $this->authorizeStudentScope($course, $campus, $u->studentProfile, strictCampus: true)
        );

        $totalPromoted = $result['promoted_count'];
        $ineligible    = $result['ineligible'];
        $alreadyAlumni = $result['already_alumni'];
        $unauthorized  = $result['unauthorized'];

        if ($totalPromoted === 0 && count($unauthorized) > 0 && count($ineligible) === 0) {
            return response()->json([
                'success'        => false,
                'message'        => $unauthorized[0]['reason'] ?? 'Unauthorized: Selected student(s) are outside your assigned course or campus.',
                'promoted_count' => 0,
                'promoted'       => [],
                'ineligible'     => $ineligible,
                'already_alumni' => $alreadyAlumni,
                'unauthorized'   => $unauthorized,
            ], 403);
        }

        if ($totalPromoted === 0 && count($ineligible) > 0) {
            $firstReason = $ineligible[0]['reason'] ?? 'Selected student(s) do not meet graduation requirements.';
            $errMsg = count($ineligible) === 1
                ? "Cannot promote: {$firstReason}."
                : 'Cannot promote: Selected students do not meet graduation requirements (OJT hours or company evaluation missing).';

            return response()->json([
                'success'        => false,
                'message'        => $errMsg,
                'promoted_count' => 0,
                'promoted'       => [],
                'ineligible'     => $ineligible,
                'already_alumni' => $alreadyAlumni,
                'unauthorized'   => $unauthorized,
            ], 422);
        }

        if ($totalPromoted === 0 && count($alreadyAlumni) > 0) {
            return response()->json([
                'success'        => false,
                'message'        => 'Selected student(s) are already graduated / alumni.',
                'promoted_count' => 0,
                'promoted'       => [],
                'ineligible'     => $ineligible,
                'already_alumni' => $alreadyAlumni,
                'unauthorized'   => $unauthorized,
            ], 422);
        }

        return response()->json([
            'success'        => true,
            'message'        => "Successfully promoted {$totalPromoted} student" . ($totalPromoted !== 1 ? 's' : '') . ' to Alumni/Graduate.',
            'promoted_count' => $totalPromoted,
            'promoted'       => $result['promoted'],
            'ineligible'     => $ineligible,
            'already_alumni' => $alreadyAlumni,
            'unauthorized'   => $unauthorized,
        ]);
    }
}