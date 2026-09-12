<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SuggestionForm extends Model
{
    protected $table = 'suggestion_forms';

    protected $primaryKey = 'suggestion_form_id';

    protected $fillable = [
        'student_program_id',
        'registration_date',
        'research_type',
        'student_verification',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'registration_date' => 'date',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    public function topics(): HasMany
    {
        return $this->hasMany(SuggestedTopic::class, 'suggestion_form_id');
    }

    public function suggestedSupervisors(): HasMany
    {
        return $this->hasMany(SuggestedSupervisorTeacher::class, 'suggestion_form_id');
    }

    public function committeeDecision(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(CommitteeDecision::class, 'suggestion_form_id');
    }
}
