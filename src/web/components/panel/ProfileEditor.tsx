// Panel · Editor de perfil (HU-03, HU-12, F4). Isla React: formulario + vista previa en vivo.
// Maqueta: "Guardar" muestra el toast de F4 y no llama a la API.
import { type SubmitEvent, useEffect, useMemo, useState } from 'react';
import { TEMPLATE_IDS, type TemplateId } from '../../../modules/profiles/catalog.ts';
import { t } from '../../../platform/i18n.ts';
import { initials } from '../../lib/format.ts';
import { type PreviewData, ProfilePreview } from '../islands/ProfilePreview.tsx';
import { Icon } from '../ui/Icon.tsx';
import { api, errorMessage, savedToast, uploadAvatar } from './api.ts';
import { Field, SaveBar, useSaver } from './ui.tsx';
import { isEmail, LIMITS, toE164 } from './validate.ts';

export type EditorValues = {
  displayName: string;
  headline: string;
  bio: string;
  organization: string;
  locationText: string;
  template: TemplateId;
  contactEmail: string;
  phone: string;
};

type Props = {
  initial: EditorValues;
  /** Datos que no se editan aquí pero sí se ven en la vista previa. */
  preview: Omit<PreviewData, 'displayName' | 'headline' | 'bio' | 'organization' | 'locationText' | 'template'>;
  visibility: { showEmail: boolean; showPhone: boolean; whatsapp: boolean };
  /** Con sesión real guarda en PATCH /api/v1/profile; sin ella es la maqueta. */
  live?: boolean;
  /** URL de la foto actual (variante de 256 px), si hay. */
  initialAvatar?: string | null;
};

type Errors = Partial<Record<keyof EditorValues | 'avatar', string>>;

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

function validate(v: EditorValues): Errors {
  const e: Errors = {};
  const len = (k: keyof typeof LIMITS & keyof EditorValues) =>
    v[k].length > LIMITS[k] ? t('common.errors.tooLong', { max: LIMITS[k] }) : undefined;
  if (!v.displayName.trim()) e.displayName = t('common.errors.required');
  for (const k of ['displayName', 'headline', 'bio', 'organization', 'locationText'] as const) {
    const m = len(k);
    if (m) e[k] = m;
  }
  if (v.contactEmail.trim() && !isEmail(v.contactEmail)) e.contactEmail = t('common.errors.email');
  if (v.phone.trim() && !toE164(v.phone)) e.phone = t('panel.perfil.errors.phone');
  return e;
}

