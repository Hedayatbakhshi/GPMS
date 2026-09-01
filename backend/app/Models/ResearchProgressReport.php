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
        'research_type',
        'supervisor_opinion',
        'approval_status',
        'remarks',
    ];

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
}
