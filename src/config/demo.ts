/**
 * DEMO MODE CONTENT — for testing the interface only.
 *
 * Tags are deliberately generic placeholders and the audio is a synthesized
 * tone pattern generated in the browser. None of this is research material,
 * and it is never substituted into live sessions.
 */
import type { StimulusConfig } from '../lib/types';

/** Demo excerpts are short so the whole flow can be clicked through quickly. */
export const DEMO_EXCERPT_SECONDS = 8;

export const DEMO_STIMULI: StimulusConfig[] = [1, 2, 3, 4].map((n) => ({
  id: `demo-0${n}`,
  displayTitle: `Track 0${n}`,
  audioUrl: `generated:demo-${n}`,
  artworkUrl: '',
  descriptiveTags: [`Placeholder ${n}a`, `Placeholder ${n}b`, `Placeholder ${n}c`],
  enabled: true,
}));
