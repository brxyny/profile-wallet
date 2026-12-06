// Panel · Privacidad y cuenta (HU-06, HU-13, HU-14, HU-15; F5 y F6).
// Con sesión real: preferencias en PATCH /api/v1/profile y dirección en PUT /api/v1/profile/slug.
// Maqueta: guarda con toast; la disponibilidad del slug y el OTP se simulan en el navegador.
import { type SubmitEvent, useEffect, useState } from 'react';
import { t } from '../../../platform/i18n.ts';
import { slugify } from '../../lib/format.ts';
import { Icon } from '../ui/Icon.tsx';
import { api, failedToast, savedToast } from './api.ts';
import { demoDelay, demoSaved } from './toast.ts';
import { Dialog, Field, SaveBar, Switch, useSaver } from './ui.tsx';
import { checkSlug, LIMITS, type SlugError } from './validate.ts';

type Prefs = {
  showEmail: boolean;
  showPhone: boolean;
  whatsappEnabled: boolean;
  indexable: boolean;
  acceptsContacts: boolean;
  notifyContactsByEmail: boolean;
};

type Props = {
  prefs: Prefs;
  hasEmail: boolean;
  hasPhone: boolean;
  slug: string;
  previousSlugs: string[];
  takenSlugs: string[];
  reservedSlugs: string[];
  slugChangesLeft: number;
  accountEmail: string;
  /** Perfil con menos de 7 días: sigue noindex aunque se active (ADR-0015). */
  isNew: boolean;
  publicBase: string;
  /** Con sesión real: preferencias y dirección se guardan en la API; exportar y eliminar aún no existen. */
  live?: boolean;
};

const mask = (email: string) => email.replace(/^(.).*(@.*)$/, '$1•••$2');

export default function AccountSettings(props: Props) {
  const [prefs, setPrefs] = useState(props.prefs);
  const [savedPrefs, setSavedPrefs] = useState(props.prefs);
  const live = Boolean(props.live);
  const { saving, run } = useSaver(live);
  const dirty = JSON.stringify(prefs) !== JSON.stringify(savedPrefs);
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) =>
    setPrefs((p) => {
      const next = { ...p, [k]: v };
      if (k === 'showPhone' && !v) next.whatsappEnabled = false; // WhatsApp requiere el teléfono visible
      return next;
    });

  const onSave = async (ev: SubmitEvent) => {
    ev.preventDefault();
    const r = await run(
      () =>
        api('PATCH', '/api/v1/profile', {
          showEmail: prefs.showEmail && props.hasEmail,
          showPhone: prefs.showPhone && props.hasPhone,
          whatsappEnabled: prefs.whatsappEnabled && props.hasPhone,
          indexable: prefs.indexable,
          acceptsContacts: prefs.acceptsContacts,
        }),
      t('panel.common.savedPropagation'),
    );
    if (r) setSavedPrefs(prefs);
  };

  return (
    <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-8)' }}>
      <form className="stack" style={{ ['--stack-gap' as string]: 'var(--space-5)' }} onSubmit={onSave}>
        <section className="card stack" id="visibilidad" aria-labelledby="ac-vis">
          <h2 id="ac-vis" className="pn-h2">
            {t('panel.cuenta.visibility.title')}
          </h2>
          <p className="small muted">{t('panel.cuenta.visibility.lead')}</p>
          <Switch
            label={t('panel.cuenta.visibility.email')}
            hint={props.hasEmail ? t('panel.cuenta.visibility.emailHint') : t('panel.cuenta.visibility.emailMissing')}
            checked={prefs.showEmail && props.hasEmail}
            disabled={!props.hasEmail}
            onChange={(v) => set('showEmail', v)}
          />
          <Switch
            label={t('panel.cuenta.visibility.phone')}
            hint={props.hasPhone ? t('panel.cuenta.visibility.phoneHint') : t('panel.cuenta.visibility.phoneMissing')}
            checked={prefs.showPhone && props.hasPhone}
            disabled={!props.hasPhone}
            onChange={(v) => set('showPhone', v)}
          />
          <Switch
            label={t('panel.cuenta.visibility.whatsapp')}
            hint={t('panel.cuenta.visibility.whatsappHint')}
            checked={prefs.whatsappEnabled}
            disabled={!props.hasPhone || !prefs.showPhone}
            onChange={(v) => set('whatsappEnabled', v)}
          />
          <a className="small" href="/panel/perfil">
            {t('panel.cuenta.visibility.editData')}
          </a>
        </section>

        <section className="card stack" aria-labelledby="ac-idx">
          <h2 id="ac-idx" className="pn-h2">
            {t('panel.cuenta.index.title')}
          </h2>
          <Switch
            label={t('panel.cuenta.index.label')}
            hint={t('panel.cuenta.index.hint')}
            checked={prefs.indexable}
            onChange={(v) => set('indexable', v)}
          />
          {prefs.indexable && props.isNew && (
            <div className="alert" role="status">
              <Icon name="clock" />
              <div>{t('panel.cuenta.index.newProfile')}</div>
            </div>
          )}
        </section>

        <section className="card stack" id="contactos" aria-labelledby="ac-ct">
          <h2 id="ac-ct" className="pn-h2">
            {t('panel.cuenta.contacts.title')}
          </h2>
          <Switch
            label={t('panel.cuenta.contacts.accept')}
            hint={t('panel.cuenta.contacts.acceptHint')}
            checked={prefs.acceptsContacts}
            onChange={(v) => set('acceptsContacts', v)}
          />
          {/* El aviso por correo llega con la bandeja de contactos (C-01); hasta entonces no se ofrece. */}
          {!live && (
            <Switch
              label={t('panel.cuenta.contacts.notify')}
              hint={t('panel.cuenta.contacts.notifyHint')}
              checked={prefs.notifyContactsByEmail}
              disabled={!prefs.acceptsContacts}
              onChange={(v) => set('notifyContactsByEmail', v)}
            />
          )}
        </section>
        <SaveBar dirty={dirty} saving={saving} onReset={() => setPrefs(savedPrefs)} />
      </form>

      <SlugSection {...props} />
      {live ? (
        <>
          <Soon id="ac-exp" title={t('panel.cuenta.export.title')} lead={t('panel.cuenta.export.lead')} />
          <Soon id="ac-del" title={t('panel.cuenta.delete.title')} lead={t('panel.cuenta.delete.lead')} danger />
        </>
      ) : (
        <>
          <ExportSection accountEmail={props.accountEmail} />
          <DeleteSection accountEmail={props.accountEmail} />
        </>
      )}
    </div>
  );
}

