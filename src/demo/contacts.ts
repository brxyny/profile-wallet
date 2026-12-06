// ─────────────────────────────────────────────────────────────────────────────
// DATOS DE EJEMPLO — MAQUETA DE LA FASE B
// Bandeja de contactos recibidos por el dueño de la maqueta (DEMO_OWNER_SLUG).
// Personas ficticias; correos @example.com (RFC 2606) y teléfonos del rango de ejemplo.
// Se sustituye por `GET /api/v1/contacts` en la fase C (ver docs/03-contratos-api.md §5).
// ─────────────────────────────────────────────────────────────────────────────

export type ContactStatus = 'new' | 'read' | 'archived';

/** Forma de `Contact` según el contrato de la bandeja (contact_exchange, ADR-0017). */
export type DemoContact = {
  id: string;
  name: string;
  email: string | null;
  phoneE164: string | null;
  organization: string | null;
  headline: string | null;
  message: string | null;
  /** true solo si compartió con su cuenta iniciada y correo verificado. */
  verified: boolean;
  /** El remitente eliminó su cuenta: el registro se conserva (ADR-0017). */
  senderDeleted: boolean;
  /** Código corto del perfil del remitente si compartió con su cuenta. */
  senderProfileCode: string | null;
  status: ContactStatus;
  /** ISO 8601. */
  receivedAt: string;
};

const now = Date.now();
const ago = (hours: number) => new Date(now - hours * 3_600_000).toISOString();

export const DEMO_CONTACTS: DemoContact[] = [
  {
    id: 'c-01',
    name: 'Carla Benavides',
    email: 'carla.benavides@example.com',
    phoneE164: null,
    organization: 'Agencia Puente (ejemplo)',
    headline: 'Productora de eventos',
    message: 'Nos conocimos en el taller de vocería. Me interesa cotizar uno para mi equipo.',
    verified: true,
    senderDeleted: false,
    senderProfileCode: 'b2v7nq4m',
    status: 'new',
    receivedAt: ago(2),
  },
  {
    id: 'c-02',
    name: 'Martín Ríos',
    email: null,
    phoneE164: '+51900000101',
    organization: null,
    headline: null,
    message: 'Hola Ana, soy el del stand de al lado. ¡Hablemos!',
    verified: false,
    senderDeleted: false,
    senderProfileCode: null,
    status: 'new',
    receivedAt: ago(26),
  },
  {
    id: 'c-03',
    name: 'Sofía Paredes',
    email: 'sofia.paredes@example.com',
    phoneE164: '+51900000102',
    organization: 'Colectivo Andino (ejemplo)',
    headline: 'Coordinadora de comunicaciones',
    message: null,
    verified: false,
    senderDeleted: false,
    senderProfileCode: null,
    status: 'read',
    receivedAt: ago(72),
  },
  {
    id: 'c-04',
    name: 'Luis Cárdenas',
    email: 'antiguo.contacto@example.com',
    phoneE164: null,
    organization: null,
    headline: null,
    message: 'Gracias por la charla.',
    verified: true,
    senderDeleted: true,
    senderProfileCode: null,
    status: 'read',
    receivedAt: ago(24 * 9),
  },
  {
    id: 'c-05',
    name: 'Renato Gutiérrez',
    email: 'renato@example.com',
    phoneE164: null,
    organization: 'Freelance',
    headline: 'Fotógrafo',
    message: null,
    verified: false,
    senderDeleted: false,
    senderProfileCode: null,
    status: 'archived',
    receivedAt: ago(24 * 21),
  },
];
