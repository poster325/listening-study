import { useId, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { ChoiceOption, ScaleOption } from '../lib/types';

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(' ');
}

export function Button({
  variant = 'primary',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'ghost' | 'danger' }) {
  return (
    <button
      {...props}
      className={cx(
        'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold transition-colors',
        'disabled:cursor-not-allowed',
        variant === 'primary' && 'bg-accent text-black hover:bg-accent-strong disabled:bg-white/10 disabled:text-white/35',
        variant === 'secondary' && 'border border-white/30 text-white hover:border-white disabled:opacity-40',
        variant === 'ghost' && 'px-4 text-muted hover:text-white disabled:opacity-40',
        variant === 'danger' && 'border border-danger/60 text-danger hover:bg-danger/10 disabled:opacity-40',
        className,
      )}
    />
  );
}

export function Checkbox({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return (
    <label className={cx('flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-md py-1.5 text-[15px] leading-snug', disabled && 'cursor-not-allowed opacity-45')}>
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span
        aria-hidden
        className={cx(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white',
          checked ? 'border-accent bg-accent text-black' : 'border-white/40',
        )}
      >
        {checked && <CheckIcon className="size-3.5" />}
      </span>
      <span>{children}</span>
    </label>
  );
}

/** Seven-point scale rendered as radio buttons: a row on wide screens, a list on phones. */
export function ScaleQuestion({
  question,
  options,
  value,
  onChange,
  name,
  required,
  unsure,
  unsureSelected,
  onUnsure,
}: {
  question: string;
  options: readonly ScaleOption[];
  value: number | null;
  onChange: (v: number) => void;
  name?: string;
  required?: boolean;
  unsure?: ChoiceOption;
  unsureSelected?: boolean;
  onUnsure?: () => void;
}) {
  const autoId = useId();
  const groupName = name ?? autoId;
  return (
    <fieldset aria-required={required || undefined}>
      <legend className="mb-4 text-base leading-snug font-semibold text-white sm:text-lg">{question}</legend>
      <div className="flex flex-col gap-1.5 sm:grid sm:gap-2" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <label key={o.value} className="group flex cursor-pointer items-center gap-3 sm:flex-col sm:items-stretch sm:gap-2">
              <input
                type="radio"
                className="peer sr-only"
                name={groupName}
                value={o.value}
                checked={selected}
                onChange={() => onChange(o.value)}
              />
              <span
                className={cx(
                  'flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[15px] font-semibold tabular-nums transition-colors sm:h-12 sm:w-auto sm:rounded-lg',
                  'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white',
                  selected ? 'bg-accent text-black' : 'bg-elevated text-white group-hover:bg-hover',
                )}
              >
                {o.value}
              </span>
              <span className={cx('text-sm leading-tight sm:min-h-8 sm:text-center sm:text-xs', selected ? 'text-white' : 'text-muted', !o.label && 'sm:invisible')}>
                {o.label || '\u00a0'}
              </span>
            </label>
          );
        })}
      </div>
      {unsure && (
        <label className="mt-3 block cursor-pointer border-t border-line pt-3">
          <input type="radio" className="peer sr-only" name={groupName} value={unsure.value} checked={unsureSelected === true} onChange={() => onUnsure?.()} />
          <span
            className={cx(
              'flex min-h-11 items-center rounded-lg px-5 text-[15px] font-medium transition-colors',
              'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white',
              unsureSelected ? 'bg-accent text-black' : 'bg-elevated text-white hover:bg-hover',
            )}
          >
            {unsure.label}
          </span>
        </label>
      )}
    </fieldset>
  );
}

