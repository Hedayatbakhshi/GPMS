<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Replace the original demo evaluation criteria with the Persian defense
 * criteria now shipped in database/seed.sql.
 *
 * Only runs on databases that still contain exactly the four untouched
 * default criteria from the original seed; fresh installs get the new
 * criteria from seed.sql, and customized databases are left alone. If any
 * of the defaults is already referenced by a recorded score, the migration
 * leaves everything untouched (the foreign key forbids deleting it anyway).
 */
return new class extends Migration
{
    private const ORIGINAL_NAMES = [
        'Research Content',
        'Thesis Structure',
        'Presentation Quality',
        'Defense Answers',
    ];

    /**
     * [criterion_id, criterion_name, category, sort_order]
     */
    private const CRITERIA = [
        [1, 'ارتباطچشمی، رفتار و حرکات بدنی و استفاده پاورپوینت', 'تعامل با اشتراک کنندگان', 1],
        [2, 'اندازه صدا، سرعت، جریان انتقال، زیروبم، جدیت.', 'گفتار(بیان)', 2],
        [3, 'علاقه و انگیزه، بحث تحقیقی، بیان مسئله، اهداف و فرضیه ها', 'مقدمه', 3],
        [4, 'تشریح،وضاحت، موجودیت جداول و گراف ها، وضاحت،اهداف و فرضیه هاو ارتباط میان آن ها', 'محتوای پریزنتیشن', 4],
        [5, 'انگیزه،پیام، محدودیت ها پیشنهادات', 'نتیجه گیری', 5],
        [6, 'تنظیم و توالی، ارتباط اسلایدها، اندازه متن اسلایدها، استفاده از رنگ ها و دیزاین ها،توانایی خواندن و ارائه متن', 'دیزاین اسلایدها', 6],
        [7, 'طول مناسب، جریان منطقی بحث، تنظیم و مدیریت زمان', 'ساختار ارائه و مدیریت زمان', 7],
        [8, 'وضاحت،دقت، اختصار، مرتبط بودن سؤالات و جوابات', 'پاسخ به سوالات', 8],
    ];

    public function up(): void
    {
        if (DB::table('evaluation_criteria')->count() !== count(self::ORIGINAL_NAMES)) {
            return;
        }

        $originalIds = DB::table('evaluation_criteria')
            ->whereIn('criterion_name', self::ORIGINAL_NAMES)
            ->pluck('criterion_id');

        if ($originalIds->count() !== count(self::ORIGINAL_NAMES)) {
            return;
        }

        if (DB::table('evaluation_scores')->whereIn('criterion_id', $originalIds)->exists()) {
            return;
        }

        $now = now();

        DB::transaction(function () use ($originalIds, $now): void {
            DB::table('evaluation_criteria')->whereIn('criterion_id', $originalIds)->delete();

            DB::table('evaluation_criteria')->insert(array_map(
                static fn (array $row): array => [
                    'criterion_id'   => $row[0],
                    'criterion_name' => $row[1],
                    'category'       => $row[2],
                    'sort_order'     => $row[3],
                    'is_active'      => 1,
                    'maximum_score'  => 5.00,
                    'description'    => null,
                    'created_at'     => $now,
                    'updated_at'     => $now,
                ],
                self::CRITERIA
            ));
        });
    }

    public function down(): void
    {
        // Data replacement is one-way; the original demo criteria are not restored.
    }
};
