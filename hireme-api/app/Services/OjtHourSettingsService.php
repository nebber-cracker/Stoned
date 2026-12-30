<?php

namespace App\Services;

use App\Models\AppNotification;
use App\Models\OjtHourSetting;
use App\Models\OjtPosting;
use App\Models\OjtPullOutRequest;
use App\Models\OjtRecord;
use App\Models\StudentProfile;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class OjtHourSettingsService
{
    public const FALLBACK_COMPANY_HOURS = 500;
    public const FALLBACK_SUPERVISOR_HOURS = 100;
    public const FALLBACK_TOTAL_HOURS = 600;

    /**
     * Normalize campus label so "Main Campus" and "Talisay Campus" match cleanly.
     */
    public static function normalizeCampus(?string $campus): ?string
    {
        if ($campus === null) {
            return null;
        }
        $clean = trim(preg_replace('/\s+/', ' ', $campus));
        if ($clean === '') {
            return null;
        }
        if (strtolower($clean) === 'main campus' || strtolower($clean) === 'talisay campus') {
            return 'Talisay Campus';
        }
        return $clean;
    }

    public static function makeScopeKey(string $scope, ?string $course, ?string $campus): string
    {
        if ($scope !== 'program') {
            return 'global';
        }
        $normCourse = $course ? strtolower(trim(CourseNormalizer::normalize($course) ?: $course)) : '';
        $normCampus = strtolower((string) (self::normalizeCampus($campus) ?? ''));
        return 'program|' . $normCourse . '|' . $normCampus;
    }

    /**
     * Validate that a program string maps to a recognized CHMSU program or an existing student/supervisor record.
     */
    public static function isValidProgram(?string $course): bool
    {
        if ($course === null || trim($course) === '') {
            return false;
        }
        $trimmed = trim($course);
        $norm = CourseNormalizer::normalize($trimmed) ?: $trimmed;
        $aliases = CourseNormalizer::getAliases($norm);
        if (count($aliases) > 1) {
            return true;
        }
        if (Schema::hasTable('student_profiles')) {
            $exists = StudentProfile::whereRaw('LOWER(TRIM(program)) IN (?, ?)', [strtolower($trimmed), strtolower($norm)])->exists();
            if ($exists) {
                return true;
            }
        }
        if (Schema::hasTable('supervisor_profiles')) {
            $exists = DB::table('supervisor_profiles')
                ->whereRaw('LOWER(TRIM(COALESCE(course, \'\'))) IN (?, ?)', [strtolower($trimmed), strtolower($norm)])
                ->orWhereRaw('LOWER(TRIM(COALESCE(position, \'\'))) IN (?, ?)', [strtolower($trimmed), strtolower($norm)])
                ->exists();
            if ($exists) {
                return true;
            }
        }
        return false;
    }

    public static function campusAliases(?string $campus): array
    {
        $norm = self::normalizeCampus($campus);
        if (!$norm) {
            return [];
        }
        if (strtolower($norm) === 'talisay campus') {
            return ['Talisay Campus', 'Main Campus'];
        }
        return [$norm];
    }

    /**
     * Resolve global institutional defaults from DB (safe fallback if table absent).
     *
     * @return array{id:?int,scope:string,course:?string,campus:?string,company_required_hours:int,supervisor_required_hours:int,total_required_hours:int,source:string,updated_by:?string,updated_at:?string,change_reason:?string}
     */
    public static function getGlobal(): array
    {
        if (!Schema::hasTable('ojt_hour_settings')) {
            return [
                'id'                        => null,
                'scope'                     => 'global',
                'course'                    => null,
                'campus'                    => null,
                'company_required_hours'    => self::FALLBACK_COMPANY_HOURS,
                'supervisor_required_hours' => self::FALLBACK_SUPERVISOR_HOURS,
                'total_required_hours'      => self::FALLBACK_TOTAL_HOURS,
                'source'                    => 'fallback',
                'updated_by'                => null,
                'updated_at'                => null,
                'change_reason'             => null,
            ];
        }

        $row = OjtHourSetting::with('updatedBy:id,name')
            ->where('scope', 'global')
            ->orderByDesc('id')
            ->first();

        if (!$row) {
            return [
                'id'                        => null,
                'scope'                     => 'global',
                'course'                    => null,
                'campus'                    => null,
                'company_required_hours'    => self::FALLBACK_COMPANY_HOURS,
                'supervisor_required_hours' => self::FALLBACK_SUPERVISOR_HOURS,
                'total_required_hours'      => self::FALLBACK_TOTAL_HOURS,
                'source'                    => 'fallback',
                'updated_by'                => null,
                'updated_at'                => null,
                'change_reason'             => null,
            ];
        }

        return self::formatSetting($row, 'global');
    }

    /**
     * Resolve effective required hours for a normalized course + optional campus.
     * Precedence: (program + campus) -> (program only) -> global -> fallback.
     */
    public static function resolveForScope(?string $course, ?string $campus = null): array
    {
        $global = self::getGlobal();

        if (!Schema::hasTable('ojt_hour_settings') || !$course) {
            return $global;
        }

        $normCourse = CourseNormalizer::normalize($course) ?: trim($course);
        $courseAliases = CourseNormalizer::getAliases($normCourse);
        $campusAliases = self::campusAliases($campus);

        $candidates = OjtHourSetting::with('updatedBy:id,name')
            ->where('scope', 'program')
            ->whereIn('course', array_unique(array_merge([$normCourse], $courseAliases)))
            ->get();

        if (!empty($campusAliases)) {
            $campusLower = array_map('strtolower', $campusAliases);
            $exact = $candidates->first(function ($c) use ($campusLower) {
                return $c->campus !== null && in_array(strtolower(trim($c->campus)), $campusLower, true);
            });
            if ($exact) {
                return self::formatSetting($exact, 'program_campus_override');
            }
        }

        $programWide = $candidates->first(fn ($c) => $c->campus === null || trim($c->campus) === '');
        if ($programWide) {
            return self::formatSetting($programWide, 'program_override');
        }

        return $global;
    }

    /**
     * Resolve effective required hours for a specific student user.
     */
    public static function resolveForUser(?User $user): array
    {
        if (!$user) {
            return self::getGlobal();
        }
        $sp = $user->relationLoaded('studentProfile')
            ? $user->studentProfile
            : $user->studentProfile()->first();

        return self::resolveForScope($sp?->program, $sp?->campus);
    }

    /**
     * Compute effective split hours for a student after subtracting approved pull-out accredited hours.
     * Deducts accredited hours from the company share first, then coordinator share if needed.
     *
     * @return array{company_required_hours:int,supervisor_required_hours:int,required_hours:int,curriculum_target:int,accredited_hours:float}
     */
    public static function computeEffectiveSplitForTarget(int $compTarget, int $supTarget, float $accreditedHours): array
    {
        $totalTarget = max(0, $compTarget + $supTarget);
        $acc = max(0.0, round($accreditedHours, 2));

        $compAfter = max(0.0, $compTarget - $acc);
        $leftoverAcc = max(0.0, $acc - $compTarget);
        $supAfter = max(0.0, $supTarget - $leftoverAcc);

        $compInt = (int) round($compAfter);
        $supInt = (int) round($supAfter);
        $totalInt = max(0, $compInt + $supInt);

        return [
            'company_required_hours'    => $compInt,
            'supervisor_required_hours' => $supInt,
            'required_hours'            => $totalInt,
            'curriculum_target'         => $totalTarget,
            'accredited_hours'          => $acc,
        ];
    }

    /**
     * Format a setting row for API responses.
     */
    public static function formatSetting(OjtHourSetting $row, ?string $source = null): array
    {
        $row->loadMissing('updatedBy:id,name');
        return [
            'id'                        => $row->id,
            'scope'                     => $row->scope,
            'course'                    => $row->course,
            'campus'                    => $row->campus,
            'company_required_hours'    => (int) $row->company_required_hours,
            'supervisor_required_hours' => (int) $row->supervisor_required_hours,
            'total_required_hours'      => (int) $row->total_required_hours,
            'source'                    => $source ?? ($row->scope === 'global' ? 'global' : ($row->campus ? 'program_campus_override' : 'program_override')),
            'updated_by'                => $row->updatedBy?->name,
            'updated_at'                => $row->updated_at?->toIso8601String(),
            'updated_at_fmt'            => $row->updated_at?->format('M d, Y h:i A'),
            'change_reason'             => $row->change_reason,
        ];
    }

    /**
     * List global default + all overrides + discovered programs for Admin portal.
     */
    public static function listForAdmin(): array
    {
        $global = self::getGlobal();

        $overrides = Schema::hasTable('ojt_hour_settings')
            ? OjtHourSetting::with('updatedBy:id,name')
                ->where('scope', 'program')
                ->orderBy('course')
                ->orderBy('campus')
                ->get()
                ->map(fn ($r) => self::formatSetting($r))
                ->values()
                ->all()
            : [];

        $programCampusPairs = [];
        if (Schema::hasTable('student_profiles')) {
            $rows = StudentProfile::whereNotNull('program')
                ->where('program', '!=', '')
                ->select('program', 'campus')
                ->distinct()
                ->get();
            foreach ($rows as $r) {
                $nc = CourseNormalizer::normalize($r->program) ?: trim($r->program);
                $np = self::normalizeCampus($r->campus);
                $key = strtolower($nc) . '|' . strtolower($np ?? '');
                $programCampusPairs[$key] = ['course' => $nc, 'campus' => $np];
            }
        }
        if (Schema::hasTable('supervisor_profiles')) {
            $rows = DB::table('supervisor_profiles')
                ->select('course', 'position', 'campus')
                ->get();
            foreach ($rows as $r) {
                $rawC = $r->course ?: $r->position;
                if (!$rawC) {
                    continue;
                }
                $nc = CourseNormalizer::normalize($rawC) ?: trim($rawC);
                $np = self::normalizeCampus($r->campus);
                $key = strtolower($nc) . '|' . strtolower($np ?? '');
                $programCampusPairs[$key] = ['course' => $nc, 'campus' => $np];
            }
        }
        ksort($programCampusPairs);

        return [
            'global'    => $global,
            'overrides' => $overrides,
            'scopes'    => array_values($programCampusPairs),
        ];
    }

    /**
     * Find an exact override row matching (course, campus).
     */
    public static function findExactOverride(string $course, ?string $campus): ?OjtHourSetting
    {
        $normCourse = CourseNormalizer::normalize($course) ?: trim($course);
        $courseAliases = CourseNormalizer::getAliases($normCourse);
        $campusAliases = self::campusAliases($campus);

        $rows = OjtHourSetting::where('scope', 'program')
            ->whereIn('course', array_unique(array_merge([$normCourse], $courseAliases)))
            ->get();

        if (!empty($campusAliases)) {
            $lower = array_map('strtolower', $campusAliases);
            return $rows->first(fn ($r) => $r->campus !== null && in_array(strtolower(trim($r->campus)), $lower, true));
        }

        return $rows->first(fn ($r) => $r->campus === null || trim($r->campus) === '');
    }

    /**
     * Query active non-alumni students matching a scope (excluding students covered by a more
     * specific override when editing global or program-wide settings).
     *
     * @return array{records: Collection, excluded_alumni_count: int, excluded_override_count: int}
     */
    private static function collectAffectedRecords(string $scope, ?string $course, ?string $campus): array
    {
        $hasGradTable = Schema::hasTable('graduate_profiles');
        $normCourse = $course ? (CourseNormalizer::normalize($course) ?: trim($course)) : null;
        $courseAliases = $normCourse ? CourseNormalizer::getAliases($normCourse) : [];
        $campusAliases = self::campusAliases($campus);

        $allOverrides = Schema::hasTable('ojt_hour_settings')
            ? OjtHourSetting::where('scope', 'program')->get()
            : collect();

        $baseUsers = User::where('role', 'student')
            ->when($hasGradTable, fn ($q) => $q->whereDoesntHave('graduateProfile'))
            ->with(['studentProfile', 'ojtRecord'])
            ->get();

        $scopedUsers = $baseUsers->filter(function (User $u) use ($scope, $courseAliases, $campusAliases) {
            if ($scope === 'global') {
                return true;
            }
            $sp = $u->studentProfile;
            if (!$sp || !$sp->program) {
                return false;
            }
            if (!in_array($sp->program, $courseAliases, true)) {
                $normP = CourseNormalizer::normalize($sp->program);
                $normAliases = array_map(fn ($a) => CourseNormalizer::normalize($a) ?: $a, $courseAliases);
                if (!$normP || !in_array($normP, $normAliases, true)) {
                    return false;
                }
            }
            if (!empty($campusAliases)) {
                $spCampusLower = strtolower(trim((string) ($sp->campus ?? '')));
                $allowedLower = array_map('strtolower', $campusAliases);
                if (!in_array($spCampusLower, $allowedLower, true)) {
                    return false;
                }
            }
            return true;
        });

        // Count alumni/graduated students excluded in this scope
        $excludedAlumniCount = User::where(function ($q) use ($hasGradTable) {
                $q->where('role', 'graduate');
                if ($hasGradTable) {
                    $q->orWhereHas('graduateProfile');
                }
                $q->orWhereHas('studentProfile', function ($sp) {
                    $sp->whereRaw('LOWER(COALESCE(status, ?)) = ?', ['', 'alumni'])
                       ->orWhereRaw('LOWER(COALESCE(year_level, ?)) LIKE ?', ['', '%graduat%']);
                });
            })
            ->whereHas('ojtRecord')
            ->when($scope === 'program' && !empty($courseAliases), function ($q) use ($courseAliases, $campusAliases, $hasGradTable) {
                $q->where(function ($sub) use ($courseAliases, $campusAliases, $hasGradTable) {
                    $sub->whereHas('studentProfile', function ($sp) use ($courseAliases, $campusAliases) {
                        $sp->whereIn('program', $courseAliases);
                        if (!empty($campusAliases)) {
                            $sp->whereIn('campus', $campusAliases);
                        }
                    });
                    if ($hasGradTable) {
                        $sub->orWhereHas('graduateProfile', function ($gp) use ($courseAliases, $campusAliases) {
                            $gp->whereIn('course', $courseAliases);
                            if (!empty($campusAliases)) {
                                $gp->whereIn('campus', $campusAliases);
                            }
                        });
                    }
                });
            })
            ->count();

        $excludedOverrideCount = 0;
        $records = collect();

        foreach ($scopedUsers as $user) {
            $sp = $user->studentProfile;
            $statusLower = strtolower((string) ($sp?->status ?? ''));
            $yearLower = strtolower((string) ($sp?->year_level ?? ''));
            if ($statusLower === 'alumni' || str_contains($yearLower, 'graduat')) {
                continue;
            }

            $record = $user->ojtRecord;
            if (!$record || in_array($record->status, ['withdrawn_emergency'], true)) {
                continue;
            }

            // Skip students governed by a more specific override
            $uNormCourse = $sp?->program ? (CourseNormalizer::normalize($sp->program) ?: trim($sp->program)) : null;
            $uCampusAliases = array_map('strtolower', self::campusAliases($sp?->campus));

            $hasCampusOverride = $uNormCourse && $allOverrides->contains(function ($o) use ($uNormCourse, $uCampusAliases) {
                $oCourse = CourseNormalizer::normalize($o->course) ?: trim((string) $o->course);
                return $oCourse === $uNormCourse
                    && $o->campus !== null
                    && in_array(strtolower(trim($o->campus)), $uCampusAliases, true);
            });
            $hasProgramOverride = $uNormCourse && $allOverrides->contains(function ($o) use ($uNormCourse) {
                $oCourse = CourseNormalizer::normalize($o->course) ?: trim((string) $o->course);
                return $oCourse === $uNormCourse && ($o->campus === null || trim($o->campus) === '');
            });

            if ($scope === 'global' && ($hasCampusOverride || $hasProgramOverride)) {
                $excludedOverrideCount++;
                continue;
            }
            if ($scope === 'program' && empty($campusAliases) && $hasCampusOverride) {
                $excludedOverrideCount++;
                continue;
            }

            $records->push(['user' => $user, 'record' => $record]);
        }

        return [
            'records'                 => $records,
            'excluded_alumni_count'   => $excludedAlumniCount,
            'excluded_override_count' => $excludedOverrideCount,
        ];
    }

    /**
     * Find open OJT postings in scope whose stated hour duration is shorter than $newTotalHours.
     */
    private static function findConflictingPostings(string $scope, ?string $course, ?string $campus, int $newTotalHours): array
    {
        if (!Schema::hasTable('ojt_postings')) {
            return [];
        }
        $normCourse = $course ? (CourseNormalizer::normalize($course) ?: trim($course)) : null;
        $courseAliases = $normCourse ? array_map('strtolower', CourseNormalizer::getAliases($normCourse)) : [];

        $postings = OjtPosting::where('status', 'open')->get();
        $conflicts = [];
        foreach ($postings as $p) {
            $hrs = PlacementEligibilityService::parsePostingHours($p->duration, self::getGlobal()['total_required_hours']);
            if ($hrs >= $newTotalHours) {
                continue;
            }
            if ($scope === 'program' && !empty($courseAliases)) {
                $prefs = is_array($p->preferred_courses) ? $p->preferred_courses : [];
                if (!empty($prefs)) {
                    $prefNorm = array_map(fn ($c) => strtolower(CourseNormalizer::normalize((string) $c) ?: trim((string) $c)), $prefs);
                    if (!array_intersect($courseAliases, $prefNorm)) {
                        continue;
                    }
                }
            }
            $conflicts[] = [
                'id'           => $p->id,
                'title'        => $p->title,
                'company_name' => $p->company_name,
                'duration'     => $p->duration ?: ($hrs . ' hours'),
                'parsed_hours' => $hrs,
            ];
        }
        return $conflicts;
    }

    /**
     * Dry-run preview showing exact impact before saving & applying a new OJT hour target.
     */
    public static function previewImpact(
        string $scope,
        ?string $course,
        ?string $campus,
        int $companyHours,
        int $supervisorHours,
        bool $applyToExisting = true
    ): array {
        $totalHours = $companyHours + $supervisorHours;
        $normCourse = $scope === 'program' && $course ? (CourseNormalizer::normalize($course) ?: trim($course)) : null;
        $normCampus = $scope === 'program' ? self::normalizeCampus($campus) : null;

        $collected = self::collectAffectedRecords($scope, $normCourse, $normCampus);
        $records = $collected['records'];

        $newlyEligible = 0;
        $overCap = 0;
        $hasPullOuts = Schema::hasTable('ojt_pull_out_requests');

        foreach ($records as $item) {
            /** @var User $u */
            $u = $item['user'];
            /** @var OjtRecord $rec */
            $rec = $item['record'];

            $accredited = $hasPullOuts
                ? (float) OjtPullOutRequest::where('student_user_id', $u->id)->where('status', 'approved')->sum('credited_hours')
                : 0.0;
            $split = self::computeEffectiveSplitForTarget($companyHours, $supervisorHours, $accredited);

            $compLogged = (float) ($rec->company_hours ?? $rec->completed_hours ?? 0);
            $supLogged = (float) ($rec->supervisor_hours ?? 0);
            $recordLogged = (float) ($rec->completed_hours ?? 0);
            $oldReq = (int) ($rec->required_hours ?? self::FALLBACK_TOTAL_HOURS);
            $oldScopeTarget = self::resolveForUser($u)['total_required_hours'];

            if ($compLogged > $split['company_required_hours'] || $supLogged > $split['supervisor_required_hours']) {
                $overCap++;
            }

            // Standard rows (startOjt / OjtScheduleService / saveAndApply) store net remaining hours
            // (target - accredited). Only legacy full-target rows (required_hours >= old target) need accredited added.
            $oldIsFullTarget = $accredited > 0 && $oldReq > 0 && $oldReq >= $oldScopeTarget;
            $wasMet = $oldIsFullTarget
                ? (($recordLogged + $accredited) >= $oldReq)
                : ($oldReq > 0 && $recordLogged >= $oldReq);
            $nowMet = ($recordLogged >= $split['required_hours']);
            if (!$wasMet && $nowMet) {
                $newlyEligible++;
            }
        }

        $conflicts = self::findConflictingPostings($scope, $normCourse, $normCampus, $totalHours);

        return [
            'scope'                      => $scope,
            'course'                     => $normCourse,
            'campus'                     => $normCampus,
            'company_required_hours'     => $companyHours,
            'supervisor_required_hours'  => $supervisorHours,
            'total_required_hours'       => $totalHours,
            'apply_to_existing'          => $applyToExisting,
            'affected_active_records'    => $applyToExisting ? $records->count() : 0,
            'newly_eligible_count'       => $applyToExisting ? $newlyEligible : 0,
            'over_cap_count'             => $applyToExisting ? $overCap : 0,
            'excluded_alumni_count'      => $collected['excluded_alumni_count'],
            'excluded_override_count'    => $collected['excluded_override_count'],
            'conflicting_postings_count' => count($conflicts),
            'conflicting_postings'       => array_slice($conflicts, 0, 10),
        ];
    }

    /**
     * Save setting and optionally update all scoped active non-alumni ojt_records atomically.
     * - Preserves true logged hours (company_hours, supervisor_hours, completed_hours) if over cap.
     * - Keeps ojt_records.status as 'active' (never auto-completes; promotion eligibility updates dynamically).
     * - Never touches alumni records or pull-out / emergency historical snapshots.
     */
    public static function saveAndApply(
        User $actor,
        string $scope,
        ?string $course,
        ?string $campus,
        int $companyHours,
        int $supervisorHours,
        string $changeReason,
        bool $applyToExisting = true
    ): array {
        $totalHours = $companyHours + $supervisorHours;
        $normCourse = $scope === 'program' && $course ? (CourseNormalizer::normalize($course) ?: trim($course)) : null;
        $normCampus = $scope === 'program' ? self::normalizeCampus($campus) : null;
        $scopeKey = self::makeScopeKey($scope, $normCourse, $normCampus);
        $hasScopeKey = Schema::hasColumn('ojt_hour_settings', 'scope_key');

        $attempt = function () use ($actor, $scope, $scopeKey, $hasScopeKey, $normCourse, $normCampus, $companyHours, $supervisorHours, $totalHours, $changeReason, $applyToExisting) {
            return DB::transaction(function () use ($actor, $scope, $scopeKey, $hasScopeKey, $normCourse, $normCampus, $companyHours, $supervisorHours, $totalHours, $changeReason, $applyToExisting) {
                if ($hasScopeKey) {
                    $existing = OjtHourSetting::where('scope_key', $scopeKey)->lockForUpdate()->first();
                } elseif ($scope === 'global') {
                    $existing = OjtHourSetting::where('scope', 'global')->orderByDesc('id')->lockForUpdate()->first();
                } else {
                    $existing = self::findExactOverride($normCourse, $normCampus);
                }

                $attrs = [
                    'scope'                     => $scope,
                    'course'                    => $normCourse,
                    'campus'                    => $normCampus,
                    'company_required_hours'    => $companyHours,
                    'supervisor_required_hours' => $supervisorHours,
                    'total_required_hours'      => $totalHours,
                    'updated_by_user_id'        => $actor->id,
                    'change_reason'             => trim($changeReason),
                ];
                if ($hasScopeKey) {
                    $attrs['scope_key'] = $scopeKey;
                }

                if ($existing) {
                    $existing->update($attrs);
                    $setting = $existing->fresh('updatedBy:id,name');
                } else {
                    $setting = OjtHourSetting::create($attrs);
                    $setting->load('updatedBy:id,name');
                }

                $updatedCount = 0;
                $hasPullOuts = Schema::hasTable('ojt_pull_out_requests');
                $hasNotifs = Schema::hasTable('app_notifications');

                if ($applyToExisting) {
                    $collected = self::collectAffectedRecords($scope, $normCourse, $normCampus);
                    foreach ($collected['records'] as $item) {
                        /** @var User $student */
                        $student = $item['user'];
                        /** @var OjtRecord $rec */
                        $rec = OjtRecord::where('id', $item['record']->id)->lockForUpdate()->first();
                        if (!$rec) {
                            continue;
                        }

                        $oldTotal = (int) ($rec->required_hours ?? self::FALLBACK_TOTAL_HOURS);
                        $accredited = $hasPullOuts
                            ? (float) OjtPullOutRequest::where('student_user_id', $student->id)->where('status', 'approved')->sum('credited_hours')
                            : 0.0;
                        $split = self::computeEffectiveSplitForTarget($companyHours, $supervisorHours, $accredited);

                        // Update ONLY the target columns — keep true logged hours & status completely intact!
                        $rec->required_hours = $split['required_hours'];
                        $rec->company_required_hours = $split['company_required_hours'];
                        $rec->supervisor_required_hours = $split['supervisor_required_hours'];
                        $rec->save();

                        $updatedCount++;

                        if ($hasNotifs && $oldTotal !== $split['required_hours']) {
                            $scopeLabel = $scope === 'global'
                                ? 'university-wide OJT requirement'
                                : trim(($normCourse ?? '') . ($normCampus ? " ({$normCampus})" : '')) . ' OJT requirement';
                            AppNotification::send(
                                $student->id,
                                'ojt_required_hours_updated',
                                'Required OJT Hours Updated',
                                "Your {$scopeLabel} changed from {$oldTotal}h to {$split['required_hours']}h ({$split['company_required_hours']}h company + {$split['supervisor_required_hours']}h coordinator). Reason: {$changeReason}",
                                [
                                    'old_required_hours'        => $oldTotal,
                                    'required_hours'            => $split['required_hours'],
                                    'company_required_hours'    => $split['company_required_hours'],
                                    'supervisor_required_hours' => $split['supervisor_required_hours'],
                                    'route'                     => '#/ojt-tracker',
                                ]
                            );
                        }
                    }
                }

                return [
                    'setting'         => self::formatSetting($setting),
                    'updated_records' => $updatedCount,
                ];
            });
        };

        $maxAttempts = 6;
        for ($i = 1; $i <= $maxAttempts; $i++) {
            try {
                return $attempt();
            } catch (\Illuminate\Database\QueryException $e) {
                $sqlState = (string) ($e->errorInfo[0] ?? $e->getCode());
                $driverCode = (int) ($e->errorInfo[1] ?? 0);
                $retryable = in_array($sqlState, ['23000', '23505', '40001'], true)
                    || in_array($driverCode, [1062, 1213, 1205], true);
                if ($retryable && $i < $maxAttempts) {
                    usleep(random_int(15000, 45000) * $i);
                    continue;
                }
                throw $e;
            }
        }
        throw new \RuntimeException('Failed to save OJT hour settings after concurrent retries.');
    }

    /**
     * Delete a program/campus override and re-apply the inherited parent target to scoped active records.
     */
    public static function resetOverride(User $actor, OjtHourSetting $override, ?string $reason = null): array
    {
        if ($override->scope !== 'program') {
            throw new \InvalidArgumentException('Only program overrides can be reset.');
        }

        return DB::transaction(function () use ($actor, $override, $reason) {
            $course = $override->course;
            $campus = $override->campus;
            $override->delete();

            // Re-resolve inherited hours (either program-wide override or global default)
            $inherited = self::resolveForScope($course, $campus);
            $sourceLabel = ($inherited['source'] ?? 'global') === 'program_override'
                ? 'program-wide override'
                : 'global default';
            $effectiveReason = ($reason !== null && trim($reason) !== '')
                ? trim($reason)
                : "Override removed; reverted to {$sourceLabel} ({$inherited['total_required_hours']}h).";
            $collected = self::collectAffectedRecords('program', $course, $campus);
            $updatedCount = 0;
            $hasPullOuts = Schema::hasTable('ojt_pull_out_requests');
            $hasNotifs = Schema::hasTable('app_notifications');

            foreach ($collected['records'] as $item) {
                $student = $item['user'];
                $rec = OjtRecord::where('id', $item['record']->id)->lockForUpdate()->first();
                if (!$rec) {
                    continue;
                }
                $oldTotal = (int) ($rec->required_hours ?? self::FALLBACK_TOTAL_HOURS);
                $accredited = $hasPullOuts
                    ? (float) OjtPullOutRequest::where('student_user_id', $student->id)->where('status', 'approved')->sum('credited_hours')
                    : 0.0;
                $split = self::computeEffectiveSplitForTarget(
                    $inherited['company_required_hours'],
                    $inherited['supervisor_required_hours'],
                    $accredited
                );
                $rec->required_hours = $split['required_hours'];
                $rec->company_required_hours = $split['company_required_hours'];
                $rec->supervisor_required_hours = $split['supervisor_required_hours'];
                $rec->save();
                $updatedCount++;

                if ($hasNotifs && $oldTotal !== $split['required_hours']) {
                    AppNotification::send(
                        $student->id,
                        'ojt_required_hours_updated',
                        'Required OJT Hours Updated',
                        "Your OJT requirement reverted from {$oldTotal}h to {$split['required_hours']}h ({$split['company_required_hours']}h company + {$split['supervisor_required_hours']}h coordinator, inherited from {$sourceLabel}). Reason: {$effectiveReason}",
                        [
                            'old_required_hours' => $oldTotal,
                            'required_hours'     => $split['required_hours'],
                            'route'              => '#/ojt-tracker',
                        ]
                    );
                }
            }

            return [
                'inherited'       => $inherited,
                'source_label'    => $sourceLabel,
                'updated_records' => $updatedCount,
            ];
        });
    }
}
