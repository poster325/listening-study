import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import { STUDY } from '../config/study';
import { Shell } from '../components/Shell';
import {
  Artwork,
  Button,
  ChoiceQuestion,
  PauseIcon,
  PlayIcon,
  ReplayIcon,
  ScaleQuestion,
  Spinner,
  VolumeControl,
  cx,
  formatTime,
} from '../components/ui';
import { useExcerptPlayer, type PlayerStatus } from '../hooks/useExcerptPlayer';
import { playableUrl } from '../lib/audioGen';
import { resolveAssetUrl } from '../lib/runtime';
import {
  currentListenId,
  selectLiking,
  selectRecognition,
  setVolume,
  stimulusById,
  submitListening,
  updatePlayback,
} from '../lib/session';
import type { PlaybackRecord, Recognition, Session } from '../lib/types';
import { volumeIsAdjustable } from '../lib/volume';
import type { Updater } from './ParticipantApp';

export function ListeningScreen({ session, update, banner }: { session: Session; update: Updater; banner: ReactNode }) {
  const id = currentListenId(session);
  if (!id) return null;
  return <ListeningItem key={id} id={id} session={session} update={update} banner={banner} />;
}

function ListeningItem({ id, session, update, banner }: { id: string; session: Session; update: Updater; banner: ReactNode }) {
  const t = STUDY.listen;
  const stim = stimulusById(session, id);
  const response = session.listening[id];
  const src = useMemo(() => playableUrl(stim.audioUrl), [stim.audioUrl]);
  const initialRecord = useRef(response.playback).current;

  const onRecordChange = useCallback(
    (rec: PlaybackRecord) => update((s, now) => updatePlayback(s, id, rec, now)),
    [id, update],
  );

  const player = useExcerptPlayer({
    src,
    initialRecord,
    volume: session.volume,
    completionCoverage: STUDY.completionCoverage,
    onRecordChange,
  });

  const heard = response.playback.completed;
  const canContinue = heard && response.liking != null && response.recognition != null;
  const artwork = resolveAssetUrl(stim.artworkUrl);

  return (
    <Shell
      phase="listen"
      banner={banner}
      footer={
        <PlayerBar
          title={stim.displayTitle}
          artwork={artwork}
          status={player.status}
          currentTime={player.currentTime}
          duration={player.duration}
          heard={heard}
          loadFailed={player.status === 'error' && player.errorKind === 'load'}
          volume={session.volume}
          onToggle={player.toggle}
          onVolume={(v) => update((s, now) => setVolume(s, v, now))}
          onVolumeCommit={player.logVolume}
        />
      }
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:gap-7">
        <Artwork url={artwork} className="w-40 sm:w-56" />
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-muted uppercase">
            Track {session.listenIndex + 1} {STUDY.common.of} {session.listenOrder.length}
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight sm:text-5xl">{stim.displayTitle}</h1>
          <StatusLine status={player.status} heard={heard} incomplete={response.playback.endedCount > 0 && !heard} />
        </div>
      </div>

      {player.status === 'error' && (
        <div role="alert" className="mt-6 flex flex-col gap-3 rounded-lg border border-danger/40 bg-danger/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-danger">{player.errorKind === 'load' ? t.loadError : t.playError}</p>
          {player.errorKind === 'load' && (
            <Button variant="secondary" onClick={player.reload} className="min-h-9 px-5">
              Try again
            </Button>
          )}
        </div>
      )}

      {heard && (
        <section className="mt-8 space-y-8 rounded-xl bg-surface p-5 sm:p-8">
          <ScaleQuestion
            name={`liking-${id}`}
            question={t.likingQuestion}
            options={t.likingScale}
            value={response.liking}
            onChange={(v) => update((s, now) => selectLiking(s, id, v, now))}
          />
          <div className="border-t border-line pt-7">
            <ChoiceQuestion
              question={t.recognitionQuestion}
              options={t.recognitionOptions}
              value={response.recognition}
              onChange={(v) => update((s, now) => selectRecognition(s, id, v as Recognition, now))}
            />
          </div>
          <div className="flex items-center gap-4 border-t border-line pt-7">
            <Button disabled={!canContinue} onClick={() => update((s, now) => submitListening(s, id, now))}>
              {session.listenIndex + 1 < session.listenOrder.length ? STUDY.common.next : STUDY.common.continue}
            </Button>
            {!canContinue && <span className="text-sm text-subtle">{STUDY.common.required}</span>}
          </div>
        </section>
      )}
    </Shell>
  );
}

