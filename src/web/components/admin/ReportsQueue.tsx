// Admin · Cola de reportes (HU-18, F7, CA-15). Descartar o suspender con nota obligatoria.
// Prioridad: suplantación o fraude sobre perfiles con pase Wallet activo (06-wallet §5).
import { useState } from 'react';
import type { DemoReport, ReportStatus } from '../../../demo/admin.ts';
import { formatRelative, t } from '../../../platform/i18n.ts';
import { demoSaved } from '../panel/toast.ts';
import { Dialog, Field } from '../panel/ui.tsx';
import { Icon } from '../ui/Icon.tsx';

const FILTERS: ReportStatus[] = ['open', 'actioned', 'dismissed'];
const urgent = (r: DemoReport) => r.status === 'open' && (r.reason === 'impersonation' || r.reason === 'fraud');

export default function ReportsQueue({ initial }: { initial: DemoReport[] }) {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<ReportStatus>('open');
  const [action, setAction] = useState<{ report: DemoReport; kind: 'dismiss' | 'suspend' } | null>(null);
  const [note, setNote] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const list = items
    .filter((r) => r.status === filter)
    .sort(
      (a, b) =>
        Number(urgent(b) && b.hasActivePass) - Number(urgent(a) && a.hasActivePass) ||
        b.createdAt.localeCompare(a.createdAt),
    );

  const resolve = () => {
    setSubmitted(true);
    if (!action || !note.trim()) return;
    const status: ReportStatus = action.kind === 'suspend' ? 'actioned' : 'dismissed';
    setItems((cur) => cur.map((r) => (r.id === action.report.id ? { ...r, status, resolutionNote: note.trim() } : r)));
    demoSaved(
      t(action.kind === 'suspend' ? 'admin.reports.suspended' : 'admin.reports.dismissed', {
        slug: action.report.slugSnapshot,
      }),
    );
    setAction(null);
    setNote('');
    setSubmitted(false);
  };

  return (
    <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-5)' }}>
      <fieldset className="pn-seg">
        <legend className="sr-only">{t('admin.reports.filterLabel')}</legend>
        {FILTERS.map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {t(`admin.reports.status.${f}`)}
            <span className="badge badge--plain">{items.filter((r) => r.status === f).length}</span>
          </button>
        ))}
      </fieldset>

      {list.length === 0 ? (
        <div className="empty">
          <Icon name="check-circle" />
          <h3>{t(`admin.reports.empty.${filter}`)}</h3>
          {filter === 'open' && <p>{t('admin.reports.emptyBody')}</p>}
        </div>
      ) : (
        <ul className="pn-grid" style={{ listStyle: 'none', padding: 0 }}>
          {list.map((r) => (
            <li key={r.id} className="card stack" style={{ ['--stack-gap' as string]: 'var(--space-3)' }}>
              <div className="pn-card-head">
                <h3 style={{ fontSize: 'var(--text-lg)' }}>{t(`profile.report.reasons.${r.reason}`)}</h3>
                <div className="row" style={{ ['--row-gap' as string]: 'var(--space-2)' }}>
                  {urgent(r) && r.hasActivePass && (
                    <span className="badge badge--danger">{t('admin.reports.priority')}</span>
                  )}
                  {r.hasActivePass && <span className="badge badge--info">{t('admin.reports.activePass')}</span>}
                  <time className="small muted" dateTime={r.createdAt}>
                    {formatRelative(new Date(r.createdAt))}
                  </time>
                </div>
              </div>
              <dl className="pn-kv">
                <dt>{t('admin.reports.fields.profile')}</dt>
                <dd>
                  {r.displayName} · <code>/{r.slugSnapshot}</code>
                </dd>
                {r.details && (
                  <>
                    <dt>{t('admin.reports.fields.details')}</dt>
                    <dd>{r.details}</dd>
                  </>
                )}
                <dt>{t('admin.reports.fields.reporter')}</dt>
                <dd>{r.reporterEmail ?? t('admin.reports.anonymous')}</dd>
                {r.resolutionNote && (
                  <>
                    <dt>{t('admin.reports.fields.note')}</dt>
                    <dd>{r.resolutionNote}</dd>
                  </>
                )}
              </dl>
              {r.status === 'open' && (
                <div className="row">
                  <a className="btn btn--sm btn--ghost" href={`/${r.slugSnapshot}`} target="_blank" rel="noopener">
                    <Icon name="external" />
                    {t('admin.reports.view')}
                  </a>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => setAction({ report: r, kind: 'dismiss' })}
                  >
                    {t('admin.reports.dismiss')}
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm btn--danger"
                    onClick={() => setAction({ report: r, kind: 'suspend' })}
                  >
                    {t('admin.reports.suspend')}
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <Dialog
        open={action !== null}
        onClose={() => setAction(null)}
        title={action?.kind === 'suspend' ? t('admin.reports.suspendTitle') : t('admin.reports.dismissTitle')}
      >
        {action && (
          <>
            <p>
              {t(action.kind === 'suspend' ? 'admin.reports.suspendBody' : 'admin.reports.dismissBody', {
                slug: action.report.slugSnapshot,
              })}
            </p>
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
              <button type="button" className="btn" onClick={() => setAction(null)}>
                {t('common.actions.cancel')}
              </button>
              <button
                type="button"
                className={action.kind === 'suspend' ? 'btn btn--danger' : 'btn btn--primary'}
                onClick={resolve}
              >
                {action.kind === 'suspend' ? t('admin.reports.suspend') : t('admin.reports.dismiss')}
              </button>
            </div>
          </>
        )}
      </Dialog>
    </div>
  );
}
