// Exportación de la bandeja en el navegador (maqueta). En la fase C: GET /api/v1/contacts/export?format=vcf|csv.
import type { Contact } from '../../../modules/contacts/types.ts';

const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

export function contactVCard(c: Contact): string {
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${esc(c.name)}`, `N:;${esc(c.name)};;;`];
  if (c.organization) lines.push(`ORG:${esc(c.organization)}`);
  if (c.headline) lines.push(`TITLE:${esc(c.headline)}`);
  if (c.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(c.email)}`);
  if (c.phoneE164) lines.push(`TEL;TYPE=CELL:${c.phoneE164}`);
  if (c.message) lines.push(`NOTE:${esc(c.message)}`);
  lines.push('END:VCARD');
  return `${lines.join('\r\n')}\r\n`;
}

/** Celda CSV con comillas y protección contra inyección de fórmulas en hojas de cálculo. */
function cell(v: string | null | boolean): string {
  let s = v === null ? '' : String(v);
  if (/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function contactsCsv(items: Contact[], headers: string[]): string {
  const rows = items.map((c) =>
    [c.name, c.email, c.phoneE164, c.organization, c.headline, c.message, c.verified, c.receivedAt].map(cell).join(','),
  );
  // BOM para que Excel reconozca UTF-8 (tildes y eñes).
  return `\uFEFF${[headers.map(cell).join(','), ...rows].join('\r\n')}\r\n`;
}
