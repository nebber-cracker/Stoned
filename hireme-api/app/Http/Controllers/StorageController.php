<?php

namespace App\Http\Controllers;

use App\Models\CompanyProfile;
use App\Models\JobApplication;
use App\Models\OjtEmergencyRequest;
use App\Models\OjtPullOutRequest;
use App\Models\StoredFile;
use App\Models\StudentOjtInterest;
use App\Models\TimeLog;
use App\Models\User;
use App\Services\CourseNormalizer;
use App\Services\OjtHourSettingsService;
use App\Services\PersistentFileService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class StorageController extends Controller
{
    /**
     * Explicitly public asset prefixes (avatars, logos, portfolio thumbnails, public certificates).
     * Everything else requires authentication and strict ownership/role authorization.
     */
    private const PUBLIC_PREFIXES = [
        'student-avatars/',
        'supervisor-avatars/',
        'admin-avatars/',
        'jobseeker-avatars/',
        'company-logos/',
        'project-thumbnails/',
        'achievement-certificates/',
    ];

    /**
     * Serve storage files from local disk or restore from PostgreSQL/MySQL stored_files
     * when ephemeral container storage has been wiped (e.g. Render redeploys).
     */
    public function serve(Request $request, string $path)
    {
        $cleanPath = PersistentFileService::normalizePath($path);
        if (!$cleanPath) {
            abort(404);
        }

        $isPublic = $this->isPublicAsset($cleanPath);
        if (!$isPublic) {
            $user = $request->user('sanctum');
            if (!$user) {
                abort(401, 'Authentication required to access this document.');
            }
            if (!$this->canAccessPrivateFile($user, $cleanPath)) {
                abort(403, 'You are not authorized to access this document.');
            }
        }

        $cacheControl = $isPublic ? 'public, max-age=86400' : 'private, no-store';

        $disk = Storage::disk('public');
        if ($disk->exists($cleanPath)) {
            $fullPath = $disk->path($cleanPath);
            if (is_file($fullPath)) {
                $response = response()->file($fullPath, [
                    'X-Content-Type-Options' => 'nosniff',
                ]);
                if ($isPublic) {
                    $response->setPublic()->setMaxAge(86400);
                } else {
                    $response->setPrivate();
                    $response->headers->set('Cache-Control', 'private, no-store');
                }
                return $response;
            }
        }

        $record = StoredFile::where('path', $cleanPath)->first();
        if (!$record) {
            abort(404);
        }

        $binary = base64_decode($record->contents_base64, true);
        if ($binary === false) {
            abort(404);
        }

        // Warm local disk cache for subsequent requests
        try {
            $disk->put($cleanPath, $binary);
        } catch (\Throwable) {
            // Ignore disk cache write errors
        }

        return response($binary, 200, [
            'Content-Type'           => $record->mime_type ?: 'application/octet-stream',
            'Content-Length'         => (string) strlen($binary),
            'Cache-Control'          => $cacheControl,
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function isPublicAsset(string $cleanPath): bool
    {
        foreach (self::PUBLIC_PREFIXES as $prefix) {
            if (str_starts_with($cleanPath, $prefix)) {
                return true;
            }
        }
        return false;
    }

    private function supervisorOwnsStudent(User $supervisor, ?User $student): bool
    {
        if ($supervisor->role !== 'supervisor' || !$student) {
            return false;
        }
        $supProfile = $supervisor->supervisorProfile;
        $course = $supProfile?->getAssignedCourse();
        if (!$course) {
            return false;
        }
        $sp = $student->studentProfile;
        $aliases = CourseNormalizer::getAliases($course);
        if (!in_array($sp?->program, $aliases, true)) {
            return false;
        }
        $supCampus = OjtHourSettingsService::normalizeCampus($supProfile?->campus);
        if ($supCampus) {
            $campusAliases = array_map('strtolower', OjtHourSettingsService::campusAliases($supCampus));
            $stuCampus = strtolower(trim((string) ($sp?->campus ?? '')));
            if ($stuCampus === '' || !in_array($stuCampus, $campusAliases, true)) {
                return false;
            }
        }
        return true;
    }

    private function companyOwnsStudentPlacement(int $companyUserId, ?int $studentUserId, ?int $ojtRecordId = null): bool
    {
        if (!$studentUserId) {
            return false;
        }
        return StudentOjtInterest::where('student_user_id', $studentUserId)
            ->whereIn('status', ['endorsed', 'interview_scheduled', 'company_accepted', 'ojt_confirmed', 'ojt_started', 'accepted', 'on_leave', 'stoppage_requested', 'pull_out_requested', 'completed', 'withdrawn_emergency'])
            ->whereHas('posting', fn ($q) => $q->where('company_user_id', $companyUserId))
            ->exists();
    }

    private function canAccessPrivateFile(User $user, string $cleanPath): bool
    {
        if ($user->role === 'admin') {
            return true;
        }

        // 1. Company MOA documents
        if (str_starts_with($cleanPath, 'moa_documents/') || str_starts_with($cleanPath, 'moa-documents/')) {
            if (in_array($user->role, ['cier', 'supervisor'], true)) {
                return true;
            }
            if ($user->role === 'company') {
                return CompanyProfile::where('user_id', $user->id)
                    ->where('moa_file_path', $cleanPath)
                    ->exists();
            }
            return false;
        }

        // 2. OJT Pull-Out letters
        if (str_starts_with($cleanPath, 'pull_out_letters/')) {
            $po = OjtPullOutRequest::with('student.studentProfile')
                ->where('student_letter_path', $cleanPath)
                ->first();
            if (!$po) {
                return false;
            }
            if ($po->student_user_id === $user->id) {
                return true;
            }
            return $this->supervisorOwnsStudent($user, $po->student);
        }

        // 3. Emergency / Medical / Fit-to-Work documents
        if (str_starts_with($cleanPath, 'ojt_emergencies/')) {
            $em = OjtEmergencyRequest::with(['student.studentProfile', 'ojtInterest.posting'])
                ->where(function ($q) use ($cleanPath) {
                    $q->where('supporting_document_path', $cleanPath)
                      ->orWhere('fit_to_work_document_path', $cleanPath);
                })
                ->first();
            if (!$em) {
                return false;
            }
            if ($em->student_user_id === $user->id) {
                return true;
            }
            if ($user->role === 'company' && (int) ($em->ojtInterest?->posting?->company_user_id ?? 0) === $user->id) {
                return true;
            }
            return $this->supervisorOwnsStudent($user, $em->student);
        }

        // 4. Endorsement letters
        if (str_starts_with($cleanPath, 'endorsement-letters/')) {
            $interest = StudentOjtInterest::with(['student.studentProfile', 'posting'])
                ->where('endorsement_letter', $cleanPath)
                ->first();
            if (!$interest) {
                return false;
            }
            if ($interest->student_user_id === $user->id) {
                return true;
            }
            if ($user->role === 'company' && (int) ($interest->posting?->company_user_id ?? 0) === $user->id) {
                return true;
            }
            return $this->supervisorOwnsStudent($user, $interest->student);
        }

        // 5. Attendance proof images
        if (str_starts_with($cleanPath, 'attendance_proofs/')) {
            $log = TimeLog::with('user.studentProfile')
                ->where('proof_image_path', $cleanPath)
                ->first();
            if (!$log) {
                return false;
            }
            if ($log->user_id === $user->id) {
                return true;
            }
            if ($user->role === 'company' && $this->companyOwnsStudentPlacement($user->id, $log->user_id, $log->ojt_record_id)) {
                return true;
            }
            return $this->supervisorOwnsStudent($user, $log->user);
        }

        // 6. Custom uploaded resumes
        if (str_starts_with($cleanPath, 'resumes/')) {
            $storageUrl = '/storage/' . $cleanPath;
            $apps = JobApplication::with(['applicant.studentProfile', 'jobListing'])
                ->where(function ($q) use ($cleanPath, $storageUrl) {
                    $q->where('custom_resume_url', $storageUrl)
                      ->orWhere('custom_resume_url', $cleanPath)
                      ->orWhere('custom_resume_url', 'like', '%' . $storageUrl);
                })
                ->get();
            foreach ($apps as $app) {
                if ((int) $app->applicant_user_id === $user->id) {
                    return true;
                }
                if ($user->role === 'company' && (int) ($app->jobListing?->company_user_id ?? 0) === $user->id) {
                    return true;
                }
                if ($this->supervisorOwnsStudent($user, $app->applicant)) {
                    return true;
                }
            }
            return false;
        }

        // 7. Job onboarding documents (stored inside onboarding_checklist JSON; match basename for JSON-escaped slashes)
        if (str_starts_with($cleanPath, 'onboarding-documents/')) {
            $needle = basename($cleanPath);
            $apps = JobApplication::with('jobListing')
                ->where('onboarding_checklist', 'like', '%' . $needle . '%')
                ->get();
            foreach ($apps as $app) {
                $checklist = is_array($app->onboarding_checklist) ? $app->onboarding_checklist : [];
                $matched = false;
                foreach ($checklist as $doc) {
                    if (is_array($doc) && (($doc['file_path'] ?? '') === $cleanPath || ($doc['file_url'] ?? '') === '/storage/' . $cleanPath)) {
                        $matched = true;
                        break;
                    }
                }
                if (!$matched) {
                    continue;
                }
                if ((int) $app->applicant_user_id === $user->id) {
                    return true;
                }
                if ($user->role === 'company' && (int) ($app->jobListing?->company_user_id ?? 0) === $user->id) {
                    return true;
                }
            }
            return false;
        }

        // Default-deny any unrecognized prefix for non-admin users
        return false;
    }
}
