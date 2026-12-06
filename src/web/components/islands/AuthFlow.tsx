// Entrar / crear cuenta (F1 pasos 1–2, ADR-0004). Mismo flujo para registro e inicio de sesión (antienumeración).
// Real: Better Auth en /api/auth (código por correo, Google y Turnstile).
// Maqueta (sin backend): no hay red; los errores se simulan con valores especiales indicados en pantalla.
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { t } from '../../../platform/i18n.ts';
import { Icon } from '../ui/Icon.tsx';

type Step = 'start' | 'code';
type Props = {
  create: boolean;
  /** true = maqueta sin backend. */
  demo: boolean;
  /** A dónde ir al entrar (el servidor decide luego: alta, onboarding o panel). */
  next: string;
  googleEnabled?: boolean;
  turnstileSiteKey?: string | null;
  /** Desarrollo con correo por consola: avisa dónde ver el código. */
  devHint?: boolean;
  initialError?: string | null;
};

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_SECONDS = 60;

type TurnstileApi = {
  render: (el: HTMLElement, o: Record<string, unknown>) => string;
  remove: (id: string) => void;
};

/** Pide un token de Turnstile (invisible salvo que Cloudflare necesite interacción). Cada token sirve una vez. */
async function turnstileToken(siteKey: string, el: HTMLElement): Promise<string> {
  const w = window as unknown as { turnstile?: TurnstileApi };
  if (!w.turnstile) {
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('turnstile_load'));
      document.head.append(s);
    });
  }
  return new Promise((resolve, reject) => {
    const id = w.turnstile!.render(el, {
      sitekey: siteKey,
      appearance: 'interaction-only',
      callback: (token: string) => {
        resolve(token);
        setTimeout(() => w.turnstile!.remove(id), 0);
      },
      'error-callback': () => reject(new Error('turnstile')),
    });
  });
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}) {
  const res = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { code?: string; url?: string };
  return { res, data };
}

