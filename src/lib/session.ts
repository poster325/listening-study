import { QUESTIONNAIRE_VERSION, QuestionnaireError, buildOptionOrders, commitTextAnswers, hasAnswer, normalizeAnswer, type ShuffleSpec } from './questionnaire';
import { assignCondition, shuffle, type Rng } from './random';
import type {
  ConditionId,
  ItemTiming,
  ListeningResponse,
  PlaybackRecord,
  QuestionnaireAnswer,
  QuestionnaireItem,
  QuestionnaireSection,
  Recognition,
  Session,
  SessionMode,
  SessionStimulus,
  StimulusConfig,
  WillingnessResponse,
} from './types';

export class TransitionError extends Error {}

export interface ConditionDef {
  label: string;
  extraTag: string | null;
}

export interface CreateSessionInput {
  sessionId: string;
  mode: SessionMode;
  studyId: string;
  configVersion: string;
  configHash: string;
  stimulusSetVersion?: string | null;
  stimuli: readonly StimulusConfig[];
  conditions: Record<ConditionId, ConditionDef>;
  extraTagPosition: 'first' | 'last';
  rng: Rng;
  now: number;
  /** Omitted: simple random assignment. */
  assignment?: AssignmentInput;
  userAgent?: string;
  volume?: number;
  questionnaireVersion?: string;
  /** Multi-select items shuffled once from the session id, not from `rng`. */
  shuffleInputs?: readonly ShuffleSpec[];
}

export type AssignmentInput =
  | { method: 'demo-forced'; condition: ConditionId }
  | {
      method: 'schedule';
      condition: ConditionId;
      slot: number;
      pair: number;
      code: string;
      seed: number;
      /** Indices into `stimuli`. */
      preOrder: number[];
      listenOrder: number[];
      group?: 1 | 2 | 3 | 4;
      recordingGroup?: 'metal' | 'nonmetal';
    };

function isPermutation(order: readonly number[], n: number) {
  return order.length === n && [...order].sort((a, b) => a - b).every((v, i) => v === i);
}

const iso = (ms: number) => new Date(ms).toISOString();

export function displayedTagsFor(descriptiveTags: readonly string[], extraTag: string | null, position: 'first' | 'last'): string[] {
  const tags = descriptiveTags.map((t) => t.trim());
  if (!extraTag) return tags;
  return position === 'first' ? [extraTag, ...tags] : [...tags, extraTag];
}

export function createSession(input: CreateSessionInput): Session {
  const a = input.assignment;
  if (input.mode === 'live' && a?.method === 'demo-forced') throw new TransitionError('Conditions can only be forced in demo mode.');
  const condition = a ? a.condition : assignCondition(input.rng);
  const def = input.conditions[condition];
  const stimuli: SessionStimulus[] = input.stimuli.map((s) => ({
    stimulusId: s.id,
    displayTitle: s.displayTitle.trim(),
    audioUrl: s.audioUrl.trim(),
    artworkUrl: s.artworkUrl.trim(),
    descriptiveTags: s.descriptiveTags.map((t) => t.trim()),
    displayedTags: displayedTagsFor(s.descriptiveTags, def.extraTag, input.extraTagPosition),
  }));
  const ids = stimuli.map((s) => s.stimulusId);
  let preOrder: string[];
  let listenOrder: string[];
  if (a?.method === 'schedule') {
    if (!isPermutation(a.preOrder, ids.length) || !isPermutation(a.listenOrder, ids.length)) {
      throw new TransitionError('Scheduled orders do not match the number of stimuli.');
    }
    preOrder = a.preOrder.map((i) => ids[i]);
    listenOrder = a.listenOrder.map((i) => ids[i]);
  } else {
    preOrder = shuffle(ids, input.rng);
    listenOrder = shuffle(ids, input.rng);
  }
  const at = iso(input.now);
  return {
    schema: 1,
    assignment:
      a?.method === 'schedule'
        ? {
            method: 'schedule',
            slot: a.slot,
            pair: a.pair,
            code: a.code,
            seed: a.seed,
            group: a.group ?? null,
            recordingGroup: a.recordingGroup ?? null,
          }
        : { method: a?.method ?? 'random', slot: null, pair: null, code: null, seed: null },
    sessionId: input.sessionId,
    mode: input.mode,
    studyId: input.studyId,
    configVersion: input.configVersion,
    configHash: input.configHash,
    stimulusSetVersion: input.stimulusSetVersion ?? null,
    condition,
    conditionLabel: def.label,
    status: 'in_progress',
    phase: 'check',
    createdAt: at,
    updatedAt: at,
    consent: { consentedAt: at, ageConfirmed: true },
    userAgent: input.userAgent ?? '',
    resumes: [],
    stimuli,
    preOrder,
    listenOrder,
    preIndex: 0,
    listenIndex: 0,
    playbackCheck: null,
    volume: input.volume ?? 0.8,
    willingness: {},
    listening: {},
    background: {
      shownAt: null,
      submittedAt: null,
      section: 0,
      questionnaireVersion: input.questionnaireVersion ?? QUESTIONNAIRE_VERSION,
      optionOrders: buildOptionOrders(input.sessionId, input.shuffleInputs ?? []),
      answers: {},
    },
    completedAt: null,
  };
}

