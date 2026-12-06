// Rutas de API: Better Auth en /api/auth/* y la API propia en /api/v1 (docs/03).
import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { checkOtpQuota, OTP_ENDPOINT, otpContext, readSession, type SessionInfo } from '../modules/auth/index.ts';
import { contactPatch, contactsService, exchangeSchema } from '../modules/contacts/service.ts';
import { contactVCard, contactsCsv } from '../web/components/panel/contacts-export.ts';
import { PRIVACY_VERSION, TERMS_VERSION } from '../modules/legal.ts';
import { AVATAR_MAX_BYTES } from '../modules/media/avatar.ts';
import { DECORATION_SLOTS } from '../modules/media/decoration.ts';
import {
  createProfileSchema,
  linkInputSchema,
  linkOrderSchema,
  linkPatchSchema,
  onboardingSchema,
  slugChangeSchema,
  updateProfileSchema,
} from '../modules/profiles/validation.ts';
import { AppError, unauthorized } from '../platform/errors.ts';
import { limits } from '../platform/limits.ts';
import { hashKey, hit, hitAll } from '../platform/rate-limit.ts';
import { verifyContactTurnstile } from '../platform/turnstile.ts';
import { t } from '../platform/i18n.ts';
import type { Services } from './services.ts';

declare module 'fastify' {
  interface FastifyRequest {
    session: SessionInfo | null;
  }
}

const NO_STORE = 'private, no-store';

