// ─────────────────────────────────────────────────────────────────────────────
// DATOS DE EJEMPLO — MAQUETA DE LA FASE B
// Cola de reportes, perfiles moderables, slugs reservados y contadores de /admin/usage.
// Todo es ficticio. En la fase C viene de `/api/v1/admin/*` (docs/03-contratos-api.md §8).
// ─────────────────────────────────────────────────────────────────────────────

export const REPORT_REASONS = ['impersonation', 'fraud', 'offensive', 'spam', 'minor', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = 'open' | 'actioned' | 'dismissed';

export type DemoReport = {
  id: string;
  profileId: string | null;
  slugSnapshot: string;
  displayName: string;
  reason: ReportReason;
  details: string | null;
  reporterEmail: string | null;
  status: ReportStatus;
  /** Tiene un pase Wallet activo: el reporte de suplantación sube de prioridad (06-wallet §5). */
  hasActivePass: boolean;
  createdAt: string;
  resolutionNote: string | null;
};

export type ModeratedProfile = {
  id: string;
  slug: string;
  displayName: string;
  status: 'published' | 'draft' | 'suspended';
  reports: number;
  createdAt: string;
};

export type ReservedSlug = {
  slug: string;
  kind: 'system' | 'institutional' | 'brand' | 'moderator';
  /** Nota libre del moderador; las entradas sembradas no la tienen. */
  reason: string | null;
  createdAt: string;
};

const now = Date.now();
const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

export const DEMO_REPORTS: DemoReport[] = [
  {
    id: 'r-101',
    profileId: 'demo-falso-banco',
    slugSnapshot: 'banco-ejemplo-soporte',
    displayName: 'Soporte Banco Ejemplo',
    reason: 'impersonation',
    details: 'Usa el nombre de un banco y pide datos de tarjeta por WhatsApp.',
    reporterEmail: 'denunciante@example.com',
    status: 'open',
    hasActivePass: true,
    createdAt: ago(1),
    resolutionNote: null,
  },
  {
    id: 'r-102',
    profileId: 'demo-promo',
    slugSnapshot: 'gana-dinero-ya',
    displayName: 'Gana dinero ya',
    reason: 'spam',
    details: null,
    reporterEmail: null,
    status: 'open',
    hasActivePass: false,
    createdAt: ago(5),
    resolutionNote: null,
  },
  {
    id: 'r-103',
    profileId: 'demo-diego',
    slugSnapshot: 'diego-huaman',
    displayName: 'Diego Huamán',
    reason: 'other',
    details: 'No me gusta su foto.',
    reporterEmail: null,
    status: 'dismissed',
    hasActivePass: false,
    createdAt: ago(50),
    resolutionNote: 'Sin infracción.',
  },
  {
    id: 'r-104',
    profileId: 'demo-suspendido',
    slugSnapshot: 'tienda-oficial-ejemplo',
    displayName: 'Tienda Oficial (ejemplo)',
    reason: 'fraud',
    details: 'Enlace a una página de pago falsa.',
    reporterEmail: 'otra.persona@example.com',
    status: 'actioned',
    hasActivePass: false,
    createdAt: ago(80),
    resolutionNote: 'Suspendido: enlace de phishing confirmado.',
  },
];

export const DEMO_MODERATED_PROFILES: ModeratedProfile[] = [
  {
    id: 'demo-falso-banco',
    slug: 'banco-ejemplo-soporte',
    displayName: 'Soporte Banco Ejemplo',
    status: 'published',
    reports: 1,
    createdAt: ago(30),
  },
  {
    id: 'demo-promo',
    slug: 'gana-dinero-ya',
    displayName: 'Gana dinero ya',
    status: 'published',
    reports: 1,
    createdAt: ago(60),
  },
  {
    id: 'demo-suspendido',
    slug: 'tienda-oficial-ejemplo',
    displayName: 'Tienda Oficial (ejemplo)',
    status: 'suspended',
    reports: 3,
    createdAt: ago(200),
  },
  {
    id: 'demo-ana',
    slug: 'ana-quispe',
    displayName: 'Ana Quispe',
    status: 'published',
    reports: 0,
    createdAt: ago(960),
  },
  {
    id: 'demo-diego',
    slug: 'diego-huaman',
    displayName: 'Diego Huamán',
    status: 'published',
    reports: 1,
    createdAt: ago(700),
  },
];

export const DEMO_RESERVED_SLUGS: ReservedSlug[] = [
  { slug: 'api', kind: 'system', reason: null, createdAt: ago(800) },
  { slug: 'panel', kind: 'system', reason: null, createdAt: ago(800) },
  { slug: 'admin', kind: 'system', reason: null, createdAt: ago(800) },
  { slug: 'soporte', kind: 'institutional', reason: null, createdAt: ago(800) },
  { slug: 'polocreativo', kind: 'brand', reason: null, createdAt: ago(800) },
  { slug: 'banco-ejemplo', kind: 'moderator', reason: 'Reclamo de marca verificado (ejemplo)', createdAt: ago(20) },
];

/** Contadores de costo de `GET /api/v1/admin/usage` (CA-17). */
export const DEMO_USAGE = {
  otpToday: 184,
  otpDailyQuota: 2000,
  storageBytes: 412 * 1024 * 1024,
  storageQuotaBytes: 10 * 1024 * 1024 * 1024,
  dbBytes: 87 * 1024 * 1024,
  passesIssued: { apple: 0, google: 0 },
  passesSavedConfirmed: { apple: 0, google: 0 },
  walletConfigured: false,
  outboxDead: 2,
  outboxPending: 5,
  publishedProfiles: 1_248,
  generatedAt: new Date().toISOString(),
};
