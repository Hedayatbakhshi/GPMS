<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TableOfParticipants extends Model
{
    protected $table = 'table_of_participants';

    protected $primaryKey = 'participant_table_id';

    public $timestamps = false;

    protected $fillable = [
        'student_program_id',
    ];

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }

    public function participants(): HasMany
    {
        return $this->hasMany(DefenseParticipant::class, 'participant_table_id');
    }
}
