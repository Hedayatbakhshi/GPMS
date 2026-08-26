<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Degree extends Model
{
    protected $table = 'degrees';

    protected $primaryKey = 'degree_id';

    protected $fillable = [
        'degree_name',
        'level',
        'description',
    ];

    public function studentPrograms(): HasMany
    {
        return $this->hasMany(StudentProgram::class, 'degree_id');
    }
}
