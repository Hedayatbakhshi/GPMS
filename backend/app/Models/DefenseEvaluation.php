<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DefenseEvaluation extends Model
{
    protected $table = 'defense_evaluations';

    protected $primaryKey = 'defense_evaluation_id';

    protected $fillable = [
        'student_program_id',
        'location_id',
        'defense_date',
        'total_score',
        'max_score',
        'final_grade',
        'status',
        'chairman_verification',
    ];

    protected function casts(): array
    {
        return [
            'defense_date' => 'date',
            'total_score'  => 'float',
            'max_score'    => 'float',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(LocationOfPresentation::class, 'location_id');
    }

    public function scores(): HasMany
    {
        return $this->hasMany(EvaluationScore::class, 'defense_evaluation_id');
    }

    public function thesisScores(): HasMany
    {
        return $this->hasMany(StudentThesisScore::class, 'evaluation_id');
    }

    public function referees(): HasMany
    {
        return $this->hasMany(DefenseEvaluationReferee::class, 'defense_evaluation_id');
    }
}
