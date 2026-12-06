// Admin · Slugs reservados (ADR-0006, ADR-0015). Reservar es definitivo; transferir solo ante un reclamo de marca verificado.
import { type SubmitEvent, useState } from 'react';
import type { ReservedSlug } from '../../../demo/admin.ts';
import { formatDate, t } from '../../../platform/i18n.ts';
import { slugify } from '../../lib/format.ts';
import { demoSaved } from '../panel/toast.ts';
import { Field } from '../panel/ui.tsx';
import { checkSlug } from '../panel/validate.ts';
import { Icon } from '../ui/Icon.tsx';

export default function ReservedSlugs({ initial, inUse }: { initial: ReservedSlug[]; inUse: string[] }) {
  const [items, setItems] = useState(initial);
  const [slug, setSlug] = useState('');
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const candidate = slugify(slug);
  const slugErr = !candidate
    ? t('common.errors.required')
    : checkSlug(candidate)
      ? t(`panel.cuenta.slug.errors.${checkSlug(candidate)}`)
      : items.some((r) => r.slug === candidate)
        ? t('admin.slugs.already')
        : null;
  const reasonErr = reason.trim() ? null : t('common.errors.required');

  const submit = (ev: SubmitEvent<HTMLFormElement>) => {
    ev.preventDefault();
    setSubmitted(true);
    if (slugErr || reasonErr) return;
    setItems((cur) => [
      { slug: candidate, kind: 'moderator', reason: reason.trim(), createdAt: new Date().toISOString() },
      ...cur,
    ]);
    demoSaved(t('admin.slugs.reserved', { slug: candidate }));
    setSlug('');
    setReason('');
    setSubmitted(false);
  };

  return (
    <div className="stack" style={{ ['--stack-gap' as string]: 'var(--space-6)' }}>
      <form className="card stack" onSubmit={submit} noValidate aria-labelledby="rs-new">
        <h2 id="rs-new" className="pn-h2">
          {t('admin.slugs.newTitle')}
        </h2>
        <div className="pn-grid pn-grid--2">
          <Field
            label={t('admin.slugs.slug')}
            hint={candidate && candidate !== slug ? t('panel.cuenta.slug.normalized', { slug: candidate }) : undefined}
            error={submitted ? slugErr : null}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                className="input"
                autoCapitalize="off"
                spellCheck={false}
                value={slug}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => setSlug(e.currentTarget.value)}
              />
            )}
          </Field>
          <Field
            label={t('admin.slugs.reason')}
            hint={t('admin.slugs.reasonHint')}
            error={submitted ? reasonErr : null}
          >
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                className="input"
                maxLength={200}
                value={reason}
                aria-invalid={invalid}
                aria-describedby={describedBy}
                onChange={(e) => setReason(e.currentTarget.value)}
              />
            )}
          </Field>
        </div>
        {candidate && inUse.includes(candidate) && (
          <div className="alert alert--warning" role="status">
            <Icon name="alert" />
            <div>{t('admin.slugs.inUse', { slug: candidate })}</div>
          </div>
        )}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn--primary">
            <Icon name="lock" />
            {t('admin.slugs.submit')}
          </button>
        </div>
      </form>

      <section className="pn-section" aria-labelledby="rs-list">
        <h2 id="rs-list" className="pn-h2">
          {t('admin.slugs.listTitle', { count: items.length })}
        </h2>
        <ul className="pn-list">
          {items.map((r) => (
            <li key={r.slug}>
              <div className="pn-row">
                <div className="pn-row__main">
                  <code className="pn-row__title">/{r.slug}</code>
                  <span className="pn-row__sub">{r.reason ?? t(`admin.slugs.kinds.${r.kind}`)}</span>
                </div>
                <span className="badge badge--plain">{t(`admin.slugs.kinds.${r.kind}`)}</span>
                <time className="small muted" dateTime={r.createdAt}>
                  {formatDate(new Date(r.createdAt))}
                </time>
              </div>
            </li>
          ))}
        </ul>
        <p className="small muted">{t('admin.slugs.transferNote')}</p>
      </section>
    </div>
  );
}
