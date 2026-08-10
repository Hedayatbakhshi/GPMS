<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Department extends Model
{
    protected $table = 'departments';

    protected $primaryKey = 'department_id';

    protected $fillable = [
        'faculty_id',
        'department_name',
        'status',
    ];

    public function faculty(): BelongsTo
    {
        return $this->belongsTo(Faculty::class, 'faculty_id');
    }

    public function studentPrograms(): HasMany
    {
        return $this->hasMany(StudentProgram::class, 'department_id');
    }

    public function supervisorTeachers(): HasMany
    {
        return $this->hasMany(SupervisorTeacher::class, 'department_id');
    }
}
