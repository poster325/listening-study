import { useState } from 'react';
import { STUDY } from '../config/study';
import { Artwork, Button, ScaleQuestion, Spinner, TagChips } from '../components/ui';
import { resolveAssetUrl } from '../lib/runtime';
import { currentPreId, selectWillingness, stimulusById, submitWillingness } from '../lib/session';
import type { Session } from '../lib/types';
import type { Updater } from './ParticipantApp';

export function PreSurveyScreen({ session, update }: { session: Session; update: Updater }) {
  const id = currentPreId(session);
  const [shownCover, setShownCover] = useState<string | null>(null);
  if (!id) return null;
  const stim = stimulusById(session, id);
  const response = session.willingness[id];
  const t = STUDY.pre;
  const coverUrl = resolveAssetUrl(stim.artworkUrl);
  const coverReady = !coverUrl || shownCover === id;

  return (
    <div className="space-y-5">
      <p className="text-[15px] text-muted">{t.intro}</p>
      <article key={id} className="overflow-hidden rounded-xl bg-surface">
        <div className="flex flex-col gap-5 bg-gradient-to-b from-[#2a2a2a] to-surface p-5 sm:flex-row sm:items-end sm:gap-7 sm:p-8">
          <Artwork key={id} url={coverUrl} className="w-36 sm:w-48" onSettled={() => setShownCover(id)} />
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-wide text-muted uppercase">
              Track {session.preIndex + 1} {STUDY.common.of} {session.preOrder.length}
            </p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-5xl">{stim.displayTitle}</h1>
            <div className="mt-5">
              <TagChips tags={stim.displayedTags} />
            </div>
          </div>
        </div>
        <div className="border-t border-line p-5 sm:p-8">
          <ScaleQuestion
            name={`willingness-${id}`}
            question={t.question}
            options={t.scale}
            value={response?.value ?? null}
            onChange={(v) => update((s, now) => selectWillingness(s, id, v, now))}
          />
          <div className="mt-7 flex items-center gap-4">
            <Button disabled={response?.value == null || !coverReady} onClick={() => update((s, now) => submitWillingness(s, id, now))}>
              {STUDY.common.continue}
            </Button>
            {!coverReady ? (
              <span className="inline-flex items-center gap-2 text-sm text-subtle">
                <Spinner /> Loading the cover…
              </span>
            ) : (
              response?.value == null && <span className="text-sm text-subtle">{STUDY.common.required}</span>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
