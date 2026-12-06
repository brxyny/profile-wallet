// Autenticación (ADR-0004): Better Auth con Google y código de 6 dígitos por correo, sin contraseñas.
// Montado en /api/auth/* por el servidor Fastify. Una sola instancia por proceso.
import { AsyncLocalStorage } from 'node:async_hooks';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { captcha, emailOTP } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import type { AppConfig } from '../../platform/config.ts';
import { type Db, schema } from '../../platform/db/index.ts';
import { type EmailSender, emailSender } from '../../platform/email/index.ts';
import { limits } from '../../platform/limits.ts';
import { hashKey, hitAll } from '../../platform/rate-limit.ts';

export const OTP_ENDPOINT = '/email-otp/send-verification-otp';

/**
 * Better Auth ejecuta sendVerificationOTP y descarta sus errores (responde 200 igual).
 * Para no perder el fallo del proveedor (CA-19), la ruta envuelve la petición en este contexto
 * y, si el envío falló, responde 503 en lugar del 200.
 */
export const otpContext = new AsyncLocalStorage<{ mailFailed?: boolean }>();

/** Cuotas por destinatario y tope global diario (ADR-0013). Se comprueban ANTES de llegar a Better Auth. */
export async function checkOtpQuota(db: Db, email: string, salt: string) {
  const L = limits();
  const who = hashKey(email, salt);
  return hitAll(db, [
    { key: `otp:to:${who}:h`, window: { seconds: 3600, max: L.OTP_PER_RECIPIENT_HOUR } },
    { key: `otp:to:${who}:d`, window: { seconds: 86400, max: L.OTP_PER_RECIPIENT_DAY } },
    { key: 'otp:global:d', window: { seconds: 86400, max: L.OTP_DAILY_CAP } },
  ]);
}

export function createAuth(cfg: AppConfig, db: Db, mailer?: EmailSender) {
  const L = limits();
  const secure = cfg.publicBaseUrl.startsWith('https://');

  return betterAuth({
    appName: cfg.appName,
    baseURL: cfg.auth.baseUrl,
    basePath: '/api/auth',
    secret: cfg.auth.secret,
    trustedOrigins: [cfg.publicBaseUrl],
    database: drizzleAdapter(db, {
      provider: 'pg',
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
        rateLimit: schema.rateLimit,
      },
    }),
    emailAndPassword: { enabled: false },
    socialProviders: cfg.auth.google
      ? {
          google: {
            clientId: cfg.auth.google.clientId,
            clientSecret: cfg.auth.google.clientSecret,
            prompt: 'select_account',
          },
        }
      : {},
    account: {
      // Si alguien entró con código y luego usa Google con el mismo correo verificado, es la misma cuenta.
      accountLinking: { enabled: true, trustedProviders: ['google'] },
    },
    user: {
      additionalFields: {
        role: { type: 'string', input: false, defaultValue: 'user' },
        status: { type: 'string', input: false, defaultValue: 'active' },
        ageConfirmedAt: { type: 'date', required: false, input: false },
        termsVersion: { type: 'string', required: false, input: false },
        privacyVersion: { type: 'string', required: false, input: false },
        locale: { type: 'string', input: false, defaultValue: 'es-419' },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 días
      updateAge: 60 * 60 * 24, // se renueva como mucho una vez al día
    },
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: L.API_PER_MINUTE,
      customRules: {
        [OTP_ENDPOINT]: { window: 3600, max: L.OTP_PER_IP_HOUR },
        '/sign-in/email-otp': { window: 600, max: L.OTP_ATTEMPTS * 4 },
      },
    },
    advanced: {
      useSecureCookies: secure,
      cookiePrefix: 'pw',
      database: { generateId: () => uuidv7() },
      ipAddress: { ipAddressHeaders: ['cf-connecting-ip', 'x-forwarded-for'] },
    },
    databaseHooks: {
      session: {
        create: {
          after: async (s) => {
            await db.update(schema.user).set({ lastLoginAt: new Date() }).where(eq(schema.user.id, s.userId));
          },
        },
      },
    },
    plugins: [
      emailOTP({
        otpLength: 6,
        expiresIn: L.OTP_TTL_SECONDS,
        allowedAttempts: L.OTP_ATTEMPTS,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== 'sign-in') return;
          const res = await (mailer ?? emailSender(cfg)).send({
            to: email,
            template: 'otp',
            vars: { code: otp, app: cfg.appName },
            idempotencyKey: `otp:${hashKey(email, cfg.auth.secret)}:${Date.now()}`,
          });
          if (res.status !== 'accepted') {
            const store = otpContext.getStore();
            if (store) store.mailFailed = true;
            throw new APIError('SERVICE_UNAVAILABLE', { code: 'email_unavailable', message: res.reason ?? 'email' });
          }
        },
      }),
      ...(cfg.auth.turnstile
        ? [
            captcha({
              provider: 'cloudflare-turnstile',
              secretKey: cfg.auth.turnstile.secretKey,
              endpoints: [OTP_ENDPOINT],
              allowedHostnames: [new URL(cfg.publicBaseUrl).hostname],
            }),
          ]
        : []),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

/** Datos de sesión que la aplicación necesita (sin tokens). */
export type SessionInfo = {
  userId: string;
  email: string;
  role: 'user' | 'moderator' | 'admin';
  onboarded: boolean;
};

/**
 * Lee la sesión y devuelve también los Set-Cookie de renovación (ADR-0002 R2: hay que reenviarlos).
 * Solo para rutas privadas: las páginas públicas cacheables nunca llaman a esta función.
 */
export async function readSession(
  auth: Auth,
  headers: Headers,
): Promise<{ session: SessionInfo | null; setCookies: string[] }> {
  const { headers: out, response } = await auth.api.getSession({ headers, returnHeaders: true });
  const setCookies = out.getSetCookie();
  if (!response) return { session: null, setCookies };
  const u = response.user as typeof response.user & { role?: string; ageConfirmedAt?: Date | null; status?: string };
  if (u.status && u.status !== 'active') return { session: null, setCookies };
  return {
    session: {
      userId: u.id,
      email: u.email,
      role: (u.role as SessionInfo['role']) ?? 'user',
      onboarded: Boolean(u.ageConfirmedAt),
    },
    setCookies,
  };
}
