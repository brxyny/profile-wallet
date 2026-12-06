// F8: retirar mis datos de todas las bandejas. Fase C: POST /api/v1/public/erasure (OTP + legal_request).
import { useState } from 'react';
import { t } from '../../../platform/i18n.ts';
import { Icon } from '../ui/Icon.tsx';

const gap = (v: string) => ({ ['--stack-gap' as string]: v });

export default function ErasureFlow({ demo }: { demo: boolean }) {
  const [step, setStep] = useState<'start' | 'code' | 'done'>('start');
  const [value, setValue] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const wait = () => new Promise((r) => setTimeout(r, 500));

  async function submit() {
    if (step === 'start') {
      if (value.trim().length < 6) return setError(t('common.errors.required'));
    } else if (!/^\d{6}$/.test(code)) {
      return setError(t('common.errors.required'));
    }
    setError(null);
    setBusy(true);
    await wait();
    setBusy(false);
    setStep(step === 'start' ? 'code' : 'done');
  }

  return (
    <div className="stack" style={gap('var(--space-6)')}>
      <header className="stack" style={gap('var(--space-3)')}>
        <h1 style={{ fontSize: 'var(--text-3xl)' }}>{t('legal.myData.title')}</h1>
        <p style={{ fontSize: 'var(--text-lg)', color: 'var(--ink-2)' }}>{t('legal.myData.lead')}</p>
      </header>

      {step === 'done' ? (
        <div className="alert alert--success" role="status">
          <Icon name="check-circle" />
          <div>
            {t('legal.myData.done', { count: 2 })}
            {demo && <p className="small">{t('common.demo.notSent')}</p>}
          </div>
        </div>
      ) : (
        <form
          className="card stack"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <p className="muted">{t('legal.myData.how')}</p>
          {step === 'start' ? (
            <div className="field">
              <label className="field__label" htmlFor="er-value">
                {t('legal.myData.label')}
              </label>
              <input
                id="er-value"
                className="input"
                value={value}
                placeholder={t('legal.myData.placeholder')}
                autoComplete="email"
                onChange={(e) => setValue(e.target.value)}
                aria-invalid={error ? true : undefined}
              />
            </div>
          ) : (
            <div className="field">
              <label className="field__label" htmlFor="er-code">
                {t('legal.myData.codeLabel')}
              </label>
              <input
                id="er-code"
                className="input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                aria-invalid={error ? true : undefined}
              />
            </div>
          )}
          {error && (
            <p className="field__error" role="alert">
              {error}
            </p>
          )}
          <button className="btn btn--primary btn--lg" type="submit" aria-busy={busy || undefined} disabled={busy}>
            {step === 'start' ? t('legal.myData.submit') : t('legal.myData.confirm')}
          </button>
        </form>
      )}
      <p className="small muted">{t('legal.myData.note')}</p>
    </div>
  );
}
