<?php

namespace App\Services;

use App\Models\DefenseEvaluation;

/**
 * Defense evaluation calculation (FR-145..147): the total score is computed
 * automatically from the evaluation scores. Each criterion is scored on a
 * 1-5 scale, so the total is simply the sum of the scores and there is no
 * letter grade — the numeric total out of 5 × criterion count is the result.
 */
class EvaluationService
{
    public static function recompute(DefenseEvaluation $evaluation): void
    {
        $total = (float) $evaluation->scores()->sum('score');

        $evaluation->forceFill([
            'total_score' => $total,
            'final_grade' => null,
        ])->save();
    }
}
