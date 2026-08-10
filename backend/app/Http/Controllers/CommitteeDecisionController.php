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

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'suggestion_form_id'     => ['required', 'integer', 'exists:suggestion_forms,suggestion_form_id'],
            'committee_id'           => ['required', 'integer', 'exists:committees,committee_id'],
            'approved_topic_id'      => ['nullable', 'integer', 'exists:suggested_topics,suggested_topic_id'],
            'approved_supervisor_id' => ['nullable', 'integer', 'exists:suggested_supervisor_teachers,suggested_supervisor_id'],
            'decision_date'          => ['nullable', 'date'],
            'remarks'                => ['nullable', 'string'],
        ]);

        $suggestionForm = SuggestionForm::with('studentProgram')->findOrFail($data['suggestion_form_id']);
        $allowedDepartments = OrgScopeService::allowedDepartmentIds($request->user());

        if (! in_array($suggestionForm->studentProgram->department_id, $allowedDepartments, true)) {
            return $this->error('Suggestion form outside your organizational scope', [], 403);
        }

        $committee = Committee::findOrFail($data['committee_id']);
        if ($committee->department_id !== $suggestionForm->studentProgram->department_id) {
            return $this->error('Committee does not belong to the student program department', [], 422);
        }

        if (isset($data['approved_topic_id'])) {
            $topicBelongsToForm = $suggestionForm->topics()
                ->whereKey($data['approved_topic_id'])
                ->exists();
            if (! $topicBelongsToForm) {
                return $this->error('Approved topic does not belong to this suggestion form', [], 422);
            }
        }

        if (isset($data['approved_supervisor_id'])) {
            $supervisorBelongsToForm = $suggestionForm->suggestedSupervisors()
                ->whereKey($data['approved_supervisor_id'])
                ->exists();
            if (! $supervisorBelongsToForm) {
                return $this->error('Approved supervisor does not belong to this suggestion form', [], 422);
            }
        }

        try {
            $decision = CommitteeDecision::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('A decision already exists for this suggestion form', [], 409);
            }
            throw $e;
        }

        // The approved suggestion form moves to the approved state (FR-115).
        $suggestionForm->update(['status' => 'approved']);

        ActivityLogger::log($request->user(), 'committee.decision', "committee_decision:{$decision->committee_decision_id}", 'Recorded committee decision');

        return $this->success(['id' => $decision->committee_decision_id], 'Committee decision recorded', 201);
    }

    public function show(Request $request, CommitteeDecision $committeeDecision): JsonResponse
    {
        if (! $this->inScope($request->user(), $committeeDecision)) {
            return $this->error('Decision outside your organizational scope', [], 403);
        }

        return $this->success(
            $committeeDecision->load(['suggestionForm.studentProgram.student', 'committee', 'approvedTopic', 'approvedSupervisor.supervisorTeacher']),
            'Committee decision retrieved'
        );
    }

    private function inScope(User $user, CommitteeDecision $decision): bool
    {
        $program = $decision->suggestionForm->studentProgram;

        return $program !== null
            && in_array($program->department_id, OrgScopeService::allowedDepartmentIds($user), true);
    }
}
