<?php

namespace App\Services;

use App\Models\User;
use Illuminate\Support\Facades\DB;

/**
 * Audit logging (SEC-035..038). Records user, action, affected record and
 * timestamp. Audit records are only written by the system — normal users
 * have no write path to activity_logs.
 */
class ActivityLogger
{
    public static function log(?User $user, string $action, ?string $affectedRecord = null, ?string $description = null): void
    {
        DB::table('activity_logs')->insert([
            'user_id'         => $user?->user_id,
            'action'          => $action,
            'affected_record' => $affectedRecord,
            'description'     => $description,
            'ip_address'      => request()->ip(),
            'logged_at'       => now(),
        ]);
    }
}
