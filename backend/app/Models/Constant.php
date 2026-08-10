<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Constant extends Model
{
    protected $table = 'constants';

    protected $primaryKey = 'constant_id';

    public $timestamps = false;

    protected $fillable = [
        'constant_name',
    ];
}
