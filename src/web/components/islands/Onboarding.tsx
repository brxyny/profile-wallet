// Onboarding de 5 pasos (F1 pasos 3–8, HU-03..05). Estado en el cliente; en la fase C cada paso guarda vía
// PATCH /api/v1/profile y la disponibilidad del slug consulta GET /api/v1/profile/slug-availability.

import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TEMPLATE_IDS, TEMPLATES, type TemplateId } from '../../../modules/profiles/catalog.ts';
import { printableQr } from '../../../modules/share/qr.ts';
import { checkSlugShape, normalizeSlug, type SlugCheck } from '../../../modules/share/slug.ts';
import { has, t, tree } from '../../../platform/i18n.ts';
import { slugify } from '../../lib/format.ts';
import { linkIcon, type IconName } from '../icons.ts';
import { Icon } from '../ui/Icon.tsx';
import { PlatformPicker, platformLabel } from '../ui/PlatformPicker.tsx';
import { type PreviewData, type PreviewLink, ProfilePreview } from './ProfilePreview.tsx';

type Props = {
  /** true = maqueta sin backend (nada se guarda). */
  demo: boolean;
  publicBaseUrl: string;
  shortBaseUrl: string;
  shortConfirmed: boolean;
  /** Solo maqueta: slugs que se simulan como ocupados. */
  takenSlugs: string[];
};

type Availability = {
  available: boolean;
  reason?: 'taken' | 'reserved' | 'invalid' | 'confusable';
  suggestions?: string[];
};

async function api<T>(method: string, url: string, body?: unknown): Promise<{ status: number; data: T }> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as T };
}

const STEPS = ['who', 'address', 'template', 'links', 'preview'] as const;
type StepId = (typeof STEPS)[number];

const TEMPLATE_ICON: Record<TemplateId, IconName> = {
  general: 'user',
  desarrollador: 'code',
  fotografo: 'camera',
  disenador: 'layers',
  estudiante: 'cap',
  emprendedor: 'bag',
  independiente: 'briefcase',
};

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const MAX_PHOTO = 5 * 1024 * 1024;

let uid = 0;
const newId = () => `n${++uid}`;

function suggestedLinks(tpl: TemplateId): PreviewLink[] {
  return TEMPLATES[tpl].suggested.map((s) => ({
    id: newId(),
    kind: s.kind,
    platform: s.platform,
    label: t(`onboarding.links.platforms.${s.platform}`),
    url: '',
  }));
}

