import { useRef, useState } from 'react';
import { t } from '../../../platform/i18n.ts';
import type { IconName } from '../icons.ts';
import { Icon } from './Icon.tsx';
import '../../styles/icon-picker.css';

export type IconOption<T extends string> = { value: T; label: string; icon: IconName };

export function IconPicker<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly IconOption<T>[];
  onChange: (value: T) => void;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value) ?? options[0]!;
  const search = query.trim().toLowerCase();
  const shown = options.filter((option) => option.label.toLowerCase().includes(search));
  return (
    <details className="icon-picker" ref={details} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="input icon-picker__summary" ref={summary} aria-label={`${label}: ${selected.label}`}>
        <Icon name={selected.icon} size={20} />
        <span>{selected.label}</span>
        <Icon name="chevron-down" size={16} />
      </summary>
      {open && (
        <div className="icon-picker__content">
          <input
            className="input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.preventDefault();
            }}
            placeholder={t('common.iconPicker.search')}
            aria-label={t('common.iconPicker.search')}
          />
          <div className="icon-picker__options">
            {shown.map((option) => (
              <button
                key={option.value}
                type="button"
                className="icon-picker__option"
                aria-pressed={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setQuery('');
                  if (details.current) details.current.open = false;
                  summary.current?.focus();
                }}
              >
                <Icon name={option.icon} size={20} />
                <span>{option.label}</span>
              </button>
            ))}
            {!shown.length && (
              <p className="small muted" role="status">
                {t('common.iconPicker.empty')}
              </p>
            )}
          </div>
        </div>
      )}
    </details>
  );
}
