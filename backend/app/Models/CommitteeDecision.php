<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommitteeDecision extends Model
{
    protected $table = 'committee_decisions';

    protected $primaryKey = 'committee_decision_id';

    protected $fillable = [
        'suggestion_form_id',
        'committee_id',
        'approved_topic_id',
        'approved_supervisor_id',
        'decision_date',
        'remarks',
        'chairman_verification',
        'verification',
    ];

    protected function casts(): array
    {
        return [
            'decision_date' => 'date',
        ];
    }

    public function studentProgram(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(StudentProgram::class, 'decision_id');
    }

    public function proposal(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(Proposal::class, 'decision_id');
    }

    public function suggestionForm(): BelongsTo
    {
        return $this->belongsTo(SuggestionForm::class, 'suggestion_form_id');
    }

    public function committee(): BelongsTo
    {
        return $this->belongsTo(Committee::class, 'committee_id');
    }

    public function approvedTopic(): BelongsTo
    {
        return $this->belongsTo(SuggestedTopic::class, 'approved_topic_id');
    }

    public function approvedSupervisor(): BelongsTo
    {
        return $this->belongsTo(SuggestedSupervisorTeacher::class, 'approved_supervisor_id');
    }
}
