<?php

namespace App\Http\Controllers;

use App\Models\Role;
use App\Models\SupervisorTeacher;
use App\Models\User;
use App\Models\UserOrganization;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;

class UserController extends Controller
{
    use ApiResponse;

    /**
     * Roles that designate an administrator account (SUPER ADMIN
     * REQUIREMENT §1, §2) — the Super Admin and the university-level admins
     * — are resolved through OrgScopeService::adminRoleIds(), which matches
     * the user.* permissions rather than the editable role name. Managing
     * such accounts — editing, deleting, assigning roles or changing their
     * organizational scope — is reserved for users with system-level
     * authority, enforced by hasPermission on the
     * `university.manage-admin` permission, which only the Super Admin holds.
     */
    private function adminRoleIds(): array
    {
        return OrgScopeService::adminRoleIds();
    }

    /**
     * GET /api/users — search, filter and paginate users (FR-027..029).
     *
     * Users are scoped to the caller's organization (SUPER ADMIN
     * REQUIREMENT §3): a university-scoped admin only sees users attached to
     * their own universities/faculties/departments, never another
     * university's accounts. The Super Admin (system scope) sees everyone.
     */
    public function index(Request $request): JsonResponse
    {
        $actor = $request->user();

        $query = User::query()->with('roles', 'organizations.university', 'organizations.faculty', 'organizations.department', 'supervisorTeacher');

        if (! OrgScopeService::hasSystemScope($actor)) {
            $universityIds = OrgScopeService::allowedUniversityIds($actor);
            $facultyIds = OrgScopeService::allowedFacultyIds($actor);
            $departmentIds = OrgScopeService::allowedDepartmentIds($actor);

            $query->where(function ($q) use ($actor, $universityIds, $facultyIds, $departmentIds) {
                // No organizational scope rows at all → see only yourself.
                // (An unconstrained whereHas here would leak every user that
                // has any org row, across all universities.)
                if ($universityIds === [] && $facultyIds === [] && $departmentIds === []) {
                    $q->where('users.user_id', $actor->user_id);
                } else {
                    $q->whereHas('organizations', function ($org) use ($universityIds, $facultyIds, $departmentIds) {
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
                    })
                        // Users with no organizational scope at all match no
                        // scope predicate, so removing their last scope row
                        // (or creating them without one) would drop them out
                        // of every scoped admin's list — reachable only by
                        // the Super Admin. Surface them to any scoped caller
                        // so they can be re-assigned a scope.
                        ->orWhereDoesntHave('organizations')
                        ->orWhere('users.user_id', $actor->user_id);
                }
            });

            // Administrator accounts (Super Admin / University System Admin /
            // University Admin) are managed by the Super Admin alone — hide
            // them from university-scoped callers, who may still see
            // themselves (SUPER ADMIN REQUIREMENT §1).
            $query->where(function ($q) use ($actor) {
                $q->where('users.user_id', $actor->user_id)
                    ->orWhereDoesntHave('roles', fn ($r) => $r->whereIn('roles.role_id', $this->adminRoleIds()));
            });
        }

        if ($request->filled('search')) {
            $search = $this->escapeLike($request->input('search'));
            $query->where('username', 'like', "%{$search}%");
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
     *
     * A user may be created together with their organizational scope so that
     * a university-scoped admin can register a faculty/department admin
     * inside their own university in one step (SUPER ADMIN REQUIREMENT §3).
     * The scope, when given, must lie within the creator's own scope.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'username'      => ['required', 'string', 'min:3', 'max:100', 'unique:users,username'],
            'password'      => ['required', 'string', 'min:8'],
            'email'         => ['nullable', 'email', 'max:255', 'unique:users,email'],
            'status'        => ['sometimes', 'in:active,inactive'],
            'university_id' => ['nullable', 'integer', 'exists:universities,university_id'],
            'faculty_id'    => ['nullable', 'integer', 'exists:faculties,faculty_id'],
            'department_id' => ['nullable', 'integer', 'exists:departments,department_id'],
            'role_ids'      => ['nullable', 'array'],
            'role_ids.*'    => ['integer', 'exists:roles,role_id'],
            // SEC-019: the supervisor-teacher record this account logs in as.
            'supervisor_teacher_id' => ['nullable', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
        ]);

        $roleIds = array_values(array_unique($data['role_ids'] ?? []));

        // Roles can be assigned at creation time, but administrator roles
        // (Super Admin / University System Admin / University Admin) remain
        // reserved for the Super Admin — enforced the same way as
        // assignRole (SUPER ADMIN REQUIREMENT §1, §2).
        if ($roleIds !== [] && ! $this->mayAssignRoles($request->user(), $roleIds)) {
            return $this->error('errors.only_a_super_admin_may_assign_or_change_university_administrators', [], 403);
        }

        $teacherId = $data['supervisor_teacher_id'] ?? null;

        // SEC-019: the supervisor link is what gives a teacher-scoped account
        // its (and only its) assigned Student Programs — an account holding
        // the teacher scope without a link would silently see none of them.
        if ($this->grantsTeacherScope($roleIds)) {
            if ($teacherId === null) {
                return $this->error('errors.supervisor_teacher_link_required_for_supervisor_teacher_accounts', [], 422);
            }
        } elseif ($teacherId !== null) {
            return $this->error('errors.supervisor_teacher_link_requires_the_supervisor_teacher_role', [], 422);
        }

        if ($teacherId !== null && ($error = $this->supervisorRecordError($request->user(), $teacherId, null))) {
            return $error;
        }

        $org = array_filter([
            'university_id' => $data['university_id'] ?? null,
            'faculty_id'    => $data['faculty_id'] ?? null,
            'department_id' => $data['department_id'] ?? null,
        ]);

        if (count($org) > 1) {
            return $this->error('errors.provide_exactly_one_organizational_level_university_faculty_or_department', [], 422);
        }
        if ($org !== [] && ! $this->orgWithinScope($request->user(), $org)) {
            return $this->outOfScope();
        }

        $user = DB::transaction(function () use ($data, $org, $roleIds, $teacherId) {
            $user = User::create([
                'username'      => $data['username'],
                'password_hash' => Hash::make($data['password']),
                'email'         => $data['email'] ?? null,
                'status'        => $data['status'] ?? 'active',
            ]);

            if ($org !== []) {
                UserOrganization::create(['user_id' => $user->user_id] + $org);
            }

            if ($roleIds !== []) {
                $user->roles()->sync($roleIds);
            }

            if ($teacherId !== null) {
                $this->linkSupervisorTeacher($user, $teacherId);
            }

            return $user;
        });

        ActivityLogger::log($request->user(), 'user.create', "user:{$user->user_id}", "Created user {$user->username}");

        if ($teacherId !== null) {
            ActivityLogger::log($request->user(), 'user.link-supervisor-teacher', "user:{$user->user_id}", "Linked user {$user->username} to supervisor teacher {$teacherId}");
        }

        return $this->success(['id' => $user->user_id], 'User created', 201);
    }

