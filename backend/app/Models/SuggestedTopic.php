<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SuggestedTopic extends Model
{
    protected $table = 'suggested_topics';

    protected $primaryKey = 'suggested_topic_id';

    public $timestamps = false;

    protected $fillable = [
        'suggestion_form_id',
        'topic_name',
        'confirmation_status',
        'student_verification',
    ];

    public function suggestionForm(): BelongsTo
    {
        return $this->belongsTo(SuggestionForm::class, 'suggestion_form_id');
    }

    public function studentProgram()
    {
        return $this->hasOne(StudentProgram::class, 'suggested_topic_id');
    }


}
