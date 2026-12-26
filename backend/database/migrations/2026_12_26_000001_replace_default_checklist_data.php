<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Replace the original English demo checklist with the Persian thesis defense
 * checklist now shipped in database/seed.sql (seed commit a077530).
 *
 * Only runs on databases that still contain exactly the untouched original
 * demo checklist (3 categories, 6 questions) and have no answers recorded
 * against those questions. Fresh installs get the Persian checklist from
 * seed.sql; customized databases are left alone.
 */
return new class extends Migration
{
    private const ORIGINAL_CATEGORY_NAMES = [
        'Document Formatting',
        'Submission Requirements',
        'Academic Standards',
    ];

    private const ORIGINAL_QUESTION_TEXTS = [
        'The thesis follows the approved formatting template',
        'All figures, tables and citations are numbered correctly',
        'Two printed copies and one digital copy are submitted',
        'The supervisor approval page is signed',
        'The plagiarism report is attached and within the accepted threshold',
        'All committee recommendations were addressed',
    ];

    /**
     * [category_id, category_name, sort_order]
     */
    private const CATEGORIES = [
        [1, 'معیار های ارزیابی عنوان ماستری/ دکتورا', 1],
        [2, 'معیار های ارزیابی در ارائه تیزس/ دیزرتیشن', 2],
        [3, 'ساختار و محتوای سلایدها', 3],
        [4, 'ارائه پریزنتیشن', 4],
        [5, 'سهم گیری شنوندگان', 5],
        [6, 'مدیریت زمان', 6],
    ];

    /**
     * [question_id, category_id, question_text]
     */
    private const QUESTIONS = [
        [1, 1, 'آیا عنوان تحقیقی با رشته تحصیلی محصل / سکالر مطابقت دارد؟'],
        [2, 1, 'آیا عنوان تعیین شده قابلیت تحقیق را دارد؟'],
        [3, 1, 'آیا عنوان تعیین شده برای ارتقای ظرفیت علمی و انکشاف علم در حوزه مربوطه مفید است؟'],
        [4, 1, 'آیا عنوان تعیین شده برای محصل/ سکالر قابل درک است؟'],
        [5, 1, 'آیا عنوان تعیین شده مورد علاقه محصل/ سکالر است یا خیر؟'],
        [6, 1, 'آیا عنوان مطابق اصول نافذه است؟'],
        [7, 1, 'آیا خلاصه مطابق اصول و معیار های تحقیق است؟'],
        [8, 1, 'آیا کلمات کلیدی با معیار های علمی و اصول مطابقت دارد؟'],
        [9, 1, 'آیا مقدمه فصل اول مطابق اصول نافذه و معیار های علمی است؟'],
        [10, 1, 'آیا در فصل دوم، بررسی آثار گذشته مطابق اصول صورت گرفته است؟'],
        [11, 1, 'آیا مواد و روش تحقیق در فصل سوم با اصول نافذه و معیار ها مطابقت دارد؟'],
        [12, 1, 'آیا نتایج/ یافته ها در فصل چهارم با اصول و معیار ها مطابقت دارد؟'],
        [13, 1, 'آیا مناقشه و نتیجه گیری در فصل پنجم با اصول نافذه مطابقت دارد؟'],
        [14, 1, 'آیا پیشنهادات منطقی و معیاری است؟'],
        [15, 1, 'آیا منابع مطابق اصول نافذه است؟'],
        [16, 1, 'آیا ضمایم مطابق اصول نافذه است یانه؟ اگر نیست دلیل آن چیست؟'],
        [17, 1, 'آیا اندازه خط مطابق معیار های نگارش و اصول است؟'],
        [18, 1, 'آیا منابع مطابق اصول نافذه تنظیم شده است؟'],
        [19, 1, 'آیا ساختار شکلی پروژه/ تیزس مطابق اصول است؟'],
        [20, 2, 'آیا محقق از زبان بدنی استفاده کرد؟'],
        [21, 2, 'آیا پی پی تی مطابق اصول است؟'],
        [22, 2, 'آیا حواس ارائه کننده با شنونده ها ارتباط دارد؟'],
        [23, 2, 'آیا در ارائه او فصاحت و بلاغت موجود بود؟'],
        [24, 3, 'آیا اهداف، پرسش ها و فرضیه های تحقیق به صورت واضح تعریف شده است یا نه؟'],
        [25, 3, 'آیا پیشینه تحقیق به صورت خلاصه ذکر شده است ویا موضوع دوباره مرور شده است یا نه؟'],
        [26, 3, 'آیا میتودولوژی به کار رفته در تحقیق تشریح شده است؟'],
        [27, 3, 'آیا یافته ها(نتایج) به گونه منطقی ارائه شده است؟'],
        [28, 3, 'آیا در مورد تأثیر و اهمیت تحقیق بحث شده است؟'],
        [29, 3, 'آیا خلاصه نتایج اصلی و یافته را دارد یا نه؟'],
        [30, 3, 'برای حمایت از دیدگاه خود، نظریات مرتبط ارائه شده است و از ( گراف ها، چارت ها و دیاگرام ها ) استفاده شده است یا نه؟'],
        [31, 3, 'از سلایدهای معیاری و مسلکی کار گرفته شده است یا نه؟'],
        [32, 3, 'آیا اندازه خط، رنگ و ترتیب برای ایجاد سهولت در مطالعه درست سلاید ها به کار رفته است یا نه؟'],
        [33, 4, 'آیا به گونه واضح مطالب به شنوندگان ارائه گردید وارتباط چشمی با آنها برقرار بود یا نه؟'],
        [34, 4, 'آیا پریزنتیشن برای شنوندگان واضح و جالب بود؟'],
        [35, 4, 'به سوالات مطرح شده، به گونه کوتاه و مطمئن جواب داد یا نه؟'],
        [36, 4, 'با در نظر داشت موقعیت و ضرورت، لباس مناسب پوشیده بود یا نه؟'],
        [37, 4, 'برای تنظیم و ترتیب وسایل مورد نیاز، سروقت آمده بود یا نه؟'],
        [38, 5, 'آیا پریزنتیشن خود را به طور منظم و خاص تنظیم کرده بود و شنوندگان از آن بهره مند شدند یا نه؟'],
        [39, 5, 'آیا ارائه کننده پریزنتیشن با شیوه های مناسب، اشتراک کنندگان و شنوندگان را به سهم گیری وادار کرد یا نه؟'],
        [40, 5, 'به عکس العمل های مخاطبان پاسخ داد یا نه؟ رفتار خود را حسب توقع آنها تنظیم کرده بود یا نه؟'],
        [41, 5, 'آیا برای مخاطبان برگ نوشته ها یا منابع اضافی ترتیب و در اختیار آنها گذاشته بود یا نه؟'],
        [42, 5, 'ارائه پریزنتیشن و بحث راجع به موضوع برای شنوندگان جالب بود یا نه؟'],
        [43, 6, 'آیا در مدت تعیین شده، پریزنتیشن خود را موفقانه ارائه کرد یا نه؟'],
        [44, 6, 'با توجه به چوکات زمانی تعیین شده، در ارائه مطالب خیلی مهم و ارزشمند اولویت داده بود یا نه؟'],
    ];

    public function up(): void
    {
        if (DB::table('checklist_categories')->count() !== count(self::ORIGINAL_CATEGORY_NAMES)) {
            return;
        }

        $originalCategoryIds = DB::table('checklist_categories')
            ->whereIn('category_name', self::ORIGINAL_CATEGORY_NAMES)
            ->pluck('category_id');

        if ($originalCategoryIds->count() !== count(self::ORIGINAL_CATEGORY_NAMES)) {
            return;
        }

        if (DB::table('checklist_questions')->count() !== count(self::ORIGINAL_QUESTION_TEXTS)) {
            return;
        }

        $originalQuestionIds = DB::table('checklist_questions')
            ->whereIn('question_text', self::ORIGINAL_QUESTION_TEXTS)
            ->pluck('question_id');

        if ($originalQuestionIds->count() !== count(self::ORIGINAL_QUESTION_TEXTS)) {
            return;
        }

        if (DB::table('checklist_answers')->exists()) {
            return;
        }

        $now = now();

        DB::transaction(function () use ($originalCategoryIds, $originalQuestionIds, $now): void {
            DB::table('checklist_questions')->whereIn('question_id', $originalQuestionIds)->delete();
            DB::table('checklist_categories')->whereIn('category_id', $originalCategoryIds)->delete();

            DB::table('checklist_categories')->insert(array_map(
                static fn (array $row): array => [
                    'category_id'   => $row[0],
                    'category_name' => $row[1],
                    'sort_order'    => $row[2],
                    'created_at'    => $now,
                ],
                self::CATEGORIES
            ));

            DB::table('checklist_questions')->insert(array_map(
                static fn (array $row): array => [
                    'question_id'   => $row[0],
                    'category_id'   => $row[1],
                    'question_text' => $row[2],
                    'created_at'    => $now,
                ],
                self::QUESTIONS
            ));
        });
    }

    public function down(): void
    {
        // Data replacement is one-way; the original demo checklist is not restored.
    }
};
