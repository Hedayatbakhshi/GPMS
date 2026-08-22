<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EvaluationCriterion extends Model
{
    protected $table = 'evaluation_criteria';

    protected $primaryKey = 'criterion_id';

    protected $fillable = [
        'criterion_name',
        'category',
        'maximum_score',
        'description',
    ];

    protected function casts(): array
    {
        return [
            'maximum_score' => 'float',
        ];
    }

    public function scores(): HasMany
    {
        return $this->hasMany(EvaluationScore::class, 'criterion_id');
    }
}
