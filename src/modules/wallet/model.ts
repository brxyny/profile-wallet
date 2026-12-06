// Modelo visual de los pases (B-05) a partir de los campos de docs/06-wallet.md §3 y §4.
// Solo presentación: el pase real lo construye el módulo wallet/ en la fase D. Sin foto personal
// en ninguno de los dos (decisión del promotor para Google; D-W3 propone lo mismo para Apple).

import type { AppConfig } from '../../platform/config.ts';
import { t } from '../../platform/i18n.ts';
import type { ThemePreset } from '../profiles/catalog.ts';
import type { PublicProfile } from '../profiles/types.ts';
import { shortUrl } from '../share/qr.ts';

/**
 * Colores del pase por tema. Fondo = acento claro del tema; texto blanco y etiquetas con el tono suave.
 * Pares verificados ≥ 4,5:1 (AA) — fondo/texto y fondo/etiqueta.
 */
export const PASS_COLORS: Record<ThemePreset, { bg: string; fg: string; label: string }> = {
  arcilla: { bg: '#a9432a', fg: '#ffffff', label: '#f9e7de' },
  tinta: { bg: '#24406b', fg: '#ffffff', label: '#dfe6f1' },
  bosque: { bg: '#2c5e45', fg: '#ffffff', label: '#dcebe2' },
  mar: { bg: '#145a71', fg: '#ffffff', label: '#d8ebf1' },
  grafito: { bg: '#3b3f46', fg: '#ffffff', label: '#e3e3e1' },
  ciruela: { bg: '#7b345c', fg: '#ffffff', label: '#f1dfe8' },
};

export type PassField = { key: string; label: string; value: string };

export type PassModel = {
  appName: string;
  colors: { bg: string; fg: string; label: string };
  qrMessage: string;
  qrAltText: string;
  revoked: boolean;
  apple: {
    description: string;
    primary: PassField[];
    secondary: PassField[];
    auxiliary: PassField[];
    back: PassField[];
  };
  google: {
    cardTitle: string;
    header: string;
    subheader: string | null;
    textModules: PassField[];
    links: { label: string; uri: string }[];
    state: 'ACTIVE' | 'EXPIRED';
  };
};

export function passModel(p: PublicProfile, cfg: AppConfig, opts: { revoked?: boolean } = {}): PassModel {
  const revoked = Boolean(opts.revoked);
  const colors = revoked ? { bg: '#55585e', fg: '#ffffff', label: '#e3e3e1' } : PASS_COLORS[p.theme.preset];
  const qr = shortUrl(cfg.shortBaseUrl, p.shortCode);
  const profileUrl = `${cfg.publicBaseUrl}/${p.slug}`;
  const app = cfg.appName;

  if (revoked) {
    // Contenido neutro antes de anular (ADR-0009): no quedan datos personales en el proveedor.
    const neutral = t('wallet.pass.revokedTitle');
    return {
      appName: app,
      colors,
      qrMessage: '',
      qrAltText: '',
      revoked,
      apple: {
        description: neutral,
        primary: [{ key: 'name', label: '', value: neutral }],
        secondary: [{ key: 'note', label: '', value: t('wallet.pass.revokedBody') }],
        auxiliary: [],
        back: [{ key: 'notice', label: t('wallet.pass.labels.notice'), value: t('wallet.pass.revokedBody') }],
      },
      google: {
        cardTitle: app,
        header: neutral,
        subheader: null,
        textModules: [{ key: 'note', label: '', value: t('wallet.pass.revokedBody') }],
        links: [],
        state: 'EXPIRED',
      },
    };
  }

  const org = p.organization
    ? [{ key: 'org', label: t('wallet.pass.labels.organization'), value: p.organization }]
    : [];
  return {
    appName: app,
    colors,
    qrMessage: qr,
    qrAltText: qr.replace(/^https?:\/\//, ''),
    revoked,
    apple: {
      description: t('wallet.pass.description', { name: p.displayName }),
      primary: [{ key: 'name', label: t('wallet.pass.labels.name'), value: p.displayName }],
      secondary: p.headline ? [{ key: 'headline', label: t('wallet.pass.labels.headline'), value: p.headline }] : [],
      auxiliary: org,
      back: [
        { key: 'profile', label: t('wallet.pass.labels.profile'), value: profileUrl },
        { key: 'notice', label: t('wallet.pass.labels.notice'), value: t('wallet.pass.notice', { app }) },
        { key: 'support', label: t('wallet.pass.labels.support'), value: `${cfg.publicBaseUrl}/soporte` },
        { key: 'privacy', label: t('wallet.pass.labels.privacy'), value: `${cfg.publicBaseUrl}/privacidad` },
      ],
    },
    google: {
      cardTitle: app,
      header: p.displayName,
      subheader: p.headline,
      textModules: org,
      links: [{ label: t('wallet.pass.labels.profile'), uri: profileUrl }],
      state: 'ACTIVE',
    },
  };
}
