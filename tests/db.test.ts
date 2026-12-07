// Integración con PostgreSQL real (F-02, F-03, P-01, P-02). Usa una base aparte: <DATABASE_URL>_test.
// Requiere `npm run db:up` y `npm run build` (para las páginas públicas). Sin DATABASE_URL se omite.
import './support-env.ts';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance } from 'fastify';
import { unzipSync } from 'fflate';
import pg from 'pg';
import sharp from 'sharp';
import { migrate } from '../scripts/migrate.ts';
import { PRIVACY_VERSION, TERMS_VERSION } from '../src/modules/legal.ts';
import { createWalletService } from '../src/modules/wallet/service.ts';
import { loadConfig } from '../src/platform/config.ts';
import { closeDb, getDb } from '../src/platform/db/index.ts';
import { type EmailMessage, setEmailSender } from '../src/platform/email/index.ts';
import { DiskStore } from '../src/platform/media/store.ts';
import { runOutboxOnce } from '../src/platform/outbox.ts';
import { type AstroHandler, buildApp } from '../src/server/app.ts';
import { createServices } from '../src/server/services.ts';
import { iconShape } from '../src/web/components/icons.ts';
import { testAppleSigner } from './support-apple.ts';

function envFile(): Record<string, string> {
  const path = new URL('../.env', import.meta.url);
  if (!existsSync(path)) return {};
  return Object.fromEntries(
    readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .map((l) => /^([A-Z0-9_]+)=(.*)$/.exec(l))
      .filter((m): m is RegExpExecArray => Boolean(m))
      .map((m) => [m[1]!, m[2]!.replace(/^"|"$/g, '')]),
  );
}

const baseUrl = process.env.DATABASE_URL || envFile().DATABASE_URL;
const entry = new URL('../dist/server/entry.mjs', import.meta.url);
const skip = !baseUrl ? 'sin DATABASE_URL' : !existsSync(entry) ? 'falta dist/: ejecuta npm run build' : false;
const ORIGIN = 'http://localhost:4321';
// El módulo SSR también lee config() directamente, no solo la configuración de Fastify.
process.env.DEMO_MODE = 'false';

let app: FastifyInstance;
let testUrl = '';
const mediaDir = mkdtempSync(join(tmpdir(), 'pw-media-'));
const store = new DiskStore(mediaDir);
const sent: EmailMessage[] = [];

before(async () => {
  if (skip) return;
  const admin = new URL(baseUrl!);
  const dbName = `${admin.pathname.slice(1)}_test`;
  testUrl = Object.assign(new URL(baseUrl!), { pathname: `/${dbName}` }).toString();
  // Base limpia en cada ejecución.
  const c = new pg.Client({ connectionString: baseUrl });
  await c.connect();
  await c.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
  await c.query(`CREATE DATABASE "${dbName}"`);
  await c.end();
  await migrate(testUrl, { log: () => {} });

  setEmailSender({
    async send(m) {
      sent.push(m);
      return { status: 'accepted' };
    },
  });
  const config = loadConfig({
    NODE_ENV: 'test',
    DEMO_MODE: 'false',
    DATABASE_URL: testUrl,
    BETTER_AUTH_SECRET: 'prueba-'.repeat(8),
    PUBLIC_BASE_URL: ORIGIN,
    MEDIA_DIR: mediaDir,
  });
  const { handler } = (await import(entry.href)) as { handler: AstroHandler };
  app = await buildApp({
    config,
    astroHandler: handler,
    clientDir: fileURLToPath(new URL('../dist/client/', import.meta.url)),
    logger: false,
    services: (() => {
      // Wallet con la cadena sintética de Apple y sin Google: las pruebas no usan identidades reales ni red.
      const s = createServices(config, { media: store });
      s.wallet = createWalletService({
        db: s.db!,
        config,
        profiles: s.profiles!,
        apple: testAppleSigner(),
        google: null,
      });
      return s;
    })(),
    outbox: false,
  });
  await app.ready();
});

after(async () => {
  await app?.close();
  await closeDb();
  rmSync(mediaDir, { recursive: true, force: true });
});

const json = { 'content-type': 'application/json', origin: ORIGIN };

