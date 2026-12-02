import { describe, expect, it } from 'vitest';
import { STUDY } from '../config/study';
import { ratingsRows } from './export';
import { seededRng } from './random';
import { buildSchedule, findSlot, permutations, positionCounts } from './schedule';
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
