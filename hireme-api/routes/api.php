<?php

use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\Auth\OnboardingController;
use App\Http\Controllers\Auth\RegisterController;
use App\Http\Controllers\Auth\CompanyRegisterController;
use App\Http\Controllers\Auth\SocialAuthController;
use App\Http\Controllers\AdminController;
use App\Http\Controllers\CierController;
use App\Http\Controllers\StudentController;
use App\Http\Controllers\OjtController;
use App\Http\Controllers\OjtHourSettingController;
use App\Http\Controllers\CompanyController;
use App\Http\Controllers\SupervisorController;
use App\Http\Controllers\JobseekerController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\CompanyPublicController;
use App\Http\Controllers\ChatController;
use App\Http\Controllers\EvaluationController;
use App\Http\Controllers\OjtPullOutController;
use App\Http\Controllers\SkillController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use App\Services\OjtAbsenceService;

// ── External Scheduler Webhook (Fail-Closed Cron Trigger for Render Free Tier) ─
Route::get('system/cron/absences', function (Request $request, OjtAbsenceService $absenceService) {
    $expectedSecret = (string) config('services.cron.secret');
    if ($expectedSecret === '') {
        return response()->json([
            'success' => false,
            'message' => 'Cron secret is not configured on the server.',
        ], 503);
    }

    $provided = (string) (
        $request->bearerToken()
        ?: $request->header('X-Cron-Secret')
        ?: $request->query('token', '')
    );

    if ($provided === '' || !hash_equals($expectedSecret, $provided)) {
        return response()->json([
            'success' => false,
            'message' => 'Forbidden.',
        ], 403);
    }

    $validated = $request->validate([
        'days'  => 'nullable|integer|min:0|max:30',
        'date'  => 'nullable|date_format:Y-m-d',
        'force' => 'nullable|boolean',
    ]);

    $stats = $absenceService->runSweep(
        force: (bool) ($validated['force'] ?? false),
        lookbackDays: (int) ($validated['days'] ?? 7),
        targetDate: $validated['date'] ?? null
    );

    return response()->json([
        'success' => true,
        'data'    => $stats,
    ]);
});

// ── Email Diagnostics & Self-Test (Admin Only) ────────────────────────────────
Route::middleware(['auth:sanctum', 'role:admin'])->get('mail-diagnostic', function (Request $request) {
    $rawUsername = (string) config('mail.mailers.smtp.username');
    $maskedUsername = null;
    if (!empty($rawUsername)) {
        $parts = explode('@', $rawUsername);
        $namePart = $parts[0] ?? '';
        $domainPart = $parts[1] ?? '';
        $maskedUsername = substr($namePart, 0, 3) . '***@' . $domainPart;
    }

    $rawPassword = (string) config('mail.mailers.smtp.password');

    $config = [
        'default_mailer'   => config('mail.default'),
        'smtp_host'        => config('mail.mailers.smtp.host'),
        'smtp_port'        => config('mail.mailers.smtp.port'),
        'smtp_encryption'  => config('mail.mailers.smtp.encryption'),
        'smtp_username'    => $maskedUsername,
        'has_password'     => !empty($rawPassword),
        'password_length'  => strlen($rawPassword),
        'from_address'     => config('mail.from.address'),
        'from_name'        => config('mail.from.name'),
    ];

    $testTo = $request->query('to');
    if (!$testTo) {
        return response()->json([
            'status'      => 'ready',
            'message'     => 'Mail diagnostic is ready. Append ?to=your_email@gmail.com to test sending an email.',
            'mail_config' => $config,
        ]);
    }

    try {
        Mail::raw("This is a live test email from CHMSU HireMe.\n\nTimestamp: " . now()->toIso8601String(), function ($message) use ($testTo) {
            $message->to($testTo)
                    ->subject('CHMSU HireMe — SMTP Live Test');
        });

        return response()->json([
            'status'      => 'success',
            'message'     => "Test email sent successfully to {$testTo}!",
            'mail_config' => $config,
        ]);
    } catch (\Throwable $e) {
        return response()->json([
            'status'        => 'error',
            'error_message' => $e->getMessage(),
            'error_class'   => get_class($e),
            'mail_config'   => $config,
        ], 500);
    }
});

// ── Standardized Skills Dictionary & Suggestions (Public/Shared) ──────────
Route::prefix('skills')->group(function () {
    Route::get('dictionary', [SkillController::class, 'dictionary']);
    Route::get('suggest',    [SkillController::class, 'suggest']);
    Route::get('resolve',    [SkillController::class, 'resolve']);
});

