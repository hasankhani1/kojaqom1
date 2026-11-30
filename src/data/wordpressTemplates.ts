export interface WordPressTemplateFile {
  id: string;
  package: 'theme' | 'plugin' | 'docs';
  path: string;
  zipPath: string;
  title: string;
  description: string;
  language: 'php' | 'css' | 'json' | 'js' | 'txt';
  content: string;
}

const rawModules = import.meta.glob('/wordpress-release/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const FILE_DESCRIPTIONS: Record<string, string> = {
  'README-INSTALL-FA.txt': 'راهنمای کامل نصب، فعال‌سازی و انتشار بسته وردپرسی کجاقم (Theme + Core Plugin)',
  'kojaqom/style.css': 'شناسنامه رسمی پوسته کجاقم (نسخه ۱.۰.۰) با پشتیبانی کامل RTL و متغیرهای طراحی',
  'kojaqom/functions.php': 'تنظیمات هسته پوسته، بارگذاری استایل‌ها، فونت وزیرمتن، نقشه Leaflet و بررسی افزونه هسته',
  'kojaqom/header.php': 'سربرگ واکنش‌گرا با قرارداد سه‌بخشی نوار بالا و منوی کشویی موبایل',
  'kojaqom/footer.php': 'پاورقی سایت شامل دسته‌بندی‌ها، پیوند پنل کسب‌وکار، اطلاعات تماس و کپی‌رایت',
  'kojaqom/front-page.php': 'صفحه نخست پویا با ۱۰ بخش مرتب‌شده از تنظیمات چیدمان افزونه',
  'kojaqom/archive-kojaqom_place.php': 'صفحه اکتشاف مکان‌ها (Explore) به همراه نوار فیلتر، تعداد نتایج و صفحه‌بندی',
  'kojaqom/single-kojaqom_place.php': 'صفحه اختصاصی مکان شامل گالری، ساعات کاری، شعب، نقشه، مکان‌های نزدیک، نظرات و مودال گزارش خطا',
  'kojaqom/taxonomy-place_category.php': 'صفحه تخصصی دسته‌بندی به همراه زیردسته‌ها و فیلتر سریع محله',
  'kojaqom/taxonomy-place_neighborhood.php': 'صفحه راهنمای هر محله قم با نمایش مکان‌های ثبت‌شده محله',
  'kojaqom/archive-kojaqom_event.php': 'آرشیو رویدادها و جشنواره‌های شهری قم',
  'kojaqom/single-kojaqom_event.php': 'صفحه جزئیات رویداد شهری (تاریخ، محل برگزاری و شرایط بلیت)',
  'kojaqom/archive-kojaqom_article.php': 'آرشیو مقالات و راهنماهای شهری قم',
  'kojaqom/single-kojaqom_article.php': 'صفحه خواندن راهنمای شهری یا مقاله کجاقم',
  'kojaqom/search.php': 'صفحه نتایج جستجوی سراسری وردپرس با کارت‌های کجاقم',
  'kojaqom/page.php': 'الگوی برگه‌های عادی و برگه‌های دارای شورت‌کد کجاقم',
  'kojaqom/404.php': 'صفحه خطای ۴۰۴ اختصاصی و RTL',
  'kojaqom/index.php': 'الگوی پایه الزامی وردپرس',
  'kojaqom/assets/css/app.css': 'استایل‌شیت کامل و مستقل RTL برای تمام صفحات عمومی، کارت‌ها، نقشه و پنل اصناف',
  'kojaqom/assets/js/main.js': 'اسکریپت کلاینت برای منوی موبایل، ثبت سرنخ تماس/نقشه، نقاط نزدیک، فرم ثبت مکان و پنل اصناف',
  'kojaqom/assets/js/map.js': 'اسکریپت نقشه تعاملی Leaflet + MarkerCluster با جستجو، شعاع و موقعیت‌یابی کاربر',
  'kojaqom/template-parts/places/card.php': 'کامپوننت کارت مکان قابل استفاده مجدد در صفحه نخست، اکتشاف و دسته‌ها',
  'kojaqom/template-parts/places/filter-bar.php': 'نوار جستجو و فیلترهای چندگانه صفحه اکتشاف مکان‌ها',
  'kojaqom-core/kojaqom-core.php': 'فایل ورودی افزونه هسته کجاقم (نسخه ۱.۰.۰) همراه با ساخت خودکار برگه‌ها و جداول در فعال‌سازی',
  'kojaqom-core/readme.txt': 'فایل استاندارد شناسنامه افزونه در مخزن وردپرس',
  'kojaqom-core/uninstall.php': 'اسکریپت پاک‌سازی امن افزونه هنگام حذف کامل',
  'kojaqom-core/includes/db-schema.php': 'ساخت ۹ جدول SQL اختصاصی برای ایندکس جغرافیایی، سرنخ‌ها، شعب، ارتباطات، تیکت، وظایف و کمپین',
  'kojaqom-core/includes/roles-crm.php': 'تعریف ۸ نقش سازمانی CRM و مدیریت + نقش محدود صاحب کسب‌وکار بدون امکان ویرایش متن صفحه مکان',
  'kojaqom-core/includes/cpt-and-taxonomies.php': 'ثبت ۳ CPT (مکان، رویداد، مقاله)، ۳ تاکسونومی و فیلتر پویا در آرشیو اکتشاف',
  'kojaqom-core/includes/metaboxes.php': 'متاباکس‌های اطلاعات اختصاصی مکان و رویداد با Nonce و همگام‌سازی خودکار جدول مختصات',
  'kojaqom-core/includes/owner-reviews.php': 'نمایش نظرات کاربران و پاسخ رسمی مالک با برچسب «پاسخ توسط مالک کسب و کار»',
  'kojaqom-core/includes/rest-api.php': 'نقاط انتهایی REST API امن برای جستجو، مکان‌های نزدیک، ثبت مکان، گزارش خطا، CRM، شعب و پاسخ نظرات',
  'kojaqom-core/includes/crm-automation.php': 'کرون‌جاب روزانه (WP-Cron) بررسی انقضای جایگاه‌های VIP و ارسال وب‌هوک CRM',
  'kojaqom-core/includes/seed-demo-data.php': 'نصب‌کننده تک‌کلیکی داده‌های نمونه شهر قم برای راه‌اندازی سریع سایت',
  'kojaqom-core/includes/shortcodes.php': 'شورت‌کدهای [kojaqom_map]، [kojaqom_submit_place]، [kojaqom_business_portal]، [kojaqom_offers] و [kojaqom_advertising]',
  'kojaqom-core/includes/admin-crm-pages.php': 'صفحات پیشخوان وردپرس برای داشبورد CRM، سرنخ‌ها، تیکت‌ها، تنظیمات کل و نصب داده‌های نمونه',
};

