const sheets = require('./sheets');
const CODE_ROWS = require('./codes.json');

const PREFIX = 'sessions/';
const SAFE_ID = /^[A-Za-z0-9_-]{8,80}$/;
const TAG_SEP = ' | ';

const RATINGS_COLUMNS = [
  'session_id', 'mode', 'study_id', 'config_version', 'config_hash', 'stimulus_set_version',
  'condition', 'condition_label', 'assignment_method', 'slot', 'pair', 'assignment_code',
  'group', 'recording_group', 'session_status', 'phase_reached', 'session_created_at',
  'session_completed_at', 'stimulus_id', 'display_title', 'descriptive_tags', 'displayed_tags',
  'pre_position', 'listen_position', 'willingness', 'willingness_shown_at', 'willingness_submitted_at',
  'willingness_first_response_ms', 'willingness_submit_ms', 'willingness_changes', 'listen_presented_at',
  'audio_duration_s', 'covered_s', 'coverage_ratio', 'silent_s', 'playback_completed',
  'playback_completed_at', 'play_count', 'pause_count', 'ended_count', 'replay_count', 'error_count',
  'blocked_seek_count', 'ratings_shown_at', 'liking', 'liking_first_response_ms', 'liking_submit_ms',
  'liking_changes', 'recognition', 'recognition_first_response_ms', 'recognition_submit_ms',
  'recognition_changes', 'listen_submitted_at', 'pre_order', 'listen_order',
];

function missingStore(err) {
  const msg = err instanceof Error ? err.message : String(err);
  return /token|blob store|BLOB_|oidc|no such|not found/i.test(msg) && /token|blob|BLOB_|oidc/i.test(msg);
}

async function blobApi() {
  return import('@vercel/blob');
}

async function readOne(pathname) {
  const { get } = await blobApi();
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return JSON.parse(await new Response(result.stream).text());
  } catch (err) {
    if (missingStore(err)) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (/not found|404|does not exist/i.test(msg)) return null;
    throw err;
  }
}

function cell(value) {
  if (value == null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  const text = String(value);
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

function pack(columns, rows) {
  return { columns, rows: rows.map((row) => columns.map((c) => cell(row[c]))) };
}

const RESPONSE_BASE = [
  'session_id', 'mode', 'assignment_code', 'group', 'recording_group', 'session_status',
  'phase_reached', 'session_created_at', 'session_completed_at', 'pre_order', 'listen_order',
];

const CODE_COLUMNS = [
  'issue_order', 'block', 'recording_pool', 'tag_condition', 'sequence_id', 'code', 'link_path',
  'first_impressions_order', 'listening_order', 'balanced_stop',
];

function codePack() {
  return pack(CODE_COLUMNS, CODE_ROWS);
}

function responsePack(sessions) {
  const rows = sessionRows(sessions);
  const extra = [];
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (!RESPONSE_BASE.includes(key) && !extra.includes(key)) extra.push(key);
    }
  }
  return pack(RESPONSE_BASE.concat(extra), rows);
}

