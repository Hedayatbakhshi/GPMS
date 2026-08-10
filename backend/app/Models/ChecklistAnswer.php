<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ChecklistAnswer extends Model
{
    protected $table = 'checklist_answers';

    protected $primaryKey = 'answer_id';

    public $timestamps = false;

    protected $fillable = [
        'checklist_id',
        'question_id',
        'answer',
    ];

    public function checklist(): BelongsTo
    {
        return $this->belongsTo(ThesisChecklist::class, 'checklist_id');
    }

    public function question(): BelongsTo
    {
        return $this->belongsTo(ChecklistQuestion::class, 'question_id');
    }
}
