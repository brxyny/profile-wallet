// Cliente de /api/v1 para las islas del panel (fase C). Mismo origen y cookies de sesión;
// el servidor exige Origin en los métodos que modifican, y el navegador lo envía solo.
import { t } from '../../../platform/i18n.ts';
import { toast } from './toast.ts';

export type Problem = { code?: string; errors?: { path: string; message: string }[] };
export type ApiResult<T> = { ok: boolean; status: number; data: T & Problem; retryAfter: number | null };

export async function api<T = unknown>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    return { ok: false, status: 0, data: { code: 'network' } as T & Problem, retryAfter: null };
  }
  // Sesión vencida: de vuelta a entrar, y luego a esta misma pantalla.
  if (res.status === 401) {
    window.location.assign(`/entrar?volver=${encodeURIComponent(window.location.pathname)}`);
  }
  const data = (res.status === 204 ? {} : await res.json().catch(() => ({}))) as T & Problem;
  const ra = Number(res.headers.get('retry-after'));
  return { ok: res.ok, status: res.status, data, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null };
}

/** Sube la foto tal cual (el servidor la valida, recorta y convierte). */
export async function uploadAvatar(file: File): Promise<ApiResult<{ avatar: { url128: string; url256: string } }>> {
  return uploadImage('/api/v1/profile/avatar', file);
}

export async function uploadDecoration(file: File, slot: 'cover' | 'background'): Promise<ApiResult<{ url: string }>> {
  return uploadImage(`/api/v1/profile/decoration/${slot}`, file);
}

async function uploadImage<T>(url: string, file: File): Promise<ApiResult<T>> {
  try {
    const res = await fetch(url, {
      method: 'PUT',
      credentials: 'same-origin',
      headers: { 'content-type': file.type || 'application/octet-stream' },
      body: file,
    });
    if (res.status === 401) window.location.assign(`/entrar?volver=${encodeURIComponent(window.location.pathname)}`);
    const data = await res.json().catch(() => ({}));
    const ra = Number(res.headers.get('retry-after'));
    return { ok: res.ok, status: res.status, data, retryAfter: Number.isFinite(ra) && ra > 0 ? ra : null };
  } catch {
    return { ok: false, status: 0, data: { code: 'network' } as never, retryAfter: null };
  }
}

const KNOWN = new Set([
  'unsupported_image',
  'image_too_large',
  'payload_too_large',
  'network',
  'rate_limited',
  'slug_change_limit',
  'slug_unavailable',
  'url_invalid',
  'url_blocked',
  'too_many_links',
  'validation_failed',
  'profile_suspended',
]);

/** Mensaje legible para un error de la API (problem+json `code`). */
export function errorMessage(r: ApiResult<unknown>): string {
  const code = r.data.code ?? '';
  if (code === 'rate_limited' || code === 'slug_change_limit') {
    const minutes = Math.max(1, Math.ceil((r.retryAfter ?? 60) / 60));
    return t(`panel.common.errors.${code}`, { minutes, days: Math.ceil(minutes / 1440) });
  }
  return t(`panel.common.errors.${KNOWN.has(code) ? code : 'generic'}`);
}

export function savedToast(message = t('panel.common.saved')): void {
  toast({ message });
}

export function failedToast(r: ApiResult<unknown>): void {
  toast({ message: errorMessage(r), tone: 'danger' });
}
