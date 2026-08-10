<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class University extends Model
{
    protected $table = 'universities';

    protected $primaryKey = 'university_id';

    protected $fillable = [
        'university_name',
        'address',
        'status',
    ];

    public function faculties(): HasMany
    {
        return $this->hasMany(Faculty::class, 'university_id');
    }
}
