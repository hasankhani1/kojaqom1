import { seedCityLifeData } from './cityLife.ts';
import { db, DEFAULT_ENTITLEMENTS, DEFAULT_SITE_SETTINGS, initSchema, setSetting } from './db.ts';
import { seedFieldRegistryAndOrganizations } from './fieldRegistry.ts';
import { seedKnowledgeLayerData } from './knowledge.ts';

const STANDARD_HOURS = JSON.stringify({
  saturday: { open: '09:00', close: '22:30', closed: false },
  sunday: { open: '09:00', close: '22:30', closed: false },
  monday: { open: '09:00', close: '22:30', closed: false },
  tuesday: { open: '09:00', close: '22:30', closed: false },
  wednesday: { open: '09:00', close: '22:30', closed: false },
  thursday: { open: '09:00', close: '23:30', closed: false },
  friday: { open: '10:00', close: '23:30', closed: false },
});

const CAFE_HOURS = JSON.stringify({
  saturday: { open: '08:30', close: '23:30', closed: false },
  sunday: { open: '08:30', close: '23:30', closed: false },
  monday: { open: '08:30', close: '23:30', closed: false },
  tuesday: { open: '08:30', close: '23:30', closed: false },
  wednesday: { open: '08:30', close: '23:30', closed: false },
  thursday: { open: '08:30', close: '23:59', closed: false },
  friday: { open: '10:00', close: '23:59', closed: false },
});

const ONLINE_HOURS = JSON.stringify({
  saturday: { open: '09:00', close: '21:00', closed: false },
  sunday: { open: '09:00', close: '21:00', closed: false },
  monday: { open: '09:00', close: '21:00', closed: false },
  tuesday: { open: '09:00', close: '21:00', closed: false },
  wednesday: { open: '09:00', close: '21:00', closed: false },
  thursday: { open: '09:00', close: '18:00', closed: false },
  friday: { open: '10:00', close: '14:00', closed: false },
});