// ── Notifications (shared across all portals) ─────────────────────────────
Route::middleware('auth:sanctum')->prefix('notifications')->group(function () {
    Route::get('/',              [NotificationController::class, 'index']);
    Route::get('/sync',          [NotificationController::class, 'sync']);
    Route::get('/unread-count',   [NotificationController::class, 'unreadCount']);
    Route::patch('/read-all',    [NotificationController::class, 'markAllRead']);
    Route::delete('/clear-all',  [NotificationController::class, 'clearAll']);
    Route::patch('/{id}/read',   [NotificationController::class, 'markRead']);
    Route::delete('/{id}',       [NotificationController::class, 'destroy']);
});

Route::prefix('auth')->group(function () {
    Route::post('register',          [RegisterController::class, 'register']);
    Route::post('register/company',  [CompanyRegisterController::class, 'register']); // company self-registration
    Route::post('login',             [LoginController::class,   'login']);
    Route::post('admin-login',       [LoginController::class,   'adminLogin']);
    Route::post('set-password',      [LoginController::class,   'setPassword']); // company onboarding
    Route::post('forgot-password',   [LoginController::class,   'forgotPassword'])->middleware('throttle:5,1');
    Route::post('reset-password',    [LoginController::class,   'resetPassword'])->middleware('throttle:10,1');

    // Social Authentication (Google & LinkedIn)
    Route::get('{provider}/url',      [SocialAuthController::class, 'getAuthUrl'])->where('provider', 'google|linkedin');
    Route::get('{provider}/redirect', [SocialAuthController::class, 'redirect'])->where('provider', 'google|linkedin');
    Route::get('{provider}/callback', [SocialAuthController::class, 'handleCallback'])->where('provider', 'google|linkedin');

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('logout',                    [LoginController::class,      'logout']);
        Route::get('me',                         [LoginController::class,      'me']);
        Route::post('avatar',                    [LoginController::class,      'uploadAvatar']);
        Route::post('accept-terms',               [LoginController::class,      'acceptTerms']);
        Route::post('onboarding',                [OnboardingController::class, 'store']);
        Route::get('suggest-student-id',         [OnboardingController::class, 'suggestStudentId']);
        Route::post('change-temporary-password', [LoginController::class,      'changeTemporaryPassword']);
        Route::post('set-backup-password',       [LoginController::class,      'setBackupPassword'])->middleware('throttle:6,1');
    });
});

// ── OJT authenticated routes ──────────────────────────────────────────────────
Route::middleware('auth:sanctum')->prefix('ojt')->group(function () {
    Route::get('postings', [OjtController::class, 'postings'])->middleware('role:student,supervisor');
    Route::middleware('role:student')->group(function () {
        Route::get('my-interests',                      [OjtController::class, 'myInterests']);
        Route::post('interest/{id}',                    [OjtController::class, 'expressInterest']);
        Route::delete('interest/{id}',                  [OjtController::class, 'removeInterest']);
        Route::post('invitations/{interestId}/accept',  [OjtController::class, 'acceptInvitation']);
        Route::post('invitations/{interestId}/decline', [OjtController::class, 'declineInvitation']);
    });
});

