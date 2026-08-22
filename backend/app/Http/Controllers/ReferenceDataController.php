<?php

namespace App\Http\Controllers;

use App\Models\Constant;
use App\Models\EvaluationCriterion;
use App\Models\LocationOfPresentation;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Shared reference data used by defense and document workflows.
 */
class ReferenceDataController extends Controller
{
    use ApiResponse;

    /** GET /evaluation-criteria (FR-148..150) */
    public function criteria(): JsonResponse
    {
        return $this->success(EvaluationCriterion::orderBy('criterion_name')->get(), 'Evaluation criteria retrieved');
    }

    /**
     * POST /evaluation-criteria — create a reusable criterion. Scores are on
     * a fixed 1-5 scale, so the stored maximum is always 5.
     */
/**
     * POST /evaluation-criteria — create a reusable criterion. Scores are on
     * a fixed 1-5 scale (per the design spec), so the stored maximum is
     * always 5 — the frontend never changes it.
     */
    public function storeCriterion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'criterion_name' => ['required', 'string', 'min:2', 'max:255'],
            'category'       => ['nullable', 'string', 'max:255'],
            'description'    => ['nullable', 'string', 'max:2000'],
        ]);

        $criterion = EvaluationCriterion::create([
            'criterion_name' => $data['criterion_name'],
            'category'       => $data['category'] ?? null,
            'description'    => $data['description'] ?? null,
            'maximum_score'  => 5,
        ]);

        ActivityLogger::log($request->user(), 'criterion.create', "criterion:{$criterion->criterion_id}", 'Created evaluation criterion');

        return $this->success(['id' => $criterion->criterion_id], 'Evaluation criterion created', 201);
    }

    /** PUT /evaluation-criteria/{evaluationCriterion} */
    public function updateCriterion(Request $request, EvaluationCriterion $evaluationCriterion): JsonResponse
    {
        $data = $request->validate([
            'criterion_name' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
            'category'       => ['sometimes', 'nullable', 'string', 'max:255'],
            'description'    => ['nullable', 'string', 'max:2000'],
        ]);

        $evaluationCriterion->update([
            'criterion_name' => $data['criterion_name'] ?? $evaluationCriterion->criterion_name,
            'category'       => array_key_exists('category', $data) ? $data['category'] : $evaluationCriterion->category,
            'description'    => array_key_exists('description', $data) ? $data['description'] : $evaluationCriterion->description,
            'maximum_score'  => 5,
        ]);

        ActivityLogger::log($request->user(), 'criterion.update', "criterion:{$evaluationCriterion->criterion_id}", 'Updated evaluation criterion');

        return $this->success(['id' => $evaluationCriterion->criterion_id], 'Evaluation criterion updated');
    }

    /**
     * DELETE /evaluation-criteria/{evaluationCriterion} — blocked once scores
     * have been recorded against it (audit preservation).
     */
/**
     * DELETE /evaluation-criteria/{evaluationCriterion} — blocked once scores
     * have been recorded against it (audit preservation: deleting a criterion
     * that has been used would orphan score rows and break report totals).
     */
    public function destroyCriterion(Request $request, EvaluationCriterion $evaluationCriterion): JsonResponse
    {
        if ($evaluationCriterion->scores()->exists()) {
            return $this->error('Criterion has recorded scores and cannot be deleted', [], 409);
        }

        $evaluationCriterion->delete();

        ActivityLogger::log($request->user(), 'criterion.delete', "criterion:{$evaluationCriterion->criterion_id}", 'Deleted evaluation criterion');

        return $this->success([], 'Evaluation criterion deleted');
    }

    /** GET /locations-of-presentation (Dictionary #32) */
    public function locations(): JsonResponse
    {
        return $this->success(LocationOfPresentation::orderBy('location_name')->get(), 'Locations retrieved');
    }

    /** GET /constants (Dictionary #31, #40) */
    public function constants(): JsonResponse
    {
        return $this->success(Constant::orderBy('constant_name')->get(), 'Constants retrieved');
    }
}
