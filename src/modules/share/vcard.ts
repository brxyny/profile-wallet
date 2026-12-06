// vCard 3.0 (RFC 2426), la versión que mejor importan iOS, Android y Google Contacts (CA-04).
// Solo incluye los campos visibles del perfil: el llamador ya entrega la vista pública.
import type { PublicProfile } from '../profiles/types.ts';

function esc(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

/** Pliega líneas a 75 octetos sin partir caracteres UTF-8 (RFC 2425 §5.8.1). */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // las continuaciones empiezan con un espacio
    if (bytes + n > limit) {
      parts.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += n;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export function buildVCard(p: PublicProfile, profileUrl: string): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(p.displayName)}`, `N:;${esc(p.displayName)};;;`];
  if (p.organization) lines.push(`ORG:${esc(p.organization)}`);
  if (p.headline) lines.push(`TITLE:${esc(p.headline)}`);
  if (p.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(p.email)}`);
  if (p.phoneE164 && p.showPhone !== false) lines.push(`TEL;TYPE=CELL:${p.phoneE164}`);
  lines.push(`URL:${profileUrl}`);
  for (const link of p.links.filter((l) => l.kind === 'social' || l.kind === 'portfolio').slice(0, 5)) {
    lines.push(`URL:${link.url}`);
  }
  if (p.locationText) lines.push(`ADR;TYPE=WORK:;;;${esc(p.locationText)};;;`);
  if (p.bio) lines.push(`NOTE:${esc(p.bio)}`);
  lines.push('END:VCARD');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
