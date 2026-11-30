import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { AdSlotType, BusinessOwner, Place, TicketCategory, TicketStatus } from '../../types';
import { formatToman, isPromotionExpired } from '../../utils/geoAndSearch';
import { StatusBadge } from '../ui/Primitives';
import {
  BadgeCheck,
  Bell,
  CheckCheck,
  CheckCircle2,
  Edit,
  Eye,
  Info,
  Megaphone,
  MessageSquare,
  Paperclip,
  Receipt,
  Send,
  Settings,
  Sparkles,
} from 'lucide-react';

export const PLAN_PACKAGES: Array<{
  id: 'free' | 'featured' | 'vip';
  name: string;
  tagline: string;
  monthlyPrice: number;
  features: string[];
}> = [
  {
    id: 'free',
    name: 'پلن پایه (رایگان)',
    tagline: 'حضور استاندارد در دایرکتوری و نقشه شهر قم',
    monthlyPrice: 0,
    features: [
      'نمایش صفحه معرفی و اطلاعات تماس استاندارد',
      'دریافت نظرات کاربران و پاسخ با نشان مالک کسب‌وکار',
      'مشاهده آمار بازدید و کلیک تماس در پنل اختصاصی',
    ],
  },
  {
    id: 'featured',
    name: 'پلن ویژه (Featured)',
    tagline: 'دیده شدن بیشتر در جستجوها و صفحات محله',
    monthlyPrice: 950000,
    features: [
      'نمایش نشان کسب‌وکار تاییدشده و اولویت بالاتر در نتایج جستجو',
      'گزارش تحلیلی سرنخ‌های تماس، مسیریابی و شبکه‌های اجتماعی',
      'پشتیبانی تیکتی با اولویت بررسی اصلاحات صفحه',
    ],
  },
  {
    id: 'vip',
    name: 'پلن سازمانی VIP',
    tagline: 'حداکثر دیده‌شدن برای برندها و مجموعه‌های چندشعبه‌ای',
    monthlyPrice: 1850000,
    features: [
      'پین طلایی متمایز روی نقشه تعاملی شهر قم',
      'اولویت نخست در دسته‌بندی مرتبط و پیشنهادهای اطراف حرم و سالاریه',
      'تخفیف ۲۰٪ روی خرید جایگاه‌های تبلیغاتی بنری و صفحه نخست',
    ],
  },
];

export const AD_SLOTS: Array<{
  id: AdSlotType;
  title: string;
  subtitle: string;
  dailyBasePrice: number;
  placementHint: string;
}> = [
  {
    id: 'map_pin_vip',
    title: 'پین طلایی نقشه و ردیف اول جستجو',
    subtitle: 'نمایش با نشان ویژه در نقشه تعاملی قم و صدر نتایج جستجوی کاربران',
    dailyBasePrice: 95000,
    placementHint: 'مناسب برای جذب مراجعان حضوری و گردشگران اطراف محله',
  },
  {
    id: 'homepage_featured',
    title: 'جایگاه ویژه صفحه نخست',
    subtitle: 'قرارگیری در بخش برگزیده‌های صفحه اول کجاقم با نشان تبلیغاتی',
    dailyBasePrice: 120000,
    placementHint: 'پربازدیدترین نقطه ورودی پلتفرم برای معرفی برند و شعب',
  },
  {
    id: 'category_top',
    title: 'پیشنهاد اول دسته‌بندی و محله',
    subtitle: 'نمایش ثابت در بالای فهرست دسته‌بندی تخصصی و صفحه محله مرتبط',
    dailyBasePrice: 80000,
    placementHint: 'هدف‌گیری دقیق کاربرانی که در دسته صنفی شما جستجو می‌کنند',
  },
];

const TICKET_CATEGORY_LABELS: Record<TicketCategory, string> = {
  content_edit: 'درخواست اصلاح متن، ساعت کاری یا اطلاعات صفحه',
  billing: 'امور مالی، پلن و جایگاه تبلیغاتی',
  event_request: 'درخواست ثبت رویداد یا جشنواره جدید',
  technical: 'پشتیبانی فنی و اتصال شعب',
};