export default function ProfileEditor({ initial, preview, visibility, live = false, initialAvatar = null }: Props) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [touched, setTouched] = useState(false);
  // Maqueta: URL local (blob:) sin subir. Con API: la foto ya guardada en el servidor.
  const [avatar, setAvatar] = useState<string | null>(initialAvatar);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const { saving, run } = useSaver(live);

  const errors = useMemo(() => validate(values), [values]);
  const visibleErrors = touched ? errors : {};
  // Con API la foto se guarda al elegirla; no cuenta como cambio pendiente del formulario.
  const dirty = JSON.stringify(values) !== JSON.stringify(saved) || (!live && avatar !== null);

  useEffect(
    () => () => {
      if (avatar?.startsWith('blob:')) URL.revokeObjectURL(avatar);
    },
    [avatar],
  );

  // Aviso del navegador si se sale con cambios sin guardar.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const set = <K extends keyof EditorValues>(k: K, v: EditorValues[K]) => setValues((s) => ({ ...s, [k]: v }));

  const onSubmit = async (ev: SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    setTouched(true);
    const first = Object.keys(errors)[0];
    if (first) {
      ev.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const email = values.contactEmail.trim() || null;
    const phone = values.phone.trim() ? toE164(values.phone) : null;
    const r = await run(
      () =>
        api('PATCH', '/api/v1/profile', {
          displayName: values.displayName.trim(),
          headline: values.headline,
          bio: values.bio,
          organization: values.organization,
          locationText: values.locationText,
          template: values.template,
          contactEmail: email,
          phoneE164: phone,
          // Sin el dato no puede quedar visible (la API lo rechazaría).
          ...(email ? {} : { showEmail: false }),
          ...(phone ? {} : { showPhone: false, whatsappEnabled: false }),
        }),
      t('panel.common.savedPropagation'),
    );
    if (r) setSaved(values);
  };

  const onAvatar = async (file: File | undefined) => {
    setAvatarError(null);
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return setAvatarError(t('panel.perfil.avatar.badType'));
    if (file.size > MAX_AVATAR_BYTES) return setAvatarError(t('panel.perfil.avatar.tooBig'));
    if (!live) return setAvatar(URL.createObjectURL(file));
    setAvatarBusy(true);
    const r = await uploadAvatar(file);
    setAvatarBusy(false);
    if (r.ok) {
      setAvatar(r.data.avatar.url256);
      savedToast(t('panel.perfil.avatar.saved'));
    } else if (r.status !== 401) {
      setAvatarError(errorMessage(r));
    }
  };

  const onRemoveAvatar = async () => {
    setAvatarError(null);
    if (!live) return setAvatar(null);
    setAvatarBusy(true);
    const r = await api('DELETE', '/api/v1/profile/avatar');
    setAvatarBusy(false);
    if (r.ok) {
      setAvatar(null);
      savedToast(t('panel.perfil.avatar.removed'));
    } else if (r.status !== 401) {
      setAvatarError(errorMessage(r));
    }
  };

  const data: PreviewData = {
    ...preview,
    avatarUrl: avatar,
    displayName: values.displayName,
    headline: values.headline || null,
    bio: values.bio || null,
    organization: values.organization || null,
    locationText: values.locationText || null,
    template: values.template,
    showEmail: visibility.showEmail && Boolean(values.contactEmail.trim()),
    showPhone: visibility.showPhone && Boolean(values.phone.trim()),
    whatsapp: visibility.whatsapp && Boolean(values.phone.trim()),
  };

  const vis = (on: boolean) => (on ? t('panel.perfil.contact.visible') : t('panel.perfil.contact.hidden'));

  const previewNode = (
    <div className="pn-preview-frame">
      <ProfilePreview data={data} label={t('panel.common.previewOf', { name: values.displayName || '—' })} />
    </div>
  );

  return (
    <div className="pn-split">
      <form className="stack" style={{ ['--stack-gap' as string]: 'var(--space-6)' }} onSubmit={onSubmit} noValidate>
        <section className="card stack" aria-labelledby="ed-photo">
          <h2 id="ed-photo" className="pn-h2">
            {t('panel.perfil.avatar.title')}
          </h2>
          <div className="row" style={{ ['--row-gap' as string]: 'var(--space-4)' }}>
            {avatar ? (
              <img
                src={avatar}
                alt={t('panel.perfil.avatar.alt')}
                width={72}
                height={72}
                style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: '50%' }}
              />
            ) : (
              <span className="ed-initials" aria-hidden="true">
                {initials(values.displayName || '?')}
              </span>
            )}
            <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-2)', flex: '1 1 12rem' }}>
              <div className="row" style={{ ['--row-gap' as string]: 'var(--space-2)' }}>
                <label className="btn btn--sm" aria-busy={avatarBusy || undefined}>
                  <Icon name="image" />
                  {avatarBusy
                    ? t('panel.perfil.avatar.uploading')
                    : avatar
                      ? t('panel.perfil.avatar.change')
                      : t('panel.perfil.avatar.upload')}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={avatarBusy}
                    onChange={(e) => {
                      void onAvatar(e.currentTarget.files?.[0]);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
                {avatar && (
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    disabled={avatarBusy}
                    onClick={() => void onRemoveAvatar()}
                  >
                    <Icon name="trash" />
                    {t('panel.perfil.avatar.remove')}
                  </button>
                )}
              </div>
              <span className="field__hint">{t('panel.perfil.avatar.hint')}</span>
              {avatarError && (
                <span className="field__error" role="alert">
                  <Icon name="alert" size={14} />
                  {avatarError}
                </span>
              )}
            </div>
          </div>
        </section>

        <section className="card stack" aria-labelledby="ed-who">
          <h2 id="ed-who" className="pn-h2">
            {t('panel.perfil.who.title')}
          </h2>
          <Field
            label={t('panel.perfil.fields.displayName')}
            error={visibleErrors.displayName}
            count={{ value: values.displayName.length, max: LIMITS.displayName }}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                name="displayName"
                className="input"
                autoComplete="name"
                required
                value={values.displayName}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('displayName', e.currentTarget.value)}
              />
            )}
          </Field>
          <Field
            label={t('panel.perfil.fields.headline')}
            hint={t('panel.perfil.hints.headline')}
            optional
            error={visibleErrors.headline}
            count={{ value: values.headline.length, max: LIMITS.headline }}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                name="headline"
                className="input"
                autoComplete="organization-title"
                value={values.headline}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('headline', e.currentTarget.value)}
              />
            )}
          </Field>
          <Field
            label={t('panel.perfil.fields.bio')}
            optional
            error={visibleErrors.bio}
            count={{ value: values.bio.length, max: LIMITS.bio }}
          >
            {({ id, describedBy, invalid }) => (
              <textarea
                id={id}
                name="bio"
                className="textarea"
                rows={4}
                value={values.bio}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('bio', e.currentTarget.value)}
              />
            )}
          </Field>
          <div className="pn-grid pn-grid--2">
            <Field
              label={t('panel.perfil.fields.organization')}
              optional
              error={visibleErrors.organization}
              hint={t('panel.perfil.hints.organization')}
            >
              {({ id, describedBy, invalid }) => (
                <input
                  id={id}
                  name="organization"
                  className="input"
                  autoComplete="organization"
                  value={values.organization}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => set('organization', e.currentTarget.value)}
                />
              )}
            </Field>
            <Field
              label={t('panel.perfil.fields.locationText')}
              optional
              error={visibleErrors.locationText}
              hint={t('panel.perfil.hints.locationText')}
            >
              {({ id, describedBy, invalid }) => (
                <input
                  id={id}
                  name="locationText"
                  className="input"
                  value={values.locationText}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => set('locationText', e.currentTarget.value)}
                />
              )}
            </Field>
          </div>
          <Field label={t('panel.perfil.fields.template')} hint={t('panel.perfil.hints.template')}>
            {({ id, describedBy }) => (
              <select
                id={id}
                name="template"
                className="select"
                value={values.template}
                aria-describedby={describedBy}
                onChange={(e) => set('template', e.currentTarget.value as TemplateId)}
              >
                {TEMPLATE_IDS.map((tpl) => (
                  <option key={tpl} value={tpl}>
                    {t(`common.templates.${tpl}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </section>

        <section className="card stack" aria-labelledby="ed-contact">
          <div className="pn-card-head">
            <h2 id="ed-contact" className="pn-h2">
              {t('panel.perfil.contact.title')}
            </h2>
            <a className="small" href="/panel/cuenta#visibilidad">
              {t('panel.perfil.contact.manage')}
            </a>
          </div>
          <p className="small muted">{t('panel.perfil.contact.lead')}</p>
          <Field
            label={t('panel.perfil.fields.contactEmail')}
            optional
            error={visibleErrors.contactEmail}
            hint={vis(visibility.showEmail)}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                name="contactEmail"
                className="input"
                type="email"
                inputMode="email"
                autoComplete="email"
                value={values.contactEmail}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('contactEmail', e.currentTarget.value)}
              />
            )}
          </Field>
          <Field
            label={t('panel.perfil.fields.phone')}
            optional
            error={visibleErrors.phone}
            hint={`${t('panel.perfil.hints.phone')} ${vis(visibility.showPhone)}`}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                name="phone"
                className="input"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder={t('panel.perfil.placeholders.phone')}
                value={values.phone}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => set('phone', e.currentTarget.value)}
              />
            )}
          </Field>
        </section>

        <div className="ed-mobile-preview">
          <button
            type="button"
            className="btn btn--block"
            aria-expanded={showPreview}
            aria-controls="ed-preview-mobile"
            onClick={() => setShowPreview((s) => !s)}
          >
            <Icon name="eye" />
            {showPreview ? t('panel.common.hidePreview') : t('panel.common.showPreview')}
          </button>
          <div id="ed-preview-mobile" hidden={!showPreview} style={{ marginTop: 'var(--space-4)' }}>
            {showPreview && previewNode}
          </div>
        </div>

        <SaveBar
          dirty={dirty}
          saving={saving}
          onReset={() => {
            setValues(saved);
            setAvatar(null);
            setTouched(false);
          }}
        />
      </form>

      <aside className="pn-split__aside ed-desktop-preview" aria-label={t('panel.common.preview')}>
        <p className="eyebrow" style={{ marginBottom: 'var(--space-3)' }}>
          {t('panel.common.preview')}
        </p>
        {previewNode}
      </aside>
    </div>
  );
}
