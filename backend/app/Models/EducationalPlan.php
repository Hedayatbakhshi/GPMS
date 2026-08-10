<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class EducationalPlan extends Model
{
    protected $table = 'educational_plans';

    protected $primaryKey = 'educational_plan_id';

    protected $fillable = [
        'department_id',
        'degree_id',
        'plan_name',
        'approval_date',
    ];

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function degree(): BelongsTo
    {
        return $this->belongsTo(Degree::class, 'degree_id');
    }

    public function classes(): HasMany
    {
        return $this->hasMany(AcademicClass::class, 'educational_plan_id');
    }
}
