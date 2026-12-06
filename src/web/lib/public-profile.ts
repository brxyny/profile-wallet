// Resolución del perfil público: primero la base de datos; si no existe y la maqueta está activa, los ejemplos.
import { demoResolveSlug } from '../../demo/profiles.ts';
import type { SlugResolution } from '../../modules/profiles/types.ts';
import { config } from '../../platform/config.ts';

export const PROFILE_CACHE = 'public, max-age=0, s-maxage=300, stale-while-revalidate=60';
export const MISSING_CACHE = 'public, s-maxage=60';

export async function resolveSlug(slug: string, locals: App.Locals): Promise<SlugResolution> {
  const profiles = locals.services?.profiles;
  const res: SlugResolution = profiles ? await profiles.resolvePublicSlug(slug) : { kind: 'not_found' };
  if (res.kind === 'not_found' && config().demoMode) return demoResolveSlug(slug);
  return res;
}
