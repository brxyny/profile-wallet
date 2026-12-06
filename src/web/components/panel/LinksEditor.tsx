// Panel · Enlaces (CA-05, CA-14). Agregar, editar, ocultar, borrar y reordenar
// con teclado (flechas sobre el asa), con botones y arrastrando (puntero o táctil).
// Con sesión real cada cambio se guarda en /api/v1/profile/links; en la maqueta solo muestra el toast.
import { type KeyboardEvent, type PointerEvent as RPointerEvent, type SubmitEvent, useRef, useState } from 'react';
import { LINK_KINDS, type LinkKind, type Platform } from '../../../modules/profiles/catalog.ts';
import { t } from '../../../platform/i18n.ts';
import { displayHost } from '../../lib/format.ts';
import { linkIcon } from '../icons.ts';
import { Icon } from '../ui/Icon.tsx';
import { PlatformPicker, platformLabel } from '../ui/PlatformPicker.tsx';
import { type ApiResult, api, errorMessage, failedToast, savedToast } from './api.ts';
import { demoSaved } from './toast.ts';
import { Dialog, Field, useAnnouncer } from './ui.tsx';
import { checkLinkUrl, LIMITS, normalizeUrlInput } from './validate.ts';

export type EditableLink = {
  id: string;
  kind: LinkKind;
  platform: Platform | null;
  label: string;
  description: string | null;
  url: string;
  visible: boolean;
};

type Draft = { kind: LinkKind; platform: Platform | ''; label: string; description: string; url: string };
const EMPTY: Draft = { kind: 'link', platform: '', label: '', description: '', url: '' };
const WITH_DESCRIPTION: LinkKind[] = ['project', 'portfolio'];

const LINKS_URL = '/api/v1/profile/links';

