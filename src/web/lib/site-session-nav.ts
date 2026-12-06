// El HTML público conserva el menú anónimo (ADR-0007). Solo el cliente consulta
// el resumen privado de sesión y decide qué navegación mostrar.
export type SiteSessionMode = 'guest' | 'onboarding' | 'profile';

export function siteSessionMode(summary: unknown): SiteSessionMode {
  if (!summary || typeof summary !== 'object' || !('signedIn' in summary) || summary.signedIn !== true) {
    return 'guest';
  }
  return 'profileCode' in summary && typeof summary.profileCode === 'string' && summary.profileCode.length > 0
    ? 'profile'
    : 'onboarding';
}
