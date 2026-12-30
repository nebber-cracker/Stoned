<?php

namespace App\Http\Controllers;

use App\Models\OjtHourSetting;
use App\Services\CourseNormalizer;
use App\Services\OjtHourSettingsService;
use Illuminate\Http\Request;

class OjtHourSettingController extends Controller
{
    private function validateHoursPayload(Request $request, bool $requireReason = true): array
    {
        $rules = [
            'company_required_hours'    => ['required', 'integer', 'min:1', 'max:2000'],
            'supervisor_required_hours' => ['required', 'integer', 'min:0', 'max:1000'],
            'apply_to_existing'         => ['nullable', 'boolean'],
            'change_reason'             => $requireReason ? ['required', 'string', 'min:5', 'max:500'] : ['nullable', 'string', 'max:500'],
        ];

        $data = $request->validate($rules);
        $total = (int) $data['company_required_hours'] + (int) $data['supervisor_required_hours'];
        if ($total < 1 || $total > 2000) {
            abort(response()->json([
                'success' => false,
                'message' => 'Total required hours (company + coordinator) must be between 1 and 2,000 hours.',
            ], 422));
        }

        $data['apply_to_existing'] = array_key_exists('apply_to_existing', $data)
            ? (bool) $data['apply_to_existing']
            : true;

        return $data;
    }

    private function resolveSupervisorScopeOrFail(Request $request): array
    {
        $user = $request->user();
        if (!$user || $user->role !== 'supervisor') {
            abort(response()->json(['success' => false, 'message' => 'Unauthorized: OJT Coordinator access required.'], 403));
        }
        $sp = $user->supervisorProfile;
        $course = $sp?->getAssignedCourse();
        $campus = OjtHourSettingsService::normalizeCampus($sp?->campus);
        if (!$course || !$campus) {
            abort(response()->json([
                'success' => false,
                'message' => 'Your coordinator profile must have both an assigned program and campus to customize OJT hours.',
            ], 422));
        }
        return [
            'course' => CourseNormalizer::normalize($course) ?: trim($course),
            'campus' => $campus,
        ];
    }

    // ── ADMIN ENDPOINTS ──────────────────────────────────────────────────────

    public function adminIndex(Request $request)
    {
        if ($request->user()->role !== 'admin') {
            return response()->json(['success' => false, 'message' => 'Admin access required.'], 403);
        }

        return response()->json([
            'success' => true,
            'data'    => OjtHourSettingsService::listForAdmin(),
        ]);
    }

    public function adminPreview(Request $request)
    {
        if ($request->user()->role !== 'admin') {
            return response()->json(['success' => false, 'message' => 'Admin access required.'], 403);
        }

        $data = $this->validateHoursPayload($request, requireReason: false);
        $rawScope = strtolower(trim((string) $request->input('scope', 'global')));
        if (!in_array($rawScope, ['global', 'program'], true)) {
            return response()->json(['success' => false, 'message' => 'Scope must be either "global" or "program".'], 422);
        }
        $scope = $rawScope;
        $course = $scope === 'program' ? trim((string) $request->input('course', '')) : null;
        $campus = $scope === 'program' ? ($request->input('campus') ? trim((string) $request->input('campus')) : null) : null;

        if ($scope === 'program' && !$course) {
            return response()->json(['success' => false, 'message' => 'Please select a program for the override.'], 422);
        }
        if ($scope === 'program' && !OjtHourSettingsService::isValidProgram($course)) {
            return response()->json(['success' => false, 'message' => "Unrecognized program \"{$course}\". Please select a valid university program."], 422);
        }

        $preview = OjtHourSettingsService::previewImpact(
            $scope,
            $course,
            $campus,
            (int) $data['company_required_hours'],
            (int) $data['supervisor_required_hours'],
            $data['apply_to_existing']
        );

        return response()->json(['success' => true, 'data' => $preview]);
    }

    public function adminSave(Request $request)
    {
        if ($request->user()->role !== 'admin') {
            return response()->json(['success' => false, 'message' => 'Admin access required.'], 403);
        }

        $data = $this->validateHoursPayload($request, requireReason: true);
        $rawScope = strtolower(trim((string) $request->input('scope', 'global')));
        if (!in_array($rawScope, ['global', 'program'], true)) {
            return response()->json(['success' => false, 'message' => 'Scope must be either "global" or "program".'], 422);
        }
        $scope = $rawScope;
        $course = $scope === 'program' ? trim((string) $request->input('course', '')) : null;
        $campus = $scope === 'program' ? ($request->input('campus') ? trim((string) $request->input('campus')) : null) : null;

        if ($scope === 'program' && !$course) {
            return response()->json(['success' => false, 'message' => 'Please select a program for the override.'], 422);
        }
        if ($scope === 'program' && !OjtHourSettingsService::isValidProgram($course)) {
            return response()->json(['success' => false, 'message' => "Unrecognized program \"{$course}\". Please select a valid university program."], 422);
        }

        $result = OjtHourSettingsService::saveAndApply(
            $request->user(),
            $scope,
            $course,
            $campus,
            (int) $data['company_required_hours'],
            (int) $data['supervisor_required_hours'],
            $data['change_reason'],
            $data['apply_to_existing']
        );

        return response()->json([
            'success' => true,
            'message' => "OJT hours updated to {$result['setting']['total_required_hours']}h ({$result['setting']['company_required_hours']}h company + {$result['setting']['supervisor_required_hours']}h coordinator). Updated {$result['updated_records']} active student record(s).",
            'data'    => $result,
        ]);
    }

