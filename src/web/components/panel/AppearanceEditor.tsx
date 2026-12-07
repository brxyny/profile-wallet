// Panel · Apariencia: 6 temas, modo claro/oscuro/automático y forma del avatar, con vista previa en vivo.
import { type SubmitEvent, useState } from 'react';
import {
  type AvatarShape,
  type ProfileAppearance,
  type ProfileTheme,
  PROFILE_BACKGROUNDS,
  PROFILE_CARDS,
  PROFILE_CORNERS,
  PROFILE_FONTS,
  PROFILE_LAYOUTS,
  PROFILE_LINK_STYLES,
  PROFILE_ICONS,
  type ProfileIcon,
  type BrandPlatform,
  TEMPLATE_IDS,
  type TemplateId,
  THEME_PRESETS,
  type ThemeMode,
  type ThemePreset,
} from '../../../modules/profiles/catalog.ts';
import { t } from '../../../platform/i18n.ts';
import { parseProfileCss } from '../../../modules/profiles/custom-css.ts';
import { type PreviewData, ProfilePreview } from '../islands/ProfilePreview.tsx';
import { Icon } from '../ui/Icon.tsx';
import { IconPicker } from '../ui/IconPicker.tsx';
import { platformLabel } from '../ui/PlatformPicker.tsx';
import { isBrandIcon, linkIcon } from '../icons.ts';
import { api, failedToast, savedToast, uploadDecoration } from './api.ts';
import { SaveBar, useSaver } from './ui.tsx';

const MODES: { id: ThemeMode; icon: 'sun' | 'moon' | 'smartphone' }[] = [
  { id: 'auto', icon: 'smartphone' },
  { id: 'light', icon: 'sun' },
  { id: 'dark', icon: 'moon' },
];
const SHAPES: AvatarShape[] = ['circle', 'rounded', 'square'];
const PRESET_COLORS: Record<ThemePreset, string> = {
  arcilla: '#a9432a',
  tinta: '#24406b',
  bosque: '#2c5e45',
  mar: '#17657f',
  grafito: '#3b3f46',
  ciruela: '#7b345c',
};

