# معماری سیستم و تصمیم‌های طراحی کجاقم (KojaQom)

این سند معماری فنی، ساختار پوشه‌ها، جدایی سه لایه و تصمیم‌های کلیدی مهندسی پلتفرم جامع شهر قم «کجاقم» را به‌صورت شفاف مستند می‌کند.

---

## ۱. نمودار معماری کلان

```text
+-----------------------------------------------------------------------+
|                        مشتری (Browser / Mobile PWA-Ready)             |
|   React 19 + TypeScript + Vite + Tailwind CSS + Leaflet (RTL/fa/ar/en)|
+-----------------------------------+-----------------------------------+
                                    | HTTPS / JSON + HttpOnly Cookies + Bearer JWT
+-----------------------------------v-----------------------------------+
|                     لایه سرور برنامه (Express 4 / server.ts)           |
|  - امنیت: Helmet, CORS کنترل‌شده, CSRF Origin Guard, Rate Limit, 2FA  |
|  - کپچای دوگانه (داخلی / hCaptcha) + پاک‌سازی EXIF تصاویر آپلودی       |
|                                                                       |
|  +--------------------+  +--------------------+  +------------------+ |
|  | لایه ۱: دانش شهر   |  | لایه ۲: تجاری/CRM |  | لایه ۳: زندگی شهر| |
|  | /api/places        |  | /api/portal/*      |  | /api/routes      | |
|  | /api/admin/        |  | /api/admin/leads   |  | /api/trips       | |
|  |   knowledge/*      |  | /api/admin/billing |  | /api/events/*    | |
|  | /api/admin/        |  | /api/admin/sms     |  | /api/suggestions | |
|  |   field-registry/* |  | /api/admin/webhooks|  | /api/steward/*   | |
|  +---------+----------+  +---------+----------+  +--------+---------+ |
|            +-----------------------+----------------------+           |
|                                    |                                  |
|  +---------------------------------v--------------------------------+ |
|  | هستهٔ داده، امنیت و عملیات پس‌زمینه                              | |
|  | - SQLite (WAL Mode, Foreign Keys ON, UUID Public IDs, Soft Delete)| |
|  | - خزانه رازها (AES-256-GCM + Key Rotation)                       | |
|  | - موتور اتوماسیون، صف پیامک، وب‌هوک HMAC (SSRF-Protected)        | |
|  | - لاگ ممیزی Append-Only (محافظت‌شده با Trigger دیتابیس)           | |
|  +------------------------------------------------------------------+ |
+-----------------------------------------------------------------------+
```

---

## ۲. ساختار پوشه‌های پروژه

```text
kojaqom/
├── server.ts                  # نقطه ورود اصلی Express + میزبانی Vite/dist و کارهای زمان‌بندی‌شده
├── server/
│   ├── db.ts                  # اسکیمای کامل، مایگریشن‌ها، Seed داده‌های قم و توابع کمکی دیتابیس
│   ├── auth.ts                # scrypt، JWT کوتاه‌عمر، Refresh چرخشی، 2FA TOTP و OTP پیامکی
│   ├── rbac.ts                # ماتریس ۱۰ نقش و مجوزهای ریزدانه (Default Deny)
│   ├── crypto.ts              # رمزنگاری AES-256-GCM و چرخش کلید خزانه رازها
│   ├── middleware.ts          # Auth، RBAC، Rate Limit، CSRF، CSV Formula Guard
│   ├── knowledge.ts           # چک‌لیست انتشار، نسخه‌بندی (Revisions/Rollback)، رجیستری فیلد پویا
│   ├── cityLife.ts            # محاسبه مسافت/زمان مسیر، تقویم سه‌گانه شمسی/قمری/میلادی
│   ├── media.ts               # پاک‌سازی باینری EXIF برای JPEG/PNG/WebP و ذخیره امن فایل
│   ├── payment.ts             # اتصال واقعی زرین‌پال/زیبال + صف بازیابی ۴۸ ساعته
│   ├── sms.ts                 # صف ارسال پیامک (کاوه‌نگار، ملی‌پیامک، فراز، قاصدک، Custom HTTP)
│   ├── webhooks.ts            # ارسال امضاشده HMAC-SHA256 با حفاظت کامل در برابر SSRF
│   ├── automation.ts          # موتور قوانین خودکار (لید جدید، محتوای کهنه، پیشنهادها، پرداخت)
│   └── routes/                # روترهای ماژولار: auth, public, portal, admin, knowledge,
│                              #   cityLife, crmPhase2..5, threeLayerOps, seo
├── src/
│   ├── App.tsx                # مسیریابی SPA شامل URLهای تمیز سئو (/explore/:kind, /area/:area)
│   ├── context/AppContext.tsx # وضعیت نشست، Bootstrap و بوکمارک‌ها
│   ├── i18n/                  # ترجمه رابط کاربری و جهت متن (fa / ar / en)
│   ├── lib/                   # api.ts (کلاینت و فرمت شمسی)، seo.ts (Meta/Canonical/JSON-LD)
│   ├── components/            # Layout، LeafletMap، PlaceCard، KindIconBadge، CommandPalette،
│   │                          #   UnifiedApprovalQueueTab، FieldRegistryTab، KnowledgeWorkspaceTab و...
│   └── pages/                 # HomePage، ExplorePage، PlaceDetailPage، MapExplorerPage،
│                              #   RoutesAndPlannerPage، EventsCalendarPage، ReferencePage،
│                              #   TrackSuggestionPage، StewardPortalPage، BusinessPortalPage، AdminCrmPage
├── scripts/                   # ابزارهای CLI بک‌آپ، بازیابی، چرخش کلید و ریست رمز مدیر
├── docs/                      # openapi.json، EDITORIAL_GUIDE.md، ARCHITECTURE_AND_DECISIONS.md
└── tests/                     # ۲۰ مجموعه تست خودکار امنیتی و عملکردی (node:test)
```

