<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CommitteeMember extends Model
{
    protected $table = 'committee_members';

    protected $primaryKey = 'committee_member_id';

    public $timestamps = false;

    protected $fillable = [
        'committee_id',
        'supervisor_teacher_id',
        'role',
        'section',
    ];

    public function committee(): BelongsTo
    {
        return $this->belongsTo(Committee::class, 'committee_id');
    }

    public function supervisorTeacher(): BelongsTo
    {
        return $this->belongsTo(SupervisorTeacher::class, 'supervisor_teacher_id');
    }
}
