<?php

namespace App\Http\Controllers;

use App\Models\DefenseEvaluation;
use App\Models\Proposal;
use App\Models\ReceivingDocument;
use App\Models\ResearchProgressReport;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SuggestionForm;
use App\Models\TableOfParticipants;
use App\Models\ThesisChecklist;
use App\Models\User;
use App\Models\VerificationForm;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Student programs — the central academic entity (FR-091..099, API spec §9.2).
 * Every workflow document references a student program (BR-011).
 */
class StudentProgramController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = StudentProgram::query();
        OrgScopeService::scopeStudentProgramQuery($query, $request->user());
        // `lite=1` is used by option-list fetches (dropdowns): those only need
        // the relations their labels and read-only fields render, so skip the
        // deep eager loads the full Student Programs table requires.
        $query->with($request->boolean('lite')
            ? ['student', 'degree', 'suggestedTopic', 'committeeDecision.approvedTopic']
            : ['student', 'department', 'degree', 'educationalPlan', 'class', 'semester', 'supervisorTeacher', 'suggestedTopic', 'committeeDecision.approvedTopic', 'committeeDecision.approvedSupervisor.supervisorTeacher']);

        if ($request->filled('academic_status')) {
            $query->where('academic_status', $request->input('academic_status'));
        }
        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('degree_id')) {
            $query->where('degree_id', $request->integer('degree_id'));
        }
        if ($request->filled('search')) {
            $search = $this->escapeLike($request->input('search'));
            $query->whereHas('student', fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('registration_number', 'like', "%{$search}%"));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Student programs retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        if (! in_array($data['department_id'], OrgScopeService::allowedDepartmentIds($request->user()), true)) {
            return $this->error('errors.department_outside_your_organizational_scope', [], 403);
        }

        // The registration number is a students-table attribute assigned
        // manually here by the registrar — persist it on the linked student
        // (never generated), not on the program row.
        $registrationNumber = $data['registration_number'];
        unset($data['registration_number']);

        $program = DB::transaction(function () use ($data, $registrationNumber) {
            $program = StudentProgram::create($data);

            $student = Student::findOrFail($data['student_id']);
            $student->registration_number = $registrationNumber;
            $student->save();

            return $program;
        });

        ActivityLogger::log($request->user(), 'student-program.create', "student_program:{$program->student_program_id}", 'Enrolled student in a graduate program');

        return $this->success(['id' => $program->student_program_id], 'Student program created', 201);
    }

    public function show(Request $request, StudentProgram $studentProgram): JsonResponse
    {
        if (! $this->inScope($request->user(), $studentProgram)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $studentProgram->load(['student', 'department', 'degree', 'educationalPlan', 'class', 'semester', 'supervisorTeacher', 'suggestedTopic', 'committeeDecision.approvedTopic', 'committeeDecision.approvedSupervisor.supervisorTeacher']),
            'Student program retrieved'
        );
    }

    public function update(Request $request, StudentProgram $studentProgram): JsonResponse
    {
        if (! $this->inScope($request->user(), $studentProgram)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $data = $this->validated($request, true, $studentProgram);

        if (isset($data['department_id']) && ! in_array($data['department_id'], OrgScopeService::allowedDepartmentIds($request->user()), true)) {
            return $this->error('errors.department_outside_your_organizational_scope', [], 403);
        }

        // The registration number is a students-table attribute assigned
        // manually here by the registrar — persist it on the linked student
        // (never generated), not on the program row.
        $registrationNumberPresent = array_key_exists('registration_number', $data);
        $registrationNumber = $data['registration_number'] ?? null;
        unset($data['registration_number']);

        $studentProgram->update($data);

        if ($registrationNumberPresent) {
            $student = $studentProgram->student;
            $student->registration_number = $registrationNumber;
            $student->save();
        }

        ActivityLogger::log($request->user(), 'student-program.update', "student_program:{$studentProgram->student_program_id}", 'Updated student program');

        return $this->success(['id' => $studentProgram->student_program_id], 'Student program updated');
    }

    /**
     * Delete is blocked while any workflow document references the program.
     */
    public function destroy(Request $request, StudentProgram $studentProgram): JsonResponse
    {
        if (! $this->inScope($request->user(), $studentProgram)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        // BR-011: a student program can't be deleted while any workflow
        // document references it. We check every workflow table individually
        // (rather than relying on FK RESTRICT) so the error message can
        // explain *why* the delete is blocked.
        $linked = SuggestionForm::where('student_program_id', $studentProgram->student_program_id)->exists()
            || Proposal::where('student_program_id', $studentProgram->student_program_id)->exists()
            || ResearchProgressReport::where('student_program_id', $studentProgram->student_program_id)->exists()
            || VerificationForm::where('student_program_id', $studentProgram->student_program_id)->exists()
            || DefenseEvaluation::where('student_program_id', $studentProgram->student_program_id)->exists()
            || ReceivingDocument::where('student_program_id', $studentProgram->student_program_id)->exists()
            || ThesisChecklist::where('student_program_id', $studentProgram->student_program_id)->exists()
            || TableOfParticipants::where('student_program_id', $studentProgram->student_program_id)->exists();

        if ($linked) {
            return $this->error('errors.student_program_has_associated_workflow_documents_and_cannot_be_deleted', [], 409);
        }

        $studentProgram->delete();

        ActivityLogger::log($request->user(), 'student-program.delete', "student_program:{$studentProgram->student_program_id}", 'Deleted student program');

        return $this->success([], 'Student program deleted');
    }

    /** @return array<string, mixed> */
    private function validated(Request $request, bool $partial = false, ?StudentProgram $except = null): array
    {
        $studentIdRule = ['required', 'integer', 'exists:students,student_id'];
        if ($except) {
            $studentIdRule[] = 'unique:student_programs,student_id,' . $except->student_program_id . ',student_program_id';
        } else {
            $studentIdRule[] = 'unique:student_programs,student_id';
        }

        $rules = [
            'student_id'            => $studentIdRule,
            'department_id'         => ['required', 'integer', 'exists:departments,department_id'],
            'degree_id'             => ['required', 'integer', 'exists:degrees,degree_id'],
            'educational_plan_id'   => ['required', 'integer', 'exists:educational_plans,educational_plan_id'],
            // The class is the صنف within the chosen plan (1st/2nd year). It is
            // optional so an enrollment can be saved before classes are set up.
            'class_id'              => ['nullable', 'integer', 'exists:classes,class_id'],
            // The semester within that class (1-2 for year 1, 3-4 for year 2).
            'semester_id'           => ['nullable', 'integer', 'exists:semesters,semester_id'],
            // The supervisor is set from the committee decision's approval —
            // a program exists before that, so the field is not required here.
            'supervisor_teacher_id' => ['nullable', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'decision_id'           => ['nullable', 'integer', 'exists:committee_decisions,committee_decision_id'],
            'suggested_topic_id'    => ['nullable', 'integer', 'exists:suggested_topics,suggested_topic_id'],
            'academic_status'       => ['sometimes', 'in:active,suspended,graduated,withdrawn'],
            'start_date'            => ['nullable', 'date'],
            'enrollment_date'       => ['nullable', 'date'],
            'graduation_year'       => ['nullable', 'integer', 'min:1990', 'max:2100'],
            'section'               => ['nullable', 'string', 'max:50'],
            // The ID کانکور ماستری is registrar-entered free-form text like
            // the registration number: any letter/digit/punctuation string,
            // never auto-generated, and not allowed to repeat across programs.
            'concours_id'           => ['nullable', 'string', 'max:50', 'regex:/^[A-Za-z0-9.\/\-]+$/', 'unique:student_programs,concours_id,' . ($except?->student_program_id ?? 'NULL') . ',student_program_id'],
            // The ID کانکور دوکتورا is the PhD counterpart of concours_id:
            // same registrar-entered free-form format and uniqueness rule,
            // scoped to the PhD concours column.
            'phd_concours_id'       => ['nullable', 'string', 'max:50', 'regex:/^[A-Za-z0-9.\/\-]+$/', 'unique:student_programs,phd_concours_id,' . ($except?->student_program_id ?? 'NULL') . ',student_program_id'],
            // The registration number is a students-table attribute assigned
            // manually here by the registrar (never system-generated): it
            // encodes the degree program, and the uniqueness check must
            // ignore the row of the student being enrolled so keeping the
            // pre-filled value on save still passes.
            'registration_number'   => ['required', 'string', 'max:50', 'regex:/^[A-Za-z0-9.\/\-]+$/', 'unique:students,registration_number,' . ($except?->student_id ?? $request->input('student_id') ?? 'NULL') . ',student_id'],
        ];

        // On update (partial=true), prefix every rule with 'sometimes' so
        // Laravel only validates fields that are actually present in the
        // request — missing fields leave the existing values untouched.
        if ($partial) {
            foreach ($rules as $key => $_) {
                if (! in_array('sometimes', $rules[$key], true)) {
                    array_unshift($rules[$key], 'sometimes');
                }
            }
        }

        return $request->validate($rules);
    }

    private function inScope(User $user, StudentProgram $program): bool
    {
        return OrgScopeService::canAccessStudentProgram($user, $program);
    }
}
