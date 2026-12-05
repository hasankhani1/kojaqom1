import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Copy, KeyRound, Mail, ShieldCheck, Smartphone, Store } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch, AuthUser, setAccessToken } from '../lib/api';

interface AuthGateProps {
  title?: string;
  subtitle?: string;
  defaultTab?: 'login' | 'otp' | 'register' | 'admin_setup';
  defaultAccountType?: 'citizen' | 'owner';
  staffOnly?: boolean;
}

interface LoginResponse {
  accessToken?: string;
  csrfToken?: string;
  user?: AuthUser;
  requires2faSetup?: boolean;
  requires2faVerify?: boolean;
  setupToken?: string;
  challengeToken?: string;
  qrDataUrl?: string;
  secret?: string;
  otpauthUrl?: string;
  email?: string;
}

export function AuthGate({
  title = 'ورود به حساب کاربری کجاقم',
  subtitle = 'با ایمیل یا شماره موبایل وارد شوید یا حساب کاربری جدید بسازید.',
  defaultTab = 'login',
  defaultAccountType = 'citizen',
  staffOnly = false,
}: AuthGateProps) {
  const { bootstrap, setSession, refreshBootstrap } = useApp();
  const showAdminSetup = Boolean(bootstrap?.adminSetupRequired);

  const initialTab: 'login' | 'register' | 'admin_setup' =
    defaultTab === 'admin_setup' && showAdminSetup
      ? 'admin_setup'
      : defaultTab === 'register' && !staffOnly
        ? 'register'
        : 'login';

  const [tab, setTab] = useState<'login' | 'register' | 'admin_setup'>(initialTab);
  const [loginMethod, setLoginMethod] = useState<'email' | 'mobile'>(
    !staffOnly && defaultTab === 'otp' ? 'mobile' : 'email'
  );
  const [mobileMode, setMobileMode] = useState<'password' | 'otp'>(
    !staffOnly && defaultTab === 'otp' ? 'otp' : 'password'
  );

  // Email / mobile + password & citizen registration fields
  const [email, setEmail] = useState('');
  const [loginMobile, setLoginMobile] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [accountType, setAccountType] = useState<'citizen' | 'owner'>(defaultAccountType);

  // Mobile SMS OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpInfo, setOtpInfo] = useState('');

  // Mandatory Staff TOTP 2FA state
  const [twoFaStage, setTwoFaStage] = useState<'none' | 'setup' | 'verify'>('none');
  const [twoFaToken, setTwoFaToken] = useState('');
  const [twoFaQr, setTwoFaQr] = useState('');
  const [twoFaSecret, setTwoFaSecret] = useState('');
  const [twoFaCode, setTwoFaCode] = useState('');
  const [copiedSecret, setCopiedSecret] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const completeAuthResponse = (res: LoginResponse) => {
    if (res.requires2faSetup && res.setupToken) {
      setTwoFaStage('setup');
      setTwoFaToken(res.setupToken);
      setTwoFaQr(res.qrDataUrl || '');
      setTwoFaSecret(res.secret || '');
      setTwoFaCode('');
      void refreshBootstrap();
      return;
    }
    if (res.requires2faVerify && res.challengeToken) {
      setTwoFaStage('verify');
      setTwoFaToken(res.challengeToken);
      setTwoFaCode('');
      return;
    }
    if (res.accessToken && res.user) {
      setAccessToken(res.accessToken, res.csrfToken || null);
      setSession(res.accessToken, res.user);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = staffOnly ? '/api/auth/staff/login' : '/api/auth/login';
      const payload =
        staffOnly || loginMethod === 'email'
          ? { email, password }
          : { mobile: loginMobile, password };
      const res = await apiFetch<LoginResponse>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      completeAuthResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ورود ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const endpoint = twoFaStage === 'setup' ? '/api/auth/totp/enable' : '/api/auth/totp/verify';
      const res = await apiFetch<LoginResponse>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ token: twoFaToken, code: twoFaCode }),
      });
      completeAuthResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'کد تایید دومرحله‌ای نامعتبر است.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          phone,
          account_type: 'citizen',
        }),
      });
      completeAuthResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ثبت‌نام ناموفق بود.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/setup-admin', {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      });
      completeAuthResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در راه‌اندازی مدیر اصلی.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setOtpInfo('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/otp/request', {
        method: 'POST',
        body: JSON.stringify({ mobile: loginMobile }),
      });
      setOtpSent(true);
      setOtpInfo(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ارسال کد پیامکی.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiFetch<LoginResponse>('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ mobile: loginMobile, code: otpCode }),
      });
      completeAuthResponse(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'کد تایید اشتباه است.');
    } finally {
      setSubmitting(false);
    }
  };

  // Dedicated 2FA TOTP Enrollment or Verification Screen
  if (twoFaStage !== 'none') {
    return (
      <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-2.5 bg-teal-50 text-teal-800 rounded-xl shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-slate-900">
              {twoFaStage === 'setup' ? 'فعال‌سازی اجباری تایید دومرحله‌ای (TOTP)' : 'تایید دومرحله‌ای (2FA)'}
            </h1>
            <p className="text-xs text-slate-500 mt-1 leading-relaxed">
              {twoFaStage === 'setup'
                ? 'برای نقش‌های مدیریتی و حساس، اتصال به Google Authenticator یا اپلیکیشن TOTP استاندارد الزامی است.'
                : 'کد ۶ رقمی فعلی اپلیکیشن احراز هویت خود را وارد کنید.'}
            </p>
          </div>
        </div>

        {twoFaStage === 'setup' && (
          <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50">
            {twoFaQr && (
              <div className="flex justify-center">
                <img
                  src={twoFaQr}
                  alt="کد QR تایید دومرحله‌ای"
                  className="w-44 h-44 rounded-lg border border-slate-200 bg-white p-2"
                />
              </div>
            )}
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-700">کلید دستی (Base32) در صورت نبود دوربین:</p>
              <div className="flex items-center gap-2">
                <code
                  dir="ltr"
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg select-all text-slate-900 truncate"
                >
                  {twoFaSecret}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard?.writeText(twoFaSecret);
                    setCopiedSecret(true);
                    setTimeout(() => setCopiedSecret(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-200 hover:bg-slate-100 rounded-lg whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedSecret ? 'کپی شد' : 'کپی'}
                </button>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleTotpSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">کد ۶ رقمی TOTP</label>
            <input
              type="text"
              inputMode="numeric"
              dir="ltr"
              required
              minLength={6}
              maxLength={8}
              value={twoFaCode}
              onChange={(e) => setTwoFaCode(e.target.value)}
              placeholder="123456"
              className="w-full px-3 py-2.5 text-center text-lg font-mono tracking-[0.35em] border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
          {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
          >
            {submitting ? 'در حال بررسی...' : twoFaStage === 'setup' ? 'تایید و فعال‌سازی 2FA' : 'ورود به پنل CRM'}
          </button>
          <button
            type="button"
            onClick={() => { setTwoFaStage('none'); setError(''); }}
            className="w-full py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
          >
            بازگشت به فرم ورود
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
      <div>
        <h1 className="text-xl font-extrabold text-slate-900">{title}</h1>
        <p className="text-sm text-slate-500 mt-1">{subtitle}</p>
      </div>

      {/* Primary Mode Switcher: Login | Register (+ First-Run Admin Setup if needed) */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => { setTab('login'); setError(''); }}
          className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          {staffOnly ? 'ورود کارکنان' : 'ورود'}
        </button>
        {!staffOnly && (
          <button
            type="button"
            onClick={() => { setTab('register'); setError(''); }}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            ثبت‌نام
          </button>
        )}
        {showAdminSetup && (
          <button
            type="button"
            onClick={() => { setTab('admin_setup'); setError(''); }}
            className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === 'admin_setup' ? 'bg-teal-700 text-white shadow-xs' : 'text-teal-800'
            }`}
          >
            راه‌اندازی مدیر
          </button>
        )}
      </div>

      {/* LOGIN TAB: Email OR Mobile Number */}
      {tab === 'login' && (
        <div className="space-y-4">
          {!staffOnly && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setLoginMethod('email'); setError(''); }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                  loginMethod === 'email'
                    ? 'border-teal-600 bg-teal-50 text-teal-900'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>با ایمیل</span>
              </button>
              <button
                type="button"
                onClick={() => { setLoginMethod('mobile'); setError(''); }}
                className={`inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                  loginMethod === 'mobile'
                    ? 'border-teal-600 bg-teal-50 text-teal-900'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>با شماره موبایل</span>
              </button>
            </div>
          )}

          {/* Email + Password Login */}
          {(staffOnly || loginMethod === 'email') && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">نشانی ایمیل</label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">رمز عبور</label>
                <input
                  type="password"
                  dir="ltr"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
              >
                {submitting ? 'در حال ورود...' : 'ورود با ایمیل'}
              </button>
            </form>
          )}

          {/* Mobile Number Login (Password OR SMS OTP) */}
          {!staffOnly && loginMethod === 'mobile' && (
            <div className="space-y-3.5">
              {mobileMode === 'password' ? (
                <form onSubmit={handleLogin} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">شماره موبایل</label>
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={loginMobile}
                      onChange={(e) => setLoginMobile(e.target.value)}
                      placeholder="09123456789"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">رمز عبور</label>
                    <input
                      type="password"
                      dir="ltr"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
                  >
                    {submitting ? 'در حال ورود...' : 'ورود با شماره موبایل'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMobileMode('otp'); setOtpSent(false); setOtpCode(''); setError(''); }}
                    className="w-full py-1.5 text-xs font-semibold text-teal-800 hover:underline"
                  >
                    ورود با کد تایید پیامکی (یک‌بارمصرف)
                  </button>
                </form>
              ) : !otpSent ? (
                <form onSubmit={handleOtpRequest} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">شماره موبایل ایران</label>
                    <input
                      type="tel"
                      dir="ltr"
                      required
                      value={loginMobile}
                      onChange={(e) => setLoginMobile(e.target.value)}
                      placeholder="09123456789"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
                  >
                    {submitting ? 'در حال ارسال...' : 'دریافت کد تایید پیامکی'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMobileMode('password'); setError(''); }}
                    className="w-full py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    ورود با شماره موبایل و رمز عبور
                  </button>
                </form>
              ) : (
                <form onSubmit={handleOtpVerify} className="space-y-3">
                  {otpInfo && <p className="text-xs font-medium text-emerald-700">{otpInfo}</p>}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">کد ۶ رقمی پیامک‌شده</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      dir="ltr"
                      required
                      minLength={6}
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3 py-2.5 text-center text-lg font-mono tracking-[0.35em] border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
                  >
                    {submitting ? 'در حال تایید...' : 'تایید موبایل و ورود'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtpCode(''); setError(''); }}
                    className="w-full py-1.5 text-xs text-slate-600 hover:text-slate-900"
                  >
                    تغییر شماره موبایل
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      )}

      {/* REGISTER TAB: Citizen Form OR Business CTA -> /submit */}
      {tab === 'register' && !staffOnly && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => { setAccountType('citizen'); setError(''); }}
              className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                accountType === 'citizen'
                  ? 'border-teal-600 bg-teal-50 text-teal-900'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              کاربر عادی
            </button>
            <button
              type="button"
              onClick={() => { setAccountType('owner'); setError(''); }}
              className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                accountType === 'owner'
                  ? 'border-teal-600 bg-teal-50 text-teal-900'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              کسب‌وکار
            </button>
          </div>

          {accountType === 'citizen' ? (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="نام و نام خانوادگی *"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="email"
                dir="ltr"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com *"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              <input
                type="tel"
                dir="ltr"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="شماره موبایل (09123456789)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
              <input
                type="password"
                dir="ltr"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="رمز عبور (حداقل ۸ کاراکتر) *"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
              {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
              >
                {submitting ? 'در حال ثبت‌نام...' : 'ساخت حساب کاربری و ورود'}
              </button>
            </form>
          ) : (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4 text-center">
              <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-800 mx-auto flex items-center justify-center">
                <Store className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-sm font-extrabold text-slate-900">ثبت مکان یا کسب‌وکار در کجاقم</h2>
                <p className="text-xs text-slate-600 leading-6">
                  برای معرفی کسب‌وکار حضوری یا آنلاین خود در قم و دریافت صفحهٔ اختصاصی و پنل مدیریت، از صفحهٔ ثبت مکان یا کسب‌وکار اقدام کنید.
                </p>
              </div>
              <Link
                to="/submit"
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-teal-700 hover:bg-teal-800 text-white text-sm font-semibold rounded-lg transition-colors"
              >
                <span>ثبت مکان یا کسب‌وکار در کجاقم</span>
                <ArrowLeft className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
      )}

      {tab === 'admin_setup' && showAdminSetup && (
        <form onSubmit={handleAdminSetup} className="space-y-3.5">
          <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900 flex items-start gap-2">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>راه‌اندازی یک‌باره حساب مدیر اصلی (owner_admin). بلافاصله پس از ایجاد، فعال‌سازی تایید دومرحله‌ای (2FA) انجام می‌شود.</span>
          </div>
          <input
            type="text"
            required
            minLength={2}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="نام مدیر اصلی *"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="email"
            dir="ltr"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@kojaqom.ir *"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          <input
            type="password"
            dir="ltr"
            required
            minLength={10}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="رمز عبور قوی مدیر (حداقل ۱۰ کاراکتر) *"
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
          {error && <p className="text-xs font-medium text-rose-700">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg"
          >
            {submitting ? 'در حال ایجاد...' : 'ایجاد مدیر اصلی و شروع 2FA'}
          </button>
        </form>
      )}
    </div>
  );
}
