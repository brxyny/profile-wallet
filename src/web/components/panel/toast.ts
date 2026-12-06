// Avisos del panel. Cualquier isla o script los emite con un evento; PanelToast.astro los pinta
// y los anuncia en una región aria-live que siempre está en el DOM.
import { t } from '../../../platform/i18n.ts';

export type ToastDetail = { message: string; note?: string; tone?: 'default' | 'danger' };

export function toast(detail: ToastDetail): void {
  window.dispatchEvent(new CustomEvent<ToastDetail>('panel:toast', { detail }));
}

/** Guardado de la maqueta: no hay fetch a /api (fase B). */
export function demoSaved(message = t('panel.common.saved')): void {
  toast({ message, note: t('panel.common.demoNote') });
}

/** Espera simulada para que se vea el estado "Guardando…" de los botones. */
export function demoDelay(ms = 450): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Descarga un archivo generado en el navegador (vCard, CSV, PNG). */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
