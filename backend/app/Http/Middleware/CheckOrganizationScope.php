<?php

namespace App\Http\Middleware;

use App\Services\OrgScopeService;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Organizational scope middleware (SEC-013..019).
 *
 * Usage: ->middleware('scope:university|faculty|department')
 * The route parameter is named after the level (e.g. {university},
 * {faculty}, {department}). Access is denied when the target record lies
 * outside the user's hierarchical organizational scope.
 */
class CheckOrganizationScope
{
    public function handle(Request $request, Closure $next, string $level): Response
    {
        $user = $request->user();

        if (! $user) {
            return response()->json([
                'success' => false,
                'message' => __('Unauthenticated'),
                'errors'  => [],
            ], 401);
        }

        // Route model binding may already have resolved the parameter to a
        // model (substituteBindings runs before this middleware), so extract
        // the primary key when that is the case.
        $value = $request->route($level) ?? $request->route('id') ?? 0;
        $id = $value instanceof Model ? (int) $value->getKey() : (int) $value;

        if ($id <= 0) {
            return response()->json([
                'success' => false,
                'message' => __('Invalid resource identifier'),
                'errors'  => [],
            ], 422);
        }

        if (! OrgScopeService::canAccess($user, $level, $id)) {
            return response()->json([
                'success' => false,
                'message' => __('Access outside your organizational scope'),
                'errors'  => [],
            ], 403);
        }

        return $next($request);
    }
}
