<?php

namespace App\Http\Controllers;

use App\Models\Student;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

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
            $search = $this->escapeLike($request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('registration_number', 'like', "%{$search}%");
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
     * The registration number is NOT generated here: it is assigned manually
     * by the registrar at enrollment time (see StudentProgramController),
     * because the number encodes the degree program (e.g. an MS prefix for a
     * master's student who later re-registers for a PhD). A student can
     * therefore be created without one; the column is nullable.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name'                        => ['required', 'string', 'min:2', 'max:150'],
            'father_name'                 => ['nullable', 'string', 'max:150'],
            'grandfather_name'            => ['nullable', 'string', 'max:150'],
            'last_name'                   => ['nullable', 'string', 'max:150'],
            'name_dari'                   => ['nullable', 'string', 'max:150'],
            'name_english'                => ['nullable', 'string', 'max:150'],
            'last_name_english'           => ['nullable', 'string', 'max:150'],
            'father_name_english'         => ['nullable', 'string', 'max:150'],
            'grandfather_name_english'    => ['nullable', 'string', 'max:150'],
            'contact_information'         => ['nullable', 'string', 'max:100'],
            'email'                       => ['nullable', 'email', 'max:255', 'unique:students,email'],
            'date_of_birth'               => ['nullable', 'date'],
            'birthplace'                  => ['nullable', 'string', 'max:255'],
            'birthplace_dari'             => ['nullable', 'string', 'max:255'],
            'birthplace_english'          => ['nullable', 'string', 'max:255'],
            'province_dari'               => ['nullable', 'string', 'max:100'],
            'province_english'            => ['nullable', 'string', 'max:100'],
            'permanent_province'          => ['nullable', 'string', 'max:100'],
            'permanent_district'          => ['nullable', 'string', 'max:100'],
            'permanent_village'           => ['nullable', 'string', 'max:255'],
            'current_province'            => ['nullable', 'string', 'max:100'],
            'current_district'            => ['nullable', 'string', 'max:100'],
            'current_village'             => ['nullable', 'string', 'max:255'],
            'tazkira_number'              => ['nullable', 'string', 'max:50'],
            'tazkira_volume'              => ['nullable', 'string', 'max:50'],
            'tazkira_page'                => ['nullable', 'string', 'max:50'],
            'tazkira_registration_number' => ['nullable', 'string', 'max:50'],
            'tazkira_electronic'          => ['nullable', 'string', 'max:100'],
            'bachelor_institution'        => ['nullable', 'string', 'max:255'],
            'bachelor_field'              => ['nullable', 'string', 'max:255'],
            'bachelor_graduation_year'    => ['nullable', 'integer', 'min:1300', 'max:2100'],
            'admission_year'              => ['nullable', 'integer', 'min:1300', 'max:2100'],
            'concours_score'              => ['nullable', 'numeric', 'min:0', 'max:999.99'],
            'master_institution'          => ['nullable', 'string', 'max:255'],
            'master_field'                => ['nullable', 'string', 'max:255'],
            'master_graduation_year'      => ['nullable', 'integer', 'min:1300', 'max:2100'],
            'master_admission_year'       => ['nullable', 'integer', 'min:1300', 'max:2100'],
            'job_title'                   => ['nullable', 'string', 'max:255'],
            'workplace'                   => ['nullable', 'string', 'max:255'],
            'ministry'                    => ['nullable', 'string', 'max:255'],
            'office_location'             => ['nullable', 'string', 'max:255'],
            'emergency_contact_name'      => ['nullable', 'string', 'max:150'],
            'emergency_contact_relationship' => ['nullable', 'string', 'max:100'],
            'emergency_contact_phone'     => ['nullable', 'string', 'max:50'],
            'emergency_contact_address'   => ['nullable', 'string', 'max:500'],
            'gender'                      => ['nullable', 'string', 'max:20'],
            'registration_number'         => ['nullable', 'string', 'max:50', 'regex:/^[A-Za-z0-9.\/\-]+$/', 'unique:students,registration_number'],
            // SEC: the photo is validated by CONTENT — `image` and `mimes`
            // inspect the file's real bytes (finfo), never the client-supplied
            // name. Allowed: jpg, jpeg, png, gif, webp up to 5 MB.
            'photo'                       => ['nullable', 'image', 'mimes:jpg,jpeg,png,gif,webp', 'max:5120'],
        ]);

        // Handle photo upload
        if ($request->hasFile('photo')) {
            $data['photo_path'] = $this->storeStudentPhoto($request->file('photo'), 'student_'.time().'_'.uniqid());
        }
        unset($data['photo']);

        $student = Student::create($data);

        ActivityLogger::log($request->user(), 'student.create', "student:{$student->student_id}", "Registered student {$student->name}");

        return $this->success([
            'id'                  => $student->student_id,
            'registration_number' => $student->registration_number,
        ], 'Student registered', 201);
    }

    public function show(Request $request, Student $student): JsonResponse
    {
        if (! $this->studentInScope($request->user(), $student)) {
            return $this->error('errors.student_outside_your_organizational_scope', [], 403);
        }

        // Include the program's org chain so the printable student form can
        // render university/faculty/department, degree and thesis data from
        // real records (no duplicate fields).
        return $this->success($student->load([
            'studentPrograms.department.faculty.university',
            'studentPrograms.degree',
            'studentPrograms.supervisorTeacher',
            'studentPrograms.suggestedTopic',
        ]), 'Student retrieved');
    }

    /**
     * PUT /api/students/{student} (FR-089)
     *
     * registration_number is system-generated and cannot be changed here.
     */
    public function update(Request $request, Student $student): JsonResponse
    {
        if (! $this->studentInScope($request->user(), $student)) {
            return $this->error('errors.student_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'name'                        => ['sometimes', 'string', 'min:2', 'max:150'],
            'father_name'                 => ['sometimes', 'nullable', 'string', 'max:150'],
            'grandfather_name'            => ['sometimes', 'nullable', 'string', 'max:150'],
            'last_name'                   => ['sometimes', 'nullable', 'string', 'max:150'],
            'name_dari'                   => ['sometimes', 'nullable', 'string', 'max:150'],
            'name_english'                => ['sometimes', 'nullable', 'string', 'max:150'],
            'last_name_english'           => ['sometimes', 'nullable', 'string', 'max:150'],
            'father_name_english'         => ['sometimes', 'nullable', 'string', 'max:150'],
            'grandfather_name_english'    => ['sometimes', 'nullable', 'string', 'max:150'],
            'contact_information'         => ['sometimes', 'nullable', 'string', 'max:100'],
            'email'                       => ['sometimes', 'nullable', 'email', 'max:255', 'unique:students,email,' . $student->student_id . ',student_id'],
            'date_of_birth'               => ['sometimes', 'nullable', 'date'],
            'birthplace'                  => ['sometimes', 'nullable', 'string', 'max:255'],
            'birthplace_dari'             => ['sometimes', 'nullable', 'string', 'max:255'],
            'birthplace_english'          => ['sometimes', 'nullable', 'string', 'max:255'],
            'province_dari'               => ['sometimes', 'nullable', 'string', 'max:100'],
            'province_english'            => ['sometimes', 'nullable', 'string', 'max:100'],
            'province'                    => ['sometimes', 'nullable', 'string', 'max:100'],
            'district'                    => ['sometimes', 'nullable', 'string', 'max:100'],
            'village'                     => ['sometimes', 'nullable', 'string', 'max:255'],
            'current_address'             => ['sometimes', 'nullable', 'string', 'max:500'],
            'permanent_address'           => ['sometimes', 'nullable', 'string', 'max:500'],
            'tazkira_number'              => ['sometimes', 'nullable', 'string', 'max:50'],
            'tazkira_volume'              => ['sometimes', 'nullable', 'string', 'max:50'],
            'tazkira_page'                => ['sometimes', 'nullable', 'string', 'max:50'],
            'tazkira_registration_number' => ['sometimes', 'nullable', 'string', 'max:50'],
            'tazkira_electronic'          => ['sometimes', 'nullable', 'string', 'max:100'],
            'bachelor_institution'        => ['sometimes', 'nullable', 'string', 'max:255'],
            'bachelor_field'              => ['sometimes', 'nullable', 'string', 'max:255'],
            'bachelor_graduation_year'    => ['sometimes', 'nullable', 'integer', 'min:1300', 'max:2100'],
            'admission_year'              => ['sometimes', 'nullable', 'integer', 'min:1300', 'max:2100'],
            'concours_score'              => ['sometimes', 'nullable', 'numeric', 'min:0', 'max:999.99'],
            'master_institution'          => ['sometimes', 'nullable', 'string', 'max:255'],
            'master_field'                => ['sometimes', 'nullable', 'string', 'max:255'],
            'master_graduation_year'      => ['sometimes', 'nullable', 'integer', 'min:1300', 'max:2100'],
            'master_admission_year'       => ['sometimes', 'nullable', 'integer', 'min:1300', 'max:2100'],
            'job_title'                   => ['sometimes', 'nullable', 'string', 'max:255'],
            'workplace'                   => ['sometimes', 'nullable', 'string', 'max:255'],
            'ministry'                    => ['sometimes', 'nullable', 'string', 'max:255'],
            'office_location'             => ['sometimes', 'nullable', 'string', 'max:255'],
            'emergency_contact_name'      => ['sometimes', 'nullable', 'string', 'max:150'],
            'emergency_contact_relationship' => ['sometimes', 'nullable', 'string', 'max:100'],
            'emergency_contact_phone'     => ['sometimes', 'nullable', 'string', 'max:50'],
            'emergency_contact_address'   => ['sometimes', 'nullable', 'string', 'max:500'],
            'gender'                      => ['sometimes', 'nullable', 'string', 'max:20'],
            // SEC: same content-based photo rules as store() (jpg/jpeg/png/
            // gif/webp, 5 MB) — validated on every replacement too.
            'photo'                       => ['sometimes', 'nullable', 'image', 'mimes:jpg,jpeg,png,gif,webp', 'max:5120'],
        ]);

        // Handle photo upload
        if ($request->hasFile('photo')) {
            // Delete old photo if exists
            if ($student->photo_path) {
                Storage::disk('public')->delete($student->photo_path);
            }
            $data['photo_path'] = $this->storeStudentPhoto($request->file('photo'), 'student_'.$student->student_id.'_'.time());
        } elseif ($request->boolean('remove_photo') && $student->photo_path) {
            // Explicit removal from the edit form: delete the stored file
            // and clear the path so the photo does not come back.
            Storage::disk('public')->delete($student->photo_path);
            $data['photo_path'] = null;
        }
        unset($data['photo']);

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
            return $this->error('errors.student_outside_your_organizational_scope', [], 403);
        }

        if ($student->studentPrograms()->exists()) {
            return $this->error('errors.student_is_enrolled_in_a_program_and_cannot_be_deleted', [], 409);
        }

        $student->delete();

        ActivityLogger::log($request->user(), 'student.delete', "student:{$student->student_id}", "Deleted student {$student->name}");

        return $this->success([], 'Student deleted');
    }

    /**
     * SEC: persist a validated student photo under a fully server-generated
     * name (`{prefix}.{content-derived-extension}`). The extension comes from
     * the file's DETECTED content type (UploadedFile::extension() → finfo),
     * so a client cannot smuggle a `.php`/`.phtml` name or a mismatched
     * extension onto the disk. The human-readable original filename is
     * deliberately discarded.
     */
    private function storeStudentPhoto(UploadedFile $file, string $prefix): string
    {
        return $file->storeAs('students', $prefix.'.'.$file->extension(), 'public');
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
