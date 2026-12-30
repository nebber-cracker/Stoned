<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\GraduateProfile;
use App\Models\OjtPullOutRequest;
use App\Models\StudentEducation;
use App\Models\StudentExperience;
use App\Models\StudentOjtInterest;
use App\Models\TimeLog;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class GraduatePromotionService
{
    /**
     * Evaluate whether a user meets the dual-gate graduation requirements:
     *  - Gate 1: Completed OJT hours + accredited pull-out hours >= 600 (or required_hours if > 0)
     *  - Gate 2: Zero pending company evaluations AND at least 1 submitted evaluation
     */
    public static function evaluateEligibility(User $user, ?float $accreditedHoursOverride = null): array
    {
        $sp = $user->studentProfile;
        $ojt = $user->ojtRecord;
        $rawStatus = strtolower($sp?->status ?? '');

        $completedHours = (float) ($ojt?->completed_hours ?? 0);
        if ($completedHours == 0 && Schema::hasTable('time_logs')) {
            $logsSum = (float) TimeLog::where('user_id', $user->id)
                ->where('status', 'approved')
                ->sum('hours_rendered');
            if ($logsSum > 0) {
                $completedHours = $logsSum;
            }
        }

        if ($accreditedHoursOverride !== null) {
            $accreditedHours = $accreditedHoursOverride;
        } elseif (Schema::hasTable('ojt_pull_out_requests')) {
            $accreditedHours = (float) OjtPullOutRequest::where('student_user_id', $user->id)
                ->where('status', 'approved')
                ->sum('credited_hours');
        } else {
            $accreditedHours = 0.0;
        }

        $totalCurriculumRendered = $completedHours + $accreditedHours;

        $resolvedTarget = OjtHourSettingsService::resolveForUser($user);
        $curriculumTarget = (int) $resolvedTarget['total_required_hours'];
        $rawRequiredHours = (int) ($ojt?->required_hours ?? 0);

        // Standard rows written by startOjt / OjtScheduleService / saveAndApply store net remaining hours
        // (target - accredited), so compare completedHours directly against required_hours.
        // Only legacy rows storing the full curriculum target (>= curriculumTarget) add accreditedHours.
        $isFullTargetRow = $accreditedHours > 0 && $rawRequiredHours > 0 && $rawRequiredHours >= $curriculumTarget;
        if ($rawRequiredHours > 0) {
            $requiredHours = $rawRequiredHours;
        } elseif ($accreditedHours > 0) {
            $requiredHours = max(0, (int) round($curriculumTarget - $accreditedHours));
        } else {
            $requiredHours = $curriculumTarget;
        }

        $effectiveRenderedHours = ($accreditedHours > 0 && ($isFullTargetRow || $rawRequiredHours <= 0))
            ? $completedHours + ($rawRequiredHours <= 0 ? 0.0 : $accreditedHours)
            : $completedHours;
        if ($accreditedHours > 0 && $rawRequiredHours <= 0) {
            $requiredHours = max(0, (int) round($curriculumTarget - $accreditedHours));
            $effectiveRenderedHours = $completedHours;
        }
        $isHoursCompleted = ($requiredHours > 0 ? $effectiveRenderedHours >= $requiredHours : ($totalCurriculumRendered >= $curriculumTarget));

        $evals = $user->relationLoaded('studentEvaluations')
            ? $user->studentEvaluations
            : $user->studentEvaluations()->get();

        $hasPending = $evals->where('status', 'pending')->isNotEmpty();
        $submittedEvals = $evals->where('status', 'submitted');
        $scoredSubmitted = $submittedEvals->whereNotNull('overall_score');
        $submittedCount = $submittedEvals->count();
        $evalStatus = $hasPending ? 'pending' : ($submittedCount > 0 ? 'submitted' : 'none');
        $compositeScore = $scoredSubmitted->count() > 0 ? round((float) $scoredSubmitted->avg('overall_score'), 2) : null;
        $latestSubmittedEval = $submittedEvals->sortByDesc(function ($ev) {
            return ($ev->submitted_at?->timestamp ?? 0) . '-' . str_pad((string) ($ev->id ?? 0), 10, '0', STR_PAD_LEFT);
        })->first();
        $latestEvalLabel = null;
        if ($latestSubmittedEval) {
            $latestEvalLabel = $latestSubmittedEval->month_label ?: match ($latestSubmittedEval->term) {
                'endterm' => 'Final Appraisal (Legacy)',
                'midterm' => 'Midterm Appraisal',
                default   => 'Monthly Appraisal',
            };
        }

        $base = [
            'eligible'               => false,
            'status'                 => 'ineligible',
            'completed_hours'          => $completedHours,
            'accredited_hours'         => $accreditedHours,
            'total_curriculum_hours'   => $totalCurriculumRendered,
            'effective_rendered_hours' => $effectiveRenderedHours,
            'curriculum_target'        => $curriculumTarget,
            'required_hours'           => $requiredHours,
            'is_hours_completed'       => $isHoursCompleted,
            'evaluation_status'      => $evalStatus,
            'evaluation_score'       => $compositeScore,
            'has_scored_eval'        => $scoredSubmitted->isNotEmpty(),
            'submitted_eval_count'   => $submittedCount,
            'latest_eval_label'      => $latestEvalLabel,
            'latest_eval_date'       => $latestSubmittedEval?->submitted_at?->format('M d, Y'),
            'has_pending_evaluation' => $hasPending,
            'latest_submitted_eval'  => $latestSubmittedEval,
            'reason'                 => null,
        ];

        if ($user->role === 'graduate' || $rawStatus === 'alumni') {
            $base['status'] = 'already_alumni';
            $base['reason'] = 'Already graduated / alumni';
            return $base;
        }

        if ($user->role !== 'student') {
            $base['status'] = 'invalid_role';
            $base['reason'] = 'Only student accounts can be promoted to Graduate/Alumni';
            return $base;
        }

        // Gate 1: Required hours completed (respects dynamic required_hours; no hardcoded 600 bypass or pull-out double-count)
        if (!$isHoursCompleted) {
            $base['reason'] = "Incomplete OJT hours ({$effectiveRenderedHours}/{$requiredHours}h logged)";
            return $base;
        }

        // Gate 2: Zero pending evaluations AND at least 1 submitted evaluation
        if ($hasPending) {
            $base['reason'] = 'Host company monthly evaluation(s) are still pending submission';
            return $base;
        }

        if ($submittedCount === 0) {
            $base['reason'] = 'No host company monthly evaluation has been submitted yet';
            return $base;
        }

        $base['eligible'] = true;
        $base['status'] = 'eligible';
        return $base;
    }

    /**
     * Promote one or more eligible students to Graduate/Alumni atomically.
     *
     * @param  array<int, int|string>  $studentIds
     * @param  callable|null           $scopeAuthorizer  fn(User $user): ?string (return error message to deny)
     */
    public static function promote(
        array $studentIds,
        User $actor,
        ?string $batch = null,
        ?string $employmentStatus = null,
        ?callable $scopeAuthorizer = null
    ): array {
        $candidateIds = array_values(array_unique(array_map('intval', $studentIds)));
        $users = User::whereIn('id', $candidateIds)
            ->with(['studentProfile', 'ojtRecord', 'studentEvaluations'])
            ->get();

        $promoted      = [];
        $ineligible    = [];
        $alreadyAlumni = [];
        $unauthorized  = [];

        $currentSchoolYear = ((int) date('n') >= 6)
            ? date('Y') . '-' . ((int) date('Y') + 1)
            : ((int) date('Y') - 1) . '-' . date('Y');

        $registrationSource = $actor->role === 'supervisor' ? 'coordinator' : 'admin';

        foreach ($users as $user) {
            if ($scopeAuthorizer !== null) {
                $scopeError = $scopeAuthorizer($user);
                if ($scopeError !== null) {
                    $unauthorized[] = [
                        'id'     => $user->id,
                        'name'   => $user->name,
                        'reason' => $scopeError,
                    ];
                    continue;
                }
            }

            $eval = self::evaluateEligibility($user);

            if ($eval['status'] === 'already_alumni') {
                $alreadyAlumni[] = [
                    'id'     => $user->id,
                    'name'   => $user->name,
                    'reason' => $eval['reason'],
                ];
                continue;
            }

            if ($eval['status'] !== 'eligible') {
                $ineligible[] = [
                    'id'              => $user->id,
                    'name'            => $user->name,
                    'completed_hours' => $eval['total_curriculum_hours'],
                    'required_hours'  => $eval['required_hours'],
                    'reason'          => $eval['reason'],
                ];
                continue;
            }

            $sp = $user->studentProfile;
            $ojt = $user->ojtRecord;
            $submittedEval = $eval['latest_submitted_eval'];
            $compositeScore = $eval['evaluation_score'];
            $totalCurriculumRendered = $eval['total_curriculum_hours'];

            $batchYear = !empty(trim((string) $batch))
                ? trim((string) $batch)
                : ($sp?->batch ?: $currentSchoolYear);

            DB::transaction(function () use (
                $user,
                $sp,
                $ojt,
                $submittedEval,
                $compositeScore,
                $batchYear,
                $totalCurriculumRendered,
                $employmentStatus,
                $actor,
                $registrationSource,
                &$promoted
            ) {
                // 1. Promote User role to graduate
                $user->update(['role' => 'graduate']);

                // 2. Update Student Profile
                if ($sp) {
                    $sp->update([
                        'status'     => 'alumni',
                        'year_level' => 'Graduated',
                        'batch'      => $batchYear,
                    ]);
                }

                // 3. Mark OJT Record as completed
                if ($ojt) {
                    $ojt->update([
                        'status'          => 'completed',
                        'completed_hours' => max($totalCurriculumRendered, (float) $ojt->completed_hours),
                        'end_date'        => $ojt->end_date ?? now(),
                    ]);
                }

                // 4. Mark active OJT placement interests as completed
                StudentOjtInterest::where('student_user_id', $user->id)
                    ->whereIn('status', ['ojt_started', 'accepted', 'ojt_confirmed'])
                    ->update(['status' => 'completed']);

                // 5. Create or update Graduate Profile record for alumni tracking
                GraduateProfile::updateOrCreate(
                    ['user_id' => $user->id],
                    [
                        'student_id'          => $sp?->student_id,
                        'year_graduated'      => $batchYear,
                        'campus'              => $sp?->campus ?? 'Alijis Campus',
                        'course'              => $sp?->program ?? 'Bachelor of Science in Information Technology',
                        'section'             => $sp?->section ?? '—',
                        'employment_status'   => $employmentStatus ?? 'looking',
                        'registration_source' => $registrationSource,
                        'approval_status'     => 'approved',
                        'approved_by'         => $actor->id,
                        'approved_at'         => now(),
                    ]
                );

                // 6. Send congratulations in-app notification
                $evalScore = $compositeScore ?? ($submittedEval?->overall_score ? (float) $submittedEval->overall_score : null);
                $evalScoreText = $evalScore ? " with a composite evaluation rating of {$evalScore}/5.0" : '';
                AppNotification::send(
                    $user->id,
                    'graduation_promotion',
                    'Congratulations on your Graduation!',
                    'You have successfully completed your OJT requirement (' . round($totalCurriculumRendered) . 'h) and your host company monthly evaluation(s) have been verified' . $evalScoreText . '. Your account has been promoted to Alumni/Graduate. Welcome to the CHMSU Alumni & Career Network!',
                    [
                        'year_graduated'   => $batchYear,
                        'completed_hours'  => $totalCurriculumRendered,
                        'evaluation_score' => $evalScore,
                        'role'             => 'graduate',
                        'status'           => 'alumni',
                        'promoted_by_id'   => $actor->id,
                        'promoted_by_role' => $actor->role,
                        'promoted_by_name' => $actor->name,
                    ]
                );

                // 7. Dynamically record completed OJT experience into student's portfolio/experience
                $companyName = trim($ojt?->company_name ?? '');
                if (empty($companyName) && $submittedEval?->company_user_id) {
                    $companyUser = User::with('companyProfile')->find($submittedEval->company_user_id);
                    $companyName = $companyUser?->companyProfile?->company_name ?? $companyUser?->name ?? '';
                }
                $companyName = $companyName ?: 'Host Training Establishment';

                $evalRatingStr = $evalScore ? " (Composite Evaluation Rating: {$evalScore}/5.0)" : '';
                $hoursRenderedStr = round($totalCurriculumRendered);
                $desc = "Completed {$hoursRenderedStr} hours of On-the-Job Training (OJT) practicum at {$companyName}{$evalRatingStr}. Verified by host company supervisor and academic coordinator.";
                if (!empty($submittedEval?->recommendation)) {
                    $desc .= ' Recommendation: ' . $submittedEval->recommendation;
                }

                $startDate = $ojt?->start_date ? Carbon::parse($ojt->start_date)->format('M Y') : 'Start';
                $endDate   = $ojt?->end_date ? Carbon::parse($ojt->end_date)->format('M Y') : date('M Y');

                if (Schema::hasTable('student_experiences')) {
                    $existingExp = StudentExperience::where('user_id', $user->id)
                        ->where(function ($q) use ($companyName) {
                            $q->where('company', $companyName)
                              ->orWhere('role', 'like', '%OJT%')
                              ->orWhere('role', 'like', '%Intern%')
                              ->orWhere('type', 'Internship');
                        })
                        ->first();

                    if ($existingExp) {
                        $existingExp->update([
                            'company'       => $companyName,
                            'role'          => $existingExp->role ?: 'OJT Trainee / IT Intern',
                            'location'      => $ojt?->location ?: ($existingExp->location ?: 'Philippines'),
                            'type'          => 'Internship',
                            'period_start'  => $startDate,
                            'period_end'    => $endDate,
                            'description'   => $existingExp->description ?: $desc,
                            'skills'        => !empty($existingExp->skills) ? $existingExp->skills : ['On-the-Job Training', 'Industry Practicum', 'Professional Ethics'],
                            'is_current'    => false,
                            'is_it_related' => true,
                        ]);
                    } else {
                        StudentExperience::create([
                            'user_id'       => $user->id,
                            'role'          => 'OJT Trainee / IT Intern',
                            'company'       => $companyName,
                            'location'      => $ojt?->location ?: 'Philippines',
                            'type'          => 'Internship',
                            'period_start'  => $startDate,
                            'period_end'    => $endDate,
                            'description'   => $desc,
                            'skills'        => ['On-the-Job Training', 'Industry Practicum', 'Professional Ethics'],
                            'is_current'    => false,
                            'is_it_related' => true,
                            'sort_order'    => 0,
                        ]);
                    }
                }

                // 8. Update any currently enrolled education records to completed / graduated
                if (Schema::hasTable('student_education')) {
                    StudentEducation::where('user_id', $user->id)
                        ->where('is_current', true)
                        ->update([
                            'is_current' => false,
                            'year_end'   => $batchYear ?: date('Y'),
                        ]);
                }

                $promoted[] = [
                    'id'              => $user->id,
                    'name'            => $user->name,
                    'completed_hours' => $totalCurriculumRendered,
                ];
            });
        }

        // Notify Admin accounts when a Coordinator promotes students (audit visibility)
        $totalPromoted = count($promoted);
        if ($actor->role === 'supervisor' && $totalPromoted > 0 && Schema::hasTable('app_notifications')) {
            $adminIds = User::where('role', 'admin')->pluck('id');
            $namesPreview = collect($promoted)->pluck('name')->take(3)->implode(', ');
            if ($totalPromoted > 3) {
                $namesPreview .= ' and ' . ($totalPromoted - 3) . ' more';
            }
            foreach ($adminIds as $adminId) {
                AppNotification::send(
                    (int) $adminId,
                    'coordinator_promoted_graduates',
                    'Coordinator Promoted Student' . ($totalPromoted !== 1 ? 's' : '') . ' to Graduate',
                    "OJT Coordinator {$actor->name} promoted {$totalPromoted} student" . ($totalPromoted !== 1 ? 's' : '') . " ({$namesPreview}) to Alumni/Graduate.",
                    [
                        'promoted_count'   => $totalPromoted,
                        'promoted_ids'     => collect($promoted)->pluck('id')->all(),
                        'promoted_by_id'   => $actor->id,
                        'promoted_by_name' => $actor->name,
                        'batch'            => $batch,
                    ]
                );
            }
        }

        return [
            'promoted_count' => $totalPromoted,
            'promoted'       => $promoted,
            'ineligible'     => $ineligible,
            'already_alumni' => $alreadyAlumni,
            'unauthorized'   => $unauthorized,
        ];
    }
}
