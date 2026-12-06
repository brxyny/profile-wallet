// Integración contra el build real (ejecuta `npm run build` antes). Cubre CA-02, CA-03, CA-07, CA-20 y ADR-0006/0007.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { loadConfig } from '../src/platform/config.ts';
import { type AstroHandler, buildApp } from '../src/server/app.ts';

const entry = new URL('../dist/server/entry.mjs', import.meta.url);
const built = existsSync(entry);
const skip = built ? false : 'falta dist/: ejecuta npm run build';
let app: FastifyInstance;

before(async () => {
  if (!built) return;
  const { handler } = (await import(entry.href)) as { handler: AstroHandler };
  app = await buildApp({
    config: loadConfig({ DEMO_MODE: 'true' }),
    astroHandler: handler,
    clientDir: fileURLToPath(new URL('../dist/client/', import.meta.url)),
    logger: false,
  });
  await app.ready();
});
after(() => app?.close());

test('perfil público: 200, caché pública, Cache-Tag y noindex (CA-02, CA-20)', { skip }, async () => {
  const r = await app.inject('/ana-quispe');
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['cache-control'], 'public, max-age=0, s-maxage=300, stale-while-revalidate=60');
  assert.equal(r.headers['cache-tag'], 'p-demo-ana');
  assert.equal(r.headers['set-cookie'], undefined);
  assert.match(r.body, /<meta name="robots" content="noindex, nofollow">/);
  assert.match(r.body, /Ana Quispe/);
});

test('HTML idéntico con o sin cookie de sesión y sin Set-Cookie (CA-07)', { skip }, async () => {
  const a = await app.inject('/diego-huaman');
  const b = await app.inject({ url: '/diego-huaman', headers: { cookie: '__Host-session=abc' } });
  assert.equal(a.body, b.body);
  assert.equal(b.headers['set-cookie'], undefined);
  assert.equal(b.headers['cache-control'], a.headers['cache-control']);
});

test('slug anterior → 301; eliminado → 410; libre → 404 (ADR-0006)', { skip }, async () => {
  const prev = await app.inject('/ana-q');
  assert.equal(prev.statusCode, 301);
  assert.equal(prev.headers.location, '/ana-quispe');
  assert.equal((await app.inject('/perfil-eliminado')).statusCode, 410);
  const nf = await app.inject('/no-existe-este');
  assert.equal(nf.statusCode, 404);
  assert.equal(nf.headers['cache-control'], 'public, s-maxage=60');
});

test('código corto: 301 cacheable; retirado 410; malformado 404 (CA-03)', { skip }, async () => {
  const r = await app.inject('/c/K7M2XQ9D');
  assert.equal(r.statusCode, 301);
  assert.equal(r.headers.location, '/ana-quispe');
  assert.equal(r.headers['cache-control'], 'public, max-age=3600, s-maxage=300');
  assert.equal((await app.inject('/c/zz9zz9zz')).statusCode, 410);
  assert.equal((await app.inject('/c/0000')).statusCode, 404);
});

test('vCard y QR del perfil', { skip }, async () => {
  const v = await app.inject('/ana-quispe/vcard');
  assert.equal(v.headers['content-type'], 'text/vcard; charset=utf-8');
  assert.match(v.body, /^BEGIN:VCARD\r\n/);
  const q = await app.inject('/ana-quispe/qr.svg');
  assert.match(String(q.headers['content-type']), /^image\/svg\+xml/);
});

test('API desconocida → 404 problem+json privado; páginas privadas sin caché', { skip }, async () => {
  const r = await app.inject('/api/v1/nada');
  assert.equal(r.statusCode, 404);
  assert.match(String(r.headers['content-type']), /application\/problem\+json/);
  const e = await app.inject('/entrar');
  assert.equal(e.headers['cache-control'], 'private, no-store');
});

test('cabeceras de seguridad en todas las respuestas', { skip }, async () => {
  const r = await app.inject('/');
  assert.equal(r.headers['x-content-type-options'], 'nosniff');
  assert.equal(r.headers['x-frame-options'], 'DENY');
  assert.ok(r.headers['x-request-id']);
});
