<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommitteeOpinion extends Model
{
    protected $table = 'committee_opinions';

    protected $primaryKey = 'committee_opinion_id';

    public $timestamps = false;

    protected $fillable = [
        'committee_id',
        'supervisor_teacher_id',
        'opinion',
        'recommendation',
        'opinion_date',
    ];

    protected function casts(): array
    {
        return [
            'opinion_date' => 'date',
        ];
    }

    public function committee(): BelongsTo
    {
        return $this->belongsTo(Committee::class, 'committee_id');
    }

    public function supervisorTeacher(): BelongsTo
    {
        return $this->belongsTo(SupervisorTeacher::class, 'supervisor_teacher_id');
    }
}