function StatusLine({ status, heard, incomplete }: { status: PlayerStatus; heard: boolean; incomplete: boolean }) {
  const t = STUDY.listen;
  let text: ReactNode;
  if (heard) text = 'Answer the questions below. You can play the excerpt again if you like.';
  else if (status === 'loading') text = (
    <span className="inline-flex items-center gap-2">
      <Spinner /> Loading…
    </span>
  );
  else if (status === 'error') text = t.mustFinish;
  else if (incomplete) text = 'Part of the excerpt was missed. Please play it again from the start.';
  else if (status === 'ready') text = t.intro;
  else text = t.mustFinish;
  return (
    <p className="mt-3 text-[15px] text-muted" aria-live="polite">
      {text}
    </p>
  );
}

function PlayerBar({
  title,
  artwork,
  status,
  currentTime,
  duration,
  heard,
  loadFailed,
  volume,
  onToggle,
  onVolume,
  onVolumeCommit,
}: {
  title: string;
  artwork: string;
  status: PlayerStatus;
  currentTime: number;
  duration: number | null;
  heard: boolean;
  loadFailed: boolean;
  volume: number;
  onToggle: () => void;
  onVolume: (v: number) => void;
  onVolumeCommit: () => void;
}) {
  const playing = status === 'playing' || status === 'buffering';
  const atEnd = status === 'ended';
  const disabled = status === 'loading' || loadFailed;
  const pct = duration ? Math.min(100, (currentTime / duration) * 100) : 0;
  const label = playing ? 'Pause' : atEnd ? 'Play again' : 'Play';

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-[#0c0c0c]/98 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[1fr_2fr_1fr] sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Artwork url={artwork} className="w-12 shrink-0 rounded-md shadow-none" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{title}</p>
            <p className="truncate text-xs text-muted">{heard ? 'Heard in full' : 'Listen to the end'}</p>
          </div>
        </div>

        <div className="col-span-2 row-start-2 flex flex-col items-center gap-1.5 sm:col-span-1 sm:col-start-2 sm:row-start-1">
          <button
            type="button"
            onClick={onToggle}
            disabled={disabled}
            aria-label={label}
            title={label}
            className="hidden size-10 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40 sm:flex"
          >
            {status === 'buffering' ? <Spinner className="border-black/20 border-t-black" /> : playing ? <PauseIcon className="size-5" /> : atEnd ? <ReplayIcon className="size-5" /> : <PlayIcon className="size-5" />}
          </button>
          <div className="flex w-full items-center gap-2 text-[11px] text-muted tabular-nums">
            <span className="w-9 text-right">{formatTime(currentTime)}</span>
            <div
              role="progressbar"
              aria-label="Playback progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration ?? 0)}
              aria-valuenow={Math.round(currentTime)}
              aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
              className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
            >
              <div className={cx('h-full rounded-full', heard ? 'bg-accent' : 'bg-white')} style={{ width: `${pct}%` }} />
            </div>
            <span className="w-9">{formatTime(duration)}</span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          {volumeIsAdjustable() && <VolumeControl className="hidden w-36 sm:flex" value={volume} onChange={onVolume} onCommit={onVolumeCommit} />}
          <button
            type="button"
            onClick={onToggle}
            disabled={disabled}
            aria-label={label}
            className="flex size-11 items-center justify-center rounded-full bg-white text-black disabled:opacity-40 sm:hidden"
          >
            {status === 'buffering' ? <Spinner className="border-black/20 border-t-black" /> : playing ? <PauseIcon className="size-5" /> : atEnd ? <ReplayIcon className="size-5" /> : <PlayIcon className="size-5" />}
          </button>
        </div>
      </div>
      {volumeIsAdjustable() && (
        <div className="px-4 pb-3 sm:hidden">
          <VolumeControl value={volume} onChange={onVolume} onCommit={onVolumeCommit} />
        </div>
      )}
    </div>
  );
}