    /**
     * GET /api/users/{user}
     */
    public function show(Request $request, User $user): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        // Admin accounts are only visible to the Super Admin (and to
        // themselves) — university admins must not inspect other admins.
        if ($this->isAdminUser($user)
            && $user->user_id !== $request->user()->user_id
            && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_view_administrator_accounts', [], 403);
        }

        $user->load('roles', 'organizations.university', 'organizations.faculty', 'organizations.department', 'supervisorTeacher');

        return $this->success([
            'id'            => $user->user_id,
            'username'      => $user->username,
            'email'         => $user->email,
            'status'        => $user->status,
            'last_login_at' => $user->last_login_at,
            'roles'         => $user->roles->pluck('role_name'),
            'permissions'   => $user->permissionCodes(),
            'organizations' => $user->organizations,
            // SEC-019: the linked supervisor record (null for every
            // non-teacher account) — the UI uses it to show and re-pick the
            // account's assigned-student scope.
            'supervisor_teacher' => $user->supervisorTeacher,
        ], 'User retrieved');
    }

    /**
     * PUT /api/users/{user} (FR-017)
     */
    public function update(Request $request, User $user): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        // Admin accounts are managed by the Super Admin — except that a user
        // may always update their own account (self-service password change).
        if ($this->isAdminUser($user)
            && $user->user_id !== $request->user()->user_id
            && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_manage_administrator_accounts', [], 403);
        }

        $data = $request->validate([
            'username' => ['sometimes', 'string', 'min:3', 'max:100', 'unique:users,username,'.$user->user_id.',user_id'],
            'email'    => ['sometimes', 'nullable', 'email', 'max:255', 'unique:users,email,'.$user->user_id.',user_id'],
            'status'   => ['sometimes', 'in:active,inactive'],
            'password' => ['sometimes', 'nullable', 'string', 'min:8'],
            // SEC-019: re-point (or, when the teacher scope is gone, clear)
            // the account's supervisor record. Absent = leave untouched.
            'supervisor_teacher_id' => ['sometimes', 'nullable', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
        ]);

        if (array_key_exists('supervisor_teacher_id', $data)) {
            $teacherId = $data['supervisor_teacher_id'];

            if (! $this->isTeacherScoped($user)) {
                if ($teacherId !== null) {
                    return $this->error('errors.supervisor_teacher_link_requires_the_supervisor_teacher_role', [], 422);
                }
            } elseif ($teacherId === null) {
                // Clearing the link while the teacher scope is held would
                // leave the account with an empty assigned-programs scope.
                return $this->error('errors.supervisor_teacher_link_required_for_supervisor_teacher_accounts', [], 422);
            } elseif ($error = $this->supervisorRecordError($request->user(), $teacherId, $user)) {
                return $error;
            }
        }

        $originalStatus = $user->status;

        $user->fill([
            'username' => $data['username'] ?? $user->username,
            'email'    => array_key_exists('email', $data) ? $data['email'] : $user->email,
            'status'   => $data['status'] ?? $user->status,
        ]);

        if (! empty($data['password'])) {
            $user->password_hash = Hash::make($data['password']);

            // Distinct audit action so password resets are searchable
            // separately from ordinary profile edits (SEC-035..038).
            ActivityLogger::log($request->user(), 'user.change-password', "user:{$user->user_id}", "Changed password for user {$user->username}");
        }

        // A status flip is a security-relevant event — log it distinctly so
        // "who disabled/enabled whom" is searchable in the audit trail
        // (alongside the generic user.update below).
        if (array_key_exists('status', $data) && $data['status'] !== $originalStatus) {
            $enabled = $data['status'] === 'active';
            ActivityLogger::log(
                $request->user(),
                $enabled ? 'user.enable' : 'user.disable',
                "user:{$user->user_id}",
                ($enabled ? 'Enabled user ' : 'Disabled user ').$user->username
            );
        }

        $user->save();

        // Deactivation must kill active sessions: otherwise a disabled
        // account keeps its token until expiry.
        if (array_key_exists('status', $data) && $data['status'] === 'inactive' && $originalStatus !== 'inactive') {
            $user->tokens()->where('name', 'gpms-api')->delete();
        }

        if (! empty($data['supervisor_teacher_id'])) {
            $this->linkSupervisorTeacher($user, $data['supervisor_teacher_id']);
            ActivityLogger::log($request->user(), 'user.link-supervisor-teacher', "user:{$user->user_id}", "Linked user {$user->username} to supervisor teacher {$data['supervisor_teacher_id']}");
        }

        ActivityLogger::log($request->user(), 'user.update', "user:{$user->user_id}", "Updated user {$user->username}");

        return $this->success(['id' => $user->user_id], 'User updated');
    }

    /**
     * DELETE /api/users/{user} (FR-030) — audit-trail integrity is preserved.
     */
    public function destroy(Request $request, User $user): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        if ($this->isAdminUser($user) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_manage_administrator_accounts', [], 403);
        }

        if ($user->user_id === $request->user()->user_id) {
            return $this->error('errors.you_cannot_delete_your_own_account', [], 409);
        }

        if (DB::table('activity_logs')->where('user_id', $user->user_id)->exists()) {
            return $this->error('errors.user_is_referenced_by_audit_records_and_cannot_be_deleted', [], 409);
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
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }

        $data = $request->validate([
            'role_id' => ['required', 'integer', 'exists:roles,role_id'],
            // SEC-019: attaching the teacher scope requires the supervisor
            // record the account will log in as.
            'supervisor_teacher_id' => ['nullable', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
        ]);

        if ($this->isAdminRole($data['role_id']) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_assign_or_change_university_administrators', [], 403);
        }

        $teacherId = $data['supervisor_teacher_id'] ?? null;
        $teacherScoped = $this->isTeacherScoped($user) || $this->grantsTeacherScope([$data['role_id']]);

        if ($teacherScoped) {
            if ($teacherId === null && $this->linkedSupervisorTeacherId($user) === null) {
                return $this->error('errors.supervisor_teacher_link_required_for_supervisor_teacher_accounts', [], 422);
            }
        } elseif ($teacherId !== null) {
            return $this->error('errors.supervisor_teacher_link_requires_the_supervisor_teacher_role', [], 422);
        }

        if ($teacherId !== null && ($error = $this->supervisorRecordError($request->user(), $teacherId, $user))) {
            return $error;
        }

        $user->roles()->syncWithoutDetaching([$data['role_id']]);
        $user->unsetRelation('roles');

        if ($teacherId !== null) {
            $this->linkSupervisorTeacher($user, $teacherId);
            ActivityLogger::log($request->user(), 'user.link-supervisor-teacher', "user:{$user->user_id}", "Linked user {$user->username} to supervisor teacher {$teacherId}");
        }

        ActivityLogger::log($request->user(), 'user.assign-role', "user:{$user->user_id}", "Assigned role {$data['role_id']}");

        return $this->success($user->roles->pluck('role_name'), 'Role assigned');
    }

    /**
     * DELETE /api/users/{user}/roles/{role}
     */
    public function removeRole(Request $request, User $user, Role $role): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }

        if ($this->isAdminRole($role->role_id) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_assign_or_change_university_administrators', [], 403);
        }

        $user->roles()->detach($role->role_id);
        $user->unsetRelation('roles');

        // SEC-019: the link only means anything while the teacher scope is
        // held, and uq_supervisors_user keeps a record for exactly one
        // account — release it so a former teacher does not hold a record
        // they can no longer see students through.
        if (! $this->isTeacherScoped($user) && $this->unlinkSupervisorTeacher($user)) {
            ActivityLogger::log($request->user(), 'user.unlink-supervisor-teacher', "user:{$user->user_id}", "Unlinked user {$user->username} from their supervisor teacher record");
        }

        ActivityLogger::log($request->user(), 'user.remove-role', "user:{$user->user_id}", "Removed role {$role->role_id}");

        return $this->success($user->roles->pluck('role_name'), 'Role removed');
    }

    /**
     * DELETE /api/users/{user}/tokens — admin force-sign-out (SEC).
     *
     * Revokes every Sanctum token the account holds, terminating all its
     * active sessions (single-session policy means at most one). The kicked
     * out browser learns of it on its next request: the 401 clears the
     * session and the login page explains the take-over — no push channel
     * needed. The actor can never sign themselves out this way (use normal
     * logout), and administrator accounts are only force-signed-out by the
     * Super Admin, mirroring update/destroy.
     */
    public function destroyTokens(Request $request, User $user): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        if ($this->isAdminUser($user) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_manage_administrator_accounts', [], 403);
        }
        if ($user->user_id === $request->user()->user_id) {
            return $this->error('errors.you_cannot_sign_out_your_own_account', [], 409);
        }

        $revoked = $user->tokens()->delete();

        ActivityLogger::log(
            $request->user(),
            'user.force-sign-out',
            "user:{$user->user_id}",
            "Force-signed-out user {$user->username} ({$revoked} session(s) terminated)"
        );

        return $this->success(['revoked' => $revoked], 'User signed out');
    }

    /**
     * GET /api/users/{user}/permissions (API Design Spec §6)
     */
    public function permissions(Request $request, User $user): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }

        return $this->success($user->permissionCodes(), 'Permissions retrieved');
    }

    /**
     * POST /api/users/{user}/organizations — attach an organizational scope
     * (university, faculty or department) to a user (FR-019..022).
     *
     * A University System Admin is assigned by attaching a university-level
     * scope row to a user holding the University System Admin role; both
     * steps are gated (scope assignment requires user.update + within-scope
     * org ids; the role itself requires university.manage-admin).
     */
    public function storeOrganization(Request $request, User $user): JsonResponse
    {
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        if ($this->isAdminUser($user) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_change_the_organizational_scope_of_an_administrator', [], 403);
        }

        $data = $this->validateOrganization($request);

        if (! $this->orgWithinScope($request->user(), $data)) {
            return $this->outOfScope();
        }

        if ($error = $this->validateAdminScope($user, $data)) {
            return $this->error($error, [], 422);
        }

        $org = UserOrganization::create(['user_id' => $user->user_id] + $data);

        ActivityLogger::log(
            $request->user(),
            'user.assign-organization',
            "user:{$user->user_id}",
            "Assigned organizational scope {$this->describeScope($data)} to user {$user->username}"
        );

        return $this->success(['id' => $org->user_organization_id], 'Organizational scope assigned', 201);
    }

    /**
     * PUT /api/users/{user}/organizations/{userOrganization} — change an
     * existing organizational scope row.
     */
    public function updateOrganization(Request $request, User $user, UserOrganization $userOrganization): JsonResponse
    {
        if ($userOrganization->user_id !== $user->user_id) {
            return $this->error('errors.organization_scope_does_not_belong_to_this_user', [], 422);
        }
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        if ($this->isAdminUser($user) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_change_the_organizational_scope_of_an_administrator', [], 403);
        }
        // The row being replaced must lie inside the actor's own scope too —
        // canManage() only proves a shared scope, which would otherwise let
        // an actor rewrite another university's assignment.
        if (! $this->orgRowWithinScope($request->user(), $userOrganization)) {
            return $this->outOfScope();
        }

        $data = $this->validateOrganization($request);

        if (! $this->orgWithinScope($request->user(), $data)) {
            return $this->outOfScope();
        }

        if ($error = $this->validateAdminScope($user, $data, $userOrganization->user_organization_id)) {
            return $this->error($error, [], 422);
        }

        $userOrganization->update($data);

        ActivityLogger::log(
            $request->user(),
            'user.update-organization',
            "user:{$user->user_id}",
            "Changed organizational scope of user {$user->username} to {$this->describeScope($data)}"
        );

        return $this->success(['id' => $userOrganization->user_organization_id], 'Organizational scope updated');
    }

    /**
     * DELETE /api/users/{user}/organizations/{userOrganization}
     */
    public function destroyOrganization(Request $request, User $user, UserOrganization $userOrganization): JsonResponse
    {
        if ($userOrganization->user_id !== $user->user_id) {
            return $this->error('errors.organization_scope_does_not_belong_to_this_user', [], 422);
        }
        if (! $this->canManage($request->user(), $user)) {
            return $this->outOfScope();
        }
        if ($this->isAdminUser($user) && ! $this->mayManageAdmins($request->user())) {
            return $this->error('errors.only_a_super_admin_may_change_the_organizational_scope_of_an_administrator', [], 403);
        }
        // canManage() only proves a shared scope: without this the actor
        // could delete a row belonging to another university.
        if (! $this->orgRowWithinScope($request->user(), $userOrganization)) {
            return $this->outOfScope();
        }

        ActivityLogger::log(
            $request->user(),
            'user.remove-organization',
            "user:{$user->user_id}",
            "Removed organizational scope from user {$user->username}"
        );

        $userOrganization->delete();

        return $this->success([], 'Organizational scope removed');
    }

    /**
     * Whether the acting user may manage the target user. System scope sees
     * everyone; otherwise the target must share at least one university,
     * faculty or department with the actor (SUPER ADMIN REQUIREMENT §3, §5).
     *
     * A target with no organizational scope at all shares nothing by
     * definition, so it is treated as claimable by any scoped actor. Without
     * that fallback an account whose last scope row was removed (or that was
     * created without one) becomes manageable only by the Super Admin.
     */
    private function canManage(User $actor, User $target): bool
    {
        if ($actor->user_id === $target->user_id) {
            return true;
        }
        if (OrgScopeService::hasSystemScope($actor)) {
            return true;
        }

        $targetIds = [
            OrgScopeService::allowedUniversityIds($target),
            OrgScopeService::allowedFacultyIds($target),
            OrgScopeService::allowedDepartmentIds($target),
        ];
        $actorIds = [
            OrgScopeService::allowedUniversityIds($actor),
            OrgScopeService::allowedFacultyIds($actor),
            OrgScopeService::allowedDepartmentIds($actor),
        ];

        $targetScoped = $targetIds[0] !== [] || $targetIds[1] !== [] || $targetIds[2] !== [];
        if (! $targetScoped) {
            // Only an actor who actually holds a scope may claim unassigned
            // accounts — a user without scope still sees/manages only self.
            return $actorIds[0] !== [] || $actorIds[1] !== [] || $actorIds[2] !== [];
        }

        for ($i = 0; $i < count($targetIds); $i++) {
            if (array_intersect($targetIds[$i], $actorIds[$i]) !== []) {
                return true;
            }
        }

        return false;
    }

    private function isAdminRole(int $roleId): bool
    {
        return in_array($roleId, $this->adminRoleIds(), true);
    }

    /**
     * Whether the actor may assign the given roles. Anyone may assign
     * non-administrator roles; administrator roles require the
     * university.manage-admin permission (Super Admin only).
     *
     * @param  int[]  $roleIds
     */
    private function mayAssignRoles(User $actor, array $roleIds): bool
    {
        if ($this->mayManageAdmins($actor)) {
            return true;
        }

        return array_intersect($roleIds, $this->adminRoleIds()) === [];
    }

    /**
     * Role ids granting the SEC-019 teacher scope (assigned students only).
     * Detected through the permission rather than the role name, so a
     * renamed or hand-built supervisor role keeps working — the same reason
     * OrgScopeService keys the scope off `teacher.assigned-only`.
     *
     * @return int[]
     */
    private function teacherScopeRoleIds(): array
    {
        return Role::query()
            ->whereHas('permissions', fn ($q) => $q->where('permissions.permission_name', OrgScopeService::TEACHER_SCOPE_PERMISSION))
            ->pluck('role_id')
            ->all();
    }

    /** @param int[] $roleIds */
    private function grantsTeacherScope(array $roleIds): bool
    {
        return $roleIds !== [] && array_intersect($roleIds, $this->teacherScopeRoleIds()) !== [];
    }

    private function isTeacherScoped(User $user): bool
    {
        return $user->roles()->whereIn('roles.role_id', $this->teacherScopeRoleIds())->exists();
    }

    /**
     * The supervisor record the account is currently linked to (SEC-019).
     * supervisor_teachers.user_id is UNIQUE, so there is at most one.
     */
    private function linkedSupervisorTeacherId(User $user): ?int
    {
        return SupervisorTeacher::query()->where('user_id', $user->user_id)->value('supervisor_teacher_id');
    }

    /**
     * Validate that the actor may point an account at this supervisor record:
     * the record must lie inside the actor's own organizational scope, and it
     * must be free (or already belong to the account being edited).
     */
    private function supervisorRecordError(User $actor, int $teacherId, ?User $target): ?JsonResponse
    {
        $teacher = SupervisorTeacher::find($teacherId);

        if ($teacher === null) {
            // The `exists` rule already rejects unknown ids — fail closed here
            // too so a concurrent delete can never write a dangling link.
            return $this->error('errors.supervisor_teacher_not_found', [], 422);
        }

        if (! OrgScopeService::canAccess($actor, 'department', $teacher->department_id)) {
            return $this->error('errors.supervisor_teacher_outside_your_organizational_scope', [], 403);
        }

        if ($teacher->user_id !== null && $teacher->user_id !== $target?->user_id) {
            return $this->error('errors.supervisor_teacher_is_already_linked_to_another_user', [], 422);
        }

        return null;
    }

    /**
     * Point the account at a supervisor record, releasing whatever record it
     * held before — uq_supervisors_user allows one account per record, so
     * switching records without releasing first would trip the unique key.
     */
    private function linkSupervisorTeacher(User $user, int $teacherId): void
    {
        $this->unlinkSupervisorTeacher($user);

        SupervisorTeacher::where('supervisor_teacher_id', $teacherId)->update(['user_id' => $user->user_id]);
    }

    /** @return bool whether a link was actually released */
    private function unlinkSupervisorTeacher(User $user): bool
    {
        return SupervisorTeacher::where('user_id', $user->user_id)->update(['user_id' => null]) > 0;
    }

    /**
     * Whether the target user holds an administrator role (Super Admin,
     * University System Admin or University Admin). Managing such accounts
     * — editing, deleting or changing their organizational scope — is
     * reserved for the Super Admin (SUPER ADMIN REQUIREMENT §1, §2).
     */
    private function isAdminUser(User $target): bool
    {
        return $target->roles->pluck('role_id')->intersect($this->adminRoleIds())->isNotEmpty();
    }

    /**
     * SUPER ADMIN REQUIREMENT §2: an administrator is associated with one
     * specific university. Enforce that admin accounts hold exactly one
     * university-level scope row — no second university, and no faculty or
     * department scope in place of the university. The row being updated
     * (when provided) is excluded so an admin can be moved between
     * universities.
     *
     * @param  array{university_id?: int, faculty_id?: int, department_id?: int}  $data
     */
    private function validateAdminScope(User $target, array $data, ?int $excludeOrgId = null): ?string
    {
        if (! $this->isAdminUser($target)) {
            return null;
        }

        if (! isset($data['university_id'])) {
            return 'errors.administrator_accounts_must_be_assigned_a_university_scope';
        }

        $hasOtherScope = $target->organizations()
            ->when($excludeOrgId, fn ($q) => $q->where('user_organization_id', '!=', $excludeOrgId))
            ->exists();

        if ($hasOtherScope) {
            return 'errors.an_administrator_can_be_assigned_to_only_one_university';
        }

        return null;
    }

    private function mayManageAdmins(User $actor): bool
    {
        return $actor->hasPermission('university.manage-admin');
    }

    /**
     * Validate that exactly one of university_id / faculty_id /
     * department_id is provided (scope rows are single-level).
     *
     * @return array{university_id?: int, faculty_id?: int, department_id?: int}
     */
    private function validateOrganization(Request $request): array
    {
        $data = $request->validate([
            'university_id' => ['nullable', 'integer', 'exists:universities,university_id'],
            'faculty_id'    => ['nullable', 'integer', 'exists:faculties,faculty_id'],
            'department_id' => ['nullable', 'integer', 'exists:departments,department_id'],
        ]);

        $levels = array_filter($data);

        if ($levels === []) {
            abort(422, __('Provide a university, faculty or department scope'));
        }
        if (count($levels) > 1) {
            abort(422, __('Provide exactly one organizational level (university, faculty or department)'));
        }

        return $data;
    }

    /**
     * @param  array{university_id?: int, faculty_id?: int, department_id?: int}  $data
     */
    private function orgWithinScope(User $actor, array $data): bool
    {
        if (OrgScopeService::hasSystemScope($actor)) {
            return true;
        }

        // Keys arrive as university_id / faculty_id / department_id —
        // OrgScopeService::canAccess expects the bare level name.
        $level = str_replace('_id', '', (string) key($data));
        $id = (int) $data[key($data)];

        return OrgScopeService::canAccess($actor, $level, $id);
    }

    /**
     * Whether an EXISTING scope row lies inside the actor's own scope.
     * canManage() only proves the actor shares some scope with the target
     * user, so it is not enough on its own: an actor sharing a department
     * could otherwise rewrite or delete the target's scope row in a
     * different university. Exactly one level is set (SEC-015 CHECK), so the
     * first non-null column decides; a malformed row fails closed.
     */
    private function orgRowWithinScope(User $actor, UserOrganization $row): bool
    {
        if (OrgScopeService::hasSystemScope($actor)) {
            return true;
        }

        foreach (['university_id' => 'university', 'faculty_id' => 'faculty', 'department_id' => 'department'] as $column => $level) {
            if ($row->{$column} !== null) {
                return OrgScopeService::canAccess($actor, $level, (int) $row->{$column});
            }
        }

        return false;
    }

    /**
     * @param  array{university_id?: int, faculty_id?: int, department_id?: int}  $data
     */
    private function describeScope(array $data): string
    {
        $level = key($data);

        return "{$level}#{$data[$level]}";
    }

    private function outOfScope(): JsonResponse
    {
        return $this->error('errors.access_outside_your_organizational_scope', [], 403);
    }
}
