<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Declaration of Commitment (تعهد نامه) — one record per student program,
 * tracking whether the signed pledge has been verified by the office.
 */
class CommitmentForm extends Model
{
    protected $table = 'commitment_forms';

    protected $primaryKey = 'commitment_form_id';

    protected $fillable = [
        'student_program_id',
        'father_name',
        'job_title',
        'workplace',
        'ministry',
        'verified',
    ];

    protected function casts(): array
    {
        return [
            'verified' => 'boolean',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }
}
