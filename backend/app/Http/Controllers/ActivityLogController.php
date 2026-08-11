<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Audit log viewer (SEC-035..038). Read-only: normal users have no write
 * path to activity_logs. Gated by the same admin-level permission used for
 * user management, since only University Admins can browse the trail.
 */
class ActivityLogController extends Controller
{
    use ApiResponse;

    /** Whitelist of sortable columns (prevents injection via orderBy). */
    private const SORTABLE = ['log_id', 'user_id', 'action', 'affected_record', 'logged_at'];

    /**
     * GET /api/activity-logs — search, filter and paginate the audit trail.
     */
    public function index(Request $request): JsonResponse
    {
        $query = ActivityLog::query()->with('user');

        if ($request->filled('search')) {
            $term = $request->input('search');
            $query->where(function ($q) use ($term) {
                $q->where('action', 'like', "%{$term}%")
                    ->orWhere('affected_record', 'like', "%{$term}%")
                    ->orWhere('description', 'like', "%{$term}%")
                    ->orWhereHas('user', fn ($u) => $u->where('username', 'like', "%{$term}%"));
            });
        }
        if ($request->filled('action')) {
            $query->where('action', $request->input('action'));
        }
        if ($request->filled('user_id')) {
            $query->where('user_id', $request->integer('user_id'));
        }
        if ($request->filled('date')) {
            $query->whereDate('logged_at', $request->input('date'));
        }

        // Optional whitelisted sort; default newest first.
        $sortBy = $request->input('sort_by');
        if ($sortBy === 'user') {
            $query->orderBy(
                User::select('username')->whereColumn('users.user_id', 'activity_logs.user_id'),
                $request->input('sort_dir', 'asc') === 'desc' ? 'desc' : 'asc'
            );
        } elseif ($sortBy && in_array($sortBy, self::SORTABLE, true)) {
            $query->orderBy($sortBy, $request->input('sort_dir', 'asc') === 'desc' ? 'desc' : 'asc');
        } else {
            $query->orderByDesc('logged_at');
        }

        return $this->success(
            $query->paginate((int) $request->input('per_page', 20)),
            'Activity log retrieved'
        );
    }

    /**
     * GET /api/activity-logs/actions — distinct action codes, for the filter
     * dropdown on the viewer page.
     */
    public function actions(): JsonResponse
    {
        $actions = ActivityLog::query()
            ->distinct()
            ->orderBy('action')
            ->pluck('action');

        return $this->success($actions, 'Activity actions retrieved');
    }
}
