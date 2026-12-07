// Vista previa del perfil en React (onboarding, editor y Apariencia).
// Reproduce el marcado de ProfileView.astro con las mismas clases `.pf-*`: si cambias uno, cambia el otro.
import '../../styles/profile.css';
import type { CSSProperties } from 'react';
import { customLinkIcon, profileAppearance } from '../../../modules/profiles/appearance.ts';
import type { LinkKind, Platform, ProfileTheme } from '../../../modules/profiles/catalog.ts';
import { TEMPLATES, type TemplateId } from '../../../modules/profiles/catalog.ts';
import { t } from '../../../platform/i18n.ts';
import { displayHost, initials } from '../../lib/format.ts';
import { isBrandIcon, linkIcon } from '../icons.ts';
import { Icon } from '../ui/Icon.tsx';

export type PreviewLink = {
  id: string;
  kind: LinkKind;
  platform: Platform | null;
  label: string;
  description?: string | null;
  url: string;
};

export type PreviewData = {
  displayName: string;
  headline?: string | null;
  bio?: string | null;
  organization?: string | null;
  locationText?: string | null;
  /** URL local (object URL) o de media; sin ella se muestran las iniciales. */
  avatarUrl?: string | null;
  cover?: string | null;
  backgroundImage?: string | null;
  template: TemplateId;
  theme: ProfileTheme;
  showEmail?: boolean;
  showPhone?: boolean;
  whatsapp?: boolean;
  acceptsContacts?: boolean;
  links: PreviewLink[];
};

