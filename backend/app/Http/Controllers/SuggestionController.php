<?php

namespace App\Http\Controllers;

use App\Models\CommitteeDecision;
use App\Models\StudentProgram;
use App\Models\SuggestedSupervisorTeacher;
use App\Models\SuggestedTopic;
use App\Models\SuggestionForm;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Suggestion forms (FR-105..110, API spec §11): student suggests topics and
 * supervisors; the committee later approves one of each (FR-115..116).
 */
class SuggestionController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = SuggestionForm::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.department', 'topics', 'suggestedSupervisors.supervisorTeacher', 'committeeDecision']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }
        if ($request->filled('search')) {
            $search = $this->escapeLike($request->input('search'));
            $query->whereHas('studentProgram.student', fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('registration_number', 'like', "%{$search}%"));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Suggestion forms retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id'       => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'registration_date'        => ['nullable', 'date'],
            'student_verification'     => ['nullable', 'in:VERIFIED,NOT_VERIFIED'],
            'research_type'            => ['nullable', 'string', 'max:255'],
            'status'                   => ['sometimes', 'in:draft,submitted,under_review,approved,rejected'],
            'topics'                   => ['nullable', 'array', 'min:1'],
            'topics.*.topic_name'      => ['required', 'string', 'min:3', 'max:500'],
            'supervisors'              => ['nullable', 'array', 'min:1'],
            'supervisors.*.supervisor_teacher_id' => ['required', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        try {
            $form = SuggestionForm::create([
                'student_program_id'   => $data['student_program_id'],
                'registration_date'    => $data['registration_date'] ?? null,
                'student_verification' => $data['student_verification'] ?? null,
                'research_type'        => $data['research_type'] ?? null,
                'status'               => $data['status'] ?? 'draft',
            ]);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_suggestion_form_already_exists_for_this_student_program', [], 409);
            }
            throw $e;
        }


        // keeps the implementation simple; the UNIQUE constraint on the parent
        // prevents duplicate forms (caught above as a 409).
        $this->replaceTopics($form, $data['topics'] ?? []);
        $this->replaceSupervisors($form, $data['supervisors'] ?? []);

        ActivityLogger::log($request->user(), 'suggestion.create', "suggestion_form:{$form->suggestion_form_id}", 'Created suggestion form');

        return $this->success(['id' => $form->suggestion_form_id], 'Suggestion form created', 201);
    }

    public function show(Request $request, SuggestionForm $suggestionForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $suggestionForm)) {
            return $this->error('errors.suggestion_form_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $suggestionForm->load([
                'studentProgram.student',
                'studentProgram.department',
                'studentProgram.degree',
                'studentProgram.class',
                'studentProgram.semester',
                'topics',
                'suggestedSupervisors.supervisorTeacher',
                'studentProgram.committeeDecision.approvedTopic',
                'studentProgram.committeeDecision.approvedSupervisor.supervisorTeacher',
            ]),
            'Suggestion form retrieved'
        );
    }

    public function update(Request $request, SuggestionForm $suggestionForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $suggestionForm)) {
            return $this->error('errors.suggestion_form_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'registration_date'        => ['sometimes', 'nullable', 'date'],
            'student_verification'     => ['sometimes', 'nullable', 'in:VERIFIED,NOT_VERIFIED'],
            'research_type'            => ['sometimes', 'nullable', 'string', 'max:255'],
            'status'                   => ['sometimes', 'in:draft,submitted,under_review,approved,rejected'],
            'topics'                   => ['sometimes', 'array'],
            'topics.*.topic_name'      => ['required', 'string', 'min:3', 'max:500'],
            'supervisors'              => ['sometimes', 'array'],
            'supervisors.*.supervisor_teacher_id' => ['required', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
        ]);

        // Replacing the form's topics/supervisors must release any committee
        // approvals referencing the rows being replaced — including ones the
        // chairman has already verified — because the composite FKs would
        // otherwise RESTRICT the delete-and-recreate. The related user stays
        // free to edit the form even after a decision.
        $decision = CommitteeDecision::where('suggestion_form_id', $suggestionForm->suggestion_form_id)->first();
        if ($decision !== null) {
            $release = [];
            if (array_key_exists('topics', $data) && $decision->approved_topic_id !== null) {
                $release['approved_topic_id'] = null;
            }
            if (array_key_exists('supervisors', $data) && $decision->approved_supervisor_id !== null) {
                $release['approved_supervisor_id'] = null;
            }
            if ($release !== []) {
                $decision->update($release);

                // The program mirrors the decision's approvals; once the
                // approval is released the mirrored topic/supervisor is
                // stale and must be cleared with it.
                $programSync = [];
                if (isset($release['approved_topic_id'])) {
                    $programSync['suggested_topic_id'] = null;
                }
                if (isset($release['approved_supervisor_id'])) {
                    $programSync['supervisor_teacher_id'] = null;
                }
                \App\Models\StudentProgram::where('decision_id', $decision->committee_decision_id)
                    ->update($programSync);
            }
        }

        $suggestionForm->update([
            'registration_date'    => $data['registration_date'] ?? $suggestionForm->registration_date,
            'student_verification' => array_key_exists('student_verification', $data)
                ? $data['student_verification']
                : $suggestionForm->student_verification,
            'research_type'   => array_key_exists('research_type', $data)
                ? $data['research_type']
                : $suggestionForm->research_type,
            'status'          => $data['status'] ?? $suggestionForm->status,
        ]);

        if (array_key_exists('topics', $data)) {
            $this->replaceTopics($suggestionForm, $data['topics']);
        }
        if (array_key_exists('supervisors', $data)) {
            $this->replaceSupervisors($suggestionForm, $data['supervisors']);
        }

        ActivityLogger::log($request->user(), 'suggestion.update', "suggestion_form:{$suggestionForm->suggestion_form_id}", 'Updated suggestion form');

        return $this->success(['id' => $suggestionForm->suggestion_form_id], 'Suggestion form updated');
    }

    /**
     * Delete is blocked once the committee has decided on the form (FR-115).
     */
    public function destroy(Request $request, SuggestionForm $suggestionForm): JsonResponse
    {
        if (! $this->formInScope($request->user(), $suggestionForm)) {
            return $this->error('errors.suggestion_form_outside_your_organizational_scope', [], 403);
        }

        if (CommitteeDecision::where('suggestion_form_id', $suggestionForm->suggestion_form_id)->exists()) {
            return $this->error('errors.suggestion_form_has_a_committee_decision_and_cannot_be_deleted', [], 409);
        }

        $suggestionForm->delete();

        ActivityLogger::log($request->user(), 'suggestion.delete', "suggestion_form:{$suggestionForm->suggestion_form_id}", 'Deleted suggestion form');

        return $this->success([], 'Suggestion form deleted');
    }

    /**
     * Delete-and-recreate pattern for child records. Called on both create
     * and update so the frontend can send the full list each time.
     *
     * @param array<int, array{topic_name: string}> $topics
     */
    private function replaceTopics(SuggestionForm $form, array $topics): void
    {
        $form->topics()->delete();
        foreach ($topics as $topic) {
            $form->topics()->create([
                'topic_name' => $topic['topic_name'],
            ]);
        }
    }

    /**
     * Same pattern for suggested supervisors.
     *
     * @param array<int, array{supervisor_teacher_id: int}> $supervisors
     */
    private function replaceSupervisors(SuggestionForm $form, array $supervisors): void
    {
        $form->suggestedSupervisors()->delete();
        foreach ($supervisors as $supervisor) {
            $form->suggestedSupervisors()->create(['supervisor_teacher_id' => $supervisor['supervisor_teacher_id']]);
        }
    }

    /** Flat list of all suggested topics (for dropdowns). */
    public function topics(Request $request): JsonResponse
    {
        $topics = \App\Models\SuggestedTopic::query()
            ->with(['suggestionForm.studentProgram.student'])
            ->orderByDesc('suggested_topic_id')
            ->paginate($request->integer('per_page', 15));

        return $this->success($topics);
    }

    private function formInScope(User $user, SuggestionForm $form): bool
    {
        return $this->programInScope($user, $form->student_program_id);
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }
}
