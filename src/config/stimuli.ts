/**
 * ACCEPTED STIMULI — accepted_stimuli_v2_2026-12-04
 *
 * Eight interview-accepted clips (pairs P01, P02, P03, P05). Pair P04 is
 * excluded, and the S07/S08 gap is intentional. Audio files live in
 * public/audio and are the exact exported MP3s.
 *
 * Each participant still hears four excerpts. The personal link chooses the
 * whole metal set (S01, S03, S05, S09) or the whole non-metal set
 * (S02, S04, S06, S10). All eight stay enabled.
 *
 * Participant screens show only displayTitle, the descriptive tags, and
 * (in condition A) the added tag "Metal". Pair, recording group, and source
 * notes are researcher-only and are not rendered.
 */
import type { StimulusConfig } from '../lib/types';

export const STIMULUS_CANDIDATES: StimulusConfig[] = [
  {
    id: 'S01',
    displayTitle: 'Track 01',
    audioUrl: 'audio/S01.mp3',
    artworkUrl: 'artwork/S01.jpg?v=2',
    descriptiveTags: ['Energetic', 'Epic'],
    enabled: true,
    recordingGroup: 'metal',
    notes: 'Pair P01. Recording group: metal. Source: Electric Sunrise - Plini. 42.37 s.',
  },
  {
    id: 'S02',
    displayTitle: 'Track 02',
    audioUrl: 'audio/S02.mp3',
    artworkUrl: 'artwork/S02.jpg?v=2',
    descriptiveTags: ['Energetic', 'Epic'],
    enabled: true,
    recordingGroup: 'nonmetal',
    notes: 'Pair P01. Recording group: non-metal. Source: Dark Model - Hope Is Never Gone. 44.54 s.',
  },
  {
    id: 'S03',
    displayTitle: 'Track 03',
    audioUrl: 'audio/S03.mp3',
    artworkUrl: 'artwork/S03.jpg?v=2',
    descriptiveTags: ['Energetic', 'Melodic'],
    enabled: true,
    recordingGroup: 'metal',
    notes: 'Pair P02. Recording group: metal. Source: Physical Education - Animals As Leaders. 43.04 s.',
  },
  {
    id: 'S04',
    displayTitle: 'Track 04',
    audioUrl: 'audio/S04.mp3',
    artworkUrl: 'artwork/S04.jpg?v=2',
    descriptiveTags: ['Energetic', 'Melodic'],
    enabled: true,
    recordingGroup: 'nonmetal',
    notes: 'Pair P02. Recording group: non-metal. Source: Dark Model - Danse Macabre (No Choir Mix). 44.80 s.',
  },
  {
    id: 'S05',
    displayTitle: 'Track 05',
    audioUrl: 'audio/S05.mp3',
    artworkUrl: 'artwork/S05.jpg?v=2',
    descriptiveTags: ['Dark', 'Energetic'],
    enabled: true,
    recordingGroup: 'metal',
    notes: 'Pair P03. Recording group: metal. Source: O.D. - Polyphia. 42.06 s.',
  },
  {
    id: 'S06',
    displayTitle: 'Track 06',
    audioUrl: 'audio/S06.mp3',
    artworkUrl: 'artwork/S06.jpg?v=2',
    descriptiveTags: ['Dark', 'Energetic'],
    enabled: true,
    recordingGroup: 'nonmetal',
    notes: 'Pair P03. Recording group: non-metal. Source: Noisia - Collider. 46.45 s.',
  },
  {
    id: 'S09',
    displayTitle: 'Track 09',
    audioUrl: 'audio/S09.mp3',
    artworkUrl: 'artwork/S09.jpg?v=2',
    descriptiveTags: ['Dark', 'Energetic'],
    enabled: true,
    recordingGroup: 'metal',
    notes: 'Pair P05. Recording group: metal. Source: Sea of Suns - The Helix Nebula. 49.46 s.',
  },
  {
    id: 'S10',
    displayTitle: 'Track 10',
    audioUrl: 'audio/S10.mp3',
    artworkUrl: 'artwork/S10.jpg?v=2',
    descriptiveTags: ['Dark', 'Energetic'],
    enabled: true,
    recordingGroup: 'nonmetal',
    notes: 'Pair P05. Recording group: non-metal. Source: Ill Effects - Traumatic. 45.03 s.',
  },
];
