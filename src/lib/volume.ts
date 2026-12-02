let cached: boolean | null = null;

/** iOS ignores HTMLMediaElement.volume; detect that so a dead slider isn't shown. */
export function volumeIsAdjustable(): boolean {
  if (cached !== null) return cached;
  try {
    const probe = new Audio();
    probe.volume = 0.5;
    cached = Math.abs(probe.volume - 0.5) < 0.01;
  } catch {
    cached = false;
  }
  return cached;
}
