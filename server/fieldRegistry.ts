import crypto from 'node:crypto';
import type Database from 'better-sqlite3';

export type ContentLayer = 'knowledge' | 'commercial';
export type FieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'select' | 'multiselect' | 'json';

export interface FieldOption {
  value: string;
  label_fa: string;
  label_ar?: string;
  label_en?: string;
}

export interface PlaceKindRow {
  id: number;
  code: string;
  layer: ContentLayer;
  title_fa: string;
  title_ar: string;
  title_en: string;
  icon: string;
  color: string;
  allow_commercial_ads: boolean;
  strict_moderation: boolean;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlaceSubkindRow {
  id: number;
  kind_id: number;
  code: string;
  title_fa: string;
  title_ar: string;
  title_en: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface FieldDefinitionRow {
  id: number;
  kind_id: number;
  field_key: string;
  label_fa: string;
  label_ar: string;
  label_en: string;
  field_type: FieldType;
  options: FieldOption[];
  is_required: boolean;
  is_filterable: boolean;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PlaceKindBundle extends PlaceKindRow {
  subkinds: PlaceSubkindRow[];
  fields: FieldDefinitionRow[];
}

interface SeedKindSpec {
  code: string;
  layer: ContentLayer;
  title_fa: string;
  title_ar: string;
  title_en: string;
  icon: string;
  color: string;
  allow_commercial_ads: number;
  strict_moderation: number;
  sort_order: number;
  subkinds: Array<{ code: string; title_fa: string; title_ar: string; title_en: string }>;
  fields: Array<{
    field_key: string;
    label_fa: string;
    label_ar: string;
    label_en: string;
    field_type: FieldType;
    options?: FieldOption[];
    is_required?: boolean;
    is_filterable?: boolean;
  }>;
}

const DEFAULT_PLACE_KINDS: SeedKindSpec[] = [
  {
    code: 'religious',
    layer: 'knowledge',
    title_fa: 'اماکن مذهبی و زیارتی',
    title_ar: 'الأماكن الدينية والزيارة',
    title_en: 'Religious & Sacred Sites',
    icon: 'landmark',
    color: '#0F766E',
    allow_commercial_ads: 0, // STRICT RULE: Zero commercial ads inside sacred/religious place main bodies
    strict_moderation: 1, // STRICT RULE: Pre-publish moderation + strict review standards
    sort_order: 1,
    subkinds: [
      { code: 'shrine', title_fa: 'حرم مطهر', title_ar: 'حرم مطهر', title_en: 'Holy Shrine' },
      { code: 'mosque', title_fa: 'مسجد', title_ar: 'مسجد', title_en: 'Mosque' },
      { code: 'hosseiniyeh', title_fa: 'حسینیه', title_ar: 'حسينية', title_en: 'Hosseiniyeh' },
      { code: 'seminary', title_fa: 'مدرسهٔ علمیه', title_ar: 'مدرسة علمية', title_en: 'Seminary (Hawza)' },
      { code: 'imamzadeh', title_fa: 'امامزاده', title_ar: 'مرقد إمامزاده', title_en: 'Imamzadeh' },
      { code: 'mausoleum', title_fa: 'آرامگاه و مزار علما', title_ar: 'مقبرة ومزار العلماء', title_en: 'Mausoleum' },
    ],
    fields: [
      {
        field_key: 'visiting_etiquette',
        label_fa: 'آداب و پوشش بازدید',
        label_ar: 'آداب الزيارة واللباس',
        label_en: 'Visiting Etiquette & Dress Code',
        field_type: 'textarea',
        is_filterable: false,
      },
      {
        field_key: 'pilgrimage_hours',
        label_fa: 'ساعات ویژهٔ زیارت و برنامه‌های عبادی',
        label_ar: 'ساعات الزيارة الخاصة',
        label_en: 'Special Pilgrimage Hours',
        field_type: 'text',
        is_filterable: false,
      },
      {
        field_key: 'gender_sections',
        label_fa: 'بخش‌های بانوان و آقایان',
        label_ar: 'أقسام السيدات والرجال',
        label_en: 'Women & Men Sections',
        field_type: 'select',
        options: [
          { value: 'both_separate', label_fa: 'بخش مجزا برای بانوان و آقایان', label_ar: 'أقسام منفصلة للرجال والنساء', label_en: 'Separate Men & Women Sections' },
          { value: 'open_courtyard', label_fa: 'صحن عمومی با بخش‌های مجزا', label_ar: 'صحن عام مع أقسام منفصلة', label_en: 'Open Courtyard + Dedicated Halls' },
          { value: 'men_only', label_fa: 'ویژهٔ آقایان', label_ar: 'للرجال فقط', label_en: 'Men Only' },
          { value: 'women_only', label_fa: 'ویژهٔ بانوان', label_ar: 'للنساء فقط', label_en: 'Women Only' },
        ],
        is_filterable: true,
      },
      {
        field_key: 'occasions',
        label_fa: 'مناسبت‌ها و آیین‌های شاخص',
        label_ar: 'المناسبات والشعائر البارزة',
        label_en: 'Notable Religious Occasions',
        field_type: 'textarea',
        is_filterable: false,
      },
      {
        field_key: 'photography_rules',
        label_fa: 'قوانین عکاسی و فیلم‌برداری',
        label_ar: 'قواعد التصوير',
        label_en: 'Photography Rules',
        field_type: 'select',
        options: [
          { value: 'courtyard_only', label_fa: 'مجاز در صحن‌ها (ممنوع در رواق و حرم)', label_ar: 'مسموح في الصحون فقط', label_en: 'Courtyards Only' },
          { value: 'allowed_respectful', label_fa: 'مجاز با رعایت شأن مکان', label_ar: 'مسموح مع مراعاة قدسية المكان', label_en: 'Allowed Respectfully' },
          { value: 'restricted', label_fa: 'ممنوع یا نیازمند مجوز رسمی', label_ar: 'ممنوع أو يتطلب تصريحاً', label_en: 'Restricted / Permit Required' },
        ],
        is_filterable: true,
      },
    ],
  },
  {
    code: 'historic',
    layer: 'knowledge',
    title_fa: 'بناهای تاریخی و میراث',
    title_ar: 'المعالم التاريخية والتراث',
    title_en: 'Historic & Heritage Sites',
    icon: 'castle',
    color: '#B45309',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 2,
    subkinds: [
      { code: 'monument', title_fa: 'بنای تاریخی', title_ar: 'معلم تاريخي', title_en: 'Historic Monument' },
      { code: 'caravanserai', title_fa: 'کاروانسرا', title_ar: 'خان تاريخي', title_en: 'Caravanserai' },
      { code: 'historic_bazaar', title_fa: 'بازار تاریخی', title_ar: 'سوق تاريخي', title_en: 'Historic Bazaar' },
      { code: 'historic_bathhouse', title_fa: 'حمام تاریخی', title_ar: 'حمام تاريخي', title_en: 'Historic Bathhouse' },
      { code: 'historic_house', title_fa: 'خانهٔ تاریخی', title_ar: 'بيت تاريخي', title_en: 'Historic House' },
      { code: 'historic_garden', title_fa: 'باغ تاریخی', title_ar: 'حديقة تاريخية', title_en: 'Historic Garden' },
    ],
    fields: [
      {
        field_key: 'historical_era',
        label_fa: 'دورهٔ تاریخی',
        label_ar: 'الحقبة التاريخية',
        label_en: 'Historical Era',
        field_type: 'select',
        options: [
          { value: 'pre_islamic', label_fa: 'پیش از اسلام', label_ar: 'ما قبل الإسلام', label_en: 'Pre-Islamic' },
          { value: 'seljuk_ilkhanid', label_fa: 'سلجوقی و ایلخانی', label_ar: 'سلجوقي وإيلخاني', label_en: 'Seljuk & Ilkhanid' },
          { value: 'safavid', label_fa: 'صفوی', label_ar: 'صفوي', label_en: 'Safavid' },
          { value: 'qajar', label_fa: 'قاجار', label_ar: 'قاجاري', label_en: 'Qajar' },
          { value: 'pahlavi', label_fa: 'پهلوی', label_ar: 'بهلوي', label_en: 'Pahlavi' },
          { value: 'contemporary', label_fa: 'معاصر', label_ar: 'معاصر', label_en: 'Contemporary' },
        ],
        is_filterable: true,
      },
      {
        field_key: 'architectural_style',
        label_fa: 'سبک معماری',
        label_ar: 'الطراز المعماري',
        label_en: 'Architectural Style',
        field_type: 'text',
        is_filterable: false,
      },
      {
        field_key: 'national_registry_no',
        label_fa: 'شمارهٔ ثبت ملی',
        label_ar: 'رقم التسجيل الوطني',
        label_en: 'National Heritage Registry No.',
        field_type: 'text',
        is_filterable: false,
      },
      {
        field_key: 'builder',
        label_fa: 'سازنده یا بانی',
        label_ar: 'الباني أو المؤسس',
        label_en: 'Builder / Founder',
        field_type: 'text',
        is_filterable: false,
      },
      {
        field_key: 'conservation_status',
        label_fa: 'وضعیت حفاظت و مرمت',
        label_ar: 'حالة الصيانة والترميم',
        label_en: 'Conservation Status',
        field_type: 'select',
        options: [
          { value: 'restored_open', label_fa: 'مرمت‌شده و باز برای بازدید', label_ar: 'مرمم ومفتوح للزيارة', label_en: 'Restored & Open' },
          { value: 'under_restoration', label_fa: 'در حال مرمت', label_ar: 'قيد الترميم', label_en: 'Under Restoration' },
          { value: 'preserved_exterior', label_fa: 'بازدید بیرونی', label_ar: 'زيارة خارجية فقط', label_en: 'Exterior Viewing Only' },
        ],
        is_filterable: true,
      },
    ],
  },
  {
    code: 'cultural',
    layer: 'knowledge',
    title_fa: 'مراکز فرهنگی و هنری',
    title_ar: 'المراكز الثقافية والفنية',
    title_en: 'Cultural & Arts Venues',
    icon: 'palette',
    color: '#7C3AED',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 3,
    subkinds: [
      { code: 'museum', title_fa: 'موزه', title_ar: 'متحف', title_en: 'Museum' },
      { code: 'library', title_fa: 'کتابخانه', title_ar: 'مكتبة', title_en: 'Library' },
      { code: 'gallery', title_fa: 'نگارخانه و گالری', title_ar: 'معرض فني', title_en: 'Art Gallery' },
      { code: 'cultural_center', title_fa: 'فرهنگسرا', title_ar: 'مركز ثقافي', title_en: 'Cultural Center' },
      { code: 'cinema', title_fa: 'سینما', title_ar: 'سينما', title_en: 'Cinema' },
      { code: 'hall', title_fa: 'تالار و سالن همایش', title_ar: 'قاعة مؤتمرات', title_en: 'Auditorium & Hall' },
    ],
    fields: [
      { field_key: 'collections_info', label_fa: 'مجموعه‌ها و آثار شاخص', label_ar: 'المجموعات والمعروضات', label_en: 'Collections & Exhibits', field_type: 'textarea', is_filterable: false },
      { field_key: 'ticket_price', label_fa: 'بلیت و هزینهٔ ورودی', label_ar: 'سعر التذكرة', label_en: 'Ticket & Admission Fee', field_type: 'text', is_filterable: false },
      { field_key: 'visiting_hours', label_fa: 'ساعات بازدید', label_ar: 'ساعات الزيارة', label_en: 'Visiting Hours', field_type: 'text', is_filterable: false },
      { field_key: 'current_program', label_fa: 'برنامه یا نمایشگاه جاری', label_ar: 'البرنامج الحالي', label_en: 'Current Program / Exhibition', field_type: 'textarea', is_filterable: false },
    ],
  },
  {
    code: 'nature',
    layer: 'knowledge',
    title_fa: 'طبیعت و بوستان‌ها',
    title_ar: 'الطبيعة والحدائق',
    title_en: 'Nature & Parks',
    icon: 'trees',
    color: '#15803D',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 4,
    subkinds: [
      { code: 'park', title_fa: 'بوستان و پارک شهری', title_ar: 'حديقة عامة', title_en: 'Urban Park' },
      { code: 'mountain', title_fa: 'کوه و ارتفاعات', title_ar: 'جبل ومرتفعات', title_en: 'Mountain & Hills' },
      { code: 'desert_lake', title_fa: 'کویر و دریاچه نمک', title_ar: 'صحراء وبحيرة الملح', title_en: 'Desert & Salt Lake' },
      { code: 'spring', title_fa: 'چشمه و ییلاق', title_ar: 'نبع ومصيف', title_en: 'Spring & Foothills' },
    ],
    fields: [
      {
        field_key: 'best_season',
        label_fa: 'فصل مناسب بازدید',
        label_ar: 'الموسم الأنسب للزيارة',
        label_en: 'Best Season',
        field_type: 'multiselect',
        options: [
          { value: 'spring', label_fa: 'بهار', label_ar: 'الربيع', label_en: 'Spring' },
          { value: 'summer', label_fa: 'تابستان', label_ar: 'الصيف', label_en: 'Summer' },
          { value: 'autumn', label_fa: 'پاییز', label_ar: 'الخريف', label_en: 'Autumn' },
          { value: 'winter', label_fa: 'زمستان', label_ar: 'الشتاء', label_en: 'Winter' },
        ],
        is_filterable: true,
      },
      {
        field_key: 'difficulty_level',
        label_fa: 'سطح دشواری مسیر',
        label_ar: 'مستوى الصعوبة',
        label_en: 'Difficulty Level',
        field_type: 'select',
        options: [
          { value: 'easy_family', label_fa: 'آسان و خانوادگی', label_ar: 'سهل وعائلي', label_en: 'Easy & Family-Friendly' },
          { value: 'moderate', label_fa: 'متوسط (نیازمند پیاده‌روی)', label_ar: 'متوسط', label_en: 'Moderate' },
          { value: 'challenging', label_fa: 'سنگین (نیازمند تجهیزات)', label_ar: 'صعب', label_en: 'Challenging' },
        ],
        is_filterable: true,
      },
      { field_key: 'amenities_note', label_fa: 'امکانات رفاهی و اقامتی', label_ar: 'المرافق والخدمات', label_en: 'Amenities', field_type: 'textarea', is_filterable: false },
      { field_key: 'nature_rules', label_fa: 'قوانین محیط‌زیست و ایمنی', label_ar: 'قواعد السلامة والبيئة', label_en: 'Environmental & Safety Rules', field_type: 'textarea', is_filterable: false },
    ],
  },
  {
    code: 'education',
    layer: 'knowledge',
    title_fa: 'مراکز علمی و آموزشی',
    title_ar: 'المراكز العلمية والتعليمية',
    title_en: 'Academic & Research Centers',
    icon: 'graduation-cap',
    color: '#1D4ED8',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 5,
    subkinds: [
      { code: 'university', title_fa: 'دانشگاه', title_ar: 'جامعة', title_en: 'University' },
      { code: 'research_institute', title_fa: 'پژوهشکده', title_ar: 'معهد أبحاث', title_en: 'Research Institute' },
      { code: 'science_center', title_fa: 'مرکز علمی و کتابخانه تخصصی', title_ar: 'مركز علمي', title_en: 'Science & Study Center' },
    ],
    fields: [
      { field_key: 'academic_field', label_fa: 'حوزهٔ علمی و پژوهشی', label_ar: 'المجال العلمي والبحثي', label_en: 'Academic Field', field_type: 'text', is_filterable: true },
      {
        field_key: 'public_access',
        label_fa: 'دسترسی عمومی برای بازدید',
        label_ar: 'إمكانية الزيارة العامة',
        label_en: 'Public Visiting Access',
        field_type: 'select',
        options: [
          { value: 'open', label_fa: 'آزاد برای عموم', label_ar: 'مفتوح للعموم', label_en: 'Open to Public' },
          { value: 'appointment', label_fa: 'با هماهنگی قبلی', label_ar: 'بموعد مسبق', label_en: 'By Appointment' },
          { value: 'members_only', label_fa: 'ویژهٔ دانشجویان و پژوهشگران', label_ar: 'للطلاب والباحثين فقط', label_en: 'Students & Researchers Only' },
        ],
        is_filterable: true,
      },
    ],
  },
  {
    code: 'hospitality',
    layer: 'commercial',
    title_fa: 'اقامت، غذا و کافه',
    title_ar: 'الإقامة والمطاعم والمقاهي',
    title_en: 'Hospitality & Dining',
    icon: 'utensils',
    color: '#C2410C',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 6,
    subkinds: [
      { code: 'hotel', title_fa: 'هتل', title_ar: 'فندق', title_en: 'Hotel' },
      { code: 'guesthouse', title_fa: 'مهمان‌پذیر و اقامتگاه', title_ar: 'بيت ضيافة', title_en: 'Guesthouse' },
      { code: 'restaurant', title_fa: 'رستوران', title_ar: 'مطعم', title_en: 'Restaurant' },
      { code: 'cafe', title_fa: 'کافه و چایخانه', title_ar: 'مقهى', title_en: 'Cafe' },
    ],
    fields: [
      {
        field_key: 'price_range',
        label_fa: 'بازهٔ قیمتی',
        label_ar: 'نطاق الأسعار',
        label_en: 'Price Range',
        field_type: 'select',
        options: [
          { value: 'economic', label_fa: 'اقتصادی', label_ar: 'اقتصادي', label_en: 'Budget' },
          { value: 'moderate', label_fa: 'متوسط', label_ar: 'متوسط', label_en: 'Moderate' },
          { value: 'upscale', label_fa: 'ویژه', label_ar: 'مميز', label_en: 'Upscale' },
          { value: 'luxury', label_fa: 'لوکس', label_ar: 'فاخر', label_en: 'Luxury' },
        ],
        is_filterable: true,
      },
      { field_key: 'capacity', label_fa: 'ظرفیت پذیرش (نفر)', label_ar: 'السعة الاستيعابية', label_en: 'Seating / Guest Capacity', field_type: 'number', is_filterable: false },
      { field_key: 'reservation_available', label_fa: 'امکان رزرو تلفنی یا آنلاین', label_ar: 'إمكانية الحجز', label_en: 'Reservation Available', field_type: 'boolean', is_filterable: true },
    ],
  },
  {
    code: 'shopping',
    layer: 'commercial',
    title_fa: 'خرید، سوغات و صنایع‌دستی',
    title_ar: 'التسوق والهدايا والحرف اليدوية',
    title_en: 'Shopping & Souvenirs',
    icon: 'shopping-bag',
    color: '#BE185D',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 7,
    subkinds: [
      { code: 'sohan_souvenir', title_fa: 'سوهان و سوغات قم', title_ar: 'السوهان والهدايا', title_en: 'Sohan & Qom Souvenirs' },
      { code: 'handicrafts', title_fa: 'صنایع‌دستی و فرش ابریشم', title_ar: 'الحرف اليدوية والسجاد', title_en: 'Handicrafts & Silk Carpets' },
      { code: 'mall_market', title_fa: 'بازار و مرکز خرید', title_ar: 'سوق ومركز تسوق', title_en: 'Market & Mall' },
      { code: 'retail_store', title_fa: 'فروشگاه تخصصی', title_ar: 'متجر متخصص', title_en: 'Specialty Store' },
    ],
    fields: [
      { field_key: 'main_products', label_fa: 'محصولات و سوغات شاخص', label_ar: 'المنتجات الرئيسية', label_en: 'Signature Products', field_type: 'textarea', is_filterable: false },
      { field_key: 'authenticity_note', label_fa: 'نشان اصالت و ضمانت کیفیت', label_ar: 'شهادة الأصالة والجودة', label_en: 'Authenticity & Quality Guarantee', field_type: 'text', is_filterable: false },
    ],
  },
  {
    code: 'service',
    layer: 'commercial',
    title_fa: 'خدمات شهری، درمان و حمل‌ونقل',
    title_ar: 'الخدمات الصحية والمدنية والنقل',
    title_en: 'City, Health & Transport Services',
    icon: 'briefcase-medical',
    color: '#0369A1',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 8,
    subkinds: [
      { code: 'medical', title_fa: 'درمانگاه، بیمارستان و داروخانه', title_ar: 'مستشفى وعيادة وصيدلية', title_en: 'Medical & Pharmacy' },
      { code: 'transport', title_fa: 'حمل‌ونقل، ایستگاه و تاکسی', title_ar: 'النقل والمحطات', title_en: 'Transport & Transit' },
      { code: 'civic_service', title_fa: 'خدمات شهری و رفاهی', title_ar: 'خدمات مدنية', title_en: 'Civic & Utility Services' },
    ],
    fields: [
      { field_key: 'is_24_hours', label_fa: 'خدمات شبانه‌روزی (۲۴ ساعته)', label_ar: 'خدمة ٢٤ ساعة', label_en: '24-Hour Service', field_type: 'boolean', is_filterable: true },
      { field_key: 'accessibility_note', label_fa: 'مناسب‌سازی برای ویلچر و سالمندان', label_ar: 'تسهيلات ذوي الإعاقة وكبار السن', label_en: 'Wheelchair & Senior Accessibility', field_type: 'text', is_filterable: false },
    ],
  },
  {
    code: 'online_business',
    layer: 'commercial',
    title_fa: 'کسب‌وکارهای آنلاین قم',
    title_ar: 'الأعمال الإلكترونية في قم',
    title_en: 'Qom Online Businesses',
    icon: 'globe',
    color: '#0F172A',
    allow_commercial_ads: 1,
    strict_moderation: 0,
    sort_order: 9,
    subkinds: [
      { code: 'online_shop', title_fa: 'فروشگاه اینترنتی', title_ar: 'متجر إلكتروني', title_en: 'Online Store' },
      { code: 'home_craft', title_fa: 'تولید خانگی و کارگاهی', title_ar: 'إنتاج منزلي وورش عمل', title_en: 'Home-Based & Artisan' },
      { code: 'digital_agency', title_fa: 'خدمات دیجیتال و فنی', title_ar: 'خدمات رقمية وتقنية', title_en: 'Digital & Tech Services' },
    ],
    fields: [
      {
        field_key: 'delivery_area',
        label_fa: 'محدودهٔ ارسال یا ارائه خدمت',
        label_ar: 'نطاق التوصيل والخدمة',
        label_en: 'Delivery / Service Coverage',
        field_type: 'select',
        options: [
          { value: 'qom_only', label_fa: 'درون‌شهری قم', label_ar: 'داخل مدينة قم', label_en: 'Within Qom' },
          { value: 'qom_and_iran', label_fa: 'قم و سراسر ایران', label_ar: 'قم وكافة إيران', label_en: 'Qom & Nationwide' },
          { value: 'digital_global', label_fa: 'خدمات غیرحضوری و آنلاین', label_ar: 'خدمات عبر الإنترنت', label_en: 'Online / Remote' },
        ],
        is_filterable: true,
      },
      { field_key: 'cash_on_delivery', label_fa: 'امکان پرداخت در محل (قم)', label_ar: 'الدفع عند الاستلام', label_en: 'Cash on Delivery in Qom', field_type: 'boolean', is_filterable: true },
    ],
  },
];

export function seedFieldRegistryAndOrganizations(db: Database.Database): void {
  // Seed default authentic Qom steward organizations idempotently
  const orgCount = (db.prepare('SELECT COUNT(*) AS c FROM organizations').get() as { c: number }).c;
  if (orgCount === 0) {
    const insOrg = db.prepare(`
      INSERT OR IGNORE INTO organizations
        (uuid, slug, name_fa, name_ar, name_en, org_type, official_phone, website, address, description_fa, is_verified)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const orgs = [
      [
        'astan-masoumeh',
        'آستان مقدس حضرت فاطمه معصومه (س)',
        'العتبة الفاطمية المقدسة',
        'Holy Shrine of Hazrat Masoumeh (SA)',
        'religious',
        '025-37175000',
        'https://amfm.ir',
        'قم، میدان آستانه، حرم مطهر حضرت معصومه (س)',
        'متولی امور زیارتی، فرهنگی، کتابخانه و موزه آستان مقدس حضرت فاطمه معصومه (س).',
      ],
      [
        'qom-mcth',
        'اداره کل میراث فرهنگی، گردشگری و صنایع‌دستی استان قم',
        'مديرية التراث الثقافي والسياحة في محافظة قم',
        'Qom Cultural Heritage, Tourism & Handicrafts Directorate',
        'historic',
        '025-37740001',
        'https://qom.mcth.ir',
        'قم، بلوار امین، ساختمان میراث فرهنگی استان قم',
        'نهاد متولی ثبت، حفاظت، مرمت بناهای تاریخی و نظارت بر موزه‌ها و صنایع‌دستی استان قم.',
      ],
      [
        'qom-municipality-cultural',
        'سازمان فرهنگی، اجتماعی و ورزشی شهرداری قم',
        'المنظمة الثقافية والاجتماعية لبلدية قم',
        'Qom Municipality Cultural & Social Organization',
        'cultural',
        '025-32930000',
        'https://qom.ir',
        'قم، میدان جانبازان، ساختمان شهرداری قم',
        'متولی بوستان‌ها، فرهنگسراها، رویدادهای شهری و مسیرهای گردشگری شهر قم.',
      ],
    ];
    for (const o of orgs) {
      insOrg.run(crypto.randomUUID(), ...o);
    }
  }

  // Seed 9 Place Kinds + Subkinds + Dedicated Dynamic Field Definitions idempotently
  const kindCount = (db.prepare('SELECT COUNT(*) AS c FROM place_kinds').get() as { c: number }).c;
  if (kindCount === 0) {
    const insKind = db.prepare(`
      INSERT INTO place_kinds
        (code, layer, title_fa, title_ar, title_en, icon, color, allow_commercial_ads, strict_moderation, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);
    const insSub = db.prepare(`
      INSERT INTO place_subkinds (kind_id, code, title_fa, title_ar, title_en, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, 1)
    `);
    const insField = db.prepare(`
      INSERT INTO field_definitions
        (kind_id, field_key, label_fa, label_ar, label_en, field_type, options_json, is_required, is_filterable, sort_order, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `);

    const tx = db.transaction(() => {
      for (const spec of DEFAULT_PLACE_KINDS) {
        const info = insKind.run(
          spec.code,
          spec.layer,
          spec.title_fa,
          spec.title_ar,
          spec.title_en,
          spec.icon,
          spec.color,
          spec.allow_commercial_ads,
          spec.strict_moderation,
          spec.sort_order
        );
        const kindId = Number(info.lastInsertRowid);
        spec.subkinds.forEach((s, idx) => {
          insSub.run(kindId, s.code, s.title_fa, s.title_ar, s.title_en, idx + 1);
        });
        spec.fields.forEach((f, idx) => {
          insField.run(
            kindId,
            f.field_key,
            f.label_fa,
            f.label_ar,
            f.label_en,
            f.field_type,
            JSON.stringify(f.options || []),
            f.is_required ? 1 : 0,
            f.is_filterable ? 1 : 0,
            idx + 1
          );
        });
      }
    });
    tx();
  }

  // Backfill kind_id & content_layer on existing places where kind_id is NULL
  const unmapped = db.prepare('SELECT id, place_type, slug, title FROM places WHERE kind_id IS NULL').all() as Array<{
    id: number;
    place_type: string;
    slug: string;
    title: string;
  }>;

  if (unmapped.length > 0) {
    const kindRows = db.prepare('SELECT id, code, layer FROM place_kinds').all() as Array<{
      id: number;
      code: string;
      layer: ContentLayer;
    }>;
    const byCode = new Map(kindRows.map((k) => [k.code, k]));
    const upd = db.prepare('UPDATE places SET kind_id = ?, content_layer = ? WHERE id = ?');

    const mapTx = db.transaction(() => {
      for (const p of unmapped) {
        let targetCode = 'hospitality';
        if (p.place_type === 'landmark') {
          const text = `${p.slug} ${p.title}`;
          if (text.includes('حرم') || text.includes('مسجد') || text.includes('جمکران') || text.includes('امامزاده') || text.includes('shrine') || text.includes('mosque')) {
            targetCode = 'religious';
          } else if (text.includes('بوستان') || text.includes('پارک') || text.includes('کویر') || text.includes('کوه')) {
            targetCode = 'nature';
          } else {
            targetCode = 'historic';
          }
        } else if (p.place_type === 'online_business') {
          targetCode = 'online_business';
        } else if (p.place_type === 'service') {
          targetCode = 'service';
        } else if (p.title.includes('سوهان') || p.title.includes('بازار') || p.title.includes('فروشگاه')) {
          targetCode = 'shopping';
        }
        const kind = byCode.get(targetCode) || byCode.get('hospitality');
        if (kind) {
          upd.run(kind.id, kind.layer, p.id);
        }
      }
    });
    mapTx();
  }
}

export function getFieldRegistryTree(db: Database.Database, includeInactive = false): PlaceKindBundle[] {
  const whereActive = includeInactive ? '' : 'WHERE is_active = 1';
  const kinds = db
    .prepare(`SELECT * FROM place_kinds ${whereActive} ORDER BY sort_order ASC, id ASC`)
    .all() as Array<Record<string, unknown>>;

  const subkinds = db
    .prepare(`SELECT * FROM place_subkinds ${whereActive} ORDER BY sort_order ASC, id ASC`)
    .all() as Array<Record<string, unknown>>;

  const fields = db
    .prepare(`SELECT * FROM field_definitions ${whereActive} ORDER BY sort_order ASC, id ASC`)
    .all() as Array<Record<string, unknown>>;

  const subMap = new Map<number, PlaceSubkindRow[]>();
  for (const s of subkinds) {
    const kid = Number(s.kind_id);
    const list = subMap.get(kid) || [];
    list.push({
      id: Number(s.id),
      kind_id: kid,
      code: String(s.code),
      title_fa: String(s.title_fa),
      title_ar: String(s.title_ar || ''),
      title_en: String(s.title_en || ''),
      sort_order: Number(s.sort_order || 0),
      is_active: Number(s.is_active) === 1,
      created_at: String(s.created_at),
      updated_at: String(s.updated_at),
    });
    subMap.set(kid, list);
  }

  const fieldMap = new Map<number, FieldDefinitionRow[]>();
  for (const f of fields) {
    const kid = Number(f.kind_id);
    const list = fieldMap.get(kid) || [];
    let parsedOptions: FieldOption[] = [];
    try {
      const raw = JSON.parse(String(f.options_json || '[]'));
      if (Array.isArray(raw)) parsedOptions = raw;
    } catch {
      parsedOptions = [];
    }
    list.push({
      id: Number(f.id),
      kind_id: kid,
      field_key: String(f.field_key),
      label_fa: String(f.label_fa),
      label_ar: String(f.label_ar || ''),
      label_en: String(f.label_en || ''),
      field_type: String(f.field_type) as FieldType,
      options: parsedOptions,
      is_required: Number(f.is_required) === 1,
      is_filterable: Number(f.is_filterable) === 1,
      sort_order: Number(f.sort_order || 0),
      is_active: Number(f.is_active) === 1,
      created_at: String(f.created_at),
      updated_at: String(f.updated_at),
    });
    fieldMap.set(kid, list);
  }

  return kinds.map((k) => {
    const id = Number(k.id);
    return {
      id,
      code: String(k.code),
      layer: (String(k.layer) === 'knowledge' ? 'knowledge' : 'commercial') as ContentLayer,
      title_fa: String(k.title_fa),
      title_ar: String(k.title_ar || ''),
      title_en: String(k.title_en || ''),
      icon: String(k.icon || 'map-pin'),
      color: String(k.color || '#0F766E'),
      allow_commercial_ads: Number(k.allow_commercial_ads) === 1,
      strict_moderation: Number(k.strict_moderation) === 1,
      sort_order: Number(k.sort_order || 0),
      is_active: Number(k.is_active) === 1,
      created_at: String(k.created_at),
      updated_at: String(k.updated_at),
      subkinds: subMap.get(id) || [],
      fields: fieldMap.get(id) || [],
    };
  });
}

/**
 * Dynamically validates & normalizes key-value pairs against active field_definitions of a place kind.
 * Rejects unknown field keys, missing required fields, wrong types, and invalid select/multiselect options.
 */
export function validatePlaceFieldValues(
  db: Database.Database,
  kindId: number,
  inputValues: Record<string, unknown>
):
  | { ok: true; entries: Array<{ field_definition_id: number; field_key: string; value_json: string }> }
  | { ok: false; errors: string[] } {
  const defs = db
    .prepare('SELECT * FROM field_definitions WHERE kind_id = ? AND is_active = 1 ORDER BY sort_order ASC, id ASC')
    .all(kindId) as Array<{
    id: number;
    field_key: string;
    label_fa: string;
    field_type: FieldType;
    options_json: string;
    is_required: number;
  }>;

  const byKey = new Map(defs.map((d) => [d.field_key, d]));
  const errors: string[] = [];
  const entries: Array<{ field_definition_id: number; field_key: string; value_json: string }> = [];

  for (const key of Object.keys(inputValues)) {
    if (!byKey.has(key)) {
      errors.push(`فیلد ناشناخته برای این نوع مکان: «${key}»`);
    }
  }

  for (const def of defs) {
    const raw = inputValues[def.field_key];
    const isEmpty = raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && raw.length === 0);

    if (isEmpty) {
      if (def.is_required === 1) {
        errors.push(`فیلد «${def.label_fa}» الزامی است.`);
      }
      continue;
    }

    let options: FieldOption[] = [];
    try {
      const parsed = JSON.parse(def.options_json || '[]');
      if (Array.isArray(parsed)) options = parsed;
    } catch {
      options = [];
    }
    const allowedValues = new Set(options.map((o) => o.value));

    switch (def.field_type) {
      case 'text':
      case 'textarea': {
        if (typeof raw !== 'string') {
          errors.push(`مقدار فیلد «${def.label_fa}» باید متن باشد.`);
          continue;
        }
        const trimmed = raw.trim();
        const maxLen = def.field_type === 'text' ? 500 : 4000;
        if (trimmed.length > maxLen) {
          errors.push(`طول فیلد «${def.label_fa}» بیش از حد مجاز (${maxLen} کاراکتر) است.`);
          continue;
        }
        entries.push({ field_definition_id: def.id, field_key: def.field_key, value_json: JSON.stringify(trimmed) });
        break;
      }
      case 'number': {
        const num = typeof raw === 'number' ? raw : Number(raw);
        if (!Number.isFinite(num)) {
          errors.push(`مقدار فیلد «${def.label_fa}» باید عدد معتبر باشد.`);
          continue;
        }
        entries.push({ field_definition_id: def.id, field_key: def.field_key, value_json: JSON.stringify(num) });
        break;
      }
      case 'boolean': {
        if (typeof raw !== 'boolean') {
          errors.push(`مقدار فیلد «${def.label_fa}» باید بولی (true/false) باشد.`);
          continue;
        }
        entries.push({ field_definition_id: def.id, field_key: def.field_key, value_json: JSON.stringify(raw) });
        break;
      }
      case 'select': {
        if (typeof raw !== 'string' || (allowedValues.size > 0 && !allowedValues.has(raw))) {
          errors.push(`گزینه انتخاب‌شده برای فیلد «${def.label_fa}» معتبر نیست.`);
          continue;
        }
        entries.push({ field_definition_id: def.id, field_key: def.field_key, value_json: JSON.stringify(raw) });
        break;
      }
      case 'multiselect': {
        if (!Array.isArray(raw) || raw.some((v) => typeof v !== 'string' || (allowedValues.size > 0 && !allowedValues.has(v)))) {
          errors.push(`مقادیر انتخاب‌شده برای فیلد «${def.label_fa}» معتبر نیستند.`);
          continue;
        }
        const unique = Array.from(new Set(raw));
        entries.push({ field_definition_id: def.id, field_key: def.field_key, value_json: JSON.stringify(unique) });
        break;
      }
      case 'json': {
        const serialized = JSON.stringify(raw);
        if (!serialized || serialized.length > 8000) {
          errors.push(`ساختار JSON فیلد «${def.label_fa}» نامعتبر یا بیش از حد بزرگ است.`);
          continue;
        }
        entries.push({ field_definition_id: def.id, field_key: def.field_key, value_json: serialized });
        break;
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, entries };
}

export function savePlaceFieldValues(
  db: Database.Database,
  placeId: number,
  entries: Array<{ field_definition_id: number; value_json: string }>
): void {
  const upsert = db.prepare(`
    INSERT INTO place_field_values (place_id, field_definition_id, value_json, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(place_id, field_definition_id)
    DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
  `);
  const tx = db.transaction(() => {
    for (const e of entries) {
      upsert.run(placeId, e.field_definition_id, e.value_json);
    }
  });
  tx();
}

export function getPlaceFieldValuesMap(db: Database.Database, placeId: number): Record<string, unknown> {
  const rows = db
    .prepare(`
      SELECT fd.field_key, pfv.value_json
      FROM place_field_values pfv
      INNER JOIN field_definitions fd ON fd.id = pfv.field_definition_id
      WHERE pfv.place_id = ? AND fd.is_active = 1
    `)
    .all(placeId) as Array<{ field_key: string; value_json: string }>;

  const out: Record<string, unknown> = {};
  for (const r of rows) {
    try {
      out[r.field_key] = JSON.parse(r.value_json);
    } catch {
      out[r.field_key] = r.value_json;
    }
  }
  return out;
}
