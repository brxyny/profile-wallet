// Estados de pantalla de la maqueta (B-03). En la fase B se eligen con `?estado=` para revisar
// cada variante; en la fase C los decide la respuesta real de la API.
import { config } from '../../../platform/config.ts';

export type ScreenState = 'ok' | 'empty' | 'loading' | 'error' | (string & {});

const PARAM: Record<string, ScreenState> = {
  vacio: 'empty',
  carga: 'loading',
  error: 'error',
};

/**
 * Lee `?estado=` solo en modo maqueta y sin sesión real (`live`).
 * `extra` admite variantes propias de la pantalla (p. ej. "borrador").
 */
export function screenState(url: URL, extra: string[] = [], live = false): ScreenState {
  if (!config().demoMode || live) return 'ok';
  const raw = url.searchParams.get('estado') ?? '';
  if (raw in PARAM) return PARAM[raw]!;
  if (extra.includes(raw)) return raw;
  return 'ok';
}

/** Parámetro de URL de cada estado (inverso de PARAM). */
export function stateParam(state: ScreenState): string {
  for (const [k, v] of Object.entries(PARAM)) if (v === state) return k;
  return state === 'ok' ? '' : state;
}
