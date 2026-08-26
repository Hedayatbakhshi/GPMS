<?php

namespace App\Http\Controllers;

use App\Models\Degree;
use App\Models\Student;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class StudentController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/students — search/filter by name, registration number,
     * department and degree (FR-090), scoped to the user's departments.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Student::query()
            // SEC-013/019: enrolled students are shown within the user's scope.
            // Supervisor Teachers see only the students of their assigned
            // programs; others see their allowed departments (plus students not
            // yet enrolled in any program, so they can be enrolled later).
            ->when(OrgScopeService::isAssignedStudentsOnly($user), function ($q) use ($user) {
                $teacher = OrgScopeService::supervisorTeacherFor($user);
                $q->whereHas('studentPrograms', fn ($q) => $q->where('supervisor_teacher_id', $teacher?->supervisor_teacher_id));
            }, function ($q) use ($user) {
                $allowedDepartments = OrgScopeService::allowedDepartmentIds($user);
                $q->where(function ($q) use ($allowedDepartments) {
                    $q->whereHas('studentPrograms', fn ($q) => $q->whereIn('department_id', $allowedDepartments))
                        ->orDoesntHave('studentPrograms');
                });
            })
            ->with(['studentPrograms.department', 'studentPrograms.degree']);

        if ($request->filled('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('name', 'like', "%{$request->input('search')}%")
                    ->orWhere('registration_number', 'like', "%{$request->input('search')}%");
            });
        }
        if ($request->filled('department_id')) {
            $query->whereHas('studentPrograms', fn ($q) => $q->where('department_id', $request->integer('department_id')));
        }
        if ($request->filled('degree_id')) {
            $query->whereHas('studentPrograms', fn ($q) => $q->where('degree_id', $request->integer('degree_id')));
        }

        $students = $query->orderBy('name')->paginate((int) $request->input('per_page', 15));

        return $this->success($students, 'Students retrieved');
    }

    /**
     * POST /api/students (FR-086..088)
     *
     * The ID (registration_number) behaviour depends on the degree being
     * registered for:
     *  - Master's degrees: the ID is entered manually by the authorized
     *    registrar (validated for uniqueness) — never generated.
     *  - PhD (doctoral) degrees: the ID is always system-generated as
     *    STU-YYYY-NNNN (e.g. STU-2026-0001); any client-provided value is
     *    ignored.
     *  - No degree given: rejected with a validation error.
     * A lockForUpdate inside a transaction makes concurrent registrations
     * race-safe.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name'                => ['required', 'string', 'min:2', 'max:150'],
            'father_name'         => ['nullable', 'string', 'max:150'],
            'last_name'           => ['nullable', 'string', 'max:150'],
            'contact_information' => ['nullable', 'string', 'max:100'],
            'email'               => ['nullable', 'email', 'max:255', 'unique:students,email'],
            'degree_id'           => ['required', 'integer', 'exists:degrees,degree_id'],
            'registration_number' => ['nullable', 'string', 'max:50', 'regex:/^[A-Za-z0-9.\/\-]+$/', 'unique:students,registration_number'],
        ]);

        $degree = Degree::findOrFail($data['degree_id']);
        $isDoctoral = $degree->level === 'phd';

        if (! $isDoctoral) {
            // Master's level: manual ID is mandatory and comes from the client.
            if (empty($data['registration_number'])) {
                return $this->error('Registration number is required when registering a master\'s student', [], 422);
            }
        } else {
            // Doctoral: the system generates the ID.
            unset($data['registration_number']);
        }

        $student = DB::transaction(function () use ($data) {
            unset($data['degree_id']);

            if (empty($data['registration_number'])) {
                $data['registration_number'] = $this->nextRegistrationNumber();
            }

            return Student::create($data);
        });

        ActivityLogger::log($request->user(), 'student.create', "student:{$student->student_id}", "Registered student {$student->name}");

        return $this->success([
            'id'                  => $student->student_id,
            'registration_number' => $student->registration_number,
        ], 'Student registered', 201);
    }

    public function show(Request $request, Student $student): JsonResponse
    {
        if (! $this->studentInScope($request->user(), $student)) {
            return $this->error('Student outside your organizational scope', [], 403);
        }

        return $this->success($student->load('studentPrograms'), 'Student retrieved');
    }

    /**
     * PUT /api/students/{student} (FR-089)
     *
     * registration_number is system-generated and cannot be changed here.
     */
    public function update(Request $request, Student $student): JsonResponse
    {
        if (! $this->studentInScope($request->user(), $student)) {
            return $this->error('Student outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'name'                => ['sometimes', 'string', 'min:2', 'max:150'],
            'father_name'         => ['sometimes', 'nullable', 'string', 'max:150'],
            'last_name'           => ['sometimes', 'nullable', 'string', 'max:150'],
            'contact_information' => ['sometimes', 'nullable', 'string', 'max:100'],
            'email'               => ['sometimes', 'nullable', 'email', 'max:255', 'unique:students,email,' . $student->student_id . ',student_id'],
        ]);

        $student->update($data);

        ActivityLogger::log($request->user(), 'student.update', "student:{$student->student_id}", "Updated student {$student->name}");

        return $this->success(['id' => $student->student_id], 'Student updated');
    }

    /**
     * DELETE /api/students/{student} — blocked while a student program exists.
     */
    public function destroy(Request $request, Student $student): JsonResponse
    {
        if (! $this->studentInScope($request->user(), $student)) {
            return $this->error('Student outside your organizational scope', [], 403);
        }

        if ($student->studentPrograms()->exists()) {
            return $this->error('Student is enrolled in a program and cannot be deleted', [], 409);
        }

        $student->delete();

        ActivityLogger::log($request->user(), 'student.delete', "student:{$student->student_id}", "Deleted student {$student->name}");

        return $this->success([], 'Student deleted');
    }

    /**
     * Build the next registration number for the current year, e.g.
     * STU-2026-0001, STU-2026-0002. The lockForUpdate keeps two concurrent
     * registrations from producing the same number.
     */
    private function nextRegistrationNumber(): string
    {
        $prefix = 'STU-'.now()->year.'-';

        $last = DB::table('students')
            ->where('registration_number', 'like', $prefix.'%')
            ->lockForUpdate()
            ->orderByDesc('registration_number')
            ->value('registration_number');

        $sequence = $last
            ? ((int) substr($last, -4)) + 1
            : 1;

        return $prefix.str_pad((string) $sequence, 4, '0', STR_PAD_LEFT);
    }

    /**
     * SEC-013/019: a student is within the user's scope when at least one of
     * their enrolled programs belongs to an allowed department. Students not
     * yet enrolled in any program are visible to anyone with student.view.
     */
    private function studentInScope(User $user, Student $student): bool
    {
        if (OrgScopeService::isAssignedStudentsOnly($user)) {
            $teacher = OrgScopeService::supervisorTeacherFor($user);

            return $student->studentPrograms()->where('supervisor_teacher_id', $teacher?->supervisor_teacher_id)->exists();
        }

        $departments = $student->studentPrograms->pluck('department_id')->all();

        if (empty($departments)) {
            return true;
        }

        return count(array_intersect($departments, OrgScopeService::allowedDepartmentIds($user))) > 0;
    }
}
