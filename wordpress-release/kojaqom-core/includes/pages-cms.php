<?php
/**
 * Complete System Management Display Pages Editor (`ویرایشگر کل صفحات نمایشی سایت`).
 *
 * Allows WordPress administrators (`kojaqom_manage_settings`) to edit every single
 * visible detail across ALL frontend pages, headers, footers, cards, modals, forms,
 * static pages (About / Guide + FAQs / Terms), pricing plans, colors, and hero media
 * from one structured 14-tab interface inside System Management.
 *
 * @package KojaQomCore
 */

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Default fine-grained content & UI configuration for every display page.
 *
 * @return array<string, array<string, mixed>>
 */
function kojaqom_get_default_pages_content(): array {
	return array(
		'appearance'        => array(
			'primary_color'      => '#0f766e',
			'primary_dark_color' => '#115e59',
			'accent_color'       => '#f59e0b',
			'bg_color'           => '#f8fafc',
			'surface_color'      => '#ffffff',
			'text_color'         => '#0f172a',
			'border_radius'      => 16,
		),
		'header'            => array(
			'brand_mark'         => 'قم',
			'brand_subtitle'     => 'راهنمای هوشمند شهر قم',
			'nav_home'           => 'صفحه نخست',
			'nav_places'            => 'کاوش مکان‌ها',
			'nav_online_businesses' => 'کسب‌وکارهای آنلاین',
			'nav_collections'       => 'کالکشن‌ها',
			'nav_map'               => 'نقشه قم',
			'nav_events'            => 'رویدادها',
			'nav_articles'          => 'مجله شهری',
			'nav_offers'            => 'پیشنهاد ویژه',
			'nav_bookmarks'         => 'نشان‌شده‌ها',
			'nav_account'           => 'حساب کاربری',
			'btn_portal'            => 'پنل کسب‌وکار',
			'btn_submit'            => '+ ثبت مکان',
			'show_portal_btn'       => 1,
			'show_submit_btn'       => 0,
			'show_online_nav'       => 1,
			'show_collections_nav'  => 1,
			'show_offers_nav'       => 1,
			'show_bookmarks_nav'    => 1,
			'show_account_nav'      => 1,
		),
		'footer'            => array(
			'col1_title'             => 'دسته‌بندی‌های شهر قم',
			'col2_title'             => 'اصناف و راهنمای سایت',
			'col3_title'             => 'تماس و شبکه‌های اجتماعی',
			'link_submit'            => 'ثبت رایگان کسب‌وکار',
			'link_online_businesses' => 'کسب‌وکارهای آنلاین قم',
			'link_collections'       => 'کالکشن‌ها و راهنماهای موضوعی قم',
			'link_portal'            => 'ورود به پنل صاحبان کسب‌وکار',
			'link_ads'               => 'تعرفه‌ها و تبلیغات VIP',
			'link_brands'            => 'برندها و شعب معتبر قم',
			'link_guide'             => 'راهنمای استفاده',
			'link_about'             => 'درباره کجاقم',
			'link_terms'             => 'قوانین',
			'link_contact'           => 'فرم تماس با ما ←',
			'office_address'         => 'قم، بلوار امین، ساختمان فناوری و گردشگری کجاقم',
			'working_hours'          => 'شنبه تا پنج‌شنبه ۹:۰۰ تا ۱۸:۰۰',
			'social_instagram_label' => 'اینستاگرام',
			'social_telegram_label'  => 'تلگرام',
			'social_eitaa_label'     => 'ایتا',
			'social_bale_label'      => 'بله',
		),
		'home'              => array(
			'hero_badge'              => 'مرجع رسمی گردشگری و کسب‌وکارهای شهر قم',
			'hero_title'              => 'قم را هوشمندانه کشف کنید',
			'hero_subtitle'           => 'کشف بهترین مکان‌ها، جاذبه‌ها، رستوران‌ها و کسب‌وکارهای منتخب قم',
			'hero_image'              => 'hero_qom_skyline_1794248980296.jpg',
			'hero_search_placeholder' => 'جستجوی رستوران، کافه، تیمچه، سوهان، هتل...',
			'hero_all_cats_label'     => 'همه دسته‌ها',
			'hero_all_hoods_label'    => 'همه محله‌ها',
			'hero_search_btn'         => 'جستجو در قم',
			'cats_more_label'         => 'مشاهده همه ←',
			'places_more_label'       => 'همه مکان‌ها ←',
			'online_more_label'       => 'همه کسب‌وکارهای آنلاین قم ←',
			'collections_more_label'  => 'همه کالکشن‌های قم ←',
			'events_more_label'       => 'تقویم کامل رویدادها ←',
			'articles_more_label'     => 'مشاهده مجله شهری ←',
			'count_suffix'            => 'مکان',
			'banner_title'            => 'کسب‌وکار یا مجموعه خود را در کجاقم ثبت کنید',
			'banner_description'      => 'هزاران شهروند و مسافر قم روزانه در کجاقم به دنبال بهترین رستوران‌ها، فروشگاه‌ها و خدمات هستند. صفحه رسمی خود را بسازید و گزارش تماس‌ها و مسیریابی‌ها را در پنل اصناف ببینید.',
			'banner_primary_btn'      => 'ثبت رایگان کسب‌وکار',
			'banner_secondary_btn'    => 'ورود به پنل اصناف',
			'map_teaser_btn'          => 'باز کردن نقشه تمام‌صفحه قم',
		),
		'explore'           => array(
			'page_title'         => 'کاوش مکان‌ها و کسب‌وکارهای شهر قم',
			'results_prefix'     => 'مجموع نتایج یافت‌شده:',
			'results_suffix'     => 'مکان',
			'search_placeholder' => 'جستجوی نام مکان، کافه، محله...',
			'all_cats_label'     => 'همه دسته‌بندی‌ها',
			'all_hoods_label'    => 'همه محله‌ها',
			'all_prices_label'    => 'همه سطوح قیمت',
			'all_types_label'     => 'همه انواع مکان',
			'type_business'       => 'کسب‌وکار و فروشگاه',
			'type_online'         => 'کسب‌وکار آنلاین قم',
			'type_landmark'       => 'جاذبه تاریخی و گردشگری',
			'type_service'        => 'خدمات شهری و اقامت',
			'all_amenities_label' => 'همه امکانات',
			'vip_only_label'      => 'فقط VIP',
			'open_now_label'      => 'فقط اکنون باز',
			'price_economic'      => 'اقتصادی',
			'price_moderate'      => 'متوسط',
			'price_upscale'       => 'ویژه',
			'price_luxury'        => 'لوکس',
			'sort_featured'       => 'برگزیده‌ها',
			'sort_rating'         => 'بالاترین امتیاز',
			'sort_newest'         => 'جدیدترین‌ها',
			'filter_btn'          => 'اعمال فیلتر',
			'empty_title'         => 'مکانی با این فیلترها پیدا نشد',
			'empty_desc'          => 'فیلترها را ساده‌تر کنید یا دسته‌بندی دیگری را انتخاب نمایید.',
			'reset_btn'           => 'پاک‌سازی فیلترها',
			'prev_page'           => 'قبلی',
			'next_page'           => 'بعدی',
			'card_vip_badge'      => 'VIP',
			'card_online_badge'   => 'آنلاین',
			'card_open_badge'     => 'باز',
			'card_closed_badge'   => 'بسته',
			'card_new_badge'      => 'جدید',
		),
		'place_detail'      => array(
			'vip_badge'           => 'جایگاه ویژه VIP',
			'open_badge'          => 'اکنون باز است',
			'closed_badge'        => 'بسته است',
			'neighborhood_prefix' => 'محله',
			'call_prefix'         => 'تماس:',
			'directions_btn'      => 'مسیریابی نقشه',
			'neshan_btn'          => 'مسیریابی نشان',
			'balad_btn'           => 'مسیریابی بلد',
			'bookmark_btn'        => 'نشان کردن',
			'share_btn'           => 'اشتراک‌گذاری',
			'report_btn'          => 'گزارش خطا / اصلاح',
			'violation_report_btn' => 'گزارش تخلف کسب‌وکار',
			'claim_btn'           => 'ثبت مالکیت این کسب‌وکار',
			'claim_modal_title'   => 'درخواست احراز و ثبت مالکیت کسب‌وکار',
			'claim_modal_desc'    => 'اگر مالک یا مدیر رسمی این مجموعه هستید، مشخصات تماس خود را وارد کنید تا پس از احراز هویت، پنل مدیریت کسب‌وکار در اختیار شما قرار گیرد.',
			'claim_submit_btn'    => 'ثبت درخواست مالکیت',
			'brand_profile_btn'   => 'صفحه رسمی برند',
			'breadcrumb_home'     => 'خانه',
			'breadcrumb_places'   => 'مکان‌های قم',
			'about_heading'       => 'معرفی و توضیحات',
			'gallery_heading'     => 'گالری تصاویر مکان',
			'amenities_heading'   => 'امکانات و ویژگی‌ها',
			'branches_heading'    => 'شعب فعال این برند',
			'reviews_heading'     => 'نظرات کاربران و پاسخ رسمی مالک',
			'review_form_title'   => 'ثبت دیدگاه و امتیاز شما',
			'review_submit_btn'   => 'ارسال دیدگاه',
			'map_heading'         => 'موقعیت روی نقشه قم',
			'hours_heading'       => 'ساعات کاری هفته',
			'closed_day_label'    => 'تعطیل',
			'socials_heading'     => 'راه‌های ارتباطی آنلاین',
			'nearby_heading'      => 'مکان‌های نزدیک به این نقطه',
			'nearby_loading'      => 'در حال محاسبه مکان‌های مجاور...',
			'report_modal_title'  => 'گزارش خطا یا پیشنهاد اصلاح اطلاعات',
			'report_submit_btn'   => 'ارسال گزارش',
			'report_close_btn'    => 'بستن',
		),
		'taxonomies'        => array(
			'cat_empty_text'    => 'مکانی در این دسته‌بندی ثبت نشده است.',
			'hood_badge'        => 'راهنمای محله‌های قم',
			'hood_title_prefix' => 'محله',
			'hood_empty_text'   => 'هنوز مکانی برای این محله ثبت نشده است.',
		),
		'events_articles'   => array(
			'events_title'          => 'رویدادها و جشنواره‌های شهری قم',
			'events_subtitle'       => 'تقویم برنامه‌های فرهنگی، هنری، طبیعت‌گردی و نمایشگاه‌های استان قم',
			'events_empty'          => 'در حال حاضر رویدادی ثبت نشده است.',
			'event_time_label'      => 'ساعت برگزاری',
			'event_location_label'  => 'محل برگزاری',
			'event_organizer_label' => 'برگزارکننده',
			'event_price_label'     => 'شرایط ورود / بلیت',
			'event_desc_heading'    => 'توضیحات کامل رویداد',
			'event_map_heading'     => 'موقعیت محل برگزاری',
			'articles_title'        => 'مجله شهری و راهنماهای گردشگری قم',
			'articles_subtitle'     => 'برنامه‌های سفر، معرفی سوغات اصیل، تاریخ معماری و پیشنهادهای محلی در قم',
			'articles_empty'        => 'مقاله‌ای منتشر نشده است.',
			'article_badge'         => 'راهنمای شهری قم',
			'article_author_label'  => 'نویسنده:',
			'article_date_label'    => 'تاریخ انتشار:',
		),
		'interactive_pages' => array(
			'map_search_placeholder' => 'جستجوی مکان روی نقشه قم...',
			'map_all_cats'           => 'همه دسته‌بندی‌ها',
			'map_all_hoods'          => 'همه محله‌های قم',
			'map_locate_btn'         => 'نزدیک‌ترین به من',
			'map_reset_btn'          => 'پاک‌سازی فیلترها',
			'map_open_now_label'     => 'فقط اکنون باز',
			'map_loading_text'       => 'در حال بارگذاری...',
			'offers_heading'         => 'پیشنهادها و جایگاه‌های ویژه قم',
			'offers_subtitle'        => 'منتخب کسب‌وکارهای دارای کمپین فعال و نشان ویژه در کجاقم',
			'offers_empty'           => 'در حال حاضر پیشنهاد ویژه‌ای ثبت نشده است.',
			'bookmarks_title'        => 'مکان‌های نشان‌شده شما',
			'bookmarks_subtitle'     => 'مکان‌هایی که برای بازدید، خرید یا صرف غذا در قم ذخیره کرده‌اید.',
			'bookmarks_clear_btn'    => 'پاک‌سازی لیست',
			'bookmarks_loading'      => 'در حال بارگذاری لیست نشان‌شده‌ها...',
			'bookmarks_empty_text'   => 'هنوز مکانی را نشان نکرده‌اید. از دکمه «نشان کردن» در صفحه هر مکان استفاده کنید.',
			'bookmarks_remove_btn'   => 'حذف از نشان‌شده‌ها',
			'brands_heading'         => 'برندها و شعب معتبر شهر قم',
			'brands_subtitle'        => 'مجموعه‌ها و اصناف تاییدشده همراه با فهرست شعب فعال',
			'brands_empty'           => 'برند تاییدشده‌ای یافت نشد.',
			'brands_verified_suffix' => 'تاییدشده',
			'brands_manager_prefix'  => 'مدیریت:',
			'brands_branch_suffix'   => 'شعبه فعال',
			'online_dir_heading'     => 'کسب‌وکارها و فروشگاه‌های آنلاین شهر قم',
			'online_dir_subtitle'    => 'معرفی فروشگاه‌های اینترنتی، پیج‌های اینستاگرام، کانال‌های ایتا/تلگرام و خدمات غیرحضوری معتبر در قم',
			'online_dir_empty'       => 'کسب‌وکار آنلاینی با این فیلترها پیدا نشد.',
		),
		'advertising'       => array(
			'intro_title'           => 'تعرفه‌ها و پکیج‌های تبلیغاتی کجاقم',
			'intro_subtitle'        => 'پکیج‌های مجزا برای کسب‌وکارهای حضوری و کسب‌وکارهای آنلاین شهر قم.',
			'plan1_badge'           => 'رایگان',
			'plan1_title'           => 'پکیج پایه معرفی',
			'plan1_price'           => '۰ تومان',
			'plan1_desc'            => 'ثبت نام، نشانی، شماره تماس، ساعات کاری و موقعیت روی نقشه قم.',
			'plan1_features'        => "صفحه اختصاصی مکان در کجاقم\nنمایش روی نقشه هوشمند قم\nدریافت و نمایش دیدگاه کاربران",
			'plan1_btn'             => 'ثبت رایگان مکان',
			'plan2_badge'           => 'محبوب اصناف',
			'plan2_title'           => 'پکیج برگزیده (Featured)',
			'plan2_price'           => '',
			'plan2_desc'            => 'نمایش در بخش مکان‌های برگزیده صفحه نخست، نشان تایید رسمی و گزارش آمار کلیک‌ها.',
			'plan2_features'        => "نمایش در بخش مکان‌های برگزیده صفحه نخست\nنشان تایید رسمی اصناف قم\nگزارش کامل تماس‌ها و مسیریابی‌ها",
			'plan2_btn'             => 'درخواست مشاوره و فعال‌سازی',
			'plan3_badge'           => 'حداکثر دیده‌شدن',
			'plan3_title'           => 'پکیج VIP و پین طلایی نقشه',
			'plan3_price'           => '',
			'plan3_desc'            => 'پین ویژه روی نقشه خوشه‌ای قم، صدر نتایج دسته‌بندی و پشتیبانی اختصاصی CRM.',
			'plan3_features'        => "پین طلایی متمایز روی نقشه خوشه‌ای قم\nجایگاه صدر نتایج دسته‌بندی و جستجو\nپشتیبانی اختصاصی و کمپین فصلی CRM",
			'plan3_btn'             => 'رزرو جایگاه VIP',
			'online_intro_title'    => 'تعرفه ویژه کسب‌وکارها و فروشگاه‌های آنلاین قم',
			'online_intro_subtitle' => 'طراحی‌شده ویژه پیج‌ها، فروشگاه‌های اینترنتی و خدمات غیرحضوری قم (بدون نیاز به مغازه یا پین نقشه).',
			'online_plan1_badge'    => 'رایگان آنلاین',
			'online_plan1_title'    => 'ثبت پایه کسب‌وکار آنلاین',
			'online_plan1_price'    => '۰ تومان',
			'online_plan1_desc'     => 'صفحه اختصاصی با لینک مستقیم سایت، اینستاگرام، ایتا، تلگرام و محدوده ارسال.',
			'online_plan1_features' => "حضور در صفحه اختصاصی کسب‌وکارهای آنلاین قم\nدکمه‌های ورود مستقیم به سایت، اینستاگرام، ایتا و تلگرام\nپنل مدیریت آنلاین، گالری نمونه کار و پاسخ به نظرات",
			'online_plan1_btn'      => 'ثبت رایگان کسب‌وکار آنلاین',
			'online_plan2_badge'    => 'پیشنهاد رشد فروش',
			'online_plan2_title'    => 'پکیج برگزیده آنلاین',
			'online_plan2_price'    => '',
			'online_plan2_desc'     => 'نمایش اولویت‌دار در بخش کسب‌وکارهای آنلاین صفحه نخست و صدر لیست آنلاین قم.',
			'online_plan2_features' => "نمایش ویژه در بخش آنلاین صفحه نخست\nاولویت نمایش در صفحه کسب‌وکارهای آنلاین قم\nگزارش دقیق بازدید و کلیک شبکه‌های اجتماعی",
			'online_plan2_btn'      => 'فعال‌سازی پکیج برگزیده آنلاین',
			'online_plan3_badge'    => 'حداکثر فروش آنلاین',
			'online_plan3_title'    => 'پکیج VIP کسب‌وکارهای آنلاین',
			'online_plan3_price'    => '',
			'online_plan3_desc'     => 'صدر نتایج آنلاین و دسته‌بندی‌ها، نمایش در صفحه پیشنهادهای ویژه و کمپین اختصاصی.',
			'online_plan3_features' => "نشان VIP و حضور در صفحه پیشنهادهای ویژه قم\nصدر لیست کسب‌وکارهای آنلاین و نتایج دسته‌بندی\nکمپین تبلیغاتی ۳۰ روزه با گزارش نرخ کلیک (CTR)",
			'online_plan3_btn'      => 'فعال‌سازی VIP آنلاین',
		),
		'portal_forms'      => array(
			'submit_title'              => 'ثبت مکان یا کسب‌وکار جدید در کجاقم',
			'submit_subtitle'           => 'اطلاعات شما پس از تایید کارشناسان کجاقم به صورت رایگان منتشر شده و در نقشه هوشمند قم نمایش داده می‌شود.',
			'submit_disabled_msg'       => 'ثبت مکان جدید موقتاً غیرفعال شده است.',
			'submit_btn_label'          => 'ارسال درخواست ثبت مکان',
			'portal_login_title'        => 'ورود به پنل صاحبان کسب‌وکار کجاقم',
			'portal_login_subtitle'     => 'برای مشاهده آمار بازدید و تماس‌ها، مدیریت شعب، پاسخ رسمی به نظرات و ثبت تیکت پشتیبانی وارد حساب کاربری خود شوید.',
			'portal_login_btn'          => 'ورود به پنل کسب‌وکار',
			'portal_notice_text'        => 'اطلاعات پایه (تلفن، نشانی، شبکه‌های اجتماعی و معرفی کوتاه) را می‌توانید مستقیماً در همین پنل ویرایش کنید؛ تغییرات تحریریه مانند نام، دسته‌بندی یا گالری تصاویر از طریق ثبت تیکت و تایید تیم کجاقم انجام می‌شود.',
			'portal_logout_btn'         => 'خروج از حساب',
			'portal_kpi_views'          => 'بازدید صفحات',
			'portal_kpi_phones'         => 'کلیک تماس تلفنی',
			'portal_kpi_maps'           => 'مسیریابی روی نقشه',
			'portal_kpi_social'         => 'کلیک شبکه‌های اجتماعی',
			'portal_places_heading'     => 'مکان‌ها و شعب متصل به برند شما',
			'portal_add_branch_heading' => 'افزودن شعبه جدید',
			'portal_ticket_heading'     => 'ثبت تیکت پشتیبانی یا درخواست ویرایش صفحه',
			'portal_reviews_heading'    => 'پاسخ رسمی به نظرات کاربران',
			'account_login_title'       => 'ورود به حساب کاربری کجاقم',
			'account_login_subtitle'    => 'برای مشاهده دیدگاه‌های ثبت‌شده و دسترسی سریع به خدمات کاربری وارد شوید.',
			'account_greeting_prefix'   => 'سلام،',
			'account_reviews_heading'   => 'دیدگاه‌های ثبت‌شده شما',
			'account_reviews_empty'     => 'شما هنوز دیدگاهی برای مکان‌های قم ثبت نکرده‌اید.',
		),
		'contact'           => array(
			'form_title'          => 'ارسال پیام مستقیم به تیم کجاقم',
			'form_subtitle'       => 'پیشنهادها، درخواست‌های همکاری تبلیغاتی و پشتیبانی کاربران مستقیماً در سیستم CRM ثبت می‌شود.',
			'subject_placeholder' => 'پشتیبانی / تبلیغات / پیشنهاد',
			'submit_btn'          => 'ارسال پیام',
			'info_title'          => 'راه‌های ارتباطی رسمی کجاقم',
			'phone_label'         => 'تلفن پشتیبانی',
			'email_label'         => 'ایمیل رسمی',
			'city_label'          => 'شهر فعالیت',
			'city_value'          => 'استان قم',
			'address_label'       => 'نشانی دفتر',
			'address_value'       => 'قم، بلوار امین، ساختمان فناوری و گردشگری کجاقم',
			'hours_label'         => 'ساعات پاسخگویی',
			'hours_value'         => 'شنبه تا پنج‌شنبه ۹:۰۰ تا ۱۸:۰۰',
		),
		'static_pages'      => array(
			'about_badge'      => 'داستان و ماموریت کجاقم',
			'about_title'      => 'درباره پلتفرم جامع گردشگری و کشف شهر قم',
			'about_subtitle'   => 'پیوند هوشمند بین شهروندان، زائران و بهترین جاذبه‌ها و اصناف اصیل شهر قم',
			'about_body'       => '<p>پلتفرم <strong>کجاقم</strong> مرجع جامع کشف مکان‌های دیدنی، رستوران‌ها، کافه‌ها، مراکز خرید، رویدادها و خدمات شهری استان قم است که با هدف راهنمایی دقیق شهروندان و زائران طراحی شده است.</p><p>تیم تحریریه و فنی کجاقم با راستی‌آزمایی اطلاعات مکان‌ها، نمایش موقعیت دقیق روی نقشه و ارائه پنل اختصاصی به صاحبان کسب‌وکار، تجربه‌ای شفاف و مطمئن از گشت‌وگذار در شهر قم فراهم می‌کند.</p>',
			'about_stats'      => "۸+ محله کلیدی قم | پوشش کامل مناطق شهری\n۱۰۰٪ اطلاعات تاییدشده | راستی‌آزمایی توسط تیم تحریریه\nپشتیبانی اختصاصی اصناف | پنل هوشمند و CRM یکپارچه",
			'guide_badge'      => 'راهنمای کاربران و اصناف',
			'guide_title'      => 'چگونه از امکانات کجاقم بهترین استفاده را ببریم؟',
			'guide_subtitle'   => 'آموزش گام‌به‌گام جستجو، مسیریابی، نشان‌کردن مکان‌ها و ثبت کسب‌وکار در قم',
			'guide_step1_title' => '۱. جستجو بر اساس محله و دسته‌بندی',
			'guide_step1_desc'  => 'از صفحه نخست یا صفحه کاوش، محله مورد نظر خود (مانند سالاریه، بلوار امین یا بافت حرم) و دسته‌بندی دلخواه را انتخاب کنید.',
			'guide_step2_title' => '۲. مسیریابی و نشان‌کردن مکان‌ها',
			'guide_step2_desc'  => 'روی نقشه هوشمند نزدیک‌ترین مکان‌ها به موقعیت فعلی خود را ببینید و نقاط محبوب را در لیست نشان‌شده‌ها ذخیره کنید.',
			'guide_step3_title' => '۳. ثبت کسب‌وکار و دریافت گزارش‌ها',
			'guide_step3_desc'  => 'صاحبان کسب‌وکار می‌توانند مکان خود را رایگان ثبت کرده و پس از تایید، آمار بازدید و تماس‌ها را در پنل اصناف ببینند.',
			'guide_faqs'       => "آیا ثبت کسب‌وکار در کجاقم رایگان است؟ | بله، ثبت پایه اطلاعات مکان، ساعات کاری، شماره تماس و موقعیت نقشه کاملاً رایگان است.\nچگونه می‌توانم اطلاعات صفحه کسب‌وکارم را ویرایش کنم؟ | اطلاعات تماس، نشانی، شبکه‌های اجتماعی و معرفی کوتاه مستقیماً در پنل صاحبان کسب‌وکار قابل ویرایش است و تغییرات تحریریه (نام، دسته‌بندی و گالری) از طریق ثبت تیکت در کمتر از ۲۴ ساعت اعمال می‌شود.\nپکیج VIP و پین طلایی نقشه چه مزیتی دارد؟ | مکان شما با نشان متمایز طلایی روی نقشه خوشه‌ای قم و در صدر نتایج دسته‌بندی نمایش داده می‌شود.",
			'terms_badge'      => 'ضوابط و حریم خصوصی',
			'terms_title'      => 'قوانین استفاده و حریم خصوصی کجاقم',
			'terms_subtitle'   => 'شفافیت، حفظ حقوق کاربران و استانداردهای انتشار محتوا در پلتفرم کجاقم',
			'terms_heading'    => 'مهم‌ترین اصول و قوانین انتشار محتوا',
			'terms_rules'      => "انتشار اطلاعات مکان‌ها، تصاویر و دیدگاه‌ها پس از بررسی صحت و تطابق با قوانین کشور انجام می‌شود.\nویرایش اطلاعات تماس و معرفی کوتاه از طریق پنل صاحبان کسب‌وکار انجام می‌شود و تغییرات تحریریه مانند نام، دسته‌بندی و تصاویر پس از ثبت تیکت و تایید تیم کجاقم اعمال می‌گردد.\nشماره تماس و اطلاعات خصوصی کاربران جهت ثبت دیدگاه یا فرم تماس نزد کجاقم محفوظ است و در اختیار اشخاص ثالث قرار نمی‌گیرد.\nدر صورت تغییر نشانی، ساعات کاری یا تعطیلی یک مکان، کاربران می‌توانند از دکمه «گزارش خطا / اصلاح» در صفحه مکان اطلاع دهند.",
		),
		'search_404'        => array(
			'search_title_prefix'  => 'نتایج جستجو برای:',
			'search_empty_text'    => 'نتیجه‌ای برای عبارت مورد نظر یافت نشد.',
			'notfound_code'        => '۴۰۴',
			'notfound_title'       => 'صفحه مورد نظر در کجاقم پیدا نشد',
			'notfound_desc'        => 'ممکن است نشانی صفحه تغییر کرده باشد یا مکان مورد نظر حذف شده باشد.',
			'notfound_home_btn'    => 'بازگشت به صفحه نخست',
			'notfound_explore_btn' => 'کاوش مکان‌های قم',
		),
	);
}

