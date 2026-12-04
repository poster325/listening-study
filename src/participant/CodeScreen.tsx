import { useState } from 'react';
import { STUDY } from '../config/study';
import { Button, Card } from '../components/ui';
import { normalizeCode } from '../lib/schedule';

export function CodeScreen({
  initialCode = '',
  error,
  rejectedCode,
  onSubmit,
}: {
  initialCode?: string;
  error: string | null;
  /** The code the current error belongs to. Empty until a typed code has been checked. */
  rejectedCode?: string | null;
  onSubmit: (code: string) => void;
}) {
  const t = STUDY.access;
  const [value, setValue] = useState(initialCode);
  const [empty, setEmpty] = useState(false);
  const typed = normalizeCode(value);
  const shown = empty ? t.codeInvalid : error && typed !== '' && typed === (rejectedCode ?? '') ? error : null;

  return (
    <Card>
      <h1 className="text-3xl font-bold tracking-tight">{t.codeHeading}</h1>
      <p className="mt-3 text-[15px] leading-relaxed text-muted">{t.codeBody}</p>
      <form
        className="mt-6"
        onSubmit={(e) => {
          e.preventDefault();
          const next = normalizeCode(value);
          if (!next) {
            setEmpty(true);
            return;
          }
          setEmpty(false);
          onSubmit(next);
        }}
      >
        <label className="block text-sm font-medium" htmlFor="participant-code">
          {t.codeLabel}
        </label>
        <input
          id="participant-code"
          value={value}
          onChange={(e) => {
            setEmpty(false);
            setValue(e.target.value.toUpperCase());
          }}
          autoFocus
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={16}
          aria-invalid={shown ? true : undefined}
          aria-describedby={shown ? 'participant-code-error' : undefined}
          className="mt-2 w-full rounded-md border border-line bg-elevated px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-white uppercase focus:border-white/40 focus:outline-none"
        />
        {shown && (
          <p id="participant-code-error" role="alert" className="mt-3 text-sm text-danger">
            {shown}
          </p>
        )}
        <div className="mt-6">
          <Button type="submit">{t.codeButton}</Button>
        </div>
      </form>
    </Card>
  );
}
