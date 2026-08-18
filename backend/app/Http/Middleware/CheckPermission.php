<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * RBAC permission middleware (FR-043..048, SEC-008..012).
 *
 * Usage:
 *   ->middleware('permission:university')                 // verb → code:
 *     GET→university.view, POST→university.create,        // PUT/PATCH→update,
 *     DELETE→delete
 *   ->middleware('permission:university.deactivate')      // exact permission
 */
class CheckPermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => __('Unauthenticated'),
                'errors'  => [],
            ], 401);
        }

        if (! str_contains($permission, '.')) {
            $permission .= '.'.$this->verbFor($request->method());
        }

        if (! $user->hasPermission($permission)) {
            return response()->json([
                'success' => false,
                'message' => __('Missing permission: :permission', ['permission' => $permission]),
                'errors'  => [],
            ], 403);
        }

        return $next($request);
    }

    private function verbFor(string $method): string
    {
        return match (strtoupper($method)) {
            'POST'       => 'create',
            'PUT', 'PATCH' => 'update',
            'DELETE'     => 'delete',
            default      => 'view',
        };
    }
}