// ── Company routes ────────────────────────────────────────────────────────────
Route::middleware(['auth:sanctum', 'role:company'])->prefix('company')->group(function () {
    Route::post('logo',                           [CompanyController::class, 'uploadLogo']);
    Route::post('profile/complete',               [CompanyController::class, 'completeProfile']); // onboarding step 2
    Route::get('profile',                         [CompanyController::class, 'getProfile']);
    Route::post('profile',                        [CompanyController::class, 'saveProfile']);
    Route::post('request-moa',                    [CompanyController::class, 'requestMoa']);
    Route::get('dashboard',                       [CompanyController::class, 'dashboard']);
    Route::get('ojt-trainees',                    [CompanyController::class, 'ojtTrainees']);
    Route::get('ojt-trainees/{studentId}/logs',   [CompanyController::class, 'traineeTimeLogs']);
    Route::post('ojt-trainees/attendance/{logId}/approve', [CompanyController::class, 'approveAttendance']);
    Route::post('ojt-trainees/attendance/batch-approve', [CompanyController::class, 'batchApproveAttendance']);
    Route::post('ojt-trainees/attendance/{logId}/reject',  [CompanyController::class, 'rejectAttendance']);
    Route::post('ojt-trainees/attendance/{logId}/approve-overtime', [CompanyController::class, 'approveOvertime']);
    Route::post('ojt-trainees/attendance/batch-approve-overtime', [CompanyController::class, 'batchApproveOvertime']);
    Route::post('ojt-trainees/attendance/{logId}/reject-overtime',  [CompanyController::class, 'rejectOvertime']);
    Route::post('ojt-trainees/attendance/{logId}/excuse',  [CompanyController::class, 'excuseAttendance']);
    Route::post('ojt-trainees/attendance/mark-company-closed', [CompanyController::class, 'markCompanyClosed']);
    Route::get('ojt-postings',                    [CompanyController::class, 'ojtPostings']);
    Route::post('ojt-postings',                   [CompanyController::class, 'storeOjtPosting']);
    Route::put('ojt-postings/{id}',               [CompanyController::class, 'updateOjtPosting']);
    Route::delete('ojt-postings/{id}',            [CompanyController::class, 'deleteOjtPosting']);
    Route::get('ojt-postings/{id}/interests',     [CompanyController::class, 'postingInterests']);
    Route::post('ojt-postings/{postingId}/accept/{interestId}',               [CompanyController::class, 'acceptStudent']);
    Route::post('ojt-postings/{postingId}/reject/{interestId}',               [CompanyController::class, 'rejectStudent']);
    Route::post('ojt-postings/{postingId}/request-endorsement/{interestId}',  [CompanyController::class, 'requestEndorsement']);
    Route::post('ojt-postings/{postingId}/start-ojt/{interestId}',            [CompanyController::class, 'startOjt']);
    Route::post('ojt-postings/{postingId}/mark-viewed/{interestId}',             [CompanyController::class, 'markResumeViewed']);
    Route::post('ojt-postings/{postingId}/schedule-interview/{interestId}',      [CompanyController::class, 'scheduleOjtInterview']);
    Route::post('ojt-postings/{postingId}/accept-after-interview/{interestId}',  [CompanyController::class, 'acceptAfterInterview']);
    Route::post('ojt-postings/{postingId}/direct-accept/{interestId}',          [CompanyController::class, 'directAcceptStudent']);
    Route::post('ojt-postings/{postingId}/set-ojt-start/{interestId}',           [CompanyController::class, 'setOjtInstructions']);
    Route::get('candidates',                                                     [CompanyController::class, 'searchCandidates']);
    Route::post('ojt-postings/{postingId}/invite-student',                       [CompanyController::class, 'inviteStudentToOjt'])->middleware('throttle:60,1');
    Route::delete('ojt-postings/{postingId}/invites/{interestId}',               [CompanyController::class, 'withdrawOjtInvitation']);
    Route::post('jobs/{jobId}/invite-candidate',                                 [CompanyController::class, 'inviteCandidateToJob'])->middleware('throttle:60,1');
    Route::delete('jobs/{jobId}/invites/{applicationId}',                        [CompanyController::class, 'withdrawJobInvitation']);
    Route::get('schedule-requests',                                              [CompanyController::class, 'listScheduleRequests']);
    Route::post('ojt-trainees/{studentId}/schedule',                             [CompanyController::class, 'saveTraineeSchedule']);

    // Job Listings CRUD
    Route::get('jobs',              [CompanyController::class, 'listJobs']);
    Route::post('jobs',             [CompanyController::class, 'storeJob']);
    Route::put('jobs/{id}',         [CompanyController::class, 'updateJob']);
    Route::delete('jobs/{id}',      [CompanyController::class, 'deleteJob']);

    // Employee & Staff Roster
    Route::get('employees',                      [CompanyController::class, 'listEmployees']);
    Route::post('employees',                     [CompanyController::class, 'recordHire']);
    Route::put('employees/{id}',                 [CompanyController::class, 'updateEmployee']);
    Route::get('employees/available-candidates', [CompanyController::class, 'availableCandidatesForHire']);

    // Job Applications (incoming)
    Route::get('applications',                         [CompanyController::class, 'listApplications']);
    Route::patch('applications/{id}/status',           [CompanyController::class, 'updateApplicationStatus']);
    Route::get('applications/{id}/resume',             [CompanyController::class, 'getApplicantResume']);
    Route::post('applications/{id}/interview',         [CompanyController::class, 'scheduleInterview']);
    Route::post('applications/{id}/onboarding-verify', [CompanyController::class, 'verifyOnboardingDocument']);
    Route::post('applications/{id}/finalize-hire',     [CompanyController::class, 'finalizeHire']);

    // Interviews
    Route::get('interviews',                       [CompanyController::class, 'listInterviews']);
    Route::put('interviews/{id}/cancel',           [CompanyController::class, 'cancelInterview']);
    Route::put('interviews/{id}/reschedule',       [CompanyController::class, 'rescheduleInterview']);

    // Analytics
    Route::get('analytics',                        [CompanyController::class, 'analytics']);

    // OJT Evaluations (Company Side)
    Route::get('evaluations/pending',              [EvaluationController::class, 'companyPendingEvaluations']);
    Route::get('evaluations/{id}',                 [EvaluationController::class, 'companyEvaluationForm']);
    Route::post('evaluations/{id}/submit',         [EvaluationController::class, 'submitEvaluation']);

    // Emergency Stoppage & Leave
    Route::get('emergency-requests',               [CompanyController::class, 'getEmergencyRequests']);
    Route::post('emergency-requests/{id}/clearance',[CompanyController::class, 'submitEmergencyClearance']);
});

