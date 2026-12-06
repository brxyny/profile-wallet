// Aplicación Fastify: rutas propias primero y Astro como ruta catch-all (ADR-0002).

import type { IncomingMessage, ServerResponse } from 'node:http';
import fastifyStatic from '@fastify/static';
import { fromNodeHeaders } from 'better-auth/node';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { demoResolveCode } from '../demo/profiles.ts';
import { AVATAR_SIZES, type AvatarSize } from '../modules/media/avatar.ts';
import { DECORATION_SIZE } from '../modules/media/decoration.ts';
import type { SlugResolution } from '../modules/profiles/types.ts';
import type { AppConfig } from '../platform/config.ts';
import { closeDb, pingDb } from '../platform/db/index.ts';
import { AppError } from '../platform/errors.ts';
import { startOutbox } from '../platform/outbox.ts';
import { startContactCounterPruner } from '../platform/rate-limit.ts';
import { registerApi } from './api.ts';
import { createServices, initWallet, type Services } from './services.ts';

export type AstroHandler = (
  req: IncomingMessage,
  res: ServerResponse,
  next?: (err?: unknown) => void,
  locals?: object,
) => Promise<void> | void;

export type BuildOptions = {
  config: AppConfig;
  astroHandler: AstroHandler;
  clientDir: string;
  logger?: boolean;
  /** Para pruebas: servicios ya construidos. Por defecto se crean a partir de la configuración. */
  services?: Services;
  /** Para pruebas: false desactiva el bucle del outbox (se ejecuta a mano con runOutboxOnce). */
  outbox?: boolean;
};

const SHORT_CODE = /^[a-hj-km-np-z2-9]{8}$/;
const MEDIA_FILE = /^([0-9a-f]{64})-([1-9]\d{2,3})\.webp$/;

