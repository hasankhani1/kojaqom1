import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StaticPageLayout } from '../ui/Primitives';
import {
  Phone,
  Mail,
  MapPin,
  Send,
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  Store,
  ShieldCheck,
} from 'lucide-react';

export const AboutPage: React.FC = () => {
  const { navigateToView, places, categories, neighborhoods } = useApp();

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'درباره کجاقم' },
      ]}
      badge="معرفی پلتفرم شهری قم"
      title="راهنمای دیجیتال کشف مکان‌ها، اصناف و تاریخ کهن‌شهر قم"
      subtitle="کجاقم مرجع دقیق و به‌روز معرفی ظرفیت‌های گردشگری، تاریخی، رستورانی، مراکز خرید و خدمات تخصصی در محله‌های شهر قم است."
      maxWidthClass="max-w-4xl"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <p className="text-sm sm:text-base text-slate-700 leading-loose text-justify">
          ما باور داریم شهر قم فراتر از مسیرهای معمول روزمره، پر از یادگارهای معماری، کارگاه‌های سوهان‌‌پزی اصیل، کافه‌ها و کسب‌وکارهای باکیفیتی است که شایسته دیده شدن با اطلاعات دقیق، نقشه تعاملی و نظرات واقعی کاربران هستند.
        </p>

        <div className="grid grid-cols-3 gap-4 py-6 border-y border-slate-100 text-center">
          <div>
            <div className="text-2xl font-black text-teal-700 tabular-nums">{places.length}+</div>
            <div className="text-xs text-slate-500 mt-1">مکان و کسب‌وکار</div>
          </div>
          <div>
            <div className="text-2xl font-black text-teal-700 tabular-nums">{categories.length}</div>
            <div className="text-xs text-slate-500 mt-1">شاخه موضوعی</div>
          </div>
          <div>
            <div className="text-2xl font-black text-teal-700 tabular-nums">{neighborhoods.length}</div>
            <div className="text-xs text-slate-500 mt-1">محله پوشش‌داده‌شده</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => navigateToView('explore')}
            className="px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl"
          >
            مشاهده فهرست مکان‌ها
          </button>
          <button
            onClick={() => navigateToView('guide')}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl"
          >
            راهنمای ثبت کسب‌وکار
          </button>
          <button
            onClick={() => navigateToView('contact')}
            className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl"
          >
            تماس با تیم کجاقم
          </button>
        </div>
      </div>
    </StaticPageLayout>
  );
};