test('portada y ejemplos públicos funcionan sin DEMO_MODE, sin recibir datos ni ocupar slugs reales', { skip }, async () => {
  const home = await app.inject('/');
  assert.equal(home.statusCode, 200);
  assert.match(home.body, /wp-apple/);
  assert.match(home.body, /wp-google/);
  assert.match(home.body, /wp-apple__thumbnail/);
  assert.match(home.body, /wp-google__photo/);
  for (const path of ['/examples/avatar-ana.svg', '/examples/avatar-diego.svg']) {
    assert.ok(home.body.includes(path));
    const asset = await app.inject(path);
    assert.equal(asset.statusCode, 200);
    assert.match(String(asset.headers['content-type']), /image\/svg/);
  }
  for (const slug of ['ana-quispe', 'diego-huaman', 'lucia-mendoza', 'valeria-rojas', 'mateo-flores', 'cafe-ccori', 'jorge-salazar']) {
    assert.ok(home.body.includes(`href="/ejemplo/${slug}"`));
    const r = await app.inject(`/ejemplo/${slug}`);
    assert.equal(r.statusCode, 200);
    assert.match(r.body, /Perfil de ejemplo/);
    assert.match(r.body, /noindex, nofollow/);
    assert.match(r.body, /data-demo="true"/);
    assert.doesNotMatch(r.body, /data-open="(?:exchange|report)"|href="tel:|wa\.me\//);
    assert.ok(r.body.includes(`href="/ejemplo/${slug}/vcard"`));
    const v = await app.inject(`/ejemplo/${slug}/vcard`);
    assert.equal(v.statusCode, 200);
    assert.match(v.body, /FN:.*\(Ejemplo\)/);
    assert.ok(v.body.includes(`/ejemplo/${slug}`));
    assert.doesNotMatch(v.body, /TEL;/);
  }
  const old = await app.inject('/ana-quispe');
  assert.equal(old.statusCode, 302);
  assert.equal(old.headers.location, '/ejemplo/ana-quispe');
  assert.equal(old.headers['cache-control'], 'private, no-store');
  assert.equal((await app.inject('/ejemplo/no-existe')).statusCode, 404);
  await ownerWith('slug-ejemplo@example.com', 'ana-quispe');
  const real = await app.inject('/ana-quispe');
  assert.equal(real.statusCode, 200);
  assert.match(real.body, /Perfil ana-quispe/);
  const sample = await app.inject('/ejemplo/ana-quispe');
  assert.match(sample.body, /Perfil de ejemplo/);
});

let nextTestClient = 1;

/** Entra con código de correo y devuelve la cookie de sesión. */
async function signIn(email: string): Promise<string> {
  // Las cuentas de prueba simulan clientes distintos y no comparten la cuota de acceso por IP.
  const headers = { ...json, 'x-forwarded-for': `192.0.2.${nextTestClient++}` };
  const r1 = await app.inject({
    method: 'POST',
    url: '/api/auth/email-otp/send-verification-otp',
    headers,
    payload: { email, type: 'sign-in' },
  });
  assert.equal(r1.statusCode, 200, r1.body);
  const otp = sent.filter((m) => m.to === email).at(-1)!.vars.code!;
  assert.match(otp, /^\d{6}$/);
  const r2 = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email-otp',
    headers,
    payload: { email, otp },
  });
  assert.equal(r2.statusCode, 200, r2.body);
  const cookie = ([] as string[]).concat(r2.headers['set-cookie'] ?? []).find((c) => c.startsWith('pw.session_token='));
  assert.ok(cookie, 'cookie de sesión');
  return cookie.split(';')[0]!;
}

async function onboard(cookie: string) {
  const r = await app.inject({
    method: 'POST',
    url: '/api/v1/me/onboarding',
    headers: { ...json, cookie },
    payload: { ageConfirmed: true, termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION },
  });
  assert.equal(r.statusCode, 200, r.body);
}

test('migraciones: idempotentes y protegidas contra cambios', { skip }, async () => {
  const logs: string[] = [];
  await migrate(testUrl, { log: (m) => logs.push(m) });
  assert.deepEqual(logs, ['Base de datos al día.']);
});

test('código de un solo uso: incorrecto → 400; correcto → sesión; /me sin perfil', { skip }, async () => {
  await app.inject({
    method: 'POST',
    url: '/api/auth/email-otp/send-verification-otp',
    headers: json,
    payload: { email: 'a@example.com', type: 'sign-in' },
  });
  const bad = await app.inject({
    method: 'POST',
    url: '/api/auth/sign-in/email-otp',
    headers: json,
    payload: { email: 'a@example.com', otp: '000000' },
  });
  assert.equal(bad.statusCode, 400);
  const cookie = await signIn('a@example.com');
  const me = await app.inject({ url: '/api/v1/me', headers: { cookie } });
  assert.equal(me.statusCode, 200);
  assert.equal(me.json().onboarded, false);
  assert.equal(me.json().hasProfile, false);
  assert.equal(me.headers['cache-control'], 'private, no-store');
});

test('menú público y entrada reutilizan una sesión sin personalizar el HTML cacheable', { skip }, async () => {
  const guest = await app.inject('/api/v1/me/summary');
  assert.equal(guest.statusCode, 200);
  assert.deepEqual(guest.json(), { signedIn: false });
  assert.equal(guest.headers['cache-control'], 'private, no-store');
  const login = await app.inject('/entrar?crear=1');
  assert.equal(login.statusCode, 200);
  assert.equal(login.headers['cache-control'], 'private, no-store');

  const cookie = await signIn('nav-session@example.com');
  const summary = await app.inject({ url: '/api/v1/me/summary', headers: { cookie } });
  assert.deepEqual(summary.json(), { signedIn: true });
  assert.equal(summary.headers['cache-control'], 'private, no-store');

  const reuseLogin = async (url: string, destination: string) => {
    const res = await app.inject({ url, headers: { cookie } });
    assert.equal(res.statusCode, 303);
    assert.equal(res.headers.location, destination);
    assert.equal(res.headers['cache-control'], 'private, no-store');
  };
  await reuseLogin('/entrar?crear=1', '/bienvenida');
  await onboard(cookie);
  await reuseLogin('/entrar', '/crear');

  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/profile',
    headers: { ...json, cookie },
    payload: { displayName: 'Prueba de navegación', slug: 'prueba-nav', publish: true },
  });
  assert.equal(created.statusCode, 201, created.body);

  const owner = await app.inject({ url: '/api/v1/me/summary', headers: { cookie } });
  assert.equal(owner.json().signedIn, true);
  assert.equal(owner.json().profileCode, created.json().shortCode);
  assert.equal(owner.headers['cache-control'], 'private, no-store');
  await reuseLogin('/entrar', '/panel');
  await reuseLogin('/entrar?crear=1', '/panel');

  for (const url of ['/privacidad', '/terminos', '/']) {
    const publicPage = await app.inject(url);
    const signedInPage = await app.inject({ url, headers: { cookie } });
    assert.equal(publicPage.statusCode, 200);
    assert.match(publicPage.body, /data-session-nav="guest"/);
    assert.match(publicPage.headers['cache-control'] as string, /public/);
    assert.equal(signedInPage.body, publicPage.body);
    assert.equal(signedInPage.headers['set-cookie'], undefined);
    assert.doesNotMatch(signedInPage.body, /nav-session@example\.com/);
  }
});

