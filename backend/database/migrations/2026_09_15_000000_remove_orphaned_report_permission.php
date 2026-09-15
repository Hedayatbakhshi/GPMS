<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void
    {
        // Remove orphaned 'report.view' permission — unused by any route or
        // page; the active equivalent is 'progress-report.view'.
        DB::table('role_permission')
            ->whereIn('permission_id', function ($q) {
                $q->select('permission_id')
                    ->from('permissions')
                    ->where('permission_name', 'report.view');
            })
            ->delete();

        DB::table('permissions')
            ->where('permission_name', 'report.view')
            ->delete();
    }

    public function down(): void
    {
        DB::table('permissions')->insert([
            'permission_name' => 'report.view',
            'description' => 'View reports',
        ]);
    }
};
