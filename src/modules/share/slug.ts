// Reglas del slug (ADR-0006). Funciones puras, válidas en servidor y navegador.

export const SLUG_RE = /^[a-z0-9](?:[a-z0-9]|-(?!-)){1,28}[a-z0-9]$/;

/** Rutas del sistema y términos genéricos que nunca serán perfiles. La base de datos los siembra como `reserved`. */
export const RESERVED_SLUGS = new Set([
  'api',
  'c',
  'admin',
  'panel',
  'entrar',
  'login',
  'salir',
  'logout',
  'crear',
  'bienvenida',
  'registro',
  'preguntas',
  'faq',
  'ayuda',
  'soporte',
  'privacidad',
  'terminos',
  'legal',
  'apoyar',
  'donar',
  'polocreativo',
  'acerca',
  'estado',
  'diseno',
  'ejemplo',
  'media',
  'static',
  'assets',
  '_astro',
  'healthz',
  'readyz',
  'sitemap',
  'robots',
  'wallet',
  'pase',
  'pases',
  'contacto',
  'contactos',
  'cuenta',
  'perfil',
  'ajustes',
  'config',
  'seguridad',
  'www',
  'mail',
  'correo',
  'app',
  'blog',
  'docs',
  'status',
  'oficial',
  'verificado',
  'soporte-tecnico',
]);

/** Esqueleto confundible: 0→o, 1/l→i, 5→s, 3→e, 4→a, 8→b, y sin guiones (p. ej. "p0lo-creativo" ≈ "polocreativo"). */
export function skeleton(slug: string): string {
  return slug
    .replace(/-/g, '')
    .replace(/0/g, 'o')
    .replace(/[1l]/g, 'i')
    .replace(/5/g, 's')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/8/g, 'b');
}

const RESERVED_SKELETONS = new Set([...RESERVED_SLUGS].map(skeleton));

export type SlugCheck = 'invalid' | 'reserved' | 'taken' | 'available';

export function normalizeSlug(input: string): string {
  return input.normalize('NFKC').trim().toLowerCase();
}

/** `taken` lo decide quien llama (consulta a `slug_registry`); aquí solo forma y reservas. */
export function checkSlugShape(slug: string): Exclude<SlugCheck, 'taken' | 'available'> | 'ok' {
  if (!SLUG_RE.test(slug)) return 'invalid';
  if (RESERVED_SLUGS.has(slug) || RESERVED_SKELETONS.has(skeleton(slug))) return 'reserved';
  return 'ok';
}
