<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Librarian extends Model
{
    protected $table = 'librarians';

    protected $primaryKey = 'librarian_id';

    protected $fillable = [
        'librarian_name',
        'library_id',
        'phone',
        'signature',
    ];

    public function library(): BelongsTo
    {
        return $this->belongsTo(Library::class, 'library_id');
    }
}
