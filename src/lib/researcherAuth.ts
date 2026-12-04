import { timingSafeEqual } from 'node:crypto';

/** Used when RESEARCHER_KEY is not set on the host. */
export const DEFAULT_RESEARCHER_KEY = 'ZXNYH8JY';

export function researcherKey(): string {
  return process.env.RESEARCHER_KEY?.trim() || DEFAULT_RESEARCHER_KEY;
}

export function keyMatches(expected: string, given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
