<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DefenseReferee extends Model
{
    protected $table = 'defense_referees';

    protected $primaryKey = 'defense_referee_id';

    public $timestamps = false;

    protected $fillable = [
        'verification_form_id',
        'supervisor_teacher_id',
        'chairman_signature',
    ];

    protected function casts(): array
    {
        return [
            'chairman_signature' => 'boolean',
        ];
    }

    public function verificationForm(): BelongsTo
    {
        return $this->belongsTo(VerificationForm::class, 'verification_form_id');
    }

    public function supervisorTeacher(): BelongsTo
    {
        return $this->belongsTo(SupervisorTeacher::class, 'supervisor_teacher_id');
    }
}