export const ContactPage: React.FC = () => {
  const { siteSettings, addContactMessage, navigateToView } = useApp();
  const [name, setName] = useState('');
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !emailOrPhone.trim() || !message.trim()) return;
    addContactMessage({
      name: name.trim(),
      emailOrPhone: emailOrPhone.trim(),
      subject: subject.trim() || 'پیام عمومی',
      message: message.trim(),
    });
    setSent(true);
    setName('');
    setEmailOrPhone('');
    setSubject('');
    setMessage('');
    setTimeout(() => setSent(false), 4000);
  };

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'تماس با ما' },
      ]}
      badge="پشتیبانی و ارتباطات"
      title="تماس با تیم کجاقم"
      subtitle="برای گزارش اطلاعات نادرست مکان‌ها، پیشنهاد همکاری، تبلیغات هدفمند یا راهنمایی ثبت کسب‌وکار با ما در ارتباط باشید."
      maxWidthClass="max-w-5xl"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5 h-fit">
          <h2 className="text-base font-extrabold text-slate-900">اطلاعات تماس مستقیم</h2>
          <div className="space-y-4 pt-2 border-t border-slate-100 text-xs text-slate-700">
            <div className="flex items-center gap-3">
              <Phone className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="tabular-nums font-semibold" dir="ltr">
                {siteSettings.contactPhone}
              </span>
            </div>
            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-teal-700 shrink-0" />
              <span className="font-semibold">{siteSettings.contactEmail}</span>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
              <span>قم، بلوار امین، ساختمان مرکز نوآوری گردشگری شهری</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8">
          <h2 className="text-lg font-bold text-slate-900 mb-4">ارسال پیام به پشتیبانی و CRM</h2>
          {sent ? (
            <div className="py-10 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <div className="text-sm font-bold text-slate-900">پیام شما با موفقیت ارسال شد</div>
              <p className="text-xs text-slate-500">
                کارشناسان پشتیبانی در اولین فرصت با شما تماس خواهند گرفت.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نام و نام خانوادگی: *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">شماره تماس یا ایمیل: *</label>
                  <input
                    type="text"
                    required
                    value={emailOrPhone}
                    onChange={(e) => setEmailOrPhone(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">موضوع پیام:</label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="پیشنهاد، انتقاد، درخواست همکاری..."
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">متن پیام: *</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3 bg-teal-700 hover:bg-teal-800 text-white font-bold rounded-xl inline-flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>ارسال پیام</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </StaticPageLayout>
  );
};

export const TermsPage: React.FC = () => {
  const { navigateToView } = useApp();

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'قوانین و ضوابط' },
      ]}
      badge="شفافیت و اعتبار اطلاعات"
      title="قوانین استفاده و حریم خصوصی در کجاقم"
      subtitle="استانداردهای انتشار معرفی کسب‌وکارها، ثبت دیدگاه کاربران و نحوه حفاظت از داده‌های تماس"
      maxWidthClass="max-w-4xl"
    >
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-4 text-sm text-slate-700 leading-loose">
        <div className="flex items-center gap-2 text-xs font-bold text-teal-700 pb-2 border-b border-slate-100">
          <ShieldCheck className="w-4 h-4" />
          <span>اصول انتشار در دایرکتوری کجاقم</span>
        </div>
        <p>۱. تمامی اطلاعات ثبت‌شده برای مکان‌ها و اصناف در شهر قم باید واقعی، دقیق و دارای نشانی و شماره تماس معتبر باشد.</p>
        <p>۲. متن معرفی اصلی صفحات کسب‌وکار جهت حفظ بی‌طرفی و کیفیت تحریریه، توسط سردبیران کجاقم ویرایش می‌شود و صاحبان کسب‌وکار از طریق تیکت درخواست اصلاح می‌توانند تغییرات لازم را ثبت کنند.</p>
        <p>۳. نظرات و امتیازات ثبت‌شده توسط کاربران پس از بررسی و رعایت ادب و احترام منتشر می‌شوند و صاحبان تاییدشده می‌توانند با نشان «پاسخ توسط مالک کسب و کار» پاسخ دهند.</p>
        <p>۴. کجاقم اطلاعات تماس کاربران در فرم‌ها را محرمانه نگه داشته و صرفاً جهت اعتبارسنجی درخواست‌ها استفاده می‌کند.</p>
      </div>
    </StaticPageLayout>
  );
};

