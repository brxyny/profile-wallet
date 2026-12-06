// Perfil del dueño para las páginas del panel. Con sesión real sale de la base (una vez por petición,
// también lo usa AppLayout); sin autenticación configurada devuelve null y la página usa la maqueta.
import type { OwnerProfile } from '../../modules/profiles/service.ts';

export { asPublic } from '../../modules/profiles/public-view.ts';

const cache = new WeakMap<App.Locals, Promise<OwnerProfile | null>>();

export function ownerProfile(locals: App.Locals): Promise<OwnerProfile | null> {
  const { session, services } = locals;
  if (!session || !services?.profiles) return Promise.resolve(null);
  let p = cache.get(locals);
  if (!p) {
    p = services.profiles.getOwn(session.userId).catch(() => null);
    cache.set(locals, p);
  }
  return p;
}

/** Con sesión real el panel deja de ser maqueta (aunque DEMO_MODE siga activo para las páginas públicas). */
export function isLive(locals: App.Locals): boolean {
  return Boolean(locals.session && locals.services?.profiles);
}