test('cuota de códigos por destinatario: el 4.º en una hora → 429 (ADR-0013)', { skip }, async () => {
  const send = () =>
    app.inject({
      method: 'POST',
      url: '/api/auth/email-otp/send-verification-otp',
      headers: json,
      payload: { email: 'cuota@example.com', type: 'sign-in' },
    });
  for (let i = 0; i < 3; i++) assert.equal((await send()).statusCode, 200);
  assert.equal((await send()).statusCode, 429);
});

test('proveedor de correo caído → 503, no un 200 silencioso (CA-19)', { skip }, async () => {
  setEmailSender({ send: async () => ({ status: 'rejected', reason: 'smtp_error' }) });
  try {
    const r = await app.inject({
      method: 'POST',
      url: '/api/auth/email-otp/send-verification-otp',
      headers: json,
      payload: { email: 'caido@example.com', type: 'sign-in' },
    });
    assert.equal(r.statusCode, 503);
    assert.equal(r.json().code, 'email_unavailable');
  } finally {
    setEmailSender({
      async send(m) {
        sent.push(m);
        return { status: 'accepted' };
      },
    });
  }
});

test('sin sesión → 401; sin Origin → 403; sin alta no se crea perfil (403)', { skip }, async () => {
  assert.equal((await app.inject('/api/v1/profile')).statusCode, 401);
  const cookie = await signIn('b@example.com');
  const noOrigin = await app.inject({
    method: 'POST',
    url: '/api/v1/me/onboarding',
    headers: { 'content-type': 'application/json', cookie },
    payload: { ageConfirmed: true, termsVersion: TERMS_VERSION, privacyVersion: PRIVACY_VERSION },
  });
  assert.equal(noOrigin.statusCode, 403);
  const early = await app.inject({
    method: 'POST',
    url: '/api/v1/profile',
    headers: { ...json, cookie },
    payload: { displayName: 'B', slug: 'perfil-b' },
  });
  assert.equal(early.statusCode, 403);
  assert.equal(early.json().code, 'onboarding_required');
});

test('crear, publicar y ver el perfil público desde la base (P-01, P-02, CA-02, CA-07)', { skip }, async () => {
  const cookie = await signIn('c@example.com');
  await onboard(cookie);
  const created = await app.inject({
    method: 'POST',
    url: '/api/v1/profile',
    headers: { ...json, cookie },
    payload: {
      displayName: 'Carla Prueba',
      slug: 'carla-prueba',
      headline: 'Arquitecta',
      template: 'general',
      contactEmail: 'carla@example.com',
      showEmail: false,
      links: [{ kind: 'social', platform: 'linkedin', label: 'LinkedIn', url: 'linkedin.com/in/carla' }],
      publish: true,
    },
  });
  assert.equal(created.statusCode, 201, created.body);
  const p = created.json();
  assert.match(p.shortCode, /^[a-hj-km-np-z2-9]{8}$/);
  assert.match(p.id, /^[0-9a-f]{8}-[0-9a-f]{4}-7/, 'UUID v7');

  const page = await app.inject('/carla-prueba');
  assert.equal(page.statusCode, 200);
  assert.equal(page.headers['cache-tag'], `p-${p.id}`);
  assert.match(page.body, /Carla Prueba/);
  assert.match(page.body, /https:\/\/linkedin\.com\/in\/carla/);
  assert.doesNotMatch(page.body, /carla@example\.com/, 'el correo oculto no llega al HTML');
  assert.doesNotMatch(page.body, /Perfil de ejemplo/);
  const withCookie = await app.inject({ url: '/carla-prueba', headers: { cookie } });
  assert.equal(withCookie.body, page.body);
  assert.equal(withCookie.headers['set-cookie'], undefined);

  const code = await app.inject(`/c/${p.shortCode}`);
  assert.equal(code.statusCode, 301);
  assert.equal(code.headers.location, '/carla-prueba');
});

test('slug: ocupado → 409 para otra cuenta; disponibilidad informa el motivo (CA-13)', { skip }, async () => {
  const cookie = await signIn('d@example.com');
  await onboard(cookie);
  const avail = await app.inject({ url: '/api/v1/slugs/carla-prueba/availability', headers: { cookie } });
  assert.equal(avail.json().available, false);
  assert.equal(avail.json().reason, 'taken');
  assert.equal(
    (await app.inject({ url: '/api/v1/slugs/admin/availability', headers: { cookie } })).json().reason,
    'reserved',
  );
  const taken = await app.inject({
    method: 'POST',
    url: '/api/v1/profile',
    headers: { ...json, cookie },
    payload: { displayName: 'Otra', slug: 'carla-prueba' },
  });
  assert.equal(taken.statusCode, 409);
});

