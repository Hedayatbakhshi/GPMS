<?php

namespace App\Http\Controllers;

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
            return $this->error('Invalid credentials', $e->errors(), 401);
        }

        return $this->success([
            'token'       => $token,
            'user'        => [
                'id'       => $user->user_id,
                'username' => $user->username,
                'status'   => $user->status,
            ],
            'roles'       => $user->roles->pluck('role_name'),
            'permissions' => $user->permissionCodes(),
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
            'user'        => [
                'id'       => $user->user_id,
                'username' => $user->username,
                'email'    => $user->email,
                'status'   => $user->status,
            ],
            'roles'       => $user->roles->pluck('role_name'),
            'permissions' => $user->permissionCodes(),
        ], 'Authenticated user retrieved');
    }
}
