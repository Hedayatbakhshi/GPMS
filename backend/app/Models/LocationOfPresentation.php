<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LocationOfPresentation extends Model
{
    protected $table = 'locations_of_presentation';

    protected $primaryKey = 'location_id';

    protected $fillable = [
        'location_name',
        'issued_date',
    ];

    protected function casts(): array
    {
        return [
            'issued_date' => 'date',
        ];
    }
}
