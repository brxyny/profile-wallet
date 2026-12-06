// Admin · Suspender o restaurar perfiles (ADR-0015). La suspensión purga la CDN y revoca pases vía outbox.
import { useState } from 'react';
import type { ModeratedProfile } from '../../../demo/admin.ts';
import { formatDate, t } from '../../../platform/i18n.ts';
import { demoSaved } from '../panel/toast.ts';
import { Dialog, Field } from '../panel/ui.tsx';
import { Icon } from '../ui/Icon.tsx';

export default function ProfilesModeration({ initial }: { initial: ModeratedProfile[] }) {
  const [items, setItems] = useState(initial);
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<ModeratedProfile | null>(null);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const q = query.trim().toLowerCase();
  const list = items.filter((p) => !q || p.slug.includes(q) || p.displayName.toLowerCase().includes(q));
  const suspending = target?.status !== 'suspended';

  const apply = () => {
    setSubmitted(true);
    if (!target || !note.trim()) return;
    const status = suspending ? 'suspended' : 'published';
    setItems((cur) => cur.map((p) => (p.id === target.id ? { ...p, status } : p)));
    demoSaved(t(suspending ? 'admin.profiles.suspended' : 'admin.profiles.restored', { slug: target.slug }));
    setTarget(null);
    setNote('');
    setSubmitted(false);
  };

  return (
    <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-5)' }}>
      <Field label={t('admin.profiles.search')}>
        {({ id }) => (
          <input
            id={id}
            className="input"
            type="search"
            autoComplete="off"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        )}
      </Field>
      <p className="sr-only" aria-live="polite">
        {t('admin.profiles.results', { count: list.length })}
      </p>
      {list.length === 0 ? (
        <p className="empty">{t('admin.profiles.noResults')}</p>
      ) : (
        <ul className="pn-list">
          {list.map((p) => (
            <li key={p.id}>
              <div className="pn-row">
                <div className="pn-row__main">
                  <span className="pn-row__title">
                    {p.displayName} <code className="small muted">/{p.slug}</code>
                  </span>
                  <span className="pn-row__sub">
                    {t('admin.profiles.meta', { date: formatDate(new Date(p.createdAt)), count: p.reports })}
                  </span>
                </div>
                <span
                  className={`badge ${p.status === 'suspended' ? 'badge--danger' : p.status === 'draft' ? 'badge--warning' : 'badge--success'}`}
                >
                  {t(`common.status.${p.status}`)}
                </span>
                <div className="pn-row__actions">
                  <button
                    type="button"
                    className={p.status === 'suspended' ? 'btn btn--sm' : 'btn btn--sm btn--danger'}
                    onClick={() => setTarget(p)}
                  >
                    <Icon name={p.status === 'suspended' ? 'refresh' : 'lock'} />
                    {p.status === 'suspended' ? t('admin.profiles.restore') : t('admin.profiles.suspend')}
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={target !== null}
        onClose={() => setTarget(null)}
        title={suspending ? t('admin.profiles.suspendTitle') : t('admin.profiles.restoreTitle')}
      >
        {target && (
          <>
            <p>{t(suspending ? 'admin.profiles.suspendBody' : 'admin.profiles.restoreBody', { slug: target.slug })}</p>
            <Field
              label={t('admin.reports.fields.note')}
              hint={t('admin.reports.noteHint')}
              error={submitted && !note.trim() ? t('common.errors.required') : null}
            >
              {({ id, describedBy, invalid }) => (
                <textarea
                  id={id}
                  className="textarea"
                  rows={3}
                  maxLength={500}
                  value={note}
                  aria-invalid={invalid}
                  aria-describedby={describedBy}
                  onChange={(e) => setNote(e.currentTarget.value)}
                />
              )}
            </Field>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setTarget(null)}>
                {t('common.actions.cancel')}
              </button>
              <button type="button" className={suspending ? 'btn btn--danger' : 'btn btn--primary'} onClick={apply}>
                {suspending ? t('admin.profiles.suspend') : t('admin.profiles.restore')}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