function touch(s: Session, now: number): Session {
  return { ...s, updatedAt: iso(now) };
}

function requirePhase(s: Session, phase: Session['phase']) {
  if (s.status === 'completed') throw new TransitionError('Session already submitted.');
  if (s.phase !== phase) throw new TransitionError(`Expected phase "${phase}", session is in "${s.phase}".`);
}

export function stimulusById(s: Session, id: string): SessionStimulus {
  const found = s.stimuli.find((x) => x.stimulusId === id);
  if (!found) throw new TransitionError(`Unknown stimulus ${id}.`);
  return found;
}

export function currentPreId(s: Session): string | null {
  return s.phase === 'pre' ? s.preOrder[s.preIndex] ?? null : null;
}

export function currentListenId(s: Session): string | null {
  return s.phase === 'listen' ? s.listenOrder[s.listenIndex] ?? null : null;
}

function newTiming(now: number): ItemTiming {
  return { shownAt: iso(now), firstResponseAt: null, lastResponseAt: null, submittedAt: null, firstResponseMs: null, submitMs: null, changes: 0 };
}

function respond(t: ItemTiming, now: number): ItemTiming {
  const shown = Date.parse(t.shownAt);
  return {
    ...t,
    firstResponseAt: t.firstResponseAt ?? iso(now),
    firstResponseMs: t.firstResponseMs ?? now - shown,
    lastResponseAt: iso(now),
    changes: t.changes + 1,
  };
}

function submitTiming(t: ItemTiming, now: number): ItemTiming {
  return { ...t, submittedAt: iso(now), submitMs: now - Date.parse(t.shownAt) };
}

export function emptyPlayback(): PlaybackRecord {
  return {
    duration: null,
    intervals: [],
    coveredSeconds: 0,
    coverageRatio: 0,
    silentSeconds: 0,
    playCount: 0,
    pauseCount: 0,
    endedCount: 0,
    replayCount: 0,
    errorCount: 0,
    blockedSeekCount: 0,
    firstPlayAt: null,
    completed: false,
    completedAt: null,
    events: [],
  };
}

function initWillingness(s: Session, now: number): Session {
  const id = s.preOrder[s.preIndex];
  if (s.willingness[id]) return s;
  const w: WillingnessResponse = {
    ...newTiming(now),
    stimulusId: id,
    position: s.preIndex + 1,
    displayedTags: stimulusById(s, id).displayedTags,
    value: null,
  };
  return { ...s, willingness: { ...s.willingness, [id]: w } };
}

function initListening(s: Session, now: number): Session {
  const id = s.listenOrder[s.listenIndex];
  if (s.listening[id]) return s;
  const l: ListeningResponse = {
    stimulusId: id,
    position: s.listenIndex + 1,
    presentedAt: iso(now),
    playback: emptyPlayback(),
    liking: null,
    likingTiming: null,
    recognition: null,
    recognitionTiming: null,
    ratingsShownAt: null,
    submittedAt: null,
  };
  return { ...s, listening: { ...s.listening, [id]: l } };
}

// ---------- Playback check ----------

