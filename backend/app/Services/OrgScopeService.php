<?php

namespace App\Services;

use App\Models\Department;
use App\Models\Faculty;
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
}
