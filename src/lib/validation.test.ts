import { describe, expect, it } from 'vitest';
import { STIMULUS_CANDIDATES } from '../config/stimuli';
import { DEMO_STIMULI } from '../config/demo';
import { STUDY } from '../config/study';
import { addInterval, coveredSeconds } from './coverage';
import type { StimulusConfig } from './types';
import { audioSourceIssue, findPlaceholders, validateStimuli } from './validation';

const opts = { required: 4, conditionTags: ['Metal'], allowGenerated: false };

function valid(n: number): StimulusConfig {
  return { id: `s${n}`, displayTitle: `Track 0${n}`, audioUrl: `audio/s${n}.mp3`, artworkUrl: '', descriptiveTags: ['a', 'b', 'c'], enabled: true };
}

describe('stimulus validation', () => {
  it('blocks the shipped placeholder configuration', () => {
    const v = validateStimuli(STIMULUS_CANDIDATES, opts);
    expect(v.ok).toBe(false);
    expect(v.enabled).toHaveLength(0);
  });

  it('accepts exactly four complete stimuli among six candidates', () => {
    const list = [1, 2, 3, 4, 5, 6].map(valid).map((s, i) => ({ ...s, enabled: i < 4 }));
    expect(validateStimuli(list, opts).ok).toBe(true);
  });

  it.each([
    ['empty tag', { descriptiveTags: ['a', '', 'c'] }],
    ['two tags', { descriptiveTags: ['a', 'b'] }],
    ['condition tag included', { descriptiveTags: ['a', 'b', 'metal'] }],
    ['empty audio', { audioUrl: '' }],
    ['non-audio file', { audioUrl: 'audio/readme.txt' }],
    ['generated demo audio', { audioUrl: 'generated:demo-1' }],
  ])('rejects %s', (_label, patch) => {
    const list = [1, 2, 3, 4].map(valid);
    list[2] = { ...list[2], ...patch };
    expect(validateStimuli(list, opts).ok).toBe(false);
  });

  it('rejects the wrong number of enabled stimuli', () => {
    expect(validateStimuli([1, 2, 3].map(valid), opts).ok).toBe(false);
    expect(validateStimuli([1, 2, 3, 4, 5].map(valid), opts).ok).toBe(false);
  });

  it('accepts demo content only when generated audio is allowed', () => {
    expect(validateStimuli(DEMO_STIMULI, opts).ok).toBe(false);
    expect(validateStimuli(DEMO_STIMULI, { ...opts, allowGenerated: true }).ok).toBe(true);
  });

  it('accepts common audio sources', () => {
    for (const u of ['audio/a.mp3', '/audio/a.wav', 'https://cdn.example.org/x/a.m4a?v=2', 'data:audio/wav;base64,AAA']) {
      expect(audioSourceIssue(u, { allowGenerated: false })).toBeNull();
    }
  });

  it('flags unreplaced consent/debrief placeholders', () => {
    expect(findPlaceholders(STUDY).length).toBeGreaterThan(0);
    expect(findPlaceholders({ a: ['ok', 'also ok'] })).toEqual([]);
  });
});

describe('playback coverage', () => {
  it('merges contiguous ticks and keeps gaps', () => {
    let iv = addInterval([], 0, 0.25);
    iv = addInterval(iv, 0.25, 0.5);
    iv = addInterval(iv, 20, 30);
    expect(iv).toEqual([[0, 0.5], [20, 30]]);
    expect(coveredSeconds(iv)).toBe(10.5);
  });

  it('does not double count replays and clamps to duration', () => {
    let iv = addInterval([], 0, 50);
    iv = addInterval(iv, 0, 50.2);
    expect(coveredSeconds(iv, 50)).toBe(50);
  });

  it('fills gaps when a missed section is replayed', () => {
    let iv = addInterval([], 0, 20);
    iv = addInterval(iv, 30, 50);
    expect(coveredSeconds(iv, 50) / 50).toBeLessThan(STUDY.completionCoverage);
    iv = addInterval(iv, 0, 50);
    expect(coveredSeconds(iv, 50) / 50).toBe(1);
  });
});
