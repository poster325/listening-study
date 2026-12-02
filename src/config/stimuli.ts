/**
 * STIMULUS CANDIDATES
 *
 * Six candidates are listed while validation is ongoing. Fill in the audio
 * file, the three approved descriptive tags, and set `enabled: true` for
 * exactly four of them (STUDY.tracksPerParticipant).
 *
 * - audioUrl: put files in /public/audio and reference them as "audio/<file>".
 * - artworkUrl: optional, put files in /public/artwork ("artwork/<file>").
 *   Leave empty to use the built-in neutral artwork. Never use album covers.
 * - descriptiveTags: exactly three nonempty tags, identical in both conditions.
 *   Do not include the condition tag ("Metal") here; it is added automatically.
 * - displayTitle: nonidentifying (no artist or original song title).
 *
 * Live sessions are blocked until this list passes validation (see the
 * researcher screen at #/researcher). Demo content is defined separately in
 * src/config/demo.ts and is never used for live sessions.
 */
import type { StimulusConfig } from '../lib/types';

export const STIMULUS_CANDIDATES: StimulusConfig[] = [
  { id: 'sample-01', displayTitle: 'Track 01', audioUrl: '', artworkUrl: '', descriptiveTags: ['', '', ''], enabled: false },
  { id: 'sample-02', displayTitle: 'Track 02', audioUrl: '', artworkUrl: '', descriptiveTags: ['', '', ''], enabled: false },
  { id: 'sample-03', displayTitle: 'Track 03', audioUrl: '', artworkUrl: '', descriptiveTags: ['', '', ''], enabled: false },
  { id: 'sample-04', displayTitle: 'Track 04', audioUrl: '', artworkUrl: '', descriptiveTags: ['', '', ''], enabled: false },
  { id: 'sample-05', displayTitle: 'Track 05', audioUrl: '', artworkUrl: '', descriptiveTags: ['', '', ''], enabled: false },
  { id: 'sample-06', displayTitle: 'Track 06', audioUrl: '', artworkUrl: '', descriptiveTags: ['', '', ''], enabled: false },
];
