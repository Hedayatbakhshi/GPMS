<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ResearchProgressReport extends Model
{
    protected $table = 'research_progress_reports';

    protected $primaryKey = 'progress_report_id';

    protected $fillable = [
        'student_program_id',
        'report_date',
        'supervisor_opinion',
        'approval_status',
        'remarks',
    ];

    /** The related program's research type is surfaced read-only (review notes #9). */
    protected $appends = ['research_type'];

    protected function casts(): array
    {
        return [
            'report_date' => 'date',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    /**
     * Research type comes from the program's suggestion form
     * (suggestion_forms.research_type) — shown in the table and print form,
     * never edited from the progress report itself.
     */
    public function getResearchTypeAttribute(): ?string
    {
        return $this->studentProgram?->suggestionForm?->research_type;
    }
}
