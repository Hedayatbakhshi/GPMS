<?php

namespace App\Http\Controllers;

use App\Models\Role;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class UserController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/users — search, filter and paginate users (FR-027..029).
     */
    public function index(Request $request): JsonResponse
    {
        $query = User::query()->with('roles');

        if ($request->filled('search')) {
            $query->where('username', 'like', "%{$request->input('search')}%");
        }
        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('role_id')) {
            $query->whereHas('roles', fn ($q) => $q->where('roles.role_id', $request->integer('role_id')));
        }

        $users = $query->orderBy('user_id')->paginate((int) $request->input('per_page', 15));

        return $this->success($users, 'Users retrieved');
    }

    /**
     * POST /api/users (FR-016)
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'username' => ['required', 'string', 'min:3', 'max:100', 'unique:users,username'],
            'password' => ['required', 'string', 'min:8'],
            'email'    => ['nullable', 'email', 'max:255', 'unique:users,email'],
            'status'   => ['sometimes', 'in:active,inactive'],
        ]);

        $user = User::create([
            'username'      => $data['username'],
            'password_hash' => Hash::make($data['password']),
            'email'         => $data['email'] ?? null,
            'status'        => $data['status'] ?? 'active',
        ]);

        ActivityLogger::log($request->user(), 'user.create', "user:{$user->user_id}", "Created user {$user->username}");

        return $this->success(['id' => $user->user_id], 'User created', 201);
    }

    /**
     * GET /api/users/{user}
     */
    public function show(Request $request, User $user): JsonResponse
    {
        $user->load('roles', 'organizations');

        return $this->success([
            'id'            => $user->user_id,
            'username'      => $user->username,
            'email'         => $user->email,
            'status'        => $user->status,
            'last_login_at' => $user->last_login_at,
            'roles'         => $user->roles->pluck('role_name'),
            'permissions'   => $user->permissionCodes(),
            'organizations' => $user->organizations,
        ], 'User retrieved');
    }

    /**
     * PUT /api/users/{user} (FR-017)
     */
    public function update(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'username' => ['sometimes', 'string', 'min:3', 'max:100', 'unique:users,username,'.$user->user_id.',user_id'],
            'email'    => ['sometimes', 'nullable', 'email', 'max:255', 'unique:users,email,'.$user->user_id.',user_id'],
            'status'   => ['sometimes', 'in:active,inactive'],
            'password' => ['sometimes', 'nullable', 'string', 'min:8'],
        ]);

        $user->fill([
            'username' => $data['username'] ?? $user->username,
            'email'    => array_key_exists('email', $data) ? $data['email'] : $user->email,
            'status'   => $data['status'] ?? $user->status,
        ]);

        if (! empty($data['password'])) {
            $user->password_hash = Hash::make($data['password']);
        }

        $user->save();

        ActivityLogger::log($request->user(), 'user.update', "user:{$user->user_id}", "Updated user {$user->username}");

        return $this->success(['id' => $user->user_id], 'User updated');
    }

    /**
     * DELETE /api/users/{user} (FR-030) — audit-trail integrity is preserved.
     */
    public function destroy(Request $request, User $user): JsonResponse
    {
        if ($user->user_id === $request->user()->user_id) {
            return $this->error('You cannot delete your own account', [], 409);
        }

        if (DB::table('activity_logs')->where('user_id', $user->user_id)->exists()) {
            return $this->error('User is referenced by audit records and cannot be deleted', [], 409);
        }

        ActivityLogger::log($request->user(), 'user.delete', "user:{$user->user_id}", "Deleted user {$user->username}");

        $user->delete();

        return $this->success([], 'User deleted');
    }

    /**
     * POST /api/users/{user}/roles (API Design Spec §5.4)
     */
    public function assignRole(Request $request, User $user): JsonResponse
    {
        $data = $request->validate([
            'role_id' => ['required', 'integer', 'exists:roles,role_id'],
        ]);

        $user->roles()->syncWithoutDetaching([$data['role_id']]);

        ActivityLogger::log($request->user(), 'user.assign-role', "user:{$user->user_id}", "Assigned role {$data['role_id']}");

        return $this->success($user->roles->pluck('role_name'), 'Role assigned');
    }

    /**
     * DELETE /api/users/{user}/roles/{role}
     */
    public function removeRole(Request $request, User $user, Role $role): JsonResponse
    {
        $user->roles()->detach($role->role_id);

        ActivityLogger::log($request->user(), 'user.remove-role', "user:{$user->user_id}", "Removed role {$role->role_id}");

        return $this->success($user->roles->pluck('role_name'), 'Role removed');
    }

    /**
     * GET /api/users/{user}/permissions (API Design Spec §6)
     */
    public function permissions(Request $request, User $user): JsonResponse
    {
        return $this->success($user->permissionCodes(), 'Permissions retrieved');
    }
}