/**
 * Retrieve saved display pages content merged cleanly with defaults.
 *
 * @return array<string, array<string, mixed>>
 */
function kojaqom_get_pages_content(): array {
	$defaults = kojaqom_get_default_pages_content();
	$saved    = get_option( 'kojaqom_pages_content', array() );

	if ( ! is_array( $saved ) ) {
		return $defaults;
	}

	$merged = array();
	foreach ( $defaults as $section => $fields ) {
		$saved_sec          = isset( $saved[ $section ] ) && is_array( $saved[ $section ] ) ? $saved[ $section ] : array();
		$merged[ $section ] = wp_parse_args( $saved_sec, $fields );
	}

	return $merged;
}

/**
 * Convenience accessor for a single editable UI field.
 */
function kojaqom_page_text( string $section, string $key, string $fallback = '' ): string {
	$all = kojaqom_get_pages_content();
	if ( isset( $all[ $section ][ $key ] ) && '' !== trim( (string) $all[ $section ][ $key ] ) ) {
		return (string) $all[ $section ][ $key ];
	}
	return $fallback;
}

/**
 * Parse multiline text into non-empty trimmed lines.
 *
 * @return array<int, string>
 */
function kojaqom_parse_lines( string $raw ): array {
	$lines = preg_split( '/\r\n|\r|\n/', $raw ) ?: array();
	$out   = array();
	foreach ( $lines as $line ) {
		$trimmed = trim( $line );
		if ( '' !== $trimmed ) {
			$out[] = $trimmed;
		}
	}
	return $out;
}

