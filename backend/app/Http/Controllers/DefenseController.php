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

/**
 * Defense evaluations (FR-141..161): the total score is computed
 * automatically (FR-145..147) whenever a referee submits scores, on a
 * fixed 1-5 scale per criterion (no letter grade).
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
            ->with(['studentProgram.student', 'location', 'scores.criterion']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Defense evaluations retrieved'
        );
    }

    /**
     * POST /defense-evaluations — create a new defense evaluation.
     * 
     * Two guards before creation:
     *  1. Org scope: the student program must be accessible to this user.
     *  2. FR-135 prerequisite: the student program must already have a
     *     verification form with status 'verified'.
     * 
     * The unique constraint on student_program_id means a program can only
     * have one defense evaluation. The QueryException catch converts the
     * raw SQLSTATE 23000 (integrity constraint violation) into a clean 409.
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'location_id'        => ['nullable', 'integer', 'exists:locations_of_presentation,location_id'],
            'defense_date'       => ['nullable', 'date'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('Student program outside your organizational scope', [], 403);
        }

        // FR-135: only a program verified for defense may be evaluated.
        $verified = VerificationForm::where('student_program_id', $data['student_program_id'])
            ->where('status', 'verified')
            ->exists();
        if (! $verified) {
            return $this->error('Student program must be verified before defense evaluation', [], 422);
        }

        try {
            $evaluation = DefenseEvaluation::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('A defense evaluation already exists for this student program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'defense-evaluation.create', "defense_evaluation:{$evaluation->defense_evaluation_id}", 'Created defense evaluation');

        return $this->success(['id' => $evaluation->defense_evaluation_id], 'Defense evaluation created', 201);
    }

    public function show(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('Defense evaluation outside your organizational scope', [], 403);
        }

        return $this->success(
            $defenseEvaluation->load(['studentProgram.student', 'location', 'scores.criterion', 'referees.referee.supervisorTeacher']),
            'Defense evaluation retrieved'
        );
    }

    public function update(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('Defense evaluation outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'location_id'  => ['sometimes', 'nullable', 'integer', 'exists:locations_of_presentation,location_id'],
            'defense_date' => ['sometimes', 'nullable', 'date'],
            'status'       => ['sometimes', 'in:pending,completed'],
        ]);

        $defenseEvaluation->update($data);

        ActivityLogger::log($request->user(), 'defense-evaluation.update', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", "Defense status: {$defenseEvaluation->status}");

        return $this->success(['id' => $defenseEvaluation->defense_evaluation_id], 'Defense evaluation updated');
    }

    /**
     * POST /defense-evaluations/{id}/scores — submit one score per criterion
     * (FR-151..155). Each criterion is scored on a 1-5 scale; total + grade
     * recomputed (total only — there is no letter grade).
     */
    /**
     * POST /defense-evaluations/{id}/scores — submit one score per criterion
     * (FR-151..155). Each criterion is scored on a 1-5 scale; total + grade
     * recomputed (total only — there is no letter grade).
     * 
     * updateOrCreate is used so that re-submitting a score for the same
     * criterion simply overwrites the previous value rather than failing
     * or creating a duplicate row.
     */
    public function storeScore(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('Defense evaluation outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'criterion_id' => ['required', 'integer', 'exists:evaluation_criteria,criterion_id'],
            'score'        => ['required', 'integer', 'min:1', 'max:5'],
        ]);

        // updateOrCreate upserts on the (evaluation, criterion) unique key.
        $score = $defenseEvaluation->scores()->updateOrCreate(
            ['criterion_id' => $data['criterion_id']],
            ['score' => $data['score']]
        );

        // Recompute the total score immediately so the UI can show the
        // updated total without a separate fetch.
        EvaluationService::recompute($defenseEvaluation);

        ActivityLogger::log($request->user(), 'defense-evaluation.score', "evaluation_score:{$score->evaluation_score_id}", "Scored criterion #{$data['criterion_id']}");

        return $this->success([
            'id'          => $score->evaluation_score_id,
            'total_score' => $defenseEvaluation->total_score,
            'final_grade' => $defenseEvaluation->final_grade,
        ], 'Score recorded; evaluation recomputed');
    }

    /**
     * POST /defense-evaluations/{id}/referees — attach a defense referee
     * (FR-156..161).
     */
    public function storeReferee(Request $request, DefenseEvaluation $defenseEvaluation): JsonResponse
    {
        if (! $this->evaluationInScope($request->user(), $defenseEvaluation)) {
            return $this->error('Defense evaluation outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'defense_referee_id' => ['required', 'integer', 'exists:defense_referees,defense_referee_id'],
        ]);

        // FR-161: the referee's verification form must belong to the same
        // student program as the evaluation (also enforced by a trigger;
        // checking here returns a clean 422).
        $referee = DefenseReferee::with('verificationForm')->findOrFail($data['defense_referee_id']);
        if ($referee->verificationForm?->student_program_id !== $defenseEvaluation->student_program_id) {
            return $this->error('Referee belongs to a different student program', [], 422);
        }

        try {
            $link = DefenseEvaluationReferee::create([
                'defense_evaluation_id' => $defenseEvaluation->defense_evaluation_id,
                'defense_referee_id'    => $data['defense_referee_id'],
            ]);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('Referee already attached to this evaluation', [], 409);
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
            return $this->error('Defense evaluation outside your organizational scope', [], 403);
        }

        $defenseEvaluation->update(['status' => 'completed']);

        ActivityLogger::log($request->user(), 'defense-evaluation.complete', "defense_evaluation:{$defenseEvaluation->defense_evaluation_id}", "Completed defense, grade {$defenseEvaluation->final_grade}");

        return $this->success([
            'total_score' => $defenseEvaluation->total_score,
            'final_grade' => $defenseEvaluation->final_grade,
        ], 'Defense evaluation completed');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function evaluationInScope(User $user, DefenseEvaluation $evaluation): bool
    {
        return $this->programInScope($user, $evaluation->student_program_id);
    }
}