test('enlaces inseguros → 422 (CA-14)', { skip }, async () => {
  const cookie = await signIn('e@example.com');
  await onboard(cookie);
  for (const url of ['http://example.com', 'javascript:alert(1)', 'https://10.0.0.1/x', 'https://localhost/x']) {
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/profile',
      headers: { ...json, cookie },
      payload: { displayName: 'E', slug: 'perfil-e', links: [{ kind: 'link', label: 'x', url }] },
    });
    assert.equal(r.statusCode, 422, url);
  }
});

/** Cuenta con alta y perfil publicado; devuelve la cookie. */
async function ownerWith(email: string, slug: string, links: unknown[] = []): Promise<string> {
  const cookie = await signIn(email);
  await onboard(cookie);
  const r = await app.inject({
    method: 'POST',
    url: '/api/v1/profile',
    headers: { ...json, cookie },
    payload: { displayName: `Perfil ${slug}`, slug, links, publish: true },
  });
  assert.equal(r.statusCode, 201, r.body);
  return cookie;
}

test('apariencia avanzada: guarda, renderiza, restaura y valida opciones en perfiles reales', { skip }, async () => {
  const cookie = await ownerWith('appearance@example.com', 'perfil-apariencia', [
    { kind: 'link', label: 'Mi web', url: 'https://bsky.app/profile/example.test' },
  ]);
  const blueskyPath = iconShape('brand-bluesky').body.match(/<path d="[^"]+"/)![0];
  const instagramPath = iconShape('brand-instagram').body.match(/<path d="[^"]+"/)![0];
  const initialPage = await app.inject('/perfil-apariencia');
  assert.equal(initialPage.statusCode, 200);
  assert.ok(initialPage.body.includes(blueskyPath));
  const links = (await app.inject({ url: '/api/v1/profile/links', headers: { cookie } })).json();
  const base = { preset: 'tinta', mode: 'dark', avatarShape: 'square' };
  const theme = {
    ...base,
    custom: {
      accent: '#f0a500',
      background: '#172c42',
      layout: 'centered',
      font: 'modern',
      corners: 'square',
      cardStyle: 'outline',
      linkStyle: 'minimal',
      backgroundStyle: 'dots',
      css: '.pf-card { border-radius: 24px; }',
      linkIcons: { [links[0].id]: 'brand-instagram' },
    },
  };
  const patch = (theme: object) =>
    app.inject({ method: 'PATCH', url: '/api/v1/profile', headers: { ...json, cookie }, payload: { theme } });
  const update = await patch(theme);
  assert.equal(update.statusCode, 200, update.body);
  assert.deepEqual(update.json().theme, theme);
  const page = await app.inject('/perfil-apariencia');
  assert.equal(page.statusCode, 200);
  assert.match(page.body, /class="pf-page"[^>]*data-theme="dark"[^>]*data-profile-accent="custom"/);
  assert.match(page.body, /data-profile-layout="centered"/);
  assert.match(page.body, /data-profile-links="minimal"/);
  assert.match(page.body, /--pf-canvas:#172c42/);
  assert.match(page.body, /--pf-css-card-radius:24px/);
  assert.ok(page.body.includes(instagramPath));
  assert.ok(!page.body.includes(blueskyPath));
  const editor = await app.inject({ url: '/panel/apariencia', headers: { cookie } });
  assert.equal(editor.statusCode, 200);
  assert.match(editor.body, /Restablecer estilo avanzado/);
  assert.equal((await patch({ ...base, custom: { accent: 'red;display:none' } })).statusCode, 422);
  assert.equal((await patch(base)).statusCode, 200);
  const reset = await app.inject('/perfil-apariencia');
  assert.doesNotMatch(reset.body, /data-profile-layout=|--pf-canvas:#172c42/);
  assert.ok(reset.body.includes(blueskyPath));
});

test('intercambio anónimo y con cuenta: consentimiento, deduplicación, aislamiento, notas y exportación', { skip }, async () => {
  const a = await ownerWith('contact-recipient@example.com', 'contact-recipient');
  const b = await ownerWith('contact-sender@example.com', 'contact-sender');
  const recipient = (await app.inject({url:'/api/v1/profile', headers:{cookie:a}})).json();
  const url = `/api/v1/public/contact/${recipient.shortCode}`;
  const input = { name: 'Persona ficticia', email: 'guest@example.com', consent: true, consentVersion: PRIVACY_VERSION };
  const send = (payload: object, cookie?: string) => app.inject({ method:'POST', url, headers: {...json, ...(cookie ? {cookie} : {})}, payload });
  assert.equal((await send({...input, consent:false})).statusCode, 422);
  assert.equal((await send({...input, email:'', phoneE164:'123'})).statusCode, 422);
  assert.equal((await app.inject({method:'POST',url,headers:{'content-type':'application/json'},payload:input})).statusCode,403);
  const first = await send(input);
  assert.equal(first.statusCode, 202, first.body);
  assert.equal((await send({...input, email:'GUEST@example.com'})).statusCode, 202);
  const list = (cookie: string) => app.inject({url:'/api/v1/contacts',headers:{cookie}});
  assert.equal((await app.inject('/api/v1/contacts')).statusCode,401);
  const initial = await list(a);
  assert.equal(initial.headers['cache-control'],'private, no-store');
  assert.equal(initial.json().items.length,1);
  const c = initial.json().items[0];
  assert.equal(c.verified,false);
  assert.equal((await list(b)).json().items.length,0);
  const target = `/api/v1/contacts/${c.id}`;
  const patch = (cookie:string,payload:object) => app.inject({method:'PATCH',url:target,headers:{...json,cookie},payload});
  assert.equal((await patch(b,{status:'archived'})).statusCode,404);
  assert.equal((await app.inject({method:'DELETE',url:target,headers:{origin:ORIGIN,cookie:b}})).statusCode,404);
  assert.equal((await app.inject({url:`${target}/vcard`,headers:{cookie:b}})).statusCode,404);
  assert.equal((await patch(a,{privateNote:'Nos vimos en un evento'})).statusCode,200);
  const archived = await patch(a,{status:'archived'});
  assert.equal(archived.statusCode,200);
  assert.equal(archived.json().privateNote,'Nos vimos en un evento');
  const vcard = await app.inject({url:`${target}/vcard`,headers:{cookie:a}});
  assert.equal(vcard.statusCode,200);
  assert.match(vcard.body,/EMAIL;TYPE=INTERNET:guest@example.com/);
  assert.doesNotMatch(vcard.body,/Nos vimos en un evento/);
  const csv = await app.inject({url:'/api/v1/contacts/export?format=csv',headers:{cookie:a}});
  assert.equal(csv.statusCode,200);
  assert.match(csv.body,/guest@example.com/);
  const details = await app.inject({url:'/api/v1/contacts/my-details',headers:{cookie:b}});
  assert.equal(details.json().email,'contact-sender@example.com');
  assert.equal((await app.inject('/api/v1/contacts/my-details')).json().signedIn,false);
  assert.equal((await send({...input,email:details.json().email,name:details.json().name,useAccount:true},b)).statusCode,202);
  assert.equal((await list(a)).json().items.find((x: {email:string})=>x.email===details.json().email).verified,true);
  assert.equal((await send({...input,email:'other@example.com',useAccount:true},b)).statusCode,202);
  assert.equal((await list(a)).json().items.find((x: {email:string})=>x.email==='other@example.com').verified,false);
  assert.equal((await app.inject({method:'DELETE',url:target,headers:{origin:ORIGIN,cookie:a}})).statusCode,204);
  assert.equal((await app.inject({url:`${target}/vcard`,headers:{cookie:a}})).statusCode,404);
  assert.equal((await app.inject({method:'PATCH',url:'/api/v1/profile',headers:{...json,cookie:a},payload:{acceptsContacts:false}})).statusCode,200);
  assert.equal((await send({...input,email:'closed@example.com'})).statusCode,404);
  assert.equal((await send({...input,email:'quota@example.com'})).statusCode,429);
  const panel = await app.inject({url:'/panel/contactos',headers:{cookie:a}});
  assert.equal(panel.statusCode,200);
  assert.match(panel.body,/contact-sender@example.com/);
  assert.match(panel.headers['cache-control'] as string,/private/);
  const unrelated = await app.inject({url:'/panel/contactos',headers:{cookie:b}});
  assert.doesNotMatch(unrelated.body,/other@example.com/);
});

test('enlaces: crear, ocultar, reordenar y borrar; solo el dueño (P-03, CA-05, CA-09)', { skip }, async () => {
  const cookie = await ownerWith('f@example.com', 'perfil-f', [
    { kind: 'link', label: 'Uno', url: 'https://uno.example.com' },
  ]);
  const add = (payload: Record<string, unknown>, c = cookie) =>
    app.inject({ method: 'POST', url: '/api/v1/profile/links', headers: { ...json, cookie: c }, payload });

  const dos = await add({ kind: 'portfolio', label: 'Dos', url: 'dos.example.com', description: 'Mi trabajo' });
  assert.equal(dos.statusCode, 201, dos.body);
  assert.equal(dos.json().url, 'https://dos.example.com/', 'se normaliza a https');
  assert.equal(dos.json().position, 1);

  // Dominio bloqueado (y sus subdominios) → 422 url_blocked.
  const c = new pg.Client({ connectionString: testUrl });
  await c.connect();
  await c.query("INSERT INTO blocked_domain (domain, reason) VALUES ('malo.example', 'prueba')");
  await c.end();
  const blocked = await add({ kind: 'link', label: 'Malo', url: 'https://www.malo.example/x' });
  assert.equal(blocked.statusCode, 422);
  assert.equal(blocked.json().code, 'url_blocked');

  const list = (await app.inject({ url: '/api/v1/profile/links', headers: { cookie } })).json();
  assert.deepEqual(
    list.map((l: { label: string }) => l.label),
    ['Uno', 'Dos'],
  );
  const [uno, dosLink] = list as { id: string }[];

  // Ocultar: deja de verse en la página pública pero sigue en el panel.
  const hide = await app.inject({
    method: 'PATCH',
    url: `/api/v1/profile/links/${uno!.id}`,
    headers: { ...json, cookie },
    payload: { visible: false },
  });
  assert.equal(hide.statusCode, 200, hide.body);
  assert.equal(hide.json().visible, false);
  const page = await app.inject('/perfil-f');
  assert.doesNotMatch(page.body, /uno\.example\.com/);
  assert.match(page.body, /dos\.example\.com/);

  // Orden: debe ser una permutación completa.
  const order = (ids: string[]) =>
    app.inject({ method: 'PUT', url: '/api/v1/profile/links/order', headers: { ...json, cookie }, payload: { ids } });
  assert.equal((await order([dosLink!.id])).statusCode, 422, 'falta un id');
  assert.equal((await order([dosLink!.id, dosLink!.id])).statusCode, 422, 'id repetido');
  const reordered = await order([dosLink!.id, uno!.id]);
  assert.equal(reordered.statusCode, 200, reordered.body);
  assert.deepEqual(
    reordered.json().map((l: { label: string }) => l.label),
    ['Dos', 'Uno'],
  );

  // Otra cuenta no puede tocar estos enlaces: 404, como si no existieran.
  const other = await ownerWith('g@example.com', 'perfil-g');
  const steal = await app.inject({
    method: 'PATCH',
    url: `/api/v1/profile/links/${uno!.id}`,
    headers: { ...json, cookie: other },
    payload: { label: 'Robado' },
  });
  assert.equal(steal.statusCode, 404);
  const del404 = await app.inject({
    method: 'DELETE',
    url: `/api/v1/profile/links/${uno!.id}`,
    headers: { origin: ORIGIN, cookie: other },
  });
  assert.equal(del404.statusCode, 404);
  assert.equal(
    (
      await app.inject({
        method: 'DELETE',
        url: '/api/v1/profile/links/no-es-uuid',
        headers: { origin: ORIGIN, cookie },
      })
    ).statusCode,
    404,
  );

  const del = await app.inject({
    method: 'DELETE',
    url: `/api/v1/profile/links/${uno!.id}`,
    headers: { origin: ORIGIN, cookie },
  });
  assert.equal(del.statusCode, 204);
  const after = (await app.inject({ url: '/api/v1/profile/links', headers: { cookie } })).json();
  assert.equal(after.length, 1);
});

test('cambio de dirección: el anterior redirige, nadie más lo toma y hay 3 cambios cada 30 días (F5, ADR-0006)', {
  skip,
}, async () => {
  const cookie = await ownerWith('h@example.com', 'perfil-h');
  const change = (slug: string, c = cookie) =>
    app.inject({ method: 'PUT', url: '/api/v1/profile/slug', headers: { ...json, cookie: c }, payload: { slug } });

  assert.equal((await change('perfil-h')).statusCode, 422, 'la misma dirección no cuenta como cambio');
  assert.equal((await change('carla-prueba')).statusCode, 409, 'ocupada por otra cuenta');

  const first = await change('Perfil-H2');
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(first.json().slug, 'perfil-h2');
  const old = await app.inject('/perfil-h');
  assert.ok([301, 308].includes(old.statusCode), `redirige (${old.statusCode})`);
  assert.equal(old.headers.location, '/perfil-h2');

  // El slug anterior queda retenido: otra cuenta no puede usarlo.
  const other = await signIn('g@example.com');
  assert.equal((await change('perfil-h', other)).statusCode, 409);

  // Volver al anterior propio lo reactiva.
  const back = await change('perfil-h');
  assert.equal(back.statusCode, 200, back.body);
  assert.equal((await app.inject('/perfil-h')).statusCode, 200);

  assert.equal((await change('perfil-h3')).statusCode, 200);
  const info = (await app.inject({ url: '/api/v1/profile/slug', headers: { cookie } })).json();
  assert.equal(info.changesLeft, 0);
  assert.deepEqual([...info.previous].sort(), ['perfil-h', 'perfil-h2']);

  const limit = await change('perfil-h4');
  assert.equal(limit.statusCode, 429);
  assert.equal(limit.json().code, 'slug_change_limit');
  assert.ok(Number(limit.headers['retry-after']) > 0);
});

test('cada cuenta solo ve y edita su propio perfil (CA-09); despublicar → 404 y purga encolada', { skip }, async () => {
  const owner = await signIn('c@example.com');
  const other = await signIn('d@example.com');
  const mine = await app.inject({ url: '/api/v1/profile', headers: { cookie: owner } });
  assert.equal(mine.json().slug, 'carla-prueba');
  const theirs = await app.inject({ url: '/api/v1/profile', headers: { cookie: other } });
  assert.equal(theirs.statusCode, 404, 'd no tiene perfil y no ve el de c');

  const patch = await app.inject({
    method: 'PATCH',
    url: '/api/v1/profile',
    headers: { ...json, cookie: owner },
    payload: { headline: 'Arquitecta paisajista', showPhone: true },
  });
  assert.equal(patch.statusCode, 422, 'mostrar teléfono exige teléfono');

  const ok = await app.inject({
    method: 'PATCH',
    url: '/api/v1/profile',
    headers: { ...json, cookie: owner },
    payload: { headline: 'Arquitecta paisajista' },
  });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.json().contentVersion, 2);

  const unpub = await app.inject({
    method: 'POST',
    url: '/api/v1/profile/unpublish',
    headers: { origin: ORIGIN, cookie: owner },
  });
  assert.equal(unpub.statusCode, 200);
  assert.equal((await app.inject('/carla-prueba')).statusCode, 404);

  const c = new pg.Client({ connectionString: testUrl });
  await c.connect();
  const { rows } = await c.query("SELECT count(*)::int AS n FROM outbox_job WHERE kind = 'cdn.purge_tags'");
  await c.end();
  assert.ok(rows[0].n >= 2, 'una purga por edición y otra por despublicar');
});

test('foto de perfil: valida, quita metadatos, se sirve solo si está publicada y se borra al reemplazar (P-04, ADR-0010)', {
  skip,
}, async () => {
  const cookie = await ownerWith('foto@example.com', 'perfil-foto');
  const put = (body: Buffer, type = 'image/jpeg') =>
    app.inject({
      method: 'PUT',
      url: '/api/v1/profile/avatar',
      headers: { origin: ORIGIN, cookie, 'content-type': type },
      payload: body,
    });

  // JPEG con EXIF (incluye datos de cámara): la salida no debe conservar ningún metadato.
  const photo = await sharp({ create: { width: 900, height: 600, channels: 3, background: '#c86' } })
    .jpeg()
    .withExif({ IFD0: { Make: 'CamaraPrueba', Model: 'X1' } })
    .toBuffer();
  assert.ok((await sharp(photo).metadata()).exif, 'la entrada sí trae EXIF');

  // Rechazos: no es imagen, GIF, demasiado grande, sin Origin.
  assert.equal((await put(Buffer.from('hola, no soy una imagen'), 'image/png')).json().code, 'unsupported_image');
  const gif = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#000' } })
    .gif()
    .toBuffer();
  assert.equal((await put(gif, 'image/png')).statusCode, 422, 'GIF disfrazado de PNG');
  assert.equal((await put(Buffer.alloc(5 * 1024 * 1024 + 1, 0xff))).statusCode, 413);
  const noOrigin = await app.inject({
    method: 'PUT',
    url: '/api/v1/profile/avatar',
    headers: { cookie, 'content-type': 'image/jpeg' },
    payload: photo,
  });
  assert.equal(noOrigin.statusCode, 403);

  const first = await put(photo);
  assert.equal(first.statusCode, 200, first.body);
  const url = first.json().avatar.url512 as string;
  assert.match(url, /^\/media\/[0-9a-f]{64}-512\.webp$/);

  const img = await app.inject(url);
  assert.equal(img.statusCode, 200);
  assert.equal(img.headers['content-type'], 'image/webp');
  assert.equal(img.headers['cache-control'], 'public, max-age=31536000, immutable');
  const meta = await sharp(img.rawPayload).metadata();
  assert.equal(meta.width, 512);
  assert.equal(meta.height, 512, 'recortada a cuadrado');
  assert.equal(meta.exif, undefined, 'sin EXIF');

  const page = await app.inject('/perfil-foto');
  assert.ok(page.body.includes(url.replace('-512', '-256')), 'la página pública usa la foto');

  // Despublicado: el público no la ve; su dueño sí (vista previa), sin caché compartida.
  await app.inject({ method: 'POST', url: '/api/v1/profile/unpublish', headers: { origin: ORIGIN, cookie } });
  assert.equal((await app.inject(url)).statusCode, 404);
  const own = await app.inject({ url, headers: { cookie } });
  assert.equal(own.statusCode, 200);
  assert.equal(own.headers['cache-control'], 'private, no-store');
  await app.inject({
    method: 'POST',
    url: '/api/v1/profile/publish',
    headers: { ...json, cookie },
    payload: { acknowledgedPublic: true },
  });

  // Reemplazar: la URL anterior deja de existir y el outbox borra sus archivos.
  const other = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#268' } })
    .png()
    .toBuffer();
  const second = await put(other, 'image/png');
  assert.equal(second.statusCode, 200, second.body);
  assert.notEqual(second.json().avatar.url512, url);
  assert.equal((await app.inject(url)).statusCode, 404);
  const files = () => readdirRecursive(mediaDir).filter((p) => p.endsWith('.webp')).length;
  assert.equal(files(), 6, 'las 3 variantes nuevas y las 3 anteriores, hasta que corra el outbox');
  await runOutboxOnce(getDb(testUrl), {
    'media.delete': async (p) => {
      for (const k of p.keys as string[]) await store.delete(k);
    },
  });
  assert.equal(files(), 3);

  const del = await app.inject({
    method: 'DELETE',
    url: '/api/v1/profile/avatar',
    headers: { origin: ORIGIN, cookie },
  });
  assert.equal(del.statusCode, 204);
  assert.equal((await app.inject({ url: '/api/v1/profile', headers: { cookie } })).json().avatar, null);
  assert.equal((await app.inject(second.json().avatar.url512)).statusCode, 404);
});

function readdirRecursive(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: 'utf8' }).map((p) => join(dir, p));
}

