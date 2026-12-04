import { STUDY } from '../config/study';
import { STIMULUS_CANDIDATES } from '../config/stimuli';
import { DEMO_STIMULI } from '../config/demo';
import { fnv1a } from './hash';
import { buildGroupSchedule, type RecordingGroupId } from './schedule';
import { LocalStorageStore, MemoryStorage, type SessionStore } from './storage';
import type { SessionMode, StimulusConfig } from './types';
import { findPlaceholders, validateStimuli, type StimulusValidation } from './validation';

function browserStorage(): Storage {
  try {
    const probe = '__mps_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return new MemoryStorage();
  }
}

const storage = typeof window !== 'undefined' ? browserStorage() : new MemoryStorage();
export const storageIsPersistent = typeof window !== 'undefined' && storage === window.localStorage;

/** Swap this for a server-backed SessionStore to collect data across devices. */
export const store: SessionStore = new LocalStorageStore(storage);

export const SCHEDULE = buildGroupSchedule({ seed: STUDY.assignment.seed });

const SELECTION_KEY = 'mps:v1:selection-override';

/** Researcher's device-local choice of enabled stimuli (overrides `enabled` in the config file). */
export function getSelectionOverride(): string[] | null {
  try {
    const raw = storage.getItem(SELECTION_KEY);
    return raw ? (JSON.parse(raw) as string[]) : null;
  } catch {
    return null;
  }
}

export function setSelectionOverride(ids: string[] | null) {
  if (ids) storage.setItem(SELECTION_KEY, JSON.stringify(ids));
  else storage.removeItem(SELECTION_KEY);
}

export function effectiveCandidates(): StimulusConfig[] {
  const override = getSelectionOverride();
  if (!override) return STIMULUS_CANDIDATES;
  return STIMULUS_CANDIDATES.map((s) => ({ ...s, enabled: override.includes(s.id) }));
}

export function stimuliForMode(mode: SessionMode): StimulusConfig[] {
  return mode === 'demo' ? DEMO_STIMULI : STIMULUS_CANDIDATES;
}

/** The four songs a personal link plays, in the order the Latin square indexes. */
export function stimuliForRecordingGroup(group: RecordingGroupId): StimulusConfig[] {
  return STIMULUS_CANDIDATES.filter((s) => s.recordingGroup === group);
}

const conditionTags = Object.values(STUDY.conditions)
  .map((c) => c.extraTag)
  .filter((t): t is string => !!t);

export function validateMode(mode: SessionMode): StimulusValidation {
  const stimuli = stimuliForMode(mode);
  return validateStimuli(stimuli, {
    required: mode === 'demo' ? STUDY.tracksPerParticipant : stimuli.length,
    conditionTags,
    allowGenerated: mode === 'demo',
    descriptiveTagCount: STUDY.descriptiveTagCount,
  });
}

export interface Readiness {
  ok: boolean;
  stimuli: StimulusValidation;
  placeholders: string[];
  storageWarning: string | null;
}

export function liveReadiness(): Readiness {
  const stimuli = validateMode('live');
  const placeholders = findPlaceholders(STUDY);
  const storageWarning = storageIsPersistent ? null : 'Browser storage is unavailable; progress would not survive a refresh.';
  return { ok: stimuli.ok && placeholders.length === 0 && !storageWarning, stimuli, placeholders, storageWarning };
}

export function configHash(mode: SessionMode): string {
  const stimuli = stimuliForMode(mode);
  return fnv1a(JSON.stringify({ STUDY, stimuli }));
}

/** A demo session saved before the accepted clips replaced the placeholder tones. */
export function isStaleDemoSession(session: { mode: SessionMode; configHash: string; stimuli: { audioUrl: string; descriptiveTags: string[] }[] }): boolean {
  if (session.mode !== 'demo') return false;
  if (session.configHash !== configHash('demo')) return true;
  return session.stimuli.some(
    (stimulus) => stimulus.audioUrl.startsWith('generated:') || stimulus.descriptiveTags.some((tag) => /^placeholder\b/i.test(tag)),
  );
}

/** Resolves a configured asset path against the deployed base URL. */
export function resolveAssetUrl(url: string): string {
  if (!url || /^(https?:|data:|blob:|generated:)/i.test(url)) return url;
  return import.meta.env.BASE_URL + url.replace(/^\.?\//, '');
}
