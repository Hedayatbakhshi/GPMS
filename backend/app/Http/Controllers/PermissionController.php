<?php

namespace App\Http\Controllers;

use App\Models\Permission;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PermissionController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/permissions (FR-041..053)
     */
    public function index(Request $request): JsonResponse
    {
        $query = Permission::query();

        if ($request->filled('search')) {
            $query->where('permission_name', 'like', '%'.$this->escapeLike($request->input('search')).'%');
        }

        $permissions = $query->orderBy('permission_id')->paginate((int) $request->input('per_page', 100));

        return $this->success($permissions, 'Permissions retrieved');
    }
}