async function loadRecord() {
  if (sheets.configured()) {
    const data = await sheets.load();
    return { sessions: data.sessions, storage: 'ready', sheetUrl: data.sheetUrl };
  }
  try {
    const { list } = await blobApi();
    const sessions = [];
    let cursor;
    do {
      const page = await list({ prefix: PREFIX, cursor, limit: 200 });
      for (const blob of page.blobs) {
        const session = await readOne(blob.pathname);
        if (session) sessions.push(session);
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    sessions.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return { sessions, storage: 'ready' };
  } catch (err) {
    if (missingStore(err)) return { sessions: [], storage: 'unavailable' };
    throw err;
  }
}

async function saveToRecord(session) {
  if (!session || typeof session.sessionId !== 'string' || !Array.isArray(session.stimuli)) {
    return { status: 400, body: { ok: false, error: 'Session is missing an id or its recordings.' } };
  }
  if (!SAFE_ID.test(session.sessionId)) return { status: 400, body: { ok: false, error: 'Unusable session id.' } };
  if (sheets.configured()) {
    try {
      const result = await sheets.save(session, {
        response: responsePack([session]),
        recordings: pack(RATINGS_COLUMNS, ratingsRows([session])),
        codes: codePack(),
      });
      return { status: result.result === 'duplicate' ? 409 : 200, body: { ok: true, result: result.result, sheetUrl: result.sheetUrl } };
    } catch (err) {
      console.error(err);
      return { status: 503, body: { ok: false, storage: 'unavailable' } };
    }
  }
  try {
    const path = `${PREFIX}${session.sessionId}.json`;
    const existing = await readOne(path);
    if (existing?.status === 'completed') return { status: 409, body: { ok: true, result: 'duplicate' } };
    const { put } = await blobApi();
    await put(path, JSON.stringify(session), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
    return { status: 200, body: { ok: true, result: 'saved' } };
  } catch (err) {
    if (missingStore(err)) return { status: 503, body: { ok: false, storage: 'unavailable' } };
    throw err;
  }
}

async function deleteFromRecord(mode) {
  if (sheets.configured()) {
    try {
      return { status: 200, body: { ok: true, removed: await sheets.remove(mode, codePack()) } };
    } catch (err) {
      console.error(err);
      return { status: 503, body: { ok: false, storage: 'unavailable' } };
    }
  }
  const { sessions, storage } = await loadRecord();
  if (storage === 'unavailable') return { status: 503, body: { ok: false, storage: 'unavailable' } };
  const remove = sessions.filter((s) => s.mode === mode);
  if (remove.length) {
    const { del } = await blobApi();
    await del(remove.map((s) => `${PREFIX}${s.sessionId}.json`));
  }
  return { status: 200, body: { ok: true, removed: remove.length } };
}

function csvCell(value) {
  if (value == null) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows, columns) {
  const lines = [columns.join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c])).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function ratingsRows(sessions) {
  const rows = [];
  for (const s of sessions) {
    const a = s.assignment ?? {};
    for (const st of s.stimuli ?? []) {
      const id = st.stimulusId;
      const w = s.willingness?.[id];
      const l = s.listening?.[id];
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
        assignment_method: a.method ?? 'random',
        slot: a.slot,
        pair: a.pair,
        assignment_code: a.code,
        group: a.group ?? null,
        recording_group: a.recordingGroup ?? null,
        session_status: s.status,
        phase_reached: s.phase,
        session_created_at: s.createdAt,
        session_completed_at: s.completedAt,
        stimulus_id: id,
        display_title: st.displayTitle,
        descriptive_tags: (st.descriptiveTags ?? []).join(TAG_SEP),
        displayed_tags: (st.displayedTags ?? []).join(TAG_SEP),
        pre_position: (s.preOrder ?? []).indexOf(id) + 1,
        listen_position: (s.listenOrder ?? []).indexOf(id) + 1,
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
        pre_order: (s.preOrder ?? []).join(TAG_SEP),
        listen_order: (s.listenOrder ?? []).join(TAG_SEP),
      });
    }
  }
  return rows;
}

function sessionRows(sessions) {
  return sessions.map((s) => {
    const a = s.assignment ?? {};
    const row = {
      session_id: s.sessionId,
      mode: s.mode,
      assignment_code: a.code,
      group: a.group ?? null,
      recording_group: a.recordingGroup ?? null,
      session_status: s.status,
      phase_reached: s.phase,
      session_created_at: s.createdAt,
      session_completed_at: s.completedAt,
      pre_order: (s.preOrder ?? []).join(TAG_SEP),
      listen_order: (s.listenOrder ?? []).join(TAG_SEP),
    };
    const answers = s.background?.answers;
    if (answers && typeof answers === 'object') {
      for (const [key, value] of Object.entries(answers)) row[`q_${key}`] = Array.isArray(value) ? value.join(TAG_SEP) : value;
    }
    return row;
  });
}

async function recordCsv(which) {
  const { sessions } = await loadRecord();
  if (which === 'recordings') return toCsv(ratingsRows(sessions), RATINGS_COLUMNS);
  const rows = sessionRows(sessions);
  const columns = rows.length ? Object.keys(rows[0]) : ['session_id', 'mode', 'assignment_code', 'session_status'];
  return toCsv(rows, columns);
}

module.exports = { loadRecord, saveToRecord, deleteFromRecord, recordCsv };
