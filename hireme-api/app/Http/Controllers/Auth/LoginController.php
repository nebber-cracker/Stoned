<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Models\StudentOjtInterest;
use App\Models\OjtRecord;
use App\Mail\ResetPasswordMail;
use App\Services\AuthCookieService;
use App\Services\StudentIdHelper;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;

class LoginController extends Controller
{
    public function login(Request $request)
    {
        try {
            $data = $request->validate([
                'email'    => ['required', 'string'],
                'password' => ['required', 'string'],
            ]);

            $user = User::where('email', $data['email'])->first();

            if (! $user) {
                return response()->json(['message' => 'Invalid credentials'], 401);
            }

            if (empty($user->password)) {
                $providerName = ucfirst($user->provider ?: 'Google');
                return response()->json([
                    'success'  => false,
                    'code'     => 'AUTH_PROVIDER_NO_PASSWORD',
                    'provider' => $user->provider ?: 'google',
                    'message'  => "This account was registered using {$providerName}. Please sign in with {$providerName} or use 'Forgot Password' to set a password.",
                ], 401);
            }

            if (! Hash::check($data['password'], $user->password)) {
                return response()->json(['message' => 'Invalid credentials'], 401);
            }

            // Revoke all old tokens and issue a fresh one
            $user->tokens()->delete();
            $token = $user->createToken('auth_token')->plainTextToken;

            $user->load(['companyProfile', 'studentProfile', 'supervisorProfile', 'jobseekerProfile', 'graduateProfile']);

            if ($user->role === 'student') {
                $approvalStatus = $user->studentProfile?->approval_status ?? 'approved';
                if ($approvalStatus === 'pending') {
                    $user->tokens()->delete();
                    return response()->json([
                        'success' => false,
                        'code'    => 'ACCOUNT_PENDING_APPROVAL',
                        'message' => 'Your student account is currently pending verification and approval by your OJT Coordinator or Administrator. You will be able to log in once your account has been reviewed.',
                    ], 403);
                }

                if ($approvalStatus === 'rejected') {
                    $user->tokens()->delete();
                    $reason = $user->studentProfile?->rejection_reason;
                    return response()->json([
                        'success' => false,
                        'code'    => 'ACCOUNT_REJECTED',
                        'message' => 'Your student account registration was not approved.' . ($reason ? ' Reason: ' . $reason : ' Please reach out to your OJT department.'),
                    ], 403);
                }
            }

            if ($user->role === 'graduate') {
                $approvalStatus = $user->graduateProfile?->approval_status ?? 'approved';
                if ($approvalStatus === 'pending') {
                    $user->tokens()->delete();
                    return response()->json([
                        'success' => false,
                        'code'    => 'ACCOUNT_PENDING_APPROVAL',
                        'message' => 'Your alumni account is currently pending verification and approval by the Administrator or Alumni Relations Office. You will be able to log in once your graduation record has been verified.',
                    ], 403);
                }

                if ($approvalStatus === 'rejected') {
                    $user->tokens()->delete();
                    $reason = $user->graduateProfile?->rejection_reason;
                    return response()->json([
                        'success' => false,
                        'code'    => 'ACCOUNT_REJECTED',
                        'message' => 'Your alumni account registration was not approved.' . ($reason ? ' Reason: ' . $reason : ' Please contact the Alumni Relations Office or System Administrator.'),
                    ], 403);
                }
            }

            $isActiveOjt = false;
            if ($user->role === 'student') {
                $isActiveOjt = StudentOjtInterest::where('student_user_id', $user->id)
                    ->whereIn('status', ['accepted', 'ojt_confirmed', 'ojt_started'])
                    ->exists() || OjtRecord::where('user_id', $user->id)->whereIn('status', ['active', 'in_progress', 'ojt_started'])->exists();
            }

            return response()->json([
                'token' => $token,
                'user'  => [
                    'id'                   => $user->id,
                    'name'                 => $user->name,
                    'first_name'           => $user->first_name ?? null,
                    'middle_initial'       => $user->middle_initial ?? null,
                    'last_name'            => $user->last_name ?? null,
                    'email'                => $user->email,
                    'role'                 => $user->role,
                    'status'               => $isActiveOjt ? 'active_ojt' : ($user->studentProfile?->status ?? 'regular'),
                    'is_active_ojt'        => $isActiveOjt,
                    'must_change_password' => (bool) $user->must_change_password,
                    'has_password'         => !empty($user->password),
                    'provider'             => $user->provider,
                    'onboarding_completed' => $user->onboarding_completed,
                    'terms_accepted_at'    => $user->terms_accepted_at?->toIso8601String(),
                    'has_accepted_terms'   => !empty($user->terms_accepted_at),
                    'terms_version'        => $user->terms_version,
                    'company_profile'      => $user->companyProfile,
                    'student_profile'      => $user->studentProfile,
                    'jobseeker_profile'    => $user->jobseekerProfile,
                    'graduate_profile'     => $user->graduateProfile,
                ],
            ])->withCookie(AuthCookieService::make($token));
        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::error('Login error: ' . $e->getMessage(), ['trace' => $e->getTraceAsString()]);
            return response()->json(
                config('app.debug')
                    ? [
                        'message' => 'Server Error: ' . $e->getMessage(),
                        'error'   => $e->getMessage(),
                        'file'    => $e->getFile() . ':' . $e->getLine(),
                    ]
                    : [
                        'message' => 'Unable to process sign-in right now. Please try again.',
                    ],
                500
            );
        }
    }

