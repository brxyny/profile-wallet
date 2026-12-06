import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_PROFILES, demoResolveCode, demoResolveSlug } from '../src/demo/profiles.ts';
import { printableQr, qrSvg } from '../src/modules/share/qr.ts';
import { checkSlugShape, skeleton } from '../src/modules/share/slug.ts';
import { buildVCard } from '../src/modules/share/vcard.ts';
import { isShortDomainConfirmed, loadConfig } from '../src/platform/config.ts';
import { t } from '../src/platform/i18n.ts';
import { initials, slugify } from '../src/web/lib/format.ts';

const ana = DEMO_PROFILES.find((p) => p.slug === 'ana-quispe')!;

test('vCard: CRLF, campos visibles y escape (CA-04)', () => {
  const v = buildVCard({ ...ana, organization: 'Estudio; Quispe, SAC' }, 'https://x.test/ana-quispe');
  assert.ok(v.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'));
  assert.ok(v.endsWith('END:VCARD\r\n'));
  assert.match(v, /ORG:Estudio\\; Quispe\\, SAC/);
  assert.match(v, /EMAIL;TYPE=INTERNET:ana@example.com/);
  assert.doesNotMatch(v, /TEL/, 'sin teléfono visible no hay TEL');
});

test('vCard: líneas plegadas a 75 octetos sin romper UTF-8', () => {
  const v = buildVCard({ ...ana, bio: 'ñ'.repeat(200) }, 'https://x.test/a');
  for (const line of v.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  const unfolded = v.replace(/\r\n /g, '');
  assert.match(unfolded, new RegExp(`NOTE:${'ñ'.repeat(200)}`));
});

test('slug: forma, reservados y confundibles (ADR-0006)', () => {
  assert.equal(checkSlugShape('ana-quispe'), 'ok');
  assert.equal(checkSlugShape('ab'), 'invalid');
  assert.equal(checkSlugShape('-ana'), 'invalid');
  assert.equal(checkSlugShape('ana--q'), 'invalid');
  assert.equal(checkSlugShape('Ana'), 'invalid');
  assert.equal(checkSlugShape('panel'), 'reserved');
  assert.equal(checkSlugShape('ejemplo'), 'reserved');
  assert.equal(checkSlugShape('p0locreativo'), 'reserved');
  assert.equal(checkSlugShape('po-lo-creativo'), 'reserved');
  assert.equal(skeleton('a1-b0'), 'aibo');
});

test('slugify sugiere slugs válidos', () => {
  assert.equal(slugify('  Lucía Mendoza Ñuñez '), 'lucia-mendoza-nunez');
  assert.equal(checkSlugShape(slugify('José María de la Cruz Pérez')), 'ok');
  assert.equal(initials('Café Ccori'), 'CC');
});

test('config: maqueta prohibida en producción y https obligatorio', () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', DEMO_MODE: 'true', PUBLIC_BASE_URL: 'https://a.pe' }),
    /DEMO_MODE/,
  );
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', DEMO_MODE: 'false', PUBLIC_BASE_URL: 'http://a.pe' }),
    /https/,
  );
  assert.throws(() => loadConfig({ PUBLIC_BASE_URL: 'http://a.pe/ruta' }), /origen/);
  const prodEnv = {
    NODE_ENV: 'production',
    PUBLIC_BASE_URL: 'https://a.pe',
    SHORT_BASE_URL: 'https://t.pe',
    PRODUCTION_SHORT_DOMAINS: 'T.pe',
    DATABASE_URL: 'postgresql://u:p@db:5432/x',
    BETTER_AUTH_SECRET: 'x'.repeat(40),
    TURNSTILE_SITE_KEY: 'site',
    TURNSTILE_SECRET_KEY: 'secret',
    SMTP_HOST: 'smtp.example.com',
    SMTP_USER: 'u',
    SMTP_PASSWORD: 'p',
    LEGAL_DOCS_CONFIGURED: 'true',
    SOURCE_REPOSITORY_URL: 'https://code.example.com/profile-wallet',
  };
  // En producción faltar autenticación, Turnstile o correo real impide arrancar.
  assert.throws(() => loadConfig({ ...prodEnv, TURNSTILE_SECRET_KEY: '' }), /Turnstile|TURNSTILE/);
  assert.throws(() => loadConfig({ ...prodEnv, BETTER_AUTH_SECRET: 'corto' }), /32/);
  assert.throws(() => loadConfig({ ...prodEnv, LEGAL_DOCS_CONFIGURED: 'false' }), /LEGAL_DOCS_CONFIGURED/);
  assert.throws(() => loadConfig({ ...prodEnv, SOURCE_REPOSITORY_URL: '' }), /SOURCE_REPOSITORY_URL/);
  assert.throws(() => loadConfig({ ...prodEnv, SOURCE_REPOSITORY_URL: 'http://code.example.com' }), /SOURCE_REPOSITORY_URL/);
  assert.throws(() => loadConfig({ ...prodEnv, SOURCE_REPOSITORY_URL: 'https://user:password@code.example.com' }), /SOURCE_REPOSITORY_URL/);
  const prod = loadConfig(prodEnv);
  assert.equal(prod.demoMode, false);
  assert.equal(prod.email.transport, 'smtp');
  assert.ok(prod.auth.turnstile, 'Turnstile activo en producción');
  // En localhost Turnstile no se activa salvo que se pida (el widget está registrado para el dominio real).
  assert.equal(loadConfig({ TURNSTILE_SITE_KEY: 's', TURNSTILE_SECRET_KEY: 'k' }).auth.turnstile, null);
  assert.equal(isShortDomainConfirmed(prod), true);
  assert.equal(isShortDomainConfirmed(loadConfig({})), false);
});

