<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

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

        $statements = $this->splitStatements(file_get_contents($seedFile));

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
    }

    /**
     * Split raw SQL into individual statements, quote-aware.
     *
     * Handles single-quoted strings (including '' and backslash escapes),
     * skips comment/blank lines outside statements, and drops any
     * `USE <db>;` statement so the seed always targets the configured
     * connection's database.
     *
     * @return string[]
     */
    private function splitStatements(string $sql): array
    {
        $statements = [];
        $buffer = '';
        $inString = false;

        $lines = preg_split('/\R/', $sql) ?: [];

        foreach ($lines as $line) {
            $trimmed = ltrim($line);

            if ($buffer === '' && ($trimmed === '' || str_starts_with($trimmed, '--'))) {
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
                if ($statement !== '') {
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
