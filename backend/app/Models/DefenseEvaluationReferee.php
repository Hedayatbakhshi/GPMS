<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DefenseEvaluationReferee extends Model
{
    protected $table = 'defense_evaluation_referees';

    protected $primaryKey = 'defense_evaluation_referee_id';

    public $timestamps = false;

    protected $fillable = [
        'defense_evaluation_id',
        'defense_referee_id',
    ];

    public function evaluation(): BelongsTo
    {
        return $this->belongsTo(DefenseEvaluation::class, 'defense_evaluation_id');
    }

    public function referee(): BelongsTo
    {
        return $this->belongsTo(DefenseReferee::class, 'defense_referee_id');
    }
}