export async function buildApp(opts: BuildOptions): Promise<FastifyInstance> {
  const { config } = opts;
  const services = opts.services ?? createServices(config);
  await initWallet(services, (msg) => console.warn(`[wallet] ${msg}`));
  const app = Fastify({
    logger: opts.logger === false ? false : { level: config.logLevel },
    forceCloseConnections: 'idle',
    trustProxy: config.env === 'production', // detrás de Caddy + Cloudflare (ADR-0011)
  });

  // Outbox (ADR-0014): por ahora solo borra archivos de fotos reemplazadas. La purga de CDN llega con F-04.
  const stopOutbox =
    services.db && services.media && opts.outbox !== false
      ? startOutbox(
          services.db,
          {
            'media.delete': async (p) => {
              for (const key of (p.keys as string[]) ?? []) await services.media!.delete(key);
            },
          },
          (msg, extra) => app.log.warn(extra, msg),
        )
      : () => {};

  app.addHook('onClose', async () => {
    stopOutbox();
    stopContactPruner();
    if (!opts.services) await closeDb();
  });
  const stopContactPruner = services.db && opts.outbox !== false
    ? startContactCounterPruner(services.db, () => app.log.warn('contact counter cleanup failed'))
    : () => {};

  app.addHook('onRequest', async (req, reply) => {
    reply.header('x-request-id', req.id);
    reply.header('x-content-type-options', 'nosniff');
    reply.header('referrer-policy', 'strict-origin-when-cross-origin');
    reply.header('x-frame-options', 'DENY');
    reply.header('permissions-policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  });

  // ── Salud ──────────────────────────────────────────────────────────────
  app.get('/healthz', async (_req, reply) => reply.header('cache-control', 'no-store').send({ ok: true }));
  app.get('/readyz', async (_req, reply) => {
    const dbOk = services.db ? await pingDb() : true;
    return reply
      .code(dbOk ? 200 : 503)
      .header('cache-control', 'no-store')
      .send({ ok: dbOk, demo: config.demoMode });
  });

  // ── Código corto impreso en QR y pases (ADR-0006) ───────────────────────
  app.get<{ Params: { code: string } }>('/c/:code', async (req, reply) => {
    const code = req.params.code.toLowerCase();
    let res: SlugResolution = { kind: 'not_found' };
    if (SHORT_CODE.test(code)) {
      if (services.profiles) res = await services.profiles.resolveCode(code);
      if (res.kind === 'not_found' && config.demoMode) res = demoResolveCode(code);
    }
    if (res.kind === 'redirect') {
      return reply
        .code(301)
        .header('location', res.to)
        .header('cache-control', 'public, max-age=3600, s-maxage=300')
        .send();
    }
    // 404/410 con la página de Astro, cacheable 60 s (ADR-0007).
    return renderAstro(req, reply, `/estado/${res.kind === 'gone' ? '410' : '404'}`);
  });

  // ── Fotos de perfil (ADR-0010) ───────────────────────────────────────
  // Perfil publicado: caché pública e inmutable (la URL cambia con el contenido).
  // Si no está publicado, solo su dueño la ve (vista previa del panel), sin caché compartida.
  app.get<{ Params: { file: string } }>('/media/:file', async (req, reply) => {
    const m = MEDIA_FILE.exec(req.params.file);
    const size = Number(m?.[2]);
    const isDecoration = size === DECORATION_SIZE;
    if (!m || (!isDecoration && !AVATAR_SIZES.includes(size as AvatarSize)) || !services.profiles || !services.media) {
      throw new AppError(404, 'not_found');
    }
    const sha = m[1]!;
    let found = isDecoration
      ? await services.profiles.findDecorationFile(sha)
      : await services.profiles.findAvatarFile(sha, size as AvatarSize);
    if (!found) throw new AppError(404, 'not_found');
    if (!found.published) {
      const { session } = await services.readSession(fromNodeHeaders(req.headers));
      if (isDecoration && session?.userId && session.userId !== found.ownerUserId) {
        found = await services.profiles.findDecorationFile(sha, session.userId);
      }
      if (!found || (!found.published && session?.userId !== found.ownerUserId)) throw new AppError(404, 'not_found');
    }
    const body = await services.media.get(found.key);
    if (!body) throw new AppError(404, 'not_found');
    const publicCache = isDecoration ? 'public, max-age=0, must-revalidate' : 'public, max-age=31536000, immutable';
    return reply
      .header('content-type', 'image/webp')
      .header('cache-control', found.published ? publicCache : 'private, no-store')
      .send(Buffer.from(body));
  });

  // Errores en RFC 9457. Nunca se devuelven detalles internos ni datos personales.
  app.setErrorHandler((err, req, reply) => {
    const problem = (status: number, code: string, extra: Record<string, unknown> = {}) =>
      reply
        .code(status)
        .header('content-type', 'application/problem+json')
        .header('cache-control', 'private, no-store')
        .send({ type: 'about:blank', title: code, status, code, ...extra });
    if (err instanceof ZodError) {
      return problem(422, 'validation_failed', {
        errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    if (err instanceof AppError) {
      if (err.retryAfter) reply.header('retry-after', String(err.retryAfter));
      if (err.status >= 500) req.log.error({ err }, 'app error');
      return problem(err.status, err.code, err.errors ? { errors: err.errors } : {});
    }
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) req.log.error({ err }, 'route error');
    return problem(status, status >= 500 ? 'internal_error' : status === 413 ? 'payload_too_large' : 'bad_request');
  });

  // ── API (Better Auth + /api/v1) ────────────────────────────────────────
  await registerApi(app, services);

  // ── Estáticos del build de Astro ───────────────────────────────────────
  await app.register(fastifyStatic, {
    root: opts.clientDir,
    wildcard: false,
    setHeaders(reply, path) {
      if (path.includes('_astro')) reply.header('cache-control', 'public, max-age=31536000, immutable');
      else reply.header('cache-control', 'public, max-age=3600');
    },
  });

  // ── Astro: todo lo que no reclamó una ruta anterior ────────────────────
  function renderAstro(req: FastifyRequest, reply: FastifyReply, rewriteTo?: string) {
    const pending = reply.getHeaders();
    const forwardSetCookie = ([] as string[]).concat((pending['set-cookie'] as string | string[] | undefined) ?? []);
    for (const [k, v] of Object.entries(pending)) {
      if (k !== 'set-cookie' && v !== undefined) reply.raw.setHeader(k, v as string);
    }
    if (rewriteTo) req.raw.url = rewriteTo;
    reply.hijack();
    const locals: App.Locals = {
      forwardSetCookie,
      services,
      reqId: req.id,
      log: {
        info: (o: unknown, m?: string) => req.log.info(o, m),
        warn: (o: unknown, m?: string) => req.log.warn(o, m),
        error: (o: unknown, m?: string) => req.log.error(o, m),
      },
    };
    const next = (err?: unknown) => {
      if (err) req.log.error({ err }, 'astro handler error');
      if (!reply.raw.headersSent) {
        reply.raw.statusCode = err ? 500 : 404;
        reply.raw.setHeader('content-type', 'text/plain; charset=utf-8');
      }
      reply.raw.end(err ? 'Internal Server Error' : 'Not Found');
    };
    Promise.resolve(opts.astroHandler(req.raw, reply.raw, next, locals)).catch(next);
  }

  // Catch-all de Astro en un ámbito sin parsers: el cuerpo de un POST llega intacto a la página.
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', (_req, _payload, done) => done(null));
    scope.route({
      method: ['GET', 'HEAD', 'POST'],
      url: '/*',
      handler: (req, reply) => renderAstro(req, reply),
    });
  });

  return app;
}
