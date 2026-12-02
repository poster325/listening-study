import type { ReactNode } from 'react';
import { STUDY } from '../config/study';
import type { Phase } from '../lib/types';
import { CheckIcon, LogoMark, cx } from './ui';

export function ProgressSteps({ phase }: { phase: Phase }) {
  const steps = STUDY.steps;
  const current = steps.findIndex((s) => s.phase === phase);
  return (
    <nav aria-label="Progress" className="w-full">
      <p className="mb-2 text-xs font-medium text-muted sm:hidden">
        Step {current + 1} {STUDY.common.of} {steps.length} · <span className="text-white">{steps[current].label}</span>
      </p>
      <ol className="flex gap-1.5 sm:gap-2">
        {steps.map((s, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={s.phase} className="flex-1" aria-current={active ? 'step' : undefined}>
              <div className={cx('h-1 rounded-full', done ? 'bg-accent' : active ? 'bg-white' : 'bg-white/15')} />
              <div className={cx('mt-2 hidden items-center gap-1 text-xs font-medium sm:flex', active ? 'text-white' : done ? 'text-muted' : 'text-subtle')}>
                {done && <CheckIcon className="size-3 text-accent" />}
                <span>{s.label}</span>
                <span className="sr-only">{done ? '(done)' : active ? '(current)' : ''}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function Shell({
  phase,
  children,
  banner,
  footer,
}: {
  phase: Phase | null;
  children: ReactNode;
  banner?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      {banner}
      <header className="border-b border-line bg-canvas/95">
        <div className="mx-auto w-full max-w-4xl px-4 pt-4 pb-4 sm:px-8 sm:pt-5">
          <div className="mb-4 flex items-center gap-2.5">
            <LogoMark className="size-7" />
            <span className="text-[15px] font-bold tracking-tight">{STUDY.participantTitle}</span>
          </div>
          {phase && <ProgressSteps phase={phase} />}
        </div>
      </header>
      <main className={cx('mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-8 sm:py-10', !!footer && 'pb-40')}>{children}</main>
      {footer}
    </div>
  );
}
