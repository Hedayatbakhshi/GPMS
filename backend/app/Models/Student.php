<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Student extends Model
{
    protected $table = 'students';

    protected $primaryKey = 'student_id';

    protected $fillable = [
        'registration_number',
        'name',
        'father_name',
        'last_name',
        'contact_information',
        'email',
    ];

    public function studentPrograms(): HasMany
    {
        return $this->hasMany(StudentProgram::class, 'student_id');
    }
}