---

## ۳. تصمیم‌های طراحی و تفاوت‌های مستند با طرح پیشنهادی اولیه

در راستای اصل شفافیت (بخش ۰ سند کارفرما)، تمامی تصمیم‌های معماری و تفاوت‌های آگاهانه به شرح زیر مستند می‌شوند:

### ۳.۱ انتخاب SQLite (حالت WAL) به‌جای PostgreSQL + PostGIS + Redis
- **علت تصمیم:** محیط‌های استقرار هدف هم **هاست اشتراکی cPanel (Node.js Selector)** و هم **Docker Compose** را شامل می‌شوند. در بسیاری از هاست‌های اشتراکی cPanel، دسترسی به اکستنشن PostGIS یا سرویس مستقل Redis وجود ندارد.
- **راه‌حل پیاده‌شده:** استفاده از `better-sqlite3` با حالت `WAL`، کلیدهای خارجی فعال (`PRAGMA foreign_keys = ON`)، ایندکس‌های ترکیبی، محاسبات فاصلهٔ مکانی Haversine و Bounding-Box در لایهٔ سرور، و موتور صف/زمان‌بندی درون‌فرایندی (In-process Queue & Scheduler) با ذخیره‌سازی پایدار در جداول دیتابیس (`sms_logs`, `webhook_deliveries`, `transactions`, `automation_rules`).
- **مسیر ارتقای آینده:** تمام کوئری‌ها با SQL استاندارد و پارامتریک نوشته شده‌اند؛ در صورت رسیدن به ترافیک بسیار بالا (میلیون‌ها درخواست روزانه)، می‌توان لایهٔ `server/db.ts` را بدون تغییر قرارداد API به PostgreSQL + PostGIS منتقل کرد.

### ۳.۲ معماری React SPA + Express API به‌جای Next.js SSR
- **علت تصمیم:** استقرار تک‌فرایندی سریع، مصرف رم بسیار پایین روی Passenger/cPanel و ارائهٔ هم‌زمان صفحات تعاملی نقشه، برنامه‌ریز سفر و پنل CRM پیشرفته.
- **پوشش سئو:** مسیرهای تمیز سئو (`/place/:slug`, `/places/:slug`, `/explore/:kind`, `/area/:area`, `/events/:slug`)، نقشهٔ سایت پویا (`/sitemap.xml`)، `robots.txt`، تگ‌های `canonical`، `OpenGraph`، و داده‌های ساختاریافتهٔ `Schema.org JSON-LD` (برای `PlaceOfWorship`, `LandmarksOrHistoricalBuildings`, `LocalBusiness`, `Event`, `WebSite`) به‌صورت کامل پیاده‌سازی شده‌اند. در صورت نیاز به Prerender سمت سرور برای خزنده‌های غیرجاوااسکریپتی، می‌توان لایهٔ SSR یا Prerender را در Express اضافه کرد.

### ۳.۳ زبان اردو (`ur`) و حالت تاریک (Dark Mode)
- زیرساخت چندزبانه و ترجمهٔ محتوا در دیتابیس (`place_translations`) و رابط کاربری برای **فارسی (`fa`)، عربی (`ar`) و انگلیسی (`en`)** به‌صورت کامل پیاده‌سازی شده است. افزودن زبان اردو (`ur`) به‌دلیل ساختار آمادهٔ `dir="rtl"` و جداول ترجمه، تنها نیازمند افزودن کلید `ur` به واژه‌نامهٔ `src/i18n/` است.
- پالت رنگی روشن، پرکنتراست (AA) و کاغذی-موزه‌ای (`#FBF9F5`) برای خوانایی حداکثری متون فارسی انتخاب شده است؛ Dark Mode سراسری به‌عنوان گزینهٔ توسعه‌ای آینده در نظر گرفته شده است.

### ۳.۴ لایهٔ تحریریه و حریم امنیتی
- **قانون صفر-تبلیغات در اماکن مذهبی:** به‌صورت سخت‌گیرانه هم در پاسخ API (`allow_commercial_ads = false`, `offers = []`) و هم در رابط کاربری اعمال شده و با تست خودکار محافظت می‌شود.
- **لاگ ممیزی تغییرناپذیر:** جدول `audit_logs` با تریگرهای `BEFORE UPDATE` و `BEFORE DELETE` در سطح دیتابیس قفل شده تا امکان دستکاری تاریخچه وجود نداشته باشد.
