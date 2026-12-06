// Configuración por entorno (ADR-0012). Se lee una sola vez y se valida al arrancar.
// `platform/` no conoce el dominio: aquí solo hay nombres, URLs y banderas.

export type AppConfig = {
  env: 'development' | 'test' | 'production';
  appName: string;
  publicBaseUrl: string;
  shortBaseUrl: string;
  attributionUrl: string;
  sourceRepositoryUrl: string;
  complaintsUrl: string;
  productionShortDomains: string[];
  /** Maqueta de la fase B: datos de ejemplo visibles y marcados. Prohibido en producción. */
  demoMode: boolean;
  host: string;
  port: number;
  logLevel: string;
  databaseUrl: string;
  auth: {
    /** Autenticación real habilitada (hay secreto y base de datos). Sin ella, /entrar funciona como maqueta. */
    enabled: boolean;
    secret: string;
    baseUrl: string;
    google: { clientId: string; clientSecret: string } | null;
    turnstile: { siteKey: string; secretKey: string } | null;
  };
  email: {
    /** `log` escribe los correos en la consola (desarrollo); `smtp` envía de verdad (Brevo). */
    transport: 'log' | 'smtp';
    from: string;
    smtp: { host: string; port: number; user: string; password: string } | null;
  };
  /** Fotos de perfil (ADR-0010). `disk` en desarrollo; `r2` (S3 de Cloudflare) en producción. */
  media: {
    store: 'disk' | 'r2';
    dir: string;
    /** Prefijo de las claves: separa objetos de desarrollo, pruebas y producción en el mismo bucket. */
    prefix: string;
    r2: { endpoint: string; bucket: string; region: string; accessKeyId: string; secretAccessKey: string } | null;
  };
  /** Wallet (fase D, docs/06). Rutas a archivos de secrets/ (fuera de Git); vacío = not_configured. */
  wallet: {
    apple: { passTypeId: string; teamId: string; certFile: string; keyFile: string };
    google: { issuerId: string; serviceAccountFile: string };
  };
};

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

function bool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined || v === '') return fallback;
  return v === 'true' || v === '1';
}

function publicHttpsUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch {
    return false;
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = (
    env.NODE_ENV === 'production' || env.NODE_ENV === 'test' ? env.NODE_ENV : 'development'
  ) as AppConfig['env'];
  const publicBaseUrl = trimSlash(env.PUBLIC_BASE_URL || 'http://localhost:4321');
  const cfg: AppConfig = {
    env: nodeEnv,
    appName: env.APP_NAME || 'Tarjeta (dev)',
    publicBaseUrl,
    shortBaseUrl: trimSlash(env.SHORT_BASE_URL || publicBaseUrl),
    attributionUrl: env.ATTRIBUTION_URL || publicBaseUrl,
    sourceRepositoryUrl: env.SOURCE_REPOSITORY_URL || '',
    complaintsUrl: env.LEGAL_COMPLAINTS_URL || '',
    productionShortDomains: (env.PRODUCTION_SHORT_DOMAINS || '')
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean),
    demoMode: bool(env.DEMO_MODE, nodeEnv !== 'production'),
    host: env.HOST || '127.0.0.1',
    port: Number(env.PORT || 4321),
    logLevel: env.LOG_LEVEL || 'info',
    databaseUrl: env.DATABASE_URL || '',
    auth: {
      enabled: Boolean(env.BETTER_AUTH_SECRET && env.DATABASE_URL),
      secret: env.BETTER_AUTH_SECRET || '',
      baseUrl: trimSlash(env.BETTER_AUTH_URL || publicBaseUrl),
      google:
        env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
          ? { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET }
          : null,
      // El widget de Turnstile está registrado para el dominio real: en localhost no se activa salvo TURNSTILE_ENFORCE=true.
      turnstile:
        env.TURNSTILE_SITE_KEY &&
        env.TURNSTILE_SECRET_KEY &&
        (nodeEnv === 'production' ||
          bool(env.TURNSTILE_ENFORCE, false) ||
          !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(publicBaseUrl))
          ? { siteKey: env.TURNSTILE_SITE_KEY, secretKey: env.TURNSTILE_SECRET_KEY }
          : null,
    },
    email: {
      transport: (env.EMAIL_TRANSPORT || (nodeEnv === 'production' ? 'smtp' : 'log')) === 'smtp' ? 'smtp' : 'log',
      from: env.EMAIL_FROM || 'no-reply@localhost',
      smtp:
        env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASSWORD
          ? {
              host: env.SMTP_HOST,
              port: Number(env.SMTP_PORT || 587),
              user: env.SMTP_USER,
              password: env.SMTP_PASSWORD,
            }
          : null,
    },
    media: {
      store: env.MEDIA_STORE === 'r2' ? 'r2' : 'disk',
      dir: env.MEDIA_DIR || 'data/media',
      prefix: env.MEDIA_PREFIX ?? (nodeEnv === 'production' ? 'prod/' : `${nodeEnv}/`),
      r2:
        env.R2_ENDPOINT && env.R2_BUCKET && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
          ? {
              endpoint: trimSlash(env.R2_ENDPOINT),
              bucket: env.R2_BUCKET,
              region: env.R2_REGION || 'auto',
              accessKeyId: env.R2_ACCESS_KEY_ID,
              secretAccessKey: env.R2_SECRET_ACCESS_KEY,
            }
          : null,
    },
    wallet: {
      apple: {
        passTypeId: env.APPLE_PASS_TYPE_ID || '',
        teamId: env.APPLE_TEAM_ID || '',
        certFile: env.APPLE_PASS_CERT_FILE ?? 'secrets/wallet/apple/profile-wallet.cer',
        keyFile: env.APPLE_PASS_KEY_FILE ?? 'secrets/wallet/apple/profile-wallet.key',
      },
      google: {
        issuerId: env.GOOGLE_WALLET_ISSUER_ID || '',
        serviceAccountFile:
          env.GOOGLE_WALLET_SERVICE_ACCOUNT_FILE ?? 'secrets/wallet/google/profile-wallet-service-account.json',
      },
    },
  };

  if (cfg.env === 'production' && cfg.demoMode) {
    throw new Error('DEMO_MODE=true no está permitido con NODE_ENV=production');
  }
  for (const [k, v] of [
    ['PUBLIC_BASE_URL', cfg.publicBaseUrl],
    ['SHORT_BASE_URL', cfg.shortBaseUrl],
  ] as const) {
    if (!/^https?:\/\/[^/]+$/.test(v)) throw new Error(`${k} debe ser un origen sin ruta: ${v}`);
    if (cfg.env === 'production' && !v.startsWith('https://')) throw new Error(`${k} debe usar https en producción`);
  }
  if (cfg.auth.enabled && cfg.auth.secret.length < 32) {
    throw new Error('BETTER_AUTH_SECRET debe tener al menos 32 caracteres');
  }
  if (cfg.email.transport === 'smtp' && !cfg.email.smtp) {
    throw new Error('EMAIL_TRANSPORT=smtp exige SMTP_HOST, SMTP_USER y SMTP_PASSWORD');
  }
  if (cfg.media.store === 'r2' && !cfg.media.r2) {
    throw new Error('MEDIA_STORE=r2 exige R2_ENDPOINT, R2_BUCKET, R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY');
  }
  if (cfg.media.prefix && !/^[a-z0-9-]+\/$/.test(cfg.media.prefix)) {
    throw new Error(`MEDIA_PREFIX debe ser como "prod/": ${cfg.media.prefix}`);
  }
  if (cfg.sourceRepositoryUrl && !publicHttpsUrl(cfg.sourceRepositoryUrl)) {
    throw new Error('SOURCE_REPOSITORY_URL exige una URL HTTPS pública sin credenciales');
  }
  if (cfg.complaintsUrl && !publicHttpsUrl(cfg.complaintsUrl)) {
    throw new Error('LEGAL_COMPLAINTS_URL exige una URL HTTPS pública sin credenciales');
  }
  if (cfg.env === 'production') {
    const missing = [
      !cfg.auth.enabled && 'BETTER_AUTH_SECRET/DATABASE_URL',
      !cfg.auth.turnstile && 'TURNSTILE_SITE_KEY/TURNSTILE_SECRET_KEY',
      cfg.email.transport !== 'smtp' && 'EMAIL_TRANSPORT=smtp',
      !bool(env.LEGAL_DOCS_CONFIGURED, false) && 'LEGAL_DOCS_CONFIGURED=true (avisos propios)',
      !cfg.sourceRepositoryUrl && 'SOURCE_REPOSITORY_URL (código correspondiente)',
    ].filter(Boolean);
    if (missing.length) throw new Error(`Faltan variables para producción: ${missing.join(', ')}`);
  }
  return cfg;
}

/** ¿El dominio corto está confirmado para imprimir QR y emitir pases de producción? (ADR-0012) */
export function isShortDomainConfirmed(cfg: AppConfig): boolean {
  const host = new URL(cfg.shortBaseUrl).host.toLowerCase();
  return cfg.productionShortDomains.includes(host);
}

let cached: AppConfig | undefined;
export function config(): AppConfig {
  cached ??= loadConfig();
  return cached;
}