export function seedIfEmpty(): void {
  initSchema();

  const catCount = (db.prepare('SELECT COUNT(*) AS cnt FROM categories').get() as { cnt: number }).cnt;
  if (catCount > 0) return;

  setSetting('site_settings', DEFAULT_SITE_SETTINGS);
  setSetting('entitlements', DEFAULT_ENTITLEMENTS);

  const insertCat = db.prepare('INSERT INTO categories (slug, name, sort_order) VALUES (?, ?, ?)');
  const cats = [
    ['cafe-restaurant', 'رستوران و کافه', 1],
    ['sohan-souvenir', 'سوهان و سوغات قم', 2],
    ['shopping-bazaar', 'مراکز خرید و بازار', 3],
    ['tourism-heritage', 'جاذبه‌های تاریخی و گردشگری', 4],
    ['hotel-stay', 'هتل و اقامتگاه', 5],
    ['health-clinic', 'خدمات درمانی و سلامت', 6],
    ['online-shop', 'فروشگاه اینترنتی و آنلاین', 7],
    ['digital-services', 'خدمات دیجیتال و آموزشی', 8],
  ] as const;
  for (const [slug, name, order] of cats) {
    insertCat.run(slug, name, order);
  }

  const insertHood = db.prepare('INSERT INTO neighborhoods (slug, name, lat, lng) VALUES (?, ?, ?, ?)');
  const hoods = [
    ['safaeieh', 'صفائیه', 34.6368, 50.8702],
    ['salarieh', 'سالاریه', 34.6095, 50.8588],
    ['zanbilabad', 'زنبیل‌آباد', 34.6144, 50.8495],
    ['bolvar-amin', 'بلوار امین', 34.6215, 50.8618],
    ['bazaar-qadim', 'بازار قدیم قم', 34.6458, 50.8812],
    ['bajak', 'باجک', 34.6512, 50.8925],
    ['dorshahr', 'دورشهر', 34.6328, 50.8648],
    ['pardisan', 'پردیسان', 34.5655, 50.8152],
    ['eram', 'خیابان ارم', 34.6416, 50.8789],
  ] as const;
  for (const [slug, name, lat, lng] of hoods) {
    insertHood.run(slug, name, lat, lng);
  }

  const getCatId = (slug: string): number =>
    (db.prepare('SELECT id FROM categories WHERE slug = ?').get(slug) as { id: number }).id;
  const getHoodId = (slug: string): number =>
    (db.prepare('SELECT id FROM neighborhoods WHERE slug = ?').get(slug) as { id: number }).id;

  // Create sample verified brand owners (unlinked to users until claimed or linked by admin)
  const insertOwner = db.prepare(`
    INSERT INTO owners (name, brand_name, phone, email, verified, portal_active, is_blocked)
    VALUES (?, ?, ?, ?, ?, 1, 0)
  `);
  const o1 = Number(insertOwner.run('حسین رضایی', 'گروه کافه‌های صفائیه', '09123510011', 'cafe@kojaqom.ir', 1).lastInsertRowid);
  const o2 = Number(insertOwner.run('محمدجواد کریمی', 'سوهان سرای اصیل تیمچه', '09123510022', 'sohan@kojaqom.ir', 1).lastInsertRowid);
  const o3 = Number(insertOwner.run('زهرا موسوی', 'گالری آنلاین مهر قم', '09123510033', 'mehr-online@kojaqom.ir', 1).lastInsertRowid);

  const future30 = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  const offerExp14 = new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10);
  const offerExp21 = new Date(Date.now() + 21 * 86400 * 1000).toISOString().slice(0, 10);

  const insertPlace = db.prepare(`
    INSERT INTO places (
      slug, title, excerpt, description, place_type, category_id, neighborhood_id, owner_id,
      address, phone, website, instagram, telegram, whatsapp, eitaa, delivery_scope,
      has_physical_address, lat, lng, price_level, working_hours_json, amenities_json,
      cover_image, gallery_json, rating, reviews_count, status, visibility_status,
      is_featured, is_promoted, plan_type, promotion_expires_at, blue_tick, gold_tick,
      views_count, phone_clicks, map_clicks, social_clicks, bookmarks_count
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, 'publish', 'public',
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
  `);

  const p1 = Number(
    insertPlace.run(
      'cafe-bagh-safaeieh',
      'کافه رستوران باغ صفائیه',
      'فضای دنج با معماری سنتی، قهوه تخصصی و منوی صبحانه و غذای ایرانی در قلب صفائیه قم.',
      'کافه رستوران باغ صفائیه با حیاط مرکزی، آب‌نما و سالن سرپوشیده، یکی از محبوب‌ترین پاتوق‌های خانوادگی و دوستانه در محله صفائیه قم است. منوی متنوع شامل قهوه دمی، کیک‌های روزانه، صبحانه کامل و غذاهای اصیل ایرانی با مواد اولیه تازه ارائه می‌شود.',
      'business',
      getCatId('cafe-restaurant'),
      getHoodId('safaeieh'),
      o1,
      'قم، صفائیه، کوچه ۲۴، پلاک ۱۸',
      '025-37742110',
      'https://kojaqom.ir',
      'bagh_safaeieh_cafe',
      'bagh_safaeieh',
      '09123510011',
      'bagh_safaeieh',
      '',
      1,
      34.6368,
      50.8702,
      'upscale',
      CAFE_HOURS,
      JSON.stringify(['وای‌فای رایگان', 'فضای باز', 'پارکینگ اختصاصی', 'مناسب خانواده', 'رزرو تلفنی']),
      '/assets/images/place_cafe_restaurant_1794248981879.jpg',
      JSON.stringify(['/assets/images/place_cafe_restaurant_1794248981879.jpg', '/assets/images/hero_qom_skyline_1794248980296.jpg']),
      4.8,
      2,
      1,
      1,
      'vip',
      future30,
      1,
      1,
      1420,
      184,
      265,
      98,
      74
    ).lastInsertRowid
  );

  const p2 = Number(
    insertPlace.run(
      'timcheh-bozorg-qom',
      'تیمچه بزرگ بازار تاریخی قم',
      'شاهکار معماری دوره قاجار با سقف‌های ضربی بلند و حجره‌های فرش دستباف و صنایع دستی.',
      'تیمچه بزرگ قم در قلب بازار کهنه یکی از باشکوه‌ترین بناهای تجاری تاریخی ایران است که توسط استاد حسن قمی ساخته شده است. این مجموعه امروز مرکز عرضه فرش ابریشم قم، صنایع دستی اصیل و گردشگری معماری ایرانی است.',
      'landmark',
      getCatId('tourism-heritage'),
      getHoodId('bazaar-qadim'),
      null,
      'قم، خیابان انقلاب، بازار کهنه، راسته تیمچه بزرگ',
      '025-37721400',
      '',
      '',
      '',
      '',
      '',
      '',
      1,
      34.6458,
      50.8812,
      'economic',
      STANDARD_HOURS,
      JSON.stringify(['اثر ثبت ملی', 'عکاسی آزاد', 'دسترسی به بازار سنتی']),
      '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      JSON.stringify(['/assets/images/place_timcheh_bazaar_1794248980212.jpg']),
      4.9,
      1,
      1,
      0,
      'free',
      null,
      1,
      0,
      2150,
      42,
      490,
      15,
      128
    ).lastInsertRowid
  );

  const p3 = Number(
    insertPlace.run(
      'sohan-asil-timcheh',
      'سوهان سرای اصیل تیمچه (شعبه مرکزی)',
      'پخت روزانه سوهان کره حیوانی، سوهان لقمه، گزی و پشمک زعفرانی با بسته‌بندی هدیه.',
      'سوهان سرای اصیل تیمچه با بیش از سه دهه سابقه پخت سنتی با جوانه گندم تازه، کره حیوانی مرغوب و زعفران قائنات، تمامی سفارش‌ها را به صورت پخت همان روز در شعب خیابان ارم و بلوار امین عرضه می‌کند.',
      'business',
      getCatId('sohan-souvenir'),
      getHoodId('eram'),
      o2,
      'قم، خیابان ارم، نرسیده به میدان شهدا، پلاک ۴۲',
      '025-37705588',
      'https://kojaqom.ir',
      'sohan_asil_qom',
      'sohan_asil_qom',
      '09123510022',
      'sohan_asil_qom',
      '',
      1,
      34.6419,
      50.8781,
      'moderate',
      STANDARD_HOURS,
      JSON.stringify(['پخت روزانه', 'ارسال به سراسر کشور', 'بسته‌بندی صادراتی', 'تست رایگان']),
      '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      JSON.stringify(['/assets/images/place_timcheh_bazaar_1794248980212.jpg', '/assets/images/place_shopping_mall_1794248982201.jpg']),
      4.7,
      1,
      1,
      1,
      'vip',
      future30,
      1,
      1,
      1890,
      310,
      210,
      145,
      96
    ).lastInsertRowid
  );

  const p4 = Number(
    insertPlace.run(
      'salarieh-shopping-gallery',
      'مجتمع تجاری و خرید سالاریه مال',
      'مرکز خرید مدرن با بیش از ۱۲۰ واحد پوشاک، عطر، فودکورت و پارکینگ طبقاتی در سالاریه.',
      'مجتمع تجاری سالاریه مال با طراحی مدرن، دسترسی آسان از بلوار امین و سالاریه و تنوع برندهای پوشاک، کیف و کفش، طلا و جواهر و فضای فودکورت خانوادگی یکی از پرترددترین مراکز خرید قم است.',
      'business',
      getCatId('shopping-bazaar'),
      getHoodId('salarieh'),
      null,
      'قم، سالاریه، میدان میثم، بلوار بوعلی',
      '025-32934400',
      '',
      'salarieh_mall',
      '',
      '',
      'salarieh_mall',
      '',
      1,
      34.6098,
      50.8582,
      'upscale',
      STANDARD_HOURS,
      JSON.stringify(['پارکینگ طبقاتی', 'فودکورت', 'دسترسی ویلچر', 'کافی‌شاپ']),
      '/assets/images/place_shopping_mall_1794248982201.jpg',
      JSON.stringify(['/assets/images/place_shopping_mall_1794248982201.jpg']),
      4.5,
      0,
      1,
      1,
      'featured',
      future30,
      1,
      0,
      980,
      64,
      195,
      38,
      51
    ).lastInsertRowid
  );

  const p5 = Number(
    insertPlace.run(
      'maranjab-desert-camp-qom',
      'اقامتگاه و رصدگاه کویر مرنجاب و دریاچه نمک قم',
      'تورهای کویرنوردی، شب‌نشینی آرام و رصد آسمان پرستاره در حاشیه دریاچه نمک قم.',
      'مجموعه گردشگری و رصدگاه کویر قم تجربه‌ای ایمن و استاندارد از طبیعت‌گردی کویری، رصد ستارگان با تلسکوپ و پذیرایی سنتی برای خانواده‌ها و علاقه‌مندان به نجوم فراهم می‌کند.',
      'landmark',
      getCatId('tourism-heritage'),
      getHoodId('bajak'),
      null,
      'قم، جاده کوه سفید به سمت دریاچه نمک، کیلومتر ۱۸',
      '025-36619900',
      '',
      'qom_desert_tour',
      'qom_desert_tour',
      '',
      '',
      '',
      1,
      34.6592,
      50.9154,
      'moderate',
      STANDARD_HOURS,
      JSON.stringify(['راهنمای محلی', 'تلسکوپ رصد', 'چای آتشی', 'پارکینگ']),
      '/assets/images/place_desert_attraction_1794248981691.jpg',
      JSON.stringify(['/assets/images/place_desert_attraction_1794248981691.jpg', '/assets/images/event_astronomy_desert_1795948309892.jpg']),
      4.9,
      1,
      1,
      0,
      'free',
      null,
      0,
      0,
      1340,
      112,
      315,
      67,
      103
    ).lastInsertRowid
  );

  const p6 = Number(
    insertPlace.run(
      'hotel-sun-amin-qom',
      'هتل آپارتمان خورشید بلوار امین',
      'اقامت آرام با اتاق‌های نوساز، صبحانه بوفه و دسترسی سریع به حرم مطهر و مراکز خرید.',
      'هتل آپارتمان خورشید در یکی از آرام‌ترین معابر بلوار امین قم واقع شده و با سوئیت‌های یک و دوخوابه، اینترنت پرسرعت و ترانسفر شهری آماده میزبانی از مسافران و زائران است.',
      'service',
      getCatId('hotel-stay'),
      getHoodId('bolvar-amin'),
      null,
      'قم، بلوار امین، کوچه ۱۲، پلاک ۵',
      '025-32918800',
      '',
      'khorshid_hotel_qom',
      '',
      '09123519900',
      '',
      '',
      1,
      34.6219,
      50.8615,
      'upscale',
      STANDARD_HOURS,
      JSON.stringify(['پذیرش ۲۴ ساعته', 'صبحانه رایگان', 'پارکینگ مسقف', 'وای‌فای پرسرعت']),
      '/assets/images/hero_qom_skyline_1794248980296.jpg',
      JSON.stringify(['/assets/images/hero_qom_skyline_1794248980296.jpg']),
      4.6,
      0,
      0,
      1,
      'featured',
      future30,
      1,
      0,
      740,
      128,
      142,
      29,
      44
    ).lastInsertRowid
  );

  const p7 = Number(
    insertPlace.run(
      'clinic-salamat-zanbilabad',
      'کلینیک تخصصی دندانپزشکی و سلامت زنبیل‌آباد',
      'ارائه خدمات دندانپزشکی زیبایی، اطفال و ایمپلنت با نوبت‌دهی آنلاین و تعرفه شفاف.',
      'کلینیک تخصصی سلامت در بلوار صدوقی (زنبیل‌آباد) با حضور پزشکان مجرب، تجهیزات دیجیتال تصویربرداری و استریلیزاسیون پیشرفته آماده خدمت‌رسانی همه‌روزه به شهروندان قمی است.',
      'service',
      getCatId('health-clinic'),
      getHoodId('zanbilabad'),
      null,
      'قم، زنبیل‌آباد، بلوار صدوقی، نبش کوچه ۳۱',
      '025-32927766',
      '',
      'salamat_clinic_qom',
      '',
      '09123517766',
      'salamat_clinic_qom',
      '',
      1,
      34.6144,
      50.8495,
      'moderate',
      STANDARD_HOURS,
      JSON.stringify(['نوبت‌دهی آنلاین', 'طرف قرارداد بیمه‌ها', 'بخش اطفال']),
      '/assets/images/place_shopping_mall_1794248982201.jpg',
      JSON.stringify([]),
      4.7,
      0,
      0,
      0,
      'free',
      null,
      1,
      0,
      610,
      154,
      88,
      22,
      31
    ).lastInsertRowid
  );

  const p8 = Number(
    insertPlace.run(
      'kebab-sonati-dorshahr',
      'رستوران و چلوکباب سنتی گلشن دورشهر',
      'کباب کوبیده گوسفندی، جوجه زعفرانی و خورشت‌های خانگی با ارسال سریع در قم.',
      'رستوران گلشن دورشهر با سالن خانوادگی و آشپزخانه شفاف، از رستوران‌های باسابقه قم در طبخ کباب‌های زغالی و غذاهای مجلسی است.',
      'business',
      getCatId('cafe-restaurant'),
      getHoodId('dorshahr'),
      o1,
      'قم، خیابان دورشهر، بین کوچه ۱۴ و ۱۶',
      '025-37835050',
      '',
      'golshan_qom_food',
      '',
      '09123515050',
      'golshan_qom',
      '',
      1,
      34.6328,
      50.8648,
      'moderate',
      STANDARD_HOURS,
      JSON.stringify(['سالن خانوادگی', 'پیک درون‌شهری', 'سفارش مجالس']),
      '/assets/images/place_cafe_restaurant_1794248981879.jpg',
      JSON.stringify(['/assets/images/place_cafe_restaurant_1794248981879.jpg']),
      4.6,
      0,
      0,
      0,
      'free',
      null,
      0,
      0,
      520,
      96,
      74,
      19,
      28
    ).lastInsertRowid
  );

  // 4 Authentic Online Businesses of Qom
  const p9 = Number(
    insertPlace.run(
      'online-mehr-gallery-qom',
      'گالری آنلاین مهر قم (پوشاک و شال دست‌دوز)',
      'فروشگاه اینترنتی مانتو، شال و اکسسوری دوخت کارگاه‌های خانگی قم با ارسال فوری.',
      'گالری آنلاین مهر قم با تکیه بر هنر دوزندگان قمی، کالکشن‌های فصلی پوشاک باکیفیت و ضمانت تعویض سایز را در همان روز با پیک به سراسر قم و با پست پیشتاز به سراسر ایران ارسال می‌کند.',
      'online_business',
      getCatId('online-shop'),
      getHoodId('salarieh'),
      o3,
      'ارسال از کارگاه مرکزی سالاریه قم',
      '09123510033',
      'https://mehr-qom.example.ir',
      'mehr_gallery_qom',
      'mehr_gallery_qom',
      '09123510033',
      'mehr_gallery_qom',
      'qom_and_iran',
      0,
      34.6095,
      50.8588,
      'moderate',
      ONLINE_HOURS,
      JSON.stringify(['پرداخت امن', 'ارسال ۲ ساعته در قم', 'ضمانت تعویض ۷ روزه']),
      '/assets/images/place_shopping_mall_1794248982201.jpg',
      JSON.stringify(['/assets/images/place_shopping_mall_1794248982201.jpg']),
      4.9,
      1,
      1,
      1,
      'vip',
      future30,
      1,
      1,
      1210,
      89,
      0,
      340,
      88
    ).lastInsertRowid
  );

  const p10 = Number(
    insertPlace.run(
      'online-sohan-express-qom',
      'فروشگاه آنلاین سوهان اکسپرس قم',
      'سفارش اینترنتی سوهان داغ روزانه و ارسال هدیه با کارت تبریک به قم و تمام شهرها.',
      'سوهان اکسپرس قم محصولات تازه کارگاه‌های معتبر قم را بدون واسطه، با تاریخ تولید همان روز و بسته‌بندی ضدضربه در کوتاه‌ترین زمان به دست مشتریان در قم و سراسر ایران می‌رساند.',
      'online_business',
      getCatId('sohan-souvenir'),
      getHoodId('eram'),
      o2,
      '',
      '09123514411',
      'https://sohan-express.example.ir',
      'sohan_express_qom',
      'sohan_express_qom',
      '09123514411',
      'sohan_express_qom',
      'qom_and_iran',
      0,
      34.6416,
      50.8789,
      'economic',
      ONLINE_HOURS,
      JSON.stringify(['پخت روز', 'ارسال رایگان بالای ۵۰۰ هزار تومان', 'سفارش سازمانی']),
      '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
      JSON.stringify([]),
      4.8,
      0,
      1,
      1,
      'featured',
      future30,
      1,
      0,
      890,
      72,
      0,
      265,
      64
    ).lastInsertRowid
  );

  const p11 = Number(
    insertPlace.run(
      'online-qom-tech-studio',
      'استودیو دیجیتال و طراحی سایت قُم‌وب',
      'طراحی فروشگاه اینترنتی، سئو محلی و عکاسی صنعتی ویژه کسب‌وکارهای استان قم.',
      'تیم تخصصی قُم‌وب خدمات غیرحضوری طراحی وب، بهینه‌سازی موتورهای جستجو و مشاوره فروش آنلاین را به برندهای محلی و ملی ارائه می‌دهد.',
      'online_business',
      getCatId('digital-services'),
      getHoodId('pardisan'),
      null,
      '',
      '09123518822',
      'https://qomweb.example.ir',
      'qomweb_studio',
      'qomweb_studio',
      '09123518822',
      'qomweb_studio',
      'digital_service',
      0,
      34.5655,
      50.8152,
      'upscale',
      ONLINE_HOURS,
      JSON.stringify(['قرارداد رسمی', 'پشتیبانی یک‌ساله', 'مشاوره رایگان']),
      '/assets/images/hero_qom_skyline_1794248980296.jpg',
      JSON.stringify([]),
      4.7,
      0,
      0,
      0,
      'free',
      null,
      1,
      0,
      460,
      38,
      0,
      132,
      27
    ).lastInsertRowid
  );

  const p12 = Number(
    insertPlace.run(
      'online-organic-fruit-qom',
      'سبد ارگانیک و نان محلی قم‌فرش',
      'ارسال روزانه میوه دست‌چین، سبزیجات تازه و نان محلی در محدوده شهر قم.',
      'قم‌فرش هر صبح محصولات تازه مزارع اطراف قم و نانوایی‌های سنتی را با بسته‌بندی بهداشتی و زمان‌بندی دقیق درب منزل شما در سراسر مناطق هشت‌گانه قم تحویل می‌دهد.',
      'online_business',
      getCatId('online-shop'),
      getHoodId('zanbilabad'),
      o3,
      '',
      '09123516655',
      '',
      'qomfresh_market',
      'qomfresh_market',
      '09123516655',
      'qomfresh_market',
      'qom_only',
      0,
      34.6144,
      50.8495,
      'economic',
      ONLINE_HOURS,
      JSON.stringify(['تحویل صبحگاهی', 'تضمین تازگی', 'پرداخت در محل قم']),
      '/assets/images/place_cafe_restaurant_1794248981879.jpg',
      JSON.stringify([]),
      4.6,
      0,
      0,
      0,
      'free',
      null,
      0,
      0,
      530,
      45,
      0,
      148,
      35
    ).lastInsertRowid
  );

  // Seed 14 days of daily analytics for top places
  const insertStat = db.prepare(`
    INSERT INTO place_daily_stats (place_id, stat_date, views, phone_clicks, map_clicks, social_clicks)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  for (const pid of [p1, p3, p9, p10]) {
    for (let d = 13; d >= 0; d--) {
      const dt = new Date(Date.now() - d * 86400 * 1000).toISOString().slice(0, 10);
      const base = pid === p1 ? 58 : pid === p3 ? 72 : 44;
      const views = base + ((d * 13 + pid * 7) % 35);
      insertStat.run(pid, dt, views, Math.floor(views * 0.14), Math.floor(views * 0.19), Math.floor(views * 0.12));
    }
  }

  // Branches
  const insertBranch = db.prepare(`
    INSERT INTO branches (owner_id, place_id, title, address, phone, neighborhood, lat, lng, is_primary, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
  `);
  insertBranch.run(o2, p3, 'شعبه مرکزی خیابان ارم', 'قم، خیابان ارم، نرسیده به میدان شهدا، پلاک ۴۲', '025-37705588', 'خیابان ارم', 34.6419, 50.8781, 1);
  insertBranch.run(o2, p3, 'شعبه ۲ — بلوار امین', 'قم، بلوار امین، نبش کوچه ۱۶', '025-32904411', 'بلوار امین', 34.6224, 50.8611, 0);
  insertBranch.run(o1, p1, 'شعبه صفائیه (اصلی)', 'قم، صفائیه، کوچه ۲۴، پلاک ۱۸', '025-37742110', 'صفائیه', 34.6368, 50.8702, 1);

  // Timed Offers
  const insertOffer = db.prepare(`
    INSERT INTO offers (owner_id, place_id, title, discount_label, coupon_code, offer_scope, description, expires_at, status, usage_clicks)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
  `);
  insertOffer.run(o1, p1, 'تخفیف صبحانه ویژه روزهای میانی هفته', '۲۰٪ تخفیف', 'SAFA20', 'in_person', 'معتبر برای سفارش‌های صبحانه از شنبه تا چهارشنبه ساعت ۸:۳۰ تا ۱۱:۳۰.', offerExp14, 42);
  insertOffer.run(o2, p3, 'ارسال رایگان + تخفیف خرید جعبه هدیه سوهان', '۱۵٪ تخفیف', 'SOHAN15', 'both', 'قابل استفاده در خرید حضوری شعبه ارم و سفارش اینترنتی بالای ۴۰۰ هزار تومان.', offerExp21, 67);
  insertOffer.run(o3, p9, 'کد تخفیف اولین سفارش آنلاین کالکشن فصل', '۱۵۰ هزار تومان', 'MEHR150', 'online', 'ویژه سفارش اول از فروشگاه آنلاین مهر قم با ارسال فوری درون‌شهری.', offerExp14, 53);

  // Authentic Reviews
  const insertReview = db.prepare(`
    INSERT INTO reviews (place_id, author_name, rating, body, owner_reply, owner_replied_at, status)
    VALUES (?, ?, ?, ?, ?, ?, 'approved')
  `);
  insertReview.run(p1, 'مهدی حسینی', 5, 'فضای حیاط فوق‌العاده آرام و دلنشین بود. قهوه دمی و کیک هویج واقعاً باکیفیت سرو شد.', 'سپاس از نگاه پرمهر شما جناب حسینی؛ همیشه منتظر دیدار مجددتان در باغ صفائیه هستیم.', new Date().toISOString());
  insertReview.run(p1, 'سارا احمدی', 5, 'برخورد پرسنل بسیار حرفه‌ای و محترمانه بود. برای قرارهای خانوادگی در صفائیه پیشنهاد می‌کنم.', '', null);
  insertReview.run(p2, 'امیررضا نوری', 5, 'معماری طاق‌های تیمچه بزرگ حیرت‌انگیز است. حتماً صبح زود برای عکاسی و بازدید سر بزنید.', '', null);
  insertReview.run(p3, 'فاطمه جلالی', 5, 'سوهان کره حیوانی تازه پخت شده بود و بسته‌بندی بسیار تمیزی برای سوغات داشت.', 'ممنون از اعتماد شما خانم جلالی؛ تمام پخت‌های ما روزانه و با مواد اولیه درجه یک است.', new Date().toISOString());
  insertReview.run(p5, 'رضا کاظمی', 5, 'شب رصد ستارگان در حاشیه کویر قم یکی از بهترین تجربه‌های سفر ما بود.', '', null);
  insertReview.run(p9, 'نرگس طاهری', 5, 'سفارش من کمتر از دو ساعت در سالاریه به دستم رسید و کیفیت دوخت دقیقاً مطابق عکس‌ها بود.', 'خوشحالیم که از خریدتان رضایت داشتید؛ منتظر سفارش‌های بعدی شما هستیم.', new Date().toISOString());

  // Curated Collections
  const insertCol = db.prepare(`
    INSERT INTO collections (slug, title, subtitle, description, cover_image, place_ids_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertCol.run(
    'best-cafes-safaeieh',
    'بهترین کافه‌ها و رستوران‌های صفائیه و دورشهر',
    'انتخاب سردبیر برای قرارهای دوستانه و خانوادگی',
    'مجموعه‌ای گزیده از کافه‌ها و رستوران‌های باکیفیت و محبوب شهروندان قمی با امتیاز بالا و فضای استاندارد.',
    '/assets/images/place_cafe_restaurant_1794248981879.jpg',
    JSON.stringify([p1, p8])
  );
  insertCol.run(
    'qom-sohan-heritage-guide',
    'راهنمای کامل خرید سوهان اصل و گشت بازار قدیم',
    'از تیمچه تاریخی تا پخت روزانه سوهان کره حیوانی',
    'اگر مسافر یا زائر قم هستید، این مسیر نیم‌روزه بهترین ترکیب از معماری تاریخی بازار قدیم و خرید سوغات اصیل قم است.',
    '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
    JSON.stringify([p2, p3, p10])
  );
  insertCol.run(
    'trusted-qom-online-stores',
    'برترین کسب‌وکارها و فروشگاه‌های آنلاین معتبر قم',
    'خرید امن با ارسال سریع درون‌شهری و سراسری',
    'فهرستی از پیج‌ها و فروشگاه‌های اینترنتی تاییدشده شهر قم در حوزه پوشاک، سوغات، محصولات تازه و خدمات دیجیتال.',
    '/assets/images/place_shopping_mall_1794248982201.jpg',
    JSON.stringify([p9, p10, p11, p12])
  );

  // Events
  const insertEvent = db.prepare(`
    INSERT INTO events (slug, title, excerpt, description, event_date, location, cover_image, status, lat, lng)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertEvent.run(
    'qom-handicrafts-festival',
    'جشنواره صنایع دستی و سوغات اصیل قم',
    'نمایشگاه زنده فرش ابریشم، منبت‌کاری، خرمهره و کارگاه پخت سنتی سوهان.',
    'این رویداد فرهنگی با حضور بیش از ۶۰ هنرمند و استادکار استان قم در محل سرای تاریخی و نمایشگاه دائمی برگزار می‌شود و بازدید برای عموم خانواده‌ها رایگان است.',
    new Date(Date.now() + 7 * 86400 * 1000).toISOString().slice(0, 10),
    'قم، بوستان علوی، سالن نمایشگاه‌های فرهنگی',
    '/assets/images/event_cultural_festival_1795948309558.jpg',
    'upcoming',
    34.6285,
    50.8511
  );
  insertEvent.run(
    'desert-astronomy-night-qom',
    'شب رصد نجومی و عکاسی آسمان در کویر قم',
    'رصد سیارات با تلسکوپ‌های حرفه‌ای همراه با کارشناسان نجوم استان قم.',
    'برنامه ویژه علاقه‌مندان به نجوم و طبیعت‌گردی در حاشیه کویر و دریاچه نمک قم شامل کارگاه شناخت صورت‌های فلکی و پذیرایی سنتی.',
    new Date(Date.now() + 12 * 86400 * 1000).toISOString().slice(0, 10),
    'قم، رصدگاه کویر جاده کوه سفید',
    '/assets/images/event_astronomy_desert_1795948309892.jpg',
    'upcoming',
    34.6592,
    50.9154
  );

  // Articles
  const insertArticle = db.prepare(`
    INSERT INTO articles (slug, title, excerpt, body, category_label, cover_image, read_minutes, related_place_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertArticle.run(
    'guide-to-historic-timcheh-qom',
    'گشتی در تیمچه بزرگ قم؛ جواهر معماری بازار کهنه',
    'آشنایی با تاریخچه ساخت، گره‌چینی سقف و بهترین زمان بازدید از تیمچه بزرگ قم.',
    'تیمچه بزرگ قم در سده سیزدهم هجری به دست معمار نامدار استاد حسن قمی بنا شد. نورگیرهای هندسی سقف این بنا در طول روز بازی نور چشم‌نوازی روی فرش‌های ابریشم قم ایجاد می‌کنند. بهترین زمان بازدید ساعت ۹ تا ۱۱ صبح است که هم بازار پررونق است و هم زاویه تابش نور برای عکاسی ایده‌آل است.',
    'گردشگری و تاریخ',
    '/assets/images/place_timcheh_bazaar_1794248980212.jpg',
    4,
    p2
  );
  insertArticle.run(
    'how-to-choose-authentic-qom-sohan',
    'چگونه سوهان اصل و تازه قم را تشخیص دهیم؟',
    '۵ نشانه کلیدی از عطر زعفران، بافت ترد و نوع کره برای خرید مطمئن سوهان.',
    'سوهان باکیفیت قم باید بافتی ترد داشته باشد که به دندان نچسبد، رنگ آن کهربایی یکنواخت باشد و عطر طبیعی هل و زعفران و کره حیوانی بدهد. خرید از مراکز دارای پخت روزانه و تیک تایید در کجاقم تضمین‌کننده تازگی محصول است.',
    'راهنمای خرید',
    '/assets/images/place_cafe_restaurant_1794248981879.jpg',
    3,
    p3
  );
  insertArticle.run(
    'rise-of-online-businesses-in-qom',
    'رشد کسب‌وکارهای آنلاین قم و نکات خرید امن محلی',
    'چرا خرید از فروشگاه‌های آنلاین تاییدشده شهر قم سریع‌تر و مطمئن‌تر است؟',
    'در سال‌های اخیر صدها فروشگاه آنلاین پوشاک، سوغات و خدمات تخصصی در شهر قم شکل گرفته‌اند که مزیت تحویل چندساعته در شهر را دارند. استفاده از دایرکتوری آنلاین کجاقم و بررسی تیک آبی و نظرات شهروندان، ریسک خرید غیرحضوری را به حداقل می‌رساند.',
    'کسب‌وکار آنلاین',
    '/assets/images/place_shopping_mall_1794248982201.jpg',
    5,
    p9
  );

  // Backfill Field Registry kinds, Knowledge Layer, and City Life routes/events/collections on newly seeded places
  seedFieldRegistryAndOrganizations(db);
  seedKnowledgeLayerData(db);
  seedCityLifeData(db);
}
