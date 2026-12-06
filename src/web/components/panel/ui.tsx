// Piezas React compartidas por las islas del panel. Usan las clases de ui.css (sin otro sistema de estilos).
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { t } from '../../../platform/i18n.ts';
import { Icon } from '../ui/Icon.tsx';
import { type ApiResult, failedToast, savedToast } from './api.ts';
import { demoDelay, demoSaved } from './toast.ts';

type FieldProps = {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  count?: { value: number; max: number };
  children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode;
};

/** Campo con etiqueta, ayuda, contador y error conectados por aria-describedby. */
export function Field({ label, hint, error, optional, count, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-err` : undefined;
  const countId = count ? `${id}-count` : undefined;
  const describedBy = [hintId, errId, countId].filter(Boolean).join(' ') || undefined;
  return (
    <div className="field">
      <label className="field__label" htmlFor={id}>
        {label}
        {optional && <span className="muted"> ({t('panel.common.optional')})</span>}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {(hint || count) && (
        <div className="row" style={{ justifyContent: 'space-between', ['--row-gap' as string]: 'var(--space-2)' }}>
          {hint ? (
            <span className="field__hint" id={hintId}>
              {hint}
            </span>
          ) : (
            <span />
          )}
          {count && (
            <span className="pn-counter" id={countId} data-over={count.value > count.max}>
              {count.value}/{count.max}
            </span>
          )}
        </div>
      )}
      {error && (
        <span className="field__error" id={errId}>
          <Icon name="alert" size={14} />
          {error}
        </span>
      )}
    </div>
  );
}

/** Interruptor accesible (checkbox con role=switch). */
export function Switch({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <label className="switch" htmlFor={id}>
        <span className="stack" style={{ ['--stack-gap' as string]: '2px' }}>
          <span style={{ fontWeight: 600 }}>{label}</span>
          {hint && (
            <span className="field__hint" id={`${id}-hint`}>
              {hint}
            </span>
          )}
        </span>
        <input
          id={id}
          type="checkbox"
          role="switch"
          aria-checked={checked}
          checked={checked}
          disabled={disabled}
          aria-describedby={hint ? `${id}-hint` : undefined}
          onChange={(e) => onChange(e.currentTarget.checked)}
        />
      </label>
    </div>
  );
}

/** Estado de guardado de la maqueta: muestra "Guardando…" y luego el toast. Nunca hace fetch. */
export function useDemoSave() {
  const [saving, setSaving] = useState(false);
  const save = async (message?: string) => {
    setSaving(true);
    await demoDelay();
    setSaving(false);
    demoSaved(message);
  };
  return { saving, save };
}

/**
 * Guardado del panel. Con `live` llama a la API y avisa del resultado real; sin `live` (maqueta)
 * se comporta como useDemoSave y la función no se ejecuta. Devuelve si se guardó.
 */
export function useSaver(live: boolean) {
  const [saving, setSaving] = useState(false);
  async function run(fn: () => Promise<ApiResult<unknown>>, message?: string): Promise<boolean> {
    setSaving(true);
    try {
      if (!live) {
        await demoDelay();
        demoSaved(message);
        return true;
      }
      const r = await fn();
      if (r.ok) savedToast(message);
      else if (r.status !== 401) failedToast(r);
      return r.ok;
    } finally {
      setSaving(false);
    }
  }
  return { saving, run };
}

/** Barra fija de guardado con indicador de cambios pendientes. */
export function SaveBar({ dirty, saving, onReset, disabled = false }: { dirty: boolean; saving: boolean; onReset?: () => void; disabled?: boolean }) {
  return (
    <div className="pn-actions">
      <span className="muted" aria-live="polite">
        {dirty ? t('panel.common.unsaved') : t('panel.common.noChanges')}
      </span>
      {onReset && dirty && (
        <button type="button" className="btn btn--ghost" onClick={onReset}>
          {t('common.actions.cancel')}
        </button>
      )}
      <button type="submit" className="btn btn--primary" aria-busy={saving || undefined} disabled={saving || !dirty || disabled}>
        {saving ? t('common.actions.saving') : t('common.actions.save')}
      </button>
    </div>
  );
}

/** <dialog> nativo controlado por React (foco atrapado y Escape los da el navegador). */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Clic en el fondo = cerrar (atajo de ratón; con teclado, Escape ya cierra el <dialog> nativo).
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    const onBackdrop = (e: MouseEvent) => {
      if (e.target === d) onClose();
    };
    d.addEventListener('click', onBackdrop);
    return () => d.removeEventListener('click', onBackdrop);
  }, [onClose]);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId} onClose={onClose}>
      <div className="dialog__head">
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="btn btn--ghost btn--icon"
          onClick={onClose}
          aria-label={t('common.a11y.close')}
        >
          <Icon name="x" />
        </button>
      </div>
      <div className="dialog__body">{children}</div>
    </dialog>
  );
}

/** Aviso a lectores de pantalla para acciones sin cambio de foco (reordenar, ocultar). */
export function useAnnouncer() {
  const [msg, setMsg] = useState('');
  const node = (
    <div className="sr-only" aria-live="assertive" aria-atomic="true">
      {msg}
    </div>
  );
  const announce = (m: string) => {
    setMsg('');
    setTimeout(() => setMsg(m), 50);
  };
  return { announce, node };
}