function detectLanguage(filePath: string): WordPressTemplateFile['language'] {
  if (filePath.endsWith('.css')) return 'css';
  if (filePath.endsWith('.js')) return 'js';
  if (filePath.endsWith('.json')) return 'json';
  if (filePath.endsWith('.txt')) return 'txt';
  return 'php';
}

export const WORDPRESS_FILES: WordPressTemplateFile[] = Object.entries(rawModules)
  .map(([fullPath, content]) => {
    const rel = fullPath.replace(/^\/wordpress-release\//, '');
    const isTheme = rel.startsWith('kojaqom/');
    const isPlugin = rel.startsWith('kojaqom-core/');
    const pkg: WordPressTemplateFile['package'] = isTheme
      ? 'theme'
      : isPlugin
      ? 'plugin'
      : 'docs';

    const wpPath = isTheme
      ? `wp-content/themes/${rel}`
      : isPlugin
      ? `wp-content/plugins/${rel}`
      : rel;

    const title = isTheme
      ? rel.replace(/^kojaqom\//, '')
      : isPlugin
      ? rel.replace(/^kojaqom-core\//, '')
      : rel;

    return {
      id: rel.replace(/[^a-zA-Z0-9]+/g, '-'),
      package: pkg,
      path: wpPath,
      zipPath: rel,
      title,
      description: FILE_DESCRIPTIONS[rel] || `فایل انتشار وردپرس (${rel})`,
      language: detectLanguage(rel),
      content,
    };
  })
  .sort((a, b) => {
    const order = { docs: 0, theme: 1, plugin: 2 };
    if (order[a.package] !== order[b.package]) {
      return order[a.package] - order[b.package];
    }
    return a.path.localeCompare(b.path);
  });
