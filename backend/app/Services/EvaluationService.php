<?php

namespace App\Services;

use App\Models\DefenseEvaluation;
use Illuminate\Support\Facades\DB;

/**
 * Defense evaluation business logic — centralized service handling:
 *  - Loading active evaluation template (criteria)
 *  - Validating scores against criterion maximum_score
 *  - Computing total score, max score, percentage
 *  - Determining performance grade (100-point scale)
 *  - Saving evaluations in a transaction
 */
class EvaluationService
{
    /**
     * Maximum possible thesis score (student_thesis_score) — part of the
     * 100-point evaluation (categories + thesis).
     */
    public const THESIS_MAX = 60;

    /**
     * Performance grade thresholds (100-point scale, non-overlapping).
     * Stored as static config so callers can adjust if needed.
     */
    public static function getGradeRanges(): array
    {
        return [
            ['min' => 93, 'label' => 'بسیار خوب', 'label_en' => 'Excellent',  'key' => 'excellent'],
            ['min' => 80, 'label' => 'خوب',        'label_en' => 'Good',       'key' => 'good'],
            ['min' => 70, 'label' => 'متوسط',      'label_en' => 'Average',    'key' => 'average'],
            ['min' => 60, 'label' => 'ضعیف',       'label_en' => 'Poor',       'key' => 'poor'],
            ['min' => 50, 'label' => 'بسیار ضعیف', 'label_en' => 'Very Poor',  'key' => 'very_poor'],
            ['min' => 0,  'label' => 'مردود',      'label_en' => 'Fail',       'key' => 'fail'],
        ];
    }

    /**
     * Determine the grade label for a given percentage (0–100).
     */
    public static function calculateGrade(float $percentage): array
    {
        foreach (self::getGradeRanges() as $range) {
            if ($percentage >= $range['min']) {
                return $range;
            }
        }
        return self::getGradeRanges()[count(self::getGradeRanges()) - 1];
    }

    /**
     * Recompute total_score, max_score, and final_grade from the
     * active criteria, existing scores, and thesis scores.
     *
     * total_score = criterion scores + thesis scores, capped at 100.
     */
    public static function recompute(DefenseEvaluation $evaluation): void
    {
        $criteriaTotal = (float) $evaluation->scores()->sum('score');
        $thesisTotal = (float) $evaluation->thesisScores()->sum('score');

        // Combined total must never exceed 100.
        $total = min($criteriaTotal + $thesisTotal, 100.0);

        // Max score = sum of maximum_score for all active criteria + thesis max.
        $maxScore = (float) \App\Models\EvaluationCriterion::where('is_active', true)->sum('maximum_score') + self::THESIS_MAX;

        $percentage = $maxScore > 0 ? min(($total / $maxScore) * 100, 100) : 0;
        $grade = self::calculateGrade($percentage);

        $evaluation->forceFill([
            'total_score' => $total,
            'max_score'   => $maxScore,
            'final_grade' => $grade['label'],
        ])->save();
    }

    /**
     * Save an evaluation with all its scores in a transaction.
     * Validates every score against the criterion's maximum_score.
     *
     * @param DefenseEvaluation $evaluation
     * @param array             $scores  [{ criterion_id => int, score => float }]
     * @throws \InvalidArgumentException on validation failure
     */
    public static function saveWithScores(DefenseEvaluation $evaluation, array $scores): void
    {
        DB::transaction(function () use ($evaluation, $scores) {
            // Clear existing scores
            $evaluation->scores()->delete();

            foreach ($scores as $entry) {
                $criterionId = (int) ($entry['criterion_id'] ?? 0);
                $score = (float) ($entry['score'] ?? 0);

                if ($criterionId <= 0) {
                    throw new \InvalidArgumentException("Invalid criterion_id: {$criterionId}");
                }

                $criterion = \App\Models\EvaluationCriterion::find($criterionId);
                if (! $criterion) {
                    throw new \InvalidArgumentException("Criterion not found: {$criterionId}");
                }

                // Score validation: must be 0 <= score <= maximum_score
                if ($score < 0 || $score > $criterion->maximum_score) {
                    throw new \InvalidArgumentException(
                        "Score {$score} is out of range (0–{$criterion->maximum_score}) for criterion: {$criterion->criterion_name}"
                    );
                }

                $evaluation->scores()->create([
                    'criterion_id' => $criterionId,
                    'score'        => $score,
                ]);
            }

            self::recompute($evaluation);
        });
    }
}
