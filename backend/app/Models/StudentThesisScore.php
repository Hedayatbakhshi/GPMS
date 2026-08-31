<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StudentThesisScore extends Model
{
    protected $table = 'student_thesis_score';

    protected $primaryKey = 'student_thesis_score_id';

    public $timestamps = true;

    protected $fillable = [
        'evaluation_id',
        'score',
    ];

    protected function casts(): array
    {
        return [
            'score' => 'float',
        ];
    }

    public function evaluation(): BelongsTo
    {
        return $this->belongsTo(DefenseEvaluation::class, 'evaluation_id');
    }
}
