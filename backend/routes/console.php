<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Daily database backup (SEC-039..042) — dumps the `gpms` schema to
// database/backup/ and prunes old snapshots. Requires the scheduler cron:
//     * * * * * cd /path/to/backend && php artisan schedule:run >> /dev/null 2>&1
Schedule::command('app:backup-db')
    ->dailyAt('02:30')
    ->withoutOverlapping()
    ->onFailure(function () {
        report(new RuntimeException('Scheduled GPMS database backup failed'));
    });
