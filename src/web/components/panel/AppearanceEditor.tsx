// Panel · Apariencia: 6 temas, modo claro/oscuro/automático y forma del avatar, con vista previa en vivo.
import { type SubmitEvent, useState } from 'react';
import {
  type AvatarShape,
  type ProfileTheme,
  THEME_PRESETS,
  type ThemeMode,
  type ThemePreset,
} from '../../../modules/profiles/catalog.ts';
import { t } from '../../../platform/i18n.ts';
import { type PreviewData, ProfilePreview } from '../islands/ProfilePreview.tsx';
import { Icon } from '../ui/Icon.tsx';
import { api } from './api.ts';
import { SaveBar, useSaver } from './ui.tsx';

const MODES: { id: ThemeMode; icon: 'sun' | 'moon' | 'smartphone' }[] = [
  { id: 'auto', icon: 'smartphone' },
  { id: 'light', icon: 'sun' },
  { id: 'dark', icon: 'moon' },
];
const SHAPES: AvatarShape[] = ['circle', 'rounded', 'square'];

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
  const { saving, run } = useSaver(live);
  const dirty = JSON.stringify(theme) !== JSON.stringify(saved);

  const onSubmit = async (ev: SubmitEvent) => {
    ev.preventDefault();
    const r = await run(() => api('PATCH', '/api/v1/profile', { theme }), t('panel.common.savedPropagation'));
    if (r) setSaved(theme);
  };

  return (
    <div className="pn-split">
      <form className="stack" style={{ ['--stack-gap' as string]: 'var(--space-6)' }} onSubmit={onSubmit}>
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
                  onChange={() => setTheme({ ...theme, preset: p })}
                />
                <span className="ap-swatch" data-preset={p} data-theme={theme.mode === 'auto' ? undefined : theme.mode}>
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

        <p className="small muted">{t('panel.apariencia.contrast')}</p>
        <SaveBar dirty={dirty} saving={saving} onReset={() => setTheme(saved)} />
      </form>

      <aside className="pn-split__aside" aria-label={t('panel.common.preview')}>
        <p className="eyebrow" style={{ marginBottom: 'var(--space-3)' }}>
          {t('panel.common.preview')}
        </p>
        <div className="pn-preview-frame">
          <ProfilePreview
            data={{ ...profile, theme }}
            label={t('panel.common.previewOf', { name: profile.displayName })}
          />
        </div>
      </aside>
    </div>
  );
}
