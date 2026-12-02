import { seededRng, shuffle, type Rng } from './random';
import type { ConditionId } from './types';

export interface ScheduleSlot {
  /** 1-based, in recommended issuing order. */
  slot: number;
  /** Slots 2k-1 and 2k form pair k: same orders, one per condition. */
  pair: number;
  code: string;
  condition: ConditionId;
  /** Indices into the enabled stimulus list (config order). */
  preOrder: number[];
  listenOrder: number[];
}

export function permutations(n: number): number[][] {
  if (n <= 1) return [Array.from({ length: n }, (_, i) => i)];
  const out: number[][] = [];
  for (const rest of permutations(n - 1)) {
    for (let i = 0; i <= rest.length; i++) out.push([...rest.slice(0, i), n - 1, ...rest.slice(i)]);
  }
  return out;
}

/** Shuffled copies of `items` concatenated until `count` long, so every item is used as evenly as possible. */
function evenDraw<T>(items: readonly T[], count: number, rng: Rng): T[] {
  const out: T[] = [];
  while (out.length < count) out.push(...shuffle(items, rng));
  return out.slice(0, count);
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * Builds the assignment plan. With 4 tracks and 24 pairs, every one of the
 * 24 possible orders appears exactly once per condition in each phase, so each
 * track sits in each position exactly 6 times per condition. Pre-listening and
 * listening orders are drawn independently. Fully determined by `seed`.
 */
export function buildSchedule(opts: { pairs: number; trackCount: number; seed: number }): ScheduleSlot[] {
  const rng = seededRng(opts.seed);
  const perms = permutations(opts.trackCount);
  const pre = evenDraw(perms, opts.pairs, rng);
  const listen = evenDraw(perms, opts.pairs, rng);

  const codeRng = seededRng((opts.seed ^ 0x9e3779b9) >>> 0);
  const used = new Set<string>();
  const newCode = () => {
    for (;;) {
      let c = '';
      for (let i = 0; i < 6; i++) c += CODE_ALPHABET[Math.floor(codeRng() * CODE_ALPHABET.length)];
      if (!used.has(c)) {
        used.add(c);
        return c;
      }
    }
  };

  const slots: ScheduleSlot[] = [];
  for (let k = 0; k < opts.pairs; k++) {
    const first: ConditionId = rng() < 0.5 ? 'A' : 'B';
    const second: ConditionId = first === 'A' ? 'B' : 'A';
    for (const condition of [first, second]) {
      slots.push({ slot: slots.length + 1, pair: k + 1, code: newCode(), condition, preOrder: pre[k], listenOrder: listen[k] });
    }
  }
  return slots;
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function findSlot(schedule: readonly ScheduleSlot[], code: string): ScheduleSlot | null {
  const c = normalizeCode(code);
  return schedule.find((s) => s.code === c) ?? null;
}

/** Counts how often each track index lands in each position, per condition and phase. */
export function positionCounts(schedule: readonly ScheduleSlot[], phase: 'preOrder' | 'listenOrder', condition: ConditionId, trackCount: number): number[][] {
  const counts = Array.from({ length: trackCount }, () => Array(trackCount).fill(0) as number[]);
  for (const s of schedule) {
    if (s.condition !== condition) continue;
    s[phase].forEach((track, pos) => counts[track][pos]++);
  }
  return counts;
}
