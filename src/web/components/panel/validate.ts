// Validaciones del lado del cliente del panel. Son una ayuda de UX: la API repite cada regla (fase C)
// y es la que decide. Límites de docs/02-modelo-de-datos.md y ADR-0013.

export const LIMITS = {
  displayName: 60,
  headline: 80,
  bio: 280,
  organization: 80,
  locationText: 60,
  linkLabel: 60,
  linkDescription: 140,
  url: 2048,
  linksPerProfile: 30,
  slugMin: 3,
  slugMax: 30,
} as const;

export type UrlError = 'required' | 'invalid' | 'https' | 'scheme' | 'ip' | 'host' | 'tooLong';

/** CA-14: solo https, sin javascript:/data:, sin IP literal, host con punto, ≤ 2048. */
export function checkLinkUrl(raw: string): UrlError | null {
  const v = raw.trim();
  if (!v) return 'required';
  if (v.length > LIMITS.url) return 'tooLong';
  if (/^\s*(javascript|data|vbscript|file):/i.test(v)) return 'scheme';
  let u: URL;
  try {
    u = new URL(v);
  } catch {
    return 'invalid';
  }
  if (u.protocol === 'http:') return 'https';
  if (u.protocol !== 'https:') return 'scheme';
  const host = u.hostname;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith('[')) return 'ip';
  if (!host.includes('.') || host.endsWith('.')) return 'host';
  return null;
}

/** Sugiere https:// si la persona escribió solo el dominio. */
export function normalizeUrlInput(raw: string): string {
  const v = raw.trim();
  if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /^[^\s/]+\.[^\s]+/.test(v)) return `https://${v}`;
  return v;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export function isEmail(v: string): boolean {
  return EMAIL.test(v.trim());
}

/** Teléfono en E.164 (+ y 8 a 15 dígitos). Acepta espacios y guiones al escribir. */
export function toE164(raw: string): string | null {
  const digits = raw.replace(/[\s()-]/g, '');
  if (/^9\d{8}$/.test(digits)) return `+51${digits}`; // celular peruano sin prefijo
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

export type SlugError = 'short' | 'long' | 'chars' | 'dash' | 'reserved' | 'taken' | 'same';

/** Normalización y reglas de ADR-0006. La disponibilidad real la responde la API. */
export function checkSlug(slug: string): SlugError | null {
  if (slug.length < LIMITS.slugMin) return 'short';
  if (slug.length > LIMITS.slugMax) return 'long';
  if (!/^[a-z0-9-]+$/.test(slug)) return 'chars';
  if (/^-|-$|--/.test(slug)) return 'dash';
  return null;
}
