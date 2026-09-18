<?php

namespace App\Http\Controllers;

use App\Models\DefenseEvaluation;
use App\Models\DefenseEvaluationReferee;
use App\Models\DefenseReferee;
use App\Models\EvaluationCriterion;
use App\Models\StudentProgram;
use App\Models\User;
use App\Models\VerificationForm;
use App\Services\ActivityLogger;
use App\Services\EvaluationService;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Defense evaluations (FR-141..161): the total score is computed
 * automatically (FR-145..147) whenever scores are submitted, on a
 * 100-point scale.
 */
class DefenseController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = DefenseEvaluation::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.suggestedTopic', 'location']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }

        if ($request->filled('search')) {
            $search = $this->escapeLike($request->input('search'));
            $query->whereHas('studentProgram.student', function ($q) use ($search) {
                $q->where('name', 'LIKE', "%{$search}%");
            });
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Defense evaluations retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id'  => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'location_id'         => ['nullable', 'integer', 'exists:locations_of_presentation,location_id'],
            'chairman_verification' => ['nullable', 'in:VERIFIED,NOT_VERIFIED'],
            'defense_date'        => ['nullable', 'date'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $verified = VerificationForm::where('student_program_id', $data['student_program_id'])
            ->where('status', 'verified')
            ->exists();
        if (! $verified) {
            return $this->error('errors.student_program_must_be_verified_before_defense_evaluation', [], 422);
        }

        // Calculate max_score from active criteria + thesis max (100-point scale)
        $maxScore = EvaluationCriterion::where('is_active', true)->sum('maximum_score') + EvaluationService::THESIS_MAX;

        try {
            $evaluation = DefenseEvaluation::create(array_merge($data, [
                'max_score' => $maxScore,
            ]));
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_defense_evaluation_already_exists_for_this_student_program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'defense-evaluation.create', "defense_evaluation:{$evaluation->defense_evaluation_id}", 'Created defense evaluation');

        // Auto-carry: the jury is assigned on the verification form — copy
        // its referees onto the new evaluation so ارزیابی کننده ها prints.
        $this->carryReferees($evaluation);

        return $this->success(['id' => $evaluation->defense_evaluation_id], 'Defense evaluation created', 201);
    }

    public function show(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        // Self-heal old rows + late-added verification referees: fill any
        // missing links before returning, so the print form is complete.
        $this->carryReferees($defenseEvaluation);

        return $this->success(
            $defenseEvaluation->load(['studentProgram.student', 'studentProgram.suggestedTopic', 'studentProgram.supervisorTeacher', 'location', 'scores.criterion', 'thesisScores', 'referees.referee.supervisorTeacher']),
            'Defense evaluation retrieved'
        );
    }

    public function update(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'location_id'  => ['sometimes', 'nullable', 'integer', 'exists:locations_of_presentation,location_id'],
            'chairman_verification' => ['sometimes', 'nullable', 'in:VERIFIED,NOT_VERIFIED'],
            'defense_date' => ['sometimes', 'nullable', 'date'],
            'status'       => ['sometimes', 'in:pending,completed'],
        ]);

        $defenseEvaluation->update($data);

        ActivityLogger::log($request->user(), 'defense-evaluation.update', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", "Defense status: {$defenseEvaluation->status}");

        return $this->success(['id' => $defenseEvaluation->defense_evaluation_id], 'Defense evaluation updated');
    }

    /**
     * DELETE /defense-evaluations/{id} — remove a defense evaluation.
     */
    public function destroy(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        $defenseEvaluation->scores()->delete();
        $defenseEvaluation->delete();

        ActivityLogger::log($request->user(), 'defense-evaluation.delete', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", 'Deleted defense evaluation');

        return $this->success([], 'Defense evaluation deleted');
    }

    /**
     * POST /defense-evaluations/{id}/scores — submit scores.
     * Supports two modes:
     *  - Single: { criterion_id, score }
     *  - Batch:  { scores: [{ criterion_id, score }, ...] }
     *
     * All scores are validated against criterion.maximum_score (0 to max).
     */
    public function storeScore(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        // Determine if this is a batch request
        if ($request->has('scores') && is_array($request->input('scores'))) {
            $validated = $request->validate([
                'scores'                    => ['required', 'array', 'min:1'],
                'scores.*.criterion_id'     => ['required', 'integer', 'exists:evaluation_criteria,criterion_id'],
                'scores.*.score'            => ['required', 'integer', 'min:0'],
            ]);

            try {
                EvaluationService::saveWithScores($defenseEvaluation, $validated['scores']);
            } catch (\InvalidArgumentException $e) {
                return $this->error($e->getMessage(), [], 422);
            }

            ActivityLogger::log($request->user(), 'defense-evaluation.score', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", 'Batch scores submitted');

            return $this->success([
                'total_score' => $defenseEvaluation->fresh()->total_score,
                'max_score'   => $defenseEvaluation->fresh()->max_score,
                'final_grade' => $defenseEvaluation->fresh()->final_grade,
            ], 'Scores saved; evaluation recomputed');
        }

        // Single score mode
        $data = $request->validate([
            'criterion_id' => ['required', 'integer', 'exists:evaluation_criteria,criterion_id'],
            'score'        => ['required', 'integer', 'min:0'],
        ]);

        $criterion = EvaluationCriterion::find($data['criterion_id']);
        if ($data['score'] > $criterion->maximum_score) {
            return $this->error(__('Score cannot exceed maximum of :max', ['max' => $criterion->maximum_score]), [], 422);
        }

        $score = $defenseEvaluation->scores()->updateOrCreate(
            ['criterion_id' => $data['criterion_id']],
            ['score' => $data['score']]
        );

        EvaluationService::recompute($defenseEvaluation);

        ActivityLogger::log($request->user(), 'defense-evaluation.score', "evaluation_score:{$score->evaluation_score_id}", "Scored criterion #{$data['criterion_id']}");

        return $this->success([
            'id'          => $score->evaluation_score_id,
            'total_score' => $defenseEvaluation->total_score,
            'max_score'   => $defenseEvaluation->max_score,
            'final_grade' => $defenseEvaluation->final_grade,
        ], 'Score recorded; evaluation recomputed');
    }

    /**
     * POST /defense-evaluations/{id}/thesis-scores — submit thesis scores.
     * Body: { scores: [{ score: 0-60 }, ...] }
     *
     * Each value is stored in student_thesis_score and must be unique per
     * evaluation (composite unique constraint), so the same score can never
     * be recorded twice. The combined total (criteria + thesis) is capped
     * at 100.
     */
    public function storeThesisScores(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        $validated = $request->validate([
            'scores'         => ['required', 'array'],
            'scores.*.score' => ['required', 'numeric', 'min:0', 'max:60'],
        ]);

        $values = array_map(fn ($s) => (float) $s['score'], $validated['scores']);

        // Each score value can be recorded at most once per evaluation.
        if (count($values) !== count(array_unique($values))) {
            return $this->error('errors.duplicate_thesis_score', [], 422);
        }

        try {
            DB::transaction(function () use ($defenseEvaluation, $values) {
                $defenseEvaluation->thesisScores()->delete();

                foreach ($values as $value) {
                    $defenseEvaluation->thesisScores()->create(['score' => $value]);
                }

                EvaluationService::recompute($defenseEvaluation);
            });
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.duplicate_thesis_score', [], 422);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'defense-evaluation.thesis-score', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", 'Thesis scores submitted');

        $fresh = $defenseEvaluation->fresh();

        return $this->success([
            'total_score'  => $fresh->total_score,
            'max_score'    => $fresh->max_score,
            'final_grade'  => $fresh->final_grade,
            'thesis_scores' => $fresh->thesisScores()->orderBy('score')->get(),
        ], 'Thesis scores saved; evaluation recomputed');
    }

    /**
     * POST /defense-evaluations/{id}/referees — attach a defense referee.
     */
    public function storeReferee(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'defense_referee_id' => ['required', 'integer', 'exists:defense_referees,defense_referee_id'],
        ]);

        $referee = DefenseReferee::with('verificationForm')->findOrFail($data['defense_referee_id']);
        if ($referee->verificationForm?->student_program_id !== $defenseEvaluation->student_program_id) {
            return $this->error('errors.referee_belongs_to_a_different_student_program', [], 422);
        }

        try {
            $link = DefenseEvaluationReferee::create([
                'defense_evaluation_id' => $defenseEvaluation->defense_evaluation_id,
                'defense_referee_id'    => $data['defense_referee_id'],
            ]);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.referee_already_attached_to_this_evaluation', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'defense-evaluation.referee', "defense_evaluation_referee:{$link->defense_evaluation_referee_id}", 'Attached defense referee');

        return $this->success(['id' => $link->defense_evaluation_referee_id], 'Referee attached to evaluation', 201);
    }

    /**
     * POST /defense-evaluations/{id}/complete — finalize the evaluation.
     */
    public function complete(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('errors.defense_evaluation_outside_your_organizational_scope', [], 403);
        }

        // Recompute before completing
        EvaluationService::recompute($defenseEvaluation);
        $defenseEvaluation->update(['status' => 'completed']);

        ActivityLogger::log($request->user(), 'defense-evaluation.complete', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", "Completed defense, grade {$defenseEvaluation->final_grade}");

        return $this->success([
            'total_score' => $defenseEvaluation->total_score,
            'max_score'   => $defenseEvaluation->max_score,
            'final_grade' => $defenseEvaluation->final_grade,
        ], 'Defense evaluation completed');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    /**
     * Auto-carry the verification form's jury onto the evaluation.
     * Referees are assigned on the verification form (FR-136..140); the
     * defense evaluation links them (FR-156..161, same-program trigger).
     * Idempotent — only missing links are created.
     */
    private function carryReferees(DefenseEvaluation $evaluation): void
    {
        $ids = DefenseReferee::whereHas('verificationForm', function ($q) use ($evaluation) {
            $q->where('student_program_id', $evaluation->student_program_id);
        })->pluck('defense_referee_id');

        foreach ($ids as $id) {
            try {
                DefenseEvaluationReferee::firstOrCreate([
                    'defense_evaluation_id' => $evaluation->defense_evaluation_id,
                    'defense_referee_id'    => $id,
                ]);
            } catch (\Illuminate\Database\QueryException) {
                // Concurrent insert won the race — safe to ignore.
            }
        }
    }

    private function evaluationInScope(User $user, DefenseEvaluation $evaluation): bool
    {
        return $this->programInScope($user, $evaluation->student_program_id);
    }
}
