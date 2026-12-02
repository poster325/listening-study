import { useCallback, useEffect, useRef, useState } from 'react';
import { addInterval, coveredSeconds } from '../lib/coverage';
import type { PlaybackEvent, PlaybackEventType, PlaybackRecord } from '../lib/types';

export type PlayerStatus = 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';

interface Options {
  src: string;
  initialRecord: PlaybackRecord;
  volume: number;
  completionCoverage: number;
  onRecordChange: (record: PlaybackRecord) => void;
}

/** Largest media-time jump between progress ticks that still counts as continuous listening. */
const MAX_TICK_GAP_S = 3;
const LOAD_TIMEOUT_MS = 20000;
const PERIODIC_SAVE_MS = 3000;

const MEDIA_ERRORS: Record<number, string> = {
  1: 'aborted',
  2: 'network',
  3: 'decode',
  4: 'source_not_supported',
};

export function useExcerptPlayer({ src, initialRecord, volume, completionCoverage, onRecordChange }: Options) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recordRef = useRef<PlaybackRecord>(initialRecord);
  const lastTimeRef = useRef(0);
  const internalSeekRef = useRef(false);
  const lastSaveRef = useRef(0);
  const onChangeRef = useRef(onRecordChange);
  onChangeRef.current = onRecordChange;

  const [status, setStatus] = useState<PlayerStatus>('loading');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number | null>(initialRecord.duration);
  const [record, setRecord] = useState(initialRecord);
  const [errorKind, setErrorKind] = useState<'load' | 'play' | null>(null);

  const emit = useCallback(() => {
    lastSaveRef.current = Date.now();
    setRecord(recordRef.current);
    onChangeRef.current(recordRef.current);
  }, []);

  const log = useCallback((type: PlaybackEventType, detail?: string) => {
    const a = audioRef.current;
    const ev: PlaybackEvent = {
      type,
      at: new Date().toISOString(),
      mediaTime: a ? Math.round(a.currentTime * 1000) / 1000 : 0,
      volume: a ? (a.muted ? 0 : Math.round(a.volume * 100) / 100) : 0,
      ...(detail ? { detail } : {}),
    };
    recordRef.current = { ...recordRef.current, events: [...recordRef.current.events, ev] };
  }, []);

  /** Credits media time [lastTime, to] as heard. */
  const credit = useCallback((to: number) => {
    const a = audioRef.current;
    const from = lastTimeRef.current;
    lastTimeRef.current = to;
    const delta = to - from;
    if (!(delta > 0)) return;
    if (delta > MAX_TICK_GAP_S) {
      log('gap_not_counted', `${from.toFixed(2)}-${to.toFixed(2)}`);
      return;
    }
    const r = recordRef.current;
    const intervals = addInterval(r.intervals, from, to);
    const dur = r.duration ?? a?.duration ?? null;
    const covered = coveredSeconds(intervals, dur);
    const silent = a && (a.muted || a.volume === 0) ? delta : 0;
    recordRef.current = {
      ...r,
      intervals,
      coveredSeconds: covered,
      coverageRatio: dur ? Math.min(1, covered / dur) : 0,
      silentSeconds: Math.round((r.silentSeconds + silent) * 1000) / 1000,
    };
  }, [log]);

  useEffect(() => {
    const a = new Audio();
    audioRef.current = a;
    a.preload = 'auto';
    a.defaultPlaybackRate = 1;
    a.playbackRate = 1;
    a.volume = volume;
    (a as HTMLAudioElement & { disableRemotePlayback?: boolean }).disableRemotePlayback = true;
    lastTimeRef.current = 0;
    setStatus('loading');
    setErrorKind(null);

    const loadTimer = window.setTimeout(() => {
      if (a.readyState < 1) {
        log('error', 'load_timeout');
        recordRef.current = { ...recordRef.current, errorCount: recordRef.current.errorCount + 1 };
        setErrorKind('load');
        setStatus('error');
        emit();
      }
    }, LOAD_TIMEOUT_MS);

    const onLoaded = () => {
      window.clearTimeout(loadTimer);
      if (!Number.isFinite(a.duration) || a.duration <= 0) {
        log('error', 'invalid_duration');
        recordRef.current = { ...recordRef.current, errorCount: recordRef.current.errorCount + 1 };
        setErrorKind('load');
        setStatus('error');
        emit();
        return;
      }
      const dur = Math.round(a.duration * 1000) / 1000;
      setDuration(dur);
      const r = recordRef.current;
      const covered = coveredSeconds(r.intervals, dur);
      recordRef.current = { ...r, duration: dur, coveredSeconds: covered, coverageRatio: Math.min(1, covered / dur) };
      log('ready');
      setErrorKind(null);
      setStatus('ready');
      emit();
    };

    const onTimeUpdate = () => {
      setCurrentTime(a.currentTime);
      if (a.paused || internalSeekRef.current) return;
      credit(a.currentTime);
      if (Date.now() - lastSaveRef.current > PERIODIC_SAVE_MS) emit();
    };

    const onPlay = () => {
      const r = recordRef.current;
      const isReplay = r.endedCount > 0 && a.currentTime < 0.5;
      recordRef.current = {
        ...r,
        playCount: r.playCount + 1,
        replayCount: r.replayCount + (isReplay ? 1 : 0),
        firstPlayAt: r.firstPlayAt ?? new Date().toISOString(),
      };
      lastTimeRef.current = a.currentTime;
      log(isReplay ? 'replay' : 'play');
      emit();
    };

    const onPlaying = () => {
      setErrorKind(null);
      setStatus('playing');
    };

    const onPause = () => {
      const atEnd = a.ended || (a.duration > 0 && a.currentTime >= a.duration - 0.05);
      credit(a.currentTime);
      if (!atEnd) {
        recordRef.current = { ...recordRef.current, pauseCount: recordRef.current.pauseCount + 1 };
        log('pause');
        setStatus('paused');
        emit();
      }
    };

    const onEnded = () => {
      credit(a.duration);
      const r = recordRef.current;
      const heardAll = r.duration != null && r.coveredSeconds / r.duration >= completionCoverage;
      recordRef.current = { ...r, endedCount: r.endedCount + 1 };
      if (heardAll && !r.completed) {
        recordRef.current = { ...recordRef.current, completed: true, completedAt: new Date().toISOString() };
        log('ended');
        log('completed');
      } else {
        log(heardAll ? 'ended' : 'ended_incomplete', `coverage=${(r.coverageRatio * 100).toFixed(1)}%`);
      }
      setStatus('ended');
      setCurrentTime(a.duration);
      emit();
    };

    const onSeeking = () => {
      if (internalSeekRef.current) return;
      if (Math.abs(a.currentTime - lastTimeRef.current) > 0.25) {
        recordRef.current = { ...recordRef.current, blockedSeekCount: recordRef.current.blockedSeekCount + 1 };
        log('seek_blocked', `to=${a.currentTime.toFixed(2)}`);
        internalSeekRef.current = true;
        a.currentTime = lastTimeRef.current;
        emit();
      }
    };

    const onSeeked = () => {
      internalSeekRef.current = false;
      lastTimeRef.current = a.currentTime;
      setCurrentTime(a.currentTime);
    };

    const onRateChange = () => {
      if (a.playbackRate !== 1 || a.defaultPlaybackRate !== 1) {
        log('rate_blocked', `rate=${a.playbackRate}`);
        a.playbackRate = 1;
        a.defaultPlaybackRate = 1;
      }
    };

    const onWaiting = () => {
      if (!a.paused) {
        setStatus('buffering');
        log('waiting');
      }
    };

    const onError = () => {
      window.clearTimeout(loadTimer);
      const code = a.error?.code ?? 0;
      log('error', MEDIA_ERRORS[code] ?? `code_${code}`);
      recordRef.current = { ...recordRef.current, errorCount: recordRef.current.errorCount + 1 };
      setErrorKind(a.readyState < 1 ? 'load' : 'play');
      setStatus('error');
      emit();
    };

    a.addEventListener('loadedmetadata', onLoaded);
    a.addEventListener('timeupdate', onTimeUpdate);
    a.addEventListener('play', onPlay);
    a.addEventListener('playing', onPlaying);
    a.addEventListener('pause', onPause);
    a.addEventListener('ended', onEnded);
    a.addEventListener('seeking', onSeeking);
    a.addEventListener('seeked', onSeeked);
    a.addEventListener('ratechange', onRateChange);
    a.addEventListener('waiting', onWaiting);
    a.addEventListener('error', onError);

    log('load_start');
    a.src = src;
    a.load();

    return () => {
      window.clearTimeout(loadTimer);
      a.pause();
      a.removeEventListener('loadedmetadata', onLoaded);
      a.removeEventListener('timeupdate', onTimeUpdate);
      a.removeEventListener('play', onPlay);
      a.removeEventListener('playing', onPlaying);
      a.removeEventListener('pause', onPause);
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('seeking', onSeeking);
      a.removeEventListener('seeked', onSeeked);
      a.removeEventListener('ratechange', onRateChange);
      a.removeEventListener('waiting', onWaiting);
      a.removeEventListener('error', onError);
      a.removeAttribute('src');
      a.load();
      audioRef.current = null;
    };
    // Volume is applied by a separate effect; reloading the source on volume change would reset playback.
  }, [src, completionCoverage, credit, emit, log]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  const toggle = useCallback(async () => {
    const a = audioRef.current;
    if (!a) return;
    if (!a.paused) {
      a.pause();
      return;
    }
    if (a.ended || (a.duration > 0 && a.currentTime >= a.duration - 0.05)) {
      internalSeekRef.current = true;
      a.currentTime = 0;
      lastTimeRef.current = 0;
    }
    try {
      await a.play();
    } catch (err) {
      const name = err instanceof Error ? err.name : 'unknown';
      if (name === 'AbortError') return;
      log('play_rejected', name);
      recordRef.current = { ...recordRef.current, errorCount: recordRef.current.errorCount + 1 };
      setErrorKind('play');
      setStatus('error');
      emit();
    }
  }, [emit, log]);

  const reload = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    log('retry');
    setErrorKind(null);
    setStatus('loading');
    lastTimeRef.current = 0;
    a.load();
    emit();
  }, [emit, log]);

  const logVolume = useCallback(() => {
    log('volume');
    emit();
  }, [emit, log]);

  return { status, currentTime, duration, record, errorKind, toggle, reload, logVolume };
}