// ── Supervisor routes ─────────────────────────────────────────────────────────
Route::middleware(['auth:sanctum', 'role:supervisor'])->prefix('supervisor')->group(function () {
    Route::get('dashboard',            [SupervisorController::class, 'dashboard']);
    Route::get('interests',            [SupervisorController::class, 'interests']);
    Route::get('interests/count',      [SupervisorController::class, 'interestCount']);
    Route::get('companies',            [SupervisorController::class, 'companies']);
    Route::get('posting/{id}/applications', [SupervisorController::class, 'postingApplications']);
    Route::post('recommend/{id}',              [SupervisorController::class, 'recommend']);
    Route::post('interests/batch-endorse',     [SupervisorController::class, 'batchEndorse']);
    Route::post('reject/{id}',                 [SupervisorController::class, 'reject']);
    Route::post('request-endorsement/{id}',    [SupervisorController::class, 'requestEndorsement']);
    Route::post('final-accept/{id}',           [SupervisorController::class, 'finalAccept']);
    Route::get('trainees',                                [SupervisorController::class, 'trainees']);
    Route::get('archive',                                 [SupervisorController::class, 'archive']);
    Route::get('archive/{userId}',                        [SupervisorController::class, 'archiveDetails']);
    Route::post('trainees/{id}/approve',                  [SupervisorController::class, 'approveStudent']);
    Route::post('trainees/{id}/reject',                   [SupervisorController::class, 'rejectStudent']);
    Route::post('students/import',                        [SupervisorController::class, 'importStudents']);
    Route::post('students/promote-graduates',             [SupervisorController::class, 'promoteGraduates'])->middleware('role:supervisor');
    Route::get('monitoring',                              [SupervisorController::class, 'monitoringOverview']);
    Route::get('monitoring/student/{userId}/logs',        [SupervisorController::class, 'monitoringStudentLogs']);
    Route::get('analytics',                               [SupervisorController::class, 'analytics']);

    // Requirements assignment & review
    Route::post('requirements/assign',                     [SupervisorController::class, 'assignRequirements']);
    Route::get('requirements/student/{studentId}',         [SupervisorController::class, 'getStudentRequirements']);
    Route::put('requirements/{id}/review',                 [SupervisorController::class, 'reviewRequirements']);
    Route::put('requirements/{id}/item-review',            [SupervisorController::class, 'reviewRequirementItem']);
    Route::put('requirements/{id}/batch-approve',          [SupervisorController::class, 'batchApproveRequirements']);
    Route::post('requirements/{id}/items',                 [SupervisorController::class, 'addRequirementItem']);
    Route::delete('requirements/{id}/items/{itemId}',      [SupervisorController::class, 'deleteRequirementItem']);

    // Personalized Requirement Templates & Dynamic Catalog
    Route::get('requirement-templates',                    [SupervisorController::class, 'getRequirementTemplates']);
    Route::post('requirement-templates',                   [SupervisorController::class, 'saveRequirementTemplate']);
    Route::put('requirement-templates/{id}',               [SupervisorController::class, 'updateRequirementTemplate']);
    Route::delete('requirement-templates/{id}',            [SupervisorController::class, 'deleteRequirementTemplate']);
    Route::get('requirement-catalog',                      [SupervisorController::class, 'getRequirementCatalog']);

    // Aliases with requirements/ prefix
    Route::get('requirements/templates',                   [SupervisorController::class, 'getRequirementTemplates']);
    Route::post('requirements/templates',                  [SupervisorController::class, 'saveRequirementTemplate']);
    Route::put('requirements/templates/{id}',              [SupervisorController::class, 'updateRequirementTemplate']);
    Route::delete('requirements/templates/{id}',           [SupervisorController::class, 'deleteRequirementTemplate']);
    Route::get('requirements/catalog',                     [SupervisorController::class, 'getRequirementCatalog']);

    // Evaluations (Supervisor / Coordinator Side)
    Route::get('evaluations/templates',                    [EvaluationController::class, 'listTemplates']);
    Route::post('evaluations/templates',                   [EvaluationController::class, 'createTemplate']);
    Route::get('evaluations/templates/{id}',               [EvaluationController::class, 'getTemplateById']);
    Route::put('evaluations/templates/{id}',               [EvaluationController::class, 'updateTemplate']);
    Route::delete('evaluations/templates/{id}',            [EvaluationController::class, 'deleteTemplate']);
    Route::get('evaluations/template',                     [EvaluationController::class, 'getTemplate']);
    Route::post('evaluations/template/question',           [EvaluationController::class, 'addQuestion']);
    Route::post('evaluations/templates/{template_id}/questions', [EvaluationController::class, 'addQuestion']);
    Route::put('evaluations/template/question/{id}',       [EvaluationController::class, 'updateQuestion']);
    Route::delete('evaluations/template/question/{id}',    [EvaluationController::class, 'deleteQuestion']);
    Route::get('evaluations/trainees',                     [EvaluationController::class, 'trainees']);
    Route::post('evaluations/send/{student_id}',           [EvaluationController::class, 'sendEvaluation']);
    Route::post('evaluations/waive/{student_id}',          [EvaluationController::class, 'waiveEvaluation']); // Retired (returns 410 Gone)
    Route::post('evaluations/send-batch',                  [EvaluationController::class, 'sendBatch']);
    Route::post('evaluations/remind/{id}',                 [EvaluationController::class, 'remindCompany']);
    Route::get('evaluations/{id}/details',                 [EvaluationController::class, 'evaluationDetails']);

    // Emergency Stoppage & Medical Leave
    Route::get('emergency-requests',                      [SupervisorController::class, 'getEmergencyRequests']);
    Route::put('emergency-requests/{id}/review',          [SupervisorController::class, 'reviewEmergencyRequest']);

    // OJT Pull-Out Requests
    Route::get('pull-out-requests',                       [OjtPullOutController::class, 'supervisorList']);
    Route::put('pull-out-requests/{id}/recommend',        [OjtPullOutController::class, 'supervisorRecommend']);

    // OJT Schedule Requests (Supervisor -> Company)
    Route::get('schedule-requests',                       [SupervisorController::class, 'listScheduleRequests']);
    Route::post('schedule-requests',                      [SupervisorController::class, 'requestOjtSchedules']);

    // Supervisor Hours (Coordinator Events & Seminars allocation)
    Route::get('trainees/{studentId}/supervisor-hours',   [SupervisorController::class, 'supervisorHoursIndex']);
    Route::post('trainees/{studentId}/supervisor-hours',  [SupervisorController::class, 'addSupervisorHours']);
    Route::post('supervisor-hours/batch',                 [SupervisorController::class, 'batchAddSupervisorHours']);
    Route::put('supervisor-hours/{entryId}',              [SupervisorController::class, 'updateSupervisorHours']);
    Route::delete('supervisor-hours/{entryId}',           [SupervisorController::class, 'deleteSupervisorHours']);

    // Program & Campus OJT Required Hours Override (strictly own course + campus)
    Route::get('ojt-hour-settings',                       [OjtHourSettingController::class, 'supervisorShow']);
    Route::post('ojt-hour-settings/preview',              [OjtHourSettingController::class, 'supervisorPreview']);
    Route::put('ojt-hour-settings',                       [OjtHourSettingController::class, 'supervisorSave']);
    Route::delete('ojt-hour-settings',                    [OjtHourSettingController::class, 'supervisorReset']);
});