    public function adminReset(Request $request, $id)
    {
        if ($request->user()->role !== 'admin') {
            return response()->json(['success' => false, 'message' => 'Admin access required.'], 403);
        }

        $override = OjtHourSetting::where('scope', 'program')->findOrFail($id);
        $reasonInput = trim((string) $request->input('change_reason', ''));
        $result = OjtHourSettingsService::resetOverride($request->user(), $override, $reasonInput !== '' ? $reasonInput : null);

        return response()->json([
            'success' => true,
            'message' => "Override removed. Reverted {$result['updated_records']} active student record(s) to {$result['source_label']} ({$result['inherited']['total_required_hours']}h).",
            'data'    => $result,
        ]);
    }

    // ── SUPERVISOR / COORDINATOR ENDPOINTS (STRICTLY OWN PROGRAM + CAMPUS) ──

    public function supervisorShow(Request $request)
    {
        $scope = $this->resolveSupervisorScopeOrFail($request);
        $effective = OjtHourSettingsService::resolveForScope($scope['course'], $scope['campus']);
        $global = OjtHourSettingsService::getGlobal();
        $exactOverride = OjtHourSettingsService::findExactOverride($scope['course'], $scope['campus']);

        return response()->json([
            'success' => true,
            'data'    => [
                'course'        => $scope['course'],
                'campus'        => $scope['campus'],
                'effective'     => $effective,
                'global'        => $global,
                'has_override'  => $exactOverride !== null,
                'override_id'   => $exactOverride?->id,
            ],
        ]);
    }

    public function supervisorPreview(Request $request)
    {
        $scope = $this->resolveSupervisorScopeOrFail($request);
        // Coordinators can NEVER preview or modify global/other programs — always locked to their own scope!
        $data = $this->validateHoursPayload($request, requireReason: false);

        $preview = OjtHourSettingsService::previewImpact(
            'program',
            $scope['course'],
            $scope['campus'],
            (int) $data['company_required_hours'],
            (int) $data['supervisor_required_hours'],
            $data['apply_to_existing']
        );

        return response()->json(['success' => true, 'data' => $preview]);
    }

    public function supervisorSave(Request $request)
    {
        $scope = $this->resolveSupervisorScopeOrFail($request);
        $data = $this->validateHoursPayload($request, requireReason: true);

        // Strictly ignore any client-supplied scope/course/campus — always use authenticated coordinator's own scope!
        $result = OjtHourSettingsService::saveAndApply(
            $request->user(),
            'program',
            $scope['course'],
            $scope['campus'],
            (int) $data['company_required_hours'],
            (int) $data['supervisor_required_hours'],
            $data['change_reason'],
            $data['apply_to_existing']
        );

        return response()->json([
            'success' => true,
            'message' => "{$scope['course']} ({$scope['campus']}) OJT hours updated to {$result['setting']['total_required_hours']}h ({$result['setting']['company_required_hours']}h company + {$result['setting']['supervisor_required_hours']}h coordinator). Updated {$result['updated_records']} active student record(s).",
            'data'    => $result,
        ]);
    }

    public function supervisorReset(Request $request)
    {
        $scope = $this->resolveSupervisorScopeOrFail($request);
        $override = OjtHourSettingsService::findExactOverride($scope['course'], $scope['campus']);
        if (!$override) {
            return response()->json(['success' => false, 'message' => 'No custom override is currently active for your program and campus.'], 404);
        }

        $reasonInput = trim((string) $request->input('change_reason', ''));
        $result = OjtHourSettingsService::resetOverride($request->user(), $override, $reasonInput !== '' ? $reasonInput : null);

        return response()->json([
            'success' => true,
            'message' => "Reset {$scope['course']} ({$scope['campus']}) to inherited {$result['source_label']} ({$result['inherited']['total_required_hours']}h). Updated {$result['updated_records']} active student record(s).",
            'data'    => $result,
        ]);
    }

    // ── PUBLIC / SHARED READ FOR AUTHENTICATED PORTALS (COMPANY DEFAULTS) ──

    public function currentGlobal(Request $request)
    {
        return response()->json([
            'success' => true,
            'data'    => OjtHourSettingsService::getGlobal(),
        ]);
    }
}
