<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReceivingDocument extends Model
{
    protected $table = 'receiving_documents';

    protected $primaryKey = 'receiving_document_id';

    protected $fillable = [
        'student_program_id',
        'file_path',
        'received_date',
        'department_head_sign_date',
        'supervisor_sign_date',
        'remarks',
    ];

    /** `teacher` is derived from the student program — kept in the payload. */
    protected $appends = ['teacher'];

    protected function casts(): array
    {
        return [
            'received_date'           => 'date',
            'department_head_sign_date' => 'date',
            'supervisor_sign_date'    => 'date',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    /**
     * The supervisor teacher is NOT stored on this document any more (review
     * notes #13) — it is read through the student program so it can never
     * drift from the program's assigned supervisor.
     */
    public function getTeacherAttribute(): ?SupervisorTeacher
    {
        return $this->studentProgram?->supervisorTeacher;
    }

    public function approvals(): HasMany
    {
        return $this->hasMany(DocumentLibraryApproval::class, 'receiving_document_id');
    }
}
