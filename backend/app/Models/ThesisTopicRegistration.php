<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ThesisTopicRegistration extends Model
{
    protected $table = 'thesis_topics_registration';
    protected $primaryKey = 'thesis_topic_registration_id';
    public $incrementing = true;
    protected $keyType = 'int';

    protected $fillable = [
        'thesis_topic',
        'remark',
    ];

    protected $casts = [
        'remark' => 'string',
    ];
}
