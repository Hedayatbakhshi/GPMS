<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DefenseParticipant extends Model
{
    protected $table = 'defense_participants';

    protected $primaryKey = 'participant_id';

    public $timestamps = false;

    protected $fillable = [
        'participant_table_id',
        'name',
        'last_name',
        'job',
        'workplace',
        'confirmation_status',
    ];

    public function participantTable(): BelongsTo
    {
        return $this->belongsTo(TableOfParticipants::class, 'participant_table_id');
    }
}
