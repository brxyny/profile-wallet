// ─────────────────────────────────────────────────────────────────────────────
// DATOS DE EJEMPLO — MAQUETA DE LA FASE B
// Personas ficticias. Las URL apuntan a example.com a propósito (RFC 2606) para no
// enlazar cuentas reales. Este módulo solo se usa con DEMO_MODE=true y se sustituye
// por el repositorio PostgreSQL en la fase C (P-01/P-02).
// ─────────────────────────────────────────────────────────────────────────────
import type { PublicProfile, SlugResolution } from '../modules/profiles/types.ts';

const ex = (path: string) => `https://example.com/${path}`;

export const DEMO_PROFILES: PublicProfile[] = [
  {
    id: 'demo-ana',
    slug: 'ana-quispe',
    shortCode: 'k7m2xq9d',
    displayName: 'Ana Quispe',
    headline: 'Consultora en comunicación estratégica',
    bio: 'Ayudo a equipos pequeños a contar lo que hacen con claridad. Talleres, vocería y planes de contenido.',
    organization: 'Estudio Quispe',
    locationText: 'Lima, Perú',
    avatar: null,
    template: 'general',
    theme: { preset: 'arcilla', mode: 'auto', avatarShape: 'circle' },
    indexable: false,
    acceptsContacts: true,
    email: 'ana@example.com',
    phoneE164: null,
    whatsapp: false,
    links: [
      {
        id: 'l1',
        kind: 'social',
        platform: 'linkedin',
        label: 'LinkedIn',
        description: null,
        url: ex('linkedin/ana-quispe'),
      },
      {
        id: 'l2',
        kind: 'link',
        platform: 'website',
        label: 'Sitio del estudio',
        description: null,
        url: ex('estudio-quispe'),
      },
      {
        id: 'l3',
        kind: 'document',
        platform: 'document',
        label: 'Carpeta de servicios (PDF)',
        description: null,
        url: ex('ana/servicios.pdf'),
      },
    ],
    isSample: true,
  },
  {
    id: 'demo-diego',
    slug: 'diego-huaman',
    shortCode: 'h4t8wr2c',
    displayName: 'Diego Huamán',
    headline: 'Desarrollador full-stack',
    bio: 'TypeScript, Node y PostgreSQL. Construyo herramientas internas para pymes y contribuyo a proyectos abiertos.',
    organization: null,
    locationText: 'Arequipa, Perú',
    avatar: null,
    template: 'desarrollador',
    theme: { preset: 'grafito', mode: 'dark', avatarShape: 'rounded' },
    indexable: false,
    acceptsContacts: true,
    email: null,
    phoneE164: null,
    whatsapp: false,
    links: [
      { id: 'l1', kind: 'social', platform: 'github', label: 'GitHub', description: null, url: ex('github/dhuaman') },
      {
        id: 'l2',
        kind: 'social',
        platform: 'linkedin',
        label: 'LinkedIn',
        description: null,
        url: ex('linkedin/dhuaman'),
      },
      {
        id: 'l3',
        kind: 'project',
        platform: 'website',
        label: 'Inventario Simple',
        description: 'Control de stock para bodegas, sin conexión y sincronización al volver la red.',
        url: ex('inventario-simple'),
      },
      {
        id: 'l4',
        kind: 'project',
        platform: 'github',
        label: 'ruc-validador',
        description: 'Librería para validar RUC y DNI peruanos. 1,2 mil descargas semanales.',
        url: ex('github/dhuaman/ruc-validador'),
      },
    ],
    isSample: true,
  },
  {
    id: 'demo-lucia',
    slug: 'lucia-mendoza',
    shortCode: 'p3n6vb7e',
    displayName: 'Lucía Mendoza',
    headline: 'Fotógrafa de bodas y retrato',
    bio: 'Luz natural, momentos reales. Cusco y alrededores; viajo a todo el Perú.',
    organization: null,
    locationText: 'Cusco, Perú',
    avatar: null,
    template: 'fotografo',
    theme: { preset: 'tinta', mode: 'auto', avatarShape: 'circle' },
    indexable: false,
    acceptsContacts: true,
    email: null,
    phoneE164: '+51987654321',
    whatsapp: true,
    links: [
      {
        id: 'l1',
        kind: 'cta',
        platform: 'calendly',
        label: 'Reserva una sesión',
        description: null,
        url: ex('agenda/lucia'),
      },
      {
        id: 'l2',
        kind: 'portfolio',
        platform: 'website',
        label: 'Bodas 2026',
        description: 'Selección de 40 fotos',
        url: ex('lucia/bodas'),
      },
      {
        id: 'l3',
        kind: 'portfolio',
        platform: 'website',
        label: 'Retratos',
        description: 'Estudio y exteriores',
        url: ex('lucia/retratos'),
      },
      {
        id: 'l4',
        kind: 'social',
        platform: 'instagram',
        label: 'Instagram',
        description: null,
        url: ex('instagram/lucia'),
      },
    ],
    isSample: true,
  },
  {
    id: 'demo-valeria',
    slug: 'valeria-rojas',
    shortCode: 'r8d2ks5f',
    displayName: 'Valeria Rojas',
    headline: 'Diseñadora de producto',
    bio: 'Diseño interfaces para fintech y salud. Me interesa la accesibilidad y los sistemas de diseño.',
    organization: 'Freelance',
    locationText: 'Bogotá, Colombia',
    avatar: null,
    template: 'disenador',
    theme: { preset: 'ciruela', mode: 'light', avatarShape: 'square' },
    indexable: false,
    acceptsContacts: true,
    email: 'valeria@example.com',
    phoneE164: null,
    whatsapp: false,
    links: [
      {
        id: 'l1',
        kind: 'portfolio',
        platform: 'behance',
        label: 'App de citas médicas',
        description: 'Caso de estudio · 2026',
        url: ex('behance/vrojas/citas'),
      },
      {
        id: 'l2',
        kind: 'portfolio',
        platform: 'dribbble',
        label: 'Exploraciones de UI',
        description: 'Shots y prototipos',
        url: ex('dribbble/vrojas'),
      },
      {
        id: 'l3',
        kind: 'social',
        platform: 'linkedin',
        label: 'LinkedIn',
        description: null,
        url: ex('linkedin/vrojas'),
      },
    ],
    isSample: true,
  },
  {
    id: 'demo-mateo',
    slug: 'mateo-flores',
    shortCode: 'w5g9mz3a',
    displayName: 'Mateo Flores',
    headline: 'Estudiante de Ingeniería Industrial',
    bio: 'Octavo ciclo. Busco prácticas preprofesionales en operaciones y logística.',
    organization: 'Universidad (ejemplo)',
    locationText: 'Trujillo, Perú',
    avatar: null,
    template: 'estudiante',
    theme: { preset: 'mar', mode: 'auto', avatarShape: 'circle' },
    indexable: false,
    acceptsContacts: true,
    email: 'mateo@example.com',
    phoneE164: null,
    whatsapp: false,
    links: [
      {
        id: 'l1',
        kind: 'social',
        platform: 'linkedin',
        label: 'LinkedIn',
        description: null,
        url: ex('linkedin/mflores'),
      },
      {
        id: 'l2',
        kind: 'document',
        platform: 'document',
        label: 'Mi CV (PDF)',
        description: null,
        url: ex('mateo/cv.pdf'),
      },
      {
        id: 'l3',
        kind: 'project',
        platform: 'github',
        label: 'Simulador de colas',
        description: 'Proyecto del curso de Investigación de Operaciones',
        url: ex('github/mflores/colas'),
      },
    ],
    isSample: true,
  },
  {
    id: 'demo-rosa',
    slug: 'cafe-ccori',
    shortCode: 'e6u4yj8b',
    displayName: 'Rosa Ccori',
    headline: 'Fundadora de Café Ccori',
    bio: 'Café de especialidad de Quillabamba, tostado cada semana. Envíos a Lima y provincias.',
    organization: 'Café Ccori',
    locationText: 'Lima, Perú',
    avatar: null,
    template: 'emprendedor',
    theme: { preset: 'bosque', mode: 'auto', avatarShape: 'rounded' },
    indexable: false,
    acceptsContacts: true,
    email: null,
    phoneE164: '+51912345678',
    whatsapp: true,
    links: [
      {
        id: 'l1',
        kind: 'cta',
        platform: 'website',
        label: 'Haz tu pedido',
        description: null,
        url: ex('cafe-ccori/pedidos'),
      },
      {
        id: 'l2',
        kind: 'social',
        platform: 'instagram',
        label: 'Instagram',
        description: null,
        url: ex('instagram/cafeccori'),
      },
      {
        id: 'l3',
        kind: 'social',
        platform: 'facebook',
        label: 'Facebook',
        description: null,
        url: ex('facebook/cafeccori'),
      },
      {
        id: 'l4',
        kind: 'link',
        platform: 'website',
        label: 'Nuestra historia',
        description: null,
        url: ex('cafe-ccori/historia'),
      },
    ],
    isSample: true,
  },
  {
    id: 'demo-jorge',
    slug: 'jorge-salazar',
    shortCode: 'c9q3th7n',
    displayName: 'Jorge Salazar',
    headline: 'Contador independiente',
    bio: 'Contabilidad y declaraciones para profesionales y negocios RUS/RER. Primera consulta sin costo.',
    organization: null,
    locationText: 'Chiclayo, Perú',
    avatar: null,
    template: 'independiente',
    theme: { preset: 'arcilla', mode: 'light', avatarShape: 'circle' },
    indexable: false,
    acceptsContacts: true,
    email: 'jorge@example.com',
    phoneE164: '+51998877665',
    whatsapp: false,
    links: [
      {
        id: 'l1',
        kind: 'cta',
        platform: 'calendly',
        label: 'Agenda una consulta',
        description: null,
        url: ex('agenda/jsalazar'),
      },
      {
        id: 'l2',
        kind: 'social',
        platform: 'linkedin',
        label: 'LinkedIn',
        description: null,
        url: ex('linkedin/jsalazar'),
      },
      {
        id: 'l3',
        kind: 'link',
        platform: 'website',
        label: 'Tarifas y servicios',
        description: null,
        url: ex('jsalazar/servicios'),
      },
    ],
    isSample: true,
  },
];

/** Slugs anteriores (301), eliminados (410) y reservados (404) para mostrar cada respuesta de ADR-0006. */
const PREVIOUS: Record<string, string> = { 'ana-q': 'ana-quispe', 'rosa-ccori': 'cafe-ccori' };
const TOMBSTONES = new Set(['perfil-eliminado']);

export function demoResolveSlug(slug: string): SlugResolution {
  const s = slug.toLowerCase();
  const profile = DEMO_PROFILES.find((p) => p.slug === s);
  if (profile) return { kind: 'profile', profile };
  const target = PREVIOUS[s];
  if (target) return { kind: 'redirect', to: `/${target}` };
  if (TOMBSTONES.has(s)) return { kind: 'gone' };
  return { kind: 'not_found' };
}

export function demoResolveCode(code: string): SlugResolution {
  const profile = DEMO_PROFILES.find((p) => p.shortCode === code.toLowerCase());
  if (profile) return { kind: 'redirect', to: `/${profile.slug}` };
  if (code === 'zz9zz9zz') return { kind: 'gone' };
  return { kind: 'not_found' };
}

/** Perfil del "dueño" que ve el panel en la maqueta. */
export const DEMO_OWNER_SLUG = 'ana-quispe';