export default function Onboarding({ demo, publicBaseUrl, shortBaseUrl, shortConfirmed, takenSlugs }: Props) {
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<null | 'published' | 'draft'>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Datos del perfil
  const [name, setName] = useState('');
  const [headline, setHeadline] = useState('');
  const [organization, setOrganization] = useState('');
  const [location, setLocation] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState<SlugCheck | 'checking' | 'idle'>('idle');
  const [template, setTemplate] = useState<TemplateId>('general');
  const [links, setLinks] = useState<PreviewLink[]>(() => suggestedLinks('general'));
  const [photo, setPhoto] = useState<string | null>(null);
  const [showEmail, setShowEmail] = useState(false);
  const [contactEmail, setContactEmail] = useState('');
  const [showPhone, setShowPhone] = useState(false);
  const [phone, setPhone] = useState('+51 ');
  const [whatsapp, setWhatsapp] = useState(false);
  const [serverSuggestions, setServerSuggestions] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ slug: string; shortCode: string } | null>(null);

  const heading = useRef<HTMLHeadingElement>(null);
  const host = publicBaseUrl.replace(/^https?:\/\//, '');
  const taken = useMemo(() => new Set(takenSlugs), [takenSlugs]);

  // Slug sugerido a partir del nombre mientras la persona no lo edite.
  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);

  // Disponibilidad con retardo. La forma se comprueba en el navegador; la ocupación, en el servidor (con cuota).
  useEffect(() => {
    if (!slug) return setSlugState('idle');
    setSlugState('checking');
    setServerSuggestions([]);
    let cancelled = false;
    const id = setTimeout(async () => {
      const shape = checkSlugShape(slug);
      if (shape !== 'ok') return setSlugState(shape);
      if (demo) return setSlugState(taken.has(slug) ? 'taken' : 'available');
      try {
        const { status, data } = await api<Availability>(
          'GET',
          `/api/v1/slugs/${encodeURIComponent(slug)}/availability`,
        );
        if (cancelled) return;
        if (status !== 200) return setSlugState('idle');
        setServerSuggestions(data.suggestions ?? []);
        if (data.available) return setSlugState('available');
        setSlugState(data.reason === 'taken' ? 'taken' : data.reason === 'invalid' ? 'invalid' : 'reserved');
      } catch {
        if (!cancelled) setSlugState('idle');
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [slug, taken, demo]);

  // Mueve el foco al título del paso para lectores de pantalla y teclado.
  // biome-ignore lint/correctness/useExhaustiveDependencies: se ejecuta a propósito en cada cambio de paso
  useEffect(() => {
    heading.current?.focus();
  }, [step, done]);

  const alternatives = useMemo(() => {
    if (slugState !== 'taken' && slugState !== 'reserved') return [];
    if (!demo) return serverSuggestions;
    const base = slugify(name) || slug;
    const city = slugify(location.split(',')[0] ?? '');
    const options = [
      city && `${base}-${city}`,
      `${base}-${new Date().getFullYear() % 100}`,
      `${base}-pro`,
      `hola-${base}`,
    ];
    return options.filter((o): o is string => Boolean(o) && checkSlugShape(o) === 'ok' && !taken.has(o)).slice(0, 3);
  }, [slugState, name, slug, location, taken, demo, serverSuggestions]);

  const preview: PreviewData = {
    displayName: name,
    headline,
    organization,
    locationText: location,
    avatarUrl: photo,
    template,
    theme: { preset: TEMPLATES[template].defaultTheme, mode: 'auto', avatarShape: 'circle' },
    showEmail: showEmail && Boolean(contactEmail),
    showPhone: showPhone && phone.replace(/\D/g, '').length > 6,
    whatsapp,
    links,
  };

  function chooseTemplate(id: TemplateId) {
    setTemplate(id);
    // Solo reemplaza los enlaces si la persona aún no escribió ninguno.
    if (links.every((l) => !l.url.trim())) setLinks(suggestedLinks(id));
  }

  function validate(id: StepId): Record<string, string> {
    const e: Record<string, string> = {};
    if (id === 'who') {
      if (!name.trim()) e.name = t('common.errors.required');
      else if (name.trim().length > 60) e.name = t('common.errors.tooLong', { max: 60 });
      if (headline.length > 80) e.headline = t('common.errors.tooLong', { max: 80 });
    }
    if (id === 'address' && slugState !== 'available') {
      e.slug =
        slugState === 'checking' || slugState === 'idle'
          ? t('onboarding.address.rules')
          : t(`onboarding.address.${slugState}`);
    }
    if (id === 'links') {
      for (const l of links) {
        if (l.url.trim() && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(l.url.trim()))
          e[`url-${l.id}`] = t('onboarding.links.urlInvalid');
      }
      if (showEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contactEmail)) e.contactEmail = t('common.errors.email');
    }
    return e;
  }

  function next() {
    const e = validate(STEPS[step]!);
    setErrors(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0]!;
      document.getElementById(`ob-${first}`)?.focus();
      return;
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
    window.scrollTo({ top: 0 });
  }

  async function finish(kind: 'published' | 'draft') {
    setSubmitError(null);
    setBusy(true);
    if (demo) {
      await new Promise((r) => setTimeout(r, 600));
      setBusy(false);
      setDone(kind);
      window.scrollTo({ top: 0 });
      return;
    }
    const phoneClean = phone.replace(/[\s()-]/g, '');
    const body = {
      displayName: name.trim(),
      slug,
      headline,
      organization,
      locationText: location,
      template,
      contactEmail: showEmail ? contactEmail.trim() : null,
      showEmail,
      phoneE164: showPhone && phoneClean.length > 4 ? phoneClean : null,
      showPhone: showPhone && phoneClean.length > 4,
      whatsappEnabled: showPhone && whatsapp && phoneClean.length > 4,
      links: links
        .filter((l) => l.label.trim() && l.url.trim())
        .map((l) => ({ kind: l.kind, platform: l.platform, label: l.label.trim(), url: l.url.trim() })),
      publish: kind === 'published',
    };
    try {
      const { status, data } = await api<{
        slug?: string;
        shortCode?: string;
        code?: string;
        errors?: { path: string; message: string }[];
      }>('POST', '/api/v1/profile', body);
      if (status === 201 && data.slug && data.shortCode) {
        setCreated({ slug: data.slug, shortCode: data.shortCode });
        setDone(kind);
        window.scrollTo({ top: 0 });
        return;
      }
      if (status === 409 && data.code === 'profile_exists') return window.location.assign('/panel');
      if (status === 409 || data.errors?.some((e) => e.path === 'slug')) {
        // Alguien tomó la dirección mientras tanto: vuelve al paso 2.
        setSlugState('taken');
        setStep(1);
        return setErrors({ slug: t('onboarding.address.taken') });
      }
      if (status === 401) return window.location.assign('/entrar');
      setSubmitError(status === 422 ? t('onboarding.errors.validation') : t('common.errors.generic'));
    } catch {
      setSubmitError(t('common.errors.network'));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Done
        kind={done}
        demo={demo}
        code={created?.shortCode}
        profileUrl={`${publicBaseUrl}/${created?.slug ?? slug}`}
        shortBaseUrl={shortBaseUrl}
        shortConfirmed={shortConfirmed}
        headingRef={heading}
        preview={preview}
      />
    );
  }

  const id = STEPS[step]!;
  return (
    <div className="ob">
      <div className="ob__form">
        <nav className="ob__progress" aria-label={t('onboarding.title')}>
          <p className="small muted">{t('onboarding.progress', { current: step + 1, total: STEPS.length })}</p>
          <ol>
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? 'step' : undefined} data-done={i < step || undefined}>
                <span className="sr-only">{t(`onboarding.steps.${s}`)}</span>
              </li>
            ))}
          </ol>
          <p className="ob__step-name">{t(`onboarding.steps.${id}`)}</p>
        </nav>

        <form
          className="stack ob__body"
          onSubmit={(e) => {
            e.preventDefault();
            if (id === 'preview') void finish('published');
            else next();
          }}
          noValidate
        >
          {id === 'who' && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                {t('onboarding.who.title')}
              </h1>
              <Field id="name" label={t('onboarding.who.name')} hint={t('onboarding.who.nameHint')} error={errors.name}>
                <input
                  id="ob-name"
                  className="input"
                  value={name}
                  maxLength={60}
                  autoComplete="name"
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={errors.name ? true : undefined}
                  required
                />
              </Field>
              <Field id="headline" label={t('onboarding.who.headline')} error={errors.headline}>
                <input
                  id="ob-headline"
                  className="input"
                  value={headline}
                  maxLength={80}
                  list="ob-professions"
                  placeholder={t('onboarding.who.headlinePlaceholder')}
                  onChange={(e) => setHeadline(e.target.value)}
                  autoComplete="organization-title"
                />
                <datalist id="ob-professions">
                  {tree<string[]>('onboarding.who.suggestions').map((s) => (
                    <option key={s} value={s} />
                  ))}
                </datalist>
              </Field>
              <Field id="organization" label={t('onboarding.who.organization')} optional>
                <input
                  id="ob-organization"
                  className="input"
                  value={organization}
                  maxLength={80}
                  autoComplete="organization"
                  onChange={(e) => setOrganization(e.target.value)}
                />
              </Field>
              <Field id="location" label={t('onboarding.who.location')} optional>
                <input
                  id="ob-location"
                  className="input"
                  value={location}
                  maxLength={60}
                  placeholder={t('onboarding.who.locationPlaceholder')}
                  autoComplete="address-level2"
                  onChange={(e) => setLocation(e.target.value)}
                />
              </Field>
            </>
          )}

          {id === 'address' && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                {t('onboarding.address.title')}
              </h1>
              <p className="muted">{t('onboarding.address.lead')}</p>
              <Field
                id="slug"
                label={t('onboarding.address.label')}
                hint={t('onboarding.address.rules')}
                error={errors.slug}
              >
                <div className="input-affix">
                  <span>{host}/</span>
                  <input
                    id="ob-slug"
                    className="input"
                    value={slug}
                    maxLength={30}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(normalizeSlug(e.target.value).replace(/\s+/g, '-'));
                    }}
                    aria-invalid={
                      errors.slug || slugState === 'taken' || slugState === 'reserved' || slugState === 'invalid'
                        ? true
                        : undefined
                    }
                    aria-describedby="ob-slug-status"
                  />
                </div>
              </Field>
              <p id="ob-slug-status" className="ob__slug-status small" aria-live="polite" data-state={slugState}>
                {slugState === 'checking' && t('onboarding.address.checking')}
                {slugState === 'available' && (
                  <>
                    <Icon name="check-circle" size={16} /> {t('onboarding.address.available')}
                  </>
                )}
                {(slugState === 'taken' || slugState === 'reserved' || slugState === 'invalid') && (
                  <>
                    <Icon name="alert" size={16} /> {t(`onboarding.address.${slugState}`)}
                  </>
                )}
              </p>
              {alternatives.length > 0 && (
                <div className="row small">
                  <span className="muted">{t('onboarding.address.alternatives')}</span>
                  {alternatives.map((a) => (
                    <button
                      key={a}
                      type="button"
                      className="btn btn--sm"
                      onClick={() => {
                        setSlugTouched(true);
                        setSlug(a);
                      }}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {id === 'template' && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                {t('onboarding.template.title')}
              </h1>
              <p className="muted">{t('onboarding.template.lead')}</p>
              <fieldset className="ob__templates">
                <legend className="sr-only">{t('onboarding.template.title')}</legend>
                {TEMPLATE_IDS.map((tid) => (
                  <label key={tid} className="ob__tpl" data-preset={TEMPLATES[tid].defaultTheme}>
                    <input
                      type="radio"
                      name="template"
                      value={tid}
                      checked={template === tid}
                      onChange={() => chooseTemplate(tid)}
                    />
                    <span className="ob__tpl-ico">
                      <Icon name={TEMPLATE_ICON[tid]} />
                    </span>
                    <span>
                      <strong>{t(`common.templates.${tid}`)}</strong>
                      <span className="small muted">{t(`onboarding.template.desc.${tid}`)}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          )}

          {id === 'links' && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                {t('onboarding.links.title')}
              </h1>
              {/* La subida real de la foto llega con P-04 (sharp, sin EXIF); hasta entonces solo en la maqueta. */}
              {demo ? (
                <PhotoPicker photo={photo} onChange={setPhoto} demo={demo} />
              ) : (
                <p className="field__hint">{t('onboarding.links.photoLater')}</p>
              )}

              <fieldset className="stack ob__group">
                <legend className="field__label">{t('onboarding.links.linksTitle')}</legend>
                <p className="field__hint">{t('onboarding.links.linksHint')}</p>
                {links.map((l, i) => (
                  <div key={l.id} className="ob__link">
                    <div className="ob__link-head">
                      <span className="pf-link__icon" data-preset={TEMPLATES[template].defaultTheme} aria-hidden="true">
                        <Icon name={linkIcon(l.kind, l.platform, l.url)} />
                      </span>
                      <input
                        className="input"
                        aria-label={`${t('onboarding.links.linkLabel')} ${i + 1}`}
                        value={l.label}
                        maxLength={60}
                        onChange={(e) =>
                          setLinks(links.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)))
                        }
                      />
                      <button
                        type="button"
                        className="btn btn--ghost btn--icon"
                        aria-label={`${t('onboarding.links.removeLink')}: ${l.label}`}
                        onClick={() => setLinks(links.filter((x) => x.id !== l.id))}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                    <PlatformPicker
                      label={`${t('panel.enlaces.fields.platform')} ${i + 1}`}
                      value={l.platform ?? ''}
                      url={l.url}
                      onChange={(platform) =>
                        setLinks(
                          links.map((item) => {
                            if (item.id !== l.id) return item;
                            const previousLabelKey = `onboarding.links.platforms.${item.platform}`;
                            const defaultLabel =
                              !item.label.trim() ||
                              (item.platform &&
                                (item.label === platformLabel(item.platform) ||
                                  (has(previousLabelKey) && item.label === t(previousLabelKey))));
                            return {
                              ...item,
                              platform: platform || null,
                              label: platform && defaultLabel ? platformLabel(platform) : item.label,
                            };
                          }),
                        )
                      }
                    />
                    <input
                      id={`ob-url-${l.id}`}
                      className="input"
                      type="url"
                      inputMode="url"
                      autoCapitalize="none"
                      placeholder="https://"
                      aria-label={`${t('onboarding.links.linkUrl')} ${i + 1}`}
                      value={l.url}
                      maxLength={2048}
                      onChange={(e) => setLinks(links.map((x) => (x.id === l.id ? { ...x, url: e.target.value } : x)))}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v && !/^https?:\/\//i.test(v))
                          setLinks(links.map((x) => (x.id === l.id ? { ...x, url: `https://${v}` } : x)));
                      }}
                      aria-invalid={errors[`url-${l.id}`] ? true : undefined}
                    />
                    {errors[`url-${l.id}`] && <p className="field__error">{errors[`url-${l.id}`]}</p>}
                  </div>
                ))}
                {links.length < 3 && (
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() =>
                      setLinks([
                        ...links,
                        {
                          id: newId(),
                          kind: 'link',
                          platform: 'website',
                          label: t('onboarding.links.platforms.website'),
                          url: '',
                        },
                      ])
                    }
                  >
                    <Icon name="plus" />
                    {t('onboarding.links.addLink')}
                  </button>
                )}
              </fieldset>

              <fieldset className="stack ob__group" style={{ ['--stack-gap' as string]: 'var(--space-2)' }}>
                <legend className="field__label">{t('onboarding.links.contactTitle')}</legend>
                <p className="field__hint">{t('onboarding.links.contactHint')}</p>
                <label className="switch">
                  <span>{t('onboarding.links.showEmail')}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-checked={showEmail}
                    checked={showEmail}
                    onChange={(e) => setShowEmail(e.target.checked)}
                  />
                </label>
                {showEmail && (
                  <Field id="contactEmail" label={t('onboarding.links.contactEmail')} error={errors.contactEmail}>
                    <input
                      id="ob-contactEmail"
                      className="input"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                    />
                  </Field>
                )}
                <label className="switch">
                  <span>{t('onboarding.links.showPhone')}</span>
                  <input
                    type="checkbox"
                    role="switch"
                    aria-checked={showPhone}
                    checked={showPhone}
                    onChange={(e) => setShowPhone(e.target.checked)}
                  />
                </label>
                {showPhone && (
                  <>
                    <Field id="phone" label={t('onboarding.links.phone')}>
                      <input
                        id="ob-phone"
                        className="input"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </Field>
                    <label className="switch">
                      <span>{t('onboarding.links.whatsapp')}</span>
                      <input
                        type="checkbox"
                        role="switch"
                        aria-checked={whatsapp}
                        checked={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.checked)}
                      />
                    </label>
                  </>
                )}
              </fieldset>
            </>
          )}

          {id === 'preview' && (
            <>
              <h1 ref={heading} tabIndex={-1}>
                {t('onboarding.preview.title')}
              </h1>
              <div className="ob__inline-preview">
                <ProfilePreview data={preview} label={t('onboarding.preview.label')} />
              </div>
              <div className="alert">
                <Icon name="info" />
                <div>
                  <p>{t('onboarding.preview.notice')}</p>
                  <a href="/privacidad#publicacion" className="small" target="_blank" rel="noopener">
                    {t('legal.publicationNoticeLink')}
                  </a>
                </div>
              </div>
              {submitError && (
                <p className="alert alert--danger" role="alert">
                  <Icon name="alert" />
                  <span>{submitError}</span>
                </p>
              )}
            </>
          )}

          <div className="ob__nav">
            {step > 0 && (
              <button type="button" className="btn btn--ghost" onClick={() => setStep(step - 1)}>
                <Icon name="arrow-left" />
                {t('common.actions.back')}
              </button>
            )}
            {id === 'preview' ? (
              <div className="ob__finish">
                <button
                  type="submit"
                  className="btn btn--primary btn--lg"
                  aria-busy={busy || undefined}
                  disabled={busy}
                >
                  {t('onboarding.preview.publish')}
                </button>
                <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => void finish('draft')}>
                  {t('onboarding.preview.draft')}
                </button>
              </div>
            ) : (
              <button type="submit" className="btn btn--primary btn--lg">
                {t('common.actions.continue')}
                <Icon name="arrow-right" />
              </button>
            )}
          </div>
        </form>
      </div>

      {id !== 'preview' && (
        <aside className="ob__aside" data-open={showPreview || undefined}>
          <button
            type="button"
            className="btn btn--sm ob__toggle"
            aria-expanded={showPreview}
            onClick={() => setShowPreview(!showPreview)}
          >
            <Icon name={showPreview ? 'eye-off' : 'eye'} />
            {showPreview ? t('onboarding.preview.hide') : t('onboarding.preview.show')}
          </button>
          <div className="ob__sticky">
            <ProfilePreview data={preview} label={t('onboarding.preview.label')} />
          </div>
        </aside>
      )}
    </div>
  );
}

