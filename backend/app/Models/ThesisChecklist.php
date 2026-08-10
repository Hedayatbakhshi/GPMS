<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ThesisChecklist extends Model
{
    protected $table = 'thesis_checklists';

    protected $primaryKey = 'checklist_id';

    protected $fillable = [
        'student_program_id',
        'graduation_year',
        'create_date',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'create_date' => 'date',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(ChecklistAnswer::class, 'checklist_id');
    }
}
