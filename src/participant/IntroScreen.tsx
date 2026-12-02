import { useState } from 'react';
import { STUDY } from '../config/study';
import { Button, Card, Checkbox } from '../components/ui';

export function IntroScreen({ onStart }: { onStart: () => Promise<void> }) {
  const t = STUDY.intro;
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t.heading}</h1>
        <div className="mt-4 max-w-2xl space-y-3 text-[15px] leading-relaxed text-muted sm:text-base">
          {t.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>
      </div>

      <Card>
        <h2 className="text-lg font-bold">{t.consentHeading}</h2>
        <ul className="mt-3 space-y-2 text-[15px] leading-relaxed text-muted">
          {t.consentText.map((p) => (
            <li key={p} className="flex gap-3">
              <span aria-hidden className="mt-2.5 size-1 shrink-0 rounded-full bg-muted" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
        <div className="mt-5 border-t border-line pt-4">
          <Checkbox checked={adult} onChange={setAdult}>
            {t.ageConfirmation}
          </Checkbox>
          <Checkbox checked={consent} onChange={setConsent}>
            {t.consentCheckbox}
          </Checkbox>
        </div>
        <div className="mt-6">
          <Button
            disabled={!adult || !consent || busy}
            onClick={async () => {
              setBusy(true);
              await onStart();
            }}
          >
            {t.startButton}
          </Button>
        </div>
      </Card>
    </div>
  );
}
