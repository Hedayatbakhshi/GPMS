<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DepartmentController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/departments — scoped to the user's organizational scope.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Department::query()
            ->whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))
            ->with('faculty');

        if ($request->filled('search')) {
            $query->where('department_name', 'like', '%'.$this->escapeLike($request->input('search')).'%');
        }
        if ($request->filled('faculty_id')) {
            $query->where('faculty_id', $request->integer('faculty_id'));
        }

        $departments = $query->orderBy('department_name')->paginate((int) $request->input('per_page', 15));

        return $this->success($departments, 'Departments retrieved');
    }

    /**
     * POST /api/departments (FR-065)
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'faculty_id'      => ['required', 'integer', 'exists:faculties,faculty_id'],
            'department_name' => ['required', 'string', 'min:2', 'max:255'],
            'status'          => ['sometimes', 'in:active,inactive'],
        ]);

        if (! OrgScopeService::canAccess($request->user(), 'faculty', $data['faculty_id'])) {
            return $this->error('errors.faculty_outside_your_organizational_scope', [], 403);
        }

        try {
            $department = Department::create($data);
        } catch (QueryException) {
            return $this->error('errors.a_department_with_this_name_already_exists_in_the_faculty', [], 409);
        }

        ActivityLogger::log($request->user(), 'department.create', "department:{$department->department_id}", "Created department {$department->department_name}");

        return $this->success(['id' => $department->department_id], 'Department created', 201);
    }

    /**
     * GET /api/departments/{department}
     */
    public function show(Request $request, Department $department): JsonResponse
    {
        return $this->success($department->load('faculty'), 'Department retrieved');
    }

    /**
     * PUT /api/departments/{department} (FR-066)
     */
    public function update(Request $request, Department $department): JsonResponse
    {
        $data = $request->validate([
            'department_name' => ['sometimes', 'string', 'min:2', 'max:255'],
            'status'          => ['sometimes', 'in:active,inactive'],
        ]);

        try {
            $department->update($data);
        } catch (QueryException) {
            return $this->error('errors.a_department_with_this_name_already_exists_in_the_faculty', [], 409);
        }

        ActivityLogger::log($request->user(), 'department.update', "department:{$department->department_id}", "Updated department {$department->department_name}");

        return $this->success(['id' => $department->department_id], 'Department updated');
    }

    /**
     * DELETE /api/departments/{department} — blocked when student programs
     * exist (FR-067).
     */
    public function destroy(Request $request, Department $department): JsonResponse
    {
        if ($department->studentPrograms()->exists()) {
            return $this->error('errors.department_has_student_programs_and_cannot_be_deleted', [], 409);
        }

        $department->delete();

        ActivityLogger::log($request->user(), 'department.delete', "department:{$department->department_id}", "Deleted department {$department->department_name}");

        return $this->success([], 'Department deleted');
    }

    /**
     * GET /api/departments/{department}/students (FR-068)
     */
    public function students(Request $request, Department $department): JsonResponse
    {
        $programs = $department->studentPrograms()->with('student', 'degree')->get();

        return $this->success($programs, 'Graduate students retrieved');
    }

    /**
     * GET /api/departments/{department}/supervisors (FR-069)
     */
    public function supervisors(Request $request, Department $department): JsonResponse
    {
        return $this->success(
            $department->supervisorTeachers()->orderBy('name')->get(),
            'Supervisor teachers retrieved'
        );
    }
}