/**
 * Parse multiline `title | description` pairs.
 *
 * @return array<int, array{0: string, 1: string}>
 */
function kojaqom_parse_pairs( string $raw ): array {
	$pairs = array();
	foreach ( kojaqom_parse_lines( $raw ) as $line ) {
		$parts = explode( '|', $line, 2 );
		$left  = trim( $parts[0] ?? '' );
		$right = trim( $parts[1] ?? '' );
		if ( '' !== $left ) {
			$pairs[] = array( $left, $right );
		}
	}
	return $pairs;
}

/**
 * Sanitize an entire section or full `kojaqom_pages_content` payload safely.
 *
 * @param array<string, mixed> $input Raw input keyed by section -> field.
 * @return array<string, array<string, mixed>>
 */
function kojaqom_sanitize_pages_content( array $input ): array {
	$defaults = kojaqom_get_default_pages_content();
	$current  = kojaqom_get_pages_content();

	$color_fields    = array( 'primary_color', 'primary_dark_color', 'accent_color', 'bg_color', 'surface_color', 'text_color' );
	$int_fields      = array( 'border_radius' );
	$bool_fields     = array( 'show_portal_btn', 'show_submit_btn', 'show_online_nav', 'show_offers_nav', 'show_bookmarks_nav', 'show_account_nav' );
	$html_fields     = array( 'about_body' );
	$textarea_fields = array(
		'hero_subtitle',
		'banner_description',
		'empty_desc',
		'events_subtitle',
		'articles_subtitle',
		'offers_subtitle',
		'bookmarks_subtitle',
		'brands_subtitle',
		'online_dir_subtitle',
		'intro_subtitle',
		'plan1_desc',
		'plan1_features',
		'plan2_desc',
		'plan2_features',
		'plan3_desc',
		'plan3_features',
		'online_intro_subtitle',
		'online_plan1_desc',
		'online_plan1_features',
		'online_plan2_desc',
		'online_plan2_features',
		'online_plan3_desc',
		'online_plan3_features',
		'submit_subtitle',
		'portal_login_subtitle',
		'portal_notice_text',
		'account_login_subtitle',
		'form_subtitle',
		'about_subtitle',
		'about_stats',
		'guide_subtitle',
		'guide_step1_desc',
		'guide_step2_desc',
		'guide_step3_desc',
		'guide_faqs',
		'terms_subtitle',
		'terms_rules',
		'notfound_desc',
	);

	foreach ( $defaults as $section => $fields ) {
		if ( ! isset( $input[ $section ] ) || ! is_array( $input[ $section ] ) ) {
			continue;
		}
		$sec_in = $input[ $section ];
		foreach ( $fields as $key => $default_val ) {
			if ( in_array( $key, $bool_fields, true ) ) {
				$current[ $section ][ $key ] = ! empty( $sec_in[ $key ] ) ? 1 : 0;
				continue;
			}
			if ( ! array_key_exists( $key, $sec_in ) ) {
				continue;
			}
			$raw = $sec_in[ $key ];
			if ( in_array( $key, $color_fields, true ) ) {
				$hex                         = sanitize_hex_color( (string) $raw );
				$current[ $section ][ $key ] = $hex ?: (string) $default_val;
			} elseif ( in_array( $key, $int_fields, true ) ) {
				$current[ $section ][ $key ] = max( 0, min( 32, absint( $raw ) ) );
			} elseif ( in_array( $key, $html_fields, true ) ) {
				$current[ $section ][ $key ] = wp_kses_post( (string) $raw );
			} elseif ( 'hero_image' === $key ) {
				$val = trim( (string) $raw );
				if ( '' === $val ) {
					$current[ $section ][ $key ] = (string) $default_val;
				} elseif ( preg_match( '#^https?://#i', $val ) ) {
					$current[ $section ][ $key ] = esc_url_raw( $val );
				} else {
					$current[ $section ][ $key ] = sanitize_file_name( $val );
				}
			} elseif ( in_array( $key, $textarea_fields, true ) ) {
				$current[ $section ][ $key ] = sanitize_textarea_field( (string) $raw );
			} else {
				$current[ $section ][ $key ] = sanitize_text_field( (string) $raw );
			}
		}
	}

	return $current;
}

