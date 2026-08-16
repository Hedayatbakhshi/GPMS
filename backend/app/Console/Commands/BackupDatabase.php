<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\Process;

/**
 * Scheduled database backup (SEC-039..042).
 *
 * Wraps the repository's scripts/backup.sh (gzipped mysqldump snapshot with
 * pruning) so the daily backup can run through the Laravel scheduler instead
 * of a hand-managed cron entry. Config is inherited from the script's env
 * vars (GPMS_DB_HOST / GPMS_DB_PORT / GPMS_DB_USER / GPMS_DB_PASS / GPMS_BACKUP_KEEP).
 */
class BackupDatabase extends Command
{
    protected $signature = 'app:backup-db';

    protected $description = 'Dump the GPMS database to database/backup/ (wraps scripts/backup.sh)';

    public function handle(): int
    {
        $script = base_path('../scripts/backup.sh');

        if (! is_file($script)) {
            $this->error("Backup script not found: {$script}");

            return self::FAILURE;
        }

        $this->info('Starting database backup…');

        $result = Process::timeout(300)->run('bash '.escapeshellarg($script));

        if ($result->successful()) {
            $this->info(trim($result->output()));

            return self::SUCCESS;
        }

        $this->error('Backup failed:');
        $this->error(trim($result->errorOutput() ?: $result->output()));

        return self::FAILURE;
    }
}
