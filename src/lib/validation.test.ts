import { describe, expect, it } from 'vitest';
import { STIMULUS_CANDIDATES } from '../config/stimuli';
import { DEMO_STIMULI } from '../config/demo';
import { STUDY } from '../config/study';
import { addInterval, coveredSeconds } from './coverage';
import type { StimulusConfig } from './types';
import { configHash, isStaleDemoSession } from './runtime';
import { audioSourceIssue, findPlaceholders, validateStimuli } from './validation';

const opts = { required: 4, conditionTags: ['Metal'], allowGenerated: false };

function valid(n: number): StimulusConfig {
  return { id: `s${n}`, displayTitle: `Track 0${n}`, audioUrl: `audio/s${n}.mp3`, artworkUrl: '', descriptiveTags: ['a', 'b', 'c'], enabled: true };
}

describe('stimulus validation', () => {
  it('accepts the eight accepted clips, all enabled', () => {
    expect(STIMULUS_CANDIDATES.map((s) => s.id)).toEqual(['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S09', 'S10']);
    expect(STIMULUS_CANDIDATES.filter((s) => s.recordingGroup === 'metal').map((s) => s.id)).toEqual(['S01', 'S03', 'S05', 'S09']);
    expect(STIMULUS_CANDIDATES.filter((s) => s.recordingGroup === 'nonmetal').map((s) => s.id)).toEqual(['S02', 'S04', 'S06', 'S10']);
    const v = validateStimuli(STIMULUS_CANDIDATES, { ...opts, required: 8, descriptiveTagCount: STUDY.descriptiveTagCount });
    expect(v.ok).toBe(true);
    expect(v.enabled).toHaveLength(8);
    for (const s of STIMULUS_CANDIDATES) {
      expect(s.audioUrl).toBe(`audio/${s.id}.mp3`);
      expect(s.descriptiveTags).toHaveLength(2);
      expect(s.descriptiveTags.map((t) => t.toLowerCase())).not.toContain('metal');
    }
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

  it('uses the metal set for demo playback', () => {
    expect(DEMO_STIMULI.map((s) => s.id)).toEqual(['S01', 'S03', 'S05', 'S09']);
    expect(DEMO_STIMULI.every((s) => s.audioUrl.endsWith('.mp3'))).toBe(true);
    expect(validateStimuli(DEMO_STIMULI, { ...opts, descriptiveTagCount: 2 }).ok).toBe(true);
    expect(validateStimuli(DEMO_STIMULI, { ...opts, allowGenerated: true, descriptiveTagCount: 2 }).ok).toBe(true);
  });

  it('discards a demo session that still has placeholder clips', () => {
    const current = {
      mode: 'demo' as const,
      configHash: configHash('demo'),
      stimuli: DEMO_STIMULI.map((s) => ({ audioUrl: s.audioUrl, descriptiveTags: [...s.descriptiveTags] })),
    };
    expect(isStaleDemoSession(current)).toBe(false);
    expect(isStaleDemoSession({ ...current, configHash: 'old' })).toBe(true);
    expect(
      isStaleDemoSession({
        ...current,
        stimuli: [{ audioUrl: 'generated:demo-1', descriptiveTags: ['Placeholder 1a', 'Placeholder 1b'] }],
      }),
    ).toBe(true);
    expect(isStaleDemoSession({ ...current, mode: 'live' })).toBe(false);
  });

  it('accepts common audio sources', () => {
    for (const u of ['audio/a.mp3', '/audio/a.wav', 'https://cdn.example.org/x/a.m4a?v=2', 'data:audio/wav;base64,AAA']) {
      expect(audioSourceIssue(u, { allowGenerated: false })).toBeNull();
    }
  });

  it('flags unreplaced consent/debrief placeholders', () => {
    expect(findPlaceholders(STUDY)).toEqual([]);
    expect(findPlaceholders({ a: ['ok', '[EDIT: x]'] })).toEqual(['a[1]']);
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