/**
 * Field metadata registry for rendering the 14-tab System Management Page Editor.
 *
 * @return array<string, array<string, mixed>>
 */
function kojaqom_get_pages_editor_schema(): array {
	return array(
		'appearance'        => array(
			'label'  => 'رنگ‌بندی و ظاهر',
			'desc'   => 'رنگ اصلی، رنگ تاکیدی، پس‌زمینه و گردی گوشه‌های کل قالب را به صورت زنده تنظیم کنید.',
			'fields' => array(
				'primary_color'      => array( 'رنگ اصلی برند (Primary)', 'color' ),
				'primary_dark_color' => array( 'رنگ تیره دکمه‌ها و هاور', 'color' ),
				'accent_color'       => array( 'رنگ تاکیدی / طلایی (VIP)', 'color' ),
				'bg_color'           => array( 'رنگ پس‌زمینه کلی صفحات', 'color' ),
				'surface_color'      => array( 'رنگ پس‌زمینه کارت‌ها', 'color' ),
				'text_color'         => array( 'رنگ متن اصلی صفحات', 'color' ),
				'border_radius'      => array( 'میزان گردی گوشه کارت‌ها (۰ تا ۳۲ پیکسل)', 'number' ),
			),
		),
		'header'            => array(
			'label'  => 'سربرگ و منو',
			'desc'   => 'نشان لوگو، زیرعنوان، برچسب تمام آیتم‌های منوی دسکتاپ/موبایل و دکمه‌های سربرگ.',
			'fields' => array(
				'brand_mark'         => array( 'متن کوتاه داخل مربع لوگو', 'text' ),
				'brand_subtitle'     => array( 'زیرعنوان کنار نام سایت', 'text' ),
				'nav_home'           => array( 'عنوان لینک صفحه نخست', 'text' ),
				'nav_places'            => array( 'عنوان لینک کاوش مکان‌ها', 'text' ),
				'nav_online_businesses' => array( 'عنوان لینک کسب‌وکارهای آنلاین قم', 'text' ),
				'nav_map'               => array( 'عنوان لینک نقشه قم', 'text' ),
				'nav_events'            => array( 'عنوان لینک رویدادها', 'text' ),
				'nav_articles'          => array( 'عنوان لینک مجله شهری', 'text' ),
				'nav_offers'            => array( 'عنوان لینک پیشنهاد ویژه', 'text' ),
				'nav_bookmarks'         => array( 'عنوان لینک نشان‌شده‌ها', 'text' ),
				'nav_account'           => array( 'عنوان لینک حساب کاربری', 'text' ),
				'btn_portal'            => array( 'متن دکمه پنل کسب‌وکار', 'text' ),
				'btn_submit'            => array( 'متن دکمه ثبت مکان', 'text' ),
				'show_portal_btn'       => array( 'نمایش دکمه پنل کسب‌وکار در سربرگ', 'checkbox' ),
				'show_submit_btn'       => array( 'نمایش دکمه ثبت مکان در سربرگ', 'checkbox' ),
				'show_online_nav'       => array( 'نمایش آیتم کسب‌وکارهای آنلاین در منو', 'checkbox' ),
				'show_offers_nav'       => array( 'نمایش آیتم پیشنهاد ویژه در منو', 'checkbox' ),
				'show_bookmarks_nav'    => array( 'نمایش آیتم نشان‌شده‌ها در منو', 'checkbox' ),
				'show_account_nav'      => array( 'نمایش آیتم حساب کاربری در منو', 'checkbox' ),
			),
		),
		'footer'            => array(
			'label'  => 'پاورقی سایت',
			'desc'   => 'عناوین ستون‌های پاورقی، متن لینک‌های دسترسی سریع، نشانی دفتر، ساعات کاری و برچسب شبکه‌های اجتماعی.',
			'fields' => array(
				'col1_title'             => array( 'عنوان ستون اول (دسته‌بندی‌ها)', 'text' ),
				'col2_title'             => array( 'عنوان ستون دوم (اصناف و راهنما)', 'text' ),
				'col3_title'             => array( 'عنوان ستون سوم (تماس)', 'text' ),
				'link_submit'            => array( 'متن لینک ثبت رایگان کسب‌وکار', 'text' ),
				'link_online_businesses' => array( 'متن لینک کسب‌وکارهای آنلاین قم', 'text' ),
				'link_portal'            => array( 'متن لینک ورود به پنل اصناف', 'text' ),
				'link_ads'               => array( 'متن لینک تعرفه‌ها و تبلیغات', 'text' ),
				'link_brands'            => array( 'متن لینک برندها و شعب', 'text' ),
				'link_guide'             => array( 'متن لینک راهنمای استفاده', 'text' ),
				'link_about'             => array( 'متن لینک درباره کجاقم', 'text' ),
				'link_terms'             => array( 'متن لینک قوانین', 'text' ),
				'link_contact'           => array( 'متن لینک فرم تماس با ما', 'text' ),
				'office_address'         => array( 'نشانی دفتر در پاورقی', 'text' ),
				'working_hours'          => array( 'ساعات پاسخگویی در پاورقی', 'text' ),
				'social_instagram_label' => array( 'برچسب دکمه اینستاگرام', 'text' ),
				'social_telegram_label'  => array( 'برچسب دکمه تلگرام', 'text' ),
				'social_eitaa_label'     => array( 'برچسب دکمه ایتا', 'text' ),
				'social_bale_label'      => array( 'برچسب دکمه بله', 'text' ),
			),
		),
		'home'              => array(
			'label'  => 'صفحه نخست (هیرو و بنر)',
			'desc'   => 'تمامی جزئیات بخش هیرو (نشان، تیتر، زیرتیتر، تصویر پس‌زمینه، جستجو)، بنر ثبت کسب‌وکار و دکمه‌های «مشاهده همه» صفحه نخست.',
			'fields' => array(
				'hero_badge'              => array( 'نشان بالای تیتر هیرو', 'text' ),
				'hero_title'              => array( 'تیتر اصلی صفحه نخست (H1)', 'text' ),
				'hero_subtitle'           => array( 'متن توضیح زیر تیتر هیرو', 'textarea' ),
				'hero_image'              => array( 'تصویر پس‌زمینه هیرو (URL یا فایل داخلی)', 'image' ),
				'hero_search_placeholder' => array( 'متن راهنمای کادر جستجوی هیرو', 'text' ),
				'hero_all_cats_label'     => array( 'گزینه پیش‌فرض دسته‌بندی هیرو', 'text' ),
				'hero_all_hoods_label'    => array( 'گزینه پیش‌فرض محله هیرو', 'text' ),
				'hero_search_btn'         => array( 'متن دکمه جستجوی هیرو', 'text' ),
				'cats_more_label'         => array( 'لینک مشاهده همه دسته‌ها', 'text' ),
				'places_more_label'       => array( 'لینک مشاهده همه مکان‌ها', 'text' ),
				'online_more_label'       => array( 'لینک مشاهده همه کسب‌وکارهای آنلاین', 'text' ),
				'events_more_label'       => array( 'لینک تقویم کامل رویدادها', 'text' ),
				'articles_more_label'     => array( 'لینک مشاهده مجله شهری', 'text' ),
				'count_suffix'            => array( 'پسوند شمارنده تعداد (مثال: مکان)', 'text' ),
				'banner_title'            => array( 'تیتر بنر ثبت کسب‌وکار', 'text' ),
				'banner_description'      => array( 'توضیحات بنر ثبت کسب‌وکار', 'textarea' ),
				'banner_primary_btn'      => array( 'متن دکمه اول بنر', 'text' ),
				'banner_secondary_btn'    => array( 'متن دکمه دوم بنر', 'text' ),
				'map_teaser_btn'          => array( 'متن دکمه بخش نقشه صفحه نخست', 'text' ),
			),
		),
		'explore'           => array(
			'label'  => 'صفحه کاوش و کارت‌ها',
			'desc'   => 'تیتر صفحه کاوش مکان‌ها، برچسب‌های نوار فیلتر، سطوح قیمت، مرتب‌سازی، پیام خالی و برچسب‌های روی کارت مکان‌ها.',
			'fields' => array(
				'page_title'         => array( 'تیتر اصلی صفحه کاوش', 'text' ),
				'results_prefix'     => array( 'پیشوند تعداد نتایج', 'text' ),
				'results_suffix'     => array( 'پسوند تعداد نتایج', 'text' ),
				'search_placeholder' => array( 'متن راهنمای جستجو در نوار فیلتر', 'text' ),
				'all_cats_label'     => array( 'گزینه همه دسته‌بندی‌ها', 'text' ),
				'all_hoods_label'    => array( 'گزینه همه محله‌ها', 'text' ),
				'all_prices_label'    => array( 'گزینه همه سطوح قیمت', 'text' ),
				'all_types_label'     => array( 'گزینه همه انواع مکان', 'text' ),
				'type_online'         => array( 'برچسب نوع کسب‌وکار آنلاین قم', 'text' ),
				'all_amenities_label' => array( 'گزینه همه امکانات', 'text' ),
				'vip_only_label'      => array( 'برچسب فیلتر فقط VIP', 'text' ),
				'open_now_label'      => array( 'برچسب فیلتر فقط اکنون باز', 'text' ),
				'price_economic'      => array( 'برچسب سطح قیمت اقتصادی', 'text' ),
				'price_moderate'      => array( 'برچسب سطح قیمت متوسط', 'text' ),
				'price_upscale'       => array( 'برچسب سطح قیمت ویژه', 'text' ),
				'price_luxury'        => array( 'برچسب سطح قیمت لوکس', 'text' ),
				'sort_featured'       => array( 'گزینه مرتب‌سازی برگزیده‌ها', 'text' ),
				'sort_rating'         => array( 'گزینه مرتب‌سازی بالاترین امتیاز', 'text' ),
				'sort_newest'         => array( 'گزینه مرتب‌سازی جدیدترین‌ها', 'text' ),
				'filter_btn'          => array( 'متن دکمه اعمال فیلتر', 'text' ),
				'empty_title'         => array( 'تیتر حالت بدون نتیجه', 'text' ),
				'empty_desc'          => array( 'توضیح حالت بدون نتیجه', 'textarea' ),
				'reset_btn'           => array( 'متن دکمه پاک‌سازی فیلترها', 'text' ),
				'prev_page'           => array( 'متن صفحه قبلی', 'text' ),
				'next_page'           => array( 'متن صفحه بعدی', 'text' ),
				'card_vip_badge'      => array( 'برچسب نشان VIP روی کارت', 'text' ),
				'card_online_badge'   => array( 'برچسب نشان کسب‌وکار آنلاین روی کارت', 'text' ),
				'card_open_badge'     => array( 'برچسب وضعیت باز روی کارت', 'text' ),
				'card_closed_badge'   => array( 'برچسب وضعیت بسته روی کارت', 'text' ),
				'card_new_badge'      => array( 'برچسب مکان جدید (بدون امتیاز)', 'text' ),
			),
		),
		'place_detail'      => array(
			'label'  => 'صفحه جزئیات مکان',
			'desc'   => 'تمام تیتر بخش‌ها، نشان‌ها، دکمه‌های تماس/مسیریابی/نشان‌کردن/گزارش خطا/ثبت مالکیت، فرم دیدگاه و پنجره گزارش خطا.',
			'fields' => array(
				'vip_badge'           => array( 'نشان جایگاه VIP در صفحه مکان', 'text' ),
				'open_badge'          => array( 'نشان باز بودن مکان', 'text' ),
				'closed_badge'        => array( 'نشان بسته بودن مکان', 'text' ),
				'neighborhood_prefix' => array( 'پیشوند نام محله', 'text' ),
				'call_prefix'         => array( 'پیشوند دکمه تماس تلفنی', 'text' ),
				'directions_btn'      => array( 'متن دکمه مسیریابی', 'text' ),
				'neshan_btn'          => array( 'متن دکمه مسیریابی نشان', 'text' ),
				'balad_btn'           => array( 'متن دکمه مسیریابی بلد', 'text' ),
				'bookmark_btn'        => array( 'متن دکمه نشان کردن', 'text' ),
				'share_btn'           => array( 'متن دکمه اشتراک‌گذاری', 'text' ),
				'report_btn'          => array( 'متن دکمه گزارش خطا', 'text' ),
				'violation_report_btn' => array( 'متن دکمه گزارش تخلف کسب‌وکار', 'text' ),
				'claim_btn'           => array( 'متن دکمه ثبت مالکیت کسب‌وکار', 'text' ),
				'claim_modal_title'   => array( 'تیتر پنجره ثبت مالکیت کسب‌وکار', 'text' ),
				'claim_modal_desc'    => array( 'توضیح پنجره ثبت مالکیت کسب‌وکار', 'textarea' ),
				'claim_submit_btn'    => array( 'متن دکمه ارسال درخواست مالکیت', 'text' ),
				'brand_profile_btn'   => array( 'متن دکمه صفحه رسمی برند', 'text' ),
				'breadcrumb_home'     => array( 'برچسب خانه در مسیر راهنما', 'text' ),
				'breadcrumb_places'   => array( 'برچسب مکان‌های قم در مسیر راهنما', 'text' ),
				'about_heading'       => array( 'تیتر باکس معرفی و توضیحات', 'text' ),
				'gallery_heading'     => array( 'تیتر باکس گالری تصاویر', 'text' ),
				'amenities_heading'   => array( 'تیتر باکس امکانات و ویژگی‌ها', 'text' ),
				'branches_heading'    => array( 'تیتر باکس شعب فعال برند', 'text' ),
				'reviews_heading'     => array( 'تیتر باکس نظرات کاربران', 'text' ),
				'review_form_title'   => array( 'تیتر فرم ثبت دیدگاه', 'text' ),
				'review_submit_btn'   => array( 'متن دکمه ارسال دیدگاه', 'text' ),
				'map_heading'         => array( 'تیتر باکس نقشه ستون کناری', 'text' ),
				'hours_heading'       => array( 'تیتر باکس ساعات کاری', 'text' ),
				'closed_day_label'    => array( 'متن روز تعطیل در ساعات کاری', 'text' ),
				'socials_heading'     => array( 'تیتر باکس راه‌های ارتباطی آنلاین', 'text' ),
				'nearby_heading'      => array( 'تیتر باکس مکان‌های نزدیک', 'text' ),
				'nearby_loading'      => array( 'متن در حال محاسبه مکان‌های مجاور', 'text' ),
				'report_modal_title'  => array( 'تیتر پنجره گزارش خطا', 'text' ),
				'report_submit_btn'   => array( 'متن دکمه ارسال گزارش خطا', 'text' ),
				'report_close_btn'    => array( 'متن دکمه بستن پنجره گزارش', 'text' ),
			),
		),
		'taxonomies'        => array(
			'label'  => 'صفحه دسته‌ها و محله‌ها',
			'desc'   => 'برچسب‌ها و پیام‌های خالی صفحات اختصاصی دسته‌بندی‌ها و راهنمای محله‌های قم.',
			'fields' => array(
				'cat_empty_text'    => array( 'پیام خالی بودن صفحه دسته‌بندی', 'text' ),
				'hood_badge'        => array( 'نشان بالای صفحه محله', 'text' ),
				'hood_title_prefix' => array( 'پیشوند تیتر محله (مثال: محله)', 'text' ),
				'hood_empty_text'   => array( 'پیام خالی بودن صفحه محله', 'text' ),
			),
		),
		'events_articles'   => array(
			'label'  => 'رویدادها و مجله شهری',
			'desc'   => 'تیتر، زیرتیتر و برچسب‌های صفحات آرشیو و صفحه تکی رویدادها و مجله/راهنماهای شهری قم.',
			'fields' => array(
				'events_title'          => array( 'تیتر صفحه رویدادها', 'text' ),
				'events_subtitle'       => array( 'زیرتیتر صفحه رویدادها', 'textarea' ),
				'events_empty'          => array( 'پیام نبود رویداد', 'text' ),
				'event_time_label'      => array( 'برچسب ساعت برگزاری رویداد', 'text' ),
				'event_location_label'  => array( 'برچسب محل برگزاری رویداد', 'text' ),
				'event_organizer_label' => array( 'برچسب برگزارکننده رویداد', 'text' ),
				'event_price_label'     => array( 'برچسب شرایط ورود / بلیت', 'text' ),
				'event_desc_heading'    => array( 'تیتر توضیحات کامل رویداد', 'text' ),
				'event_map_heading'     => array( 'تیتر نقشه محل برگزاری رویداد', 'text' ),
				'articles_title'        => array( 'تیتر صفحه مجله شهری', 'text' ),
				'articles_subtitle'     => array( 'زیرتیتر صفحه مجله شهری', 'textarea' ),
				'articles_empty'        => array( 'پیام نبود مقاله', 'text' ),
				'article_badge'         => array( 'نشان بالای صفحه مقاله', 'text' ),
				'article_author_label'  => array( 'برچسب نویسنده مقاله', 'text' ),
				'article_date_label'    => array( 'برچسب تاریخ انتشار مقاله', 'text' ),
			),
		),
		'interactive_pages' => array(
			'label'  => 'نقشه، پیشنهادها، نشان‌شده و برندها',
			'desc'   => 'تمام متن‌های صفحات نقشه هوشمند قم، پیشنهادهای ویژه، نشان‌شده‌های من و صفحه برندها و شعب معتبر.',
			'fields' => array(
				'map_search_placeholder' => array( 'متن جستجوی صفحه نقشه قم', 'text' ),
				'map_all_cats'           => array( 'گزینه همه دسته‌ها روی نقشه', 'text' ),
				'map_all_hoods'          => array( 'گزینه همه محله‌ها روی نقشه', 'text' ),
				'map_locate_btn'         => array( 'متن دکمه نزدیک‌ترین به من', 'text' ),
				'map_reset_btn'          => array( 'متن دکمه پاک‌سازی فیلترهای نقشه', 'text' ),
				'map_open_now_label'     => array( 'برچسب فیلتر فقط اکنون باز روی نقشه', 'text' ),
				'map_loading_text'       => array( 'متن بارگذاری شمارنده نقشه', 'text' ),
				'offers_heading'         => array( 'تیتر صفحه پیشنهادهای ویژه', 'text' ),
				'offers_subtitle'        => array( 'زیرتیتر صفحه پیشنهادهای ویژه', 'textarea' ),
				'offers_empty'           => array( 'پیام نبود پیشنهاد ویژه', 'text' ),
				'bookmarks_title'        => array( 'تیتر صفحه نشان‌شده‌ها', 'text' ),
				'bookmarks_subtitle'     => array( 'زیرتیتر صفحه نشان‌شده‌ها', 'textarea' ),
				'bookmarks_clear_btn'    => array( 'متن دکمه پاک‌سازی نشان‌شده‌ها', 'text' ),
				'bookmarks_loading'      => array( 'متن بارگذاری نشان‌شده‌ها', 'text' ),
				'bookmarks_empty_text'   => array( 'پیام خالی بودن لیست نشان‌شده‌ها', 'text' ),
				'bookmarks_remove_btn'   => array( 'متن دکمه حذف از نشان‌شده‌ها', 'text' ),
				'brands_heading'         => array( 'تیتر صفحه برندها و شعب معتبر', 'text' ),
				'brands_subtitle'        => array( 'زیرتیتر صفحه برندها', 'textarea' ),
				'brands_empty'           => array( 'پیام نبود برند تاییدشده', 'text' ),
				'brands_verified_suffix' => array( 'برچسب تاییدشده روی کارت برند', 'text' ),
				'brands_manager_prefix'  => array( 'پیشوند نام مدیریت برند', 'text' ),
				'brands_branch_suffix'   => array( 'پسوند تعداد شعب فعال', 'text' ),
				'online_dir_heading'     => array( 'تیتر صفحه اختصاصی کسب‌وکارهای آنلاین قم', 'text' ),
				'online_dir_subtitle'    => array( 'زیرتیتر صفحه کسب‌وکارهای آنلاین قم', 'textarea' ),
				'online_dir_empty'       => array( 'پیام خالی بودن لیست کسب‌وکارهای آنلاین', 'text' ),
			),
		),
		'advertising'       => array(
			'label'  => 'صفحه تبلیغات و تعرفه‌ها',
			'desc'   => 'ویرایش کامل تیتر، زیرتیتر و جزئیات پکیج‌های تبلیغاتی کسب‌وکارهای حضوری و کسب‌وکارهای آنلاین قم.',
			'fields' => array(
				'intro_title'           => array( 'تیتر معرفی صفحه تبلیغات', 'text' ),
				'intro_subtitle'        => array( 'زیرتیتر معرفی صفحه تبلیغات', 'textarea' ),
				'plan1_badge'           => array( 'حضوری ۱ — نشان', 'text' ),
				'plan1_title'           => array( 'حضوری ۱ — عنوان', 'text' ),
				'plan1_price'           => array( 'حضوری ۱ — متن قیمت', 'text' ),
				'plan1_desc'            => array( 'حضوری ۱ — توضیح کوتاه', 'textarea' ),
				'plan1_features'        => array( 'حضوری ۱ — لیست امکانات (هر خط یک مورد)', 'textarea' ),
				'plan1_btn'             => array( 'حضوری ۱ — متن دکمه', 'text' ),
				'plan2_badge'           => array( 'حضوری ۲ (برگزیده) — نشان', 'text' ),
				'plan2_title'           => array( 'حضوری ۲ — عنوان', 'text' ),
				'plan2_price'           => array( 'حضوری ۲ — متن قیمت سفارشی (خالی = خواندن از تعرفه تنظیمات)', 'text' ),
				'plan2_desc'            => array( 'حضوری ۲ — توضیح کوتاه', 'textarea' ),
				'plan2_features'        => array( 'حضوری ۲ — لیست امکانات (هر خط یک مورد)', 'textarea' ),
				'plan2_btn'             => array( 'حضوری ۲ — متن دکمه', 'text' ),
				'plan3_badge'           => array( 'حضوری ۳ (VIP) — نشان', 'text' ),
				'plan3_title'           => array( 'حضوری ۳ — عنوان', 'text' ),
				'plan3_price'           => array( 'حضوری ۳ — متن قیمت سفارشی (خالی = خواندن از تعرفه تنظیمات)', 'text' ),
				'plan3_desc'            => array( 'حضوری ۳ — توضیح کوتاه', 'textarea' ),
				'plan3_features'        => array( 'حضوری ۳ — لیست امکانات (هر خط یک مورد)', 'textarea' ),
				'plan3_btn'             => array( 'حضوری ۳ — متن دکمه', 'text' ),
				'online_intro_title'    => array( 'آنلاین — تیتر بخش تعرفه‌های کسب‌وکار آنلاین', 'text' ),
				'online_intro_subtitle' => array( 'آنلاین — زیرتیتر تعرفه‌های کسب‌وکار آنلاین', 'textarea' ),
				'online_plan1_badge'    => array( 'آنلاین ۱ (رایگان) — نشان', 'text' ),
				'online_plan1_title'    => array( 'آنلاین ۱ — عنوان', 'text' ),
				'online_plan1_price'    => array( 'آنلاین ۱ — متن قیمت', 'text' ),
				'online_plan1_desc'     => array( 'آنلاین ۱ — توضیح کوتاه', 'textarea' ),
				'online_plan1_features' => array( 'آنلاین ۱ — لیست امکانات (هر خط یک مورد)', 'textarea' ),
				'online_plan1_btn'      => array( 'آنلاین ۱ — متن دکمه', 'text' ),
				'online_plan2_badge'    => array( 'آنلاین ۲ (برگزیده) — نشان', 'text' ),
				'online_plan2_title'    => array( 'آنلاین ۲ — عنوان', 'text' ),
				'online_plan2_price'    => array( 'آنلاین ۲ — قیمت سفارشی (خالی = تعرفه آنلاین تنظیمات)', 'text' ),
				'online_plan2_desc'     => array( 'آنلاین ۲ — توضیح کوتاه', 'textarea' ),
				'online_plan2_features' => array( 'آنلاین ۲ — لیست امکانات (هر خط یک مورد)', 'textarea' ),
				'online_plan2_btn'      => array( 'آنلاین ۲ — متن دکمه', 'text' ),
				'online_plan3_badge'    => array( 'آنلاین ۳ (VIP) — نشان', 'text' ),
				'online_plan3_title'    => array( 'آنلاین ۳ — عنوان', 'text' ),
				'online_plan3_price'    => array( 'آنلاین ۳ — قیمت سفارشی (خالی = تعرفه آنلاین تنظیمات)', 'text' ),
				'online_plan3_desc'     => array( 'آنلاین ۳ — توضیح کوتاه', 'textarea' ),
				'online_plan3_features' => array( 'آنلاین ۳ — لیست امکانات (هر خط یک مورد)', 'textarea' ),
				'online_plan3_btn'      => array( 'آنلاین ۳ — متن دکمه', 'text' ),
			),
		),
		'portal_forms'      => array(
			'label'  => 'ثبت مکان، پنل اصناف و حساب کاربری',
			'desc'   => 'تیترها، پیام‌های راهنما، کارت‌های آمار و دکمه‌های صفحه ثبت مکان، پرتال صاحبان کسب‌وکار و حساب کاربری.',
			'fields' => array(
				'submit_title'              => array( 'تیتر فرم ثبت مکان', 'text' ),
				'submit_subtitle'           => array( 'توضیح زیر تیتر فرم ثبت مکان', 'textarea' ),
				'submit_disabled_msg'       => array( 'پیام هنگام غیرفعال بودن ثبت مکان', 'text' ),
				'submit_btn_label'          => array( 'متن دکمه ارسال فرم ثبت مکان', 'text' ),
				'portal_login_title'        => array( 'تیتر صفحه ورود پنل کسب‌وکار', 'text' ),
				'portal_login_subtitle'     => array( 'توضیح صفحه ورود پنل کسب‌وکار', 'textarea' ),
				'portal_login_btn'          => array( 'متن دکمه ورود پنل کسب‌وکار', 'text' ),
				'portal_notice_text'        => array( 'متن یادداشت راهنمای بالای پنل کسب‌وکار', 'textarea' ),
				'portal_logout_btn'         => array( 'متن دکمه خروج در پنل کسب‌وکار', 'text' ),
				'portal_kpi_views'          => array( 'عنوان کارت آمار بازدیدها', 'text' ),
				'portal_kpi_phones'         => array( 'عنوان کارت آمار تماس تلفنی', 'text' ),
				'portal_kpi_maps'           => array( 'عنوان کارت آمار مسیریابی', 'text' ),
				'portal_kpi_social'         => array( 'عنوان کارت آمار شبکه‌های اجتماعی', 'text' ),
				'portal_places_heading'     => array( 'تیتر بخش مکان‌ها و شعب برند', 'text' ),
				'portal_add_branch_heading' => array( 'تیتر فرم افزودن شعبه جدید', 'text' ),
				'portal_ticket_heading'     => array( 'تیتر بخش ثبت تیکت پشتیبانی', 'text' ),
				'portal_reviews_heading'    => array( 'تیتر بخش پاسخ رسمی به نظرات', 'text' ),
				'account_login_title'       => array( 'تیتر ورود حساب کاربری', 'text' ),
				'account_login_subtitle'    => array( 'توضیح ورود حساب کاربری', 'textarea' ),
				'account_greeting_prefix'   => array( 'پیشوند خوش‌آمدگویی حساب کاربری', 'text' ),
				'account_reviews_heading'   => array( 'تیتر بخش دیدگاه‌های کاربر', 'text' ),
				'account_reviews_empty'     => array( 'پیام خالی بودن دیدگاه‌های کاربر', 'text' ),
			),
		),
		'contact'           => array(
			'label'  => 'صفحه تماس با ما',
			'desc'   => 'تیترها و برچسب‌های فرم تماس مستقیم با CRM و باکس اطلاعات تماس رسمی.',
			'fields' => array(
				'form_title'          => array( 'تیتر باکس فرم ارسال پیام', 'text' ),
				'form_subtitle'       => array( 'توضیح زیر تیتر فرم تماس', 'textarea' ),
				'subject_placeholder' => array( 'متن راهنمای فیلد موضوع پیام', 'text' ),
				'submit_btn'          => array( 'متن دکمه ارسال پیام', 'text' ),
				'info_title'          => array( 'تیتر باکس راه‌های ارتباطی', 'text' ),
				'phone_label'         => array( 'برچسب شماره تلفن', 'text' ),
				'email_label'         => array( 'برچسب ایمیل رسمی', 'text' ),
				'city_label'          => array( 'برچسب شهر فعالیت', 'text' ),
				'city_value'          => array( 'مقدار شهر فعالیت', 'text' ),
				'address_label'       => array( 'برچسب نشانی دفتر', 'text' ),
				'address_value'       => array( 'نشانی دقیق دفتر', 'text' ),
				'hours_label'         => array( 'برچسب ساعات پاسخگویی', 'text' ),
				'hours_value'         => array( 'متن ساعات پاسخگویی', 'text' ),
			),
		),
		'static_pages'      => array(
			'label'  => 'درباره ما، راهنما و قوانین',
			'desc'   => 'ویرایش کامل صفحه درباره کجاقم، مراحل راهنمای استفاده + سوالات متداول (FAQ) و بندهای صفحه قوانین و حریم خصوصی.',
			'fields' => array(
				'about_badge'       => array( 'درباره ما — نشان بالای صفحه', 'text' ),
				'about_title'       => array( 'درباره ما — تیتر اصلی', 'text' ),
				'about_subtitle'    => array( 'درباره ما — زیرتیتر', 'textarea' ),
				'about_body'        => array( 'درباره ما — متن کامل (پشتیبانی از HTML امن)', 'html' ),
				'about_stats'       => array( 'درباره ما — کارت‌های شاخص (هر خط: عنوان | توضیح)', 'textarea' ),
				'guide_badge'       => array( 'راهنما — نشان بالای صفحه', 'text' ),
				'guide_title'       => array( 'راهنما — تیتر اصلی', 'text' ),
				'guide_subtitle'    => array( 'راهنما — زیرتیتر', 'textarea' ),
				'guide_step1_title' => array( 'راهنما — عنوان گام ۱', 'text' ),
				'guide_step1_desc'  => array( 'راهنما — توضیح گام ۱', 'textarea' ),
				'guide_step2_title' => array( 'راهنما — عنوان گام ۲', 'text' ),
				'guide_step2_desc'  => array( 'راهنما — توضیح گام ۲', 'textarea' ),
				'guide_step3_title' => array( 'راهنما — عنوان گام ۳', 'text' ),
				'guide_step3_desc'  => array( 'راهنما — توضیح گام ۳', 'textarea' ),
				'guide_faqs'        => array( 'راهنما — سوالات متداول (هر خط: سوال | پاسخ)', 'textarea' ),
				'terms_badge'       => array( 'قوانین — نشان بالای صفحه', 'text' ),
				'terms_title'       => array( 'قوانین — تیتر اصلی', 'text' ),
				'terms_subtitle'    => array( 'قوانین — زیرتیتر', 'textarea' ),
				'terms_heading'     => array( 'قوانین — تیتر لیست بندها', 'text' ),
				'terms_rules'       => array( 'قوانین — لیست بندهای قانون (هر خط یک بند)', 'textarea' ),
			),
		),
		'search_404'        => array(
			'label'  => 'جستجو و صفحه ۴۰۴',
			'desc'   => 'متن‌های صفحه نتایج جستجوی سراسری و صفحه خطای ۴۰۴.',
			'fields' => array(
				'search_title_prefix'  => array( 'پیشوند تیتر نتایج جستجو', 'text' ),
				'search_empty_text'    => array( 'پیام نبود نتیجه جستجو', 'text' ),
				'notfound_code'        => array( 'کد خطای صفحه ۴۰۴', 'text' ),
				'notfound_title'       => array( 'تیتر صفحه ۴۰۴', 'text' ),
				'notfound_desc'        => array( 'توضیح صفحه ۴۰۴', 'textarea' ),
				'notfound_home_btn'    => array( 'متن دکمه بازگشت به صفحه نخست', 'text' ),
				'notfound_explore_btn' => array( 'متن دکمه کاوش مکان‌ها', 'text' ),
			),
		),
	);
}

