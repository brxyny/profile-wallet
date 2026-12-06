import assert from 'node:assert/strict';
import { test } from 'node:test';
import { exchangeSchema } from '../src/modules/contacts/service.ts';
import { PRIVACY_VERSION } from '../src/modules/legal.ts';
import { loadConfig } from '../src/platform/config.ts';
import { verifyContactTurnstile } from '../src/platform/turnstile.ts';
import { contactVCard, contactsCsv } from '../src/web/components/panel/contacts-export.ts';

test('intercambio: nombre y teléfono internacional bastan, consentimiento explícito y versión vigente', () => {
  const payload = { name: '  Invitada  ', phoneE164: '+51 900 000 001', consent: true, consentVersion: PRIVACY_VERSION };
  const validated = exchangeSchema.parse(payload);
  assert.equal(validated.name, 'Invitada');
  assert.equal(validated.phoneE164, '+51900000001');
  assert.equal(validated.email, null);
  assert.equal(exchangeSchema.safeParse({ ...payload, consentVersion: 'anterior' }).success, false);
  assert.equal(exchangeSchema.safeParse({ ...payload, phoneE164: null }).success, false);
});

test('Turnstile falla cerrado en producción y exige hostname y acción correctos', async (ctx) => {
  const cfg = loadConfig({ DEMO_MODE: 'false', NODE_ENV: 'test', PUBLIC_BASE_URL: 'https://contact.example.com' });
  cfg.env = 'production';
  await assert.rejects(verifyContactTurnstile(cfg, 'fake'), { status: 503 });
  cfg.auth.turnstile = { secretKey: 'test-secret', siteKey: 'test-site' };
  await assert.rejects(verifyContactTurnstile(cfg, undefined), { status: 422 });
  let response = { success: true, hostname: 'other.example.com', action: 'contact_exchange' };
  ctx.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify(response), { status: 200 }));
  await assert.rejects(verifyContactTurnstile(cfg, 'synthetic-token'), { status: 422 });
  response = { ...response, hostname: 'contact.example.com', action: 'login' };
  await assert.rejects(verifyContactTurnstile(cfg, 'synthetic-token'), { status: 422 });
  response = { ...response, action: 'contact_exchange' };
  await verifyContactTurnstile(cfg, 'synthetic-token');
});

test('exportar contactos neutraliza fórmulas CSV y saltos de línea en vCard', () => {
  const c = { id: 'test', name: ' =1+1', email: 'guest@example.com', phoneE164: null, organization: null, headline: null,
    message: 'Hola\r\nTexto', verified: false, senderDeleted: false, senderProfileCode: null, status: 'new' as const, receivedAt: '2026-12-01T12:00:00Z' };
  assert.match(contactsCsv([c], ['name']), /"' =1\+1"/);
  assert.match(contactVCard(c), /NOTE:Hola\\nTexto\r\n/);
});
