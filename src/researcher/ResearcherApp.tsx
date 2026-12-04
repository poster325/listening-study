import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STUDY } from '../config/study';
import { STIMULUS_CANDIDATES } from '../config/stimuli';
import { Button, Checkbox, LogoMark, cx } from '../components/ui';
import { RATINGS_COLUMNS, downloadText, ratingsRows, sessionColumns, sessionRows, toCsv, toJson } from '../lib/export';
import { allItems } from '../lib/questionnaire';
import { positionCounts } from '../lib/schedule';
import {
  SCHEDULE,
  configHash,
  effectiveCandidates,
  getSelectionOverride,
  liveReadiness,
  resolveAssetUrl,
  setSelectionOverride,
  storageIsPersistent,
  store,
} from '../lib/runtime';
import type { ConditionId, Session, StimulusConfig } from '../lib/types';

export function ResearcherApp() {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [override, setOverride] = useState(getSelectionOverride());
  const [draft, setDraft] = useState<string[]>(() => effectiveCandidates().filter((s) => s.enabled).map((s) => s.id));
  const [includeDemo, setIncludeDemo] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(() => store.list().then(setSessions), []);
  useEffect(() => {
    refresh();
    const onStorage = () => refresh();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  // Recomputed whenever the device-local selection override changes.
  const readiness = useMemo(() => liveReadiness(), [override]);
  const candidates = useMemo(() => effectiveCandidates(), [override]);

  const liveSessions = sessions.filter((s) => s.mode === 'live');
  const demoSessions = sessions.filter((s) => s.mode === 'demo');
  const exportSet = includeDemo ? sessions : liveSessions;

  const stamp = () => new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const exportRatings = () => downloadText(`${STUDY.studyId}_ratings_${stamp()}.csv`, toCsv(ratingsRows(exportSet), RATINGS_COLUMNS), 'text/csv;charset=utf-8');
  const postStudyItems = allItems(STUDY.background.sections);
  const exportSessions = () =>
    downloadText(`${STUDY.studyId}_sessions_${stamp()}.csv`, toCsv(sessionRows(exportSet, postStudyItems), sessionColumns(postStudyItems)), 'text/csv;charset=utf-8');
  const exportJson = () =>
    downloadText(
      `${STUDY.studyId}_sessions_${stamp()}.json`,
      toJson(exportSet, { studyId: STUDY.studyId, configVersion: STUDY.version, includesDemo: includeDemo, storage: 'browser-localStorage (this device only)' }),
      'application/json',
    );

  const openDemo = async (condition: ConditionId) => {
    await store.setActive('demo', null);
    window.location.hash = `#/demo?condition=${condition}`;
  };

  const saveSelection = () => {
    setSelectionOverride(draft);
    setOverride(draft);
    setMessage('Selection saved for this device.');
  };
  const clearSelection = () => {
    setSelectionOverride(null);
    setOverride(null);
    setDraft(STIMULUS_CANDIDATES.filter((s) => s.enabled).map((s) => s.id));
    setMessage('Using the selection from src/config/stimuli.ts.');
  };

  const newParticipant = async () => {
    const active = await store.loadActive('live');
    const note = active && active.status !== 'completed' ? ' The current session is incomplete; it stays in the data marked as in_progress.' : '';
    if (!window.confirm(`Prepare this device for a new participant?${note}`)) return;
    await store.setActive('live', null);
    setMessage('Ready for a new participant. Open the participant link to begin.');
    refresh();
  };

  const deleteData = async (mode: 'demo' | 'live') => {
    const label = mode === 'demo' ? 'demo' : 'LIVE';
    if (mode === 'live' && window.prompt('Type DELETE to permanently remove all live sessions stored on this device.') !== 'DELETE') return;
    if (mode === 'demo' && !window.confirm('Delete all demo sessions on this device?')) return;
    const n = await store.deleteSessions((s) => s.mode === mode);
    setMessage(`Deleted ${n} ${label} session(s).`);
    refresh();
  };

  return (
    <div className="min-h-dvh bg-canvas text-white">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-4 sm:px-8">
          <LogoMark className="size-7" />
          <span className="font-bold">Researcher tools</span>
          <span className="text-sm text-muted">
            {STUDY.studyId} · v{STUDY.version} · config {configHash('live')}
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-8">
        <div className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-4 text-sm leading-relaxed text-amber-100">
          <strong>Not access-controlled.</strong> This screen is reachable by anyone who knows the URL on this device. The hidden route is not authentication.
          Data shown here is only what is stored in <em>this browser</em> on <em>this device</em>; it does not include participants who used other devices.
          {!storageIsPersistent && ' Browser storage is unavailable here, so nothing will persist.'}
        </div>

        {message && (
          <div className="flex items-center justify-between rounded-lg bg-elevated px-4 py-3 text-sm">
            <span>{message}</span>
            <button className="text-muted hover:text-white" onClick={() => setMessage(null)}>
              Dismiss
            </button>
          </div>
        )}

        <Section title="Live study readiness">
          <div className={cx('flex items-center gap-2 font-semibold', readiness.ok ? 'text-accent' : 'text-danger')}>
            <span className={cx('size-2.5 rounded-full', readiness.ok ? 'bg-accent' : 'bg-danger')} />
            {readiness.ok ? 'Ready — live sessions can start.' : 'Blocked — participants see “not open yet”.'}
          </div>
          {!readiness.ok && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-muted">
              {readiness.stimuli.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
              {readiness.placeholders.length > 0 && <li>Unreplaced [EDIT] placeholders in src/config/study.ts: {readiness.placeholders.join(', ')}</li>}
              {readiness.storageWarning && <li>{readiness.storageWarning}</li>}
            </ul>
          )}
        </Section>

        <Section
          title="Stimuli"
          aside={
            <span className="text-sm text-muted">
              {override ? 'Device-local selection active' : 'Selection from config file'} · {draft.length}/{STUDY.tracksPerParticipant} selected
            </span>
          }
        >
          <p className="mb-4 text-sm text-muted">
            Edit audio, tags and titles in <code className="text-white">src/config/stimuli.ts</code>. Select the final {STUDY.tracksPerParticipant} here to test on this
            device; for deployment, set <code className="text-white">enabled: true</code> on the same IDs in the config file.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted uppercase">
                <tr>
                  <th className="py-2 pr-3">Use</th>
                  <th className="py-2 pr-3">ID / title</th>
                  <th className="py-2 pr-3">Descriptive tags</th>
                  <th className="py-2 pr-3">Audio</th>
                  <th className="py-2">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {candidates.map((s) => (
                  <StimulusRow
                    key={s.id}
                    stimulus={s}
                    selected={draft.includes(s.id)}
                    onSelect={(v) => setDraft((d) => (v ? [...d, s.id] : d.filter((x) => x !== s.id)))}
                    issues={readiness.stimuli.perStimulus[s.id] ?? []}
                  />
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button onClick={saveSelection} disabled={draft.length !== STUDY.tracksPerParticipant}>
              Use this selection on this device
            </Button>
            {override && (
              <Button variant="secondary" onClick={clearSelection}>
                Revert to config file
              </Button>
            )}
          </div>
          <pre className="mt-4 overflow-x-auto rounded-lg bg-black/40 p-3 text-xs text-muted">
            {`// enabled: true for → ${JSON.stringify(draft)}`}
          </pre>
        </Section>

        <Section title="Sessions on this device">
          <div className="grid gap-4 sm:grid-cols-2">
            <CountsTable title="Live" sessions={liveSessions} />
            <CountsTable title="Demo" sessions={demoSessions} />
          </div>
          {liveSessions.length > 0 && <RecentSessions sessions={liveSessions} />}
        </Section>

        <AssignmentPlan sessions={liveSessions} enabledIds={candidates.filter((s) => s.enabled).map((s) => s.id)} />

        <Section title="Export">
          <p className="mb-3 text-sm text-muted">
            Ratings CSV: one row per session × recording. Sessions CSV: one row per session with the post-study questionnaire. JSON: everything, including playback event logs.
            Incomplete sessions are included and marked <code className="text-white">in_progress</code>.
          </p>
          <Checkbox checked={includeDemo} onChange={setIncludeDemo}>
            Include demo sessions (marked <code>mode = demo</code>)
          </Checkbox>
          <div className="mt-3 flex flex-wrap gap-3">
            <Button onClick={exportRatings} disabled={!exportSet.length}>
              Ratings CSV
            </Button>
            <Button variant="secondary" onClick={exportSessions} disabled={!exportSet.length}>
              Sessions CSV
            </Button>
            <Button variant="secondary" onClick={exportJson} disabled={!exportSet.length}>
              Full JSON
            </Button>
          </div>
        </Section>

        <Section title="Demo mode">
          <p className="mb-3 text-sm text-muted">
            Opens the participant flow with placeholder tags and generated tones ({'≈'}8 s excerpts). Demo sessions are stored separately and never mixed into
            live sessions.
          </p>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => openDemo('A')}>
              Test condition A (with “{STUDY.conditions.A.extraTag}”)
            </Button>
            <Button variant="secondary" onClick={() => openDemo('B')}>
              Test condition B (without)
            </Button>
          </div>
        </Section>

        <Section title="Device management">
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={newParticipant}>
              Prepare device for a new participant
            </Button>
            <Button variant="danger" onClick={() => deleteData('demo')}>
              Delete demo data
            </Button>
            <Button variant="danger" onClick={() => deleteData('live')}>
              Delete live data…
            </Button>
          </div>
        </Section>
      </main>
    </div>
  );
}

function AssignmentPlan({ sessions, enabledIds }: { sessions: Session[]; enabledIds: string[] }) {
  const [baseUrl, setBaseUrl] = useState(`${window.location.origin}${window.location.pathname}`);
  const [copied, setCopied] = useState(false);
  const n = STUDY.tracksPerParticipant;
  const active = STUDY.assignment.mode === 'schedule';
  const label = (order: number[]) => order.map((i) => (enabledIds.length === n ? enabledIds[i] : `#${i + 1}`)).join(' → ');
  const link = (code: string) => `${baseUrl}?code=${code}`;

  const balance = (['A', 'B'] as const).flatMap((c) =>
    (['preOrder', 'listenOrder'] as const).map((phase) => positionCounts(SCHEDULE, phase, c, n).flat()),
  );
  const all = balance.flat();
  const min = Math.min(...all);
  const max = Math.max(...all);
  const perCondition = SCHEDULE.filter((s) => s.condition === 'A').length;

  const status = (code: string) => {
    const matches = sessions.filter((s) => s.assignment?.code === code);
    if (!matches.length) return { text: 'unused', className: 'text-subtle' };
    const done = matches.some((s) => s.status === 'completed');
    const text = `${done ? 'completed' : 'in progress'}${matches.length > 1 ? ` (used ${matches.length}×)` : ''}`;
    return { text, className: matches.length > 1 ? 'text-danger' : done ? 'text-accent' : 'text-muted' };
  };

  const exportPlan = () => {
    const rows = SCHEDULE.map((s) => ({
      slot: s.slot,
      pair: s.pair,
      code: s.code,
      condition: s.condition,
      condition_label: STUDY.conditions[s.condition].label,
      link: link(s.code),
      pre_order: label(s.preOrder),
      listen_order: label(s.listenOrder),
      status_on_this_device: status(s.code).text,
    }));
    downloadText(`${STUDY.studyId}_assignment-plan_seed${STUDY.assignment.seed}.csv`, toCsv(rows, Object.keys(rows[0])), 'text/csv;charset=utf-8');
  };

  const copyLinks = async () => {
    await navigator.clipboard.writeText(SCHEDULE.map((s) => `${s.slot}\t${link(s.code)}`).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const tryInDemo = async (code: string) => {
    await store.setActive('demo', null);
    window.location.hash = `#/demo?code=${code}`;
  };

  return (
    <Section
      title="Assignment plan"
      aside={
        <span className={cx('text-sm', active ? 'text-accent' : 'text-muted')}>
          {active ? 'Active — participants need a personal link' : 'Inactive — assignment.mode is "random"'}
        </span>
      }
    >
      <p className="text-sm leading-relaxed text-muted">
        {SCHEDULE.length} participants ({perCondition} per condition), seed {STUDY.assignment.seed}. Slots come in pairs with identical track orders, one per condition.
        Across the plan, each track sits in each position{' '}
        {min === max ? <strong className="text-white">exactly {min}× per condition</strong> : <strong className="text-white">{min}–{max}× per condition</strong>} in both
        phases. Issue links in slot order: if recruitment stops early, conditions stay matched pair by pair, but positions are only fully balanced once every pair is
        complete. Reissue an abandoned slot's link to the next participant. Do not share this plan with participants.
      </p>
      {enabledIds.length !== n && (
        <p className="mt-2 text-sm text-muted">Orders are shown as positions in the enabled stimulus list (#1–#{n}) until {n} stimuli are enabled.</p>
      )}

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="min-w-64 flex-1 text-sm">
          <span className="mb-1 block text-xs text-muted">Link base URL (where the study is hosted)</span>
          <input
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value.trim())}
            className="w-full rounded-md border border-line bg-elevated px-3 py-2 font-mono text-xs text-white focus:border-white/40 focus:outline-none"
          />
        </label>
        <Button variant="secondary" onClick={exportPlan}>
          Export plan CSV
        </Button>
        <Button variant="secondary" onClick={copyLinks}>
          {copied ? 'Copied' : 'Copy all links'}
        </Button>
      </div>

      <div className="mt-4 max-h-96 overflow-auto rounded-lg border border-line">
        <table className="w-full min-w-[760px] text-left text-sm">
          <thead className="sticky top-0 bg-surface text-xs text-muted uppercase">
            <tr>
              <th className="px-3 py-2">Slot</th>
              <th className="px-3 py-2">Pair</th>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">Cond.</th>
              <th className="px-3 py-2">First impressions order</th>
              <th className="px-3 py-2">Listening order</th>
              <th className="px-3 py-2">Status (this device)</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {SCHEDULE.map((s) => {
              const st = status(s.code);
              return (
                <tr key={s.slot}>
                  <td className="px-3 py-1.5 tabular-nums">{s.slot}</td>
                  <td className="px-3 py-1.5 text-muted tabular-nums">{s.pair}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{s.code}</td>
                  <td className="px-3 py-1.5">{s.condition}</td>
                  <td className="px-3 py-1.5 font-mono text-xs text-muted">{label(s.preOrder)}</td>
                  <td className="px-3 py-1.5 font-mono text-xs text-muted">{label(s.listenOrder)}</td>
                  <td className={cx('px-3 py-1.5 text-xs', st.className)}>{st.text}</td>
                  <td className="px-3 py-1.5 text-right">
                    <button className="text-xs text-accent hover:underline" onClick={() => tryInDemo(s.code)}>
                      Try in demo
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl bg-surface p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function StimulusRow({ stimulus: s, selected, onSelect, issues }: { stimulus: StimulusConfig; selected: boolean; onSelect: (v: boolean) => void; issues: string[] }) {
  const [probe, setProbe] = useState<string | null>(null);
  const src = resolveAssetUrl(s.audioUrl);

  const check = () => {
    if (!src) return setProbe('No audio source.');
    setProbe('Checking…');
    const a = new Audio();
    a.preload = 'metadata';
    const done = (msg: string) => {
      setProbe(msg);
      a.removeAttribute('src');
    };
    a.onloadedmetadata = () => {
      const d = a.duration;
      const { min, max } = STUDY.expectedExcerptSeconds;
      done(`Loads · ${d.toFixed(1)} s${d < min || d > max ? ` — outside expected ${min}–${max} s` : ''}`);
    };
    a.onerror = () => done(`Failed to load (media error ${a.error?.code ?? '?'})`);
    a.src = src;
  };

  return (
    <tr className="align-top">
      <td className="py-3 pr-3">
        <input type="checkbox" className="size-4 accent-[#2fbf68]" checked={selected} onChange={(e) => onSelect(e.target.checked)} aria-label={`Select ${s.id}`} />
      </td>
      <td className="py-3 pr-3">
        <div className="font-mono text-xs text-muted">{s.id}</div>
        <div className="font-semibold">{s.displayTitle || <em className="text-danger">no title</em>}</div>
        {s.enabled && <div className="mt-1 text-xs text-accent">enabled</div>}
      </td>
      <td className="py-3 pr-3">
        {s.descriptiveTags.some((t) => t.trim()) ? s.descriptiveTags.map((t, i) => <div key={i}>{t || <em className="text-danger">empty</em>}</div>) : <em className="text-subtle">none yet</em>}
      </td>
      <td className="max-w-[240px] py-3 pr-3">
        <div className="truncate font-mono text-xs" title={s.audioUrl}>
          {s.audioUrl || <em className="text-subtle">none</em>}
        </div>
        {s.audioUrl && (
          <button className="mt-1 text-xs text-accent hover:underline" onClick={check}>
            Check file
          </button>
        )}
        {probe && <div className="mt-1 text-xs text-muted">{probe}</div>}
      </td>
      <td className="py-3 text-xs text-danger">
        {issues.length ? (
          <ul className="space-y-1">
            {issues.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        ) : (
          <span className="text-subtle">{s.enabled ? 'OK' : '—'}</span>
        )}
      </td>
    </tr>
  );
}

function CountsTable({ title, sessions }: { title: string; sessions: Session[] }) {
  const count = (c: ConditionId, status: Session['status']) => sessions.filter((s) => s.condition === c && s.status === status).length;
  return (
    <div className="rounded-lg bg-elevated p-4">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-muted">
          <tr>
            <th className="py-1 text-left font-medium">Condition</th>
            <th className="py-1 text-right font-medium">Completed</th>
            <th className="py-1 text-right font-medium">Incomplete</th>
          </tr>
        </thead>
        <tbody>
          {(['A', 'B'] as const).map((c) => (
            <tr key={c} className="border-t border-line">
              <td className="py-1.5">
                {c} <span className="text-muted">({STUDY.conditions[c].label})</span>
              </td>
              <td className="py-1.5 text-right">{count(c, 'completed')}</td>
              <td className="py-1.5 text-right">{count(c, 'in_progress')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RecentSessions({ sessions }: { sessions: Session[] }) {
  const recent = [...sessions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 15);
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full min-w-[600px] text-left text-sm">
        <thead className="border-b border-line text-xs text-muted uppercase">
          <tr>
            <th className="py-2 pr-3">Session</th>
            <th className="py-2 pr-3">Condition</th>
            <th className="py-2 pr-3">Phase</th>
            <th className="py-2 pr-3">Status</th>
            <th className="py-2">Last update</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {recent.map((s) => (
            <tr key={s.sessionId}>
              <td className="py-2 pr-3 font-mono text-xs">{s.sessionId.slice(0, 8)}</td>
              <td className="py-2 pr-3">{s.condition}</td>
              <td className="py-2 pr-3">{s.phase}</td>
              <td className={cx('py-2 pr-3', s.status === 'completed' ? 'text-accent' : 'text-muted')}>{s.status}</td>
              <td className="py-2 text-muted">{new Date(s.updatedAt).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