/**
 * Enqueue WP Media Picker scripts on the Display Pages Editor admin page.
 */
add_action(
	'admin_enqueue_scripts',
	static function ( string $hook_suffix ): void {
		if ( false === strpos( $hook_suffix, 'kojaqom-crm-pages-editor' ) ) {
			return;
		}
		wp_enqueue_media();
	}
);

/**
 * Handle Save, Reset Tab, and JSON Import/Export POST actions for the Display Pages Editor.
 */
add_action(
	'admin_init',
	static function (): void {
		if ( ! is_admin() || empty( $_POST['kojaqom_pages_cms_action'] ) ) {
			return;
		}

		if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
			wp_die( 'دسترسی غیرمجاز' );
		}

		$action = sanitize_key( wp_unslash( $_POST['kojaqom_pages_cms_action'] ) );
		$tab    = sanitize_key( wp_unslash( $_POST['active_tab'] ?? 'home' ) );
		$schema = kojaqom_get_pages_editor_schema();
		if ( ! isset( $schema[ $tab ] ) ) {
			$tab = 'home';
		}

		if ( 'save_tab' === $action ) {
			check_admin_referer( 'kojaqom_pages_cms_save_' . $tab );
			$raw_tab = isset( $_POST['kq_pages'][ $tab ] ) && is_array( $_POST['kq_pages'][ $tab ] )
				? wp_unslash( $_POST['kq_pages'][ $tab ] )
				: array();

			// Ensure unchecked checkboxes in header tab are saved as 0.
			if ( 'header' === $tab ) {
				foreach ( array( 'show_portal_btn', 'show_submit_btn', 'show_online_nav', 'show_offers_nav', 'show_bookmarks_nav', 'show_account_nav' ) as $cb ) {
					if ( ! isset( $raw_tab[ $cb ] ) ) {
						$raw_tab[ $cb ] = 0;
					}
				}
			}

			$sanitized = kojaqom_sanitize_pages_content( array( $tab => $raw_tab ) );
			update_option( 'kojaqom_pages_content', $sanitized );
			set_transient( 'kojaqom_admin_notice', sprintf( 'تغییرات بخش «%s» با موفقیت ذخیره و در سایت اعمال شد.', $schema[ $tab ]['label'] ), 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-pages-editor&tab=' . $tab ) );
			exit;
		}

		if ( 'reset_tab' === $action ) {
			check_admin_referer( 'kojaqom_pages_cms_reset_' . $tab );
			$defaults          = kojaqom_get_default_pages_content();
			$current           = kojaqom_get_pages_content();
			$current[ $tab ]   = $defaults[ $tab ];
			update_option( 'kojaqom_pages_content', $current );
			set_transient( 'kojaqom_admin_notice', sprintf( 'تنظیمات بخش «%s» به حالت پیش‌فرض بازنشانی شد.', $schema[ $tab ]['label'] ), 30 );
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-pages-editor&tab=' . $tab ) );
			exit;
		}

		if ( 'import_json' === $action ) {
			check_admin_referer( 'kojaqom_pages_cms_import' );
			$raw_json = isset( $_POST['kq_import_json'] ) ? trim( (string) wp_unslash( $_POST['kq_import_json'] ) ) : '';
			$decoded  = json_decode( $raw_json, true );
			if ( is_array( $decoded ) && ! empty( $decoded ) ) {
				$sanitized = kojaqom_sanitize_pages_content( $decoded );
				update_option( 'kojaqom_pages_content', $sanitized );
				set_transient( 'kojaqom_admin_notice', 'فایل پشتیبان JSON کل صفحات نمایشی با موفقیت بازیابی شد.', 30 );
			} else {
				set_transient( 'kojaqom_admin_notice', 'خطا: ساختار JSON وارد شده معتبر نیست.', 30 );
			}
			wp_safe_redirect( admin_url( 'admin.php?page=kojaqom-crm-pages-editor&tab=' . $tab ) );
			exit;
		}
	}
);

