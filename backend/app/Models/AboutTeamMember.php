<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * About Us page team member contact info (editable by the Super Admin).
 * Each row links to the frontend's hardcoded name/role translation via
 * `member_key`; only the contact fields are stored here.
 */
class AboutTeamMember extends Model
{
    protected $table = 'about_team_members';

    protected $primaryKey = 'team_member_id';

    public $timestamps = true;

    protected $fillable = [
        'member_key',
        'linkedin',
        'github',
        'email',
        'phone',
        'sort_order',
    ];
}
