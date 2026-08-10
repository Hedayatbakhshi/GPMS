<?php

namespace App\Http\Controllers;

use App\Models\Constant;
use App\Models\EvaluationCriterion;
use App\Models\LocationOfPresentation;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;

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
