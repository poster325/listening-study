import { useState } from 'react';
import { STUDY } from '../config/study';
import { Button, Card, LogoMark } from '../components/ui';
import { checkResearcherKey } from '../lib/api';
import { normalizeCode } from '../lib/schedule';

export function ResearcherGate({ onUnlock }: { onUnlock: (key: string) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex min-h-dvh flex-col bg-canvas text-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-xl items-center gap-2.5 px-4 py-4">
          <LogoMark className="size-7" />
          <span className="font-bold">{STUDY.participantTitle}</span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <Card>
          <h1 className="text-3xl font-bold tracking-tight">Researcher key</h1>
          <p className="mt-3 text-[15px] leading-relaxed text-muted">Enter the key printed by the study server to open the manager.</p>
          <form
            className="mt-6"
            onSubmit={async (e) => {
              e.preventDefault();
              const next = normalizeCode(value);
              if (!next) {
                setError('Enter the researcher key.');
                return;
              }
              setBusy(true);
              const result = await checkResearcherKey(next);
              setBusy(false);
              if (result === 'ok') {
                onUnlock(next);
                return;
              }
              setError(result === 'rejected' ? 'That key is not recognised.' : 'The study server is not running. Start it, then try again.');
            }}
          >
            <label className="block text-sm font-medium" htmlFor="researcher-key">
              Key
            </label>
            <input
              id="researcher-key"
              value={value}
              onChange={(e) => {
                setError(null);
                setValue(e.target.value.toUpperCase());
              }}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="mt-2 w-full rounded-md border border-line bg-elevated px-4 py-3 text-center font-mono text-2xl tracking-[0.35em] text-white uppercase focus:border-white/40 focus:outline-none"
            />
            {error && (
              <p role="alert" className="mt-3 text-sm text-danger">
                {error}
              </p>
            )}
            <div className="mt-6">
              <Button type="submit" disabled={busy}>
                Open manager
              </Button>
            </div>
          </form>
        </Card>
      </main>
    </div>
  );
}
