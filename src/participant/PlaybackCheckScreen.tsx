import { useEffect, useMemo, useRef, useState } from 'react';
import { STUDY } from '../config/study';
import { Button, Card, Checkbox, PauseIcon, PlayIcon, VolumeControl, cx } from '../components/ui';
import { playableUrl } from '../lib/audioGen';
import { confirmPlaybackCheck, recordTestSoundPlayed, setVolume } from '../lib/session';
import type { Session } from '../lib/types';
import { volumeIsAdjustable } from '../lib/volume';
import type { Updater } from './ParticipantApp';

const MIN_PLAYED_S = 2;

export function PlaybackCheckScreen({ session, update }: { session: Session; update: Updater }) {
  const t = STUDY.playbackCheck;
  const src = useMemo(() => playableUrl(STUDY.testSoundUrl || 'generated:test'), []);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playedRef = useRef(session.playbackCheck?.playedSeconds ?? 0);
  const [played, setPlayed] = useState(playedRef.current);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [headphones, setHeadphones] = useState(false);
  const [hearing, setHearing] = useState(false);
  const adjustable = volumeIsAdjustable();

  useEffect(() => {
    const a = new Audio(src);
    a.loop = true;
    a.preload = 'auto';
    a.volume = session.volume;
    audioRef.current = a;
    let last = 0;
    const onTime = () => {
      const d = a.currentTime - last;
      last = a.currentTime;
      if (!a.paused && d > 0 && d < 1) {
        playedRef.current += d;
        setPlayed(playedRef.current);
      }
    };
    const onPlay = () => {
      last = a.currentTime;
      setPlaying(true);
      setError(false);
    };
    const onPause = () => {
      setPlaying(false);
      update((s, now) => recordTestSoundPlayed(s, playedRef.current, now));
    };
    const onError = () => setError(true);
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('play', onPlay);
    a.addEventListener('pause', onPause);
    a.addEventListener('error', onError);
    const saver = window.setInterval(() => {
      if (!a.paused) update((s, now) => recordTestSoundPlayed(s, playedRef.current, now));
    }, 1000);
    return () => {
      window.clearInterval(saver);
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('error', onError);
      a.pause();
      a.removeAttribute('src');
      a.load();
    };
    // Mount-only: volume is applied separately so adjusting it doesn't restart the sound.
  }, [src, update]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = session.volume;
  }, [session.volume]);

  const toggle = async () => {
    const a = audioRef.current;
    if (!a) return;
    if (!a.paused) return a.pause();
    try {
      await a.play();
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) setError(true);
    }
  };

  const heardEnough = played >= MIN_PLAYED_S;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t.heading}</h1>
        <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted sm:text-base">{t.body}</p>
      </div>
      <Card>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={toggle}
            className={cx(
              'flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-colors',
              playing ? 'bg-white text-black hover:bg-white/90' : 'bg-accent text-black hover:bg-accent-strong',
            )}
          >
            {playing ? <PauseIcon className="size-5" /> : <PlayIcon className="size-5" />}
            {playing ? t.stopLabel : t.playLabel}
          </button>
          {adjustable ? (
            <VolumeControl
              className="sm:w-64"
              value={session.volume}
              onChange={(v) => update((s, now) => setVolume(s, v, now))}
            />
          ) : (
            <p className="text-sm text-muted">{t.iosVolumeHint}</p>
          )}
        </div>
        {error && (
          <p role="alert" className="mt-4 text-sm text-danger">
            {STUDY.listen.playError}
          </p>
        )}
        <div className="mt-6 border-t border-line pt-4">
          <Checkbox checked={headphones} onChange={setHeadphones}>
            {t.headphonesConfirmation}
          </Checkbox>
          <Checkbox checked={hearing} onChange={setHearing} disabled={!heardEnough}>
            {t.hearingConfirmation}
          </Checkbox>
        </div>
        <div className="mt-6">
          <Button
            disabled={!headphones || !hearing || !heardEnough}
            onClick={() => {
              audioRef.current?.pause();
              update((s, now) => confirmPlaybackCheck(recordTestSoundPlayed(s, playedRef.current, now), now));
            }}
          >
            {STUDY.common.continue}
          </Button>
        </div>
      </Card>
    </div>
  );
}
