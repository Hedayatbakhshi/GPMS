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
        'teacher_id',
        'file_path',
        'received_date',
        'department_head_sign_date',
        'supervisor_sign_date',
        'remarks',
    ];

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

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(SupervisorTeacher::class, 'teacher_id');
    }

    public function approvals(): HasMany
    {
        return $this->hasMany(DocumentLibraryApproval::class, 'receiving_document_id');
    }
}
