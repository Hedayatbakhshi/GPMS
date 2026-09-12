<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * locations_of_presentation: `issued_date` (DATE) → `remarks` (TEXT).
 *
 * Review follow-up: the presentation-location dictionary needs a free-text
 * note instead of a date. CHANGE COLUMN reuses the column position and
 * keeps any existing value as text (the seeded date becomes a text note).
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasColumn('locations_of_presentation', 'issued_date') && ! Schema::hasColumn('locations_of_presentation', 'remarks')) {
            DB::statement('ALTER TABLE `locations_of_presentation` CHANGE COLUMN `issued_date` `remarks` TEXT NULL');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('locations_of_presentation', 'remarks') && ! Schema::hasColumn('locations_of_presentation', 'issued_date')) {
            DB::statement('ALTER TABLE `locations_of_presentation` CHANGE COLUMN `remarks` `issued_date` DATE NULL');
        }
    }
};
