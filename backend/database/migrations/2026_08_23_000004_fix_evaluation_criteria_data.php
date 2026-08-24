<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        // Fix: criterion_name should be the description (اجزای عمده), not the category name
        $fixes = [
            ['category' => 'تعامل با اشتراک کنندگان', 'new_name' => 'ارتباط چشمی، رفتار و حرکات بدنی و استفاده پاورپوینت'],
            ['category' => 'گفتار (بیان)', 'new_name' => 'اندازه صدا، سرعت، جریان انتقال، زیروبم، جدیت'],
            ['category' => 'مقدمه', 'new_name' => 'علاقه و انگیزه، بحث تحقیقی، بیان مسئله، اهداف و فرضیه‌ها'],
            ['category' => 'محتوای پریزنتیشن', 'new_name' => 'تشریح، وضاحت، موجودیت جداول و گراف‌ها، وضاحت، اهداف و فرضیه‌ها و ارتباط میان آنها'],
            ['category' => 'نتیجه گیری', 'new_name' => 'انگیزه، پیام، محدودیت‌ها پیشنهادات'],
            ['category' => 'دیزاین سلایدها', 'new_name' => 'تنظیم و توالی، ارتباط سلایدها، اندازه متن سلایدها، استفاده از رنگ‌ها و دیزاین‌ها'],
            ['category' => 'ساختار ارائه و مدیریت زمان', 'new_name' => 'طول مناسب، جریان منطقی بحث، تنظیم و مدیریت زمان'],
            ['category' => 'پاسخ به سوالات', 'new_name' => 'وضاحت، دقت، اختصار، مرتبط بودن سوالات و جوابات'],
        ];

        foreach ($fixes as $fix) {
            DB::table('evaluation_criteria')
                ->where('category', $fix['category'])
                ->where('criterion_name', $fix['category'])
                ->update(['criterion_name' => $fix['new_name']]);
        }
    }

    public function down(): void
    {
        // Revert: set criterion_name back to category name
        $categories = [
            'تعامل با اشتراک کنندگان',
            'گفتار (بیان)',
            'مقدمه',
            'محتوای پریزنتیشن',
            'نتیجه گیری',
            'دیزاین سلایدها',
            'ساختار ارائه و مدیریت زمان',
            'پاسخ به سوالات',
        ];

        foreach ($categories as $cat) {
            DB::table('evaluation_criteria')
                ->where('category', $cat)
                ->update(['criterion_name' => $cat]);
        }
    }
};
