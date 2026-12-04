/**
 * DEMO MODE — a preview of the metal recording set.
 *
 * A personal link opened in demo plays that link's own set instead.
 * Sessions are stored with mode = demo and are left out of live exports
 * unless the researcher includes them. The sound check still uses a
 * generated tone.
 */
import { STIMULUS_CANDIDATES } from './stimuli';
import type { StimulusConfig } from '../lib/types';

/** Length of the generated sound-check tone. Study clips use their own files. */
export const DEMO_EXCERPT_SECONDS = 8;

export const DEMO_STIMULI: StimulusConfig[] = STIMULUS_CANDIDATES.filter((s) => s.recordingGroup === 'metal');