function Field(props: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="field">
      <label className="field__label" htmlFor={`ob-${props.id}`}>
        {props.label} {props.optional && <span className="muted">({t('onboarding.who.optional')})</span>}
      </label>
      {props.children}
      {props.error ? (
        <p className="field__error" role="alert">
          {props.error}
        </p>
      ) : (
        props.hint && <p className="field__hint">{props.hint}</p>
      )}
    </div>
  );
}

function PhotoPicker({
  photo,
  onChange,
  demo,
}: {
  photo: string | null;
  onChange: (u: string | null) => void;
  demo: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="field">
      <span className="field__label">{t('onboarding.links.photo')}</span>
      <div className="row">
        {photo ? (
          <img src={photo} alt="" width={64} height={64} className="ob__photo" />
        ) : (
          <span className="ob__photo ob__photo--empty">
            <Icon name="image" />
          </span>
        )}
        <button type="button" className="btn btn--sm" onClick={() => input.current?.click()}>
          {photo ? t('onboarding.links.photoChange') : t('onboarding.links.photoPick')}
        </button>
        {photo && (
          <button type="button" className="btn btn--sm btn--ghost" onClick={() => onChange(null)}>
            {t('onboarding.links.photoRemove')}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(f.type)) return setError(t('onboarding.links.photoType'));
            if (f.size > MAX_PHOTO) return setError(t('onboarding.links.photoTooBig'));
            setError(null);
            onChange(URL.createObjectURL(f));
          }}
        />
      </div>
      {error ? (
        <p className="field__error">{error}</p>
      ) : (
        <p className="field__hint">{t('onboarding.links.photoHint')}</p>
      )}
      {demo && photo && <p className="field__hint">{t('onboarding.links.photoDemo')}</p>}
    </div>
  );
}

