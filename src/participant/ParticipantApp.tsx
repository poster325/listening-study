import { useCallback, useEffect, useRef, useState } from 'react';
import { STUDY } from '../config/study';
import { Shell } from '../components/Shell';
import { Button, Card, Spinner } from '../components/ui';
import { codeAlreadyUsed, uploadSession } from '../lib/api';
import { shuffleSpecs } from '../lib/questionnaire';
import { cryptoRng, newSessionId } from '../lib/random';
import { SCHEDULE, configHash, isStaleDemoSession, liveReadiness, resolveAssetUrl, stimuliForMode, stimuliForRecordingGroup, store, validateMode } from '../lib/runtime';
import { findSlot, normalizeCode } from '../lib/schedule';
import { createSession, markResumed, type AssignmentInput } from '../lib/session';
import { DuplicateSubmissionError } from '../lib/storage';
import type { ConditionId, Session, SessionMode } from '../lib/types';
import { CodeScreen } from './CodeScreen';
import { IntroScreen } from './IntroScreen';
import { PlaybackCheckScreen } from './PlaybackCheckScreen';
import { PreSurveyScreen } from './PreSurveyScreen';
import { ListeningScreen } from './ListeningScreen';
import { BackgroundScreen } from './BackgroundScreen';
import { CompleteScreen } from './CompleteScreen';

export type Updater = (fn: (s: Session, now: number) => Session) => void;

type Gate = 'ok' | 'unavailable' | 'needs-link' | 'invalid-link' | 'used-link';

