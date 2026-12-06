// Límites de uso (ADR-0013). Un único lugar; cada valor se puede sobrescribir con LIMIT_<NOMBRE> en el entorno.
// El panel debe importar estos valores en lugar de mantener copias (ver docs/11 §6).

const DEFAULTS = {
  OTP_PER_RECIPIENT_HOUR: 3,
  OTP_PER_RECIPIENT_DAY: 10,
  OTP_PER_IP_HOUR: 10,
  OTP_DAILY_CAP: 2000,
  OTP_ATTEMPTS: 5,
  OTP_TTL_SECONDS: 600,
  LINKS_PER_PROFILE: 30,
  AVATAR_UPLOADS_PER_DAY: 10,
  SLUG_CHANGES_PER_30_DAYS: 3,
  SLUG_CHECKS_PER_MINUTE: 30,
  AVATAR_MAX_BYTES: 5 * 1024 * 1024,
  API_PER_MINUTE: 120,
  CONTACT_PER_IP_HOUR: 15,
  CONTACT_PER_IP_RECIPIENT_HOUR: 5,
  CONTACT_PER_RECIPIENT_DAY: 100,
  /** Wallet (docs/06 §5): pases generados por día y plataforma, y antigüedad mínima de la cuenta. */
  WALLET_ISSUES_PER_DAY: 10,
  WALLET_MIN_ACCOUNT_AGE_HOURS: 24,
  DISPLAY_NAME_MAX: 60,
  HEADLINE_MAX: 80,
  BIO_MAX: 280,
  ORGANIZATION_MAX: 80,
  LOCATION_MAX: 60,
  LINK_LABEL_MAX: 60,
  LINK_DESCRIPTION_MAX: 140,
  URL_MAX: 2048,
} as const;

export type LimitName = keyof typeof DEFAULTS;
export type Limits = Record<LimitName, number>;

export function loadLimits(env: NodeJS.ProcessEnv = process.env): Limits {
  const out = { ...DEFAULTS } as Limits;
  for (const name of Object.keys(DEFAULTS) as LimitName[]) {
    const raw = env[`LIMIT_${name}`];
    if (raw === undefined || raw === '') continue;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0) throw new Error(`LIMIT_${name} debe ser un entero ≥ 0`);
    out[name] = n;
  }
  return out;
}

let cached: Limits | undefined;
export function limits(): Limits {
  cached ??= loadLimits();
  return cached;
}
