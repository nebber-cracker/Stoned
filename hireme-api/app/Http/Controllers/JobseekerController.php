<?php

namespace App\Http\Controllers;

use App\Models\JobseekerProfile;
use App\Models\JobApplication;
use App\Models\Interview;
use App\Models\StudentEducation;
use App\Models\StudentExperience;
use App\Models\StudentSkill;
use App\Models\StudentAchievement;
use App\Models\PortfolioProject;
use App\Models\AppNotification;
use App\Models\JobListing;
use App\Services\RecommendationService;
use App\Services\PeerPortfolioService;
use App\Services\ExternalJobService;
use App\Services\PlacementEligibilityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class JobseekerController extends Controller
{
    /* â”€â”€ GET /jobseeker/profile â”€â”€ */
    public function getProfile(Request $request)
    {
        $user    = $request->user();
        $profile = $user->jobseekerProfile;

        return response()->json([
            'id'                  => $user->id,
            'name'                => $user->name,
            'email'               => $user->email,
            'avatar_url'          => \App\Services\PersistentFileService::resolveAccessibleUrl($user->avatar_url),
            'desired_job_title'   => $profile?->desired_job_title,
            'work_preference'     => $profile?->work_preference,
            'years_of_experience' => $profile?->years_of_experience,
            'headline'            => $profile?->headline,
            'bio'                 => $profile?->bio,
            'location'            => $profile?->location,
            'portfolio_url'       => $profile?->portfolio_url,
            'linkedin_url'        => $profile?->linkedin_url,
            'phone'               => $profile?->phone,
            'profile_completed'   => $profile?->profile_completed ?? false,
        ]);
    }

    /* â”€â”€ POST /jobseeker/profile â”€â”€ */
    public function saveProfile(Request $request)
    {
        $user = $request->user();

        $data = $request->validate([
            'desired_job_title'   => ['nullable', 'string', 'max:120'],
            'work_preference'     => ['nullable', 'in:remote,hybrid,onsite'],
            'years_of_experience' => ['nullable', 'in:fresh_graduate,less_than_1,1_to_3,3_to_5,5_plus'],
            'headline'            => ['nullable', 'string', 'max:160'],
            'bio'                 => ['nullable', 'string', 'max:1000'],
            'location'            => ['nullable', 'string', 'max:120'],
            'portfolio_url'       => ['nullable', 'max:255'],
            'linkedin_url'        => ['nullable', 'max:255'],
            'phone'               => ['nullable', 'string', 'max:30'],
        ]);

        if ($request->hasFile('avatar')) {
            if ($user->avatar_url && str_starts_with($user->avatar_url, '/storage/')) {
                \App\Services\PersistentFileService::delete($user->avatar_url);
            }
            $path = \App\Services\PersistentFileService::storeUploadedFile($request->file('avatar'), 'jobseeker-avatars');
            $data['avatar_url'] = '/storage/' . $path;
            $user->update(['avatar_url' => $data['avatar_url']]);
        }

        $data['profile_completed'] = true;

        $profile = JobseekerProfile::updateOrCreate(
            ['user_id' => $user->id],
            $data
        );

        $user->update(['onboarding_completed' => true]);

        return response()->json(['message' => 'Profile saved.', 'profile' => $profile]);
    }

    /* â”€â”€ GET /jobseeker/dashboard â”€â”€ */
    public function dashboard(Request $request)
    {
        $user       = $request->user();
        $applied    = JobApplication::where('applicant_user_id', $user->id)->count();
        $pending    = JobApplication::where('applicant_user_id', $user->id)
                        ->whereIn('status', ['applied', 'screened'])->count();
        $upcoming   = Interview::whereHas('application', fn($q) => $q->where('applicant_user_id', $user->id))
                        ->where('status', 'upcoming')->count();

        $recentApps = JobApplication::where('applicant_user_id', $user->id)
                        ->with('jobListing')
                        ->orderByDesc('created_at')
                        ->limit(5)
                        ->get();

        return response()->json([
            'stats' => [
                'applications_sent'    => $applied,
                'applications_pending' => $pending,
                'upcoming_interviews'  => $upcoming,
            ],
            'recent_applications' => $recentApps,
        ]);
    }

    /* â”€â”€ GET /jobseeker/portfolio â”€â”€ */
    public function portfolio(Request $request)
    {
        $user         = $request->user();
        $profile      = $user->jobseekerProfile;
        $gradProfile  = $user->graduateProfile;
        $hasOjtExp = StudentExperience::where('user_id', $user->id)
            ->where(function ($q) {
                $q->where('type', 'Internship')
                  ->orWhere('role', 'like', '%OJT%')
                  ->orWhere('role', 'like', '%Intern%');
            })
            ->exists();

        if (!$hasOjtExp) {
            $ojtRecord = \App\Models\OjtRecord::where('user_id', $user->id)->first();
            $completedEval = \App\Models\StudentEvaluation::where('student_user_id', $user->id)
                ->where('status', 'submitted')
                ->latest('submitted_at')
                ->first();
            $cName = trim($ojtRecord?->company_name ?? '');
            if (empty($cName) && $completedEval?->company_user_id) {
                $cu = \App\Models\User::with('companyProfile')->find($completedEval->company_user_id);
                $cName = $cu?->companyProfile?->company_name ?? $cu?->name ?? '';
            }
            $cName = $cName ?: 'Host Training Establishment';
            $hrs = round((float) ($ojtRecord?->completed_hours ?? $ojtRecord?->required_hours ?? \App\Services\OjtHourSettingsService::resolveForUser($user)['total_required_hours']));
            $sDate = $ojtRecord?->start_date ? \Carbon\Carbon::parse($ojtRecord->start_date)->format('M Y') : 'Start';
            $eDate = $ojtRecord?->end_date ? \Carbon\Carbon::parse($ojtRecord->end_date)->format('M Y') : date('M Y');

            StudentExperience::create([
                'user_id'       => $user->id,
                'role'          => 'OJT Trainee / IT Intern',
                'company'       => $cName,
                'location'      => $ojtRecord?->location ?: 'Philippines',
                'type'          => 'Internship',
                'period_start'  => $sDate,
                'period_end'    => $eDate,
                'description'   => "Completed {$hrs} hours of On-the-Job Training (OJT) practicum at {$cName}. Verified by host company supervisor and academic coordinator.",
                'skills'        => ['On-the-Job Training', 'Industry Practicum', 'Professional Ethics'],
                'is_current'    => false,
                'is_it_related' => true,
                'sort_order'    => 0,
            ]);
        }

        $education    = StudentEducation::where('user_id', $user->id)->orderBy('sort_order')->orderByDesc('year_start')->get();
        $experience   = StudentExperience::where('user_id', $user->id)->orderBy('sort_order')->orderByDesc('period_start')->get();
        $skills       = StudentSkill::where('user_id', $user->id)->orderBy('sort_order')->orderByDesc('level')->get();
        $projects     = PortfolioProject::where('user_id', $user->id)->orderBy('sort_order')->orderByDesc('id')->get();
        $achievements = StudentAchievement::where('user_id', $user->id)->orderBy('sort_order')->orderByDesc('id')->get();

        $hiredApp = JobApplication::where('applicant_user_id', $user->id)
            ->where('status', 'hired')
            ->with('jobListing.company')
            ->latest('updated_at')
            ->first();

        $hiredJobData = null;
        if ($hiredApp) {
            $jl = $hiredApp->jobListing;
            $offerDetails = $hiredApp->offer_details ?? [];
            $hiredAt = $hiredApp->offer_decided_at
                ? $hiredApp->offer_decided_at->format('Y-m-d')
                : $hiredApp->updated_at->format('Y-m-d');
            $hiredJobData = [
                'title'            => $jl?->title ?? '',
                'company'          => $jl?->company?->name ?? '',
                'department'       => $jl?->department ?? '',
                'location'         => $jl?->location ?? '',
                'employment_type'  => $jl?->employment_type ?? '',
                'salary_range'     => is_array($offerDetails) && !empty($offerDetails['salary'])
                                        ? $offerDetails['salary']
                                        : ($jl?->salary_range ?? ''),
                'description'      => $jl?->description ?? '',
                'responsibilities' => $jl?->responsibilities ?? [],
                'required_skills'  => $jl?->required_skills ?? [],
                'benefits'         => is_array($offerDetails) && !empty($offerDetails['benefits'])
                                        ? $offerDetails['benefits']
                                        : ($jl?->benefits ?? []),
                'start_date'       => is_array($offerDetails) && !empty($offerDetails['start_date'])
                                        ? $offerDetails['start_date']
                                        : null,
                'hired_at'         => $hiredAt,
                'application_id'   => $hiredApp->id,
            ];
        }

        // Normalized degree and batch
        $course = $gradProfile?->course ?? $user->studentProfile?->program ?? 'Bachelor of Science in Information Technology';
        $gradYear = $gradProfile?->year_graduated ?? $user->studentProfile?->batch ?? null;
        $batchDisplay = $gradYear 
            ? (preg_match('/^\d{4}$/', $gradYear) ? "Class of {$gradYear}" : "Batch {$gradYear}") 
            : 'Alumni';

        // Current Employment status & display
        $employmentStatus = $gradProfile?->employment_status ?? ($hiredJobData ? 'employed' : 'looking');
        $employmentDisplay = null;
        if ($hiredJobData && !empty($hiredJobData['title']) && !empty($hiredJobData['company'])) {
            $employmentDisplay = "{$hiredJobData['title']} at {$hiredJobData['company']}";
            $employmentStatus = 'employed';
        } else {
            $curExp = StudentExperience::where('user_id', $user->id)
                ->where('is_current', true)
                ->latest('period_start')
                ->first();
            if ($curExp && !empty($curExp->role) && !empty($curExp->company)) {
                $employmentDisplay = "{$curExp->role} at {$curExp->company}";
                $employmentStatus = 'employed';
            } elseif ($employmentStatus === 'employed') {
                $employmentDisplay = 'Employed';
            } elseif ($employmentStatus === 'freelance') {
                $employmentDisplay = 'Freelance / Self-Employed';
            } elseif ($employmentStatus === 'studying') {
                $employmentDisplay = 'Pursuing Further Studies';
            } else {
                $employmentDisplay = 'Open to Opportunities';
            }
        }

        return response()->json([
            'profile' => [
                'id'           => $user->id,
                'name'         => $user->name,
                'email'        => $user->email,
                'role'         => $user->role,
                'avatar_url'   => \App\Services\PersistentFileService::resolveAccessibleUrl($user->avatar_url),
                'headline'     => $profile?->headline,
                'bio'          => $profile?->bio,
                'location'     => $profile?->location,
                'phone'        => $profile?->phone,
                'linkedin_url' => $profile?->linkedin_url,
                'portfolio_url'=> $profile?->portfolio_url,
                'desired_job_title'   => $profile?->desired_job_title,
                'work_preference'     => $profile?->work_preference,
                'years_of_experience' => $profile?->years_of_experience,
                // Graduate degree & batch
                'program'                    => $course,
                'year_level'                 => $batchDisplay,
                'graduate_year_graduated'    => $gradProfile?->year_graduated,
                'graduate_campus'            => $gradProfile?->campus,
                'graduate_course'            => $course,
                'graduate_section'           => $gradProfile?->section,
                'graduate_employment_status' => $employmentStatus,
                'employment_status'          => $employmentStatus,
                'employment_display'         => $employmentDisplay,
                'resume_type'                => $profile?->resume_type ?? ($user->role === 'student' ? 'objective' : 'summary'),
                'resume_objective'           => $profile?->resume_objective ?? '',
            ],
            'education'    => $education,
            'experience'   => $experience,
            'skills'       => $skills,
            'projects'     => $projects,
            'achievements' => $achievements,
            'hired_job'    => $hiredJobData,
        ]);
    }

    /* â”€â”€ GET /jobseeker/jobs â”€â”€ */
    public function jobs(Request $request)
    {
        $user       = $request->user();
        $userSkills = StudentSkill::where('user_id', $user->id)
            ->pluck('name')
            ->toArray();

        $jobs = \App\Models\JobListing::where('status', 'open')
            ->with('company:id,name')
            ->withCount('applications')
            ->orderByDesc('created_at')
            ->get()
            ->map(function ($job) use ($userSkills) {
                $required = $job->required_skills ?? [];
                if (is_string($required)) {
                    $required = json_decode($required, true) ?? [];
                }
                $matchResult = \App\Services\SkillNormalizer::match($userSkills, (array) $required);
                $matched     = $matchResult['matched_canonical'];
                $score       = $matchResult['match_score'];
                $rec         = RecommendationService::classify($score);
                $companyName = $job->company?->name ?? 'Company';

                return [
                    'id'                   => $job->id,
                    'title'                => $job->title,
                    'company'              => $companyName,
                    'company_initial'      => strtoupper(substr($companyName, 0, 1)),
                    'company_user_id'      => $job->company_user_id,
                    'department'           => $job->department,
                    'location'             => $job->location ?? 'Philippines',
                    'type'                 => $job->employment_type,
                    'experience_level'     => $job->experience_level ?? '',
                    'salary'               => $job->salary_range ?? 'Competitive',
                    'description'          => $job->description ?? '',
                    'skills'               => $required,
                    'matched_skills'       => $matched,
                    'match_score'          => $score,
                    'match_tier'           => $rec['tier'],
                    'recommendation_label' => $rec['short_label'],
                    'match_recommendation' => $rec,
                    'applicants'           => $job->applications_count,
                    'expires_at'           => $job->expires_at,
                    'created_at'           => $job->created_at,
                ];
            });

        return response()->json(['success' => true, 'data' => $jobs]);
    }

    /* â”€â”€ GET /jobseeker/applications â”€â”€ */
    public function applications(Request $request)
    {
        $user = $request->user();
        $apps = JobApplication::where('applicant_user_id', $user->id)
            ->with(['jobListing', 'jobListing.company', 'interviews' => fn ($q) => $q->orderByDesc('scheduled_date')->limit(1)])
            ->orderByDesc('created_at')
            ->get()
            ->map(function ($app) {
                $listing  = $app->jobListing;
                $company  = $listing?->company;
                $interview = $app->interviews->first();
                return [
                    'id'             => $app->id,
                    'job_listing_id' => $app->job_listing_id,
                    'status'         => $app->status,
                    'initiated_by'   => $app->initiated_by ?? 'applicant',
                    'invited_at'     => $app->invited_at?->toIso8601String(),
                    'invite_message' => $app->invite_message,
                    'invite_responded_at' => $app->invite_responded_at?->toIso8601String(),
                    'cover_letter'   => $app->cover_letter,
                    'custom_resume_url'    => $app->custom_resume_url,
                    'earliest_start_date'  => $app->earliest_start_date?->toDateString(),
                    'expected_salary'      => $app->expected_salary,
                    'withdrawal_reason'    => $app->withdrawal_reason,
                    'onboarding_checklist' => $app->onboarding_checklist ?? (object)[],
                    'notes'          => $app->notes,
                    'offer_details'  => $app->offer_details,
                    'offer_decision' => $app->offer_decision,
                    'offer_decided_at'=> $app->offer_decided_at?->toIso8601String(),
                    'created_at'     => $app->created_at->toIso8601String(),
                    'updated_at'     => $app->updated_at->toIso8601String(),
                    'job_listing'    => $listing ? [
                        'id'              => $listing->id,
                        'title'           => $listing->title,
                        'department'      => $listing->department,
                        'location'        => $listing->location,
                        'employment_type' => $listing->employment_type,
                        'experience_level'=> $listing->experience_level ?? 'Entry Level',
                        'salary_range'    => $listing->salary_range,
                        'description'     => $listing->description,
                        'responsibilities'=> $listing->responsibilities ?? [],
                        'requirements'    => $listing->requirements ?? [],
                        'required_skills' => $listing->required_skills ?? [],
                        'benefits'        => $listing->benefits ?? [],
                        'company_user_id' => $listing->company_user_id,
                        'company_name'    => $company?->name ?? $listing->company_name ?? 'Company',
                    ] : null,
                    'latest_interview' => $interview ? [
                        'id'                       => $interview->id,
                        'type'                     => $interview->type,
                        'scheduled_date'           => $interview->scheduled_date?->toDateString(),
                        'scheduled_time'           => $interview->getRawOriginal('scheduled_time'),
                        'platform'                 => $interview->platform,
                        'status'                   => $interview->status,
                        'candidate_response'        => $interview->candidate_response ?? 'pending',
                        'candidate_reschedule_note' => $interview->candidate_reschedule_note,
                        'candidate_responded_at'    => $interview->candidate_responded_at?->toIso8601String(),
                        'meeting_link'             => $interview->meeting_link,
                        'interviewer_name'         => $interview->interviewer_name,
                        'duration'                 => $interview->duration,
                    ] : null,
                ];
            });

        return response()->json($apps);
    }

    /* ── DELETE /jobseeker/applications/{id} ── */
    public function withdrawApplication(Request $request, $id)
    {
        $app = JobApplication::where('applicant_user_id', $request->user()->id)
            ->whereIn('status', ['applied', 'screened', 'reviewed'])
            ->findOrFail($id);

        $app->delete();

        return response()->json(['success' => true]);
    }

    /* ── POST /jobseeker/applications/{id}/accept-offer ── */
    public function acceptOffer(Request $request, $id)
    {
        $user = $request->user();

        $app = JobApplication::where('applicant_user_id', $user->id)
            ->where('id', $id)
            ->where('status', 'offered')
            ->with('jobListing')
            ->firstOrFail();

        $app->update([
            'status'           => 'onboarding',
            'offer_decision'   => 'accepted',
            'offer_decided_at' => now(),
        ]);

        // Auto-withdraw all other active (non-final) applications
        JobApplication::where('applicant_user_id', $user->id)
            ->where('id', '!=', $id)
            ->whereNotIn('status', ['hired', 'withdrawn', 'rejected', 'invite_declined', 'invite_expired', 'invited'])
            ->update([
                'status'            => 'withdrawn',
                'withdrawal_reason' => 'Candidate accepted an employment offer from another company.',
            ]);
        PlacementEligibilityService::expireOtherPendingJobInvites($user->id, $app->id, $user->name);

        // Notify the company that the offer was accepted and onboarding has commenced
        if ($app->jobListing) {
            $jobTitle = $app->jobListing->title ?? 'a position';
            AppNotification::send(
                $app->jobListing->company_user_id,
                'offer_accepted',
                'Job Offer Accepted — Onboarding In Progress!',
                "{$user->name} has accepted your job offer for \"{$jobTitle}\" and is now in the pre-employment onboarding stage.",
                ['application_id' => $app->id, 'job_title' => $jobTitle, 'applicant_name' => $user->name]
            );
        }

        return response()->json([
            'success' => true,
            'message' => 'Job offer accepted! You are now in the pre-employment onboarding stage. Please submit your required documents.',
        ]);
    }

    /* ── POST /jobseeker/interviews/{id}/respond ── */
    public function respondInterview(Request $request, $id)
    {
        $user = $request->user();
        $validated = $request->validate([
            'response'        => 'required|in:confirmed,reschedule_requested',
            'reschedule_note' => 'nullable|string|max:1000',
        ]);

        $interview = Interview::whereHas('application', fn ($q) => $q->where('applicant_user_id', $user->id))
            ->with(['application.jobListing'])
            ->findOrFail($id);

        $interview->update([
            'candidate_response'        => $validated['response'],
            'candidate_reschedule_note' => $validated['reschedule_note'] ?? null,
            'candidate_responded_at'    => now(),
        ]);

        $jobTitle = $interview->application?->jobListing?->title ?? 'Position';
        $dateStr  = $interview->scheduled_date ? $interview->scheduled_date->format('M j, Y') : 'scheduled date';
        $statusMsg = $validated['response'] === 'confirmed'
            ? "{$user->name} confirmed attendance for the interview on {$dateStr} for \"{$jobTitle}\"."
            : "{$user->name} requested to reschedule their interview for \"{$jobTitle}\". Note: " . ($validated['reschedule_note'] ?? 'No reason provided.');

        AppNotification::send(
            $interview->company_user_id,
            'interview_response',
            $validated['response'] === 'confirmed' ? 'Interview Confirmed by Candidate' : 'Interview Reschedule Requested',
            $statusMsg,
            ['interview_id' => $interview->id, 'response' => $validated['response']]
        );

        return response()->json([
            'success' => true,
            'message' => $validated['response'] === 'confirmed' ? 'Interview attendance confirmed!' : 'Reschedule request submitted to employer.',
            'data'    => $interview,
        ]);
    }

    /* ── POST /jobseeker/applications/{id}/onboarding-upload ── */
    public function uploadOnboardingDocument(Request $request, $id)
    {
        $user = $request->user();
        $validated = $request->validate([
            'document_type' => 'required|in:nbi_clearance,medical_fit_to_work,government_ids,academic_proof',
            'file'          => 'required|file|mimes:pdf,jpg,jpeg,png|max:5120',
        ]);

        $app = JobApplication::where('applicant_user_id', $user->id)
            ->whereIn('status', ['offered', 'onboarding', 'hired'])
            ->with('jobListing')
            ->findOrFail($id);

        $file     = $request->file('file');
        $docType  = $validated['document_type'];
        $path     = \App\Services\PersistentFileService::storeUploadedFile($file, 'onboarding-documents');

        $checklist = $app->onboarding_checklist ?? [];
        $checklist[$docType] = [
            'file_path'      => $path,
            'file_url'       => '/storage/' . $path,
            'file_name'      => $file->getClientOriginalName(),
            'file_size'      => $file->getSize(),
            'uploaded_at'    => now()->toIso8601String(),
            'status'         => 'pending',
            'reviewer_notes' => null,
        ];

        $app->update([
            'status'               => 'onboarding',
            'onboarding_checklist' => $checklist,
        ]);

        if ($app->jobListing) {
            $docNames = [
                'nbi_clearance'       => 'NBI / Police Clearance',
                'medical_fit_to_work' => 'Medical Fit-to-Work Certificate',
                'government_ids'      => 'Government IDs Proof',
                'academic_proof'      => 'Academic Transcript / Diploma',
            ];
            AppNotification::send(
                $app->jobListing->company_user_id,
                'onboarding_document_uploaded',
                'New Onboarding Document Uploaded',
                "{$user->name} uploaded their {$docNames[$docType]} for \"{$app->jobListing->title}\".",
                ['application_id' => $app->id, 'document_type' => $docType]
            );
        }

        return response()->json([
            'success'              => true,
            'message'              => 'Document uploaded successfully and submitted for recruiter verification.',
            'onboarding_checklist' => $checklist,
        ]);
    }

    /* ── GET /jobseeker/applications/{id}/onboarding ── */
    public function getOnboardingStatus(Request $request, $id)
    {
        $app = JobApplication::where('applicant_user_id', $request->user()->id)
            ->with('jobListing.company')
            ->findOrFail($id);

        $requiredDocs = [
            'nbi_clearance' => [
                'title'       => 'NBI / Police Clearance',
                'description' => 'Valid clearance certifying background and character eligibility.',
            ],
            'medical_fit_to_work' => [
                'title'       => 'Pre-Employment Medical / Fit-to-Work',
                'description' => 'Physician-certified Fit-to-Work certificate or PEME results.',
            ],
            'government_ids' => [
                'title'       => 'Government Statutory ID Numbers',
                'description' => 'Proof of SSS, TIN, PhilHealth, and Pag-IBIG registration documents.',
            ],
            'academic_proof' => [
                'title'       => 'Official Transcript of Records / Diploma',
                'description' => 'CHMSU official TOR, Certificate of Graduation, or Diploma copy.',
            ],
        ];

        return response()->json([
            'success'              => true,
            'application_id'       => $app->id,
            'status'               => $app->status,
            'required_documents'   => $requiredDocs,
            'onboarding_checklist' => $app->onboarding_checklist ?? (object)[],
        ]);
    }

    /* ── POST /jobseeker/applications/{id}/reject-offer ── */
    public function rejectOffer(Request $request, $id)
    {
        $app = JobApplication::where('applicant_user_id', $request->user()->id)
            ->where('id', $id)
            ->where('status', 'offered')
            ->with('jobListing')
            ->firstOrFail();

        $app->update([
            'status'           => 'rejected',
            'offer_decision'   => 'rejected',
            'offer_decided_at' => now(),
        ]);

        // Notify the company that the offer was declined
        if ($app->jobListing) {
            $declineUser = $request->user();
            $jobTitle    = $app->jobListing->title ?? 'a position';
            AppNotification::send(
                $app->jobListing->company_user_id,
                'offer_rejected',
                'Offer Declined',
                "{$declineUser->name} has declined your job offer for \"{$jobTitle}\".",
                ['application_id' => $app->id, 'job_title' => $jobTitle, 'applicant_name' => $declineUser->name]
            );
        }

        return response()->json(['success' => true, 'message' => 'Offer declined.']);
    }

    /* ── POST /jobseeker/applications/{id}/accept-invite ── */
    public function acceptJobInvitation(Request $request, $id)
    {
        $user = $request->user();
        $validated = $request->validate([
            'message' => ['nullable', 'string', 'max:2000'],
        ]);

        $app = JobApplication::where('applicant_user_id', $user->id)
            ->where('id', $id)
            ->where('status', 'invited')
            ->with('jobListing')
            ->firstOrFail();

        if (!$app->jobListing) {
            return response()->json(['success' => false, 'message' => 'This job listing is no longer available.'], 404);
        }

        $elig = PlacementEligibilityService::evaluateJobEligibility($user, $app->jobListing);
        if (!$elig['eligible']) {
            return response()->json([
                'success' => false,
                'code'    => $elig['blocker_code'],
                'message' => $elig['blocker_message'],
            ], $elig['http_status']);
        }

        $app->update([
            'status'              => 'reviewed',
            'invite_responded_at' => now(),
            'cover_letter'        => $validated['message'] ?? $app->cover_letter,
        ]);

        $jobTitle = $app->jobListing->title ?? 'a position';
        AppNotification::send(
            $app->jobListing->company_user_id,
            'job_invite_accepted',
            'Job Invitation Accepted!',
            "{$user->name} accepted your invitation for \"{$jobTitle}\". You can now schedule an interview or proceed with your hiring pipeline.",
            ['application_id' => $app->id, 'job_title' => $jobTitle, 'applicant_name' => $user->name]
        );

        return response()->json([
            'success' => true,
            'message' => 'Invitation accepted! The company has been notified and will review next steps.',
        ]);
    }

    /* ── POST /jobseeker/applications/{id}/decline-invite ── */
    public function declineJobInvitation(Request $request, $id)
    {
        $user = $request->user();
        $validated = $request->validate([
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        $app = JobApplication::where('applicant_user_id', $user->id)
            ->where('id', $id)
            ->where('status', 'invited')
            ->with('jobListing')
            ->firstOrFail();

        $app->update([
            'status'              => 'invite_declined',
            'invite_responded_at' => now(),
            'withdrawal_reason'   => $validated['reason'] ?? null,
        ]);

        if ($app->jobListing) {
            $jobTitle = $app->jobListing->title ?? 'a position';
            $reasonSuffix = !empty($validated['reason']) ? " Reason: {$validated['reason']}" : '';
            AppNotification::send(
                $app->jobListing->company_user_id,
                'job_invite_declined',
                'Job Invitation Declined',
                "{$user->name} declined your invitation for \"{$jobTitle}\".{$reasonSuffix}",
                ['application_id' => $app->id, 'job_title' => $jobTitle, 'applicant_name' => $user->name]
            );
        }

        return response()->json(['success' => true, 'message' => 'Invitation declined.']);
    }

    /* ── GET /jobseeker/external-jobs — Live remote feeds + curated industry partner listings ── */
    public function externalJobs(Request $request)
    {
        $user       = $request->user();
        $searchTerm = trim($request->query('search') ?? $request->query('q') ?? '');

        try {
            $jobs = ExternalJobService::getJobs($user, $searchTerm);

            return response()->json([
                'success' => true,
                'data'    => $jobs,
                'count'   => count($jobs),
            ]);
        } catch (\Throwable $e) {
            \Log::warning('[externalJobs] Failed to retrieve external jobs: ' . $e->getMessage());
            return response()->json([
                'success' => true,
                'data'    => [],
                'message' => 'External job listings are temporarily unavailable. Please try again later.',
            ]);
        }
    }

    /* ── GET /jobseeker/employment-status ── */
    public function employmentStatus(Request $request)
    {
        $user = $request->user();

        $hiredApp = JobApplication::where('applicant_user_id', $user->id)
            ->where('status', 'hired')
            ->with('jobListing')
            ->latest()
            ->first();

        return response()->json([
            'hired'      => (bool) $hiredApp,
            'hired_job'  => $hiredApp ? [
                'title'   => $hiredApp->jobListing?->title ?? 'Current Job',
                'company' => $hiredApp->jobListing?->company?->name ?? '',
            ] : null,
        ]);
    }

    /* ── POST /jobseeker/apply/{jobId} ── */
    public function apply(Request $request, $jobId)
    {
        $user   = $request->user();

        // Block if already hired for a job
        $isHired = JobApplication::where('applicant_user_id', $user->id)
                    ->where('status', 'hired')
                    ->exists();
        if ($isHired) {
            return response()->json([
                'message' => 'You are currently employed. You cannot apply for another job while hired.',
            ], 403);
        }

        $existing = JobApplication::where('applicant_user_id', $user->id)
                    ->where('job_listing_id', $jobId)
                    ->first();

        if ($existing) {
            if ($existing->status === 'invited') {
                return response()->json([
                    'success' => false,
                    'code'    => 'INVITATION_PENDING',
                    'message' => 'This company has already invited you to this job. Open My Applications to accept or decline the invitation.',
                ], 409);
            }
            if (!in_array($existing->status, ['invite_declined', 'invite_expired'], true)) {
                return response()->json(['message' => 'Already applied.'], 409);
            }
        }

        $validated = $request->validate([
            'cover_letter'        => 'nullable|string|max:2000',
            'custom_resume'       => 'nullable|file|mimes:pdf|max:5120',
            'earliest_start_date' => 'nullable|date',
            'expected_salary'     => 'nullable|string|max:100',
        ]);

        $customResumeUrl = null;
        if ($request->hasFile('custom_resume')) {
            $path = \App\Services\PersistentFileService::storeUploadedFile($request->file('custom_resume'), 'resumes');
            $customResumeUrl = '/storage/' . $path;
        }

        if ($existing) {
            $existing->update([
                'cover_letter'        => $validated['cover_letter'] ?? null,
                'custom_resume_url'   => $customResumeUrl,
                'earliest_start_date' => $validated['earliest_start_date'] ?? null,
                'expected_salary'     => $validated['expected_salary'] ?? null,
                'status'              => 'applied',
                'initiated_by'        => 'applicant',
                'invite_responded_at' => null,
            ]);
            $app = $existing;
        } else {
            $app = JobApplication::create([
                'job_listing_id'      => $jobId,
                'applicant_user_id'   => $user->id,
                'cover_letter'        => $validated['cover_letter'] ?? null,
                'custom_resume_url'   => $customResumeUrl,
                'earliest_start_date' => $validated['earliest_start_date'] ?? null,
                'expected_salary'     => $validated['expected_salary'] ?? null,
                'status'              => 'applied',
                'initiated_by'        => 'applicant',
            ]);
        }

        // Notify the company that a new application was received
        $job = JobListing::find($jobId);
        if ($job) {
            AppNotification::send(
                $job->company_user_id,
                'student_applied',
                'New Job Application',
                "{$user->name} has applied for your \"{$job->title}\" position.",
                ['application_id' => $app->id, 'job_title' => $job->title, 'applicant_name' => $user->name]
            );
        }

        return response()->json(['message' => 'Application sent.', 'application' => $app], 201);
    }

    /* ── GET /jobseeker/interviews ── */
    public function interviews(Request $request)
    {
        $user = $request->user();
        $interviews = Interview::whereHas(
            'application',
            fn($q) => $q->where('applicant_user_id', $user->id)
        )->with(['application.jobListing.company'])->orderBy('scheduled_date')->get();

        return response()->json($interviews->map(fn($iv) => [
            'id'              => $iv->id,
            'type'            => $iv->type,
            'status'          => $iv->status,
            'platform'        => $iv->platform,
            'scheduled_date'  => $iv->scheduled_date?->toDateString(),
            'scheduled_time'  => $iv->getRawOriginal('scheduled_time'),
            'duration'        => $iv->duration,
            'meeting_link'    => $iv->meeting_link,
            'interviewer_name'=> $iv->interviewer_name,
            'notes'           => $iv->notes,
            'job_title'       => $iv->application?->jobListing?->title ?? '',
            'company_name'    => $iv->application?->jobListing?->company?->name ?? '',
        ]));
    }

    /* â”€â”€ Portfolio CRUD (reuse student tables) â”€â”€ */

    public function updateAbout(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'bio'               => ['nullable', 'string', 'max:1500'],
            'headline'          => ['nullable', 'string', 'max:160'],
            'phone'             => ['nullable', 'string', 'max:30'],
            'location'          => ['nullable', 'string', 'max:120'],
            'linkedin_url'      => ['nullable', 'max:255'],
            'portfolio_url'     => ['nullable', 'max:255'],
            'resume_type'       => ['nullable', 'in:summary,objective'],
            'resume_objective'  => ['nullable', 'string', 'max:1500'],
            'course'            => ['nullable', 'string', 'max:255'],
            'year_graduated'    => ['nullable', 'string', 'max:50'],
            'employment_status' => ['nullable', 'string', 'max:50'],
        ]);

        $jobseekerFields = array_intersect_key($data, array_flip([
            'bio', 'headline', 'phone', 'location', 'linkedin_url', 'portfolio_url', 'resume_type', 'resume_objective'
        ]));

        $user->jobseekerProfile()->updateOrCreate(
            ['user_id' => $user->id],
            $jobseekerFields
        );

        if ($user->studentProfile && (isset($data['resume_type']) || isset($data['resume_objective']))) {
            $user->studentProfile->update(array_filter([
                'resume_type'      => $data['resume_type'] ?? null,
                'resume_objective' => $data['resume_objective'] ?? null,
            ]));
        }

        if (isset($data['course']) || isset($data['year_graduated']) || isset($data['employment_status'])) {
            $gradData = [];
            if (isset($data['course']))            $gradData['course'] = $data['course'];
            if (isset($data['year_graduated']))    $gradData['year_graduated'] = $data['year_graduated'];
            if (isset($data['employment_status'])) $gradData['employment_status'] = $data['employment_status'];

            $user->graduateProfile()->updateOrCreate(
                ['user_id' => $user->id],
                $gradData
            );
        }

        return response()->json(['message' => 'Updated.']);
    }

    public function updateResume(Request $request)
    {
        $user = $request->user();
        $validated = $request->validate([
            'resume_type'      => ['required', 'in:summary,objective'],
            'resume_objective' => ['nullable', 'string', 'max:1500'],
        ]);

        $user->jobseekerProfile()->updateOrCreate(
            ['user_id' => $user->id],
            $validated
        );

        if ($user->studentProfile) {
            $user->studentProfile->update($validated);
        }

        return response()->json(['message' => 'Resume updated successfully.']);
    }

    public function storeEducation(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'school'     => ['required', 'string', 'max:255'],
            'degree'     => ['nullable', 'string', 'max:255'],
            'period'     => ['nullable', 'string', 'max:80'],
            'year_start' => ['nullable', 'integer'],
            'year_end'   => ['nullable', 'integer'],
            'is_current' => ['boolean'],
            'gpa'        => ['nullable', 'string', 'max:20'],
            'description'=> ['nullable', 'string'],
        ]);
        $edu = StudentEducation::create(['user_id' => $user->id] + $data);
        return response()->json($edu, 201);
    }

    public function updateEducation(Request $request, $id)
    {
        $edu = StudentEducation::where('user_id', $request->user()->id)->findOrFail($id);
        $edu->update($request->only(['school','degree','period','year_start','year_end','is_current','gpa','description']));
        return response()->json($edu);
    }

    public function deleteEducation(Request $request, $id)
    {
        StudentEducation::where('user_id', $request->user()->id)->findOrFail($id)->delete();
        return response()->json(['message' => 'Deleted.']);
    }

    public function storeExperience(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'role'        => ['required', 'string', 'max:255'],
            'company'     => ['required', 'string', 'max:255'],
            'location'    => ['nullable', 'string', 'max:255'],
            'type'        => ['nullable', 'string', 'max:60'],
            'period_start'=> ['nullable', 'string', 'max:80'],
            'period_end'  => ['nullable', 'string', 'max:80'],
            'is_current'  => ['boolean'],
            'description' => ['nullable', 'string'],
            'skills'      => ['nullable', 'array'],
        ]);
        $data['is_it_related'] = $this->detectItRelated($data['role'], $data['description'] ?? '', $data['skills'] ?? []);
        $exp = StudentExperience::create(['user_id' => $user->id] + $data);
        return response()->json($exp, 201);
    }

    public function updateExperience(Request $request, $id)
    {
        $exp  = StudentExperience::where('user_id', $request->user()->id)->findOrFail($id);
        $data = $request->only(['role','company','location','type','period_start','period_end','is_current','description','skills']);
        $data['is_it_related'] = $this->detectItRelated($data['role'] ?? '', $data['description'] ?? '', $data['skills'] ?? []);
        $exp->update($data);
        return response()->json($exp);
    }

    /**
     * Automatically determine whether an experience entry is IT-related
     * based on keywords in the role title, description, and skills list.
     */
    private function detectItRelated(string $role, string $description, array $skills): bool
    {
        $itKeywords = [
            'software', 'developer', 'programmer', 'engineer', 'coding', 'programming',
            'it ', 'information technology', 'web', 'frontend', 'front-end', 'backend', 'back-end',
            'fullstack', 'full-stack', 'full stack', 'devops', 'sysadmin', 'system admin',
            'network', 'database', 'data', 'cyber', 'security', 'cloud', 'mobile', 'app',
            'android', 'ios', 'react', 'vue', 'angular', 'node', 'laravel', 'php', 'python',
            'java', 'javascript', 'typescript', 'html', 'css', 'sql', 'nosql', 'api',
            'tech', 'ui/ux', 'ux', 'ui ', 'design', 'support', 'helpdesk', 'help desk',
            'computer', 'hardware', 'infrastructure', 'server', 'deployment', 'devops',
            'qa ', 'testing', 'automation', 'analyst', 'systems analyst', 'digital',
        ];

        $haystack = strtolower($role . ' ' . $description . ' ' . implode(' ', $skills));

        foreach ($itKeywords as $kw) {
            if (str_contains($haystack, $kw)) {
                return true;
            }
        }

        return false;
    }

    public function deleteExperience(Request $request, $id)
    {
        StudentExperience::where('user_id', $request->user()->id)->findOrFail($id)->delete();
        return response()->json(['message' => 'Deleted.']);
    }

    public function storeSkill(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'name'     => ['required', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:80'],
            'level'    => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $norm = \App\Services\SkillNormalizer::normalize($data['name']);
        $canonicalName = $norm['canonical'];
        $category = !empty($data['category']) ? $data['category'] : $norm['category'];
        $level = $data['level'] ?? 50;

        $existing = StudentSkill::where('user_id', $user->id)
            ->where(function ($q) use ($canonicalName, $data) {
                $q->where('name', $canonicalName)
                  ->orWhere('name', $data['name']);
            })
            ->first();

        if ($existing) {
            $existing->update([
                'name'     => $canonicalName,
                'category' => $category,
                'level'    => $level,
            ]);
            return response()->json($existing, 200);
        }

        $skill = StudentSkill::create([
            'user_id'  => $user->id,
            'name'     => $canonicalName,
            'category' => $category,
            'level'    => $level,
        ]);
        return response()->json($skill, 201);
    }

    public function updateSkill(Request $request, $id)
    {
        $skill = StudentSkill::where('user_id', $request->user()->id)->findOrFail($id);
        $data = $request->validate([
            'name'     => ['required', 'string', 'max:100'],
            'category' => ['nullable', 'string', 'max:80'],
            'level'    => ['nullable', 'integer', 'min:0', 'max:100'],
        ]);

        $norm = \App\Services\SkillNormalizer::normalize($data['name']);
        $skill->update([
            'name'     => $norm['canonical'],
            'category' => !empty($data['category']) ? $data['category'] : $norm['category'],
            'level'    => $data['level'] ?? $skill->level,
        ]);
        return response()->json($skill);
    }

    public function deleteSkill(Request $request, $id)
    {
        StudentSkill::where('user_id', $request->user()->id)->findOrFail($id)->delete();
        return response()->json(['message' => 'Deleted.']);
    }

    /* ── PROJECTS CRUD & MEDIA UPLOAD ── */
    public function uploadProjectImage(Request $request)
    {
        $request->validate([
            'image' => ['required', 'image', 'mimes:jpeg,jpg,png,gif,webp', 'max:4096'],
        ]);
        $path = \App\Services\PersistentFileService::storeUploadedFile($request->file('image'), 'project-thumbnails');
        return response()->json(['url' => '/storage/' . $path, 'image_url' => '/storage/' . $path]);
    }

    public function storeProject(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'title'          => ['required', 'string', 'max:255'],
            'description'    => ['nullable', 'string', 'max:2000'],
            'project_url'    => ['nullable', 'string', 'max:500'],
            'repo_url'       => ['nullable', 'string', 'max:500'],
            'image_url'      => ['nullable', 'string', 'max:500'],
            'tech_stack'     => ['nullable', 'array'],
            'tech_stack.*'   => ['string', 'max:50'],
            'is_featured'    => ['boolean'],
            'category'       => ['nullable', 'string', 'max:100'],
            'role'           => ['nullable', 'string', 'max:150'],
            'date_completed' => ['nullable', 'string', 'max:50'],
            'outcomes'       => ['nullable', 'string', 'max:2000'],
        ]);
        $project = PortfolioProject::create(['user_id' => $user->id] + $data);
        return response()->json($project, 201);
    }

    public function updateProject(Request $request, $id)
    {
        $project = PortfolioProject::where('user_id', $request->user()->id)->findOrFail($id);
        $data = $request->validate([
            'title'          => ['required', 'string', 'max:255'],
            'description'    => ['nullable', 'string', 'max:2000'],
            'project_url'    => ['nullable', 'string', 'max:500'],
            'repo_url'       => ['nullable', 'string', 'max:500'],
            'image_url'      => ['nullable', 'string', 'max:500'],
            'tech_stack'     => ['nullable', 'array'],
            'tech_stack.*'   => ['string', 'max:50'],
            'is_featured'    => ['boolean'],
            'category'       => ['nullable', 'string', 'max:100'],
            'role'           => ['nullable', 'string', 'max:150'],
            'date_completed' => ['nullable', 'string', 'max:50'],
            'outcomes'       => ['nullable', 'string', 'max:2000'],
        ]);
        $project->update($data);
        return response()->json($project);
    }

    public function deleteProject(Request $request, $id)
    {
        $project = PortfolioProject::where('user_id', $request->user()->id)->findOrFail($id);
        if ($project->image_url && str_starts_with($project->image_url, '/storage/project-thumbnails/')) {
            \App\Services\PersistentFileService::delete($project->image_url);
        }
        $project->delete();
        return response()->json(['message' => 'Deleted.']);
    }

    /* ── ACHIEVEMENTS CRUD & CERTIFICATE UPLOAD ── */
    public function uploadAchievementCertificate(Request $request)
    {
        $request->validate([
            'certificate' => ['required', 'file', 'mimes:jpeg,jpg,png,pdf,webp', 'max:5120'],
        ]);
        $path = \App\Services\PersistentFileService::storeUploadedFile($request->file('certificate'), 'achievement-certificates');
        return response()->json(['url' => '/storage/' . $path, 'certificate_url' => '/storage/' . $path]);
    }

    public function storeAchievement(Request $request)
    {
        $user = $request->user();
        $data = $request->validate([
            'title'           => ['required', 'string', 'max:255'],
            'type'            => ['required', 'string', 'max:80'],
            'issuer'          => ['nullable', 'string', 'max:255'],
            'credential_id'   => ['nullable', 'string', 'max:255'],
            'credential_url'  => ['nullable', 'string', 'max:500'],
            'certificate_url' => ['nullable', 'string', 'max:500'],
            'award_level'     => ['nullable', 'string', 'max:100'],
            'date'            => ['nullable', 'string', 'max:50'],
            'expires_at'      => ['nullable', 'string', 'max:50'],
            'does_not_expire' => ['boolean'],
            'icon'            => ['nullable', 'string', 'max:50'],
            'description'     => ['nullable', 'string', 'max:1000'],
        ]);
        if (empty($data['icon'])) $data['icon'] = 'award';
        $ach = StudentAchievement::create(['user_id' => $user->id] + $data);
        return response()->json($ach, 201);
    }

    public function updateAchievement(Request $request, $id)
    {
        $ach = StudentAchievement::where('user_id', $request->user()->id)->findOrFail($id);
        $data = $request->validate([
            'title'           => ['required', 'string', 'max:255'],
            'type'            => ['required', 'string', 'max:80'],
            'issuer'          => ['nullable', 'string', 'max:255'],
            'credential_id'   => ['nullable', 'string', 'max:255'],
            'credential_url'  => ['nullable', 'string', 'max:500'],
            'certificate_url' => ['nullable', 'string', 'max:500'],
            'award_level'     => ['nullable', 'string', 'max:100'],
            'date'            => ['nullable', 'string', 'max:50'],
            'expires_at'      => ['nullable', 'string', 'max:50'],
            'does_not_expire' => ['boolean'],
            'icon'            => ['nullable', 'string', 'max:50'],
            'description'     => ['nullable', 'string', 'max:1000'],
        ]);
        if (empty($data['icon'])) $data['icon'] = 'award';
        $ach->update($data);
        return response()->json($ach);
    }

    public function deleteAchievement(Request $request, $id)
    {
        $ach = StudentAchievement::where('user_id', $request->user()->id)->findOrFail($id);
        if ($ach->certificate_url && str_starts_with($ach->certificate_url, '/storage/achievement-certificates/')) {
            \App\Services\PersistentFileService::delete($ach->certificate_url);
        }
        $ach->delete();
        return response()->json(['message' => 'Deleted.']);
    }

    /* ── GET /jobseeker/profile-completeness ── */
    public function profileCompleteness(Request $request)
    {
        $user        = $request->user();
        $profile     = $user->jobseekerProfile;
        $gradProfile = $user->graduateProfile;

        // "About" is satisfied by jobseeker profile bio/headline, or by any graduate profile row
        $hasAbout = !empty($profile?->bio) || !empty($profile?->headline)
                    || ($gradProfile !== null);

        // "Education" is satisfied by a StudentEducation row, or by a graduate profile (CHMSU card)
        $hasEdu = StudentEducation::where('user_id', $user->id)->exists()
                  || ($gradProfile !== null && !empty($gradProfile->course));

        $hasExp     = StudentExperience::where('user_id', $user->id)->exists();
        $skillCount = StudentSkill::where('user_id', $user->id)->count();
        $hasSkills  = $skillCount >= 1;

        $sections = [
            'about'      => $hasAbout,
            'education'  => $hasEdu,
            'experience' => $hasExp,
            'skills'     => $hasSkills,
        ];

        $completed = (int) array_sum(array_values($sections));
        $total     = count($sections);

        return response()->json([
            'is_complete' => $completed === $total,
            'percentage'  => (int) round($completed / $total * 100),
            'sections'    => $sections,
            'skill_count' => $skillCount,
        ]);
    }

    /* ── GET /jobseeker/people-you-may-know ── */
    public function peopleYouMayKnow(Request $request)
    {
        $user = $request->user();
        $people = PeerPortfolioService::getPeopleYouKnow($user, 50);

        return response()->json(['data' => $people, 'total' => count($people)]);
    }

    /**
     * GET /api/jobseeker/portfolio/{id}
     * Returns sanitized peer portfolio data (read-only) for any graduate or student.
     */
    public function peerPortfolio(Request $request, $id)
    {
        $viewer = $request->user();
        $data = PeerPortfolioService::getPeerPortfolio($id, $viewer->id);

        if (!$data) {
            return response()->json([
                'success' => false,
                'message' => 'Profile not found or inaccessible.',
            ], 404);
        }

        return response()->json($data);
    }
}
