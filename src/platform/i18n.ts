// Catálogos de mensajes (ADR-0018). Claves estables "espacio.clave.subclave".
// Interpolación: "{name}". Plurales: claves hermanas "_one" / "_other" elegidas con Intl.PluralRules y `count`.

import admin from '../../locales/es-419/admin.json' with { type: 'json' };
import auth from '../../locales/es-419/auth.json' with { type: 'json' };
import common from '../../locales/es-419/common.json' with { type: 'json' };
import email from '../../locales/es-419/email.json' with { type: 'json' };
import landing from '../../locales/es-419/landing.json' with { type: 'json' };
import legal from '../../locales/es-419/legal.json' with { type: 'json' };
import onboarding from '../../locales/es-419/onboarding.json' with { type: 'json' };
import panel from '../../locales/es-419/panel.json' with { type: 'json' };
import profile from '../../locales/es-419/profile.json' with { type: 'json' };
import wallet from '../../locales/es-419/wallet.json' with { type: 'json' };

export const LOCALE = 'es-419';

type Tree = { [k: string]: string | Tree };
const catalog: Tree = {
  common,
  profile,
  landing,
  auth,
  onboarding,
  panel,
  legal,
  wallet,
  admin,
  email,
} as unknown as Tree;
const plural = new Intl.PluralRules(LOCALE);

export type Vars = Record<string, string | number>;

function lookup(key: string): string | Tree | undefined {
  let node: string | Tree | undefined = catalog;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return node;
}

/** Devuelve el texto de una clave. Si falta, devuelve la clave entre corchetes (la prueba de i18n lo detecta). */
export function t(key: string, vars: Vars = {}): string {
  let raw = lookup(key);
  if (typeof vars.count === 'number') {
    const form = lookup(`${key}_${plural.select(vars.count)}`) ?? lookup(`${key}_other`);
    if (typeof form === 'string') raw = form;
  }
  if (typeof raw !== 'string') return `[${key}]`;
  return raw.replace(/\{(\w+)\}/g, (_, name: string) =>
    name in vars
      ? typeof vars[name] === 'number'
        ? formatNumber(vars[name] as number)
        : String(vars[name])
      : `{${name}}`,
  );
}

/** Lista de cadenas (p. ej. preguntas frecuentes): devuelve el subárbol tal cual. */
export function tree<T = unknown>(key: string): T {
  return lookup(key) as T;
}

export function has(key: string): boolean {
  return typeof lookup(key) === 'string';
}

const nf = new Intl.NumberFormat(LOCALE);
export function formatNumber(n: number): string {
  return nf.format(n);
}

const rtf = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
export function formatRelative(date: Date, now = new Date()): string {
  const s = Math.round((date.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(s, 'second');
  if (abs < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}

const df = new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' });
export function formatDate(date: Date): string {
  return df.format(date);
}

/** +51987654321 → "+51 987 654 321" (formato simple; libphonenumber-js llegará en la fase C). */
export function formatPhone(e164: string): string {
  const m = /^\+51(\d{3})(\d{3})(\d{3})$/.exec(e164);
  return m ? `+51 ${m[1]} ${m[2]} ${m[3]}` : e164;
}
