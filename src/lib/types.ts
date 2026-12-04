export type ConditionId = 'A' | 'B';
export type SessionMode = 'live' | 'demo';
export type Phase = 'intro' | 'check' | 'pre' | 'listen' | 'background' | 'complete';
export type SessionStatus = 'in_progress' | 'completed';
export type Recognition = 'no' | 'unsure' | 'yes';

export interface StimulusConfig {
  id: string;
  displayTitle: string;
  /** Relative to the site root (e.g. "audio/track-01.mp3") or an absolute URL. */
  audioUrl: string;
  /** Optional. Empty uses the built-in neutral artwork. */
  artworkUrl: string;
  descriptiveTags: string[];
  enabled: boolean;
  /** Which real recording set this clip belongs to. The personal link chooses the set. */
  recordingGroup?: 'metal' | 'nonmetal';
  /** Researcher-only notes; never shown to participants. */
  notes?: string;
}

/** The stimulus as frozen into a session at assignment time. */
export interface SessionStimulus {
  stimulusId: string;
  displayTitle: string;
  audioUrl: string;
  artworkUrl: string;
  descriptiveTags: string[];
  displayedTags: string[];
}

export interface ScaleOption {
  value: number;
  label: string;
}

export interface ChoiceOption {
  value: string;
  label: string;
}

export type QuestionnaireAnswer = string | number | string[] | null;

export type QuestionnaireItem =
  | { id: string; type: 'single'; prompt: string; options: readonly ChoiceOption[]; required: boolean; layout?: 'row' | 'list' }
  | { id: string; type: 'scale'; prompt: string; options: readonly ScaleOption[]; required: boolean; unsure?: ChoiceOption }
  | {
      id: string;
      type: 'multi';
      prompt: string;
      options: readonly ChoiceOption[];
      required: boolean;
      maxSelections?: number;
      /** Selecting one of these clears every other selection, and selecting anything else clears these. */
      exclusive?: readonly string[];
      /** Shuffle the non-exclusive options once per session. Exclusive options stay last. */
      shuffle?: boolean;
    }
  | { id: string; type: 'text'; prompt: string; placeholder?: string; required: boolean; maxLength: number };

export interface QuestionnaireSection {
  heading: string;
  intro: string;
  items: readonly QuestionnaireItem[];
}

export interface ItemTiming {
  shownAt: string;
  firstResponseAt: string | null;
  lastResponseAt: string | null;
  submittedAt: string | null;
  /** ms from first display to first selection */
  firstResponseMs: number | null;
  /** ms from first display to the Continue click */
  submitMs: number | null;
  changes: number;
}

export interface WillingnessResponse extends ItemTiming {
  stimulusId: string;
  position: number;
  displayedTags: string[];
  value: number | null;
}

export type PlaybackEventType =
  | 'load_start'
  | 'ready'
  | 'play'
  | 'pause'
  | 'ended'
  | 'ended_incomplete'
  | 'replay'
  | 'waiting'
  | 'error'
  | 'play_rejected'
  | 'seek_blocked'
  | 'rate_blocked'
  | 'gap_not_counted'
  | 'volume'
  | 'retry'
  | 'completed';

export interface PlaybackEvent {
  type: PlaybackEventType;
  at: string;
  mediaTime: number;
  volume: number;
  detail?: string;
}

export interface PlaybackRecord {
  duration: number | null;
  /** Merged [start, end] media-time intervals actually played. */
  intervals: [number, number][];
  coveredSeconds: number;
  coverageRatio: number;
  /** Seconds played while volume was 0 or muted (counted in coverage, flagged separately). */
  silentSeconds: number;
  playCount: number;
  pauseCount: number;
  endedCount: number;
  replayCount: number;
  errorCount: number;
  blockedSeekCount: number;
  firstPlayAt: string | null;
  completed: boolean;
  completedAt: string | null;
  events: PlaybackEvent[];
}

export interface ListeningResponse {
  stimulusId: string;
  position: number;
  presentedAt: string;
  playback: PlaybackRecord;
  liking: number | null;
  likingTiming: ItemTiming | null;
  recognition: Recognition | null;
  recognitionTiming: ItemTiming | null;
  /** When the rating questions became available (first complete playback). */
  ratingsShownAt: string | null;
  submittedAt: string | null;
}

export interface SessionAssignment {
  method: 'schedule' | 'random' | 'demo-forced';
  slot: number | null;
  /** Balanced wave (1–3). A wave is 16 keys: four in each group. */
  pair: number | null;
  code: string | null;
  seed: number | null;
  /** 1 metal+tag, 2 metal recordings only, 3 non-metal+tag, 4 non-metal only. */
  group?: 1 | 2 | 3 | 4 | null;
  recordingGroup?: 'metal' | 'nonmetal' | null;
}

export interface Session {
  schema: 1;
  assignment: SessionAssignment;
  sessionId: string;
  mode: SessionMode;
  studyId: string;
  configVersion: string;
  configHash: string;
  /** Accepted audio set recorded with the session. */
  stimulusSetVersion: string | null;
  condition: ConditionId;
  conditionLabel: string;
  status: SessionStatus;
  phase: Phase;
  createdAt: string;
  updatedAt: string;
  consent: { consentedAt: string; ageConfirmed: true };
  userAgent: string;
  resumes: string[];
  stimuli: SessionStimulus[];
  preOrder: string[];
  listenOrder: string[];
  preIndex: number;
  listenIndex: number;
  playbackCheck: {
    startedAt: string;
    playedSeconds: number;
    confirmedAt: string | null;
    headphonesConfirmed: boolean;
  } | null;
  volume: number;
  willingness: Record<string, WillingnessResponse>;
  listening: Record<string, ListeningResponse>;
  background: {
    shownAt: string | null;
    submittedAt: string | null;
    /** Index into the post-study questionnaire sections. Answers survive section changes. */
    section: number;
    questionnaireVersion: string;
    /** Presented option order for shuffled multi-select items, fixed for this session. */
    optionOrders: Record<string, string[]>;
    answers: Record<string, QuestionnaireAnswer>;
  };
  completedAt: string | null;
}
