import { describe, expect, it } from 'vitest';
import { STUDY } from '../config/study';
import { ratingsRows } from './export';
import { seededRng } from './random';
import { RECORDING_SETS, buildGroupSchedule, buildSchedule, findSlot, permutations, positionCounts, songsInOrder } from './schedule';
import { stimuliForRecordingGroup } from './runtime';
import { createSession } from './session';
import type { StimulusConfig } from './types';

const plan = buildSchedule({ pairs: 24, trackCount: 4, seed: 20261202 });

describe('assignment plan (48 participants)', () => {
  it('has 48 slots, 24 per condition, one of each condition per pair', () => {
    expect(plan).toHaveLength(48);
    expect(plan.filter((s) => s.condition === 'A')).toHaveLength(24);
    for (let p = 1; p <= 24; p++) {
      const pair = plan.filter((s) => s.pair === p);
      expect(pair.map((s) => s.condition).sort()).toEqual(['A', 'B']);
      expect(pair[0].preOrder).toEqual(pair[1].preOrder);
      expect(pair[0].listenOrder).toEqual(pair[1].listenOrder);
      expect(pair.map((s) => s.slot)).toEqual([2 * p - 1, 2 * p]);
    }
  });

  it('uses every one of the 24 orders exactly once per condition in each phase', () => {
    const all = permutations(4).map((p) => p.join()).sort();
    for (const c of ['A', 'B'] as const) {
      const slots = plan.filter((s) => s.condition === c);
      expect(slots.map((s) => s.preOrder.join()).sort()).toEqual(all);
      expect(slots.map((s) => s.listenOrder.join()).sort()).toEqual(all);
    }
  });

  it('puts each track in each position exactly 6 times per condition and phase', () => {
    for (const c of ['A', 'B'] as const) {
      for (const phase of ['preOrder', 'listenOrder'] as const) {
        expect(positionCounts(plan, phase, c, 4).flat().every((n) => n === 6)).toBe(true);
      }
    }
  });

  it('does not tie the listening order to the pre-listening order', () => {
    expect(plan.filter((s) => s.preOrder.join() === s.listenOrder.join()).length).toBeLessThan(10);
  });

  it('has unique, opaque codes and is reproducible from the seed', () => {
    expect(new Set(plan.map((s) => s.code)).size).toBe(48);
    expect(plan.every((s) => /^[A-HJ-NP-Z2-9]{6}$/.test(s.code))).toBe(true);
    expect(buildSchedule({ pairs: 24, trackCount: 4, seed: 20261202 })).toEqual(plan);
    expect(buildSchedule({ pairs: 24, trackCount: 4, seed: 1 })[0].code).not.toBe(plan[0].code);
  });

  it('finds slots by code regardless of case and stray characters', () => {
    const s = plan[17];
    expect(findSlot(plan, ` ${s.code.toLowerCase()} `)).toBe(s);
    expect(findSlot(plan, 'NOPE00')).toBeNull();
  });
});