/** Sección real aún no construida (PR-01..03): se explica en lugar de simular el flujo. */
function Soon({ id, title, lead, danger }: { id: string; title: string; lead: string; danger?: boolean }) {
  return (
    <section className={`card stack${danger ? ' ac-danger' : ''}`} aria-labelledby={id}>
      <h2 id={id} className="pn-h2">
        {title}
      </h2>
      <p>{lead}</p>
      <p className="alert" role="note">
        <Icon name="clock" />
        <span>{t('panel.common.soon')}</span>
      </p>
    </section>
  );
}

// ── F5: cambio de slug ─────────────────────────────────────────────────────
function SlugSection({ slug, previousSlugs, takenSlugs, reservedSlugs, slugChangesLeft, publicBase, live }: Props) {
  const [current, setCurrent] = useState(slug);
  const [previous, setPrevious] = useState(previousSlugs);
  const [value, setValue] = useState('');
  const [result, setResult] = useState<{ ok: boolean; error?: SlugError | 'mine' } | null>(null);
  const [checking, setChecking] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [left, setLeft] = useState(slugChangesLeft);
  const [applying, setApplying] = useState(false);
  const candidate = slugify(value);

  // Comprobación "en vivo" con espera: GET /api/v1/slugs/:slug/availability (en la maqueta, listas locales).
  useEffect(() => {
    setResult(null);
    if (!candidate) return;
    const local = candidate === current ? 'same' : checkSlug(candidate);
    if (local) {
      setResult({ ok: false, error: local });
      return;
    }
    // Un slug anterior propio vuelve a ser tuyo sin consultar (la API lo ve como ocupado).
    if (previous.includes(candidate)) {
      setResult({ ok: true, error: 'mine' });
      return;
    }
    setChecking(true);
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (!live) {
        setChecking(false);
        if (reservedSlugs.includes(candidate)) setResult({ ok: false, error: 'reserved' });
        else if (takenSlugs.includes(candidate)) setResult({ ok: false, error: 'taken' });
        else setResult({ ok: true });
        return;
      }
      const r = await api<{ available: boolean; reason?: string }>(
        'GET',
        `/api/v1/slugs/${encodeURIComponent(candidate)}/availability`,
      );
      if (cancelled) return;
      setChecking(false);
      if (!r.ok) return failedToast(r);
      if (r.data.available) setResult({ ok: true });
      else
        setResult({
          ok: false,
          error: r.data.reason === 'invalid' ? 'chars' : r.data.reason === 'taken' ? 'taken' : 'reserved',
        });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [candidate, current, reservedSlugs, takenSlugs, previous, live]);

  const apply = async () => {
    setConfirm(false);
    if (live) {
      setApplying(true);
      const r = await api('PUT', '/api/v1/profile/slug', { slug: candidate });
      setApplying(false);
      if (!r.ok) {
        if (r.status !== 401) failedToast(r);
        return;
      }
      savedToast(t('panel.cuenta.slug.changed', { slug: candidate }));
    } else {
      await demoDelay();
      demoSaved(t('panel.cuenta.slug.changed', { slug: candidate }));
    }
    setPrevious((list) => [...list.filter((s) => s !== candidate), current]);
    setCurrent(candidate);
    setValue('');
    setLeft((n) => n - 1);
  };

  const msgId = 'slug-status';
  return (
    <section className="card stack" aria-labelledby="ac-slug">
      <h2 id="ac-slug" className="pn-h2">
        {t('panel.cuenta.slug.title')}
      </h2>
      <p className="small">
        <span className="muted">{t('panel.cuenta.slug.current')}</span>{' '}
        <strong>
          {publicBase.replace(/^https?:\/\//, '')}/{current}
        </strong>
      </p>
      <div className="alert alert--warning">
        <Icon name="info" />
        <div>{t('panel.cuenta.slug.warning')}</div>
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (result?.ok && left > 0) setConfirm(true);
        }}
      >
        <Field
          label={t('panel.cuenta.slug.new')}
          hint={t('panel.cuenta.slug.hint', { min: LIMITS.slugMin, max: LIMITS.slugMax })}
        >
          {({ id, describedBy }) => (
            <div className="input-affix">
              <span>{publicBase.replace(/^https?:\/\//, '')}/</span>
              <input
                id={id}
                className="input"
                autoCapitalize="off"
                autoComplete="off"
                spellCheck={false}
                maxLength={40}
                value={value}
                aria-describedby={`${describedBy ?? ''} ${msgId}`.trim()}
                aria-invalid={result ? !result.ok : undefined}
                onChange={(e) => setValue(e.currentTarget.value)}
              />
            </div>
          )}
        </Field>
        <p id={msgId} className="small" aria-live="polite">
          {checking && <span className="muted">{t('panel.cuenta.slug.checking')}</span>}
          {!checking && result && candidate !== value && value && (
            <span className="muted">{t('panel.cuenta.slug.normalized', { slug: candidate })} </span>
          )}
          {!checking && result?.ok && (
            <span style={{ color: 'var(--success)' }}>
              {result.error === 'mine' ? t('panel.cuenta.slug.mine') : t('panel.cuenta.slug.available')}
            </span>
          )}
          {!checking && result && !result.ok && result.error && (
            <span style={{ color: 'var(--danger)' }}>{t(`panel.cuenta.slug.errors.${result.error}`)}</span>
          )}
        </p>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="small muted">{t('panel.cuenta.slug.left', { count: left })}</span>
          <button
            type="submit"
            className="btn btn--primary"
            aria-busy={applying || undefined}
            disabled={!result?.ok || left <= 0 || checking || applying}
          >
            {t('panel.cuenta.slug.submit')}
          </button>
        </div>
      </form>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title={t('panel.cuenta.slug.confirmTitle')}>
        <p>{t('panel.cuenta.slug.confirmBody', { from: current, to: candidate })}</p>
        <p className="small muted">{t('panel.cuenta.slug.warning')}</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={() => setConfirm(false)}>
            {t('common.actions.cancel')}
          </button>
          <button type="button" className="btn btn--primary" onClick={apply}>
            {t('panel.cuenta.slug.submit')}
          </button>
        </div>
      </Dialog>
    </section>
  );
}

// ── OTP de reautenticación (maqueta: acepta cualquier código de 6 dígitos) ──
function OtpStep({ email, onVerified, submitLabel }: { email: string; onVerified: () => void; submitLabel: string }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!/^\d{6}$/.test(code)) return setError(t('panel.cuenta.otp.invalid'));
        setBusy(true);
        await demoDelay();
        setBusy(false);
        onVerified();
      }}
      noValidate
    >
      <p>{t('panel.cuenta.otp.sent', { email: mask(email) })}</p>
      <p className="small muted">{t('panel.cuenta.otp.demo')}</p>
      <Field label={t('panel.cuenta.otp.label')} error={error}>
        {({ id, describedBy, invalid }) => (
          <input
            id={id}
            className="input"
            style={{ fontFamily: 'var(--font-mono)', letterSpacing: '0.3em', maxWidth: '12rem' }}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            onChange={(e) => {
              setError(null);
              setCode(e.currentTarget.value.replace(/\D/g, ''));
            }}
          />
        )}
      </Field>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button type="submit" className="btn btn--primary" aria-busy={busy || undefined} disabled={busy}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

// ── F6: exportación ────────────────────────────────────────────────────────
function ExportSection({ accountEmail }: { accountEmail: string }) {
  const [step, setStep] = useState<'closed' | 'intro' | 'otp' | 'done'>('closed');
  const files = ['profile', 'links', 'vcf', 'csv', 'metrics', 'readme'] as const;
  return (
    <section className="card stack" aria-labelledby="ac-exp">
      <h2 id="ac-exp" className="pn-h2">
        {t('panel.cuenta.export.title')}
      </h2>
      <p>{t('panel.cuenta.export.lead')}</p>
      <div>
        <button type="button" className="btn" onClick={() => setStep('intro')}>
          <Icon name="download" />
          {t('panel.cuenta.export.open')}
        </button>
      </div>
      <Dialog open={step !== 'closed'} onClose={() => setStep('closed')} title={t('panel.cuenta.export.title')}>
        {step === 'intro' && (
          <>
            <p>{t('panel.cuenta.export.contains')}</p>
            <ul className="ac-files">
              {files.map((f) => (
                <li key={f}>
                  <Icon name="file-text" size={16} />
                  <span>
                    <code>{t(`panel.cuenta.export.files.${f}.name`)}</code> — {t(`panel.cuenta.export.files.${f}.desc`)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="small muted">{t('panel.cuenta.export.limit')}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn--primary" onClick={() => setStep('otp')}>
                {t('panel.cuenta.otp.send')}
              </button>
            </div>
          </>
        )}
        {step === 'otp' && (
          <OtpStep
            email={accountEmail}
            submitLabel={t('panel.cuenta.export.prepare')}
            onVerified={() => setStep('done')}
          />
        )}
        {step === 'done' && (
          <div className="stack" role="status">
            <div className="alert alert--success">
              <Icon name="check-circle" />
              <div>
                <strong>{t('panel.cuenta.export.readyTitle')}</strong>
                {t('panel.cuenta.export.readyBody')}
              </div>
            </div>
            <p className="small muted">{t('common.demo.notSent')}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setStep('closed')}>
                {t('common.actions.close')}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}

// ── F6: eliminación ────────────────────────────────────────────────────────
const CONFIRM_WORD = 'ELIMINAR';
function DeleteSection({ accountEmail }: { accountEmail: string }) {
  const [step, setStep] = useState<'closed' | 'consequences' | 'type' | 'otp' | 'done'>('closed');
  const [typed, setTyped] = useState('');
  const consequences = ['offline', 'gone', 'wallet', 'inbox', 'shared', 'export'] as const;
  const close = () => {
    setStep('closed');
    setTyped('');
  };
  return (
    <section className="card stack ac-danger" aria-labelledby="ac-del">
      <h2 id="ac-del" className="pn-h2">
        {t('panel.cuenta.delete.title')}
      </h2>
      <p>{t('panel.cuenta.delete.lead')}</p>
      <div>
        <button type="button" className="btn btn--danger" onClick={() => setStep('consequences')}>
          <Icon name="trash" />
          {t('panel.cuenta.delete.open')}
        </button>
      </div>
      <Dialog open={step !== 'closed'} onClose={close} title={t('panel.cuenta.delete.dialogTitle')}>
        {step === 'consequences' && (
          <>
            <p>{t('panel.cuenta.delete.intro')}</p>
            <ul className="ac-files">
              {consequences.map((c) => (
                <li key={c}>
                  <Icon name="alert" size={16} />
                  <span>{t(`panel.cuenta.delete.consequences.${c}`)}</span>
                </li>
              ))}
            </ul>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={close}>
                {t('common.actions.cancel')}
              </button>
              <button type="button" className="btn btn--danger" onClick={() => setStep('type')}>
                {t('common.actions.continue')}
              </button>
            </div>
          </>
        )}
        {step === 'type' && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              if (typed.trim() === CONFIRM_WORD) setStep('otp');
            }}
          >
            <Field label={t('panel.cuenta.delete.typeLabel', { word: CONFIRM_WORD })}>
              {({ id, describedBy }) => (
                <input
                  id={id}
                  className="input"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={typed}
                  aria-describedby={describedBy}
                  onChange={(e) => setTyped(e.currentTarget.value)}
                />
              )}
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={close}>
                {t('common.actions.cancel')}
              </button>
              <button type="submit" className="btn btn--danger" disabled={typed.trim() !== CONFIRM_WORD}>
                {t('common.actions.continue')}
              </button>
            </div>
          </form>
        )}
        {step === 'otp' && (
          <OtpStep
            email={accountEmail}
            submitLabel={t('panel.cuenta.delete.confirm')}
            onVerified={() => setStep('done')}
          />
        )}
        {step === 'done' && (
          <div className="stack" role="status">
            <div className="alert alert--success">
              <Icon name="mail" />
              <div>
                <strong>{t('panel.cuenta.delete.doneTitle')}</strong>
                {t('panel.cuenta.delete.doneBody', { email: mask(accountEmail) })}
              </div>
            </div>
            <p className="small muted">{t('common.demo.notSent')}</p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={close}>
                {t('common.actions.close')}
              </button>
            </div>
          </div>
        )}
      </Dialog>
    </section>
  );
}
