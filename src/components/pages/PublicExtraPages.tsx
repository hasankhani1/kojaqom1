import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { PlaceCard } from '../places/PlaceCard';
import { InteractiveQomMap } from '../common/InteractiveQomMap';
import { StaticPageLayout, StatusBadge, EmptyState } from '../ui/Primitives';
import { formatToman } from '../../utils/geoAndSearch';
import {
  BadgePercent,
  Megaphone,
  User,
  Bookmark,
  Star,
  Store,
  CheckCircle2,
  MapPin,
  Phone,
  LogOut,
  ArrowLeft,
} from 'lucide-react';

export const OffersPage: React.FC = () => {
  const { places, categories, navigateToView } = useApp();
  const [catFilter, setCatFilter] = useState('all');

  const offerPlaces = places
    .filter((p) => p.status === 'published' && (p.isPromoted || p.isFeatured))
    .filter((p) => (catFilter === 'all' ? true : p.categoryId === catFilter));

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'پیشنهادهای ویژه کجاقم' },
      ]}
      badge="پیشنهادهای برگزیده قم"
      title="پیشنهادهای ویژه و جایگاه‌های برتر کجاقم"
      subtitle="مجموعه‌ها و کسب‌وکارهای دارای جایگاه ویژه، کمپین فعال و خدمات منتخب در محله‌های مختلف شهر قم"
      maxWidthClass="max-w-7xl"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCatFilter('all')}
          className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
            catFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white text-slate-700 border-slate-200'
          }`}
        >
          همه پیشنهادها
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCatFilter(c.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-semibold border ${
              catFilter === c.id
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {c.title}
          </button>
        ))}
      </div>

      {offerPlaces.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {offerPlaces.map((place) => (
            <PlaceCard key={place.id} place={place} />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={<BadgePercent className="w-6 h-6" />}
          title="پیشنهاد ویژه‌ای در این دسته‌بندی ثبت نشده است"
          description="می‌توانید دسته‌بندی دیگری را انتخاب کنید یا تمام مکان‌های قم را ببینید."
          actionLabel="نمایش همه پیشنهادها"
          onAction={() => setCatFilter('all')}
        />
      )}
    </StaticPageLayout>
  );
};

export const AdvertisingPage: React.FC<{ onOpenSubmitModal: () => void }> = ({
  onOpenSubmitModal,
}) => {
  const { navigateToView } = useApp();

  const plans = [
    {
      name: 'حضور پایه (رایگان)',
      price: 'رایگان',
      desc: 'مناسب کسب‌وکارهای تازه ثبت‌شده برای حضور در نقشه و جستجوی محلی قم',
      features: ['صفحه اختصاصی با آدرس و نقشه', 'ثبت ساعات کاری هفتگی', 'دریافت نظرات کاربران'],
      tone: 'neutral' as const,
    },
    {
      name: 'پکیج ویژه (Featured)',
      price: formatToman(1950000),
      desc: 'افزایش دیده شدن در صفحه اول، نتایج جستجو و دسترسی به آمار تعاملات',
      features: ['نمایش در بخش مکان‌های برگزیده', 'پاسخ رسمی به نظرات کاربران', 'گزارش کلیک تماس و مسیریابی'],
      tone: 'teal' as const,
    },
    {
      name: 'پکیج سازمانی VIP',
      price: formatToman(4850000),
      desc: 'ویژه برندهای چندشعبه‌ای، رستوران‌ها، هتل‌ها و مراکز خرید مطرح قم',
      features: ['پین طلایی روی نقشه قم', 'مدیریت یکپارچه شعب', 'کمپین جایگاه اول دسته‌بندی + پشتیبانی اختصاصی'],
      tone: 'amber' as const,
    },
  ];

  const adSlots = [
    { title: 'پین طلایی نقشه و ردیف اول جستجو', duration: '۳۰ روزه', price: formatToman(1850000) },
    { title: 'جایگاه ویژه صفحه نخست کجاقم', duration: '۳۰ روزه', price: formatToman(2400000) },
    { title: 'پیشنهاد اول صفحه دسته‌بندی و محله', duration: '۱۴ روزه', price: formatToman(1200000) },
  ];

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'تبلیغات و معرفی کسب‌وکار' },
      ]}
      badge="پکیج‌های رشد کسب‌وکارهای قم"
      title="تبلیغات هدفمند و معرفی ویژه در کجاقم"
      subtitle="کسب‌وکار خود را دقیقاً در لحظه جستجوی شهروندان و زائران قم در بالای نتایج و روی نقشه نمایش دهید."
      maxWidthClass="max-w-6xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {plans.map((p) => (
          <div
            key={p.name}
            className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between space-y-5"
          >
            <div className="space-y-3">
              <StatusBadge tone={p.tone}>{p.name}</StatusBadge>
              <div className="text-2xl font-black text-slate-900 tabular-nums">{p.price}</div>
              <p className="text-xs text-slate-600 leading-relaxed">{p.desc}</p>
              <ul className="space-y-2 pt-3 border-t border-slate-100 text-xs text-slate-700">
                {p.features.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button
              type="button"
              onClick={() => navigateToView('business-portal')}
              className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition-colors"
            >
              خرید و مدیریت در پنل صاحب کسب‌وکار
            </button>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-base font-extrabold text-slate-900">
          <Megaphone className="w-5 h-5 text-teal-700" />
          <h2>جایگاه‌های تبلیغاتی نمایشی کجاقم</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {adSlots.map((slot) => (
            <div key={slot.title} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="text-xs font-bold text-slate-900">{slot.title}</div>
              <div className="text-[11px] text-slate-500">مدت: {slot.duration}</div>
              <div className="text-sm font-black text-teal-800 tabular-nums pt-1">{slot.price}</div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">
          نکته: قیمت‌ها و پرداخت‌های این پیش‌نمایش نمایشی هستند و در نسخه عملیاتی به درگاه پرداخت متصل می‌شوند.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={onOpenSubmitModal}
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
          >
            ثبت رایگان مکان جدید
          </button>
          <button
            type="button"
            onClick={() => navigateToView('contact')}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
          >
            درخواست مشاوره تبلیغات
          </button>
        </div>
      </div>
    </StaticPageLayout>
  );
};

export const UserAccountPage: React.FC = () => {
  const {
    publicUser,
    loginPublicUser,
    logoutPublicUser,
    neighborhoods,
    places,
    bookmarkedPlaceIds,
    reviews,
    submissions,
    navigateToPlace,
    navigateToView,
  } = useApp();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [neighborhoodId, setNeighborhoodId] = useState('salariyeh');

  const bookmarkedPlaces = places.filter((p) => bookmarkedPlaceIds.includes(p.id));
  const userReviews = publicUser
    ? reviews.filter((r) => r.authorName.includes(publicUser.name.split(' ')[0]))
    : [];

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'حساب کاربری شهروند' },
      ]}
      badge="پروفایل کاربر عمومی کجاقم"
      title="حساب کاربری، نشان‌شده‌ها و دیدگاه‌های من"
      subtitle="مدیریت مکان‌های ذخیره‌شده، نظرات ثبت‌شده و پیگیری درخواست‌های ثبت مکان در قم (نمایش تعاملی)"
      maxWidthClass="max-w-5xl"
    >
      {!publicUser ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-md mx-auto">
          <div className="flex items-center gap-2 text-base font-extrabold text-slate-900 mb-4">
            <User className="w-5 h-5 text-teal-700" />
            <h2>ورود یا ساخت حساب کاربری</h2>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim() || !phone.trim()) return;
              loginPublicUser({ name, phone, neighborhoodId });
            }}
            className="space-y-4 text-xs"
          >
            <div>
              <label className="block font-bold text-slate-700 mb-1">نام و نام خانوادگی *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="مثال: علی حسینی"
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">شماره موبایل *</label>
              <input
                type="tel"
                required
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09120000000"
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-left"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">محله پیش‌فرض در قم</label>
              <select
                value={neighborhoodId}
                onChange={(e) => setNeighborhoodId(e.target.value)}
                className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg"
              >
                {neighborhoods.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold"
            >
              ورود به حساب کاربری
            </button>
          </form>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-700 text-white font-black text-lg flex items-center justify-center">
                {publicUser.name.charAt(0)}
              </div>
              <div>
                <h2 className="text-base font-extrabold text-slate-900">{publicUser.name}</h2>
                <div className="text-xs text-slate-500 tabular-nums mt-0.5">
                  {publicUser.phone} · عضویت از {publicUser.joinedAt}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={logoutPublicUser}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>خروج از حساب</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                  <Bookmark className="w-4 h-4 text-amber-500" />
                  <span>مکان‌های ذخیره‌شده ({bookmarkedPlaces.length})</span>
                </div>
                <button
                  type="button"
                  onClick={() => navigateToView('bookmarks')}
                  className="text-xs font-bold text-teal-700"
                >
                  مشاهده همه
                </button>
              </div>
              {bookmarkedPlaces.length > 0 ? (
                <div className="space-y-2">
                  {bookmarkedPlaces.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => navigateToPlace(p.id)}
                      className="w-full p-2.5 rounded-xl bg-slate-50 hover:bg-teal-50 border border-slate-100 text-right flex items-center justify-between"
                    >
                      <span className="text-xs font-bold text-slate-900">{p.title}</span>
                      <span className="text-[11px] text-slate-500">{p.neighborhood}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4">هنوز مکانی را ذخیره نکرده‌اید.</p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Star className="w-4 h-4 text-amber-500" />
                <span>نظرات من ({userReviews.length}) و وضعیت پیشنهادهای مکان</span>
              </div>
              {userReviews.map((r) => (
                <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1">
                  <div className="font-bold text-slate-900">امتیاز {r.rating} ستاره · {r.date}</div>
                  <p className="text-slate-600">{r.comment}</p>
                </div>
              ))}
              {submissions.slice(0, 2).map((sub) => (
                <div key={sub.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs flex items-center justify-between">
                  <span className="font-semibold text-slate-800">{sub.businessName}</span>
                  <StatusBadge tone={sub.status === 'approved' ? 'emerald' : sub.status === 'rejected' ? 'rose' : 'amber'}>
                    {sub.status === 'approved' ? 'منتشر شده' : sub.status === 'rejected' ? 'نیازمند اصلاح' : 'در حال بررسی'}
                  </StatusBadge>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </StaticPageLayout>
  );
};

export const BrandProfilePage: React.FC = () => {
  const {
    owners,
    places,
    branches,
    selectedBrandOwnerId,
    navigateToPlace,
    navigateToView,
  } = useApp();

  const owner = owners.find((o) => o.id === selectedBrandOwnerId) || owners[0];
  const ownerPlaces = places.filter((p) => p.status === 'published' && p.ownerId === owner?.id);
  const ownerBranches = branches.filter((b) => b.ownerId === owner?.id);

  if (!owner) return null;

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'مکان‌ها و اصناف', onClick: () => navigateToView('explore') },
        { label: owner.brandName || owner.name },
      ]}
      badge="پروفایل برند و شعب رسمی در قم"
      title={owner.brandName || owner.name}
      subtitle={`مدیریت مجموعه: ${owner.name} · عضویت در کجاقم از ${owner.joinedAt}`}
      maxWidthClass="max-w-7xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Store className="w-4 h-4 text-teal-700" />
                <h2>شعب فعال این برند ({ownerBranches.length})</h2>
              </div>
              <StatusBadge tone={owner.planType === 'vip' ? 'teal' : 'neutral'}>
                {owner.planType === 'vip' ? 'برند تاییدشده VIP' : 'برند تاییدشده'}
              </StatusBadge>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ownerBranches.map((br) => (
                <div key={br.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">{br.title}</span>
                    {br.isPrimary && <StatusBadge tone="teal">شعبه مرکزی</StatusBadge>}
                  </div>
                  <div className="text-slate-600 flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-0.5" />
                    <span>{br.address}</span>
                  </div>
                  <div className="text-slate-600 flex items-center gap-1.5 tabular-nums">
                    <Phone className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                    <span>{br.phone} · {br.workingHoursLabel}</span>
                  </div>
                  {br.placeId && (
                    <button
                      type="button"
                      onClick={() => navigateToPlace(br.placeId!)}
                      className="text-teal-700 font-bold inline-flex items-center gap-1 pt-1"
                    >
                      <span>مشاهده صفحه شعبه</span>
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {ownerPlaces.map((p) => (
              <PlaceCard key={p.id} place={p} />
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h3 className="text-xs font-extrabold text-slate-900">نقشه شعب {owner.brandName || owner.name} در قم</h3>
          <InteractiveQomMap
            places={ownerPlaces}
            onSelectPlace={(id) => navigateToPlace(id)}
            heightClass="h-[360px]"
          />
        </div>
      </div>
    </StaticPageLayout>
  );
};