export async function registerApi(app: FastifyInstance, services: Services) {
  const { auth, profiles, config, db } = services;

  // ── Better Auth ─────────────────────────────────────────────────────────
  // En un ámbito propio: el cuerpo llega crudo para reenviarlo tal cual a Better Auth (Request web).
  await app.register(async (scope) => {
    scope.removeAllContentTypeParsers();
    scope.addContentTypeParser('*', { parseAs: 'buffer', bodyLimit: 64 * 1024 }, (_req, body, done) =>
      done(null, body),
    );
    scope.route({
      method: ['GET', 'POST'],
      url: '/api/auth/*',
      handler: async (req, reply) => {
        if (!auth) throw new AppError(503, 'auth_not_configured');
        const url = new URL(req.url, config.auth.baseUrl);
        const request = new Request(url, {
          method: req.method,
          headers: fromNodeHeaders(req.headers),
          body:
            req.method === 'GET' || req.method === 'HEAD' || !req.body ? undefined : new Uint8Array(req.body as Buffer),
        });
        // Cuotas del código por correo: se aplican aquí porque Better Auth descarta los errores del envío.
        const isOtp = req.method === 'POST' && url.pathname === `/api/auth${OTP_ENDPOINT}`;
        if (isOtp && db) {
          const email = parseEmail(req.body as Buffer | undefined);
          if (email) {
            const q = await checkOtpQuota(db, email, config.auth.secret);
            if (!q.allowed) throw new AppError(429, 'rate_limited', { retryAfter: q.retryAfterSeconds });
          }
        }
        const store: { mailFailed?: boolean } = {};
        const res = await otpContext.run(store, () => auth.handler(request));
        if (isOtp && res.ok && store.mailFailed) throw new AppError(503, 'email_unavailable');
        reply.code(res.status);
        res.headers.forEach((value, key) => {
          if (key !== 'set-cookie') reply.header(key, value);
        });
        const cookies = res.headers.getSetCookie();
        if (cookies.length) reply.header('set-cookie', cookies);
        reply.header('cache-control', NO_STORE);
        return reply.send(res.body ? Buffer.from(await res.arrayBuffer()) : undefined);
      },
    });
  });

  // ── API propia ──────────────────────────────────────────────────────────
  await app.register(async (api) => {
    api.decorateRequest('session', null);

    // Foto de perfil: el cuerpo es la imagen tal cual (no multipart). El tipo real se comprueba por magic bytes.
    api.addContentTypeParser(
      ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'],
      { parseAs: 'buffer', bodyLimit: AVATAR_MAX_BYTES },
      (_req, body, done) => done(null, body),
    );

    api.addHook('onRequest', async (req, reply) => {
      reply.header('cache-control', NO_STORE);
      // Todo método no seguro exige Origin igual a PUBLIC_BASE_URL (docs/03, convenciones).
      if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        const origin = req.headers.origin;
        if (origin !== config.publicBaseUrl) throw new AppError(403, 'origin_invalid');
      }
      if (auth) {
        const { session, setCookies } = await readSession(auth, fromNodeHeaders(req.headers));
        req.session = session;
        if (setCookies.length) reply.header('set-cookie', setCookies);
      }
    });

    const requireSession = async (req: FastifyRequest) => {
      if (!auth || !profiles) throw new AppError(503, 'auth_not_configured');
      if (!req.session) throw unauthorized();
    };
    const svc = () => profiles!;
    const me = (req: FastifyRequest) => req.session!;

    const contacts = () => {
      if (!db) throw new AppError(503, 'contacts_unavailable');
      return contactsService(db);
    };

    // Solo lectura privada: el visitante explícitamente puede usar su propio perfil.
    api.get('/api/v1/contacts/my-details', async (req) => {
      if (!req.session?.onboarded || !profiles) return { signedIn: false };
      const p = await profiles.getOwn(req.session.userId).catch(() => null);
      if (!p) return { signedIn: false };
      return { signedIn: true, name: p.displayName, email: req.session.email, phoneE164: p.contact.showPhone ? p.contact.phoneE164 : null };
    });
    api.post<{ Params: { code: string } }>('/api/v1/public/contact/:code', { bodyLimit: 8192 }, async (req, reply) => {
      if (!db) throw new AppError(503, 'contacts_unavailable');
      const input = exchangeSchema.parse(req.body);
      const code = req.params.code.toLowerCase();
      if (!/^[a-hj-km-np-z2-9]{8}$/.test(code)) throw new AppError(404, 'not_found');
      const ip = hashKey(req.ip, config.auth.secret);
      const limit = await hitAll(db, [
        { key: `contact:ip:${ip}`, window: { seconds: 3600, max: limits().CONTACT_PER_IP_HOUR } },
        { key: `contact:pair:${ip}:${code}`, window: { seconds: 3600, max: limits().CONTACT_PER_IP_RECIPIENT_HOUR } },
      ]);
      if (!limit.allowed) throw new AppError(429, 'rate_limited', { retryAfter: limit.retryAfterSeconds });
      await verifyContactTurnstile(config, input.turnstileToken);
      const q = await hit(db, `contact:recipient:${code}`, { seconds: 86400, max: limits().CONTACT_PER_RECIPIENT_DAY });
      if (!q.allowed) throw new AppError(429, 'rate_limited', { retryAfter: q.retryAfterSeconds });
      await contacts().receive(code, input, req.session?.userId ?? null);
      return reply.code(202).send({ ok: true });
    });

    api.get('/api/v1/contacts', { preHandler: requireSession }, async (req) => ({ items: await contacts().list(me(req).userId), nextCursor: null }));
    api.patch<{ Params: { id: string } }>('/api/v1/contacts/:id', { preHandler: requireSession }, async (req) =>
      contacts().update(me(req).userId, linkId(req.params.id), contactPatch.parse(req.body)));
    api.delete<{ Params: { id: string } }>('/api/v1/contacts/:id', { preHandler: requireSession }, async (req, reply) => {
      await contacts().remove(me(req).userId, linkId(req.params.id));
      return reply.code(204).send();
    });
    api.get<{ Params: { id: string } }>('/api/v1/contacts/:id/vcard', { preHandler: requireSession }, async (req, reply) =>
      reply.header('content-type', 'text/vcard; charset=utf-8').header('content-disposition', 'attachment; filename="contacto.vcf"')
        .send(contactVCard(await contacts().get(me(req).userId, linkId(req.params.id)))));
    api.get<{ Querystring: { format?: string } }>('/api/v1/contacts/export', { preHandler: requireSession }, async (req, reply) => {
      const format = z.enum(['vcf', 'csv']).parse(req.query.format);
      const items = await contacts().list(me(req).userId);
      const headers = ['name', 'email', 'phone', 'organization', 'headline', 'message', 'verified', 'receivedAt'].map((h) => t(`panel.contactos.csv.${h}`));
      return reply.header('content-type', format === 'vcf' ? 'text/vcard; charset=utf-8' : 'text/csv; charset=utf-8')
        .header('content-disposition', `attachment; filename="contactos.${format}"`)
        .send(format === 'vcf' ? items.map(contactVCard).join('') : contactsCsv(items, headers));
    });

    // Cuenta
    api.get('/api/v1/me', { preHandler: requireSession }, async (req) => {
      const s = me(req);
      const has = await svc().hasProfile(s.userId);
      return { id: s.userId, email: s.email, role: s.role, onboarded: s.onboarded, hasProfile: has };
    });

    // Lo usa la página pública desde el cliente; nunca entra en caché.
    api.get('/api/v1/me/summary', async (req) => {
      if (!req.session || !profiles) return { signedIn: false };
      const p = await profiles.getOwn(req.session.userId).catch(() => null);
      return { signedIn: true, displayName: p?.displayName, profileCode: p?.shortCode };
    });

    api.post('/api/v1/me/onboarding', { preHandler: requireSession }, async (req) => {
      const body = onboardingSchema.parse(req.body);
      if (body.termsVersion !== TERMS_VERSION || body.privacyVersion !== PRIVACY_VERSION) {
        throw new AppError(422, 'legal_version_outdated');
      }
      await svc().completeOnboarding(me(req).userId, body);
      return { ok: true };
    });

    // Perfil del dueño
    api.get('/api/v1/profile', { preHandler: requireSession }, async (req) => svc().getOwn(me(req).userId));

    api.post('/api/v1/profile', { preHandler: requireSession }, async (req, reply) => {
      const body = createProfileSchema.parse(req.body);
      const created = await svc().create(me(req).userId, body);
      return reply.code(201).send(created);
    });

    api.patch('/api/v1/profile', { preHandler: requireSession }, async (req) =>
      svc().update(me(req).userId, updateProfileSchema.parse(req.body)),
    );

    api.post('/api/v1/profile/publish', { preHandler: requireSession }, async (req) => {
      z.object({ acknowledgedPublic: z.literal(true) }).parse(req.body);
      return svc().setPublished(me(req).userId, true);
    });

    api.post('/api/v1/profile/unpublish', { preHandler: requireSession }, async (req) =>
      svc().setPublished(me(req).userId, false),
    );

    api.get('/api/v1/profile/slug', { preHandler: requireSession }, async (req) => svc().slugInfo(me(req).userId));

    api.put('/api/v1/profile/slug', { preHandler: requireSession }, async (req) =>
      svc().changeSlug(me(req).userId, slugChangeSchema.parse(req.body).slug),
    );

    // Foto de perfil (P-04)
    api.put('/api/v1/profile/avatar', { preHandler: requireSession }, async (req) => {
      if (!Buffer.isBuffer(req.body) || !req.body.length) throw new AppError(422, 'unsupported_image');
      return { avatar: await svc().setAvatar(me(req).userId, new Uint8Array(req.body)) };
    });

    api.delete('/api/v1/profile/avatar', { preHandler: requireSession }, async (req, reply) => {
      await svc().removeAvatar(me(req).userId);
      return reply.code(204).send();
    });

    api.put<{ Params: { slot: string } }>('/api/v1/profile/decoration/:slot', { preHandler: requireSession }, async (req) => {
      const slot = z.enum(DECORATION_SLOTS).parse(req.params.slot);
      if (!Buffer.isBuffer(req.body) || !req.body.length) throw new AppError(422, 'unsupported_image');
      return { url: await svc().setDecoration(me(req).userId, slot, new Uint8Array(req.body)) };
    });
    api.delete<{ Params: { slot: string } }>('/api/v1/profile/decoration/:slot', { preHandler: requireSession }, async (req, reply) => {
      await svc().removeDecoration(me(req).userId, z.enum(DECORATION_SLOTS).parse(req.params.slot));
      return reply.code(204).send();
    });

    // Enlaces (docs/03 §4). `order` va antes que `:id` para que no se confunda con un id.
    api.get('/api/v1/profile/links', { preHandler: requireSession }, async (req) => svc().listLinks(me(req).userId));

    api.post('/api/v1/profile/links', { preHandler: requireSession }, async (req, reply) => {
      const link = await svc().addLink(me(req).userId, linkInputSchema.parse(req.body));
      return reply.code(201).send(link);
    });

    api.put('/api/v1/profile/links/order', { preHandler: requireSession }, async (req) =>
      svc().reorderLinks(me(req).userId, linkOrderSchema.parse(req.body).ids),
    );

    api.patch<{ Params: { id: string } }>('/api/v1/profile/links/:id', { preHandler: requireSession }, async (req) =>
      svc().updateLink(me(req).userId, linkId(req.params.id), linkPatchSchema.parse(req.body)),
    );

    api.delete<{ Params: { id: string } }>(
      '/api/v1/profile/links/:id',
      { preHandler: requireSession },
      async (req, reply) => {
        await svc().deleteLink(me(req).userId, linkId(req.params.id));
        return reply.code(204).send();
      },
    );

    // Wallet (fase D, docs/03 §7)
    const wallet = () => {
      if (!services.wallet) throw new AppError(503, 'wallet_not_configured');
      return services.wallet;
    };
    const photoChoice = z.object({ includePhoto: z.boolean().default(true) });

    api.get('/api/v1/wallet/status', { preHandler: requireSession }, async (req) => wallet().status(me(req).userId));

    // Apple: el POST registra el pase y la descarga es un GET (Safari solo ofrece "Añadir" al navegar a un .pkpass).
    api.post('/api/v1/wallet/apple/pass', { preHandler: requireSession }, async (req) => {
      const { includePhoto } = photoChoice.parse(req.body ?? {});
      const { serial } = await wallet().issueApple(me(req).userId, includePhoto);
      return { serial, downloadUrl: `/api/v1/wallet/apple/pass/${serial}.pkpass` };
    });

    api.get<{ Params: { file: string } }>(
      '/api/v1/wallet/apple/pass/:file',
      { preHandler: requireSession },
      async (req, reply) => {
        const serial = /^([0-9a-f-]{36})\.pkpass$/.exec(req.params.file)?.[1];
        if (!serial) throw new AppError(404, 'not_found');
        const bytes = await wallet().applePkpass(me(req).userId, serial);
        return reply
          .header('content-type', 'application/vnd.apple.pkpass')
          .header('content-disposition', 'attachment; filename="tarjeta.pkpass"')
          .send(Buffer.from(bytes));
      },
    );

    api.post('/api/v1/wallet/google/save-url', { preHandler: requireSession }, async (req) => {
      const { includePhoto } = photoChoice.parse(req.body ?? {});
      return wallet().issueGoogle(me(req).userId, includePhoto);
    });

    api.get<{ Params: { slug: string } }>(
      '/api/v1/slugs/:slug/availability',
      { preHandler: requireSession },
      async (req) => {
        const r = await hit(db!, `slugcheck:${me(req).userId}`, { seconds: 60, max: limits().SLUG_CHECKS_PER_MINUTE });
        if (!r.allowed) throw new AppError(429, 'rate_limited', { retryAfter: r.retryAfterSeconds });
        return svc().slugAvailability(req.params.slug);
      },
    );

    // Cualquier /api desconocida es un 404 JSON, nunca una página Astro.
    api.all('/api/*', async () => {
      throw new AppError(404, 'not_found');
    });
  });
}

/** Un id de enlace que no es UUID no existe: 404 (no 422), igual que el de otra cuenta. */
function linkId(raw: string): string {
  if (!z.uuid().safeParse(raw).success) throw new AppError(404, 'not_found');
  return raw;
}

/** Extrae el correo del cuerpo JSON sin fallar (si no es válido, Better Auth responderá el error). */
function parseEmail(body: Buffer | undefined): string | null {
  if (!body?.length) return null;
  try {
    const v = JSON.parse(body.toString('utf8')) as { email?: unknown };
    return typeof v.email === 'string' && v.email.includes('@') ? v.email.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}
