import { STUDY } from '../config/study';
import { Card, CheckIcon, Spinner } from '../components/ui';
import type { Session } from '../lib/types';

export function CompleteScreen({ session, saving, failed }: { session: Session; saving: boolean; failed: boolean }) {
  const t = STUDY.complete;
  const status = saving ? t.savingBody : failed ? t.failedBody : t.body;
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-accent text-black">
          <CheckIcon className="size-6" />
        </span>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t.heading}</h1>
          <p className="mt-1 flex items-center gap-2 text-muted" aria-live="polite">
            {saving && <Spinner />}
            {status}
          </p>
        </div>
      </div>
      <Card>
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t.referenceLabel}</p>
        <p className="mt-1 font-mono text-xl font-semibold tracking-wider select-all">{session.sessionId.slice(0, 8).toUpperCase()}</p>
        <div className="mt-6 space-y-3 border-t border-line pt-5 text-[15px] leading-relaxed text-muted">
          {t.debrief.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </Card>
    </div>
  );
}
