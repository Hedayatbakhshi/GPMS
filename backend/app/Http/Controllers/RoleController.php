<?php

namespace App\Http\Controllers;

use App\Models\Permission;
use App\Models\Role;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class RoleController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/roles (FR-031..035)
     */
    public function index(Request $request): JsonResponse
    {
        $query = Role::query()->withCount('permissions');

        if ($request->filled('search')) {
            $query->where('role_name', 'like', '%'.$this->escapeLike($request->input('search')).'%');
        }

        $roles = $query->orderBy('role_id')->paginate((int) $request->input('per_page', 15));

        return $this->success($roles, 'Roles retrieved');
    }

    /**
     * POST /api/roles (FR-031)
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'role_name'   => ['required', 'string', 'min:2', 'max:100', 'unique:roles,role_name'],
            'description' => ['nullable', 'string'],
        ]);

        $role = Role::create($data);

        ActivityLogger::log($request->user(), 'role.create', "role:{$role->role_id}", "Created role {$role->role_name}");

        return $this->success(['id' => $role->role_id], 'Role created', 201);
    }

    /**
     * GET /api/roles/{role}
     */
    public function show(Request $request, Role $role): JsonResponse
    {
        return $this->success([
            'id'          => $role->role_id,
            'role_name'   => $role->role_name,
            'description' => $role->description,
            'permissions' => $role->permissions->pluck('permission_name'),
        ], 'Role retrieved');
    }

    /**
     * PUT /api/roles/{role} (FR-032)
     */
    public function update(Request $request, Role $role): JsonResponse
    {
        $data = $request->validate([
            'role_name'   => ['sometimes', 'string', 'min:2', 'max:100', 'unique:roles,role_name,'.$role->role_id.',role_id'],
            'description' => ['sometimes', 'nullable', 'string'],
        ]);

        $role->update($data);

        ActivityLogger::log($request->user(), 'role.update', "role:{$role->role_id}", "Updated role {$role->role_name}");

        return $this->success(['id' => $role->role_id], 'Role updated');
    }

    /**
     * DELETE /api/roles/{role} — blocked while assigned to users (FR-033/034;
     * enforced by FK RESTRICT on user_role).
     */
    public function destroy(Request $request, Role $role): JsonResponse
    {
        try {
            $role->delete();
        } catch (QueryException) {
            return $this->error('errors.role_is_currently_assigned_to_users_and_cannot_be_deleted', [], 409);
        }

        ActivityLogger::log($request->user(), 'role.delete', "role:{$role->role_id}", "Deleted role {$role->role_name}");

        return $this->success([], 'Role deleted');
    }

    /**
     * POST /api/roles/{role}/permissions (FR-036, API Design Spec §6)
     */
    public function assignPermission(Request $request, Role $role): JsonResponse
    {
        $data = $request->validate([
            'permission_id' => ['required', 'integer', 'exists:permissions,permission_id'],
        ]);

        $role->permissions()->syncWithoutDetaching([$data['permission_id']]);

        ActivityLogger::log($request->user(), 'role.assign-permission', "role:{$role->role_id}", "Assigned permission {$data['permission_id']}");

        return $this->success($role->permissions->pluck('permission_name'), 'Permission assigned');
    }

    /**
     * DELETE /api/roles/{role}/permissions/{permission}
     */
    public function removePermission(Request $request, Role $role, Permission $permission): JsonResponse
    {
        $role->permissions()->detach($permission->permission_id);

        ActivityLogger::log($request->user(), 'role.remove-permission', "role:{$role->role_id}", "Removed permission {$permission->permission_id}");

        return $this->success($role->permissions->pluck('permission_name'), 'Permission removed');
    }
}
