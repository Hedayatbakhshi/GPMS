<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Organizational scope assignment (SEC-015..019). A user may hold multiple
 * rows; the deepest level set governs access.
 */
class UserOrganization extends Model
{
    protected $table = 'user_organizations';

    protected $primaryKey = 'user_organization_id';

    // The table only defines a nullable created_at (no updated_at), so let
    // Eloquent manage neither; the audit trail records scope changes.
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'university_id',
        'faculty_id',
        'department_id',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function university(): BelongsTo
    {
        return $this->belongsTo(University::class, 'university_id');
    }

    public function faculty(): BelongsTo
    {
        return $this->belongsTo(Faculty::class, 'faculty_id');
    }

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class, 'department_id');
    }
}
