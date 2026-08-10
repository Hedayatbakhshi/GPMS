<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SuggestedSupervisorTeacher extends Model
{
    protected $table = 'suggested_supervisor_teachers';

    protected $primaryKey = 'suggested_supervisor_id';

    public $timestamps = false;

    protected $fillable = [
        'suggestion_form_id',
        'supervisor_teacher_id',
        'confirmation_status',
    ];

    public function suggestionForm(): BelongsTo
    {
        return $this->belongsTo(SuggestionForm::class, 'suggestion_form_id');
    }

    public function supervisorTeacher(): BelongsTo
    {
        return $this->belongsTo(SupervisorTeacher::class, 'supervisor_teacher_id');
    }
}
