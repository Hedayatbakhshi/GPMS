<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Faculty;
use App\Models\Role;
use App\Models\StudentProgram;
use App\Models\SupervisorTeacher;
use App\Models\University;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Hierarchical organizational access control (SEC-013..019).
 *
 * Each user belongs to organizational scopes via user_organizations. The
 * deepest level assigned governs access:
 *   - department scope  → that department (and its data) only
 *   - faculty scope     → every department within the faculty
 *   - university scope  → everything within the university
 * A user may hold multiple scope rows (e.g. across universities).
 *
 * System scope is granted by the `system.admin` permission (SUPER ADMIN
 * REQUIREMENT): the Super Admin operates independently of any university,
 * so every organization is considered allowed regardless of
 * user_organizations rows. Detecting it via a permission rather than the
 * role name keeps the scope intact even if roles are renamed.
 */
class OrgScopeService
{
    /** Permission granting system-wide (cross-university) visibility. */
    public const SYSTEM_SCOPE_PERMISSION = 'system.admin';

    /**
     * Permission marking the SEC-019 scope: a Supervisor Teacher accesses
     * only their assigned Student Programs (and related records), not the
     * whole department. Granted only to the Supervisor Teacher role.
     */
    public const TEACHER_SCOPE_PERMISSION = 'teacher.assigned-only';

    /**
     * Permissions that designate an administrator account — the Super Admin,
     * University System Admin and University Admin roles (SUPER ADMIN
     * REQUIREMENT §1, §2). Every role that may administer user accounts
     * holds at least one of these; the seed deliberately grants none of them
     * to Faculty Admin, Department Admin, Teaching Administration or
     * Supervisor Teacher.
     *
     * Detection is by permission, never by role name: role_name is a label
     * an administrator may edit, and a renamed "Super Admin" must not
     * silently stop being a protected account.
     */
    public const ADMIN_ROLE_PERMISSIONS = [
        'user.view',
        'user.create',
        'user.update',
        'user.delete',
        'user.activate',
    ];

    /**
     * Role ids that designate an administrator account.
     *
     * @return int[]
     */
    public static function adminRoleIds(): array
    {
        return Role::query()
            ->whereHas('permissions', fn ($q) => $q->whereIn('permissions.permission_name', self::ADMIN_ROLE_PERMISSIONS))
            ->pluck('role_id')
            ->all();
    }

    /**
     * True when the user holds the system-level scope (SUPER ADMIN
     * REQUIREMENT §1).
     */
    public static function hasSystemScope(User $user): bool
    {
        return $user->hasPermission(self::SYSTEM_SCOPE_PERMISSION);
    }

    public static function organizations(User $user): Collection
    {
        return $user->organizations()
            ->with(['university.faculties.departments', 'faculty.departments', 'department.faculty.university'])
            ->get();
    }

    /** @return int[] */
    public static function allowedUniversityIds(User $user): array
    {
        if (self::hasSystemScope($user)) {
            return University::query()->pluck('university_id')->all();
        }

        $ids = [];

        foreach (self::organizations($user) as $org) {
            if ($org->university_id) {
                $ids[] = $org->university_id;
            }
            if ($org->faculty) {
                $ids[] = $org->faculty->university_id;
            }
            if ($org->department?->faculty) {
                $ids[] = $org->department->faculty->university_id;
            }
        }

        return array_values(array_unique(array_filter($ids)));
    }

    /** @return int[] */
    public static function allowedFacultyIds(User $user): array
    {
        if (self::hasSystemScope($user)) {
            return Faculty::query()->pluck('faculty_id')->all();
        }

        $ids = [];

        foreach (self::organizations($user) as $org) {
            if ($org->faculty_id) {
                $ids[] = $org->faculty_id;
            }
            if ($org->department?->faculty_id) {
                $ids[] = $org->department->faculty_id;
            }
            if ($org->university) {
                foreach ($org->university->faculties as $faculty) {
                    $ids[] = $faculty->faculty_id;
                }
            }
        }

        return array_values(array_unique(array_filter($ids)));
    }