const TICKET_STATUS_META: Record<TicketStatus, { label: string; cls: string }> = {
  open: { label: 'در انتظار بررسی', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_progress: { label: 'در حال انجام', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  answered: { label: 'پاسخ داده شده', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  closed: { label: 'بسته شده', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const PortalPlansAndAdsSection: React.FC<{
  mode: 'plans' | 'ads';
  owner: BusinessOwner;
  ownerPlaces: Place[];
  selectedAdPlaceId: string;
  setSelectedAdPlaceId: (id: string) => void;
  onShowNotice: (msg: string) => void;
}> = ({ mode, owner, ownerPlaces, selectedAdPlaceId, setSelectedAdPlaceId, onShowNotice }) => {
  const { orders, purchaseOwnerPlan, purchaseAdPlacement } = useApp();
  const [planDurationMonths, setPlanDurationMonths] = useState<1 | 3 | 12>(3);
  const [selectedAdSlot, setSelectedAdSlot] = useState<AdSlotType>('map_pin_vip');
  const [adDurationDays, setAdDurationDays] = useState<7 | 14 | 30>(14);

  const ownerOrders = orders.filter((o) => o.ownerId === owner.id);

  const calcPlanTotal = (monthlyPrice: number, months: 1 | 3 | 12) => {
    if (monthlyPrice === 0) return 0;
    const mult = months === 3 ? 0.85 : months === 12 ? 0.7 : 1;
    return Math.round(monthlyPrice * months * mult);
  };

  const calcAdTotal = (dailyPrice: number, days: 7 | 14 | 30) => {
    const discount = days === 30 ? 0.8 : days === 14 ? 0.9 : 1;
    const vipDiscount = owner.planType === 'vip' ? 0.8 : 1;
    return Math.round(dailyPrice * days * discount * vipDiscount);
  };

  if (mode === 'plans') {
    return (
      <div className="space-y-6">
        <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-sky-700 shrink-0" />
          <span>
            در این پیش‌نمایش، دکمه‌های خرید و تمدید پلن فرآیند ثبت سفارش را به صورت شبیه‌سازی‌شده نمایش می‌دهند و اتصال واقعی به درگاه بانکی وجود ندارد.
          </span>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-lg font-black text-slate-900">انتخاب و خرید پلن اشتراک کسب‌وکار</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                با ارتقای پلن، اولویت نمایش، امکانات تحلیلی و تخفیف تبلیغات روی شعب متصل فعال می‌شود.
              </p>
            </div>
            <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl text-xs">
              {[
                { months: 1 as const, label: '۱ ماهه' },
                { months: 3 as const, label: '۳ ماهه (۱۵٪ تخفیف)' },
                { months: 12 as const, label: '۱۲ ماهه (۳۰٪ تخفیف)' },
              ].map((opt) => (
                <button
                  key={opt.months}
                  type="button"
                  onClick={() => setPlanDurationMonths(opt.months)}
                  className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
                    planDurationMonths === opt.months
                      ? 'bg-white text-teal-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {PLAN_PACKAGES.map((pkg) => {
              const isCurrent = owner.planType === pkg.id;
              const totalAmount = calcPlanTotal(pkg.monthlyPrice, planDurationMonths);
              const isVip = pkg.id === 'vip';
              return (
                <div
                  key={pkg.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between space-y-5 ${
                    isVip
                      ? 'border-amber-300 bg-amber-50/30'
                      : isCurrent
                      ? 'border-teal-500 bg-teal-50/20'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black text-slate-900">{pkg.name}</span>
                      {isCurrent && <StatusBadge tone="teal">پلن فعلی</StatusBadge>}
                    </div>
                    <p className="text-xs text-slate-500">{pkg.tagline}</p>

                    <div className="pt-2 border-t border-slate-200/70">
                      {totalAmount === 0 ? (
                        <div className="text-2xl font-black text-slate-900">رایگان</div>
                      ) : (
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl font-black text-slate-900 tabular-nums">
                            {totalAmount.toLocaleString('fa-IR')}
                          </span>
                          <span className="text-xs text-slate-500">تومان / {planDurationMonths} ماه</span>
                        </div>
                      )}
                    </div>

                    <ul className="space-y-2 text-xs text-slate-700 pt-1">
                      {pkg.features.map((f, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {pkg.id === 'free' ? (
                    <div className="py-2.5 text-center text-xs font-semibold text-slate-500 bg-slate-100 rounded-xl">
                      پلن پایه همیشه فعال است
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const order = purchaseOwnerPlan(owner.id, pkg.id as 'featured' | 'vip', planDurationMonths, totalAmount);
                        onShowNotice(`سفارش آزمایشی ثبت شد: ${order.title} برای حساب شما فعال گردید.`);
                      }}
                      className={`w-full py-2.5 rounded-xl text-xs font-bold transition-colors ${
                        isVip ? 'bg-amber-600 hover:bg-amber-700 text-white' : 'bg-teal-700 hover:bg-teal-800 text-white'
                      }`}
                    >
                      {isCurrent ? 'تمدید همین پلن (دمو)' : `ثبت و فعال‌سازی ${pkg.name} (دمو)`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Invoices */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Receipt className="w-4 h-4 text-teal-700" />
            <span>فاکتورها و سوابق خرید پلن و تبلیغات ({ownerOrders.length})</span>
          </div>
          {ownerOrders.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="p-3">شرح سفارش</th>
                    <th className="p-3">نوع</th>
                    <th className="p-3">مبلغ</th>
                    <th className="p-3">تاریخ / اعتبار</th>
                    <th className="p-3">وضعیت</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ownerOrders.map((ord) => (
                    <tr key={ord.id}>
                      <td className="p-3 font-bold text-slate-900">{ord.title}</td>
                      <td className="p-3 text-slate-600">
                        {ord.kind === 'plan' ? 'خرید پلن' : 'جایگاه تبلیغاتی'}
                      </td>
                      <td className="p-3 font-bold text-slate-900 tabular-nums">
                        {formatToman(ord.amountToman)}
                      </td>
                      <td className="p-3 text-slate-500">
                        {ord.createdAt} · {ord.expiresAt}
                      </td>
                      <td className="p-3">
                        <StatusBadge tone="emerald">فعال‌شده (پیش‌نمایش)</StatusBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-slate-500">هنوز سفارشی ثبت نشده است.</p>
          )}
        </div>
      </div>
    );
  }

  // Ad Placement Tab
  const handleBuyAdSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedAdPlaceId || ownerPlaces[0]?.id;
    if (!targetId) return;
    const slotInfo = AD_SLOTS.find((s) => s.id === selectedAdSlot) || AD_SLOTS[0];
    const total = calcAdTotal(slotInfo.dailyBasePrice, adDurationDays);
    const order = purchaseAdPlacement(owner.id, targetId, selectedAdSlot, adDurationDays, total);
    onShowNotice(`جایگاه تبلیغاتی آزمایشی فعال شد: ${order.title}`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleBuyAdSlot}
        className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-5 text-xs"
      >
        <div>
          <h2 className="text-lg font-black text-slate-900">خرید جایگاه تبلیغاتی (شبیه‌سازی پیش‌نمایش)</h2>
          <p className="text-slate-500 mt-0.5">
            جایگاه تبلیغاتی مستقیماً روی یکی از کسب‌وکارهای متصل به پنل شما اعمال می‌شود.
          </p>
        </div>

        {ownerPlaces.length === 0 ? (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
            ابتدا باید ادمین اصلی صفحه کسب‌وکار شما را به این پنل متصل کند تا بتوانید برای آن جایگاه تبلیغاتی بخرید.
          </div>
        ) : (
          <>
            <div>
              <label className="block font-bold text-slate-700 mb-1.5">۱. انتخاب کسب‌وکار هدف:</label>
              <select
                value={selectedAdPlaceId || ownerPlaces[0]?.id}
                onChange={(e) => setSelectedAdPlaceId(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl font-semibold text-slate-900"
              >
                {ownerPlaces.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.neighborhood})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="block font-bold text-slate-700">۲. نوع جایگاه تبلیغاتی:</label>
              {AD_SLOTS.map((slot) => {
                const total = calcAdTotal(slot.dailyBasePrice, adDurationDays);
                const selected = selectedAdSlot === slot.id;
                return (
                  <label
                    key={slot.id}
                    className={`block p-4 rounded-xl border cursor-pointer transition-colors ${
                      selected ? 'border-teal-600 bg-teal-50/40' : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="radio"
                          name="adSlot"
                          checked={selected}
                          onChange={() => setSelectedAdSlot(slot.id)}
                          className="mt-1 accent-teal-700"
                        />
                        <div>
                          <div className="font-bold text-slate-900 text-sm">{slot.title}</div>
                          <div className="text-slate-600 mt-0.5">{slot.subtitle}</div>
                          <div className="text-[11px] text-teal-700 mt-1">{slot.placementHint}</div>
                        </div>
                      </div>
                      <div className="text-left shrink-0">
                        <div className="font-black text-slate-900 text-sm tabular-nums">
                          {total.toLocaleString('fa-IR')} ت
                        </div>
                        <div className="text-[10px] text-slate-500">برای {adDurationDays} روز</div>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {[
                { days: 7 as const, label: '۷ روزه' },
                { days: 14 as const, label: '۱۴ روزه (۱۰٪ تخفیف)' },
                { days: 30 as const, label: '۳۰ روزه (۲۰٪ تخفیف)' },
              ].map((d) => (
                <button
                  key={d.days}
                  type="button"
                  onClick={() => setAdDurationDays(d.days)}
                  className={`py-2.5 px-3 rounded-xl border font-bold transition-colors ${
                    adDurationDays === d.days
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {owner.planType === 'vip' && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-700 shrink-0" />
                <span>تخفیف ۲۰٪ ویژه دارندگان پلن VIP اعمال شده است.</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl text-sm"
            >
              ثبت سفارش و فعال‌سازی آزمایشی جایگاه تبلیغاتی
            </button>
          </>
        )}
      </form>

      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-3 text-xs">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
          <Megaphone className="w-4 h-4 text-teal-700" />
          <span>وضعیت جایگاه‌های تبلیغاتی کسب‌وکارهای شما</span>
        </h3>
        {ownerPlaces.map((p) => {
          const expired = isPromotionExpired(p);
          return (
            <div key={p.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">{p.title}</span>
                {p.isPromoted && !expired ? (
                  <StatusBadge tone="emerald">تبلیغ فعال</StatusBadge>
                ) : expired ? (
                  <StatusBadge tone="rose">منقضی‌شده</StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">عادی</StatusBadge>
                )}
              </div>
              {p.promotionExpiresAt && (
                <div className="text-[11px] text-slate-500">اعتبار ثبت‌شده: {p.promotionExpiresAt}</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const PortalReviewsSection: React.FC<{
  owner: BusinessOwner;
  ownerPlaces: Place[];
  onShowNotice: (msg: string) => void;
}> = ({ owner, ownerPlaces, onShowNotice }) => {
  const { reviews, places, replyToReview, navigateToPlace } = useApp();
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [reviewPlaceFilter, setReviewPlaceFilter] = useState<string>('all');
  const [reviewStatusFilter, setReviewStatusFilter] = useState<'all' | 'unanswered' | 'answered'>('all');

  const ownerPlaceIds = ownerPlaces.map((p) => p.id);
  const ownerReviews = reviews.filter((r) => ownerPlaceIds.includes(r.placeId) && r.status === 'approved');
  const filtered = ownerReviews
    .filter((r) => (reviewPlaceFilter === 'all' ? true : r.placeId === reviewPlaceFilter))
    .filter((r) =>
      reviewStatusFilter === 'unanswered'
        ? !r.ownerReply
        : reviewStatusFilter === 'answered'
        ? Boolean(r.ownerReply)
        : true
    );

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
        <div>
          <h2 className="text-base font-black text-slate-900 flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-teal-700" />
            <span>مدیریت و پاسخ‌گویی به نظرات مشتریان ({ownerReviews.length})</span>
          </h2>
          <p className="text-slate-500 mt-0.5">
            پاسخ‌های شما در صفحه عمومی با نشان رسمی «پاسخ توسط مالک کسب و کار» نمایش داده می‌شود.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {ownerPlaces.length > 1 && (
            <select
              value={reviewPlaceFilter}
              onChange={(e) => setReviewPlaceFilter(e.target.value)}
              className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
            >
              <option value="all">همه کسب‌وکارهای متصل</option>
              {ownerPlaces.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {[
              { id: 'all', label: 'همه' },
              { id: 'unanswered', label: 'در انتظار پاسخ' },
              { id: 'answered', label: 'پاسخ داده‌شده' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setReviewStatusFilter(st.id as 'all' | 'unanswered' | 'answered')}
                className={`px-3 py-1.5 rounded-lg font-bold ${
                  reviewStatusFilter === st.id ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
          نظری مطابق فیلتر انتخابی یافت نشد.
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((rev) => {
            const place = places.find((p) => p.id === rev.placeId);
            const isEditing = editingReplyId === rev.id;
            return (
              <div key={rev.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-slate-900 text-sm">{rev.authorName}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-bold text-teal-700">{place?.title}</span>
                    <span className="text-[11px] text-slate-400">{rev.date}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-amber-600 font-bold tabular-nums">{rev.rating} از ۵ ستاره</span>
                    {place && (
                      <button
                        type="button"
                        onClick={() => navigateToPlace(place.id)}
                        className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>مشاهده در صفحه عمومی</span>
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-slate-700 leading-relaxed text-sm">{rev.comment}</p>

                {rev.ownerReply && !isEditing ? (
                  <div className="p-3.5 rounded-xl bg-teal-50/90 border border-teal-200 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-700 text-white text-[10px] font-bold">
                          <BadgeCheck className="w-3 h-3" />
                          <span>پاسخ توسط مالک کسب و کار</span>
                        </span>
                        <span className="font-bold text-teal-900">
                          {rev.ownerReplyAuthor || owner.brandName || owner.name}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReplyId(rev.id);
                          setReplyDrafts((prev) => ({ ...prev, [rev.id]: rev.ownerReply || '' }));
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-800"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>ویرایش پاسخ</span>
                      </button>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{rev.ownerReply}</p>
                  </div>
                ) : (
                  <div className="space-y-2 pt-1">
                    <textarea
                      rows={2}
                      placeholder="پاسخ رسمی خود را بنویسید (با تگ «پاسخ توسط مالک کسب و کار» منتشر می‌شود)..."
                      value={replyDrafts[rev.id] || ''}
                      onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [rev.id]: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    <div className="flex justify-end gap-2">
                      {isEditing && (
                        <button
                          type="button"
                          onClick={() => setEditingReplyId(null)}
                          className="px-4 py-2 bg-slate-100 rounded-xl font-semibold"
                        >
                          انصراف
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const txt = (replyDrafts[rev.id] || '').trim();
                          if (!txt) return;
                          replyToReview(rev.id, txt, {
                            by: 'owner',
                            author: owner.brandName || owner.name,
                          });
                          setEditingReplyId(null);
                          onShowNotice('پاسخ شما با تگ «پاسخ توسط مالک کسب و کار» منتشر شد.');
                        }}
                        className="px-5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{rev.ownerReply ? 'ذخیره ویرایش' : 'انتشار پاسخ مالک'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const PortalTicketsAndNotifsSection: React.FC<{
  mode: 'tickets' | 'notifications' | 'settings';
  owner: BusinessOwner;
  ownerPlaces: Place[];
  ticketCategory: TicketCategory;
  setTicketCategory: (c: TicketCategory) => void;
  ticketPlaceId: string;
  setTicketPlaceId: (id: string) => void;
  ticketSubject: string;
  setTicketSubject: (s: string) => void;
  onShowNotice: (msg: string) => void;
}> = ({
  mode,
  owner,
  ownerPlaces,
  ticketCategory,
  setTicketCategory,
  ticketPlaceId,
  setTicketPlaceId,
  ticketSubject,
  setTicketSubject,
  onShowNotice,
}) => {
  const {
    tickets,
    places,
    portalNotifications,
    createSupportTicket,
    replyToSupportTicket,
    markNotificationRead,
    markAllNotificationsRead,
    updateOwner,
  } = useApp();

  const [ticketPriority, setTicketPriority] = useState<'normal' | 'urgent'>('normal');
  const [ticketMessage, setTicketMessage] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState('');
  const [ticketReplyInput, setTicketReplyInput] = useState('');

  // Settings form
  const [ownerEmail, setOwnerEmail] = useState(owner.email || '');
  const [ownerBrand, setOwnerBrand] = useState(owner.brandName || '');

  const ownerTickets = tickets.filter((t) => t.ownerId === owner.id);
  const activeTicket = ownerTickets.find((t) => t.id === selectedTicketId) || ownerTickets[0] || null;
  const ownerNotifs = portalNotifications.filter((n) => n.ownerId === owner.id);

  if (mode === 'notifications') {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2 font-black text-base text-slate-900">
            <Bell className="w-4 h-4 text-teal-700" />
            <span>اعلان‌ها و پیام‌های سیستم ({ownerNotifs.length})</span>
          </div>
          {ownerNotifs.some((n) => !n.read) && (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(owner.id)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg inline-flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>علامت‌گذاری همه به عنوان خوانده‌شده</span>
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {ownerNotifs.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.read && markNotificationRead(n.id)}
              className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                n.read ? 'bg-slate-50 border-slate-200' : 'bg-teal-50/70 border-teal-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">{n.title}</span>
                <span className="text-[11px] text-slate-400">{n.createdAt}</span>
              </div>
              <p className="text-slate-600 mt-1">{n.body}</p>
            </div>
          ))}
          {ownerNotifs.length === 0 && (
            <p className="text-slate-500 py-6 text-center">اعلانی برای حساب شما ثبت نشده است.</p>
          )}
        </div>
      </div>
    );
  }

  if (mode === 'settings') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          updateOwner(owner.id, { email: ownerEmail.trim() || undefined, brandName: ownerBrand.trim() || owner.name });
          onShowNotice('تنظیمات حساب پنل ذخیره شد.');
        }}
        className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl space-y-4 text-xs"
      >
        <div className="flex items-center gap-2 font-black text-base text-slate-900">
          <Settings className="w-4 h-4 text-teal-700" />
          <span>تنظیمات حساب و اطلاعات پنل</span>
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">نام برند / عنوان پنل:</label>
          <input
            type="text"
            value={ownerBrand}
            onChange={(e) => setOwnerBrand(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>
        <div>
          <label className="block font-bold text-slate-700 mb-1">ایمیل دریافت گزارش و فاکتور:</label>
          <input
            type="email"
            dir="ltr"
            placeholder="owner@business.ir"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-left"
          />
        </div>
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600">
          شماره موبایل اصلی پنل (<span dir="ltr">{owner.phone}</span>) و کد دسترسی فقط توسط ادمین اصلی سیستم قابل تغییر است.
        </div>
        <button type="submit" className="px-6 py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl">
          ذخیره تنظیمات
        </button>
      </form>
    );
  }

  // Tickets Tab
  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    const created = createSupportTicket({
      ownerId: owner.id,
      placeId: ticketPlaceId || undefined,
      subject: ticketSubject,
      category: ticketCategory,
      priority: ticketPriority,
      initialMessage: ticketMessage,
      attachmentName: attachmentName.trim() || undefined,
    });
    setSelectedTicketId(created.id);
    setTicketSubject('');
    setTicketMessage('');
    setAttachmentName('');
    onShowNotice(`تیکت #${created.id} ثبت و به تیم پشتیبانی/سردبیری ارجاع شد.`);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleCreateTicket}
        className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-xs"
      >
        <div>
          <h2 className="text-base font-black text-slate-900">ارسال تیکت جدید به مدیریت / سردبیر</h2>
          <p className="text-slate-500 mt-0.5">
            درخواست اصلاح متن صفحه، به‌روزرسانی ساعات کاری، افزودن تصاویر یا امور مالی را اینجا ثبت کنید.
          </p>
        </div>

        <select
          value={ticketCategory}
          onChange={(e) => setTicketCategory(e.target.value as TicketCategory)}
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
        >
          {(Object.keys(TICKET_CATEGORY_LABELS) as TicketCategory[]).map((cat) => (
            <option key={cat} value={cat}>
              {TICKET_CATEGORY_LABELS[cat]}
            </option>
          ))}
        </select>

        {ownerPlaces.length > 0 && (
          <select
            value={ticketPlaceId}
            onChange={(e) => setTicketPlaceId(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          >
            <option value="">عمومی / همه کسب‌وکارها</option>
            {ownerPlaces.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTicketPriority('normal')}
            className={`py-2 rounded-xl border font-bold ${
              ticketPriority === 'normal'
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            اولویت عادی
          </button>
          <button
            type="button"
            onClick={() => setTicketPriority('urgent')}
            className={`py-2 rounded-xl border font-bold ${
              ticketPriority === 'urgent'
                ? 'border-rose-600 bg-rose-50 text-rose-700'
                : 'border-slate-200 bg-slate-50 text-slate-600'
            }`}
          >
            اولویت فوری
          </button>
        </div>

        <input
          type="text"
          required
          placeholder="عنوان تیکت..."
          value={ticketSubject}
          onChange={(e) => setTicketSubject(e.target.value)}
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
        />

        <textarea
          rows={4}
          required
          placeholder="متن دقیق پیشنهادی یا توضیحات خود را برای بررسی سردبیر/پشتیبانی بنویسید..."
          value={ticketMessage}
          onChange={(e) => setTicketMessage(e.target.value)}
          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
        />

        <div className="relative">
          <Paperclip className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="نام فایل پیوست یا لینک عکس پیشنهادی (اختیاری - پیش‌نمایش)"
            value={attachmentName}
            onChange={(e) => setAttachmentName(e.target.value)}
            className="w-full pr-8 pl-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
          />
        </div>

        <button
          type="submit"
          className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center justify-center gap-1.5"
        >
          <Send className="w-3.5 h-3.5" />
          <span>ارسال تیکت</span>
        </button>
      </form>

      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
          <div className="p-4 font-bold text-sm text-slate-900">تیکت‌های ثبت‌شده شما ({ownerTickets.length})</div>
          {ownerTickets.map((t) => {
            const place = places.find((p) => p.id === t.placeId);
            const meta = TICKET_STATUS_META[t.status];
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTicketId(t.id)}
                className={`w-full p-4 text-right flex items-start justify-between gap-3 ${
                  activeTicket?.id === t.id ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    #{t.id} · {t.subject}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {TICKET_CATEGORY_LABELS[t.category]}
                    {place ? ` · ${place.title}` : ''} · {t.updatedAt}
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${meta.cls}`}>
                  {meta.label}
                </span>
              </button>
            );
          })}
          {ownerTickets.length === 0 && (
            <div className="p-6 text-center text-xs text-slate-500">هنوز تیکتی ثبت نکرده‌اید.</div>
          )}
        </div>

        {activeTicket && (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="font-black text-sm text-slate-900">{activeTicket.subject}</div>
                <div className="text-[11px] text-slate-500">کد #{activeTicket.id}</div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  TICKET_STATUS_META[activeTicket.status].cls
                }`}
              >
                {TICKET_STATUS_META[activeTicket.status].label}
              </span>
            </div>

            <div className="space-y-3 max-h-72 overflow-y-auto">
              {activeTicket.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-3.5 rounded-xl border ${
                    msg.senderRole === 'admin' ? 'bg-teal-50/70 border-teal-200' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900">{msg.senderName}</span>
                    <span className="text-[10px] text-slate-400">{msg.createdAt}</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{msg.body}</p>
                  {msg.attachmentName && (
                    <div className="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                      <Paperclip className="w-3 h-3" />
                      <span>{msg.attachmentName}</span>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {activeTicket.status !== 'closed' && (
              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <input
                  type="text"
                  placeholder="ارسال پیام تکمیلی..."
                  value={ticketReplyInput}
                  onChange={(e) => setTicketReplyInput(e.target.value)}
                  className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!ticketReplyInput.trim()) return;
                    replyToSupportTicket(activeTicket.id, 'owner', owner.name, ticketReplyInput);
                    setTicketReplyInput('');
                    onShowNotice('پیام شما در تیکت ثبت شد.');
                  }}
                  className="px-4 py-2 bg-teal-700 text-white font-bold rounded-xl"
                >
                  ارسال
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