export function recordTestSoundPlayed(s: Session, playedSeconds: number, now: number): Session {
  requirePhase(s, 'check');
  const pc = s.playbackCheck ?? { startedAt: iso(now), playedSeconds: 0, confirmedAt: null, headphonesConfirmed: false };
  const played = Math.round(Math.max(pc.playedSeconds, playedSeconds) * 100) / 100;
  return touch({ ...s, playbackCheck: { ...pc, playedSeconds: played } }, now);
}

export function confirmPlaybackCheck(s: Session, now: number): Session {
  requirePhase(s, 'check');
  if (!s.playbackCheck || s.playbackCheck.playedSeconds < 1) throw new TransitionError('Test sound has not been played.');
  const next: Session = {
    ...s,
    playbackCheck: { ...s.playbackCheck, confirmedAt: iso(now), headphonesConfirmed: true },
    phase: 'pre',
    preIndex: 0,
  };
  return touch(initWillingness(next, now), now);
}

// ---------- Pre-listening willingness ----------

function assertCurrentPre(s: Session, stimulusId: string) {
  requirePhase(s, 'pre');
  if (currentPreId(s) !== stimulusId) throw new TransitionError(`Stimulus ${stimulusId} is not the current pre-listening item.`);
}

export function selectWillingness(s: Session, stimulusId: string, value: number, now: number): Session {
  assertCurrentPre(s, stimulusId);
  if (!Number.isInteger(value) || value < 1 || value > 7) throw new TransitionError('Willingness must be 1–7.');
  const w = s.willingness[stimulusId];
  return touch({ ...s, willingness: { ...s.willingness, [stimulusId]: { ...w, ...respond(w, now), value } } }, now);
}

export function submitWillingness(s: Session, stimulusId: string, now: number): Session {
  assertCurrentPre(s, stimulusId);
  const w = s.willingness[stimulusId];
  if (w.value == null) throw new TransitionError('A response is required.');
  let next: Session = { ...s, willingness: { ...s.willingness, [stimulusId]: { ...w, ...submitTiming(w, now) } } };
  if (s.preIndex + 1 < s.preOrder.length) {
    next = initWillingness({ ...next, preIndex: s.preIndex + 1 }, now);
  } else {
    next = initListening({ ...next, preIndex: s.preOrder.length, phase: 'listen', listenIndex: 0 }, now);
  }
  return touch(next, now);
}

// ---------- Listening ----------

function assertCurrentListen(s: Session, stimulusId: string) {
  requirePhase(s, 'listen');
  if (currentListenId(s) !== stimulusId) throw new TransitionError(`Stimulus ${stimulusId} is not the current listening item.`);
}

export function updatePlayback(s: Session, stimulusId: string, playback: PlaybackRecord, now: number): Session {
  assertCurrentListen(s, stimulusId);
  const l = s.listening[stimulusId];
  // Completion is monotonic: once the full excerpt has been heard it stays heard.
  const completed = l.playback.completed || playback.completed;
  const merged: PlaybackRecord = {
    ...playback,
    completed,
    completedAt: l.playback.completedAt ?? playback.completedAt,
  };
  return touch(
    {
      ...s,
      listening: {
        ...s.listening,
        [stimulusId]: { ...l, playback: merged, ratingsShownAt: l.ratingsShownAt ?? (completed ? iso(now) : null) },
      },
    },
    now,
  );
}

function requireHeard(l: ListeningResponse) {
  if (!l.playback.completed || !l.ratingsShownAt) throw new TransitionError('The excerpt has not been heard in full.');
}

export function selectLiking(s: Session, stimulusId: string, value: number, now: number): Session {
  assertCurrentListen(s, stimulusId);
  const l = s.listening[stimulusId];
  requireHeard(l);
  if (!Number.isInteger(value) || value < 1 || value > 7) throw new TransitionError('Liking must be 1–7.');
  const timing = respond(l.likingTiming ?? { ...newTiming(now), shownAt: l.ratingsShownAt! }, now);
  return touch({ ...s, listening: { ...s.listening, [stimulusId]: { ...l, liking: value, likingTiming: timing } } }, now);
}

