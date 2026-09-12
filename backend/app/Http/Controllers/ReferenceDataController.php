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

    /** GET /evaluation-criteria — all criteria sorted by sort_order */
    public function criteria(): JsonResponse
    {
        return $this->success(
            EvaluationCriterion::orderBy('sort_order')->orderBy('criterion_id')->get(),
            'Evaluation criteria retrieved'
        );
    }

    /** GET /evaluation-criteria/active — active criteria only, for evaluation form */
    public function activeCriteria(): JsonResponse
    {
        return $this->success(
            EvaluationCriterion::where('is_active', true)
                ->orderBy('sort_order')
                ->orderBy('criterion_id')
                ->get(),
            'Active evaluation criteria retrieved'
        );
    }

    /**
     * POST /evaluation-criteria — create a reusable criterion.
     */
    public function storeCriterion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'criterion_name' => ['required', 'string', 'min:2', 'max:255'],
            'category'       => ['nullable', 'string', 'max:255'],
            'description'    => ['nullable', 'string', 'max:2000'],
            'maximum_score'  => ['required', 'integer', 'min:1', 'max:100'],
            'sort_order'     => ['nullable', 'integer'],
            'is_active'      => ['nullable', 'boolean'],
        ]);

        // Prevent duplicate categories
        if (!empty($data['category'])) {
            $exists = EvaluationCriterion::where('category', $data['category'])->exists();
            if ($exists) {
                return $this->error('errors.this_category_already_exists', [], 422);
            }
        }

        $maxSortOrder = EvaluationCriterion::max('sort_order') ?? 0;

        $criterion = EvaluationCriterion::create([
            'criterion_name' => $data['criterion_name'],
            'category'       => $data['category'] ?? null,
            'description'    => $data['description'] ?? null,
            'maximum_score'  => $data['maximum_score'],
            'sort_order'     => $data['sort_order'] ?? ($maxSortOrder + 1),
            'is_active'      => $data['is_active'] ?? true,
        ]);

        ActivityLogger::log($request->user(), 'criterion.create', "criterion:{$criterion->criterion_id}", 'Created evaluation criterion');

        return $this->success(['id' => $criterion->criterion_id, 'max_total' => $this->getMaxTotal()], 'Evaluation criterion created', 201);
    }

    /** PUT /evaluation-criteria/{evaluationCriterion} */
    public function updateCriterion(Request $request, EvaluationCriterion $evaluationCriterion): JsonResponse
    {
        $data = $request->validate([
            'criterion_name' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
            'category'       => ['sometimes', 'nullable', 'string', 'max:255'],
            'description'    => ['nullable', 'string', 'max:2000'],
            'maximum_score'  => ['sometimes', 'integer', 'min:1', 'max:100'],
            'sort_order'     => ['nullable', 'integer'],
            'is_active'      => ['nullable', 'boolean'],
        ]);

        $evaluationCriterion->update(array_filter([
            'criterion_name' => $data['criterion_name'] ?? null,
            'category'       => array_key_exists('category', $data) ? $data['category'] : null,
            'description'    => array_key_exists('description', $data) ? $data['description'] : null,
            'maximum_score'  => $data['maximum_score'] ?? null,
            'sort_order'     => $data['sort_order'] ?? null,
            'is_active'      => array_key_exists('is_active', $data) ? $data['is_active'] : null,
        ], fn ($v) => $v !== null));

        ActivityLogger::log($request->user(), 'criterion.update', "criterion:{$evaluationCriterion->criterion_id}", 'Updated evaluation criterion');

        return $this->success(['id' => $evaluationCriterion->criterion_id, 'max_total' => $this->getMaxTotal()], 'Evaluation criterion updated');
    }

    /**
     * DELETE /evaluation-criteria/{evaluationCriterion}
     *
     * Removes the criterion and any related scores.
     */
    public function destroyCriterion(Request $request, EvaluationCriterion $evaluationCriterion): JsonResponse
    {
        $evaluationCriterion->scores()->delete();
        $evaluationCriterion->delete();

        ActivityLogger::log($request->user(), 'criterion.delete', "criterion:{$evaluationCriterion->criterion_id}", 'Deleted evaluation criterion');

        return $this->success(['max_total' => $this->getMaxTotal()], 'Evaluation criterion deleted');
    }

    /**
     * PUT /evaluation-criteria/category — rename a category across all its criteria.
     * Expects: { old_name: string, new_name: string }
     */
    public function renameCategory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'old_name' => ['required', 'string', 'min:1', 'max:255'],
            'new_name' => ['required', 'string', 'min:1', 'max:255'],
        ]);

        $oldName = $data['old_name'];
        $newName = $data['new_name'];

        if (trim($oldName) === '—' || trim($oldName) === '') {
            return $this->error('errors.this_category_already_exists', [], 422);
        }

        if (trim($newName) === '') {
            return $this->error('errors.this_category_already_exists', [], 422);
        }

        $affected = EvaluationCriterion::where('category', $oldName);
        if (!$affected->exists()) {
            return $this->error('errors.this_category_already_exists', [], 422);
        }

        // Renaming to a name that another (different) category already uses would merge them
        if ($newName !== $oldName && EvaluationCriterion::where('category', $newName)->exists()) {
            return $this->error('errors.this_category_already_exists', [], 422);
        }

        $count = $affected->update(['category' => $newName]);

        ActivityLogger::log($request->user(), 'criterion.update', "category:{$oldName}", "Renamed evaluation criterion category to {$newName}");

        return $this->success(['count' => $count, 'max_total' => $this->getMaxTotal()], 'Evaluation criterion updated');
    }

    /**
     * PUT /evaluation-criteria/reorder — reorder criteria.
     * Expects: { order: [criterion_id, criterion_id, ...] }
     */
    public function reorder(Request $request): JsonResponse
    {
        $data = $request->validate([
            'order' => ['required', 'array'],
            'order.*' => ['required', 'integer', 'exists:evaluation_criteria,criterion_id'],
        ]);

        foreach ($data['order'] as $index => $criterionId) {
            EvaluationCriterion::where('criterion_id', $criterionId)->update(['sort_order' => $index + 1]);
        }

        return $this->success([], 'Criteria reordered');
    }

    /** GET /locations-of-presentation */
    public function locations(): JsonResponse
    {
        return $this->success(LocationOfPresentation::orderBy('location_name')->get(), 'Locations retrieved');
    }

    /** POST /locations-of-presentation — add a presentation location. */
    public function storeLocation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'location_name' => ['required', 'string', 'min:2', 'max:255'],
            'remarks'       => ['nullable', 'string', 'max:2000'],
        ]);

        $location = LocationOfPresentation::create([
            'location_name' => $data['location_name'],
            'remarks'       => $data['remarks'] ?? null,
        ]);

        ActivityLogger::log($request->user(), 'location.create', "location:{$location->location_id}", "Created presentation location {$location->location_name}");

        return $this->success(['id' => $location->location_id], 'Location created', 201);
    }

    /** PUT /locations-of-presentation/{locationOfPresentation} */
    public function updateLocation(Request $request, LocationOfPresentation $locationOfPresentation): JsonResponse
    {
        $data = $request->validate([
            'location_name' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
            'remarks'       => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        // array_key_exists (not array_filter) so an explicit null remarks
        // actually clears the column.
        $payload = [];
        if (array_key_exists('location_name', $data)) {
            $payload['location_name'] = $data['location_name'];
        }
        if (array_key_exists('remarks', $data)) {
            $payload['remarks'] = $data['remarks'];
        }

        $locationOfPresentation->update($payload);

        ActivityLogger::log($request->user(), 'location.update', "location:{$locationOfPresentation->location_id}", "Updated presentation location {$locationOfPresentation->location_name}");

        return $this->success(['id' => $locationOfPresentation->location_id], 'Location updated');
    }

    /**
     * DELETE /locations-of-presentation/{locationOfPresentation}
     *
     * Existing defense evaluations reference the location with
     * ON DELETE SET NULL, so deleting one only clears the link on past
     * evaluations — nothing else is affected.
     */
    public function destroyLocation(Request $request, LocationOfPresentation $locationOfPresentation): JsonResponse
    {
        ActivityLogger::log($request->user(), 'location.delete', "location:{$locationOfPresentation->location_id}", "Deleted presentation location {$locationOfPresentation->location_name}");

        $locationOfPresentation->delete();

        return $this->success([], 'Location deleted');
    }

    /** GET /constants */
    public function constants(): JsonResponse
    {
        return $this->success(Constant::orderBy('constant_name')->get(), 'Constants retrieved');
    }

    /**
     * Compute the sum of maximum_score for all active criteria.
     */
    private function getMaxTotal(): float
    {
        return (float) EvaluationCriterion::where('is_active', true)->sum('maximum_score');
    }
}
