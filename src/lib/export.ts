import type { QuestionnaireAnswer, QuestionnaireItem, Session } from './types';

type Cell = string | number | boolean | null | undefined;
export type Row = Record<string, Cell>;

const TAG_SEP = ' | ';

export const RATINGS_COLUMNS = [
  'session_id',
  'mode',
  'study_id',
  'config_version',
  'config_hash',
  'stimulus_set_version',
  'condition',
  'condition_label',
  'assignment_method',
  'slot',
  'pair',
  'assignment_code',
  'group',
  'recording_group',
  'session_status',
  'phase_reached',
  'session_created_at',
  'session_completed_at',
  'stimulus_id',
  'display_title',
  'descriptive_tags',
  'displayed_tags',
  'pre_position',
  'listen_position',
  'willingness',
  'willingness_shown_at',
  'willingness_submitted_at',
  'willingness_first_response_ms',
  'willingness_submit_ms',
  'willingness_changes',
  'listen_presented_at',
  'audio_duration_s',
  'covered_s',
  'coverage_ratio',
  'silent_s',
  'playback_completed',
  'playback_completed_at',
  'play_count',
  'pause_count',
  'ended_count',
  'replay_count',
  'error_count',
  'blocked_seek_count',
  'ratings_shown_at',
  'liking',
  'liking_first_response_ms',
  'liking_submit_ms',
  'liking_changes',
  'recognition',
  'recognition_first_response_ms',
  'recognition_submit_ms',
  'recognition_changes',
  'listen_submitted_at',
  'pre_order',
  'listen_order',
] as const;

function assignmentCells(s: Session): Row {
  // Sessions saved before assignment plans existed have no `assignment` field.
  const a = s.assignment as Session['assignment'] | undefined;
  return {
    assignment_method: a?.method ?? 'random',
    slot: a?.slot,
    pair: a?.pair,
    assignment_code: a?.code,
    group: a?.group ?? null,
    recording_group: a?.recordingGroup ?? null,
  };
}

/** One row per session × stimulus. Incomplete sessions are included with empty cells. */
export function ratingsRows(sessions: readonly Session[]): Row[] {
  const rows: Row[] = [];
  for (const s of sessions) {
    for (const st of s.stimuli) {
      const id = st.stimulusId;
      const w = s.willingness[id];
      const l = s.listening[id];
      const p = l?.playback;
      rows.push({
        session_id: s.sessionId,
        mode: s.mode,
        study_id: s.studyId,
        config_version: s.configVersion,
        config_hash: s.configHash,
        stimulus_set_version: s.stimulusSetVersion ?? null,
        condition: s.condition,
        condition_label: s.conditionLabel,
        ...assignmentCells(s),
        session_status: s.status,
        phase_reached: s.phase,
        session_created_at: s.createdAt,
        session_completed_at: s.completedAt,
        stimulus_id: id,
        display_title: st.displayTitle,
        descriptive_tags: st.descriptiveTags.join(TAG_SEP),
        displayed_tags: st.displayedTags.join(TAG_SEP),
        pre_position: s.preOrder.indexOf(id) + 1,
        listen_position: s.listenOrder.indexOf(id) + 1,
        willingness: w?.submittedAt ? w.value : null,
        willingness_shown_at: w?.shownAt,
        willingness_submitted_at: w?.submittedAt,
        willingness_first_response_ms: w?.firstResponseMs,
        willingness_submit_ms: w?.submitMs,
        willingness_changes: w?.changes,
        listen_presented_at: l?.presentedAt,
        audio_duration_s: p?.duration,
        covered_s: p?.coveredSeconds,
        coverage_ratio: p ? Math.round(p.coverageRatio * 10000) / 10000 : null,
        silent_s: p?.silentSeconds,
        playback_completed: p?.completed,
        playback_completed_at: p?.completedAt,
        play_count: p?.playCount,
        pause_count: p?.pauseCount,
        ended_count: p?.endedCount,
        replay_count: p?.replayCount,
        error_count: p?.errorCount,
        blocked_seek_count: p?.blockedSeekCount,
        ratings_shown_at: l?.ratingsShownAt,
        liking: l?.submittedAt ? l.liking : null,
        liking_first_response_ms: l?.likingTiming?.firstResponseMs,
        liking_submit_ms: l?.likingTiming?.submitMs,
        liking_changes: l?.likingTiming?.changes,
        recognition: l?.submittedAt ? l.recognition : null,
        recognition_first_response_ms: l?.recognitionTiming?.firstResponseMs,
        recognition_submit_ms: l?.recognitionTiming?.submitMs,
        recognition_changes: l?.recognitionTiming?.changes,
        listen_submitted_at: l?.submittedAt,
        pre_order: s.preOrder.join(TAG_SEP),
        listen_order: s.listenOrder.join(TAG_SEP),
      });
    }
  }
  return rows;
}