    /** @return int[] */
    public static function allowedDepartmentIds(User $user): array
    {
        if (self::hasSystemScope($user)) {
            return Department::query()->pluck('department_id')->all();
        }

        $ids = [];

        foreach (self::organizations($user) as $org) {
            if ($org->department_id) {
                $ids[] = $org->department_id;
            }
            if ($org->faculty) {
                foreach ($org->faculty->departments as $department) {
                    $ids[] = $department->department_id;
                }
            }
            if ($org->university) {
                foreach ($org->university->faculties as $faculty) {
                    foreach ($faculty->departments as $department) {
                        $ids[] = $department->department_id;
                    }
                }
            }
        }

        return array_values(array_unique(array_filter($ids)));
    }

    public static function canAccess(User $user, string $level, int $id): bool
    {
        if (self::hasSystemScope($user)) {
            return true;
        }

        return match ($level) {
            'university' => in_array($id, self::allowedUniversityIds($user), true),
            'faculty'    => in_array($id, self::allowedFacultyIds($user), true),
            'department' => in_array($id, self::allowedDepartmentIds($user), true),
            default      => false,
        };
    }

    /**
     * True when the user holds the SEC-019 teacher scope (assigned students
     * only). Detected via a permission, mirroring the system scope marker.
     *
     * System-scope users (Super Admin) hold EVERY permission — including
     * teacher.assigned-only — so they must be excluded here, otherwise the
     * Super Admin would be treated as an assigned-students-only teacher
     * (and see almost no students).
     */
    public static function isAssignedStudentsOnly(User $user): bool
    {
        return ! self::hasSystemScope($user) && $user->hasPermission(self::TEACHER_SCOPE_PERMISSION);
    }

    /**
     * The Supervisor Teacher record linked to a user account (via the
     * supervisor_teachers.user_id column added for SEC-019).
     */
    public static function supervisorTeacherFor(User $user): ?SupervisorTeacher
    {
        return SupervisorTeacher::query()->where('user_id', $user->user_id)->first();
    }

    /**
     * SEC-019: the set of Student Programs assigned to the user's supervisor
     * record. Returns null when the user is NOT teacher-scoped (their scope
     * stays department-level), and an empty array when the user is
     * teacher-scoped but has no linked supervisor record (nothing visible).
     *
     * @return int[]|null
     */
    public static function allowedStudentProgramIds(User $user): ?array
    {
        if (! self::isAssignedStudentsOnly($user)) {
            return null;
        }

        $teacher = self::supervisorTeacherFor($user);
        if ($teacher === null) {
            return [];
        }

        return StudentProgram::query()
            ->where('supervisor_teacher_id', $teacher->supervisor_teacher_id)
            ->pluck('student_program_id')
            ->all();
    }

    /**
     * Apply the user's scope to a StudentProgram query. Works both on a
     * StudentProgram model query and inside a whereHas('studentProgram', ...)
     * subquery:
     *   - system scope (Super Admin)      → no filter
     *   - Supervisor Teacher (SEC-019)    → assigned programs only
     *   - everyone else (SEC-013..018)    → department scope
     */
    public static function scopeStudentProgramQuery($query, User $user): void
    {
        if (self::hasSystemScope($user)) {
            return;
        }

        $programIds = self::allowedStudentProgramIds($user);
        if ($programIds !== null) {
            $query->whereIn('student_program_id', $programIds);

            return;
        }

        $query->whereIn('department_id', self::allowedDepartmentIds($user));
    }

    public static function canAccessStudentProgram(User $user, StudentProgram $program): bool
    {
        if (self::hasSystemScope($user)) {
            return true;
        }

        $programIds = self::allowedStudentProgramIds($user);
        if ($programIds !== null) {
            return in_array($program->student_program_id, $programIds, true);
        }

        return in_array($program->department_id, self::allowedDepartmentIds($user), true);
    }
}