test('datos de ejemplo: coherentes con el esquema', () => {
  const codes = new Set<string>();
  for (const p of DEMO_PROFILES) {
    assert.equal(checkSlugShape(p.slug), 'ok', p.slug);
    assert.match(p.shortCode, /^[a-hj-km-np-z2-9]{8}$/);
    assert.ok(!codes.has(p.shortCode));
    codes.add(p.shortCode);
    assert.equal(p.isSample, true);
    assert.equal(p.indexable, false, 'noindex por defecto');
    for (const l of p.links) assert.match(l.url, /^https:\/\/example\.com\//, 'solo example.com');
    if (p.whatsapp) assert.ok(p.phoneE164);
  }
  assert.deepEqual(demoResolveSlug('ana-q'), { kind: 'redirect', to: '/ana-quispe' });
  assert.deepEqual(demoResolveSlug('perfil-eliminado'), { kind: 'gone' });
  assert.deepEqual(demoResolveCode('k7m2xq9d'), { kind: 'redirect', to: '/ana-quispe' });
});

test('i18n: interpolación y plurales', () => {
  assert.equal(t('auth.errors.wrongCode', { count: 1 }), 'Código incorrecto. Te queda 1 intento.');
  assert.equal(t('auth.errors.wrongCode', { count: 3 }), 'Código incorrecto. Te quedan 3 intentos.');
  assert.equal(t('no.existe'), '[no.existe]');
});

test('QR imprimible: zona de silencio y banda de vista previa (ADR-0012)', async () => {
  const raw = await qrSvg('https://t.test/c/k7m2xq9d');
  const n = Number(/viewBox="0 0 (\d+)/.exec(raw)![1]);
  const plain = printableQr(raw);
  assert.match(plain, new RegExp(`viewBox="0 0 ${n + 8} ${n + 8}"`));
  assert.doesNotMatch(plain, /<text/);
  const preview = printableQr(raw, 'VISTA PREVIA');
  assert.match(preview, new RegExp(`viewBox="0 0 ${n + 8} ${n + 14}"`));
  assert.match(preview, />VISTA PREVIA<\/text>/);
});
