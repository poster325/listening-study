import { seededRng, shuffle, type Rng } from './random';
import type { ConditionId } from './types';

export type RecordingGroupId = 'metal' | 'nonmetal';

export interface ScheduleSlot {
  /** 1-based, in recommended issuing order. */
  slot: number;
  /**
   * In the grouped plan this is the wave (1–3).
   * In the older all-orders plan, slots 2k-1 and 2k form pair k.
   */
  pair: number;
  code: string;
  condition: ConditionId;
  /** Indices into that slot's four-song list. */
  preOrder: number[];
  listenOrder: number[];
  /** 1–3. Each block is 16 keys. Finish a block before stopping. */
  wave?: number;
  /** 1 metal+tag, 2 tags only + metal, 3 metal+tag + non-metal, 4 tags only + non-metal. */
  group?: 1 | 2 | 3 | 4;
  recordingGroup?: RecordingGroupId;
  /** 1–4. The same id is the same first-impressions sequence, and its reversed listening sequence. */
  sequenceId?: 1 | 2 | 3 | 4;
}

/** Song ids in the order the Latin-square indices refer to. */
export const RECORDING_SETS: Record<RecordingGroupId, readonly string[]> = {
  metal: ['S01', 'S03', 'S05', 'S09'],
  nonmetal: ['S02', 'S04', 'S06', 'S10'],
};

export const GROUP_LABELS: Record<1 | 2 | 3 | 4, string> = {
  1: 'Metal tag + metal recordings',
  2: 'Descriptive tags only + metal recordings',
  3: 'Metal tag + non-metal recordings',
  4: 'Descriptive tags only + non-metal recordings',
};

/**
 * Williams Latin square for four songs. Each song is in each position once,
 * and each song is preceded by each other song once.
 */
export const LATIN_SQUARE: readonly (readonly number[])[] = [
  [0, 3, 1, 2],
  [1, 0, 2, 3],
  [2, 1, 3, 0],
  [3, 2, 0, 1],
];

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

const GROUPS: readonly { group: 1 | 2 | 3 | 4; condition: ConditionId; recordingGroup: RecordingGroupId }[] = [
  { group: 1, condition: 'A', recordingGroup: 'metal' },
  { group: 2, condition: 'B', recordingGroup: 'metal' },
  { group: 3, condition: 'A', recordingGroup: 'nonmetal' },
  { group: 4, condition: 'B', recordingGroup: 'nonmetal' },
];

export function recordingPoolLabel(group: RecordingGroupId | undefined): string {
  return group === 'nonmetal' ? 'Non-metal' : 'Metal';
}

export function tagConditionLabel(condition: ConditionId): string {
  return condition === 'A' ? 'Metal + descriptive tags' : 'Descriptive tags only';
}

/**
 * 48 personal keys in three blocks of 16. Each block holds every group once
 * for every Latin-square sequence. Inside a block, issue order is a seeded
 * shuffle, so arriving people are not taken from one group and then the next.
 * Stopping after 16, 32, or 48 keys leaves 4, 8, or 12 people in each group.
 * Listening order is the reverse of the first-impressions order: a
 * counterbalance, not a second independent draw. The same square is used in
 * every group.
 */
export function buildGroupSchedule(opts: { seed: number; waves?: number }): ScheduleSlot[] {
  const waves = opts.waves ?? 3;
  const orderRng = seededRng(opts.seed);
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
  for (let wave = 0; wave < waves; wave++) {
    const block: ScheduleSlot[] = [];
    for (const g of GROUPS) {
      for (let row = 0; row < LATIN_SQUARE.length; row++) {
        const preOrder = [...LATIN_SQUARE[row]];
        block.push({
          slot: 0,
          pair: wave + 1,
          wave: wave + 1,
          group: g.group,
          sequenceId: (row + 1) as 1 | 2 | 3 | 4,
          recordingGroup: g.recordingGroup,
          code: '',
          condition: g.condition,
          preOrder,
          listenOrder: [...preOrder].reverse(),
        });
      }
    }
    for (const cell of shuffle(block, orderRng)) {
      slots.push({ ...cell, slot: slots.length + 1, code: newCode() });
    }
  }
  return slots;
}

export function songsInOrder(slot: ScheduleSlot, phase: 'preOrder' | 'listenOrder'): string[] {
  const ids = slot.recordingGroup ? RECORDING_SETS[slot.recordingGroup] : [];
  return slot[phase].map((i) => ids[i] ?? `#${i + 1}`);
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
