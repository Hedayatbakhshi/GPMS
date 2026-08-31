<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $criteria = [
            ['تعامل با اشتراک کنندگان', 'ارتباط چشمی، رفتار و حرکات بدنی و استفاده پاورپوینت', 4, 1],
            ['گفتار (بیان)', 'اندازه صدا، سرعت، جریان انتقال، زیروبم، جدیت', 4, 2],
            ['مقدمه', 'علاقه و انگیزه، بحث تحقیقی، بیان مسئله، اهداف و فرضیه‌ها', 4, 3],
            ['محتوای پریزنتیشن', 'تشریح، وضاحت، موجودیت جداول و گراف‌ها، وضاحت، اهداف و فرضیه‌ها و ارتباط میان آنها', 8, 4],
            ['نتیجه گیری', 'انگیزه، پیام، محدودیت‌ها پیشنهادات', 6, 5],
            ['دیزاین سلایدها', 'تنظیم و توالی، ارتباط سلایدها، اندازه متن سلایدها، استفاده از رنگ‌ها و دیزاین‌ها', 4, 6],
            ['ساختار ارائه و مدیریت زمان', 'طول مناسب، جریان منطقی بحث، تنظیم و مدیریت زمان', 4, 7],
            ['پاسخ به سوالات', 'وضاحت، دقت، اختصار، مرتبط بودن سوالات و جوابات', 6, 8],
        ];

        foreach ($criteria as [$name, $desc, $maxScore, $sortOrder]) {
            DB::table('evaluation_criteria')->insert([
                'criterion_name' => $name,
                'category'       => $name,
                'description'    => $desc,
                'maximum_score'  => $maxScore,
                'sort_order'     => $sortOrder,
                'is_active'      => true,
                'created_at'     => now(),
                'updated_at'     => now(),
            ]);
        }
    }

    public function down(): void
    {
        DB::table('evaluation_criteria')
            ->where('sort_order', '<=', 8)
            ->whereNull('updated_at')
            ->delete();
        // Safer: only delete the seeded rows by their known names
        $names = [
            'تعامل با اشتراک کنندگان',
            'گفتار (بیان)',
            'مقدمه',
            'محتوای پریزنتیشن',
            'نتیجه گیری',
            'دیزاین سلایدها',
            'ساختار ارائه و مدیریت زمان',
            'پاسخ به سوالات',
        ];
        DB::table('evaluation_criteria')
            ->whereIn('criterion_name', $names)
            ->delete();
    }
};