export default function AuthFlow({
  create,
  demo,
  next,
  googleEnabled = true,
  turnstileSiteKey,
  devHint,
  initialError,
}: Props) {
  const [step, setStep] = useState<Step>('start');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(initialError ?? null);
  const [busy, setBusy] = useState(false);
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [attempts, setAttempts] = useState(5);
  const [cooldown, setCooldown] = useState(0);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const captchaEl = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'code') inputs.current[0]?.focus();
  }, [step]);

  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  /** Envía el código. Devuelve un mensaje de error o null si salió bien. */
  async function sendCode(value: string): Promise<string | null> {
    if (demo) {
      await wait(600);
      if (value.includes('limite')) return t('auth.errors.rateLimited', { minutes: 15 });
      if (value.includes('caido')) return t('auth.errors.emailDown');
      return null;
    }
    try {
      const headers: Record<string, string> = {};
      if (turnstileSiteKey && captchaEl.current) {
        headers['x-captcha-response'] = await turnstileToken(turnstileSiteKey, captchaEl.current);
      }
      const { res } = await post(
        '/api/auth/email-otp/send-verification-otp',
        { email: value, type: 'sign-in' },
        headers,
      );
      if (res.ok) return null;
      if (res.status === 429) {
        const secs = Number(res.headers.get('x-retry-after') || res.headers.get('retry-after') || 900);
        return t('auth.errors.rateLimited', { minutes: Math.max(1, Math.ceil(secs / 60)) });
      }
      if (res.status === 503) return t('auth.errors.emailDown');
      if (res.status === 400 || res.status === 403) return t('auth.errors.turnstile');
      return t('auth.errors.generic');
    } catch (err) {
      return (err as Error).message.startsWith('turnstile') ? t('auth.errors.turnstile') : t('common.errors.network');
    }
  }

  async function requestCode(ev?: SyntheticEvent) {
    ev?.preventDefault();
    setFormError(null);
    const value = email.trim();
    if (!EMAIL.test(value)) {
      setEmailError(t('common.errors.email'));
      return;
    }
    setEmailError(null);
    setBusy(true);
    const error = await sendCode(value);
    setBusy(false);
    if (error) return setFormError(error);
    setDigits(Array(6).fill(''));
    setAttempts(5);
    setCooldown(RESEND_SECONDS);
    setStep('code');
  }

  function wrongCode() {
    const left = attempts - 1;
    setAttempts(left);
    setDigits(Array(6).fill(''));
    inputs.current[0]?.focus();
    setFormError(left > 0 ? t('auth.errors.wrongCode', { count: left }) : t('auth.errors.expired'));
  }

  async function verify(code: string) {
    setFormError(null);
    setBusy(true);
    if (demo) {
      await wait(500);
      setBusy(false);
      if (code === '111111') return setFormError(t('auth.errors.expired'));
      if (code === '000000') return wrongCode();
      return window.location.assign(next);
    }
    try {
      const { res, data } = await post('/api/auth/sign-in/email-otp', { email: email.trim(), otp: code });
      if (res.ok) return window.location.assign(next);
      if (data.code === 'INVALID_OTP') return wrongCode();
      setDigits(Array(6).fill(''));
      if (data.code === 'OTP_EXPIRED' || data.code === 'TOO_MANY_ATTEMPTS')
        return setFormError(t('auth.errors.expired'));
      if (res.status === 429) return setFormError(t('auth.errors.rateLimited', { minutes: 10 }));
      setFormError(t('auth.errors.generic'));
    } catch {
      setFormError(t('common.errors.network'));
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    setBusy(true);
    setFormError(null);
    try {
      const { res, data } = await post('/api/auth/sign-in/social', {
        provider: 'google',
        callbackURL: next,
        errorCallbackURL: '/entrar?error=google',
      });
      if (res.ok && data.url) return window.location.assign(data.url);
      setFormError(t('auth.errors.googleDenied'));
    } catch {
      setFormError(t('common.errors.network'));
    } finally {
      setBusy(false);
    }
  }

  function setDigit(i: number, raw: string) {
    const clean = raw.replace(/\D/g, '');
    if (clean.length > 1) {
      // Pegado o autocompletado de iOS/Android (one-time-code): reparte los dígitos.
      const all = clean.slice(0, 6).split('');
      const nextDigits = Array.from({ length: 6 }, (_, k) => all[k] ?? '');
      setDigits(nextDigits);
      if (all.length === 6) void verify(all.join(''));
      else inputs.current[all.length]?.focus();
      return;
    }
    const nextDigits = [...digits];
    nextDigits[i] = clean;
    setDigits(nextDigits);
    if (clean && i < 5) inputs.current[i + 1]?.focus();
    if (nextDigits.every((d) => d)) void verify(nextDigits.join(''));
  }

  if (step === 'code') {
    return (
      <div className="stack auth">
        <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-2)' }}>
          <h1>{t('auth.codeTitle')}</h1>
          <p className="muted">{t('auth.codeLead', { email: email.trim() })}</p>
        </div>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            if (digits.every((d) => d)) void verify(digits.join(''));
          }}
        >
          <fieldset className="field" style={{ border: 0, padding: 0 }}>
            <legend className="field__label">{t('auth.codeLabel')}</legend>
            <div className="otp">
              {digits.map((d, i) => (
                <input
                  // biome-ignore lint/suspicious/noArrayIndexKey: posiciones fijas del código
                  key={i}
                  ref={(el) => {
                    inputs.current[i] = el;
                  }}
                  className="input"
                  inputMode="numeric"
                  autoComplete={i === 0 ? 'one-time-code' : 'off'}
                  maxLength={i === 0 ? 6 : 1}
                  value={d}
                  aria-label={`${t('auth.codeLabel')} ${i + 1}`}
                  aria-invalid={formError ? true : undefined}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !digits[i] && i > 0) inputs.current[i - 1]?.focus();
                  }}
                />
              ))}
            </div>
          </fieldset>
          {formError && (
            <p className="alert alert--danger" role="alert">
              <Icon name="alert" />
              <span>{formError}</span>
            </p>
          )}
          <button
            className="btn btn--primary btn--lg btn--block"
            type="submit"
            aria-busy={busy || undefined}
            disabled={busy}
          >
            {t('auth.verify')}
          </button>
        </form>
        <div className="row small">
          {cooldown > 0 ? (
            <span className="muted" aria-live="polite">
              {t('auth.resendIn', { seconds: cooldown })}
            </span>
          ) : (
            <button className="btn btn--ghost btn--sm" type="button" onClick={() => void requestCode()}>
              <Icon name="refresh" />
              {t('auth.resend')}
            </button>
          )}
          <button className="btn btn--ghost btn--sm" type="button" onClick={() => setStep('start')}>
            {t('auth.changeEmail')}
          </button>
        </div>
        <p className="small muted">{t('auth.spam')}</p>
        {demo && <p className="badge badge--demo badge--plain demo-hint">{t('auth.demoHint')}</p>}
        {devHint && <p className="badge badge--info badge--plain demo-hint">{t('auth.devHint')}</p>}
        <div ref={captchaEl} />
      </div>
    );
  }

  return (
    <div className="stack auth">
      <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-2)' }}>
        <h1>{create ? t('auth.titleCreate') : t('auth.title')}</h1>
        <p className="muted">{t('auth.lead')}</p>
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: texto del catálogo con enlaces internos */}
        <p className="small muted" dangerouslySetInnerHTML={{ __html: t('auth.legal') }} />
      </div>
      {googleEnabled &&
        (demo ? (
          <a className="btn btn--lg btn--block" href={next}>
            <GoogleMark />
            {t('auth.google')}
          </a>
        ) : (
          <button type="button" className="btn btn--lg btn--block" disabled={busy} onClick={() => void google()}>
            <GoogleMark />
            {t('auth.google')}
          </button>
        ))}
      {googleEnabled && (
        <p className="auth__or">
          <span>{t('auth.or')}</span>
        </p>
      )}
      <form className="stack" onSubmit={requestCode} noValidate>
        <div className="field">
          <label className="field__label" htmlFor="auth-email">
            {t('auth.email')}
          </label>
          <input
            id="auth-email"
            className="input"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder={t('auth.emailPlaceholder')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={emailError ? true : undefined}
            aria-describedby={emailError ? 'auth-email-error' : undefined}
            required
          />
          {emailError && (
            <p className="field__error" id="auth-email-error">
              {emailError}
            </p>
          )}
        </div>
        {formError && (
          <p className="alert alert--warning" role="alert">
            <Icon name="alert" />
            <span>{formError}</span>
          </p>
        )}
        <button
          className="btn btn--primary btn--lg btn--block"
          type="submit"
          aria-busy={busy || undefined}
          disabled={busy}
        >
          {t('auth.sendCode')}
        </button>
        <div ref={captchaEl} />
        {turnstileSiteKey && (
          <p className="small muted">
            <Icon name="shield" size={14} className="inline-ico" /> {t('auth.turnstile')}
          </p>
        )}
      </form>
      {demo && <p className="badge badge--demo badge--plain demo-hint">{t('auth.demoHint')}</p>}
    </div>
  );
}

/** Marca "G" de Google en colores oficiales, requerida por sus pautas de botón de acceso. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
