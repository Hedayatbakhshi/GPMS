<?php

namespace App\Services;

use App\Models\DefenseEvaluation;

/**
 * Defense evaluation calculation (FR-145..147): the total score is computed
 * automatically from the evaluation scores and the final grade is derived
 * from the total — never entered manually.
 *
 * Grading policy: A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, F < 60.
 */
class EvaluationService
{
    public static function recompute(DefenseEvaluation $evaluation): void
    {
        $total = (float) $evaluation->scores()->sum('score');

        $grade = match (true) {
            $total >= 90 => 'A',
            $total >= 80 => 'B',
            $total >= 70 => 'C',
            $total >= 60 => 'D',
            default      => 'F',
        };

        $evaluation->forceFill([
            'total_score' => $total,
            'final_grade' => $grade,
        ])->save();
    }
}
