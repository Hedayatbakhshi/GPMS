<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\User;
use App\Services\OrgScopeService;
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
    private const SORTABLE = ['log_id', 'user_id', 'action', 'affected_record', 'ip_address', 'logged_at'];

    /**
     * Roles that designate an administrator account are resolved through
     * OrgScopeService::adminRoleIds() (permission-based, never the editable
     * role name) so the audit trail hides exactly the accounts the Users
     * list hides from university-scoped callers (SUPER ADMIN REQUIREMENT §1).
     */
    private function adminRoleIds(): array
    {
        return OrgScopeService::adminRoleIds();
    }

    /**
     * GET /api/activity-logs — search, filter and paginate the audit trail.
     *
     * The trail is scoped like the Users list: a university-scoped admin only
     * sees entries by users inside their own organization — and never other
     * administrators' entries (Super Admin / University admins are managed by
     * the Super Admin alone). The Super Admin (system scope) sees everything.
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();

        $query = ActivityLog::query()->with('user');

        if (! OrgScopeService::hasSystemScope($actor)) {
            $universityIds = OrgScopeService::allowedUniversityIds($actor);
            $facultyIds = OrgScopeService::allowedFacultyIds($actor);
            $departmentIds = OrgScopeService::allowedDepartmentIds($actor);

            $query->whereHas('user', function ($q) use ($actor, $universityIds, $facultyIds, $departmentIds) {
                // Only the caller's own entries, or entries by users sharing
                // their university/faculty/department. With no scope rows at
                // all, skip the org branch — an unconstrained whereHas here
                // would leak every org-scoped user's entries.
                $q->where(function ($scope) use ($actor, $universityIds, $facultyIds, $departmentIds) {
                    $scope->where('users.user_id', $actor->user_id);
                    if ($universityIds !== [] || $facultyIds !== [] || $departmentIds !== []) {
                        $scope->orWhereHas('organizations', function ($org) use ($universityIds, $facultyIds, $departmentIds) {
                            $org->where(function ($o) use ($universityIds, $facultyIds, $departmentIds) {
                                if ($universityIds !== []) {
                                    $o->orWhereIn('university_id', $universityIds);
                                }
                                if ($facultyIds !== []) {
                                    $o->orWhereIn('faculty_id', $facultyIds);
                                }
                                if ($departmentIds !== []) {
                                    $o->orWhereIn('department_id', $departmentIds);
                                }
                            });
                        });
                    }
                });

                // Hide administrator accounts (Super Admin / University System
                // Admin / University Admin) — the caller still sees themself.
                $q->where(function ($admin) use ($actor) {
                    $admin->where('users.user_id', $actor->user_id)
                        ->orWhereDoesntHave('roles', fn ($r) => $r->whereIn('roles.role_id', $this->adminRoleIds()));
                });
            });
        }

        if ($request->filled('search')) {
            $term = $request->input('search');
            $query->where(function ($q) use ($term) {
                $term = $this->escapeLike($term);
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