    public function adminLogin(Request $request)
    {
        $data = $request->validate([
            'email'    => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $data['email'])->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Invalid credentials'], 401);
        }

        if (! in_array($user->role, ['admin', 'cier'], true)) {
            return response()->json(['message' => 'Access denied. Authorized personnel only.'], 403);
        }

        $user->tokens()->delete();
        $token = $user->createToken('admin_token')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user'  => [
                'id'    => $user->id,
                'name'  => $user->name,
                'email' => $user->email,
                'role'  => $user->role,
            ],
        ])->withCookie(AuthCookieService::make($token));
    }

    public function logout(Request $request)
    {
        if ($request->user() && $request->user()->currentAccessToken()) {
            $request->user()->currentAccessToken()->delete();
        }

        return response()->json(['message' => 'Logged out'])
            ->withCookie(AuthCookieService::forget());
    }

    public function me(Request $request)
    {
        $user = $request->user();
        $user->load(['companyProfile', 'studentProfile', 'supervisorProfile', 'jobseekerProfile', 'graduateProfile']);

        $isActiveOjt = false;
        if ($user->role === 'student') {
            $isActiveOjt = StudentOjtInterest::where('student_user_id', $user->id)
                ->whereIn('status', ['accepted', 'ojt_confirmed', 'ojt_started'])
                ->exists() || OjtRecord::where('user_id', $user->id)->whereIn('status', ['active', 'in_progress', 'ojt_started'])->exists();
        }

        $data = [
            'success' => true,
            'data'    => [
                'id'                   => $user->id,
                'name'                 => $user->name,
                'first_name'           => $user->first_name ?? null,
                'middle_initial'       => $user->middle_initial ?? null,
                'last_name'            => $user->last_name ?? null,
                'email'                => $user->email,
                'role'                 => $user->role,
                'status'               => $isActiveOjt ? 'active_ojt' : ($user->studentProfile?->status ?? 'regular'),
                'is_active_ojt'        => $isActiveOjt,
                'must_change_password' => (bool) $user->must_change_password,
                'has_password'         => !empty($user->password),
                'provider'             => $user->provider,
                'onboarding_completed' => $user->onboarding_completed,
                'terms_accepted_at'    => $user->terms_accepted_at?->toIso8601String(),
                'has_accepted_terms'   => !empty($user->terms_accepted_at),
                'terms_version'        => $user->terms_version,
                'avatar_url'           => \App\Services\PersistentFileService::resolveAccessibleUrl($user->avatar_url),
                'company_profile'      => $user->companyProfile,
                'student_profile'      => $user->studentProfile,
                'supervisor_profile'   => $user->supervisorProfile,
                'jobseeker_profile'    => $user->jobseekerProfile,
                'graduate_profile'     => $user->graduateProfile,
            ],
        ];

        return response()->json($data);
    }

    public const CURRENT_TERMS_VERSION = '1.0';

    /**
     * POST /api/auth/accept-terms
     * Record acceptance of the Terms of Service and Privacy Policy for the authenticated user.
     */
    public function acceptTerms(Request $request)
    {
        $user = $request->user();
        $validated = $request->validate([
            'version' => ['nullable', 'string', 'max:20', \Illuminate\Validation\Rule::in([self::CURRENT_TERMS_VERSION])],
        ]);
        $version = $validated['version'] ?? self::CURRENT_TERMS_VERSION;

        $user->update([
            'terms_accepted_at' => now(),
            'terms_version'     => $version,
            'terms_ip'          => $request->ip(),
        ]);

        return response()->json([
            'success' => true,
            'message' => 'Terms of Service and Privacy Policy accepted successfully.',
            'user'    => [
                'id'                 => $user->id,
                'terms_accepted_at'  => $user->terms_accepted_at->toIso8601String(),
                'has_accepted_terms' => true,
                'terms_version'      => $user->terms_version,
            ],
        ]);
    }

    /**
     * POST /api/auth/avatar
     * Universal profile photo / avatar upload for all authenticated users (students, alumni, companies, supervisors, admins).
     */
    public function uploadAvatar(Request $request)
    {
        $request->validate([
            'avatar' => ['required', 'file', 'image', 'mimes:jpeg,jpg,png,webp,gif', 'max:5120'],
        ]);

        $user = $request->user();

        // Delete previous uploaded avatar file if it was a local storage file
        if ($user->avatar_url && str_starts_with($user->avatar_url, '/storage/')) {
            \App\Services\PersistentFileService::delete($user->avatar_url);
        }

        $folder = match ($user->role) {
            'company'    => 'company-logos',
            'supervisor' => 'supervisor-avatars',
            'admin'      => 'admin-avatars',
            'jobseeker', 'graduate' => 'jobseeker-avatars',
            default      => 'student-avatars',
        };

        $path = \App\Services\PersistentFileService::storeUploadedFile($request->file('avatar'), $folder);
        $url  = '/storage/' . $path;

        $user->update(['avatar_url' => $url]);

        // If company user, synchronize logo_url on company profile as well
        if ($user->companyProfile) {
            $user->companyProfile->update(['logo_url' => $url]);
        }

        return response()->json([
            'success'    => true,
            'message'    => 'Profile photo updated successfully.',
            'avatar_url' => $url,
            'user'       => [
                'id'         => $user->id,
                'name'       => $user->name,
                'role'       => $user->role,
                'avatar_url' => $url,
            ],
        ]);
    }

    /* ── POST /api/auth/set-password ── (public, token-based) */
    public function setPassword(Request $request)
    {
        $data = $request->validate([
            'email'    => ['required', 'email'],
            'token'    => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $resetUser = null;
        $status = Password::reset(
            [
                'email'                 => $data['email'],
                'password'              => $data['password'],
                'password_confirmation' => $data['password_confirmation'] ?? $data['password'],
                'token'                 => $data['token'],
            ],
            function (User $user, string $password) use (&$resetUser) {
                $user->password = Hash::make($password);
                $user->save();
                $user->tokens()->delete(); // invalidate any old tokens
                $resetUser = $user;
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json([
                'message' => match($status) {
                    Password::INVALID_TOKEN => 'This link has expired or is invalid. Please request a new invitation.',
                    Password::INVALID_USER  => 'No account found with that email address.',
                    default                 => 'Unable to reset password. Please try again.',
                },
            ], 422);
        }

        // Enforce account approval status before issuing any login session token
        $user = $resetUser ?? User::where('email', strtolower(trim($data['email'])))->first();
        $approvalStatus = 'approved';
        if ($user?->role === 'student') {
            $approvalStatus = $user->studentProfile?->approval_status ?? 'approved';
        } elseif ($user?->role === 'graduate') {
            $approvalStatus = $user->graduateProfile?->approval_status ?? 'approved';
        }
        if (in_array($approvalStatus, ['pending', 'rejected'], true)) {
            return response()->json([
                'success' => false,
                'code'    => $approvalStatus === 'pending' ? 'ACCOUNT_PENDING_APPROVAL' : 'ACCOUNT_REJECTED',
                'message' => $approvalStatus === 'pending'
                    ? 'Password set, but your account is still pending verification and cannot sign in yet.'
                    : 'Password set, but your account registration was declined and cannot sign in.',
            ], 403);
        }

        // Auto-login after password set
        $token = $user->createToken('auth_token')->plainTextToken;

        return response()->json([
            'message' => 'Password set successfully.',
            'token'   => $token,
            'user'    => [
                'id'                   => $user->id,
                'name'                 => $user->name,
                'email'                => $user->email,
                'role'                 => $user->role,
                'must_change_password' => false,
                'onboarding_completed' => $user->onboarding_completed,
            ],
        ])->withCookie(AuthCookieService::make($token));
    }

    /* ── POST /api/auth/change-temporary-password ── (authenticated via Sanctum token) */
    public function changeTemporaryPassword(Request $request)
    {
        $data = $request->validate([
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = $request->user();
        $user->password = Hash::make($data['password']);
        $user->must_change_password = false;
        $user->save();

        $user->load(['companyProfile', 'studentProfile', 'supervisorProfile', 'jobseekerProfile', 'graduateProfile']);

        return response()->json([
            'success' => true,
            'message' => 'Password updated successfully.',
            'user'    => [
                'id'                   => $user->id,
                'name'                 => $user->name,
                'email'                => $user->email,
                'role'                 => $user->role,
                'status'               => $user->studentProfile?->status ?? 'regular',
                'must_change_password' => false,
                'onboarding_completed' => $user->onboarding_completed,
                'avatar_url'           => \App\Services\PersistentFileService::resolveAccessibleUrl($user->avatar_url),
                'company_profile'      => $user->companyProfile,
                'student_profile'      => $user->studentProfile,
                'supervisor_profile'   => $user->supervisorProfile,
                'jobseeker_profile'    => $user->jobseekerProfile,
                'graduate_profile'     => $user->graduateProfile,
            ],
        ]);
    }

    /* ── POST /api/auth/set-backup-password ── (authenticated via Sanctum token for OAuth/social users) */
    public function setBackupPassword(Request $request)
    {
        $data = $request->validate([
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        $user = $request->user();
        $user->password = Hash::make($data['password']);
        $user->must_change_password = false;
        $user->save();

        \Log::info("[SocialAuth] User #{$user->id} ({$user->email}) created a backup password after {$user->provider} authentication.");

        $user->load(['companyProfile', 'studentProfile', 'supervisorProfile', 'jobseekerProfile', 'graduateProfile']);

        return response()->json([
            'success' => true,
            'message' => 'Backup password created successfully. You can now log in using either social sign-in or your email and password.',
            'user'    => [
                'id'                   => $user->id,
                'name'                 => $user->name,
                'email'                => $user->email,
                'role'                 => $user->role,
                'status'               => $user->studentProfile?->status ?? 'regular',
                'has_password'         => true,
                'provider'             => $user->provider,
                'must_change_password' => false,
                'onboarding_completed' => $user->onboarding_completed,
                'avatar_url'           => \App\Services\PersistentFileService::resolveAccessibleUrl($user->avatar_url),
                'company_profile'      => $user->companyProfile,
                'student_profile'      => $user->studentProfile,
                'supervisor_profile'   => $user->supervisorProfile,
                'jobseeker_profile'    => $user->jobseekerProfile,
                'graduate_profile'     => $user->graduateProfile,
            ],
        ]);
    }

    /* ── POST /api/auth/forgot-password ── (public, throttled) */
    public function forgotPassword(Request $request)
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $email = strtolower(trim($data['email']));
        $user = User::where('email', $email)->first();
        $mailSkipped = StudentIdHelper::isNonDeliverableTestEmail($email);
        $genericMessage = 'If an account exists for that email address, a password reset link has been sent.';

        if (! $user || $mailSkipped) {
            return response()->json([
                'success'      => true,
                'mail_skipped' => $mailSkipped,
                'message'      => $genericMessage,
            ]);
        }

        try {
            // Generate standard password reset token
            $token = Password::createToken($user);

            // Determine active frontend login URL
            $baseUrl = rtrim(StudentIdHelper::resolveLoginAppUrl(), '/');

            // Construct link pointing to the dedicated reset password page
            $resetUrl = $baseUrl . '/reset-password.html?token=' . urlencode($token) . '&email=' . urlencode($user->email);

            // Send branded email notification
            Mail::to($user->email)->send(new ResetPasswordMail(
                userName:      $user->name,
                userEmail:     $user->email,
                userRole:      $user->role,
                resetUrl:      $resetUrl,
                expireMinutes: (int) config('auth.passwords.users.expire', 60)
            ));

            return response()->json([
                'success'      => true,
                'mail_skipped' => false,
                'message'      => $genericMessage,
            ]);
        } catch (\Throwable $e) {
            Log::error('[forgotPassword] Mail delivery failure: ' . $e->getMessage(), ['trace' => $e->getTraceAsString()]);
            $payload = [
                'success' => false,
                'message' => 'Could not send reset email at this moment. Please try again shortly or contact your administrator.',
            ];
            if (config('app.debug')) {
                $payload['error'] = $e->getMessage();
            }
            return response()->json($payload, 500);
        }
    }

    /* ── POST /api/auth/reset-password ── (public, token-based, throttled) */
    public function resetPassword(Request $request)
    {
        $data = $request->validate([
            'email'                 => ['required', 'email'],
            'token'                 => ['required', 'string'],
            'password'              => ['required', 'string', 'min:8', 'confirmed'],
            'password_confirmation' => ['required', 'string'],
        ]);

        $status = Password::reset(
            [
                'email'                 => strtolower(trim($data['email'])),
                'password'              => $data['password'],
                'password_confirmation' => $data['password_confirmation'],
                'token'                 => $data['token'],
            ],
            function (User $user, string $password) {
                $user->password = Hash::make($password);
                $user->must_change_password = false;
                $user->save();
                $user->tokens()->delete(); // invalidate all previous sessions for security
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            return response()->json([
                'success' => false,
                'message' => match($status) {
                    Password::INVALID_TOKEN => 'This password reset link has expired or has already been used. Please request a new link.',
                    Password::INVALID_USER  => 'No account found with that email address.',
                    default                 => 'Unable to reset password. Please check your information and try again.',
                },
            ], 422);
        }

        $user = User::where('email', strtolower(trim($data['email'])))->first();
        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => 'User not found.',
            ], 404);
        }

        $user->load(['companyProfile', 'studentProfile', 'supervisorProfile', 'jobseekerProfile', 'graduateProfile']);

        // Check if student or graduate has pending or rejected approval status
        if ($user->role === 'student') {
            $approvalStatus = $user->studentProfile?->approval_status ?? 'approved';
            if ($approvalStatus === 'pending') {
                return response()->json([
                    'success'               => true,
                    'account_status'        => 'pending_approval',
                    'message'               => 'Password reset successfully! Please note that your student account is still pending verification by your OJT Coordinator.',
                    'requires_verification' => true,
                    'role'                  => $user->role,
                ]);
            }
            if ($approvalStatus === 'rejected') {
                return response()->json([
                    'success'               => true,
                    'account_status'        => 'rejected',
                    'message'               => 'Password reset successfully. Your student account registration was previously declined. Please contact your coordinator.',
                    'requires_verification' => true,
                    'role'                  => $user->role,
                ]);
            }
        }

        if ($user->role === 'graduate') {
            $approvalStatus = $user->graduateProfile?->approval_status ?? 'approved';
            if ($approvalStatus === 'pending') {
                return response()->json([
                    'success'               => true,
                    'account_status'        => 'pending_approval',
                    'message'               => 'Password reset successfully! Please note that your alumni account is still pending verification by the Alumni Relations Office.',
                    'requires_verification' => true,
                    'role'                  => $user->role,
                ]);
            }
            if ($approvalStatus === 'rejected') {
                return response()->json([
                    'success'               => true,
                    'account_status'        => 'rejected',
                    'message'               => 'Password reset successfully. Your alumni account registration was previously declined. Please contact the Alumni Relations Office.',
                    'requires_verification' => true,
                    'role'                  => $user->role,
                ]);
            }
        }

        // Issue fresh Sanctum auth token for automatic sign-in
        $token = $user->createToken('auth_token')->plainTextToken;

        $isActiveOjt = false;
        if ($user->role === 'student') {
            $isActiveOjt = StudentOjtInterest::where('student_user_id', $user->id)
                ->whereIn('status', ['accepted', 'ojt_confirmed', 'ojt_started'])
                ->exists() || OjtRecord::where('user_id', $user->id)->whereIn('status', ['active', 'in_progress', 'ojt_started'])->exists();
        }

        return response()->json([
            'success' => true,
            'message' => 'Password has been reset successfully. You are now signed in.',
            'token'   => $token,
            'user'    => [
                'id'                   => $user->id,
                'name'                 => $user->name,
                'email'                => $user->email,
                'role'                 => $user->role,
                'status'               => $isActiveOjt ? 'active_ojt' : ($user->studentProfile?->status ?? 'regular'),
                'is_active_ojt'        => $isActiveOjt,
                'must_change_password' => false,
                'onboarding_completed' => $user->onboarding_completed,
                'company_profile'      => $user->companyProfile,
                'student_profile'      => $user->studentProfile,
                'jobseeker_profile'    => $user->jobseekerProfile,
                'graduate_profile'     => $user->graduateProfile,
            ],
        ])->withCookie(AuthCookieService::make($token));
    }
}