export function ParticipantApp({ mode, forcedCondition, code }: { mode: SessionMode; forcedCondition?: ConditionId; code?: string | null }) {
  const [loading, setLoading] = useState(true);
  const [gate, setGate] = useState<Gate>('ok');
  const [session, setSession] = useState<Session | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const sessionRef = useRef<Session | null>(null);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const upload = useRef<{ running: boolean; next: Session | null }>({ running: false, next: null });
  const [syncing, setSyncing] = useState(false);

  // A spreadsheet save takes several seconds, so only the newest copy waits to be sent.
  const sendLatest = useCallback((next: Session) => {
    const u = upload.current;
    u.next = next;
    if (u.running) return;
    u.running = true;
    setSyncing(true);
    void (async () => {
      while (u.next) {
        const s = u.next;
        u.next = null;
        let result = await uploadSession(s);
        for (let attempt = 0; result === 'failed' && s.status === 'completed' && !u.next && attempt < 3; attempt++) {
          await new Promise((r) => setTimeout(r, 3000));
          result = await uploadSession(s);
        }
        if (result === 'failed' && s.status === 'completed') {
          setSaveError('Your responses were kept in this browser, but they could not be added to the study spreadsheet. Keep this page open and contact the research team.');
        } else if (result === 'failed') {
          console.warn('Study server did not store this session.');
        } else {
          setSaveError(null);
        }
      }
      u.running = false;
      setSyncing(false);
    })();
  }, []);

  useEffect(() => {
    if (!syncing) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [syncing]);

  const persist = useCallback((next: Session) => {
    saveQueue.current = saveQueue.current
      .then(async () => {
        if (next.status === 'completed') await store.submit(next);
        else await store.save(next);
        sendLatest(next);
      })
      .catch((err) => {
        if (err instanceof DuplicateSubmissionError) return;
        console.error(err);
        setSaveError('Your progress could not be saved on this device. Please keep this page open and contact the research team.');
      });
  }, [sendLatest]);

  const [enteredCode, setEnteredCode] = useState<string | null>(null);
  const requiresCode = mode === 'live' && STUDY.assignment.mode === 'schedule';
  const activeCode = enteredCode ?? code ?? null;
  const slot = activeCode ? findSlot(SCHEDULE, activeCode) : null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let s = await store.loadActive(mode);
      // A finished live session steps aside so the next person can type a code.
      // A different code on a finished demo session does the same.
      if (s?.status === 'completed' && (requiresCode || (activeCode && s.assignment?.code !== normalizeCode(activeCode)))) {
        await store.setActive(mode, null);
        s = null;
      }
      // Demo progress is saved in this browser. Drop a session that still has the old placeholder clips.
      if (s && isStaleDemoSession(s)) {
        await store.setActive(mode, null);
        s = null;
      }
      let nextGate: Gate = 'ok';
      if (!s) {
        const ready = mode === 'live' ? liveReadiness().ok : validateMode('demo').ok;
        if (!ready) nextGate = 'unavailable';
        else if (activeCode && !slot) nextGate = 'invalid-link';
        else if (requiresCode && !slot) nextGate = 'needs-link';
        else if (slot && (await store.list()).some((x) => x.mode === mode && x.assignment?.code === slot.code)) nextGate = 'used-link';
        else if (slot && mode === 'live' && (await codeAlreadyUsed(slot.code))) nextGate = 'used-link';
      }
      if (cancelled) return;
      const resumed = s ? markResumed(s, Date.now()) : null;
      sessionRef.current = resumed;
      setSession(resumed);
      setGate(nextGate);
      setLoading(false);
      if (resumed && resumed !== s) persist(resumed);
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, activeCode, slot, requiresCode, persist]);

  const update: Updater = useCallback(
    (fn) => {
      const cur = sessionRef.current;
      if (!cur) return;
      let next: Session;
      try {
        next = fn(cur, Date.now());
      } catch (err) {
        console.warn('Ignored invalid transition:', err);
        return;
      }
      if (next === cur) return;
      sessionRef.current = next;
      setSession(next);
      persist(next);
    },
    [persist],
  );

  const start = useCallback(async () => {
    const readiness = mode === 'live' ? liveReadiness().ok : validateMode('demo').ok;
    if (!readiness || sessionRef.current || gate !== 'ok') return;
    let assignment: AssignmentInput | undefined;
    if (slot) {
      assignment = { method: 'schedule', ...slot, seed: STUDY.assignment.seed };
    } else if (mode === 'demo' && forcedCondition) {
      assignment = { method: 'demo-forced', condition: forcedCondition };
    }
    const s = createSession({
      sessionId: newSessionId(),
      mode,
      studyId: STUDY.studyId,
      configVersion: STUDY.version,
      configHash: configHash(mode),
      stimuli: slot?.recordingGroup ? stimuliForRecordingGroup(slot.recordingGroup) : stimuliForMode(mode).filter((x) => x.enabled),
      conditions: STUDY.conditions,
      extraTagPosition: STUDY.extraTagPosition,
      rng: cryptoRng,
      now: Date.now(),
      assignment,
      userAgent: navigator.userAgent,
      questionnaireVersion: STUDY.background.questionnaireVersion,
      shuffleInputs: shuffleSpecs(STUDY.background.sections),
      stimulusSetVersion: STUDY.stimulusSetVersion,
    });
    sessionRef.current = s;
    setSession(s);
    persist(s);
    await saveQueue.current;
    await store.setActive(mode, s.sessionId);
  }, [mode, forcedCondition, slot, gate, persist]);

  const coverKey = session?.stimuli.map((s) => s.artworkUrl).join('|') ?? '';
  useEffect(() => {
    if (!coverKey) return;
    for (const url of coverKey.split('|')) {
      if (url) new Image().src = resolveAssetUrl(url);
    }
  }, [coverKey]);

  const stepKey = session ? `${session.phase}:${session.preIndex}:${session.listenIndex}:${session.background.section}` : 'none';
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [stepKey]);

  const banner = (
    <>
      {mode === 'demo' && <DemoBanner session={session} />}
      {saveError && (
        <div role="alert" className="bg-danger/15 px-4 py-3 text-center text-sm text-danger">
          {saveError}
        </div>
      )}
    </>
  );

  if (loading) {
    return (
      <Shell phase={null} banner={banner}>
        <div className="flex justify-center py-20">
          <Spinner className="size-6" />
        </div>
      </Shell>
    );
  }

  if (!session) {
    const messages: Record<Exclude<Gate, 'ok'>, [string, string]> = {
      unavailable: [STUDY.unavailable.heading, STUDY.unavailable.body],
      'needs-link': [STUDY.access.needsLinkHeading, STUDY.access.needsLinkBody],
      'invalid-link': [STUDY.access.invalidLinkHeading, STUDY.access.invalidLinkBody],
      'used-link': [STUDY.access.usedLinkHeading, STUDY.access.usedLinkBody],
    };
    if (mode === 'live' && (gate === 'needs-link' || gate === 'invalid-link' || gate === 'used-link')) {
      const codeError = gate === 'invalid-link' ? STUDY.access.codeInvalid : gate === 'used-link' ? STUDY.access.codeUsed : null;
      return (
        <Shell phase={null} banner={banner}>
          <CodeScreen
            initialCode={activeCode ?? ''}
            error={codeError}
            rejectedCode={gate === 'needs-link' ? null : activeCode}
            onSubmit={(next) => {
              const url = new URL(window.location.href);
              url.searchParams.set('code', next);
              window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
              setEnteredCode(next);
            }}
          />
        </Shell>
      );
    }
    if (gate !== 'ok') {
      const [heading, body] = messages[gate];
      return (
        <Shell phase={null} banner={banner}>
          <Card className="text-center">
            <h1 className="text-2xl font-bold">{heading}</h1>
            <p className="mt-3 text-muted">{body}</p>
          </Card>
        </Shell>
      );
    }
    return (
      <Shell phase="intro" banner={banner}>
        <IntroScreen onStart={start} />
      </Shell>
    );
  }

  switch (session.phase) {
    case 'check':
      return (
        <Shell phase="check" banner={banner}>
          <PlaybackCheckScreen session={session} update={update} />
        </Shell>
      );
    case 'pre':
      return (
        <Shell phase="pre" banner={banner}>
          <PreSurveyScreen session={session} update={update} />
        </Shell>
      );
    case 'listen':
      return <ListeningScreen session={session} update={update} banner={banner} />;
    case 'background':
      return (
        <Shell phase="background" banner={banner}>
          <BackgroundScreen session={session} update={update} />
        </Shell>
      );
    default:
      return (
        <Shell phase="complete" banner={banner}>
          <CompleteScreen session={session} saving={syncing} failed={saveError != null} />
        </Shell>
      );
  }
}

function DemoBanner({ session }: { session: Session | null }) {
  const restart = async () => {
    await store.setActive('demo', null);
    window.location.reload();
  };
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 bg-amber-400 px-4 py-2 text-center text-[13px] font-semibold text-black">
      <span>
        DEMO MODE — responses are marked as demo and kept separate.
        {session && ` Condition ${session.condition} (${session.conditionLabel})${session.assignment?.slot ? `, slot ${session.assignment.slot}` : ''}.`}
      </span>
      <Button variant="ghost" className="min-h-7 rounded-full bg-black/10 px-3 py-0 text-[12px] !text-black hover:bg-black/20" onClick={restart}>
        Restart demo
      </Button>
    </div>
  );
}