/**
 * Render the 14-tab System Management Display Pages Editor page in WP-Admin.
 */
function kojaqom_admin_render_pages_editor(): void {
	if ( ! current_user_can( 'kojaqom_manage_settings' ) ) {
		wp_die( 'دسترسی غیرمجاز' );
	}
	$schema     = kojaqom_get_pages_editor_schema();
	$content    = kojaqom_get_pages_content();
	$active_tab = isset( $_GET['tab'] ) ? sanitize_key( wp_unslash( $_GET['tab'] ) ) : 'home';
	if ( ! isset( $schema[ $active_tab ] ) ) {
		$active_tab = 'home';
	}
	$tab_cfg = $schema[ $active_tab ];
	$values  = $content[ $active_tab ] ?? array();

	$bundled_images = array(
		'hero_qom_skyline_1794248980296.jpg'      => 'افق و نمای شهری قم (پیش‌فرض هیرو)',
		'place_timcheh_bazaar_1794248980212.jpg'  => 'تیمچه بزرگ بازار تاریخی قم',
		'place_cafe_restaurant_1794248981879.jpg' => 'کافه رستوران سنتی و مدرن',
		'place_shopping_mall_1794248982201.jpg'   => 'مجتمع تجاری و خرید',
		'place_desert_attraction_1794248981691.jpg' => 'دریاچه نمک و کویر حوض سلطان',
		'event_cultural_festival_1795948309558.jpg' => 'جشنواره فرهنگی و صنایع دستی',
		'event_astronomy_desert_1795948309892.jpg'  => 'شب رصد ستارگان کویر قم',
	);
	?>
	<div class="wrap">
		<h1>ویرایشگر جامع کل صفحات نمایشی سایت (مدیریت سیستم کجاقم)</h1>
		<p class="description">از این بخش می‌توانید تک‌تک تیترها، زیرتیترها، دکمه‌ها، منوها، پاورقی، رنگ‌بندی، تصویر هیرو، تعرفه‌های تبلیغات، سوالات متداول، قوانین، صفحه ۴۰۴ و تمام صفحات نمایشی سایت را بدون کدنویسی ویرایش کنید.</p>
		<?php
		if ( function_exists( 'kojaqom_admin_show_notice' ) ) {
			kojaqom_admin_show_notice();
		}
		?>

		<h2 class="nav-tab-wrapper" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:16px;">
			<?php foreach ( $schema as $tkey => $tinfo ) : ?>
				<a href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-pages-editor&tab=' . $tkey ) ); ?>"
				   class="nav-tab <?php echo $active_tab === $tkey ? 'nav-tab-active' : ''; ?>"
				   style="margin:0;">
					<?php echo esc_html( (string) $tinfo['label'] ); ?>
				</a>
			<?php endforeach; ?>
		</h2>

		<div class="card" style="max-width:1040px;padding:18px 22px;">
			<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid #e2e8f0;padding-bottom:12px;margin-bottom:14px;">
				<div>
					<h2 style="margin:0;"><?php echo esc_html( (string) $tab_cfg['label'] ); ?></h2>
					<p class="description" style="margin:4px 0 0;"><?php echo esc_html( (string) $tab_cfg['desc'] ); ?></p>
				</div>
				<div style="display:flex;gap:8px;align-items:center;">
					<a class="button" target="_blank" rel="noopener noreferrer" href="<?php echo esc_url( home_url( '/' ) ); ?>">مشاهده سایت ↗</a>
					<a class="button" href="<?php echo esc_url( admin_url( 'admin.php?page=kojaqom-crm-settings' ) ); ?>">چیدمان ۱۰ بخش صفحه نخست</a>
				</div>
			</div>

			<form method="post">
				<?php wp_nonce_field( 'kojaqom_pages_cms_save_' . $active_tab ); ?>
				<input type="hidden" name="kojaqom_pages_cms_action" value="save_tab" />
				<input type="hidden" name="active_tab" value="<?php echo esc_attr( $active_tab ); ?>" />

				<?php
				$advanced_suffixes = array( '_prefix', '_suffix', '_label', '_placeholder', '_loading', '_empty', '_empty_text', '_btn', '_badge', '_code', 'prev_page', 'next_page', 'closed_day_label' );
				$primary_fields    = array();
				$advanced_fields   = array();

				foreach ( $tab_cfg['fields'] as $fkey => $fmeta ) {
					$is_adv = false;
					if ( ! in_array( $active_tab, array( 'appearance', 'advertising', 'static_pages' ), true ) ) {
						foreach ( $advanced_suffixes as $sfx ) {
							if ( substr( $fkey, -strlen( $sfx ) ) === $sfx ) {
								$is_adv = true;
								break;
							}
						}
					}
					if ( $is_adv ) {
						$advanced_fields[ $fkey ] = $fmeta;
					} else {
						$primary_fields[ $fkey ] = $fmeta;
					}
				}

				if ( empty( $primary_fields ) ) {
					$primary_fields  = $advanced_fields;
					$advanced_fields = array();
				}

				$render_field_rows = static function ( array $fields_list ) use ( $active_tab, $values, $bundled_images ): void {
					echo '<table class="form-table" role="presentation">';
					foreach ( $fields_list as $fkey => $fmeta ) {
						$flabel = (string) $fmeta[0];
						$ftype  = (string) $fmeta[1];
						$fval   = $values[ $fkey ] ?? '';
						$fname  = 'kq_pages[' . $active_tab . '][' . $fkey . ']';
						$fid    = 'kq_field_' . $active_tab . '_' . $fkey;
						?>
						<tr>
							<th scope="row"><label for="<?php echo esc_attr( $fid ); ?>"><?php echo esc_html( $flabel ); ?></label></th>
							<td>
								<?php if ( 'color' === $ftype ) : ?>
									<input id="<?php echo esc_attr( $fid ); ?>" type="color" name="<?php echo esc_attr( $fname ); ?>" value="<?php echo esc_attr( (string) $fval ); ?>" style="width:64px;height:36px;padding:2px;vertical-align:middle;" />
									<code dir="ltr" style="margin-right:8px;"><?php echo esc_html( (string) $fval ); ?></code>
								<?php elseif ( 'number' === $ftype ) : ?>
									<input id="<?php echo esc_attr( $fid ); ?>" type="number" name="<?php echo esc_attr( $fname ); ?>" value="<?php echo esc_attr( (string) $fval ); ?>" min="0" max="32" style="width:90px;" />
								<?php elseif ( 'checkbox' === $ftype ) : ?>
									<label>
										<input id="<?php echo esc_attr( $fid ); ?>" type="checkbox" name="<?php echo esc_attr( $fname ); ?>" value="1" <?php checked( ! empty( $fval ) ); ?> />
										فعال باشد
									</label>
								<?php elseif ( 'textarea' === $ftype ) : ?>
									<textarea id="<?php echo esc_attr( $fid ); ?>" name="<?php echo esc_attr( $fname ); ?>" rows="4" class="large-text"><?php echo esc_textarea( (string) $fval ); ?></textarea>
								<?php elseif ( 'html' === $ftype ) : ?>
									<textarea id="<?php echo esc_attr( $fid ); ?>" name="<?php echo esc_attr( $fname ); ?>" rows="6" class="large-text code"><?php echo esc_textarea( (string) $fval ); ?></textarea>
									<p class="description">می‌توانید از تگ‌های استاندارد مانند <code>&lt;p&gt;</code>، <code>&lt;strong&gt;</code> و <code>&lt;ul&gt;</code> استفاده کنید.</p>
								<?php elseif ( 'image' === $ftype ) : ?>
									<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
										<input id="<?php echo esc_attr( $fid ); ?>" type="text" dir="ltr" name="<?php echo esc_attr( $fname ); ?>" value="<?php echo esc_attr( (string) $fval ); ?>" class="regular-text" />
										<button type="button" class="button kq-media-picker-btn" data-target="<?php echo esc_attr( $fid ); ?>">انتخاب از کتابخانه رسانه</button>
										<select class="kq-bundled-img-select" data-target="<?php echo esc_attr( $fid ); ?>">
											<option value="">— یا انتخاب از تصاویر آماده قم —</option>
											<?php foreach ( $bundled_images as $img_file => $img_lbl ) : ?>
												<option value="<?php echo esc_attr( $img_file ); ?>" <?php selected( (string) $fval, $img_file ); ?>><?php echo esc_html( $img_lbl ); ?></option>
											<?php endforeach; ?>
										</select>
									</div>
								<?php else : ?>
									<input id="<?php echo esc_attr( $fid ); ?>" type="text" name="<?php echo esc_attr( $fname ); ?>" value="<?php echo esc_attr( (string) $fval ); ?>" class="large-text" />
								<?php endif; ?>
							</td>
						</tr>
						<?php
					}
					echo '</table>';
				};

				echo '<h3 style="margin:8px 0 4px;">تنظیمات اصلی صفحه</h3>';
				$render_field_rows( $primary_fields );

				if ( ! empty( $advanced_fields ) ) :
					?>
					<details style="margin:14px 0;padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;">
						<summary style="cursor:pointer;font-weight:700;color:#0f766e;">
							برچسب‌های جزئی و تنظیمات پیشرفته (<?php echo esc_html( number_format_i18n( count( $advanced_fields ) ) ); ?> مورد)
						</summary>
						<?php $render_field_rows( $advanced_fields ); ?>
					</details>
				<?php endif; ?>

				<div style="display:flex;gap:10px;align-items:center;margin-top:12px;">
					<?php submit_button( 'ذخیره تغییرات بخش «' . $tab_cfg['label'] . '»', 'primary', 'submit', false ); ?>
				</div>
			</form>

			<form method="post" style="margin-top:14px;padding-top:12px;border-top:1px dashed #cbd5e1;" onsubmit="return confirm('آیا مطمئن هستید که این بخش به مقادیر پیش‌فرض بازنشانی شود؟');">
				<?php wp_nonce_field( 'kojaqom_pages_cms_reset_' . $active_tab ); ?>
				<input type="hidden" name="kojaqom_pages_cms_action" value="reset_tab" />
				<input type="hidden" name="active_tab" value="<?php echo esc_attr( $active_tab ); ?>" />
				<button type="submit" class="button button-link-delete">بازنشانی این بخش به حالت پیش‌فرض</button>
			</form>
		</div>

		<div class="card" style="max-width:1040px;margin-top:20px;padding:18px 22px;">
			<h2>پشتیبان‌گیری و بازیابی (Export / Import JSON کل صفحات نمایشی)</h2>
			<p class="description">می‌توانید تنظیمات تمام ۱۴ بخش صفحات نمایشی را به صورت یکجا کپی کرده یا روی سایت دیگر بازیابی کنید.</p>
			<p><textarea readonly rows="5" class="large-text code" dir="ltr" onclick="this.select();"><?php echo esc_textarea( (string) wp_json_encode( $content, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT ) ); ?></textarea></p>
			<form method="post">
				<?php wp_nonce_field( 'kojaqom_pages_cms_import' ); ?>
				<input type="hidden" name="kojaqom_pages_cms_action" value="import_json" />
				<input type="hidden" name="active_tab" value="<?php echo esc_attr( $active_tab ); ?>" />
				<p><textarea name="kq_import_json" rows="4" class="large-text code" dir="ltr" placeholder="متن JSON پشتیبان را برای بازیابی اینجا قرار دهید..."></textarea></p>
				<button type="submit" class="button">بازیابی از JSON</button>
			</form>
		</div>
	</div>

	<script>
	(function () {
		document.querySelectorAll('.kq-bundled-img-select').forEach(function (sel) {
			sel.addEventListener('change', function () {
				var target = document.getElementById(sel.getAttribute('data-target'));
				if (target && sel.value) {
					target.value = sel.value;
				}
			});
		});

		document.querySelectorAll('.kq-media-picker-btn').forEach(function (btn) {
			btn.addEventListener('click', function (e) {
				e.preventDefault();
				if (typeof wp === 'undefined' || !wp.media) {
					return;
				}
				var target = document.getElementById(btn.getAttribute('data-target'));
				var frame = wp.media({
					title: 'انتخاب تصویر نمایشی کجاقم',
					button: { text: 'استفاده از این تصویر' },
					multiple: false
				});
				frame.on('select', function () {
					var attachment = frame.state().get('selection').first().toJSON();
					if (target && attachment && attachment.url) {
						target.value = attachment.url;
					}
				});
				frame.open();
			});
		});
	})();
	</script>
	<?php
}
