export type Interval = [number, number];

/** Adds [start, end] to a sorted list of disjoint intervals and merges overlaps. */
export function addInterval(intervals: readonly Interval[], start: number, end: number, epsilon = 0.05): Interval[] {
  if (!(end > start)) return intervals.slice() as Interval[];
  const all = [...intervals, [start, end] as Interval].sort((a, b) => a[0] - b[0]);
  const merged: Interval[] = [];
  for (const [s, e] of all) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1] + epsilon) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }
  return merged.map(([s, e]) => [round3(s), round3(e)]);
}

export function coveredSeconds(intervals: readonly Interval[], duration?: number | null): number {
  let total = 0;
  for (const [s, e] of intervals) {
    const end = duration != null && Number.isFinite(duration) ? Math.min(e, duration) : e;
    total += Math.max(0, end - Math.max(0, s));
  }
  return round3(total);
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