function Done(props: {
  kind: 'published' | 'draft';
  demo: boolean;
  /** Código corto real asignado por el servidor (en la maqueta se inventa uno con el alfabeto real). */
  code?: string;
  profileUrl: string;
  shortBaseUrl: string;
  shortConfirmed: boolean;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  preview: PreviewData;
}) {
  const [svg, setSvg] = useState('');
  const [copied, setCopied] = useState(false);
  // Maqueta: código corto aleatorio con el alfabeto real; en la fase C lo asigna el servidor (share_code).
  const code = useMemo(
    () =>
      props.code ??
      Array.from({ length: 8 }, () => CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]).join(''),
    [props.code],
  );
  const qrUrl = `${props.shortBaseUrl}/c/${code}`;

  useEffect(() => {
    void QRCode.toString(qrUrl, {
      type: 'svg',
      margin: 0,
      errorCorrectionLevel: 'M',
      color: { dark: '#1b1c20', light: '#0000' },
    }).then(setSvg);
  }, [qrUrl]);

  if (props.kind === 'draft') {
    return (
      <div className="stack ob-done">
        <h1 ref={props.headingRef} tabIndex={-1}>
          {t('onboarding.done.draftTitle')}
        </h1>
        <p className="muted">{t('onboarding.done.draftBody')}</p>
        <a className="btn btn--primary btn--lg" href="/panel">
          {t('onboarding.done.panel')}
        </a>
      </div>
    );
  }

  return (
    <div className="stack ob-done">
      <h1 ref={props.headingRef} tabIndex={-1}>
        {t('onboarding.done.title')}
      </h1>
      <p className="muted">{t('onboarding.done.lead')}</p>
      <div className="ob-done__qr card card--raised">
        {/* biome-ignore lint/security/noDangerouslySetInnerHtml: SVG generado localmente por la librería qrcode */}
        <div className="ob-done__code" role="img" aria-label={qrUrl} dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="ob-done__url">{props.profileUrl.replace(/^https?:\/\//, '')}</p>
        {!props.shortConfirmed && (
          <p className="badge badge--warning badge--plain ob-done__warn">{t('onboarding.done.previewQr')}</p>
        )}
      </div>
      <div className="ob-done__actions">
        <button
          type="button"
          className="btn btn--lg"
          onClick={async () => {
            await navigator.clipboard.writeText(props.profileUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          <Icon name={copied ? 'check' : 'copy'} />
          <span aria-live="polite">{copied ? t('common.actions.copied') : t('onboarding.done.copy')}</span>
        </button>
        <button
          type="button"
          className="btn btn--lg"
          onClick={() => {
            const data = {
              title: props.preview.displayName,
              text: t('onboarding.done.shareText'),
              url: props.profileUrl,
            };
            if (navigator.share) void navigator.share(data).catch(() => {});
            else void navigator.clipboard.writeText(props.profileUrl);
          }}
        >
          <Icon name="share" />
          {t('onboarding.done.share')}
        </button>
        <a
          className="btn btn--lg"
          href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(printableQr(svg, props.shortConfirmed ? undefined : t('common.qrPreviewBand')))}`}
          download="mi-tarjeta-qr.svg"
        >
          <Icon name="download" />
          {t('onboarding.done.downloadQr')}
        </a>
      </div>
      <a className="btn btn--primary btn--lg btn--block" href="/panel">
        {t('onboarding.done.panel')}
        <Icon name="arrow-right" />
      </a>
      {props.demo && <p className="badge badge--demo badge--plain demo-hint">{t('common.demo.notSent')}</p>}
    </div>
  );
}
