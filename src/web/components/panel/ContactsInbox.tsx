// Panel · Contactos recibidos (HU-11, F3, ADR-0017): bandeja, detalle, exportar vCard/CSV y borrar.
// Maqueta: los cambios viven en memoria; exportar genera el archivo en el navegador.
import { useState } from 'react';
import type { ContactStatus, Contact } from '../../../modules/contacts/types.ts';
import { formatDate, formatPhone, formatRelative, t } from '../../../platform/i18n.ts';
import { Icon } from '../ui/Icon.tsx';
import { contactsCsv, contactVCard } from './contacts-export.ts';
import { demoSaved, downloadBlob, toast } from './toast.ts';
import { Dialog, useAnnouncer } from './ui.tsx';

type Filter = 'all' | 'new' | 'archived';
const FILTERS: Filter[] = ['all', 'new', 'archived'];

export default function ContactsInbox({ initial, accepting, live = false }: { initial: Contact[]; accepting: boolean; live?: boolean }) {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { announce, node: liveNode } = useAnnouncer();

  const visible = items.filter((c) =>
    filter === 'all' ? c.status !== 'archived' : filter === 'new' ? c.status === 'new' : c.status === 'archived',
  );
  const count = (f: Filter) =>
    items.filter((c) =>
      f === 'all' ? c.status !== 'archived' : f === 'new' ? c.status === 'new' : c.status === 'archived',
    ).length;
  const open = items.find((c) => c.id === openId) ?? null;
  const toDelete = items.find((c) => c.id === confirmId) ?? null;

  const update = async (id: string, patch: { status?: ContactStatus; privateNote?: string | null }) => {
    if (live) {
      const r = await fetch(`/api/v1/contacts/${id}`, { method: 'PATCH', headers: {'content-type':'application/json'}, body: JSON.stringify(patch) });
      if (!r.ok) throw new Error('save');
      const saved = await r.json() as Contact;
      setItems((cur) => cur.map((c) => c.id === id ? saved : c));
    } else setItems((cur) => cur.map((c) => c.id === id ? { ...c, ...patch } : c));
  };
  const saved = (message: string) => live ? toast({ message }) : demoSaved(message);
  const failed = () => toast({ message: t('common.errors.sendFailed'), tone: 'danger' });

  const openContact = (c: Contact) => {
    setNote(c.privateNote ?? '');
    setOpenId(c.id);
    if (c.status === 'new') {
      setBusy(true);
      void update(c.id, { status: 'read' }).catch(failed).finally(() => setBusy(false));
    }
  };

  const archive = async (c: Contact) => {
    const next = c.status === 'archived' ? 'read' : 'archived';
    setBusy(true);
    try { await update(c.id, { status: next }); setOpenId(null);
      saved(t(next === 'archived' ? 'panel.contactos.archived' : 'panel.contactos.unarchived', { name: c.name })); }
    catch { failed(); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!toDelete) return;
    setBusy(true);
    try {
    if (live) {
      const r = await fetch(`/api/v1/contacts/${toDelete.id}`, { method: 'DELETE' });
      if (!r.ok) throw new Error('delete');
    }
    setItems((cur) => cur.filter((c) => c.id !== toDelete.id));
    announce(t('panel.contactos.deleted', { name: toDelete.name }));
    setConfirmId(null);
    setOpenId(null);
    saved(t('panel.contactos.deleted', { name: toDelete.name }));
    } catch { failed(); } finally { setBusy(false); }
  };

  const saveNote = async (c: Contact) => {
    setBusy(true);
    try { await update(c.id, { privateNote: note.trim() || null }); saved(t('panel.common.saved')); }
    catch { failed(); } finally { setBusy(false); }
  };

  const fileBase = `contactos-${new Date().toISOString().slice(0, 10)}`;
  const exportAll = (format: 'vcf' | 'csv') => {
    const list = items;
    if (list.length === 0) return;
    if (format === 'vcf') {
      downloadBlob(new Blob([list.map(contactVCard).join('')], { type: 'text/vcard' }), `${fileBase}.vcf`);
    } else {
      const headers = ['name', 'email', 'phone', 'organization', 'headline', 'message', 'verified', 'receivedAt'].map(
        (h) => t(`panel.contactos.csv.${h}`),
      );
      downloadBlob(new Blob([contactsCsv(list, headers)], { type: 'text/csv;charset=utf-8' }), `${fileBase}.csv`);
    }
    toast({ message: t('panel.contactos.exported', { count: list.length }), note: t('panel.contactos.exportNote') });
  };

  const downloadOne = (c: Contact) => {
    downloadBlob(new Blob([contactVCard(c)], { type: 'text/vcard' }), `${c.name.replace(/[^\p{L}\p{N}]+/gu, '-')}.vcf`);
  };

  return (
    <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-5)' }}>
      {liveNode}
      {!accepting && (
        <div className="alert alert--warning">
          <Icon name="info" />
          <div>
            <strong>{t('panel.contactos.closedTitle')}</strong>
            {t('panel.contactos.closedBody')} <a href="/panel/cuenta#contactos">{t('panel.contactos.closedLink')}</a>
          </div>
        </div>
      )}

      <div className="row" style={{ justifyContent: 'space-between' }}>
        <fieldset className="pn-seg">
          <legend className="sr-only">{t('panel.contactos.filterLabel')}</legend>
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {t(`panel.contactos.filters.${f}`)}
              <span className="badge badge--plain">{count(f)}</span>
            </button>
          ))}
        </fieldset>
        <div className="row" style={{ ['--row-gap' as string]: 'var(--space-2)' }}>
          <button type="button" className="btn btn--sm" onClick={() => exportAll('vcf')} disabled={items.length === 0}>
            <Icon name="download" />
            {t('panel.contactos.exportVcf')}
          </button>
          <button type="button" className="btn btn--sm" onClick={() => exportAll('csv')} disabled={items.length === 0}>
            <Icon name="download" />
            {t('panel.contactos.exportCsv')}
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty">
          <Icon name="inbox" />
          <h3>{t('panel.contactos.emptyTitle')}</h3>
          <p>{t('panel.contactos.emptyBody')}</p>
          <a className="btn btn--primary" href="/panel/compartir">
            <Icon name="qr" />
            {t('panel.resumen.status.share')}
          </a>
        </div>
      ) : visible.length === 0 ? (
        <p className="empty">{t(`panel.contactos.emptyFilter.${filter}`)}</p>
      ) : (
        <ul className="pn-list ct-list">
          {visible.map((c) => (
            <li key={c.id} data-new={c.status === 'new' || undefined}>
              <button type="button" className="pn-row ct-row" onClick={() => openContact(c)}>
                <span className="ct-avatar" aria-hidden="true">
                  {c.name.trim()[0]?.toUpperCase()}
                </span>
                <span className="pn-row__main">
                  <span className="pn-row__title">
                    {c.status === 'new' && <span className="sr-only">{t('panel.contactos.newSr')} </span>}
                    {c.name}
                  </span>
                  <span className="pn-row__sub">
                    {[c.headline, c.organization].filter(Boolean).join(' · ') ||
                      c.email ||
                      (c.phoneE164 && formatPhone(c.phoneE164))}
                  </span>
                </span>
                <span className="ct-meta">
                  {c.status === 'new' && <span className="badge badge--info">{t('panel.contactos.badges.new')}</span>}
                  {c.verified && !c.senderDeleted && (
                    <span className="badge badge--success">{t('panel.contactos.badges.verified')}</span>
                  )}
                  {c.senderDeleted && <span className="badge">{t('panel.contactos.badges.deletedAccount')}</span>}
                  <time className="small muted" dateTime={c.receivedAt}>
                    {formatRelative(new Date(c.receivedAt))}
                  </time>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="small muted">{t('panel.contactos.outsideNote')}</p>

      <Dialog open={open !== null} onClose={() => setOpenId(null)} title={open?.name ?? ''}>
        {open && (
          <>
            <div className="row" style={{ ['--row-gap' as string]: 'var(--space-2)' }}>
              {open.verified && !open.senderDeleted && (
                <span className="badge badge--success">{t('panel.contactos.badges.verified')}</span>
              )}
              {open.senderDeleted && <span className="badge">{t('panel.contactos.badges.deletedAccount')}</span>}
            </div>
            <dl className="pn-kv">
              {open.headline && (
                <>
                  <dt>{t('panel.contactos.fields.headline')}</dt>
                  <dd>{open.headline}</dd>
                </>
              )}
              {open.organization && (
                <>
                  <dt>{t('panel.contactos.fields.organization')}</dt>
                  <dd>{open.organization}</dd>
                </>
              )}
              {open.email && (
                <>
                  <dt>{t('panel.contactos.fields.email')}</dt>
                  <dd>
                    <a href={`mailto:${open.email}`}>{open.email}</a>
                  </dd>
                </>
              )}
              {open.phoneE164 && (
                <>
                  <dt>{t('panel.contactos.fields.phone')}</dt>
                  <dd>
                    <a href={`tel:${open.phoneE164}`}>{formatPhone(open.phoneE164)}</a>
                  </dd>
                </>
              )}
              <dt>{t('panel.contactos.fields.received')}</dt>
              <dd>{formatDate(new Date(open.receivedAt))}</dd>
            </dl>
            {open.message && (
              <blockquote className="ct-msg">
                <p className="eyebrow">{t('panel.contactos.fields.message')}</p>
                <p>{open.message}</p>
              </blockquote>
            )}
            <label className="field">
              <span className="field__label">{t('panel.contactos.privateNote')}</span>
              <textarea className="textarea" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>
            <button type="button" className="btn btn--sm" disabled={busy || note.trim() === (open.privateNote ?? '')} onClick={() => saveNote(open)}>{t('panel.contactos.saveNote')}</button>
            <p className="small muted">
              {open.verified
                ? t('panel.contactos.verifiedHint')
                : open.senderDeleted
                  ? t('panel.contactos.deletedHint')
                  : t('panel.contactos.unverifiedHint')}
            </p>
            <div className="row">
              <button type="button" className="btn btn--primary" onClick={() => downloadOne(open)}>
                <Icon name="contact-save" />
                {t('panel.contactos.saveVcard')}
              </button>
              <button type="button" className="btn" disabled={busy} onClick={() => archive(open)}>
                <Icon name="inbox" />
                {open.status === 'archived' ? t('panel.contactos.unarchive') : t('panel.contactos.archive')}
              </button>
              <button type="button" className="btn btn--danger" disabled={busy} onClick={() => setConfirmId(open.id)}>
                <Icon name="trash" />
                {t('common.actions.delete')}
              </button>
            </div>
          </>
        )}
      </Dialog>

      <Dialog open={toDelete !== null} onClose={() => setConfirmId(null)} title={t('panel.contactos.deleteTitle')}>
        <p>{t('panel.contactos.deleteBody', { name: toDelete?.name ?? '' })}</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn" onClick={() => setConfirmId(null)}>
            {t('common.actions.cancel')}
          </button>
          <button type="button" className="btn btn--danger" disabled={busy} onClick={remove}>
            {t('panel.contactos.deleteConfirm')}
          </button>
        </div>
      </Dialog>
    </div>
  );
}