// ── Student routes ────────────────────────────────────────────────────────────
Route::middleware(['auth:sanctum', 'role:student'])->prefix('student')->group(function () {
    Route::get('dashboard', [StudentController::class, 'dashboard']);
    Route::get('profile',   [StudentController::class, 'profile']);
    Route::get('portfolio',      [StudentController::class, 'portfolio']);
    Route::get('portfolio/{id}', [StudentController::class, 'peerPortfolio']);
    Route::post('avatar',   [StudentController::class, 'uploadAvatar']);

    // About & Resume
    Route::put('about',              [StudentController::class, 'updateAbout']);
    Route::put('resume',             [StudentController::class, 'updateResume']);
    Route::put('requirements-drive', [StudentController::class, 'updateRequirementsDrive']);
    Route::get('requirements',       [StudentController::class, 'getRequirements']);
    Route::put('requirements/submit',[StudentController::class, 'submitRequirementsDrive']);

    // Education
    Route::post('education',       [StudentController::class, 'storeEducation']);
    Route::put('education/{id}',   [StudentController::class, 'updateEducation']);
    Route::delete('education/{id}',[StudentController::class, 'deleteEducation']);

    // Experience
    Route::post('experience',       [StudentController::class, 'storeExperience']);
    Route::put('experience/{id}',   [StudentController::class, 'updateExperience']);
    Route::delete('experience/{id}',[StudentController::class, 'deleteExperience']);

    // Skills
    Route::post('skills',       [StudentController::class, 'storeSkill']);
    Route::put('skills/{id}',   [StudentController::class, 'updateSkill']);
    Route::delete('skills/{id}',[StudentController::class, 'deleteSkill']);

    // Projects
    Route::post('projects/upload-image', [StudentController::class, 'uploadProjectImage']);
    Route::post('projects',              [StudentController::class, 'storeProject']);
    Route::put('projects/{id}',          [StudentController::class, 'updateProject']);
    Route::delete('projects/{id}',       [StudentController::class, 'deleteProject']);

    // Achievements
    Route::post('achievements/upload-certificate', [StudentController::class, 'uploadAchievementCertificate']);
    Route::post('achievements',                    [StudentController::class, 'storeAchievement']);
    Route::put('achievements/{id}',                [StudentController::class, 'updateAchievement']);
    Route::delete('achievements/{id}',             [StudentController::class, 'deleteAchievement']);

    // OJT Tracker
    Route::get('ojt-tracker',           [StudentController::class, 'ojtTracker']);
    Route::post('ojt-tracker/log',      [StudentController::class, 'logAttendance']);
    Route::post('ojt-tracker/log-in',   [StudentController::class, 'logTimeIn']);
    Route::post('ojt-tracker/log-out',  [StudentController::class, 'logTimeOut']);

    // Emergency Stoppage & Leave
    Route::post('ojt-emergency',             [StudentController::class, 'submitEmergencyRequest']);
    Route::get('ojt-emergency',              [StudentController::class, 'getEmergencyRequest']);
    Route::post('ojt-emergency/fit-to-work', [StudentController::class, 'submitFitToWorkClearance']);

    // OJT Pull-Out Request
    Route::post('ojt-pull-out',              [OjtPullOutController::class, 'submitStudentRequest']);
    Route::get('ojt-pull-out',               [OjtPullOutController::class, 'getStudentRequest']);
    Route::post('ojt-pull-out/cancel',        [OjtPullOutController::class, 'cancelStudentRequest']);

    // Jobs, Applications & Interviews
    Route::get('jobs',                  [StudentController::class, 'jobs']);
    Route::get('external-jobs',         [StudentController::class, 'externalJobs']);
    Route::get('applications',          [StudentController::class, 'applications']);
    Route::post('apply/{jobId}',        [StudentController::class, 'apply']);
    Route::delete('applications/{id}',  [StudentController::class, 'withdrawApplication']);
    Route::post('applications/{id}/accept-offer',      [StudentController::class, 'acceptOffer']);
    Route::post('applications/{id}/reject-offer',      [StudentController::class, 'rejectOffer']);
    Route::post('applications/{id}/accept-invite',     [StudentController::class, 'acceptJobInvitation']);
    Route::post('applications/{id}/decline-invite',    [StudentController::class, 'declineJobInvitation']);
    Route::post('applications/{id}/onboarding-upload',  [StudentController::class, 'uploadOnboardingDocument']);
    Route::get('applications/{id}/onboarding',         [StudentController::class, 'getOnboardingStatus']);
    Route::get('interviews',            [StudentController::class, 'interviews']);
    Route::post('interviews/{id}/respond', [StudentController::class, 'respondInterview']);

    // Employment / OJT status gate (used by jobs & OJT pages)
    Route::get('employment-status',     [StudentController::class, 'employmentStatus']);

    // Sidebar — People You Know
    Route::get('people-you-know',       [StudentController::class, 'peopleYouKnow']);

    // OJT Evaluation (Student View)
    Route::get('evaluation',            [EvaluationController::class, 'studentEvaluation']);

    // Alumni PEO Survey & Self-Assessment
    Route::get('peo-survey',            [StudentController::class, 'getPeoSurvey']);
    Route::post('peo-survey',           [StudentController::class, 'submitPeoSurvey']);
});