export function sessionColumns(items: readonly QuestionnaireItem[]): string[] {
  return [
    'session_id',
    'mode',
    'study_id',
    'config_version',
    'config_hash',
    'stimulus_set_version',
    'condition',
    'condition_label',
    'assignment_method',
    'slot',
    'pair',
    'assignment_code',
    'group',
    'recording_group',
    'session_status',
    'phase_reached',
    'session_created_at',
    'session_updated_at',
    'session_completed_at',
    'consented_at',
    'resume_count',
    'playback_check_played_s',
    'playback_check_confirmed_at',
    'final_volume',
    'pre_order',
    'listen_order',
    'questionnaire_version',
    'background_submitted_at',
    ...items.map((i) => `bg_${i.id}`),
    'user_agent',
  ];
}

/** Checkbox answers are joined for CSV. JSON export keeps the session's arrays and integers. */
function formatAnswer(value: QuestionnaireAnswer | undefined): Cell {
  if (Array.isArray(value)) return value.length ? value.join(TAG_SEP) : null;
  return value ?? null;
}

/** One row per session, including background answers. */
export function sessionRows(sessions: readonly Session[], items: readonly QuestionnaireItem[]): Row[] {
  return sessions.map((s) => {
    const row: Row = {
      session_id: s.sessionId,
      mode: s.mode,
      study_id: s.studyId,
      config_version: s.configVersion,
      config_hash: s.configHash,
      stimulus_set_version: s.stimulusSetVersion ?? null,
      condition: s.condition,
      condition_label: s.conditionLabel,
      ...assignmentCells(s),
      session_status: s.status,
      phase_reached: s.phase,
      session_created_at: s.createdAt,
      session_updated_at: s.updatedAt,
      session_completed_at: s.completedAt,
      consented_at: s.consent.consentedAt,
      resume_count: s.resumes.length,
      playback_check_played_s: s.playbackCheck?.playedSeconds,
      playback_check_confirmed_at: s.playbackCheck?.confirmedAt,
      final_volume: s.volume,
      pre_order: s.preOrder.join(TAG_SEP),
      listen_order: s.listenOrder.join(TAG_SEP),
      questionnaire_version: s.background?.questionnaireVersion ?? null,
      background_submitted_at: s.background?.submittedAt ?? null,
      user_agent: s.userAgent,
    };
    for (const i of items) row[`bg_${i.id}`] = formatAnswer(s.background?.answers?.[i.id]);
    return row;
  });
}

function csvCell(v: Cell): string {
  if (v == null) return '';
  let str = typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v);
  // Neutralize spreadsheet formula injection from free-text answers.
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  return /[",\r\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function toCsv(rows: readonly Row[], columns: readonly string[]): string {
  const lines = [columns.join(',')];
  for (const r of rows) lines.push(columns.map((c) => csvCell(r[c])).join(','));
  return lines.join('\r\n') + '\r\n';
}

export function toJson(sessions: readonly Session[], meta: Record<string, unknown>): string {
  return JSON.stringify({ ...meta, exportedAt: new Date().toISOString(), sessionCount: sessions.length, sessions }, null, 2);
}

export function downloadText(filename: string, text: string, mime: string) {
  const bom = mime.startsWith('text/csv') ? '\uFEFF' : '';
  const blob = new Blob([bom + text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
