import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Calendar, Check, Clock, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, createIdempotencyKey, faDate, faNum, faPrice, PlaceSummary } from '../lib/api';
import { LeafletMap } from '../components/LeafletMap';
import { CaptchaPayload, DualCaptchaField, EMPTY_CAPTCHA_PAYLOAD } from '../components/DualCaptchaField';

export function MagazineEventsPage() {
  const [tab, setTab] = useState<'articles' | 'events' | 'collections'>('articles');
  const [articles, setArticles] = useState<Array<{ id: number; slug: string; title: string; excerpt: string; body: string; category_label: string; cover_image: string; read_minutes: number; related_place_slug?: string; related_place_title?: string }>>([]);
  const [events, setEvents] = useState<Array<{ id: number; title: string; excerpt: string; description: string; event_date: string; location: string; cover_image: string; status: string }>>([]);
  const [collections, setCollections] = useState<Array<{ id: number; title: string; subtitle: string; description: string; cover_image: string; places: PlaceSummary[] }>>([]);
  const [selectedArticle, setSelectedArticle] = useState<number | null>(null);

  useEffect(() => {
    void apiFetch<{ items: typeof articles }>('/api/articles').then((d) => setArticles(d.items));
    void apiFetch<{ items: typeof events }>('/api/events').then((d) => setEvents(d.items));
    void apiFetch<{ items: typeof collections }>('/api/collections').then((d) => setCollections(d.items));
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">مجله شهری، رویدادها و کالکشن‌های قم</h1>
          <p className="text-sm text-slate-500 mt-1">راهنماهای محلی، جشنواره‌های فرهنگی و فهرست‌های منتخب کجاقم</p>
        </div>
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
          {[
            { k: 'articles', l: 'مجله شهری' },
            { k: 'events', l: 'رویدادهای قم' },
            { k: 'collections', l: 'کالکشن‌های منتخب' },
          ].map((t) => (
            <button
              key={t.k}
              type="button"
              onClick={() => setTab(t.k as 'articles' | 'events' | 'collections')}
              className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors ${
                tab === t.k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              {t.l}
            </button>
          ))}
        </div>
      </div>

      {tab === 'articles' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {articles.map((art) => (
            <article key={art.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-100">
                <img src={art.cover_image} alt={art.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
              <div className="p-5 flex-1 flex flex-col space-y-3">
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <span className="font-semibold text-teal-800">{art.category_label}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {faNum(art.read_minutes)} دقیقه مطالعه
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">{art.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed flex-1">
                  {selectedArticle === art.id ? art.body : art.excerpt}
                </p>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedArticle(selectedArticle === art.id ? null : art.id)}
                    className="font-semibold text-teal-700 hover:underline"
                  >
                    {selectedArticle === art.id ? 'بستن متن کامل' : 'مطالعه متن کامل'}
                  </button>
                  {art.related_place_slug && (
                    <Link to={`/place/${art.related_place_slug}`} className="text-slate-600 hover:text-slate-900">
                      مکان مرتبط: {art.related_place_title}
                    </Link>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'events' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {events.map((ev) => (
            <article key={ev.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[16/9] bg-slate-100">
                <img src={ev.cover_image} alt={ev.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
              </div>
              <div className="p-5 space-y-3">
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1 font-semibold text-teal-800">
                    <Calendar className="w-3.5 h-3.5" />
                    {faDate(ev.event_date)}
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {ev.location}
                  </span>
                </div>
                <h2 className="text-lg font-bold text-slate-900">{ev.title}</h2>
                <p className="text-sm text-slate-600 leading-relaxed">{ev.description}</p>
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'collections' && (
        <div className="space-y-6">
          {collections.map((col) => (
            <section key={col.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{col.title}</h2>
                <p className="text-sm text-slate-500 mt-1">{col.description}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {col.places.map((pl) => (
                  <Link
                    key={pl.id}
                    to={`/place/${pl.slug}`}
                    className="flex items-center gap-3 p-3 rounded-lg border border-slate-200 hover:border-teal-600 transition-colors"
                  >
                    <img src={pl.cover_image} alt={pl.title} referrerPolicy="no-referrer" className="w-16 h-16 rounded-lg object-cover shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 truncate">{pl.title}</div>
                      <div className="text-xs text-slate-500 truncate mt-0.5">{pl.neighborhood_name || 'آنلاین قم'} · {pl.category_name}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdvertisingPage() {
  const { bootstrap, user } = useApp();
  const [tab, setTab] = useState<'physical' | 'online'>('physical');
  const ent = bootstrap?.entitlements;

  const tiers = [
    { key: `${tab}_free`, name: 'پلن پایه (شروع رایگان)', audience: 'مناسب معرفی اولیه کسب‌وکار' },
    { key: `${tab}_featured`, name: 'پلن برگزیده', audience: 'مناسب رشد بازدید و جذب مشتری', highlight: true },
    { key: `${tab}_vip`, name: 'پلن ویژه VIP', audience: 'مناسب برندهای پیشرو و حداکثر دیده‌شدن' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">تعرفه‌ها و پلن‌های ارتقای کسب‌وکار</h1>
          <p className="text-sm text-slate-500 mt-1">سهمیه‌ها و مدت اعتبار دقیقاً از ماتریس مرکزی سامانه خوانده می‌شوند</p>
        </div>
        <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('physical')}
            className={`px-4 py-2 text-xs font-semibold rounded-md ${tab === 'physical' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
          >
            کسب‌وکارهای حضوری
          </button>
          <button
            type="button"
            onClick={() => setTab('online')}
            className={`px-4 py-2 text-xs font-semibold rounded-md ${tab === 'online' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'}`}
          >
            کسب‌وکارهای آنلاین قم
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {tiers.map((t) => {
          const cfg = ent?.[t.key];
          return (
            <div
              key={t.key}
              className={`bg-white rounded-2xl p-6 flex flex-col justify-between border ${
                t.highlight ? 'border-teal-600 ring-1 ring-teal-600' : 'border-slate-200'
              }`}
            >
              <div className="space-y-4">
                <div>
                  <div className="text-xs font-semibold text-teal-800">{t.audience}</div>
                  <h2 className="text-xl font-extrabold text-slate-900 mt-1">{t.name}</h2>
                  <div className="text-2xl font-extrabold text-slate-900 mt-3 tabular-nums">
                    {cfg ? faPrice(cfg.price_toman) : '—'}
                    {cfg && cfg.price_toman > 0 && (
                      <span className="text-xs font-normal text-slate-500"> / {faNum(cfg.duration_days)} روز</span>
                    )}
                  </div>
                </div>

                {cfg && (
                  <ul className="space-y-2.5 pt-4 border-t border-slate-100 text-sm text-slate-700">
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-teal-700 shrink-0" /> گالری تصاویر: تا {faNum(cfg.max_gallery)} تصویر</li>
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-teal-700 shrink-0" /> تخفیف زمان‌دار: تا {faNum(cfg.max_offers)} تخفیف فعال</li>
                    {tab === 'physical' && (
                      <li className="flex items-center gap-2"><Check className="w-4 h-4 text-teal-700 shrink-0" /> مدیریت شعب: تا {faNum(cfg.max_branches)} شعبه</li>
                    )}
                    <li className="flex items-center gap-2"><Check className="w-4 h-4 text-teal-700 shrink-0" /> {cfg.can_reply_reviews ? 'پاسخ رسمی به دیدگاه مشتریان' : 'مشاهده دیدگاه مشتریان'}</li>
                    {cfg.has_blue_tick_included && <li className="flex items-center gap-2 font-semibold text-sky-700"><Check className="w-4 h-4 shrink-0" /> شامل تیک آبی تاییدشده</li>}
                    {cfg.has_gold_tick && <li className="flex items-center gap-2 font-semibold text-amber-700"><Check className="w-4 h-4 shrink-0" /> شامل تیک طلایی ویژه VIP</li>}
                  </ul>
                )}
              </div>

              <Link
                to={user?.owner_id ? '/portal' : `/submit?type=${tab === 'online' ? 'online_business' : 'business'}`}
                className={`mt-6 block text-center py-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  t.highlight ? 'bg-teal-700 hover:bg-teal-800 text-white' : 'border border-slate-300 text-slate-800 hover:bg-slate-50'
                }`}
              >
                {user?.owner_id ? 'فعال‌سازی از پنل کسب‌وکار' : 'ثبت کسب‌وکار و انتخاب پلن'}
              </Link>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SubmitPlacePage() {
  const { bootstrap } = useApp();
  const [params] = useSearchParams();
  const presetType = params.get('type') === 'online_business' ? 'online_business' : 'business';

  const [form, setForm] = useState({
    business_name: '',
    place_type: presetType,
    category: bootstrap?.categories[0]?.slug || 'cafe-restaurant',
    neighborhood: '',
    owner_name: '',
    phone: '',
    address: '',
    description: '',
    website: '',
    instagram: '',
    eitaa: '',
    telegram: '',
    delivery_scope: 'qom_only',
    has_physical_address: false,
    lat: 34.6416,
    lng: 50.8789,
  });
  const [captcha, setCaptcha] = useState<CaptchaPayload>(EMPTY_CAPTCHA_PAYLOAD);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isOnline = form.place_type === 'online_business';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatus(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/leads', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('lead'),
        body: JSON.stringify({ ...form, ...captcha }),
      });
      setStatus({ type: 'ok', text: res.message });
      setForm((f) => ({ ...f, business_name: '', owner_name: '', phone: '', address: '', description: '' }));
      setCaptcha(EMPTY_CAPTCHA_PAYLOAD);
      setCaptchaReset((n) => n + 1);
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ثبت درخواست' });
      setCaptchaReset((n) => n + 1);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">ثبت مکان یا کسب‌وکار در کجاقم</h1>
          <p className="text-sm text-slate-500 mt-1">اطلاعات شما پس از بررسی کارشناسان در سامانه منتشر و پنل اختصاصی فعال می‌شود.</p>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">نام مکان یا کسب‌وکار *</label>
            <input
              type="text"
              required
              value={form.business_name}
              onChange={(e) => setForm({ ...form, business_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">نوع فعالیت *</label>
            <select
              value={form.place_type}
              onChange={(e) => setForm({ ...form, place_type: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="business">کسب‌وکار / فروشگاه / رستوران (حضوری)</option>
              <option value="online_business">کسب‌وکار آنلاین قم (فروشگاه اینترنتی / پیج)</option>
              <option value="landmark">جاذبه گردشگری / تاریخی</option>
              <option value="service">خدمات شهری / هتل / درمانی</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">دسته‌بندی *</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              {bootstrap?.categories.map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">محله در قم {isOnline ? '(اختیاری)' : '*'}</label>
            <select
              value={form.neighborhood}
              onChange={(e) => setForm({ ...form, neighborhood: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="">سراسر شهر قم</option>
              {bootstrap?.neighborhoods.map((n) => (
                <option key={n.id} value={n.slug}>{n.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">نام مالک یا رابط *</label>
            <input
              type="text"
              required
              value={form.owner_name}
              onChange={(e) => setForm({ ...form, owner_name: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">شماره تماس *</label>
            <input
              type="tel"
              dir="ltr"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="09123456789"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {isOnline && (
            <div className="sm:col-span-2 p-4 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">محدوده ارسال / خدمات</label>
                <select
                  value={form.delivery_scope}
                  onChange={(e) => setForm({ ...form, delivery_scope: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="qom_only">ارسال درون‌شهری قم</option>
                  <option value="qom_and_iran">ارسال به قم و سراسر کشور</option>
                  <option value="digital_service">خدمات آنلاین و غیرحضوری</option>
                </select>
              </div>
              <input type="url" dir="ltr" placeholder="https://example.ir" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
              <input type="text" dir="ltr" placeholder="آیدی اینستاگرام" value={form.instagram} onChange={(e) => setForm({ ...form, instagram: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
              <input type="text" dir="ltr" placeholder="آیدی ایتا" value={form.eitaa} onChange={(e) => setForm({ ...form, eitaa: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
              <input type="text" dir="ltr" placeholder="آیدی تلگرام" value={form.telegram} onChange={(e) => setForm({ ...form, telegram: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isOnline ? 'آدرس دفتر یا محل تحویل حضوری (اختیاری)' : 'نشانی دقیق *'}
            </label>
            <input
              type="text"
              required={!isOnline}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          {!isOnline && (
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">موقعیت روی نقشه قم (روی نقشه کلیک کنید یا نشانگر را بکشید)</label>
              <LeafletMap
                pickerMode
                center={[form.lat, form.lng]}
                zoom={13}
                heightClass="h-60"
                onPick={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
              />
              <div className="text-xs text-slate-500 tabular-nums" dir="ltr">
                {form.lat}, {form.lng}
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">معرفی کوتاه، محصولات و خدمات</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full p-3 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="sm:col-span-2">
            <DualCaptchaField value={captcha} onChange={setCaptcha} resetSignal={captchaReset} />
          </div>

          <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
            >
              {submitting ? 'در حال ثبت...' : 'ارسال درخواست ثبت کسب‌وکار'}
            </button>
            {status && (
              <span className={`text-sm font-medium ${status.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}>
                {status.text}
              </span>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { bootstrap } = useApp();
  const s = bootstrap?.settings;
  const [form, setForm] = useState({ name: '', contact_info: '', subject: '', message: '' });
  const [captcha, setCaptcha] = useState<CaptchaPayload>(EMPTY_CAPTCHA_PAYLOAD);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [status, setStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/contact', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('contact'),
        body: JSON.stringify({ ...form, ...captcha }),
      });
      setStatus({ type: 'ok', text: res.message });
      setForm({ name: '', contact_info: '', subject: '', message: '' });
      setCaptcha(EMPTY_CAPTCHA_PAYLOAD);
      setCaptchaReset((n) => n + 1);
    } catch (err) {
      setStatus({ type: 'err', text: err instanceof Error ? err.message : 'خطا در ارسال پیام' });
      setCaptchaReset((n) => n + 1);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8">
      <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <h1 className="text-2xl font-extrabold text-slate-900">تماس با تیم کجاقم</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required placeholder="نام و نام خانوادگی *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
            <input required dir="ltr" placeholder="شماره تماس یا ایمیل *" value={form.contact_info} onChange={(e) => setForm({ ...form, contact_info: e.target.value })} className="px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          </div>
          <input placeholder="موضوع پیام" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <textarea required rows={4} placeholder="متن پیام شما *" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} className="w-full p-3 text-sm border border-slate-200 rounded-lg" />
          <DualCaptchaField value={captcha} onChange={setCaptcha} resetSignal={captchaReset} />
          <div className="flex items-center gap-3">
            <button type="submit" className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg">
              ارسال پیام
            </button>
            {status && <span className={`text-xs font-medium ${status.type === 'ok' ? 'text-emerald-700' : 'text-rose-700'}`}>{status.text}</span>}
          </div>
        </form>
      </div>

      <div className="md:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4 self-start">
        <h2 className="text-lg font-bold text-slate-900">اطلاعات تماس مستقیم</h2>
        <ul className="divide-y divide-slate-100 text-sm">
          <li className="py-3 flex justify-between"><span className="text-slate-500">تلفن</span><strong dir="ltr">{s?.contact_phone}</strong></li>
          <li className="py-3 flex justify-between"><span className="text-slate-500">ایمیل</span><strong dir="ltr">{s?.contact_email}</strong></li>
          <li className="py-3"><span className="text-slate-500 block mb-1">نشانی دفتر</span><strong>{s?.office_address}</strong></li>
          <li className="py-3"><span className="text-slate-500 block mb-1">ساعات پاسخگویی</span><strong>{s?.working_hours}</strong></li>
        </ul>
      </div>
    </div>
  );
}

export function AboutPage() {
  const { bootstrap } = useApp();
  const s = bootstrap?.settings;
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-3">
        <h1 className="text-2xl font-extrabold text-slate-900">درباره سامانه مستقل کجاقم</h1>
        <p className="text-sm sm:text-base text-slate-700 leading-8 whitespace-pre-line">{s?.about_body}</p>
      </section>
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-3">
        <h2 className="text-xl font-bold text-slate-900">راهنمای صاحبان کسب‌وکار و شهروندان</h2>
        <p className="text-sm sm:text-base text-slate-700 leading-8 whitespace-pre-line">{s?.guide_body}</p>
      </section>
      <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-3">
        <h2 className="text-xl font-bold text-slate-900">قوانین و مقررات استفاده</h2>
        <p className="text-sm sm:text-base text-slate-700 leading-8 whitespace-pre-line">{s?.terms_body}</p>
      </section>
    </div>
  );
}