test('decoración del perfil: portada y fondo optimizados, con acceso privado y retirada', { skip }, async () => {
  const cookie = await ownerWith('decoration@example.com', 'perfil-decoracion');
  const cover = await sharp({ create: { width: 1500, height: 600, channels: 3, background: '#b68' } })
    .jpeg()
    .withExif({ IFD0: { Make: 'CamaraPrueba' } })
    .toBuffer();
  const background = await sharp({ create: { width: 400, height: 800, channels: 3, background: '#268' } })
    .png()
    .toBuffer();
  const put = (slot: string, payload: Buffer, type = 'image/jpeg') =>
    app.inject({
      method: 'PUT',
      url: `/api/v1/profile/decoration/${slot}`,
      headers: { origin: ORIGIN, cookie, 'content-type': type },
      payload,
    });
  assert.equal((await put('cover', Buffer.from('not an image'))).statusCode, 422);
  assert.equal((await put('other', cover)).statusCode, 422);
  const a = await put('cover', cover);
  const b = await put('background', background, 'image/png');
  assert.equal(a.statusCode, 200, a.body);
  assert.equal(b.statusCode, 200, b.body);
  const url = a.json().url,
    bg = b.json().url;
  const image = await app.inject(url);
  assert.equal(image.statusCode, 200);
  assert.equal(image.headers['cache-control'], 'public, max-age=0, must-revalidate');
  const meta = await sharp(image.rawPayload).metadata();
  assert.equal(meta.width, 1200);
  assert.equal(meta.exif, undefined);
  const page = await app.inject('/perfil-decoracion');
  assert.ok(page.body.includes(url) && page.body.includes(bg));
  assert.match(page.body, /pf-card--cover/);
  await app.inject({ method: 'POST', url: '/api/v1/profile/unpublish', headers: { origin: ORIGIN, cookie } });
  assert.equal((await app.inject(url)).statusCode, 404);
  assert.equal((await app.inject({ url, headers: { cookie } })).headers['cache-control'], 'private, no-store');
  assert.equal(
    (
      await app.inject({
        method: 'DELETE',
        url: '/api/v1/profile/decoration/cover',
        headers: { origin: ORIGIN, cookie },
      })
    ).statusCode,
    204,
  );
  assert.equal((await app.inject({ url, headers: { cookie } })).statusCode, 404);
  const owner = (await app.inject({ url: '/api/v1/profile', headers: { cookie } })).json();
  assert.equal(owner.cover, null);
  assert.equal(owner.backgroundImage, bg);
});

