<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LocationOfPresentation extends Model
{
    protected $table = 'locations_of_presentation';

    protected $primaryKey = 'location_id';

    protected $fillable = [
        'location_name',
        'remarks',
    ];
}
