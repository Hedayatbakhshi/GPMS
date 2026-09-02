<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ChecklistCategory extends Model
{
    protected $table = 'checklist_categories';

    protected $primaryKey = 'category_id';

    public $timestamps = false;

    protected $fillable = [
        'category_name',
        'sort_order',
    ];

    public function questions(): HasMany
    {
        return $this->hasMany(ChecklistQuestion::class, 'category_id');
    }
}