export function selectRecognition(s: Session, stimulusId: string, value: Recognition, now: number): Session {
  assertCurrentListen(s, stimulusId);
  const l = s.listening[stimulusId];
  requireHeard(l);
  if (!['no', 'unsure', 'yes'].includes(value)) throw new TransitionError('Invalid recognition response.');
  const timing = respond(l.recognitionTiming ?? { ...newTiming(now), shownAt: l.ratingsShownAt! }, now);
  return touch({ ...s, listening: { ...s.listening, [stimulusId]: { ...l, recognition: value, recognitionTiming: timing } } }, now);
}

export function submitListening(s: Session, stimulusId: string, now: number): Session {
  assertCurrentListen(s, stimulusId);
  const l = s.listening[stimulusId];
  requireHeard(l);
  if (l.liking == null || l.recognition == null) throw new TransitionError('Both questions are required.');
  const submitted: ListeningResponse = {
    ...l,
    submittedAt: iso(now),
    likingTiming: l.likingTiming && submitTiming(l.likingTiming, now),
    recognitionTiming: l.recognitionTiming && submitTiming(l.recognitionTiming, now),
  };
  let next: Session = { ...s, listening: { ...s.listening, [stimulusId]: submitted } };
  if (s.listenIndex + 1 < s.listenOrder.length) {
    next = initListening({ ...next, listenIndex: s.listenIndex + 1 }, now);
  } else {
    next = { ...next, listenIndex: s.listenOrder.length, phase: 'background', background: { ...next.background, shownAt: iso(now) } };
  }
  return touch(next, now);
}

// ---------- Background ----------

export function setBackgroundAnswer(s: Session, itemId: string, value: QuestionnaireAnswer, items: readonly QuestionnaireItem[], now: number): Session {
  requirePhase(s, 'background');
  const item = items.find((candidate) => candidate.id === itemId);
  if (!item) throw new TransitionError(`Unknown question ${itemId}.`);
  let stored: QuestionnaireAnswer;
  try {
    stored = normalizeAnswer(item, value, s.background.optionOrders?.[itemId]);
  } catch (err) {
    if (err instanceof QuestionnaireError) throw new TransitionError(err.message);
    throw err;
  }
  return touch({ ...s, background: { ...s.background, answers: { ...s.background.answers, [itemId]: stored } } }, now);
}

export function missingBackground(s: Session, items: readonly QuestionnaireItem[]): string[] {
  return items.filter((item) => item.required && !hasAnswer(item, s.background.answers[item.id])).map((item) => item.id);
}

export function setBackgroundSection(s: Session, section: number, sections: readonly QuestionnaireSection[], now: number): Session {
  requirePhase(s, 'background');
  if (!Number.isInteger(section) || section < 0 || section >= sections.length) throw new TransitionError('Unknown questionnaire section.');
  if (section > s.background.section) {
    for (let i = s.background.section; i < section; i++) {
      const missing = missingBackground(s, sections[i].items);
      if (missing.length) throw new TransitionError(`Missing required answers: ${missing.join(', ')}`);
    }
  }
  if (section === s.background.section) return s;
  return touch({ ...s, background: { ...s.background, section } }, now);
}

export function submitBackground(s: Session, sections: readonly QuestionnaireSection[], now: number): Session {
  requirePhase(s, 'background');
  if (s.background.section !== sections.length - 1) throw new TransitionError('The questionnaire is not finished.');
  const items = sections.flatMap((section) => section.items);
  const missing = missingBackground(s, items);
  if (missing.length) throw new TransitionError(`Missing required answers: ${missing.join(', ')}`);
  return touch(
    {
      ...s,
      phase: 'complete',
      status: 'completed',
      completedAt: iso(now),
      background: { ...s.background, answers: commitTextAnswers(s.background.answers, items), submittedAt: iso(now) },
    },
    now,
  );
}

export function markResumed(s: Session, now: number): Session {
  if (s.status === 'completed') return s;
  return touch({ ...s, resumes: [...s.resumes, iso(now)] }, now);
}

export function setVolume(s: Session, volume: number, now: number): Session {
  if (s.status === 'completed') return s;
  return touch({ ...s, volume: Math.min(1, Math.max(0, volume)) }, now);
}
