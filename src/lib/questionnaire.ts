import type { ChoiceOption, QuestionnaireAnswer, QuestionnaireItem, QuestionnaireSection } from './types';
import { fnv1a } from './hash';
import { seededRng, shuffle } from './random';

/** Recorded with every session. Not shown to participants. */
export const QUESTIONNAIRE_VERSION = 'post_study_v2';

export class QuestionnaireError extends Error {}

export interface ShuffleSpec {
  id: string;
  values: string[];
  fixedLast: string[];
}

type MultiItem = Extract<QuestionnaireItem, { type: 'multi' }>;

export function allItems(sections: readonly QuestionnaireSection[]): QuestionnaireItem[] {
  return sections.flatMap((section) => [...section.items]);
}

/** Specs for multi-select items whose non-exclusive options are shuffled once per session. */
export function shuffleSpecs(sections: readonly QuestionnaireSection[]): ShuffleSpec[] {
  const specs: ShuffleSpec[] = [];
  for (const section of sections) {
    for (const item of section.items) {
      if (item.type !== 'multi' || !item.shuffle) continue;
      const fixed = new Set(item.exclusive ?? []);
      specs.push({
        id: item.id,
        values: item.options.filter((o) => !fixed.has(o.value)).map((o) => o.value),
        fixedLast: item.options.filter((o) => fixed.has(o.value)).map((o) => o.value),
      });
    }
  }
  return specs;
}

/** Stable per session id. Does not use the condition or the trial-order RNG. */
export function buildOptionOrders(sessionId: string, specs: readonly ShuffleSpec[]): Record<string, string[]> {
  const orders: Record<string, string[]> = {};
  for (const spec of specs) {
    const seed = Number.parseInt(fnv1a(`${sessionId}:${spec.id}`), 16);
    orders[spec.id] = [...shuffle(spec.values, seededRng(seed)), ...spec.fixedLast];
  }
  return orders;
}

export function orderedOptions(item: MultiItem, stored?: readonly string[]): ChoiceOption[] {
  const byValue = new Map(item.options.map((o) => [o.value, o]));
  if (!stored || stored.length !== item.options.length || stored.some((value) => !byValue.has(value))) return [...item.options];
  return stored.map((value) => byValue.get(value)!);
}

export function hasAnswer(item: QuestionnaireItem, value: QuestionnaireAnswer | undefined): boolean {
  if (value == null) return false;
  if (item.type === 'text') return typeof value === 'string' && value.trim().length > 0;
  if (item.type === 'multi') return Array.isArray(value) && value.length > 0;
  if (item.type === 'scale') {
    if (typeof value === 'number') return item.options.some((o) => o.value === value);
    return item.unsure != null && value === item.unsure.value;
  }
  return typeof value === 'string' && item.options.some((o) => o.value === value);
}

/**
 * Next checkbox selection after toggling one option.
 * Exclusive options cannot be combined with anything else.
 * Throws when the selection would pass a maximum.
 */
export function applyMultiToggle(current: readonly string[], option: string, item: MultiItem): string[] {
  const allowed = new Set(item.options.map((o) => o.value));
  if (!allowed.has(option)) throw new QuestionnaireError('Unknown option.');
  const exclusive = new Set(item.exclusive ?? []);
  const cur = current.filter((value) => allowed.has(value));
  if (cur.includes(option)) return cur.filter((value) => value !== option);
  if (exclusive.has(option)) return [option];
  const next = cur.filter((value) => !exclusive.has(value));
  if (item.maxSelections != null && next.length >= item.maxSelections) {
    throw new QuestionnaireError(`Select at most ${item.maxSelections}.`);
  }
  return [...next, option];
}

export function normalizeAnswer(item: QuestionnaireItem, value: QuestionnaireAnswer, presented?: readonly string[]): QuestionnaireAnswer {
  if (value == null) return null;
  if (item.type === 'text') {
    if (typeof value !== 'string') throw new QuestionnaireError('Enter text.');
    if (value.length > item.maxLength) throw new QuestionnaireError(`Use at most ${item.maxLength} characters.`);
    return value;
  }
  if (item.type === 'single') {
    if (typeof value !== 'string' || !item.options.some((o) => o.value === value)) throw new QuestionnaireError('Choose one option.');
    return value;
  }
  if (item.type === 'scale') {
    if (typeof value === 'number' && item.options.some((o) => o.value === value)) return value;
    if (typeof value === 'string' && item.unsure && value === item.unsure.value) return value;
    throw new QuestionnaireError('Choose a point on the scale.');
  }
  return normalizeMulti(item, value, presented);
}

function normalizeMulti(item: MultiItem, value: QuestionnaireAnswer, presented?: readonly string[]): string[] {
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) throw new QuestionnaireError('Choose from the list.');
  const allowed = new Set(item.options.map((o) => o.value));
  if (value.some((entry) => !allowed.has(entry))) throw new QuestionnaireError('Unknown option.');
  const unique = [...new Set(value)];
  const exclusive = new Set(item.exclusive ?? []);
  const exclusiveChosen = unique.filter((entry) => exclusive.has(entry));
  if (exclusiveChosen.length > 1 || (exclusiveChosen.length === 1 && unique.length > 1)) {
    throw new QuestionnaireError('That choice cannot be combined with other options.');
  }
  if (item.maxSelections != null && unique.length > item.maxSelections) {
    throw new QuestionnaireError(`Select at most ${item.maxSelections}.`);
  }
  const order = presented && presented.length === item.options.length ? presented : item.options.map((o) => o.value);
  const chosen = new Set(unique);
  return order.filter((entry) => chosen.has(entry));
}

/** Trim optional text when the questionnaire is submitted. Whitespace-only answers are stored as unanswered. */
export function commitTextAnswers(
  answers: Readonly<Record<string, QuestionnaireAnswer>>,
  items: readonly QuestionnaireItem[],
): Record<string, QuestionnaireAnswer> {
  const next: Record<string, QuestionnaireAnswer> = { ...answers };
  for (const item of items) {
    if (item.type !== 'text') continue;
    const value = next[item.id];
    next[item.id] = typeof value === 'string' && value.trim() ? value.trim() : null;
  }
  return next;
}
