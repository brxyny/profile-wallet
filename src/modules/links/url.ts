// Validación de URL de enlaces (CA-14). Pura: la usan el servidor y el navegador.
// Solo https, sin credenciales, sin IP literales, host con punto y no bloqueado.

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: 'url_invalid' | 'url_blocked' };

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;

export function normalizeUrl(input: string): string {
  const v = input.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
}

export function checkUrl(input: string, blocked: ReadonlySet<string> = new Set(), max = 2048): UrlCheck {
  const raw = normalizeUrl(input);
  if (raw.length > max) return { ok: false, reason: 'url_invalid' };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, reason: 'url_invalid' };
  }
  if (u.protocol !== 'https:') return { ok: false, reason: 'url_invalid' };
  if (u.username || u.password) return { ok: false, reason: 'url_invalid' };
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') || IPV4.test(host) || host.startsWith('[')) return { ok: false, reason: 'url_invalid' };
  // Bloquea el dominio y cualquiera de sus subdominios.
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    if (blocked.has(parts.slice(i).join('.'))) return { ok: false, reason: 'url_blocked' };
  }
  return { ok: true, url: u.toString() };
}
