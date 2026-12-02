import { useState } from 'react';
import { STUDY } from '../config/study';
import { Button, ChoiceQuestion, ScaleQuestion } from '../components/ui';
import { missingBackground, setBackgroundAnswer, submitBackground } from '../lib/session';
import type { BackgroundItem, Session } from '../lib/types';
import type { Updater } from './ParticipantApp';

export function BackgroundScreen({ session, update }: { session: Session; update: Updater }) {
  const t = STUDY.background;
  const items = t.items;
  const answers = session.background.answers;
  const missing = missingBackground(session, items);
  const [submitting, setSubmitting] = useState(false);

  const set = (itemId: string, value: string | number | null) => update((s, now) => setBackgroundAnswer(s, itemId, value, now));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{t.heading}</h1>
        <p className="mt-3 text-[15px] text-muted sm:text-base">{t.intro}</p>
      </div>
      <div className="divide-y divide-line rounded-xl bg-surface">
        {items.map((item) => (
          <div key={item.id} className="p-5 sm:p-8">
            <Item item={item} value={answers[item.id] ?? null} onChange={(v) => set(item.id, v)} />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-4 p-5 sm:p-8">
          <Button
            disabled={missing.length > 0 || submitting}
            onClick={() => {
              setSubmitting(true);
              update((s, now) => submitBackground(s, items, now));
            }}
          >
            {t.submitLabel}
          </Button>
          {missing.length > 0 && <span className="text-sm text-subtle">Please answer all questions that are not marked optional.</span>}
        </div>
      </div>
    </div>
  );
}

function Item({ item, value, onChange }: { item: BackgroundItem; value: string | number | null; onChange: (v: string | number | null) => void }) {
  if (item.type === 'scale') {
    return <ScaleQuestion question={item.prompt} options={item.options} value={typeof value === 'number' ? value : null} onChange={onChange} />;
  }
  if (item.type === 'choice') {
    return <ChoiceQuestion question={item.prompt} options={item.options} value={typeof value === 'string' ? value : null} onChange={onChange} />;
  }
  return (
    <label className="block">
      <span className="mb-3 block text-base font-semibold sm:text-lg">{item.prompt}</span>
      <textarea
        rows={3}
        maxLength={item.maxLength}
        placeholder={item.placeholder}
        defaultValue={typeof value === 'string' ? value : ''}
        onBlur={(e) => onChange(e.target.value.trim() || null)}
        onChange={(e) => onChange(e.target.value || null)}
        className="w-full resize-y rounded-lg border border-transparent bg-elevated px-4 py-3 text-[15px] text-white placeholder:text-subtle focus:border-white/40 focus:outline-none"
      />
    </label>
  );
}
