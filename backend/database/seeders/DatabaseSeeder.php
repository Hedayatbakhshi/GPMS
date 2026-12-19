<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use App\Services\OrgScopeService;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Markers that open/close a demo/sample block in seed.sql. Matched only at
     * the start of a comment line, so the file-header explanation that names
     * both markers is not mistaken for one.
     */
    private const DEMO_BEGIN_PATTERN = '/^--\\s*@gpms:demo-begin\\b/';

    private const DEMO_END_PATTERN = '/^--\\s*@gpms:demo-end\\b/';

    /**
     * Seed the application's database.
     *
     * The SCHEMA is owned by Laravel migrations (see database/migrations);
     * this seeder only loads the reference/demo data from database/seed.sql
     * (roles, permissions, the demo accounts incl. Super Admin, and sample
     * records). seed.sql is idempotent (INSERT IGNORE + guarded DELETEs),
     * so re-seeding is safe.
     *
     * Statements are split and executed one by one (PDO rejects a whole-file
     * batch on the first error without telling us), and any `USE <db>;`
     * line is stripped so the seed can never switch to another database.
     * On failure the offending statement is reported instead of the batch
     * silently half-applying.
     *
     * Statement blocks between the `@gpms:demo-begin` / `@gpms:demo-end`
     * markers are the sample organization, the demo accounts (whose passwords
     * are published in the README) and the sample records. They are skipped in
     * production unless GPMS_SEED_DEMO_DATA=true, and a single administrator
     * account is bootstrapped instead so the installation is still reachable.
     */
    public function run(): void
    {
        $candidates = [
            env('GPMS_SEED_FILE'),
            base_path('../database/seed.sql'), // native installs (GPMS/database/seed.sql)
            '/seed-data/seed.sql',             // Docker: ../database/seed.sql is bind-mounted here
        ];

        $seedFile = null;
        foreach ($candidates as $candidate) {
            if (is_string($candidate) && is_file($candidate)) {
                $seedFile = $candidate;
                break;
            }
        }

        if ($seedFile === null) {
            throw new RuntimeException('Seed file not found — expected at GPMS/database/seed.sql (native) or /seed-data/seed.sql (Docker)');
        }

        $includeDemo = self::shouldSeedDemoData();
        $statements = $this->splitStatements(file_get_contents($seedFile), $includeDemo);

        foreach ($statements as $statement) {
            try {
                DB::unprepared($statement);
            } catch (\Throwable $e) {
                throw new RuntimeException(
                    "Seed statement failed:\n{$statement}\n\nCaused by: {$e->getMessage()}",
                    previous: $e
                );
            }
        }

        if (! $includeDemo) {
            $this->bootstrapAdministrator();
        }
    }

    /**
     * Whether the demo/sample blocks of seed.sql should be loaded.
     *
     * The demo accounts carry passwords published in the project README, so
     * they must never reach a production database by default. An operator who
     * genuinely wants the sample data can opt back in explicitly.
     *
     * Note the failure mode: if the flag cannot be read (e.g. a cached config
     * without the variable), production still seeds reference data only.
     */
    public static function shouldSeedDemoData(): bool
    {
        if (filter_var(env('GPMS_SEED_DEMO_DATA', false), FILTER_VALIDATE_BOOL)) {
            return true;
        }

        return ! app()->environment('production');
    }

    /**
     * Create the first administrator account on an installation that skipped
     * the demo data — otherwise nobody could sign in to create a university,
     * a faculty or any other account.
     *
     * Runs only while the users table is still empty, so it can never touch an
     * installation that already has accounts. The password comes from
     * GPMS_ADMIN_PASSWORD, or is randomly generated and printed once when the
     * operator did not supply one.
     */
    private function bootstrapAdministrator(): void
    {
        if (DB::table('users')->exists()) {
            return;
        }

        $role = Role::query()
            ->whereHas('permissions', fn ($q) => $q->where('permissions.permission_name', OrgScopeService::SYSTEM_SCOPE_PERMISSION))
            ->orderBy('role_id')
            ->first();

        if ($role === null) {
            throw new RuntimeException(
                'Cannot bootstrap an administrator account: no role holds the '
                .OrgScopeService::SYSTEM_SCOPE_PERMISSION.' permission (is the reference data present?).'
            );
        }

        $password = (string) env('GPMS_ADMIN_PASSWORD', '');
        $generated = $password === '';

        if ($generated) {
            // No symbols: this password is read from a container log and typed
            // by hand. 20 alphanumerics is ~119 bits of entropy, far more than
            // a symbol buys against the login throttle.
            $password = Str::password(20, symbols: false);
        }

        $username = (string) env('GPMS_ADMIN_USERNAME', 'superadmin');

        $admin = User::create([
            'username'      => $username,
            'password_hash' => Hash::make($password),
            'email'         => (string) env('GPMS_ADMIN_EMAIL', 'superadmin@gpms.local'),
            'status'        => 'active',
        ]);

        // System scope comes from the permission alone — no user_organizations
        // row, exactly like the seeded Super Admin.
        $admin->roles()->attach($role->role_id);

        $this->command?->info("Demo data skipped — created administrator account '{$username}'.");

        if ($generated) {
            $this->command?->warn(
                "Generated administrator password (shown once): {$password}\n"
                .'Set GPMS_ADMIN_PASSWORD before provisioning to choose it yourself, and change it after the first sign-in.'
            );
        }
    }

    /**
     * Split raw SQL into individual statements, quote-aware.
     *
     * Handles single-quoted strings (including '' and backslash escapes),
     * skips comment/blank lines outside statements, and drops any
     * `USE <db>;` statement so the seed always targets the configured
     * connection's database. Blocks between the demo markers are dropped
     * entirely unless $includeDemo is true.
     *
     * @return string[]
     */
    private function splitStatements(string $sql, bool $includeDemo): array
    {
        $statements = [];
        $buffer = '';
        $inString = false;
        $inDemo = false;

        // /u is required: without it PCRE treats the 0x85 continuation byte
        // inside UTF-8 Persian letters (e.g. "م" = D9 85) as a NEL line break
        // and splits statements mid-word.
        $lines = preg_split('/\R/u', $sql) ?: [];

        foreach ($lines as $line) {
            $trimmed = ltrim($line);

            if ($buffer === '' && ($trimmed === '' || str_starts_with($trimmed, '--'))) {
                // Markers sit between statements, so they are only ever seen
                // here — a marker inside a statement is not a marker. The
                // match is anchored to the start of the comment line: the seed
                // file's own header names both markers while explaining them,
                // and treating that line as a marker would silently drop the
                // reference data (roles, permissions) along with the demo.
                if (preg_match(self::DEMO_BEGIN_PATTERN, $trimmed)) {
                    $inDemo = true;
                } elseif (preg_match(self::DEMO_END_PATTERN, $trimmed)) {
                    $inDemo = false;
                }

                continue;
            }

            // Defensive: never let the seed switch to another database.
            if ($buffer === '' && ! $inString && $this->isUseStatement($line)) {
                continue;
            }

            $buffer .= $line."\n";

            $inString = $this->updateStringState($line, $inString);

            if (! $inString && str_ends_with(rtrim($line), ';')) {
                $statement = trim($buffer);
                if ($statement !== '' && ($includeDemo || ! $inDemo)) {
                    $statements[] = $statement;
                }
                $buffer = '';
            }
        }

        if (trim($buffer) !== '') {
            throw new RuntimeException('Seed file ended inside a statement or string: '.$buffer);
        }

        return $statements;
    }

    private function isUseStatement(string $sql): bool
    {
        return (bool) preg_match('/^\s*USE\s+`?[\w]+`?\s*;?\s*$/i', $sql);
    }

    private function updateStringState(string $sql, bool $inString): bool
    {
        $length = strlen($sql);

        for ($i = 0; $i < $length; $i++) {
            $char = $sql[$i];

            if ($inString) {
                if ($char === '\\') {
                    $i++; // skip escaped character
                } elseif ($char === "'") {
                    if ($i + 1 < $length && $sql[$i + 1] === "'") {
                        $i++; // escaped quote ('')
                    } else {
                        $inString = false;
                    }
                }
            } elseif ($char === "'") {
                $inString = true;
            }
        }

        return $inString;
    }
}
