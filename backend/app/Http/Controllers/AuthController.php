<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuthService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    use ApiResponse;

    public function __construct(private readonly AuthService $auth)
    {
    }

    /**
     * POST /api/auth/login (API Design Spec §4.1)
     */
    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'username' => ['required', 'string'],
            'password' => ['required', 'string'],
        ]);

        try {
            [$user, $token] = $this->auth->login($credentials['username'], $credentials['password']);
        } catch (ValidationException $e) {
            // A deactivated account must not masquerade as "Invalid
            // credentials" — the password was correct, the account is
            // disabled. 403 (not 401) so clients don't treat it as a
            // session-expiry logout signal. Locale-independent: checked
            // against the DB, not the translated exception text.
            $candidate = User::where('username', $credentials['username'])->first();
            if ($candidate && $candidate->status !== 'active'
                && Hash::check($credentials['password'], $candidate->password_hash)) {
                return $this->error('errors.account_inactive', $e->errors(), 403);
            }
            return $this->error('errors.invalid_credentials', $e->errors(), 401);
        }

        return $this->success([
            'token'        => $token,
            'user'         => [
                'id'          => $user->user_id,
                'username'    => $user->username,
                'status'      => $user->status,
                'avatar_path' => $user->avatar_path,
                'avatar_url'  => $user->avatar_path ? Storage::disk('public')->url($user->avatar_path) : null,
            ],
            'organization' => $this->organizationInfo($user),
            'roles'        => $user->roles->pluck('role_name'),
            'permissions'  => $user->permissionCodes(),
        ], 'Login successful');
    }

    /**
     * POST /api/auth/logout (API Design Spec §4.2)
     */
    public function logout(Request $request): JsonResponse
    {
        $this->auth->logout($request->user());

        return $this->success([], 'Logged out successfully');
    }

    /**
     * GET /api/auth/me — current authenticated user with roles and permissions.
     */
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();

        return $this->success([
            'user'         => [
                'id'          => $user->user_id,
                'username'    => $user->username,
                'email'       => $user->email,
                'status'      => $user->status,
                'avatar_path' => $user->avatar_path,
                'avatar_url'  => $user->avatar_path ? Storage::disk('public')->url($user->avatar_path) : null,
            ],
            'organization' => $this->organizationInfo($user),
            'roles'        => $user->roles->pluck('role_name'),
            'permissions'  => $user->permissionCodes(),
        ], 'Authenticated user retrieved');
    }

    /**
     * POST /api/auth/avatar — upload/update current user's avatar.
     * Accepts: avatar (image jpg/jpeg/png/gif/webp, max 10MB) or remove_avatar flag.
     */
    public function avatar(Request $request): JsonResponse
    {
        $request->validate([
            'avatar'        => ['nullable', 'image', 'mimes:jpg,jpeg,png,gif,webp', 'max:10240'],
            'remove_avatar' => ['sometimes', 'boolean'],
        ]);

        /** @var User $user */
        $user = $request->user();

        if ($request->boolean('remove_avatar')) {
            if ($user->avatar_path) {
                Storage::disk('public')->delete($user->avatar_path);
                $user->forceFill(['avatar_path' => null])->save();
            }
            return $this->success([
                'avatar_path' => null,
                'avatar_url'  => null,
            ], 'Avatar removed');
        }

        if ($request->hasFile('avatar')) {
            if ($user->avatar_path) {
                Storage::disk('public')->delete($user->avatar_path);
            }
            $path = $this->storeAvatar($request->file('avatar'), 'avatar_'.$user->user_id.'_'.time());
            $user->forceFill(['avatar_path' => $path])->save();

            return $this->success([
                'avatar_path' => $path,
                'avatar_url'  => Storage::disk('public')->url($path),
            ], 'Avatar updated');
        }

        return $this->error('errors.no_avatar_provided', [], 422);
    }

    /**
     * POST /api/auth/password — self-service password change for the signed-in
     * user. Requires the current password (re-authentication) and a new one of
     * at least 8 characters; the new value must be repeated in
     * `password_confirmation` (Laravel's `confirmed` rule). Other sessions of
     * the account are revoked by AuthService so a stolen token cannot outlive
     * the rotation.
     */
    public function updatePassword(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_password' => ['required', 'string'],
            'password'         => ['required', 'string', 'min:8', 'confirmed'],
        ]);

        /** @var User $user */
        $user = $request->user();

        $changed = $this->auth->changePassword(
            $user,
            $data['current_password'],
            $data['password'],
            $user->currentAccessToken()?->getKey(),
        );

        if (! $changed) {
            return $this->error('errors.current_password_incorrect', [], 422);
        }

        return $this->success([], 'Password changed successfully');
    }

    private function storeAvatar(UploadedFile $file, string $prefix): string
    {
        return $file->storeAs('avatars', $prefix.'.'.$file->extension(), 'public');
    }

    /**
     * The caller's organizational scope as {level, id, name}, or null for
     * system-scope users (Super Admin). Administrators carry a university-
     * level scope, so this lets the UI show "which university am I in".
     */
/**
     * The caller's organizational scope as {level, id, name}, or null for
     * system-scope users (Super Admin). Administrators carry a university-
     * level scope, so this lets the UI show "which university am I in".
     * 
     * The hierarchy is university > faculty > department. A user belongs to
     * exactly one level; this method walks up the chain to find the first
     * populated FK and returns it as the UI-visible scope.
     */
    private function organizationInfo(User $user): ?array
    {
        $org = $user->organizations()->with('university', 'faculty', 'department')->first();

        if ($org?->university) {
            return ['level' => 'university', 'id' => $org->university_id, 'name' => $org->university->university_name];
        }
        if ($org?->faculty) {
            return ['level' => 'faculty', 'id' => $org->faculty_id, 'name' => $org->faculty->faculty_name];
        }
        if ($org?->department) {
            return ['level' => 'department', 'id' => $org->department_id, 'name' => $org->department->department_name];
        }

        return null;
    }
}
