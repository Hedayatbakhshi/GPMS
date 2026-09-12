<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SupervisorTeacher extends Model
{
    protected $table = 'supervisor_teachers';

    protected $primaryKey = 'supervisor_teacher_id';

    protected $fillable = [
        'department_id',
        'user_id',
        'name',
        'last_name',
        'gender',
        'academic_rank',
        'academic_degree',
        'specialization',
        'contact_information',
    ];

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    /** The user account this supervisor record belongs to (SEC-019). */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function studentPrograms(): HasMany
    {
        return $this->hasMany(StudentProgram::class, 'supervisor_teacher_id');
    }
}
