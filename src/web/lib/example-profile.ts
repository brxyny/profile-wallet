// Ejemplos públicos independientes de DEMO_MODE y de la base de datos.
import { DEMO_PROFILES } from '../../demo/profiles.ts';
import type { PublicProfile } from '../../modules/profiles/types.ts';
import { passModel } from '../../modules/wallet/model.ts';
import type { AppConfig } from '../../platform/config.ts';

export const examplePath = (slug: string) => `/ejemplo/${slug}`;
export const exampleUrl = (cfg: AppConfig, slug: string) => `${cfg.publicBaseUrl}${examplePath(slug)}`;

export const EXAMPLE_PROFILES: PublicProfile[] = DEMO_PROFILES.map((p) => ({
  ...p,
  organization: p.slug === 'diego-huaman' ? 'Estudio Huamán (ejemplo)' : p.organization,
  avatar: ['ana-quispe', 'diego-huaman'].includes(p.slug)
    ? { src: `/examples/avatar-${p.slug === 'ana-quispe' ? 'ana' : 'diego'}.svg`, srcset: `/examples/avatar-${p.slug === 'ana-quispe' ? 'ana' : 'diego'}.svg 256w` }
    : p.avatar,
  // Nunca publicar teléfonos ficticios que puedan pertenecer a alguien, ni recibir datos reales.
  phoneE164: null,
  whatsapp: false,
  acceptsContacts: false,
  indexable: false,
  isSample: true,
}));

export const exampleProfile = (slug: string) => EXAMPLE_PROFILES.find((p) => p.slug === slug);

/** Mismos campos y colores que un pase real, pero un QR que solo abre el ejemplo. No se firma ni emite. */
export function examplePass(p: PublicProfile, cfg: AppConfig) {
  const model = passModel(p, cfg);
  const url = exampleUrl(cfg, p.slug);
  return {
    ...model,
    qrMessage: url,
    qrAltText: url.replace(/^https?:\/\//, ''),
    apple: { ...model.apple, back: model.apple.back.map((f) => f.key === 'profile' ? { ...f, value: url } : f) },
    google: { ...model.google, links: model.google.links.map((l) => ({ ...l, uri: url })) },
  };
}
