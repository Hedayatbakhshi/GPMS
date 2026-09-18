<?php

namespace App\Http\Controllers;

use App\Models\DefenseEvaluation;
use App\Models\DefenseEvaluationReferee;
use App\Models\DefenseReferee;
use App\Models\StudentProgram;
use App\Models\User;
use App\Models\VerificationForm;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Verification forms (FR-129..135): a program must be verified before the
 * defense can proceed (FR-135). Defense referees (FR-136..140) hang off the
 * verification form.
 */
class VerificationFormController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = VerificationForm::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.degree', 'studentProgram.department', 'studentProgram.supervisorTeacher', 'studentProgram.suggestedTopic', 'referees.supervisorTeacher']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Verification forms retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id'                => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'verification_date'                 => ['nullable', 'date'],
            'suggested_supervisor_verification' => ['nullable', 'in:VERIFIED,NOT_VERIFIED'],
            'defense_date'                      => ['nullable', 'date'],
            'remarks'                           => ['nullable', 'string'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        try {
            $form = VerificationForm::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_verification_form_already_exists_for_this_student_program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'verification.create', "verification_form:{$form->verification_form_id}", 'Created verification form');

        return $this->success(['id' => $form->verification_form_id], 'Verification form created', 201);
    }

    public function show(Request $request, VerificationForm $verificationForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $verificationForm)) {
            return $this->error('errors.verification_form_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $verificationForm->load(['studentProgram.student', 'studentProgram.department', 'studentProgram.degree', 'studentProgram.supervisorTeacher', 'studentProgram.suggestedTopic', 'referees.supervisorTeacher']),
            'Verification form retrieved'
        );
    }

    public function update(Request $request, VerificationForm $verificationForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $verificationForm)) {
            return $this->error('errors.verification_form_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'verification_date'                 => ['sometimes', 'nullable', 'date'],
            'status'                            => ['sometimes', 'in:pending,verified,rejected'],
            'suggested_supervisor_verification' => ['sometimes', 'nullable', 'in:VERIFIED,NOT_VERIFIED'],
            'defense_date'                      => ['sometimes', 'nullable', 'date'],
            'remarks'                           => ['sometimes', 'nullable', 'string'],
        ]);

        $verificationForm->update($data);

        ActivityLogger::log($request->user(), 'verification.update', "verification_form:{$verificationForm->verification_form_id}", "Verification status: {$verificationForm->status}");

        return $this->success(['id' => $verificationForm->verification_form_id], 'Verification form updated');
    }

    // ---- defense referees (FR-136..140) ----

    public function referees(Request $request, VerificationForm $verificationForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $verificationForm)) {
            return $this->error('errors.verification_form_outside_your_organizational_scope', [], 403);
        }

        return $this->success($verificationForm->referees()->with('supervisorTeacher')->get(), 'Defense referees retrieved');
    }

    public function storeReferee(Request $request, VerificationForm $verificationForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $verificationForm)) {
            return $this->error('errors.verification_form_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'supervisor_teacher_id' => ['required', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'chairman_signature'    => ['sometimes', 'boolean'],
        ]);

        try {
            $referee = $verificationForm->referees()->create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.this_supervisor_is_already_a_referee_for_the_form', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'verification.referee-add', "defense_referee:{$referee->defense_referee_id}", 'Added defense referee');

        // Forward-sync: if a defense evaluation already exists for this
        // program, attach the new referee there too (auto-carry).
        $evaluation = DefenseEvaluation::where('student_program_id', $verificationForm->student_program_id)->first();
        if ($evaluation !== null) {
            try {
                DefenseEvaluationReferee::firstOrCreate([
                    'defense_evaluation_id' => $evaluation->defense_evaluation_id,
                    'defense_referee_id'    => $referee->defense_referee_id,
                ]);
            } catch (\Illuminate\Database\QueryException) {
                // Concurrent insert won the race — safe to ignore.
            }
        }

        return $this->success(['id' => $referee->defense_referee_id], 'Defense referee added', 201);
    }

    public function destroyReferee(Request $request, VerificationForm $verificationForm, DefenseReferee $defenseReferee): JsonResponse
    {
        if (! $this->formInScope($request->user(), $verificationForm)) {
            return $this->error('errors.verification_form_outside_your_organizational_scope', [], 403);
        }

        if ($defenseReferee->verification_form_id !== $verificationForm->verification_form_id) {
            return $this->error('errors.referee_does_not_belong_to_this_verification_form', [], 422);
        }

        // Detach from any defense evaluation first — the evaluation link
        // is RESTRICT, so the referee row can't be deleted while attached.
        DefenseEvaluationReferee::where('defense_referee_id', $defenseReferee->defense_referee_id)->delete();

        $defenseReferee->delete();

        ActivityLogger::log($request->user(), 'verification.referee-remove', "defense_referee:{$defenseReferee->defense_referee_id}", 'Removed defense referee');

        return $this->success([], 'Defense referee removed');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function formInScope(User $user, VerificationForm $form): bool
    {
        return $this->programInScope($user, $form->student_program_id);
    }
}
