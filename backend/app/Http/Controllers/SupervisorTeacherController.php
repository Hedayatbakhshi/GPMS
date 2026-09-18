<?php

namespace App\Http\Controllers;

use App\Models\SupervisorTeacher;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SupervisorTeacherController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/supervisor-teachers — scoped to the user's departments.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = SupervisorTeacher::query()
            ->whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))
            ->with('department');

        if ($request->filled('search')) {
            $query->where('name', 'like', '%'.$this->escapeLike($request->input('search')).'%');
        }
        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }

        $teachers = $query->orderBy('name')->paginate((int) $request->input('per_page', 15));

        return $this->success($teachers, 'Supervisor teachers retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'department_id'       => ['required', 'integer', 'exists:departments,department_id'],
            'name'                => ['required', 'string', 'min:2', 'max:150'],
            'last_name'           => ['nullable', 'string', 'max:150'],
            'gender'              => ['nullable', 'in:MALE,FEMALE'],
            'academic_degree'     => ['nullable', 'in:MASTER,PHD'],
            'specialization'      => ['nullable', 'string', 'max:255'],
            'academic_rank'       => ['nullable', 'in:pohanyar,pohandoy,pohanwal,pohand'],
            'contact_information' => ['nullable', 'string', 'max:100'],
        ]);

        if (! OrgScopeService::canAccess($request->user(), 'department', $data['department_id'])) {
            return $this->error('errors.department_outside_your_organizational_scope', [], 403);
        }

        $teacher = SupervisorTeacher::create($data);

        ActivityLogger::log($request->user(), 'supervisor-teacher.create', "supervisor_teacher:{$teacher->supervisor_teacher_id}", "Created supervisor teacher {$teacher->name}");

        return $this->success(['id' => $teacher->supervisor_teacher_id], 'Supervisor teacher created', 201);
    }

    public function show(Request $request, SupervisorTeacher $supervisorTeacher): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $supervisorTeacher->department_id)) {
            return $this->error('errors.supervisor_teacher_outside_your_organizational_scope', [], 403);
        }

        return $this->success($supervisorTeacher->load('department'), 'Supervisor teacher retrieved');
    }

    public function update(Request $request, SupervisorTeacher $supervisorTeacher): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $supervisorTeacher->department_id)) {
            return $this->error('errors.supervisor_teacher_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'name'                => ['sometimes', 'string', 'min:2', 'max:150'],
            'last_name'           => ['sometimes', 'nullable', 'string', 'max:150'],
            'gender'              => ['sometimes', 'nullable', 'in:MALE,FEMALE'],
            'academic_degree'     => ['sometimes', 'nullable', 'in:MASTER,PHD'],
            'specialization'      => ['sometimes', 'nullable', 'string', 'max:255'],
            'academic_rank'       => ['sometimes', 'nullable', 'in:pohanyar,pohandoy,pohanwal,pohand'],
            'contact_information' => ['sometimes', 'nullable', 'string', 'max:100'],
        ]);

        $supervisorTeacher->update($data);

        ActivityLogger::log($request->user(), 'supervisor-teacher.update', "supervisor_teacher:{$supervisorTeacher->supervisor_teacher_id}", "Updated supervisor teacher {$supervisorTeacher->name}");

        return $this->success(['id' => $supervisorTeacher->supervisor_teacher_id], 'Supervisor teacher updated');
    }

    /**
     * DELETE /api/supervisor-teachers/{supervisor_teacher} — blocked while
     * assigned to active student programs (FR-104).
     */
    public function destroy(Request $request, SupervisorTeacher $supervisorTeacher): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $supervisorTeacher->department_id)) {
            return $this->error('errors.supervisor_teacher_outside_your_organizational_scope', [], 403);
        }

        if ($supervisorTeacher->studentPrograms()->where('academic_status', 'active')->exists()) {
            return $this->error('errors.supervisor_teacher_is_assigned_to_active_student_programs_and_cannot_be_deleted', [], 409);
        }

        try {
            $supervisorTeacher->delete();
        } catch (QueryException) {
            // FK RESTRICT (student programs incl. non-active, suggested
            // supervisors, committee members, referees) — never leak raw SQL.
            return $this->error('errors.supervisor_teacher_has_linked_records_and_cannot_be_deleted', [], 409);
        }

        ActivityLogger::log($request->user(), 'supervisor-teacher.delete', "supervisor_teacher:{$supervisorTeacher->supervisor_teacher_id}", "Deleted supervisor teacher {$supervisorTeacher->name}");

        return $this->success([], 'Supervisor teacher deleted');
    }

    /**
     * GET /api/supervisor-teachers/{supervisor_teacher}/students (FR-103)
     * SEC-019: only users whose scope covers the teacher's department may
     * list the teacher's assigned students.
     */
    public function students(Request $request, SupervisorTeacher $supervisorTeacher): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $supervisorTeacher->department_id)) {
            return $this->error('errors.supervisor_teacher_outside_your_organizational_scope', [], 403);
        }

        $programs = $supervisorTeacher->studentPrograms()->with('student', 'degree')->get();

        return $this->success($programs, 'Assigned students retrieved');
    }
}
