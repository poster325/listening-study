import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { STUDY } from '../config/study';
import { STIMULUS_CANDIDATES } from '../config/stimuli';
import { Button, Checkbox, LogoMark, cx } from '../components/ui';
import { deleteRemoteSessions, fetchRemoteCsv, fetchRemoteSessions, forgetResearcherKey } from '../lib/api';
import { RATINGS_COLUMNS, downloadText, ratingsRows, sessionColumns, sessionRows, toCsv, toJson } from '../lib/export';
import { allItems } from '../lib/questionnaire';
import { recordingPoolLabel, songsInOrder, tagConditionLabel } from '../lib/schedule';
import { SCHEDULE, configHash, liveReadiness, resolveAssetUrl, storageIsPersistent, store } from '../lib/runtime';
import type { ConditionId, Session, StimulusConfig } from '../lib/types';

export function ResearcherApp({ researcherKey }: { researcherKey: string }) {
  const [sessions, setSessions] = useState<Session[]>([]);
  const [source, setSource] = useState<'server' | 'device'>('server');
  const [storage, setStorage] = useState<'ready' | 'unavailable'>('ready');
  const [sheetUrl, setSheetUrl] = useState('');
  const [includeDemo, setIncludeDemo] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refresh = useCallback(() => {
    return fetchRemoteSessions(researcherKey).then(async (remote) => {
      if (remote.ok) {
        setSource('server');
        setStorage(remote.storage);
        setSheetUrl(remote.sheetUrl);
        setSessions(remote.sessions);
        return;
      }
      if (remote.reason === 'rejected') {
        forgetResearcherKey();
        window.location.reload();
        return;
      }
      setSource('device');
      setSessions(await store.list());
    });
  }, [researcherKey]);
  useEffect(() => {
    refresh();
    const onStorage = () => refresh();
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refresh]);

  const readiness = useMemo(() => liveReadiness(), []);
  const candidates = STIMULUS_CANDIDATES;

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
      toJson(exportSet, {
        studyId: STUDY.studyId,
        configVersion: STUDY.version,
        includesDemo: includeDemo,
        storage: source === 'server' ? 'study server (data/recordings.csv and data/sessions.csv)' : 'browser-localStorage (this device only)',
      }),
      'application/json',
    );

  const openDemo = async (condition: ConditionId) => {
    await store.setActive('demo', null);
    window.location.hash = `#/demo?condition=${condition}`;
  };

  const newParticipant = async () => {
    const active = await store.loadActive('live');
    const note = active && active.status !== 'completed' ? ' The current session is incomplete; it stays in the data marked as in_progress.' : '';
    if (!window.confirm(`Prepare this device for a new participant?${note}`)) return;
    await store.setActive('live', null);
    setMessage('Ready for a new participant. Open the participant link to begin.');
    refresh();
  };

  const downloadServerCsv = async (which: 'recordings' | 'sessions') => {
    const csv = await fetchRemoteCsv(which, researcherKey);
    if (!csv) {
      setMessage('The study server did not send the CSV. Check that the server is running.');
      return;
    }
    downloadText(`${STUDY.studyId}_${which}.csv`, csv.charCodeAt(0) === 0xfeff ? csv.slice(1) : csv, 'text/csv;charset=utf-8');
  };

  const deleteData = async (mode: 'demo' | 'live') => {
    const label = mode === 'demo' ? 'demo' : 'LIVE';
    const where = source === 'server' ? 'the study record and this device' : 'this device';
    if (mode === 'live' && window.prompt(`Type DELETE to permanently remove all live sessions from ${where}.`) !== 'DELETE') return;
    if (mode === 'demo' && !window.confirm(`Delete all demo sessions from ${where}?`)) return;
    const local = await store.deleteSessions((s) => s.mode === mode);
    const remote = source === 'server' ? await deleteRemoteSessions(researcherKey, mode) : null;
    const n = remote ?? local;
    setMessage(remote === null && source === 'server' ? 'Deleted the copy on this device. The study server did not confirm the delete.' : `Deleted ${n} ${label} session(s).`);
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
        <div className="rounded-lg border border-line bg-surface p-4 text-sm leading-relaxed text-muted">
          {source === 'server' ? (
            storage === 'ready' ? (
              <>
                Each response is added to the Google Sheet. The Codes tab lists every code and marks the next one to hand out. Recordings has one row per song.
                {sheetUrl && (
                  <>
                    {' '}
                    <a className="text-white underline" href={sheetUrl} target="_blank" rel="noreferrer">
                      Open the spreadsheet
                    </a>
                    .
                  </>
                )}
              </>
            ) : (
              <>The researcher key is accepted. The Google Sheet is not connected yet, so responses stay in the participant’s browser.</>
            )
          ) : (
            <>The study server is not reachable, so this list is only what is stored in this browser.</>
          )}
          {!storageIsPersistent && ' Browser storage is unavailable here, so a local copy will not persist.'}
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
          aside={<span className="text-sm text-muted">8 clips · two sets of 4</span>}
        >
          <p className="mb-4 text-sm text-muted">
            Edit audio, tags and titles in <code className="text-white">src/config/stimuli.ts</code>. A personal link plays one whole set: metal is S01, S03, S05, S09;
            non-metal is S02, S04, S06, S10.
          </p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line text-xs text-muted uppercase">
                <tr>
                  <th className="py-2 pr-3">Set</th>
                  <th className="py-2 pr-3">ID / title</th>
                  <th className="py-2 pr-3">Descriptive tags</th>
                  <th className="py-2 pr-3">Audio</th>
                  <th className="py-2">Issues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {candidates.map((s) => (
                  <StimulusRow key={s.id} stimulus={s} issues={readiness.stimuli.perStimulus[s.id] ?? []} />
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        <Section title={source === 'server' ? 'Sessions in the study record' : 'Sessions on this device'}>
          <div className="grid gap-4 sm:grid-cols-2">
            <CountsTable title="Live" sessions={liveSessions} />
            <CountsTable title="Demo" sessions={demoSessions} />
          </div>
          {liveSessions.length > 0 && <RecentSessions sessions={liveSessions} />}
        </Section>

        <AssignmentPlan sessions={liveSessions} />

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
            {source === 'server' && (
              <>
                <Button variant="secondary" onClick={() => downloadServerCsv('recordings')} disabled={!exportSet.length}>
                  Server recordings CSV
                </Button>
                <Button variant="secondary" onClick={() => downloadServerCsv('sessions')} disabled={!exportSet.length}>
                  Server sessions CSV
                </Button>
              </>
            )}
          </div>
          {exportSet.length > 0 && <RecordingsTable sessions={exportSet} />}
        </Section>

        <Section title="Demo mode">
          <p className="mb-3 text-sm text-muted">
            Opens a preview of the metal set. A row’s “Try in demo” plays that key’s own set. Demo sessions are stored separately and left out of live exports unless you include them.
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

function AssignmentPlan({ sessions }: { sessions: Session[] }) {
  const [baseUrl, setBaseUrl] = useState(`${window.location.origin}${window.location.pathname}`);
  const [copied, setCopied] = useState(false);
  const active = STUDY.assignment.mode === 'schedule';
  const link = (code: string) => `${baseUrl}?code=${code}`;
  const perGroup = SCHEDULE.filter((s) => s.group === 1).length;

  const status = (code: string) => {
    const matches = sessions.filter((s) => s.assignment?.code === code);
    if (!matches.length) return { text: 'unused', className: 'text-subtle' };
    const done = matches.some((s) => s.status === 'completed');
    const text = `${done ? 'completed' : 'in progress'}${matches.length > 1 ? ` (used ${matches.length}×)` : ''}`;
    return { text, className: matches.length > 1 ? 'text-danger' : done ? 'text-accent' : 'text-muted' };
  };

  const exportPlan = () => {
    const rows = SCHEDULE.map((s) => ({
      issue_order: s.slot,
      block: s.wave,
      recording_pool: recordingPoolLabel(s.recordingGroup),
      tag_condition: tagConditionLabel(s.condition),
      sequence_id: s.sequenceId,
      code: s.code,
      link: link(s.code),
      first_impressions_order: songsInOrder(s, 'preOrder').join(' '),
      listening_order: songsInOrder(s, 'listenOrder').join(' '),
      balanced_stop: s.slot === 16 || s.slot === 32 || s.slot === 48 ? 'yes' : '',
      status_on_this_device: status(s.code).text,
    }));
    downloadText(`${STUDY.studyId}_assignment-keys_seed${STUDY.assignment.seed}.csv`, toCsv(rows, Object.keys(rows[0])), 'text/csv;charset=utf-8');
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
          {active ? 'Active — participants type a code to begin' : 'Inactive — assignment.mode is "random"'}
        </span>
      }
    >
      <p className="text-sm leading-relaxed text-muted">
        {SCHEDULE.length} personal keys, {perGroup} in each group, seed {STUDY.assignment.seed}. Each block of 16 is one full set of the four groups and four song sequences. Hand the codes out in issue order: inside a block that order is mixed, so the next person is not simply the next group. Each person types the code on the opening screen. Listening order is the reverse of the first-impressions order, which counterbalances sequence. Stopping after key 16, 32, or 48 leaves 4, 8, or 12 people in each group. Reissue an unused key to the next person. Keep this plan on the researcher screen.
      </p>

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
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Block</th>
              <th className="px-3 py-2">Pool</th>
              <th className="px-3 py-2">Tags</th>
              <th className="px-3 py-2">Seq.</th>
              <th className="px-3 py-2">Code</th>
              <th className="px-3 py-2">First impressions</th>
              <th className="px-3 py-2">Listening</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {SCHEDULE.map((s) => {
              const st = status(s.code);
              return (
                <tr key={s.slot}>
                  <td className="px-3 py-1.5 tabular-nums">{s.slot}</td>
                  <td className="px-3 py-1.5 text-muted tabular-nums">{s.wave}</td>
                  <td className="px-3 py-1.5 text-xs">{recordingPoolLabel(s.recordingGroup)}</td>
                  <td className="px-3 py-1.5 text-xs">{tagConditionLabel(s.condition)}</td>
                  <td className="px-3 py-1.5 tabular-nums">{s.sequenceId}</td>
                  <td className="px-3 py-1.5 font-mono text-xs">{s.code}</td>
                  <td className="px-3 py-1.5 font-mono text-xs text-muted">{songsInOrder(s, 'preOrder').join(' ')}</td>
                  <td className="px-3 py-1.5 font-mono text-xs text-muted">{songsInOrder(s, 'listenOrder').join(' ')}</td>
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

function RecordingsTable({ sessions }: { sessions: Session[] }) {
  const rows = ratingsRows(sessions);
  return (
    <div className="mt-5 max-h-96 overflow-auto rounded-lg border border-line">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="sticky top-0 bg-surface text-xs text-muted uppercase">
          <tr>
            <th className="px-3 py-2">Code</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">Song</th>
            <th className="px-3 py-2">Tags shown</th>
            <th className="px-3 py-2">Willing</th>
            <th className="px-3 py-2">Liking</th>
            <th className="px-3 py-2">Heard it</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((row) => (
            <tr key={`${row.session_id}-${row.stimulus_id}`}>
              <td className="px-3 py-1.5 font-mono text-xs">{row.assignment_code || '—'}</td>
              <td className="px-3 py-1.5 text-xs text-muted">{row.session_status}</td>
              <td className="px-3 py-1.5 font-mono text-xs">{row.stimulus_id}</td>
              <td className="px-3 py-1.5 text-xs text-muted">{row.displayed_tags}</td>
              <td className="px-3 py-1.5 tabular-nums">{row.willingness ?? '—'}</td>
              <td className="px-3 py-1.5 tabular-nums">{row.liking ?? '—'}</td>
              <td className="px-3 py-1.5 text-xs">{row.recognition ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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

function StimulusRow({ stimulus: s, issues }: { stimulus: StimulusConfig; issues: string[] }) {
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
      <td className="py-3 pr-3 text-xs text-muted">{s.recordingGroup === 'nonmetal' ? 'non-metal' : s.recordingGroup === 'metal' ? 'metal' : '—'}</td>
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
