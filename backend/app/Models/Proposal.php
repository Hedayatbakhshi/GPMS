<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Proposal extends Model
{
    protected $table = 'proposals';

    protected $primaryKey = 'proposal_id';

    protected $fillable = [
        'student_program_id',
        'decision_id',
        'title',
        'pdf_path',
        'word_path',
        'registration_date',
        'version',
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

    public function committeeDecision(): BelongsTo
    {
        return $this->belongsTo(CommitteeDecision::class, 'decision_id');
    }
}
