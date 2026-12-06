// ─────────────────────────────────────────────────────────────────────────────
// DATOS DE EJEMPLO — MAQUETA DE LA FASE B
// Métricas de 7 días del dueño de la maqueta y estado de su perfil y de Wallet.
// Cifras inventadas. En la fase C vienen de `daily_metric` (ADR-0008) y de
// `GET /api/v1/wallet/status` (docs/03-contratos-api.md §7).
// ─────────────────────────────────────────────────────────────────────────────

/** "aprox." = estimada por beacon o caché; "confirmed" = hecho registrado en el servidor (ADR-0008). */
export type MetricPrecision = 'approx' | 'confirmed';

export type MetricId = 'view' | 'qr_open' | 'link_click' | 'vcard_download' | 'contact_received';

export type MetricSummary = {
  id: MetricId;
  precision: MetricPrecision;
  total: number;
  /** Total de los 7 días anteriores, para la variación. */
  previous: number;
};

export const METRIC_PRECISION: Record<MetricId, MetricPrecision> = {
  view: 'approx',
  qr_open: 'approx',
  link_click: 'approx',
  vcard_download: 'approx',
  contact_received: 'confirmed',
};

/** Visitas por día, de hace 6 días a hoy. */
export const DEMO_VIEWS_BY_DAY: { day: string; count: number }[] = Array.from({ length: 7 }, (_, i) => {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() - (6 - i));
  return { day: d.toISOString(), count: [12, 18, 9, 31, 24, 15, 27][i]! };
});

export const DEMO_METRICS: MetricSummary[] = [
  { id: 'view', precision: 'approx', total: 136, previous: 98 },
  { id: 'qr_open', precision: 'approx', total: 41, previous: 44 },
  { id: 'link_click', precision: 'approx', total: 58, previous: 40 },
  { id: 'vcard_download', precision: 'approx', total: 19, previous: 12 },
  { id: 'contact_received', precision: 'confirmed', total: 2, previous: 1 },
];

/** Clics por enlace (dimensión = id del enlace del perfil de ejemplo). */
export const DEMO_LINK_CLICKS: { linkId: string; count: number }[] = [
  { linkId: 'l1', count: 31 },
  { linkId: 'l2', count: 19 },
  { linkId: 'l3', count: 8 },
];

/** Estado del perfil del dueño (extracto del esquema Profile de la API). */
export const DEMO_OWNER_STATE = {
  status: 'published' as 'draft' | 'published' | 'unpublished' | 'suspended',
  updatedAt: new Date(Date.now() - 3 * 60_000).toISOString(),
  /** Purga de CDN pendiente (F4). En la maqueta se ve con ?estado=propagando. */
  purgePending: false,
  slugChangesLeft: 3,
  createdAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
  accountEmail: 'ana@example.com',
};

export type WalletReason = 'not_configured' | 'domain_not_final' | 'account_too_new' | 'quota';
export type WalletPlatformStatus = { available: boolean; reason?: WalletReason };
export type WalletPassState = 'issued' | 'saved' | 'revoked';

/**
 * Respuesta de `GET /api/v1/wallet/status`. Mientras el promotor no ingrese las credenciales
 * nuevas (docs/06-wallet.md §4), ambas plataformas son `not_configured` y no hay pases.
 */
export const DEMO_WALLET_STATUS: {
  apple: WalletPlatformStatus;
  google: WalletPlatformStatus;
  passes: { platform: 'apple' | 'google'; status: WalletPassState; updatedAt: string }[];
} = {
  apple: { available: false, reason: 'not_configured' },
  google: { available: false, reason: 'not_configured' },
  passes: [],
};

/** Datos privados del dueño que la vista pública no expone (extracto de `contact` del esquema Profile). */
export const DEMO_OWNER_PRIVATE = {
  contactEmail: 'ana@example.com',
  showEmail: true,
  phoneE164: '+51900000100',
  showPhone: false,
  whatsappEnabled: false,
  acceptsContacts: true,
  /** Aviso por correo al recibir un contacto (F3): apagado por defecto. */
  notifyContactsByEmail: false,
  indexable: false,
};
