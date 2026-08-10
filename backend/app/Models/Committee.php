<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Committee extends Model
{
    protected $table = 'committees';

    protected $primaryKey = 'committee_id';

    protected $fillable = [
        'committee_name',
        'department_id',
        'degree_id',
        'academic_year',
        'status',
    ];

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }

    public function degree(): BelongsTo
    {
        return $this->belongsTo(Degree::class, 'degree_id');
    }

    public function members(): HasMany
    {
        return $this->hasMany(CommitteeMember::class, 'committee_id');
    }

    public function opinions(): HasMany
    {
        return $this->hasMany(CommitteeOpinion::class, 'committee_id');
    }
}