export function ProfilePreview({ data, label }: { data: PreviewData; label?: string }) {
  const tpl = TEMPLATES[data.template];
  const name = data.displayName.trim() || t('onboarding.preview.namePlaceholder');
  const links = data.links.filter((l) => l.label.trim() && l.url.trim());
  const cta = links.filter((l) => l.kind === 'cta');
  const portfolio = tpl.emphasis === 'portfolio' ? links.filter((l) => l.kind === 'portfolio') : [];
  const projects = tpl.emphasis === 'projects' ? links.filter((l) => l.kind === 'project') : [];
  const used = new Set([...cta, ...portfolio, ...projects].map((l) => l.id));
  const rest = links.filter((l) => !used.has(l.id));
  const mode = data.theme.mode === 'auto' ? undefined : data.theme.mode;
  const appearance = profileAppearance(data.theme);
  const iconFor = (l: PreviewLink) => customLinkIcon(data.theme, l.id) ?? linkIcon(l.kind, l.platform, l.url);

  return (
    <div className="pf-preview" aria-label={label} role="img">
      <div
        className="pf-page"
        data-preset={data.theme.preset}
        data-theme={mode}
        {...appearance.attributes}
        data-profile-background-image={data.backgroundImage ? 'true' : undefined}
        style={appearance.variables as CSSProperties}
      >
        {data.backgroundImage && (
          <div className="pf-canvas-image" aria-hidden="true">
            <img src={data.backgroundImage} alt="" />
          </div>
        )}
        <div className="pf">
          <section className={`pf-card${data.cover ? ' pf-card--cover' : ''}`}>
            {data.cover && <img className="pf-cover" src={data.cover} alt="" />}
            <header className="pf-head">
              {data.avatarUrl ? (
                <img
                  className={`pf-avatar pf-avatar--${data.theme.avatarShape}`}
                  src={data.avatarUrl}
                  alt=""
                  width={96}
                  height={96}
                />
              ) : (
                <span className={`pf-avatar pf-avatar--initials pf-avatar--${data.theme.avatarShape}`}>
                  {initials(name)}
                </span>
              )}
              <p className="pf-name">{name}</p>
              {data.headline && <p className="pf-headline">{data.headline}</p>}
              {(data.organization || data.locationText) && (
                <p className="pf-meta">
                  {data.organization && (
                    <span>
                      <Icon name="building" />
                      {data.organization}
                    </span>
                  )}
                  {data.locationText && (
                    <span>
                      <Icon name="map-pin" />
                      {data.locationText}
                    </span>
                  )}
                </p>
              )}
            </header>
            {data.bio && <p className="pf-bio">{data.bio}</p>}
            <div className="pf-actions">
              <span className="btn btn--primary btn--lg">
                <Icon name="contact-save" />
                {t('profile.actions.saveContact')}
              </span>
              <span className="btn btn--lg btn--icon">
                <Icon name="share" />
              </span>
            </div>
            {data.acceptsContacts !== false && (
              <span className="btn btn--block" style={{ marginTop: 'var(--space-2)' }}>
                <Icon name="user-plus" />
                {t('profile.exchange.open')}
              </span>
            )}
            {(data.showEmail || data.showPhone || data.whatsapp) && (
              <ul className="pf-contact">
                {data.showEmail && (
                  <li>
                    <span className="pf-contact-item">
                      <Icon name="mail" />
                      {t('profile.actions.email')}
                    </span>
                  </li>
                )}
                {data.showPhone && (
                  <li>
                    <span className="pf-contact-item">
                      <Icon name="phone" />
                      {t('profile.actions.call')}
                    </span>
                  </li>
                )}
                {data.whatsapp && (
                  <li>
                    <span className="pf-contact-item">
                      <Icon name="brand-whatsapp" />
                      {t('profile.actions.whatsapp')}
                    </span>
                  </li>
                )}
              </ul>
            )}
          </section>

          {cta.length > 0 && (
            <div className="pf-cta">
              {cta.map((l) => (
                <span key={l.id} className="btn btn--ink btn--lg btn--block">
                  <span className="row">
                    {(customLinkIcon(data.theme, l.id) || isBrandIcon(iconFor(l))) && <Icon name={iconFor(l)} />}
                    {l.label}
                  </span>
                  <Icon name="arrow-right" />
                </span>
              ))}
            </div>
          )}

          {portfolio.length > 0 && (
            <section className="pf-section">
              <h2>{t('profile.sections.portfolio')}</h2>
              <ul className="pf-grid">
                {portfolio.map((l) => (
                  <li key={l.id}>
                    <span className="pf-tile">
                      <Icon name={iconFor(l)} />
                      <strong>{l.label}</strong>
                      <span>{l.description || displayHost(l.url)}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {projects.length > 0 && (
            <section className="pf-section">
              <h2>{t('profile.sections.projects')}</h2>
              <ul className="pf-links">
                {projects.map((l) => (
                  <li key={l.id}>
                    <span className="pf-link pf-link--project">
                      <span className="pf-link__icon">
                        <Icon name={iconFor(l)} />
                      </span>
                      <span className="pf-link__text">
                        <span className="pf-link__label">{l.label}</span>
                        {l.description && <span className="pf-link__desc">{l.description}</span>}
                        <span className="pf-link__host">{displayHost(l.url)}</span>
                      </span>
                      <span className="pf-link__go">
                        <Icon name="external" />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {rest.length > 0 && (
            <section className="pf-section">
              <h2>{t('profile.sections.links')}</h2>
              <ul className="pf-links">
                {rest.map((l) => (
                  <li key={l.id}>
                    <span className="pf-link">
                      <span className="pf-link__icon">
                        <Icon name={iconFor(l)} />
                      </span>
                      <span className="pf-link__text">
                        <span className="pf-link__label">{l.label}</span>
                        <span className="pf-link__host">{displayHost(l.url)}</span>
                      </span>
                      <span className="pf-link__go">
                        <Icon name="chevron-right" />
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="pf-foot">
            <span className="btn btn--sm btn--ghost pf-preview-link">{t('profile.foot.createYours')}</span>
            <nav>
              <span className="pf-attrib pf-preview-link">{t('common.attribution')}</span>
              <span className="pf-preview-link">{t('profile.foot.privacy')}</span>
              <span className="btn btn--ghost btn--sm">
                <Icon name="flag" />
                {t('profile.report.link')}
              </span>
            </nav>
          </footer>
        </div>
      </div>
    </div>
  );
}