test('Wallet: pase de Apple con foto opcional, solo para su dueño; Google sin configurar (fase D)', {
  skip,
}, async () => {
  const cookie = await ownerWith('wallet@example.com', 'perfil-wallet');
  const photo = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#a43' } })
    .jpeg()
    .toBuffer();
  await app.inject({
    method: 'PUT',
    url: '/api/v1/profile/avatar',
    headers: { origin: ORIGIN, cookie, 'content-type': 'image/jpeg' },
    payload: photo,
  });

  const status = (await app.inject({ url: '/api/v1/wallet/status', headers: { cookie } })).json();
  assert.deepEqual(status.apple, { available: true });
  assert.deepEqual(status.google, { available: false, reason: 'not_configured' });
  assert.equal(status.preview, true, 'localhost no es un dominio corto confirmado');
  assert.equal(status.hasPhoto, true);
  const panelWithPhoto = await app.inject({ url: '/panel/wallet', headers: { cookie } });
  assert.equal(panelWithPhoto.statusCode, 200);
  assert.match(panelWithPhoto.body, /wp-apple__thumbnail/);
  assert.match(panelWithPhoto.body, /wp-google__photo/);
  assert.match(panelWithPhoto.body, /wp-apple__preview[^>]*>VISTA PREVIA/);

  const issue = (includePhoto: boolean, c = cookie) =>
    app.inject({
      method: 'POST',
      url: '/api/v1/wallet/apple/pass',
      headers: { ...json, cookie: c },
      payload: { includePhoto },
    });
  const first = await issue(true);
  assert.equal(first.statusCode, 200, first.body);
  const { downloadUrl, serial } = first.json();

  const dl = await app.inject({ url: downloadUrl, headers: { cookie } });
  assert.equal(dl.statusCode, 200);
  assert.equal(dl.headers['content-type'], 'application/vnd.apple.pkpass');
  assert.equal(dl.headers['cache-control'], 'private, no-store');
  const files = unzipSync(new Uint8Array(dl.rawPayload));
  const pass = JSON.parse(Buffer.from(files['pass.json']!).toString());
  assert.equal(pass.serialNumber, serial);
  assert.equal(pass.generic.primaryFields[0].value, 'Perfil perfil-wallet');
  assert.ok(files['thumbnail@2x.png'], 'con foto');

  // Sin foto: mismo pase (mismo serial), sin thumbnail.
  const again = await issue(false);
  assert.equal(again.json().serial, serial, 'un pase vigente por plataforma');
  const noPhoto = unzipSync(new Uint8Array((await app.inject({ url: downloadUrl, headers: { cookie } })).rawPayload));
  assert.equal(noPhoto['thumbnail.png'], undefined);
  const panelWithoutPhoto = await app.inject({ url: '/panel/wallet', headers: { cookie } });
  assert.match(panelWithoutPhoto.body, /<img[^>]*data-wallet-photo[^>]*hidden[^>]*>/);

  // Otra cuenta no descarga este pase; sin sesión, 401.
  const other = await signIn('g@example.com');
  assert.equal((await app.inject({ url: downloadUrl, headers: { cookie: other } })).statusCode, 404);
  assert.equal((await app.inject(downloadUrl)).statusCode, 401);

  // Google sin credenciales: 503 claro, sin simular.
  const g = await app.inject({
    method: 'POST',
    url: '/api/v1/wallet/google/save-url',
    headers: { ...json, cookie },
    payload: {},
  });
  assert.equal(g.statusCode, 503);
  assert.equal(g.json().code, 'wallet_not_configured');

  // Perfil despublicado: no se emite.
  await app.inject({ method: 'POST', url: '/api/v1/profile/unpublish', headers: { origin: ORIGIN, cookie } });
  const blocked = await issue(true);
  assert.equal(blocked.statusCode, 409);
  assert.equal(blocked.json().code, 'wallet_not_published');
});
