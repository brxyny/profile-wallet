// Middleware de Astro (ADR-0002 R2, R3, R5).
// La sesión se lee SOLO en rutas privadas y en la pantalla de acceso: las páginas públicas
// nunca la consultan, así su HTML es idéntico para cualquier visitante (ADR-0007, CA-07).
import { defineMiddleware } from 'astro:middleware';

const PRIVATE = /^\/(panel|admin|crear|bienvenida|continuar)(\/|$)/;
const LOGIN = /^\/entrar\/?$/;

export const onRequest = defineMiddleware(async (ctx, next) => {
  const services = ctx.locals.services;
  const path = ctx.url.pathname;
  const sessionCookies: string[] = [];

  const login = LOGIN.test(path);
  if (services?.auth && (login || PRIVATE.test(path))) {
    const { session, setCookies } = await services.readSession(ctx.request.headers);
    ctx.locals.session = session;
    sessionCookies.push(...setCookies);
    // Si la sesión sigue abierta, entrar/crear no debe pedir otro OTP. El mismo
    // distribuidor decide si falta el alta, el perfil o ya corresponde el panel.
    const redirect = login ? (session ? guard('/continuar', session, services) : null) : guard(path, session, services);
    const target = redirect ? await redirect : null;
    if (target && target !== path) {
      const headers = new Headers({ location: target, 'cache-control': 'private, no-store' });
      for (const c of sessionCookies) headers.append('set-cookie', c);
      return new Response(null, { status: 303, headers });
    }
  }

  let res: Response;
  try {
    res = await next();
  } catch (err) {
    // R3: errores de render a pino con reqId.
    if (ctx.locals.log) ctx.locals.log.error({ err, url: path }, 'astro render error');
    else console.error('[astro] render error', err);
    throw err;
  }

  for (const c of [...(ctx.locals.forwardSetCookie ?? []), ...sessionCookies]) res.headers.append('set-cookie', c);

  // R5: red de seguridad. Nada personal sale como público.
  const setsCookie = res.headers.has('set-cookie') || !ctx.cookies.headers().next().done;
  const personal = ctx.locals.session !== undefined || setsCookie;
  const html = (res.headers.get('content-type') ?? '').includes('text/html');
  const cc = res.headers.get('cache-control');
  if (html && (!cc || (personal && /\bpublic\b|s-maxage/i.test(cc)))) {
    // Por defecto, toda página que no declare su política es privada.
    res.headers.set('cache-control', 'private, no-store');
  }
  return res;
});

type Services = NonNullable<App.Locals['services']>;
type Session = App.Locals['session'];

/** A dónde mandar a la persona según su estado: sin sesión → entrar; sin alta → bienvenida; sin perfil → crear. */
function guard(path: string, session: Session, services: Services): Promise<string | null> | null {
  if (!session) return Promise.resolve(`/entrar?volver=${encodeURIComponent(path)}`);
  if (!session.onboarded) return Promise.resolve(path.startsWith('/bienvenida') ? null : '/bienvenida');
  if (path.startsWith('/bienvenida')) return Promise.resolve('/continuar');
  if (path.startsWith('/admin')) {
    return Promise.resolve(session.role === 'user' ? '/panel' : null);
  }
  return (async () => {
    const has = await services.profiles!.hasProfile(session.userId);
    if (path.startsWith('/crear')) return has ? '/panel' : null;
    if (path.startsWith('/continuar')) return has ? '/panel' : '/crear';
    return has ? null : '/crear';
  })();
}
