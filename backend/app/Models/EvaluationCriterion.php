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
        'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'maximum_score' => 'float',
            'is_active'     => 'boolean',
            'sort_order'    => 'integer',
        ];
    }

    public function scores(): HasMany
    {
        return $this->hasMany(EvaluationScore::class, 'criterion_id');
    }
}
