<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Academic class within an educational plan (`classes` table — "class" is a
 * reserved word in PHP, hence the model name).
 */
class AcademicClass extends Model
{
    protected $table = 'classes';

    protected $primaryKey = 'class_id';

    protected $fillable = [
        'educational_plan_id',
        'class_name',
        'year',
    ];

    public function educationalPlan(): BelongsTo
    {
        return $this->belongsTo(EducationalPlan::class, 'educational_plan_id');
    }

    public function semesters(): HasMany
    {
        return $this->hasMany(Semester::class, 'class_id');
    }
}