// ── Jobseeker routes ──────────────────────────────────────────────────────────
Route::middleware(['auth:sanctum', 'role:jobseeker,graduate'])->prefix('jobseeker')->group(function () {
    Route::get('profile',           [JobseekerController::class, 'getProfile']);
    Route::post('profile',          [JobseekerController::class, 'saveProfile']);
    Route::post('avatar',           [LoginController::class,     'uploadAvatar']);
    Route::get('dashboard',         [JobseekerController::class, 'dashboard']);
    Route::get('portfolio',         [JobseekerController::class, 'portfolio']);
    Route::get('portfolio/{id}',    [JobseekerController::class, 'peerPortfolio']);
    Route::get('jobs',              [JobseekerController::class, 'jobs']);
    Route::get('external-jobs',     [JobseekerController::class, 'externalJobs']);
    Route::get('applications',      [JobseekerController::class, 'applications']);
    Route::delete('applications/{id}', [JobseekerController::class, 'withdrawApplication']);
    Route::post('applications/{id}/accept-offer',      [JobseekerController::class, 'acceptOffer']);
    Route::post('applications/{id}/reject-offer',      [JobseekerController::class, 'rejectOffer']);
    Route::post('applications/{id}/accept-invite',     [JobseekerController::class, 'acceptJobInvitation']);
    Route::post('applications/{id}/decline-invite',    [JobseekerController::class, 'declineJobInvitation']);
    Route::post('applications/{id}/onboarding-upload',  [JobseekerController::class, 'uploadOnboardingDocument']);
    Route::get('applications/{id}/onboarding',         [JobseekerController::class, 'getOnboardingStatus']);
    Route::post('apply/{jobId}',    [JobseekerController::class, 'apply']);
    Route::get('interviews',        [JobseekerController::class, 'interviews']);
    Route::post('interviews/{id}/respond', [JobseekerController::class, 'respondInterview']);

    // About
    Route::put('about',             [JobseekerController::class, 'updateAbout']);
    Route::put('resume',            [JobseekerController::class, 'updateResume']);

    // Education
    Route::post('education',        [JobseekerController::class, 'storeEducation']);
    Route::put('education/{id}',    [JobseekerController::class, 'updateEducation']);
    Route::delete('education/{id}', [JobseekerController::class, 'deleteEducation']);

    // Experience
    Route::post('experience',       [JobseekerController::class, 'storeExperience']);
    Route::put('experience/{id}',   [JobseekerController::class, 'updateExperience']);
    Route::delete('experience/{id}',[JobseekerController::class, 'deleteExperience']);

    // Skills
    Route::post('skills',           [JobseekerController::class, 'storeSkill']);
    Route::put('skills/{id}',       [JobseekerController::class, 'updateSkill']);
    Route::delete('skills/{id}',    [JobseekerController::class, 'deleteSkill']);

    // Projects
    Route::post('projects/upload-image', [JobseekerController::class, 'uploadProjectImage']);
    Route::post('projects',              [JobseekerController::class, 'storeProject']);
    Route::put('projects/{id}',          [JobseekerController::class, 'updateProject']);
    Route::delete('projects/{id}',       [JobseekerController::class, 'deleteProject']);

    // Achievements
    Route::post('achievements/upload-certificate', [JobseekerController::class, 'uploadAchievementCertificate']);
    Route::post('achievements',                    [JobseekerController::class, 'storeAchievement']);
    Route::put('achievements/{id}',                [JobseekerController::class, 'updateAchievement']);
    Route::delete('achievements/{id}',             [JobseekerController::class, 'deleteAchievement']);

    // People You May Know
    Route::get('people-you-may-know',   [JobseekerController::class, 'peopleYouMayKnow']);

    // Profile Completeness
    Route::get('profile-completeness',  [JobseekerController::class, 'profileCompleteness']);

    // Employment status gate (used by jobs page)
    Route::get('employment-status',     [JobseekerController::class, 'employmentStatus']);

    // Alumni PEO Survey & Self-Assessment
    Route::get('peo-survey',            [StudentController::class, 'getPeoSurvey']);
    Route::post('peo-survey',           [StudentController::class, 'submitPeoSurvey']);
});

