<?php

namespace App\Http\Controllers;

use App\Models\Committee;
use App\Models\CommitteeDecision;
use App\Models\SuggestionForm;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Committee decisions (FR-115..116): the committee approves exactly one
 * suggested topic and one suggested supervisor for a suggestion form.
 * One decision per form (unique key uq_committee_decision_form).
 */
class CommitteeDecisionController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = CommitteeDecision::query()
            ->whereHas('suggestionForm.studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['suggestionForm.studentProgram.student', 'committee.department', 'committee.degree', 'approvedTopic', 'approvedSupervisor.supervisorTeacher']);

        return $this->success(
            $query->orderByDesc('committee_decision_id')->paginate((int) $request->input('per_page', 15)),
            'Committee decisions retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'suggestion_form_id'     => ['required', 'integer', 'exists:suggestion_forms,suggestion_form_id'],
            'committee_id'           => ['required', 'integer', 'exists:committees,committee_id'],
            'approved_topic_id'      => ['nullable', 'integer', 'exists:suggested_topics,suggested_topic_id'],
            'approved_supervisor_id' => ['nullable', 'integer', 'exists:suggested_supervisor_teachers,suggested_supervisor_id'],
            'decision_date'          => ['nullable', 'date'],
            'remarks'                => ['nullable', 'string'],
            'chairman_verification'  => ['nullable', 'in:VERIFIED,NOT_VERIFIED'],
        ]);

        $suggestionForm = SuggestionForm::with('studentProgram')->findOrFail($data['suggestion_form_id']);
        $user = $request->user();

        if (! OrgScopeService::canAccessStudentProgram($user, $suggestionForm->studentProgram)) {
            return $this->error('errors.suggestion_form_outside_your_organizational_scope', [], 403);
        }

        $committee = Committee::findOrFail($data['committee_id']);
        if ($committee->department_id !== $suggestionForm->studentProgram->department_id) {
            return $this->error('errors.committee_does_not_belong_to_the_student_program_department', [], 422);
        }

        if (isset($data['approved_topic_id'])) {
            $topicBelongsToForm = $suggestionForm->topics()
                ->whereKey($data['approved_topic_id'])
                ->exists();
            if (! $topicBelongsToForm) {
                return $this->error('errors.approved_topic_does_not_belong_to_this_suggestion_form', [], 422);
            }
        }

        if (isset($data['approved_supervisor_id'])) {
            $supervisorBelongsToForm = $suggestionForm->suggestedSupervisors()
                ->whereKey($data['approved_supervisor_id'])
                ->exists();
            if (! $supervisorBelongsToForm) {
                return $this->error('errors.approved_supervisor_does_not_belong_to_this_suggestion_form', [], 422);
            }
        }

        try {
            $decision = CommitteeDecision::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_decision_already_exists_for_this_suggestion_form', [], 409);
            }
            throw $e;
        }

        // The chairman's verification is the single source for the form's
        // final state: VERIFIED approves it, NOT_VERIFIED rejects it. A
        // decision recorded without a verification leaves the form's own
        // status flow (draft/submitted/under_review) untouched.
        if (isset($data['chairman_verification'])) {
            $suggestionForm->update([
                'status' => $data['chairman_verification'] === 'VERIFIED' ? 'approved' : 'rejected',
            ]);
        }

        // Link the student program to the decision (1–1) and mirror the
        // decision's approved topic and supervisor onto the program. The
        // program's Suggested Topic and Supervisor Teacher are the
        // committee-approved ones — not hand-picked values.
        $approvedTeacherId = $decision->approvedSupervisor?->supervisor_teacher_id;

        \App\Models\StudentProgram::whereKey($suggestionForm->student_program_id)
            ->update([
                'decision_id'           => $decision->committee_decision_id,
                'suggested_topic_id'    => $decision->approved_topic_id,
                'supervisor_teacher_id' => $approvedTeacherId,
            ]);

        ActivityLogger::log($request->user(), 'committee.decision', "committee_decision:{$decision->committee_decision_id}", 'Recorded committee decision');

        return $this->success(['id' => $decision->committee_decision_id], 'Committee decision recorded', 201);
    }

    public function show(Request $request, CommitteeDecision $committeeDecision): JsonResponse
    {
        if (! $this->inScope($request->user(), $committeeDecision)) {
            return $this->error('errors.decision_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $committeeDecision->load(['suggestionForm.studentProgram.student', 'committee.department', 'committee.degree', 'approvedTopic', 'approvedSupervisor.supervisorTeacher']),
            'Committee decision retrieved'
        );
    }

    public function update(Request $request, CommitteeDecision $committeeDecision): JsonResponse
    {
        if (! $this->inScope($request->user(), $committeeDecision)) {
            return $this->error('errors.decision_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'suggestion_form_id'     => ['sometimes', 'integer', 'exists:suggestion_forms,suggestion_form_id'],
            'committee_id'           => ['sometimes', 'integer', 'exists:committees,committee_id'],
            'approved_topic_id'      => ['nullable', 'integer', 'exists:suggested_topics,suggested_topic_id'],
            'approved_supervisor_id' => ['nullable', 'integer', 'exists:suggested_supervisor_teachers,suggested_supervisor_id'],
            'decision_date'          => ['nullable', 'date'],
            'remarks'                => ['nullable', 'string'],
            'chairman_verification'  => ['nullable', 'in:VERIFIED,NOT_VERIFIED'],
        ]);

        $previousSuggestionFormId = $committeeDecision->suggestion_form_id;

        $committeeDecision->update($data);

        // Keep the suggestion form's status in sync with the chairman's
        // verification whenever it is (re)set on the decision.
        if (array_key_exists('chairman_verification', $data) && $data['chairman_verification'] !== null) {
            \App\Models\SuggestionForm::whereKey($committeeDecision->suggestion_form_id)->update([
                'status' => $data['chairman_verification'] === 'VERIFIED' ? 'approved' : 'rejected',
            ]);
        }

        // If the decision is moved to another suggestion form, re-point the
        // student-program link: release a program that previously referenced
        // this decision, then link the new form's program.
        if (array_key_exists('suggestion_form_id', $data)
            && (int) $data['suggestion_form_id'] !== (int) $previousSuggestionFormId) {
            \App\Models\StudentProgram::where('decision_id', $committeeDecision->committee_decision_id)
                ->update(['decision_id' => null]);

            $newSuggestionForm = \App\Models\SuggestionForm::find($data['suggestion_form_id']);
            if ($newSuggestionForm !== null) {
                \App\Models\StudentProgram::whereKey($newSuggestionForm->student_program_id)
                    ->update(['decision_id' => $committeeDecision->committee_decision_id]);
            }
        }

        // The program's Suggested Topic and Supervisor Teacher mirror the
        // decision's approvals; re-approving (or clearing) either one keeps
        // the mirrors in sync.
        $linkedProgramSync = [];
        if (array_key_exists('approved_topic_id', $data)) {
            $linkedProgramSync['suggested_topic_id'] = $committeeDecision->approved_topic_id;
        }
        if (array_key_exists('approved_supervisor_id', $data)) {
            $linkedProgramSync['supervisor_teacher_id'] = $committeeDecision->approvedSupervisor?->supervisor_teacher_id;
        }
        if ($linkedProgramSync !== []) {
            \App\Models\StudentProgram::where('decision_id', $committeeDecision->committee_decision_id)
                ->update($linkedProgramSync);
        }

        ActivityLogger::log($request->user(), 'committee.decision.update', "committee_decision:{$committeeDecision->committee_decision_id}", 'Updated committee decision');

        return $this->success(['id' => $committeeDecision->committee_decision_id], 'Committee decision updated');
    }

    public function destroy(Request $request, CommitteeDecision $committeeDecision): JsonResponse
    {
        if (! $this->inScope($request->user(), $committeeDecision)) {
            return $this->error('errors.decision_outside_your_organizational_scope', [], 403);
        }

        $linkedProgram = \App\Models\StudentProgram::where('decision_id', $committeeDecision->committee_decision_id)->first();
        $approvedTopicId = $committeeDecision->approved_topic_id;
        $approvedTeacherId = $committeeDecision->approvedSupervisor?->supervisor_teacher_id;

        // decision_id is released by the FK (SET NULL); the topic and
        // supervisor mirrors are cleared too so the program doesn't keep
        // committee approvals whose decision is gone.
        $committeeDecision->delete();

        if ($linkedProgram !== null) {
            $clearMirrors = [];
            if ($approvedTopicId !== null) {
                $clearMirrors['suggested_topic_id'] = null;
            }
            if ($approvedTeacherId !== null) {
                $clearMirrors['supervisor_teacher_id'] = null;
            }
            if ($clearMirrors !== []) {
                \App\Models\StudentProgram::whereKey($linkedProgram->student_program_id)
                    ->update($clearMirrors);
            }
        }

        ActivityLogger::log($request->user(), 'committee.decision.delete', "committee_decision:{$committeeDecision->committee_decision_id}", 'Deleted committee decision');

        return $this->success([], 'Committee decision deleted');
    }

    private function inScope(User $user, CommitteeDecision $decision): bool
    {
        $program = $decision->suggestionForm->studentProgram;

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }
}
