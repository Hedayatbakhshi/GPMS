<?php

namespace App\Http\Controllers;

use App\Models\CommitmentForm;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Declarations of Commitment (تعهد نامه). One record per student program:
 * the office copies the pledge-relevant identity details (father name, job
 * title, workplace, ministry) from the linked student at creation and can
 * mark the signed pledge as verified.
 */
class CommitmentFormController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = CommitmentForm::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.degree', 'studentProgram.department']);

        if ($request->filled('verified')) {
            $query->where('verified', (int) $request->input('verified') === 1);
        }
        if ($request->filled('search')) {
            $term = $request->input('search');
            $query->whereHas('studentProgram.student', function ($q) use ($term) {
                $q->where('name', 'like', '%'.$this->escapeLike($term).'%')
                    ->orWhere('registration_number', 'like', '%'.$this->escapeLike($term).'%');
            });
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Declarations of commitment retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'father_name'        => ['nullable', 'string', 'max:150'],
            'job_title'          => ['nullable', 'string', 'max:255'],
            'workplace'          => ['nullable', 'string', 'max:255'],
            'ministry'           => ['nullable', 'string', 'max:255'],
            'verified'           => ['sometimes', 'boolean'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        // Copy the pledge-relevant details from the linked student record
        // when the caller did not supply them (the record stays editable).
        $student = StudentProgram::with('student')->find($data['student_program_id'])->student;
        $data['father_name'] = $data['father_name'] ?? $student?->father_name;
        $data['job_title']   = $data['job_title'] ?? $student?->job_title;
        $data['workplace']   = $data['workplace'] ?? $student?->workplace;
        $data['ministry']    = $data['ministry'] ?? $student?->ministry;
        $data['verified']    = $data['verified'] ?? false;

        try {
            $form = CommitmentForm::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_commitment_form_already_exists_for_this_student_program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'commitment.create', "commitment_form:{$form->commitment_form_id}", 'Created declaration of commitment');

        return $this->success(['id' => $form->commitment_form_id], 'Declaration of commitment created', 201);
    }

    public function show(Request $request, CommitmentForm $commitmentForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $commitmentForm)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $commitmentForm->load(['studentProgram.student', 'studentProgram.degree', 'studentProgram.department', 'studentProgram.supervisorTeacher']),
            'Declaration of commitment retrieved'
        );
    }

    public function update(Request $request, CommitmentForm $commitmentForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $commitmentForm)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'father_name' => ['sometimes', 'nullable', 'string', 'max:150'],
            'job_title'   => ['sometimes', 'nullable', 'string', 'max:255'],
            'workplace'   => ['sometimes', 'nullable', 'string', 'max:255'],
            'ministry'    => ['sometimes', 'nullable', 'string', 'max:255'],
            'verified'    => ['sometimes', 'boolean'],
        ]);

        $commitmentForm->update($data);

        ActivityLogger::log($request->user(), 'commitment.update', "commitment_form:{$commitmentForm->commitment_form_id}", 'Updated declaration of commitment');

        return $this->success(['id' => $commitmentForm->commitment_form_id], 'Declaration of commitment updated');
    }

    public function destroy(Request $request, CommitmentForm $commitmentForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $commitmentForm)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $commitmentForm->delete();

        ActivityLogger::log($request->user(), 'commitment.delete', "commitment_form:{$commitmentForm->commitment_form_id}", 'Deleted declaration of commitment');

        return $this->success([], 'Declaration of commitment deleted');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function formInScope(User $user, CommitmentForm $form): bool
    {
        return $this->programInScope($user, $form->student_program_id);
    }
}
