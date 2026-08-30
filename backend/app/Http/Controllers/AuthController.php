<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\AuthService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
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
            return $this->error('errors.invalid_credentials', $e->errors(), 401);
        }

        return $this->success([
            'token'        => $token,
            'user'         => [
                'id'       => $user->user_id,
                'username' => $user->username,
                'status'   => $user->status,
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
                'id'       => $user->user_id,
                'username' => $user->username,
                'email'    => $user->email,
                'status'   => $user->status,
            ],
            'organization' => $this->organizationInfo($user),
            'roles'        => $user->roles->pluck('role_name'),
            'permissions'  => $user->permissionCodes(),
        ], 'Authenticated user retrieved');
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