export const GuidePage: React.FC = () => {
  const { navigateToView } = useApp();
  const faqs = [
    {
      q: 'چگونه کسب‌وکار خود را در کجاقم ثبت کنیم؟',
      a: 'از دکمه «ثبت رایگان مکان» در بالای سایت فرم درخواست را پر کنید. درخواست شما به عنوان سرنخ جدید وارد کارتابل تیم جذب می‌شود و پس از تماس اعتبارسنجی و تایید مختصات، صفحه کسب‌وکار منتشر خواهد شد.',
    },
    {
      q: 'پنل صاحب کسب‌وکار چگونه فعال می‌شود؟',
      a: 'پس از احراز مالکیت توسط ادمین اصلی کجاقم، حساب کسب‌وکار ایجاد و به شعب مجموعه متصل شده و شماره موبایل و کد دسترسی پنل در اختیار مالک قرار می‌گیرد.',
    },
    {
      q: 'آیا مالک کسب‌وکار می‌تواند به نظرات کاربران پاسخ دهد؟',
      a: 'بله، هم از طریق پنل صاحبان کسب‌وکار و هم مستقیماً در صفحه عمومی مکان، مالک می‌تواند پاسخ خود را ثبت کند و این پاسخ با برچسب رسمی «پاسخ توسط مالک کسب و کار» نمایش داده می‌شود.',
    },
    {
      q: 'اگر متن معرفی یا آدرس تغییر کرد چه کار کنیم؟',
      a: 'از بخش «درخواست اصلاح اطلاعات» در پنل صاحب کسب‌وکار تیکت با موضوع ویرایش محتوا ثبت کنید تا سردبیر پس از بررسی، متن صفحه را به‌روز کند.',
    },
  ];

  return (
    <StaticPageLayout
      breadcrumbs={[
        { label: 'صفحه نخست', onClick: () => navigateToView('home') },
        { label: 'راهنمای ثبت کسب‌وکار و سوالات متداول' },
      ]}
      badge="راهنمای اصناف و کاربران"
      title="راهنمای ثبت کسب‌وکار و سوالات متداول"
      subtitle="مراحل ثبت مکان، احراز هویت مالک، پاسخ به نظرات و استفاده از جایگاه‌های ویژه در کجاقم"
      maxWidthClass="max-w-4xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          { step: '۱', title: 'ارسال فرم درخواست', desc: 'مشخصات نام، محله، دسته‌بندی و موقعیت نقشه را ثبت کنید.' },
          { step: '۲', title: 'اعتبارسنجی تیم کجاقم', desc: 'کارشناسان CRM مدارک و آدرس را بررسی و صفحه را منتشر می‌کنند.' },
          { step: '۳', title: 'اتصال به پنل مالک', desc: 'دریافت کد دسترسی برای پاسخ به نظرات، شعب و تبلیغات.' },
        ].map((item) => (
          <div key={item.step} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2">
            <div className="w-8 h-8 rounded-xl bg-teal-700 text-white font-black text-sm flex items-center justify-center tabular-nums">
              {item.step}
            </div>
            <h2 className="text-sm font-extrabold text-slate-900">{item.title}</h2>
            <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-4">
        <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
          <HelpCircle className="w-4 h-4 text-teal-700" />
          <h2>سوالات متداول اصناف و کاربران</h2>
        </div>
        <div className="divide-y divide-slate-100">
          {faqs.map((f, idx) => (
            <div key={idx} className="py-4 first:pt-2 last:pb-0 space-y-1.5">
              <h3 className="text-sm font-bold text-slate-900">{f.q}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
        <div className="pt-4 border-t border-slate-100 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigateToView('advertising')}
            className="px-4 py-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Store className="w-4 h-4" />
            <span>تعرفه تبلیغات و جایگاه‌های ویژه</span>
          </button>
          <button
            type="button"
            onClick={() => navigateToView('business-portal')}
            className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
          >
            ورود به پنل صاحبان کسب‌وکار
          </button>
        </div>
      </div>
    </StaticPageLayout>
  );
};

export const NotFoundPage: React.FC = () => {
  const { navigateToView } = useApp();

  return (
    <div className="min-h-[70vh] bg-slate-50 flex items-center justify-center px-4 py-16 text-center">
      <div className="max-w-md space-y-4">
        <div className="text-6xl font-black text-teal-700 tabular-nums">۴۰۴</div>
        <h1 className="text-2xl font-bold text-slate-900">صفحه مورد نظر یافت نشد</h1>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          نشانی وارد شده وجود ندارد یا ممکن است این مکان از فهرست دایرکتوری جابجا شده باشد.
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            onClick={() => navigateToView('home')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold rounded-xl"
          >
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به صفحه نخست</span>
          </button>
          <button
            onClick={() => navigateToView('explore')}
            className="px-5 py-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-bold rounded-xl"
          >
            جستجو در مکان‌ها
          </button>
        </div>
      </div>
    </div>
  );
};
