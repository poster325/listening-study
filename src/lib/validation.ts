import type { StimulusConfig } from './types';

const AUDIO_EXT = /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|webm|mp4)$/i;

/** Static check of an audio source string. Loading is checked separately in the researcher view. */
export function audioSourceIssue(url: string, opts: { allowGenerated: boolean }): string | null {
  const u = url.trim();
  if (!u) return 'Audio source is empty.';
  if (u.startsWith('generated:')) {
    return opts.allowGenerated ? null : 'Generated demo audio cannot be used in a live session.';
  }
  if (/^data:audio\//i.test(u)) return null;
  let path: string;
  try {
    path = new URL(u, 'https://placeholder.invalid/').pathname;
  } catch {
    return 'Audio source is not a valid URL or path.';
  }
  if (!AUDIO_EXT.test(path)) return 'Audio source must point to an audio file (mp3, wav, ogg, m4a, aac, flac, webm, opus).';
  return null;
}

export interface StimulusValidation {
  ok: boolean;
  errors: string[];
  perStimulus: Record<string, string[]>;
  enabled: StimulusConfig[];
}

export function validateStimuli(
  candidates: readonly StimulusConfig[],
  opts: { required: number; conditionTags: string[]; allowGenerated: boolean; descriptiveTagCount?: number },
): StimulusValidation {
  const errors: string[] = [];
  const perStimulus: Record<string, string[]> = {};
  const seenIds = new Set<string>();
  const seenTitles = new Set<string>();
  const seenAudio = new Set<string>();
  const conditionTagsLower = opts.conditionTags.map((t) => t.trim().toLowerCase());

  for (const s of candidates) {
    const issues: string[] = [];
    if (!s.id.trim()) issues.push('ID is empty.');
    if (seenIds.has(s.id)) issues.push(`Duplicate ID "${s.id}".`);
    seenIds.add(s.id);

    if (s.enabled) {
      if (!s.displayTitle.trim()) issues.push('Display title is empty.');
      else if (seenTitles.has(s.displayTitle.trim())) issues.push(`Duplicate display title "${s.displayTitle}".`);
      seenTitles.add(s.displayTitle.trim());

      const audioIssue = audioSourceIssue(s.audioUrl, opts);
      if (audioIssue) issues.push(audioIssue);
      else if (seenAudio.has(s.audioUrl.trim())) issues.push('Audio source is used by another enabled stimulus.');
      seenAudio.add(s.audioUrl.trim());

      const tagCount = opts.descriptiveTagCount ?? 3;
      if (!Array.isArray(s.descriptiveTags) || s.descriptiveTags.length !== tagCount) {
        issues.push(`Exactly ${tagCount} descriptive tags are required.`);
      } else {
        const tags = s.descriptiveTags.map((t) => t.trim());
        if (tags.some((t) => !t)) issues.push(`All ${tagCount} descriptive tags must be nonempty.`);
        else if (new Set(tags.map((t) => t.toLowerCase())).size !== tags.length) issues.push('Descriptive tags must be distinct.');
        if (tags.some((t) => conditionTagsLower.includes(t.toLowerCase()))) {
          issues.push('Descriptive tags must not include the condition tag; it is added automatically.');
        }
      }
    }
    if (issues.length) perStimulus[s.id] = issues;
  }

  const enabled = candidates.filter((s) => s.enabled);
  if (enabled.length !== opts.required) {
    errors.push(`Exactly ${opts.required} stimuli must be enabled (currently ${enabled.length}).`);
  }
  const enabledWithIssues = enabled.filter((s) => perStimulus[s.id]);
  if (enabledWithIssues.length) {
    errors.push(`Enabled stimuli with problems: ${enabledWithIssues.map((s) => s.id).join(', ')}.`);
  }
  const duplicateIdIssue = Object.values(perStimulus).some((list) => list.some((i) => i.startsWith('Duplicate ID')));
  if (duplicateIdIssue) errors.push('Stimulus IDs must be unique.');

  return { ok: errors.length === 0, errors, perStimulus, enabled };
}

/** Finds unreplaced "[EDIT" placeholders anywhere in the participant text. */
export function findPlaceholders(value: unknown, path = ''): string[] {
  if (typeof value === 'string') return value.includes('[EDIT') ? [path || '(root)'] : [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findPlaceholders(v, `${path}[${i}]`));
  if (value && typeof value === 'object') {
    return Object.entries(value).flatMap(([k, v]) => findPlaceholders(v, path ? `${path}.${k}` : k));
  }
  return [];
}
