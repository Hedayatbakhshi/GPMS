<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VerificationForm extends Model
{
    protected $table = 'verification_forms';

    protected $primaryKey = 'verification_form_id';

    protected $fillable = [
        'student_program_id',
        'verification_date',
        'status',
        'defense_date',
        'suggested_supervisor_verification',
        'remarks',
    ];

    protected function casts(): array
    {
        return [
            'verification_date' => 'date',
            'defense_date'      => 'date',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    public function referees(): HasMany
    {
        return $this->hasMany(DefenseReferee::class, 'verification_form_id');
    }
}
