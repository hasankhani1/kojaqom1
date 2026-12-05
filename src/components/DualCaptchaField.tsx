import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiFetch } from '../lib/api';

declare global {
  interface Window {
    hcaptcha?: {
      render: (
        container: HTMLElement,
        params: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback'?: () => void;
          'error-callback'?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
    };
  }
}

export interface CaptchaPayload {
  _hp: string;
  hcaptcha_token: string;
  captcha_challenge_id: string;
  captcha_answer: string;
}

interface DualCaptchaFieldProps {
  value: CaptchaPayload;
  onChange: (next: CaptchaPayload) => void;
  resetSignal?: number;
}

export const EMPTY_CAPTCHA_PAYLOAD: CaptchaPayload = {
  _hp: '',
  hcaptcha_token: '',
  captcha_challenge_id: '',
  captcha_answer: '',
};

export function DualCaptchaField({ value, onChange, resetSignal = 0 }: DualCaptchaFieldProps) {
  const { bootstrap } = useApp();
  const cfg = bootstrap?.captcha;
  const [forceInternal, setForceInternal] = useState(false);
  const [promptFa, setPromptFa] = useState('');
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const hcaptchaContainerRef = useRef<HTMLDivElement | null>(null);
  const hcaptchaWidgetIdRef = useRef<string | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const useHcaptcha =
    !forceInternal &&
    cfg?.effective_mode === 'hcaptcha' &&
    Boolean(cfg?.hcaptcha_site_key);

  const loadInternalChallenge = useCallback(async () => {
    setLoadingChallenge(true);
    try {
      const ch = await apiFetch<{ challenge_id: string; prompt_fa: string }>('/api/captcha/challenge', {
        method: 'POST',
      });
      setPromptFa(ch.prompt_fa);
      onChange({
        ...latestValueRef.current,
        captcha_challenge_id: ch.challenge_id,
        captcha_answer: '',
      });
    } catch {
      setPromptFa('خطا در دریافت کد امنیتی؛ دکمه تازه‌سازی را بزنید.');
    } finally {
      setLoadingChallenge(false);
    }
  }, [onChange]);

  useEffect(() => {
    if (!useHcaptcha) {
      void loadInternalChallenge();
    }
  }, [useHcaptcha, resetSignal, loadInternalChallenge]);

  // Dynamically load hCaptcha script only when configured, with clean fallback to internal CAPTCHA
  useEffect(() => {
    if (!useHcaptcha || !cfg?.hcaptcha_site_key) return;
    let cancelled = false;

    const mountWidget = () => {
      if (cancelled || !window.hcaptcha || !hcaptchaContainerRef.current) return;
      hcaptchaContainerRef.current.innerHTML = '';
      hcaptchaWidgetIdRef.current = window.hcaptcha.render(hcaptchaContainerRef.current, {
        sitekey: cfg.hcaptcha_site_key!,
        callback: (token: string) => {
          onChange({ ...latestValueRef.current, hcaptcha_token: token });
        },
        'expired-callback': () => {
          onChange({ ...latestValueRef.current, hcaptcha_token: '' });
        },
        'error-callback': () => {
          if (cfg.fallback_policy === 'fallback_to_internal') {
            setForceInternal(true);
          }
        },
      });
    };

    if (window.hcaptcha) {
      mountWidget();
    } else {
      const existing = document.getElementById('kojaqom-hcaptcha-script') as HTMLScriptElement | null;
      if (!existing) {
        const s = document.createElement('script');
        s.id = 'kojaqom-hcaptcha-script';
        s.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&hl=fa';
        s.async = true;
        s.defer = true;
        s.onload = mountWidget;
        s.onerror = () => {
          if (!cancelled && cfg.fallback_policy === 'fallback_to_internal') {
            setForceInternal(true);
          }
        };
        document.head.appendChild(s);
      } else {
        existing.addEventListener('load', mountWidget);
      }
    }

    return () => {
      cancelled = true;
    };
  }, [useHcaptcha, cfg?.hcaptcha_site_key, cfg?.fallback_policy, onChange, resetSignal]);

  return (
    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
      {/* Hidden Honeypot Trap Field */}
      <div className="sr-only" aria-hidden="true">
        <label>
          وب‌سایت اضافی (خالی بگذارید)
          <input
            type="text"
            name="website_hp"
            tabIndex={-1}
            autoComplete="off"
            value={value._hp}
            onChange={(e) => onChange({ ...value, _hp: e.target.value })}
          />
        </label>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <ShieldCheck className="w-4 h-4 text-teal-700" />
          تأیید امنیتی ضدربات {useHcaptcha ? '(hCaptcha)' : '(کپچای داخلی کجاقم)'}
        </span>
        {!useHcaptcha && (
          <button
            type="button"
            onClick={() => void loadInternalChallenge()}
            disabled={loadingChallenge}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingChallenge ? 'animate-spin' : ''}`} />
            سؤال جدید
          </button>
        )}
      </div>

      {useHcaptcha ? (
        <div className="space-y-2">
          <div ref={hcaptchaContainerRef} className="min-h-[78px]" />
          {cfg?.fallback_policy === 'fallback_to_internal' && (
            <button
              type="button"
              onClick={() => setForceInternal(true)}
              className="text-xs text-slate-500 hover:text-teal-700 underline"
            >
              عدم بارگذاری hCaptcha؟ تغییر به کپچای داخلی
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-bold text-slate-900 tabular-nums select-none">
            {loadingChallenge ? 'در حال تولید چالش...' : promptFa || '—'}
          </div>
          <input
            type="text"
            inputMode="numeric"
            dir="ltr"
            required
            placeholder="پاسخ عددی"
            value={value.captcha_answer}
            onChange={(e) => onChange({ ...value, captcha_answer: e.target.value })}
            className="w-full sm:w-36 px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white text-center font-semibold tabular-nums"
          />
        </div>
      )}
    </div>
  );
}