function Choice<T extends string>({
  id,
  options,
  value,
  onChange,
}: {
  id: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <label className="field">
      <span className="field__label">{t(`panel.apariencia.advanced.${id}.label`)}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((v) => (
          <option key={v} value={v}>
            {t(`panel.apariencia.advanced.${id}.${v}`)}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function AppearanceEditor({
  profile,
  live = false,
}: {
  profile: Omit<PreviewData, 'theme'> & { theme: ProfileTheme };
  /** Con sesión real guarda el tema en PATCH /api/v1/profile. */
  live?: boolean;
}) {
  const [theme, setTheme] = useState<ProfileTheme>(profile.theme);
  const [saved, setSaved] = useState<ProfileTheme>(profile.theme);
  const [template, setTemplate] = useState<TemplateId>(profile.template);
  const [savedTemplate, setSavedTemplate] = useState<TemplateId>(profile.template);
  const [editorMode, setEditorMode] = useState<'simple' | 'advanced'>('simple');
  const [previewOnly, setPreviewOnly] = useState(false);
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const switchPreview = (only: boolean) => {
    setPreviewOnly(only);
    requestAnimationFrame(() => {
      const toolbar = document.getElementById('appearance-workspace-toolbar');
      toolbar?.scrollIntoView({ block: 'start' });
      toolbar?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  };
  const [cover, setCover] = useState(profile.cover ?? null);
  const [backgroundImage, setBackgroundImage] = useState(profile.backgroundImage ?? null);
  const [mediaBusy, setMediaBusy] = useState(false);
  const { saving, run } = useSaver(live);
  const dirty = JSON.stringify(theme) !== JSON.stringify(saved) || template !== savedTemplate;
  const custom = theme.custom ?? {};
  const customized = Object.keys(custom).length > 0;
  const cssInvalid = custom.css !== undefined && parseProfileCss(custom.css) === null;
  const changeImage = async (slot: 'cover' | 'background', file?: File) => {
    if (mediaBusy) return;
    const current = slot === 'cover' ? cover : backgroundImage;
    const set = slot === 'cover' ? setCover : setBackgroundImage;
    setMediaBusy(true);
    try {
      if (file && file.size > 5 * 1024 * 1024) {
        failedToast({ ok: false, status: 413, data: { code: 'image_too_large' }, retryAfter: null });
        return;
      }
      if (!live) {
        if (current?.startsWith('blob:')) URL.revokeObjectURL(current);
        set(file ? URL.createObjectURL(file) : null);
        return;
      }
      if (file) {
        const r = await uploadDecoration(file, slot);
        if (!r.ok) {
          failedToast(r);
          return;
        }
        set(r.data.url);
      } else {
        const r = await api('DELETE', `/api/v1/profile/decoration/${slot}`);
        if (!r.ok) {
          failedToast(r);
          return;
        }
        set(null);
      }
      savedToast();
    } finally {
      setMediaBusy(false);
    }
  };
  const setCustom = <K extends keyof ProfileAppearance>(key: K, value: ProfileAppearance[K]) => {
    setTheme((current) => {
      const next = { ...current.custom };
      if (value === undefined) delete next[key];
      else next[key] = value;
      return { ...current, custom: Object.keys(next).length ? next : undefined };
    });
  };
  const resetAdvanced = () =>
    setTheme((current) => {
      const { custom: _custom, ...base } = current;
      return base;
    });
  const choosePreset = (preset: ThemePreset) =>
    setTheme((current) => {
      const next = { ...current.custom };
      delete next.accent;
      return { ...current, preset, custom: Object.keys(next).length ? next : undefined };
    });

  const onSubmit = async (ev: SubmitEvent) => {
    ev.preventDefault();
    if (cssInvalid) return;
    const r = await run(
      () => api('PATCH', '/api/v1/profile', { theme, ...(template !== savedTemplate ? { template } : {}) }),
      t('panel.common.savedPropagation'),
    );
    if (r) {
      setSaved(theme);
      setSavedTemplate(template);
    }
  };

  return (
    <div className="ap-workspace" data-preview-only={previewOnly || undefined}>
      <div id="appearance-workspace-toolbar" className="ap-workspace__toolbar">
        <div className="pn-seg" role="group" aria-label={t('panel.apariencia.workspace.label')}>
          <button
            type="button"
            aria-controls="appearance-controls"
            aria-pressed={!previewOnly}
            onClick={() => switchPreview(false)}
          >
            <Icon name="pencil" />
            {t('panel.apariencia.workspace.edit')}
          </button>
          <button
            type="button"
            aria-controls="appearance-preview"
            aria-pressed={previewOnly}
            onClick={() => switchPreview(true)}
          >
            <Icon name="eye" />
            {t('panel.apariencia.workspace.expand')}
          </button>
        </div>
        {dirty && (
          <span className="small muted" aria-live="polite">
            {t('panel.common.unsaved')}
          </span>
        )}
      </div>
      <form
        id="appearance-controls"
        className="stack ap-workspace__form"
        style={{ ['--stack-gap' as string]: 'var(--space-6)' }}
        onSubmit={onSubmit}
      >
        <div className="card stack">
          <div className="row" aria-label={t('panel.apariencia.editorMode')}>
            {(['simple', 'advanced'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                className={`btn ${editorMode === mode ? 'btn--primary' : ''}`}
                aria-pressed={editorMode === mode}
                onClick={() => setEditorMode(mode)}
              >
                {t(mode === 'simple' ? 'panel.apariencia.simple' : 'panel.apariencia.advancedMode')}
              </button>
            ))}
          </div>
          <p className="small muted">{t(`panel.apariencia.${editorMode}Hint`)}</p>
          <button className="btn btn--ghost btn--sm ap-preview-jump" type="button" onClick={() => switchPreview(true)}>
            <Icon name="eye" />
            {t('panel.apariencia.jumpPreview')}
          </button>
        </div>
        {editorMode === 'simple' ? (
          <>
            {customized && (
              <div className="alert">
                <Icon name="info" />
                <div>
                  {t('panel.apariencia.customActive')}{' '}
                  <button type="button" className="btn btn--sm" onClick={resetAdvanced}>
                    {t('panel.apariencia.resetAdvanced')}
                  </button>
                </div>
              </div>
            )}
            <label className="card field">
              <span className="pn-h2">{t('panel.apariencia.template')}</span>
              <select className="input" value={template} onChange={(e) => setTemplate(e.target.value as TemplateId)}>
                {TEMPLATE_IDS.map((id) => (
                  <option key={id} value={id}>
                    {t(`common.templates.${id}`)}
                  </option>
                ))}
              </select>
              <span className="small muted">{t('panel.apariencia.templateHint')}</span>
            </label>
            <fieldset className="card">
              <legend className="pn-legend sr-only">{t('panel.apariencia.preset')}</legend>
              <p className="pn-h2" aria-hidden="true" style={{ marginBottom: 'var(--space-2)' }}>
                {t('panel.apariencia.preset')}
              </p>
              <p className="small muted" style={{ marginBottom: 'var(--space-4)' }}>
                {t('panel.apariencia.presetHint')}
              </p>
              <div className="pn-options">
                {THEME_PRESETS.map((p: ThemePreset) => (
                  <label key={p} className="pn-option">
                    <input
                      type="radio"
                      name="preset"
                      value={p}
                      checked={theme.preset === p}
                      onChange={() => choosePreset(p)}
                    />
                    <span
                      className="ap-swatch"
                      data-preset={p}
                      data-theme={theme.mode === 'auto' ? undefined : theme.mode}
                    >
                      <span />
                      <span />
                    </span>
                    {t(`common.presets.${p}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="card">
              <legend className="pn-legend sr-only">{t('panel.apariencia.mode')}</legend>
              <p className="pn-h2" aria-hidden="true" style={{ marginBottom: 'var(--space-2)' }}>
                {t('panel.apariencia.mode')}
              </p>
              <p className="small muted" style={{ marginBottom: 'var(--space-4)' }}>
                {t('panel.apariencia.modeHint')}
              </p>
              <div className="pn-options">
                {MODES.map((m) => (
                  <label key={m.id} className="pn-option ap-inline">
                    <input
                      type="radio"
                      name="mode"
                      value={m.id}
                      checked={theme.mode === m.id}
                      onChange={() => setTheme({ ...theme, mode: m.id })}
                    />
                    <Icon name={m.icon} size={18} />
                    {t(`common.theme.${m.id}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="card">
              <legend className="pn-legend sr-only">{t('panel.apariencia.shape')}</legend>
              <p className="pn-h2" aria-hidden="true" style={{ marginBottom: 'var(--space-4)' }}>
                {t('panel.apariencia.shape')}
              </p>
              <div className="pn-options">
                {SHAPES.map((s) => (
                  <label key={s} className="pn-option ap-inline">
                    <input
                      type="radio"
                      name="shape"
                      value={s}
                      checked={theme.avatarShape === s}
                      onChange={() => setTheme({ ...theme, avatarShape: s })}
                    />
                    <span className={`ap-shape ap-shape--${s}`} aria-hidden="true" />
                    {t(`common.avatarShape.${s}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          </>
        ) : (
          <>
            <section className="card stack">
              <h2 className="pn-h2">{t('panel.apariencia.advanced.colors')}</h2>
              {(['accent', 'background'] as const).map((key) => (
                <div className="field" key={key}>
                  <label className="field__label" htmlFor={`custom-${key}`}>
                    {t(`panel.apariencia.advanced.${key}`)}
                  </label>
                  <div className="row ap-color-row">
                    <input
                      id={`custom-${key}`}
                      className="ap-color"
                      type="color"
                      value={
                        custom[key] ??
                        (key === 'accent' ? PRESET_COLORS[theme.preset] : theme.mode === 'dark' ? '#131416' : '#f6f3ec')
                      }
                      onInput={(e) => setCustom(key, e.currentTarget.value)}
                      onChange={(e) => setCustom(key, e.currentTarget.value)}
                    />
                    <span className="small muted">{custom[key] ?? t('panel.apariencia.fromTheme')}</span>
                    {custom[key] && (
                      <button type="button" className="btn btn--sm" onClick={() => setCustom(key, undefined)}>
                        {t('panel.apariencia.fromTheme')}
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <Choice
                id="backgroundStyle"
                options={PROFILE_BACKGROUNDS}
                value={custom.backgroundStyle ?? 'gradient'}
                onChange={(v) => setCustom('backgroundStyle', v)}
              />
              <p className="small muted">{t('panel.apariencia.advanced.colorHint')}</p>
            </section>
            <section className="card stack">
              <h2 className="pn-h2">{t('panel.apariencia.advanced.composition')}</h2>
              <Choice
                id="layout"
                options={PROFILE_LAYOUTS}
                value={custom.layout ?? 'classic'}
                onChange={(v) => setCustom('layout', v)}
              />
              <Choice
                id="font"
                options={PROFILE_FONTS}
                value={custom.font ?? 'editorial'}
                onChange={(v) => setCustom('font', v)}
              />
              <Choice
                id="corners"
                options={PROFILE_CORNERS}
                value={custom.corners ?? 'rounded'}
                onChange={(v) => setCustom('corners', v)}
              />
              <Choice
                id="cardStyle"
                options={PROFILE_CARDS}
                value={custom.cardStyle ?? 'paper'}
                onChange={(v) => setCustom('cardStyle', v)}
              />
              <Choice
                id="linkStyle"
                options={PROFILE_LINK_STYLES}
                value={custom.linkStyle ?? 'card'}
                onChange={(v) => setCustom('linkStyle', v)}
              />
              {customized && (
                <button type="button" className="btn" onClick={resetAdvanced}>
                  {t('panel.apariencia.resetAdvanced')}
                </button>
              )}
            </section>
            <section className="card stack">
              <h2 className="pn-h2">{t('panel.apariencia.advanced.images')}</h2>
              <p className="small muted">{t('panel.apariencia.advanced.imagesHint')}</p>
              {(['cover', 'background'] as const).map((slot) => {
                const image = slot === 'cover' ? cover : backgroundImage;
                return (
                  <div className="field" key={slot}>
                    <label className="field__label" htmlFor={`decoration-${slot}`}>
                      {t(`panel.apariencia.advanced.imageSlots.${slot}`)}
                    </label>
                    {image && <img className="ap-image-thumb" src={image} alt="" />}
                    <input
                      id={`decoration-${slot}`}
                      type="file"
                      className="input"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={mediaBusy}
                      onChange={(e) => {
                        const file = e.currentTarget.files?.[0];
                        e.currentTarget.value = '';
                        if (file) void changeImage(slot, file);
                      }}
                    />
                    {image && (
                      <button
                        type="button"
                        className="btn btn--sm"
                        disabled={mediaBusy}
                        onClick={() => void changeImage(slot)}
                      >
                        {t('panel.apariencia.advanced.removeImage')}
                      </button>
                    )}
                  </div>
                );
              })}
            </section>
            <section className="card stack">
              <h2 className="pn-h2">{t('panel.apariencia.advanced.icons.title')}</h2>
              <p className="small muted">{t('panel.apariencia.advanced.icons.hint')}</p>
              {profile.links.map((link) => (
                <div className="field" key={link.id}>
                  <span className="field__label">{link.label}</span>
                  <IconPicker<ProfileIcon | ''>
                    label={link.label}
                    value={custom.linkIcons?.[link.id] ?? ''}
                    options={[
                      {
                        value: '',
                        label: t('panel.apariencia.advanced.icons.auto'),
                        icon: linkIcon(link.kind, link.platform, link.url),
                      },
                      ...PROFILE_ICONS.map((id) => ({
                        value: id,
                        label: isBrandIcon(id)
                          ? platformLabel(id.slice(6) as BrandPlatform)
                          : t(`panel.apariencia.advanced.icons.${id}`),
                        icon: id,
                      })),
                    ]}
                    onChange={(value) => {
                      const icons = { ...custom.linkIcons };
                      if (value) icons[link.id] = value;
                      else delete icons[link.id];
                      setCustom('linkIcons', Object.keys(icons).length ? icons : undefined);
                    }}
                  />
                </div>
              ))}
              {!profile.links.length && <p className="small muted">{t('panel.apariencia.advanced.icons.empty')}</p>}
            </section>
            <section className="card stack">
              <h2 className="pn-h2">{t('panel.apariencia.advanced.cssTitle')}</h2>
              <label className="field">
                <span id="appearance-css-help" className="small muted">
                  {t('panel.apariencia.advanced.cssHelp')}
                </span>
                <textarea
                  className="input ap-css-code"
                  rows={8}
                  maxLength={1500}
                  aria-describedby="appearance-css-help appearance-css-invalid"
                  aria-invalid={cssInvalid || undefined}
                  value={custom.css ?? ''}
                  placeholder={t('panel.apariencia.advanced.cssExample')}
                  onChange={(e) => setCustom('css', e.target.value || undefined)}
                />
              </label>
              {cssInvalid && (
                <p id="appearance-css-invalid" role="alert" className="small">
                  {t('panel.apariencia.advanced.cssInvalid')}
                </p>
              )}
            </section>
          </>
        )}
        <p className="small muted">{t('panel.apariencia.contrast')}</p>
        <SaveBar
          dirty={dirty}
          saving={saving}
          disabled={cssInvalid}
          onReset={() => {
            setTheme(saved);
            setTemplate(savedTemplate);
          }}
        />
      </form>

      <aside id="appearance-preview" className="ap-workspace__preview" aria-label={t('panel.common.preview')}>
        <div className="ap-preview-toolbar">
          <p className="eyebrow">{t('panel.common.preview')}</p>
          <div className="pn-seg" role="group" aria-label={t('panel.apariencia.workspace.device')}>
            <button type="button" aria-pressed={previewDevice === 'mobile'} onClick={() => setPreviewDevice('mobile')}>
              <Icon name="smartphone" />
              {t('panel.apariencia.workspace.mobile')}
            </button>
            <button
              type="button"
              aria-pressed={previewDevice === 'desktop'}
              onClick={() => setPreviewDevice('desktop')}
            >
              <Icon name="monitor" />
              {t('panel.apariencia.workspace.desktop')}
            </button>
          </div>
        </div>
        {!previewOnly && <p className="small muted ap-preview-hint">{t('panel.apariencia.workspace.hint')}</p>}
        <div className="ap-preview-stage" data-device={previewDevice}>
          <div className="ap-preview-device">
            <ProfilePreview
              data={{ ...profile, theme, template, cover, backgroundImage }}
              label={t('panel.common.previewOf', { name: profile.displayName })}
            />
          </div>
        </div>
        {previewOnly && (
          <div className="ap-preview-back">
            <button type="button" className="btn" onClick={() => switchPreview(false)}>
              {t('panel.apariencia.workspace.edit')}
            </button>
            <button
              type="submit"
              form="appearance-controls"
              disabled={!dirty || saving || cssInvalid}
              className="btn btn--primary"
            >
              {t(saving ? 'common.actions.saving' : 'common.actions.save')}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