// ── Company Public Profile (any authenticated user) ───────────────────────────
Route::middleware('auth:sanctum')->prefix('companies')->group(function () {
    Route::get('/',                  [CompanyPublicController::class, 'index']);
    Route::get('/{id}',              [CompanyPublicController::class, 'show']);
    Route::get('/{id}/jobs',         [CompanyPublicController::class, 'jobs']);
    Route::get('/{id}/ojt-postings', [CompanyPublicController::class, 'ojtPostings']);
});

// ── Student Public Profile (viewable by any authenticated user e.g. company) ──
Route::middleware('auth:sanctum')->get('students/{userId}/public-profile', [StudentController::class, 'publicProfile']);


// ── Chat (bidirectional messaging between applicants and companies) ───────────
Route::middleware('auth:sanctum')->prefix('chat')->group(function () {
    Route::get('conversations',          [ChatController::class, 'conversations']);
    Route::get('unread-count',           [ChatController::class, 'unreadCount']);
    Route::get('coordinators',           [ChatController::class, 'listCoordinators']);
    Route::get('companies',              [ChatController::class, 'listCompanies']);
    Route::get('init/{type}/{id}',       [ChatController::class, 'init']);
    Route::get('{key}/messages',         [ChatController::class, 'messages']);
    Route::post('{key}/messages',        [ChatController::class, 'send']);
});


// ── CIER routes (Company Registration & MOA Lifecycle) ───────────────────────
Route::middleware(['auth:sanctum', 'role:cier'])->prefix('cier')->group(function () {
    Route::get('sidebar',                         [CierController::class, 'sidebar']);
    Route::get('companies',                       [CierController::class, 'listCompanies']);
    Route::post('companies',                      [CierController::class, 'storeCompany']);
    Route::post('companies/{id}/send-invitation', [CierController::class, 'sendInvitation']);
    Route::patch('companies/{id}/status',         [CierController::class, 'updateCompanyStatus']);
    Route::post('companies/{id}/moa',             [CierController::class, 'uploadMoa']);
    Route::delete('companies/{id}',               [CierController::class, 'deleteCompany']);
});