describe('grouped keys (three blocks of 16)', () => {
  const keys = buildGroupSchedule({ seed: 20261202 });
  const consecutive = [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4];

  it('shuffles the 16 slots inside each block instead of recruiting one group at a time', () => {
    expect(keys).toHaveLength(48);
    for (const wave of [1, 2, 3]) {
      const block = keys.filter((s) => s.wave === wave);
      expect(block).toHaveLength(16);
      expect(block.map((s) => s.group)).not.toEqual(consecutive);
      for (const group of [1, 2, 3, 4] as const) {
        const rows = block.filter((s) => s.group === group);
        expect(rows).toHaveLength(4);
        expect(rows.map((s) => s.sequenceId).sort()).toEqual([1, 2, 3, 4]);
      }
    }
  });

  it('keeps 4, 8 and 12 people per group at the balanced stops, with each sequence repeated', () => {
    for (const stop of [16, 32, 48]) {
      const issued = keys.slice(0, stop);
      for (const group of [1, 2, 3, 4] as const) {
        const rows = issued.filter((s) => s.group === group);
        expect(rows).toHaveLength(stop / 4);
        for (const phase of ['preOrder', 'listenOrder'] as const) {
          const counts = Array.from({ length: 4 }, () => Array(4).fill(0));
          for (const row of rows) row[phase].forEach((song, pos) => counts[song][pos]++);
          expect(counts.flat().every((n) => n === stop / 16)).toBe(true);
        }
      }
    }
  });

  it('counterbalances listening order as the reverse, and each song precedes each other song once', () => {
    const expected = new Set<string>();
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) if (a !== b) expected.add(`${a}>${b}`);
    for (const group of [1, 2, 3, 4] as const) {
      const rows = keys.filter((s) => s.group === group && s.wave === 1);
      const seen = new Set<string>();
      for (const row of rows) {
        expect(row.listenOrder).toEqual([...row.preOrder].reverse());
        for (let i = 0; i < row.preOrder.length - 1; i++) seen.add(`${row.preOrder[i]}>${row.preOrder[i + 1]}`);
      }
      expect(seen).toEqual(expected);
      const listenPairs = new Set<string>();
      for (const row of rows) {
        for (let i = 0; i < row.listenOrder.length - 1; i++) listenPairs.add(`${row.listenOrder[i]}>${row.listenOrder[i + 1]}`);
      }
      expect(listenPairs).toEqual(expected);
    }
    expect(new Set(keys.map((s) => s.code)).size).toBe(48);
    expect(buildGroupSchedule({ seed: 20261202 }).map((s) => s.code)).toEqual(keys.map((s) => s.code));
  });

  it('plays the recording set named on the key, in square order', () => {
    for (const group of ['metal', 'nonmetal'] as const) {
      expect(stimuliForRecordingGroup(group).map((s) => s.id)).toEqual([...RECORDING_SETS[group]]);
    }
    const metal = stimuliForRecordingGroup('metal');
    const nonmetal = stimuliForRecordingGroup('nonmetal');
    const metalKey = keys.find((s) => s.group === 1)!;
    const nonmetalKey = keys.find((s) => s.group === 3)!;
    const sessionFor = (slot: (typeof keys)[number], stimuli: typeof metal) =>
      createSession({
        sessionId: slot.code,
        mode: 'live',
        studyId: 't',
        configVersion: '1',
        configHash: 'h',
        stimuli,
        conditions: STUDY.conditions,
        extraTagPosition: 'last',
        rng: seededRng(1),
        now: 0,
        assignment: { method: 'schedule', ...slot, seed: 20261202 },
      });
    const a = sessionFor(metalKey, metal);
    const b = sessionFor(nonmetalKey, nonmetal);
    expect(a.condition).toBe('A');
    expect(b.condition).toBe('A');
    expect(a.stimuli.map((s) => s.stimulusId)).toEqual(['S01', 'S03', 'S05', 'S09']);
    expect(b.stimuli.map((s) => s.stimulusId)).toEqual(['S02', 'S04', 'S06', 'S10']);
    expect(a.preOrder).toEqual(songsInOrder(metalKey, 'preOrder'));
    expect(b.listenOrder).toEqual(songsInOrder(nonmetalKey, 'listenOrder'));
    expect(a.stimuli[0].displayedTags).toContain('Metal');
    expect(sessionFor(keys.find((s) => s.group === 2)!, metal).stimuli[0].displayedTags).not.toContain('Metal');
  });
});

describe('sessions created from the plan', () => {
  const stimuli: StimulusConfig[] = ['s1', 's2', 's3', 's4'].map((id) => ({
    id,
    displayTitle: id,
    audioUrl: `audio/${id}.mp3`,
    artworkUrl: '',
    descriptiveTags: ['a', 'b', 'c'],
    enabled: true,
  }));

  const fromSlot = (i: number) =>
    createSession({
      sessionId: `x${i}`,
      mode: 'live',
      studyId: 't',
      configVersion: '1',
      configHash: 'h',
      stimuli,
      conditions: STUDY.conditions,
      extraTagPosition: 'last',
      rng: seededRng(i),
      now: 0,
      assignment: { method: 'schedule', ...plan[i], seed: 20261202 },
    });

  it('uses the slot condition and maps order indices to stimulus IDs', () => {
    for (let i = 0; i < plan.length; i++) {
      const s = fromSlot(i);
      expect(s.condition).toBe(plan[i].condition);
      expect(s.preOrder).toEqual(plan[i].preOrder.map((k) => stimuli[k].id));
      expect(s.listenOrder).toEqual(plan[i].listenOrder.map((k) => stimuli[k].id));
      expect(s.assignment).toMatchObject({ method: 'schedule', slot: plan[i].slot, code: plan[i].code, pair: plan[i].pair });
    }
  });

  it('exports slot, pair and code on every row', () => {
    const rows = ratingsRows([fromSlot(5)]);
    expect(rows.every((r) => r.slot === plan[5].slot && r.pair === plan[5].pair && r.assignment_code === plan[5].code && r.assignment_method === 'schedule')).toBe(true);
  });

  it('rejects orders that do not match the stimulus count', () => {
    expect(() =>
      createSession({
        sessionId: 'bad', mode: 'live', studyId: 't', configVersion: '1', configHash: 'h', stimuli: stimuli.slice(0, 3),
        conditions: STUDY.conditions, extraTagPosition: 'last', rng: seededRng(1), now: 0,
        assignment: { method: 'schedule', ...plan[0], seed: 1 },
      }),
    ).toThrow();
  });
});
