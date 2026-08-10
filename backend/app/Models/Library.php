<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Library extends Model
{
    protected $table = 'libraries';

    protected $primaryKey = 'library_id';

    protected $fillable = [
        'library_name',
        'library_type',
        'faculty_id',
        'university_id',
    ];

    public function faculty(): BelongsTo
    {
        return $this->belongsTo(Faculty::class, 'faculty_id');
    }

    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    public function librarians(): HasMany
    {
        return $this->hasMany(Librarian::class, 'library_id');
    }
}