Route::middleware('auth:sanctum')->get('ojt/hour-settings/global', [OjtHourSettingController::class, 'currentGlobal']);

// ── Admin routes ──────────────────────────────────────────────────────────────
Route::middleware(['auth:sanctum', 'role:admin'])->prefix('admin')->group(function () {
    Route::get('dashboard',                        [AdminController::class, 'dashboard']);
    Route::get('sidebar',                          [AdminController::class, 'sidebar']);
    Route::get('students',                         [AdminController::class, 'listStudents']);
    Route::post('students/import',                 [AdminController::class, 'importStudents']);
    Route::post('students/{id}/approve',           [AdminController::class, 'approveStudent']);
    Route::post('students/{id}/reject',            [AdminController::class, 'rejectStudent']);
    Route::delete('students/{id}',                 [AdminController::class, 'deleteStudent']);
    Route::post('alumni/import',                   [AdminController::class, 'importAlumni']);
    Route::get('alumni/pending',                   [AdminController::class, 'listPendingAlumni']);
    Route::post('alumni/{id}/approve',             [AdminController::class, 'approveAlumni']);
    Route::post('alumni/{id}/reject',              [AdminController::class, 'rejectAlumni']);
    Route::post('students/promote-graduates',      [AdminController::class, 'promoteGraduates']);

    Route::get('ojt',                              [AdminController::class, 'listOjt']);
    Route::get('companies',                        [AdminController::class, 'listCompanies']);
    Route::patch('companies/{id}/status',          [AdminController::class, 'updateCompanyStatus']);
    $cierOnlyMessage = fn () => response()->json([
        'success' => false,
        'message' => 'Company registration and MOA management has moved to the CIER portal.',
    ], 403);
    Route::post('companies',                       $cierOnlyMessage);
    Route::post('companies/{id}/send-invitation',  $cierOnlyMessage);
    Route::post('companies/{id}/moa',              $cierOnlyMessage);
    Route::delete('companies/{id}',                $cierOnlyMessage);
    Route::get('jobs',                             [AdminController::class, 'listJobs']);
    Route::get('alumni-analytics',                 [AdminController::class, 'alumniAnalytics']);
    Route::get('peo-analytics',                    [AdminController::class, 'peoAnalytics']);
    Route::get('skills-matching',                  [AdminController::class, 'skillsMatching']);

    // Supervisors
    Route::get('supervisors',                      [AdminController::class, 'listSupervisors']);
    Route::post('supervisors',                     [AdminController::class, 'storeSupervisor']);
    Route::post('supervisors/{id}/resend-welcome', [AdminController::class, 'resendSupervisorWelcome']);
    Route::delete('supervisors/{id}',              [AdminController::class, 'deleteSupervisor']);

    // OJT Analytics
    Route::get('ojt-analytics',                    [AdminController::class, 'ojtAnalytics']);

    // OJT Required Hours Settings (Global Default + Program/Campus Overrides)
    Route::get('ojt-hour-settings',                [OjtHourSettingController::class, 'adminIndex']);
    Route::post('ojt-hour-settings/preview',       [OjtHourSettingController::class, 'adminPreview']);
    Route::put('ojt-hour-settings',                [OjtHourSettingController::class, 'adminSave']);
    Route::delete('ojt-hour-settings/{id}',        [OjtHourSettingController::class, 'adminReset']);

    // Notifications & Broadcast
    Route::post('notifications/broadcast',         [NotificationController::class, 'broadcastToStudents']);

    // OJT Pull-Out Management & Dean Endorsement
    Route::get('pull-out-requests',                         [OjtPullOutController::class, 'adminList']);
    Route::get('pull-out-requests/{id}/letter-preview',     [OjtPullOutController::class, 'adminLetterPreview']);
    Route::post('pull-out-requests/{id}/record-printed',    [OjtPullOutController::class, 'adminRecordPrinted']);
    Route::post('pull-out-requests/{id}/send-email',        [OjtPullOutController::class, 'adminSendEmail']);
    Route::post('pull-out-requests/{id}/finalize',          [OjtPullOutController::class, 'adminFinalize']);

    // Seeders (Triggerable via Admin Token)
    Route::post('complete-graduate-profiles',               [AdminController::class, 'completeGraduateProfiles']);
    Route::post('seed-bsit4b-attendance',                   [AdminController::class, 'seedBsit4bAttendance']);
    Route::post('seed-student-portraits',                   [AdminController::class, 'seedStudentPortraits']);
});