export function ChoiceQuestion({
  question,
  options,
  value,
  onChange,
  layout = 'row',
  required,
}: {
  question: string;
  options: readonly ChoiceOption[];
  value: string | null;
  onChange: (v: string) => void;
  layout?: 'row' | 'list';
  required?: boolean;
}) {
  const name = useId();
  return (
    <fieldset aria-required={required || undefined}>
      <legend className="mb-4 text-base leading-snug font-semibold text-white sm:text-lg">{question}</legend>
      <div className={cx('flex gap-2', layout === 'row' ? 'flex-wrap' : 'flex-col')}>
        {options.map((o) => {
          const selected = value === o.value;
          return (
            <label key={o.value} className={cx('cursor-pointer', layout === 'list' && 'w-full')}>
              <input type="radio" className="peer sr-only" name={name} value={o.value} checked={selected} onChange={() => onChange(o.value)} />
              <span
                className={cx(
                  'flex min-h-11 items-center rounded-full px-5 text-[15px] font-medium transition-colors',
                  'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-white',
                  layout === 'list' && 'rounded-lg',
                  selected ? 'bg-accent text-black' : 'bg-elevated text-white hover:bg-hover',
                )}
              >
                {o.label}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function CheckQuestion({
  question,
  options,
  value,
  onToggle,
  required,
  maxSelections,
  exclusive,
}: {
  question: string;
  options: readonly ChoiceOption[];
  value: readonly string[];
  onToggle: (option: string) => void;
  required?: boolean;
  maxSelections?: number;
  exclusive?: readonly string[];
}) {
  const hintId = useId();
  const exclusiveSet = new Set(exclusive ?? []);
  const substantive = value.filter((entry) => !exclusiveSet.has(entry));
  const atMax = maxSelections != null && substantive.length >= maxSelections;
  const firstExclusive = options.findIndex((option) => exclusiveSet.has(option.value));
  return (
    <fieldset aria-required={required || undefined} aria-describedby={atMax ? hintId : undefined}>
      <legend className="mb-3 text-base leading-snug font-semibold text-white sm:text-lg">{question}</legend>
      <div className="flex flex-col">
        {options.map((option, index) => {
          const checked = value.includes(option.value);
          const isExclusive = exclusiveSet.has(option.value);
          const disabled = !checked && !isExclusive && atMax;
          return (
            <div key={option.value} className={index === firstExclusive && firstExclusive > 0 ? 'mt-1 border-t border-line pt-1' : undefined}>
              <Checkbox checked={checked} disabled={disabled} onChange={() => onToggle(option.value)}>
                {option.label}
              </Checkbox>
            </div>
          );
        })}
      </div>
      {atMax && (
        <p id={hintId} className="mt-1 text-sm text-subtle">
          Uncheck one to choose something else.
        </p>
      )}
    </fieldset>
  );
}

export function TagChips({ tags }: { tags: readonly string[] }) {
  return (
    <ul className="flex flex-wrap gap-3" aria-label="Tags">
      {tags.map((t) => (
        <li key={t} className="rounded-full bg-white px-4 py-2 text-xl font-bold tracking-tight text-black sm:px-5 sm:py-2.5 sm:text-2xl">
          {t}
        </li>
      ))}
    </ul>
  );
}

/** Neutral artwork: identical for every track unless a configured image is supplied. */
export function Artwork({ url, className, onSettled }: { url?: string; className?: string; onSettled?: () => void }) {
  const [failed, setFailed] = useState(false);
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        ref={(img) => {
          if (img?.complete) onSettled?.();
        }}
        onLoad={onSettled}
        onError={() => {
          setFailed(true);
          onSettled?.();
        }}
        className={cx('aspect-square rounded-lg object-cover shadow-[0_8px_24px_rgba(0,0,0,.5)]', className)}
      />
    );
  }
  return (
    <div
      aria-hidden
      className={cx(
        'relative flex aspect-square items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-[#3a3a3a] via-[#262626] to-[#1a1a1a] shadow-[0_8px_24px_rgba(0,0,0,.5)]',
        className,
      )}
    >
      <svg viewBox="0 0 100 100" className="h-2/5 w-2/5 text-white/25" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
        <path d="M14 50v0M26 40v20M38 28v44M50 36v28M62 22v56M74 38v24M86 50v0" />
      </svg>
    </div>
  );
}

export function VolumeControl({
  value,
  onChange,
  onCommit,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  onCommit?: () => void;
  className?: string;
}) {
  const pct = Math.round(value * 100);
  return (
    <div className={cx('flex items-center gap-2', className)}>
      <VolumeIcon level={value} className="size-5 shrink-0 text-muted" />
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={pct}
        aria-label="Volume"
        aria-valuetext={`${pct}%`}
        className="volume w-full min-w-20"
        style={{ ['--fill' as string]: `${pct}%` }}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
      />
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx('rounded-xl bg-surface p-5 sm:p-8', className)}>{children}</section>;
}

export function Spinner({ className }: { className?: string }) {
  return <span aria-hidden className={cx('inline-block size-4 animate-spin rounded-full border-2 border-white/20 border-t-white', className)} />;
}

// ---------- Icons ----------

export function PlayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14Z" />
    </svg>
  );
}

export function PauseIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <rect x="6" y="4.5" width="4" height="15" rx="1" />
      <rect x="14" y="4.5" width="4" height="15" rx="1" />
    </svg>
  );
}

export function ReplayIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

export function CheckIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function VolumeIcon({ level, className }: { level: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      {level === 0 ? (
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      ) : (
        <>
          <path d="M15.5 9.2a4 4 0 0 1 0 5.6" />
          {level > 0.5 && <path d="M18.3 6.6a7.5 7.5 0 0 1 0 10.8" />}
        </>
      )}
    </svg>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#2fbf68" />
      <path d="M9 19v-6M13 22V10M17 20v-8M21 23V9M25 18v-4" stroke="#0b0b0b" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function formatTime(s: number | null | undefined) {
  if (s == null || !Number.isFinite(s)) return '–:––';
  const total = Math.max(0, Math.floor(s));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}
