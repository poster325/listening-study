import { useState } from 'react';
import { STUDY } from '../config/study';
import { Button, CheckQuestion, ChoiceQuestion, ScaleQuestion } from '../components/ui';
import { applyMultiToggle, orderedOptions } from '../lib/questionnaire';
import { missingBackground, setBackgroundAnswer, setBackgroundSection, submitBackground } from '../lib/session';
import type { QuestionnaireAnswer, QuestionnaireItem, Session } from '../lib/types';
import type { Updater } from './ParticipantApp';

export function BackgroundScreen({ session, update }: { session: Session; update: Updater }) {
  const t = STUDY.background;
  const sections = t.sections;
  const index = Math.min(sections.length - 1, Math.max(0, session.background.section ?? 0));
  const section = sections[index];
  const items = section.items;
  const answers = session.background.answers;
  const missing = missingBackground(session, items);
  const last = index === sections.length - 1;
  const [submitting, setSubmitting] = useState(false);

  const set = (itemId: string, value: QuestionnaireAnswer) =>
    update((s, now) => setBackgroundAnswer(s, itemId, value, sections.flatMap((entry) => [...entry.items]), now));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-muted">
          {index + 1} {STUDY.common.of} {sections.length}
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{section.heading}</h1>
        <p className="mt-3 text-[15px] text-muted sm:text-base">{section.intro}</p>
      </div>
      <div className="divide-y divide-line rounded-xl bg-surface">
        {items.map((item) => (
          <div key={item.id} className="p-5 sm:p-8">
            <Item
              item={item}
              value={answers[item.id] ?? null}
              optionOrder={session.background.optionOrders?.[item.id]}
              onChange={(value) => set(item.id, value)}
            />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-4 p-5 sm:p-8">
          {index > 0 && (
            <Button variant="secondary" onClick={() => update((s, now) => setBackgroundSection(s, index - 1, sections, now))}>
              {t.backLabel}
            </Button>
          )}
          {last ? (
            <Button
              disabled={missing.length > 0 || submitting}
              onClick={() => {
                setSubmitting(true);
                update((s, now) => submitBackground(s, sections, now));
              }}
            >
              {t.submitLabel}
            </Button>
          ) : (
            <Button disabled={missing.length > 0} onClick={() => update((s, now) => setBackgroundSection(s, index + 1, sections, now))}>
              {t.continueLabel}
            </Button>
          )}
          {missing.length > 0 && (
            <span role="status" className="text-sm text-subtle">
              Please answer all questions that are not marked optional.
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function Item({
  item,
  value,
  optionOrder,
  onChange,
}: {
  item: QuestionnaireItem;
  value: QuestionnaireAnswer;
  optionOrder?: readonly string[];
  onChange: (value: QuestionnaireAnswer) => void;
}) {
  if (item.type === 'scale') {
    return (
      <ScaleQuestion
        question={item.prompt}
        options={item.options}
        required={item.required}
        value={typeof value === 'number' ? value : null}
        onChange={onChange}
        unsure={item.unsure}
        unsureSelected={item.unsure != null && value === item.unsure.value}
        onUnsure={item.unsure ? () => onChange(item.unsure!.value) : undefined}
      />
    );
  }
  if (item.type === 'single') {
    return (
      <ChoiceQuestion
        question={item.prompt}
        options={item.options}
        layout={item.layout ?? 'list'}
        required={item.required}
        value={typeof value === 'string' ? value : null}
        onChange={onChange}
      />
    );
  }
  if (item.type === 'multi') {
    const selected = Array.isArray(value) ? value : [];
    return (
      <CheckQuestion
        question={item.prompt}
        options={orderedOptions(item, optionOrder)}
        value={selected}
        required={item.required}
        maxSelections={item.maxSelections}
        exclusive={item.exclusive}
        onToggle={(option) => {
          try {
            onChange(applyMultiToggle(selected, option, item));
          } catch {
            // The limit is also enforced by disabling extra checkboxes.
          }
        }}
      />
    );
  }
  const text = typeof value === 'string' ? value : '';
  return (
    <label className="block">
      <span className="mb-3 block text-base leading-snug font-semibold sm:text-lg">{item.prompt}</span>
      <textarea
        rows={3}
        maxLength={item.maxLength}
        autoComplete="off"
        value={text}
        aria-required={item.required || undefined}
        onChange={(e) => onChange(e.target.value)}
        className="w-full resize-y rounded-lg border border-transparent bg-elevated px-4 py-3 text-[15px] text-white placeholder:text-subtle focus:border-white/40 focus:outline-none"
      />
      <span className="mt-1 block text-right text-xs text-subtle">
        {text.length}/{item.maxLength}
      </span>
    </label>
  );
}