export default function LinksEditor({ initial, live = false }: { initial: EditableLink[]; live?: boolean }) {
  const [links, setLinksState] = useState(initial);
  // Copia síncrona para encadenar movimientos rápidos (arrastre) y enviar el orden final.
  const latest = useRef(initial);
  const setLinks = (next: EditableLink[] | ((cur: EditableLink[]) => EditableLink[])) => {
    latest.current = typeof next === 'function' ? next(latest.current) : next;
    setLinksState(latest.current);
  };
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [submitted, setSubmitted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<EditableLink | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const handles = useRef(new Map<string, HTMLButtonElement>());
  const { announce, node: liveNode } = useAnnouncer();

  const full = links.length >= LIMITS.linksPerProfile;
  const saved = () =>
    live ? savedToast(t('panel.common.savedPropagation')) : demoSaved(t('panel.common.savedPropagation'));

  /** Si la API rechaza un cambio, se vuelve a lo que hay en el servidor. */
  const resync = async () => {
    const r = await api<EditableLink[]>('GET', LINKS_URL);
    if (r.ok && Array.isArray(r.data)) setLinks(r.data);
  };

  /** Ejecuta una mutación contra la API (o nada en la maqueta) y avisa del resultado. */
  async function persist(fn: () => Promise<ApiResult<unknown>>): Promise<ApiResult<unknown> | null> {
    if (!live) {
      saved();
      return null;
    }
    setBusy(true);
    const r = await fn();
    setBusy(false);
    if (r.ok) saved();
    else if (r.status !== 401) {
      failedToast(r);
      await resync();
    }
    return r;
  }

  const saveOrder = () => persist(() => api('PUT', `${LINKS_URL}/order`, { ids: latest.current.map((l) => l.id) }));

  // ── Reordenar ──
  const move = (id: string, to: number, opts: { save?: boolean } = {}) => {
    const cur = latest.current;
    const from = cur.findIndex((l) => l.id === id);
    const target = Math.max(0, Math.min(cur.length - 1, to));
    if (from < 0 || from === target) return;
    const next = [...cur];
    const [item] = next.splice(from, 1);
    next.splice(target, 0, item!);
    setLinks(next);
    announce(t('panel.enlaces.moved', { label: item!.label, pos: target + 1, total: cur.length }));
    if (opts.save !== false) void saveOrder();
  };

  const onHandleKey = (ev: KeyboardEvent, id: string, index: number) => {
    const map: Record<string, number> = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: links.length - 1 };
    if (!(ev.key in map)) return;
    ev.preventDefault();
    move(id, map[ev.key]!);
    requestAnimationFrame(() => handles.current.get(id)?.focus());
  };

  const onPointerDown = (ev: RPointerEvent<HTMLButtonElement>, id: string) => {
    if (ev.button !== 0) return;
    ev.currentTarget.setPointerCapture(ev.pointerId);
    dragStart.current = latest.current.map((l) => l.id).join();
    setDragId(id);
  };
  const onPointerMove = (ev: RPointerEvent<HTMLButtonElement>, id: string) => {
    if (dragId !== id) return;
    const y = ev.clientY;
    // Índice de inserción: primera fila cuyo punto medio queda por debajo del puntero.
    let insert = links.length;
    for (const [i, l] of links.entries()) {
      const r = rows.current.get(l.id)?.getBoundingClientRect();
      if (r && y < r.top + r.height / 2) {
        insert = i;
        break;
      }
    }
    const from = links.findIndex((l) => l.id === id);
    const to = insert > from ? insert - 1 : insert;
    if (to !== from) move(id, to, { save: false });
  };
  const dragStart = useRef('');
  const onPointerUp = (id: string) => {
    if (dragId !== id) return;
    setDragId(null);
    // Solo se guarda si el orden cambió de verdad.
    if (latest.current.map((l) => l.id).join() !== dragStart.current) void saveOrder();
  };

  // ── Crear / editar ──
  const openNew = () => {
    setDraft(EMPTY);
    setSubmitted(false);
    setServerError(null);
    setEditing('new');
  };
  const openEdit = (l: EditableLink) => {
    setDraft({
      kind: l.kind,
      platform: l.platform ?? '',
      label: l.label,
      description: l.description ?? '',
      url: l.url,
    });
    setSubmitted(false);
    setServerError(null);
    setEditing(l.id);
  };
  const urlErr = checkLinkUrl(draft.url);
  const labelErr = !draft.label.trim()
    ? t('common.errors.required')
    : draft.label.length > LIMITS.linkLabel
      ? t('common.errors.tooLong', { max: LIMITS.linkLabel })
      : null;
  const descErr =
    draft.description.length > LIMITS.linkDescription
      ? t('common.errors.tooLong', { max: LIMITS.linkDescription })
      : null;

  const submit = async (ev: SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    setSubmitted(true);
    setServerError(null);
    if (urlErr || labelErr || descErr) {
      const first = labelErr ? 'label' : urlErr ? 'url' : 'description';
      ev.currentTarget.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const value = {
      kind: draft.kind,
      platform: draft.platform || null,
      label: draft.label.trim(),
      url: draft.url.trim(),
      description: WITH_DESCRIPTION.includes(draft.kind) && draft.description.trim() ? draft.description.trim() : null,
    };
    if (!live) {
      if (editing === 'new') setLinks((cur) => [...cur, { id: `new-${Date.now()}`, visible: true, ...value }]);
      else setLinks((cur) => cur.map((l) => (l.id === editing ? { ...l, ...value } : l)));
      setEditing(null);
      saved();
      return;
    }
    // Con la API, el diálogo sigue abierto si el servidor rechaza (p. ej. dominio bloqueado).
    setBusy(true);
    const r =
      editing === 'new'
        ? await api<EditableLink>('POST', LINKS_URL, value)
        : await api<EditableLink>('PATCH', `${LINKS_URL}/${editing}`, value);
    setBusy(false);
    if (!r.ok) {
      if (r.status !== 401) setServerError(errorMessage(r));
      return;
    }
    if (editing === 'new') setLinks((cur) => [...cur, r.data]);
    else setLinks((cur) => cur.map((l) => (l.id === editing ? r.data : l)));
    setEditing(null);
    saved();
  };

  const toggleVisible = async (l: EditableLink) => {
    setLinks((cur) => cur.map((x) => (x.id === l.id ? { ...x, visible: !x.visible } : x)));
    announce(t(l.visible ? 'panel.enlaces.hiddenNow' : 'panel.enlaces.shownNow', { label: l.label }));
    await persist(() => api('PATCH', `${LINKS_URL}/${l.id}`, { visible: !l.visible }));
  };

  const remove = async () => {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setLinks((cur) => cur.filter((l) => l.id !== target.id));
    announce(t('panel.enlaces.deleted', { label: target.label }));
    setConfirmDelete(null);
    await persist(() => api('DELETE', `${LINKS_URL}/${target.id}`));
  };

  return (
    <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-5)' }}>
      {liveNode}
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <p className="small muted" id="links-help">
          {t('panel.enlaces.help')}
        </p>
        <button type="button" className="btn btn--primary" onClick={openNew} disabled={full}>
          <Icon name="plus" />
          {t('panel.enlaces.add')}
        </button>
      </div>
      {full && (
        <p className="alert alert--warning" role="status">
          <Icon name="info" />
          <span>{t('panel.enlaces.full', { max: LIMITS.linksPerProfile })}</span>
        </p>
      )}

      {links.length === 0 ? (
        <div className="empty">
          <Icon name="link" />
          <h3>{t('panel.enlaces.emptyTitle')}</h3>
          <p>{t('panel.enlaces.emptyBody')}</p>
          <button type="button" className="btn btn--primary" onClick={openNew}>
            <Icon name="plus" />
            {t('panel.enlaces.addFirst')}
          </button>
        </div>
      ) : (
        <ol className="pn-list lk-list" aria-describedby="links-help">
          {links.map((l, i) => (
            <li
              key={l.id}
              ref={(el) => {
                if (el) rows.current.set(l.id, el);
                else rows.current.delete(l.id);
              }}
              data-dragging={dragId === l.id || undefined}
              data-hidden={!l.visible || undefined}
            >
              <div className="pn-row">
                <button
                  type="button"
                  className="btn btn--ghost btn--icon lk-handle"
                  ref={(el) => {
                    if (el) handles.current.set(l.id, el);
                    else handles.current.delete(l.id);
                  }}
                  aria-label={t('panel.enlaces.handle', { label: l.label, pos: i + 1, total: links.length })}
                  aria-describedby="links-help"
                  onKeyDown={(e) => onHandleKey(e, l.id, i)}
                  onPointerDown={(e) => onPointerDown(e, l.id)}
                  onPointerMove={(e) => onPointerMove(e, l.id)}
                  onPointerUp={() => onPointerUp(l.id)}
                  onPointerCancel={() => onPointerUp(l.id)}
                >
                  <Icon name="grip" />
                </button>
                <span className="lk-icon" aria-hidden="true">
                  <Icon name={linkIcon(l.kind, l.platform, l.url)} />
                </span>
                <div className="pn-row__main">
                  <span className="pn-row__title">
                    {l.label}
                    {!l.visible && (
                      <span className="badge" style={{ marginLeft: 'var(--space-2)' }}>
                        {t('panel.enlaces.hiddenBadge')}
                      </span>
                    )}
                  </span>
                  <span className="pn-row__sub">
                    {t(`panel.enlaces.kinds.${l.kind}`)} · {displayHost(l.url)}
                  </span>
                </div>
                <div className="pn-row__actions">
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-label={t('panel.enlaces.moveUp', { label: l.label })}
                    disabled={i === 0}
                    onClick={() => move(l.id, i - 1)}
                  >
                    <Icon name="chevron-up" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-label={t('panel.enlaces.moveDown', { label: l.label })}
                    disabled={i === links.length - 1}
                    onClick={() => move(l.id, i + 1)}
                  >
                    <Icon name="chevron-down" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-pressed={!l.visible}
                    aria-label={t('panel.enlaces.hide', { label: l.label })}
                    onClick={() => toggleVisible(l)}
                  >
                    <Icon name={l.visible ? 'eye' : 'eye-off'} />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-label={t('panel.enlaces.edit', { label: l.label })}
                    onClick={() => openEdit(l)}
                  >
                    <Icon name="pencil" />
                  </button>
                  <button
                    type="button"
                    className="btn btn--ghost btn--icon btn--sm"
                    aria-label={t('panel.enlaces.delete', { label: l.label })}
                    onClick={() => setConfirmDelete(l)}
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      <p className="small muted">{t('panel.enlaces.contactNote')}</p>

      <Dialog
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing === 'new' ? t('panel.enlaces.newTitle') : t('panel.enlaces.editTitle')}
      >
        <form className="stack" onSubmit={submit} noValidate>
          <div className="stack">
            <Field label={t('panel.enlaces.fields.kind')}>
              {({ id }) => (
                <select
                  id={id}
                  className="select"
                  value={draft.kind}
                  onChange={(e) => setDraft({ ...draft, kind: e.currentTarget.value as LinkKind })}
                >
                  {LINK_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {t(`panel.enlaces.kinds.${k}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <div className="field">
              <span className="field__label">
                {t('panel.enlaces.fields.platform')} <span className="muted">({t('panel.common.optional')})</span>
              </span>
              <PlatformPicker
                label={t('panel.enlaces.fields.platform')}
                value={draft.platform}
                url={draft.url}
                onChange={(platform) =>
                  setDraft((current) => ({
                    ...current,
                    platform,
                    label: !current.label.trim() && platform ? platformLabel(platform) : current.label,
                  }))
                }
              />
            </div>
          </div>
          <Field
            label={t('panel.enlaces.fields.label')}
            error={submitted ? labelErr : null}
            count={{ value: draft.label.length, max: LIMITS.linkLabel }}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                name="label"
                className="input"
                value={draft.label}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => setDraft({ ...draft, label: e.currentTarget.value })}
              />
            )}
          </Field>
          <Field
            label={t('panel.enlaces.fields.url')}
            hint={t('panel.enlaces.hints.url')}
            error={submitted && urlErr ? t(`panel.enlaces.urlErrors.${urlErr}`) : null}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                name="url"
                className="input"
                type="url"
                inputMode="url"
                autoCapitalize="off"
                spellCheck={false}
                placeholder={t('panel.enlaces.placeholders.url')}
                value={draft.url}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => setDraft({ ...draft, url: e.currentTarget.value })}
                onBlur={(e) => setDraft({ ...draft, url: normalizeUrlInput(e.currentTarget.value) })}
              />
            )}
          </Field>
          {WITH_DESCRIPTION.includes(draft.kind) && (
            <Field
              label={t('panel.enlaces.fields.description')}
              optional
              error={submitted ? descErr : null}
              count={{ value: draft.description.length, max: LIMITS.linkDescription }}
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  name="description"
                  className="textarea"
                  rows={2}
                  value={draft.description}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => setDraft({ ...draft, description: e.currentTarget.value })}
                />
              )}
            </Field>
          )}
          {serverError && (
            <p className="alert alert--danger" role="alert">
              <Icon name="alert" />
              <span>{serverError}</span>
            </p>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              {t('common.actions.cancel')}
            </button>
            <button type="submit" className="btn btn--primary" aria-busy={busy || undefined} disabled={busy}>
              {editing === 'new' ? t('panel.enlaces.addSubmit') : t('common.actions.save')}
            </button>
          </div>
        </form>
      </Dialog>

      <Dialog
        open={confirmDelete !== null}
        onClose={() => setConfirmDelete(null)}
        title={t('panel.enlaces.deleteTitle')}
      >
        <p>{t('panel.enlaces.deleteBody', { label: confirmDelete?.label ?? '' })}</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={() => setConfirmDelete(null)}>
            {t('common.actions.cancel')}
          </button>
          <button type="button" className="btn btn--danger" onClick={remove}>
            <Icon name="trash" />
            {t('common.actions.delete')}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
