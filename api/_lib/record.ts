import { del, get, list, put } from '@vercel/blob';
import { STUDY } from '../../src/config/study';
import { RATINGS_COLUMNS, ratingsRows, sessionColumns, sessionRows, toCsv } from '../../src/lib/export';
import { allItems } from '../../src/lib/questionnaire';
import type { Session, SessionMode } from '../../src/lib/types';

const PREFIX = 'sessions/';
const SAFE_ID = /^[A-Za-z0-9_-]{8,80}$/;

export class RecordError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function missingStore(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  return /token|blob store|BLOB_|oidc/i.test(msg);
}

async function readOne(pathname: string): Promise<Session | null> {
  try {
    const result = await get(pathname, { access: 'private', useCache: false });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return JSON.parse(await new Response(result.stream).text()) as Session;
  } catch (err) {
    if (missingStore(err)) throw err;
    const msg = err instanceof Error ? err.message : String(err);
    if (/not found|404|does not exist/i.test(msg)) return null;
    throw err;
  }
}

export async function loadRecord(): Promise<{ sessions: Session[]; storage: 'ready' | 'unavailable' }> {
  try {
    const sessions: Session[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: PREFIX, cursor, limit: 200 });
      for (const blob of page.blobs) {
        const session = await readOne(blob.pathname);
        if (session) sessions.push(session);
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
    sessions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    return { sessions, storage: 'ready' };
  } catch (err) {
    if (missingStore(err)) return { sessions: [], storage: 'unavailable' };
    throw err;
  }
}

export async function saveToRecord(session: Session): Promise<'saved' | 'duplicate' | 'unavailable'> {
  if (!session || typeof session.sessionId !== 'string' || !Array.isArray(session.stimuli)) {
    throw new RecordError('Session is missing an id or its recordings.', 400);
  }
  if (!SAFE_ID.test(session.sessionId)) throw new RecordError('Unusable session id.', 400);
  const path = `${PREFIX}${session.sessionId}.json`;
  try {
    const existing = await readOne(path);
    if (existing?.status === 'completed') return 'duplicate';
    await put(path, JSON.stringify(session), {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: 'application/json',
    });
    return 'saved';
  } catch (err) {
    if (missingStore(err)) return 'unavailable';
    throw err;
  }
}

export async function deleteFromRecord(mode: SessionMode): Promise<number | 'unavailable'> {
  const { sessions, storage } = await loadRecord();
  if (storage === 'unavailable') return 'unavailable';
  const remove = sessions.filter((s) => s.mode === mode);
  if (remove.length) await del(remove.map((s) => `${PREFIX}${s.sessionId}.json`));
  return remove.length;
}

export async function recordCsv(which: 'recordings' | 'sessions'): Promise<{ csv: string; storage: 'ready' | 'unavailable' }> {
  const { sessions, storage } = await loadRecord();
  const items = allItems(STUDY.background.sections);
  const csv =
    which === 'recordings'
      ? `\uFEFF${toCsv(ratingsRows(sessions), RATINGS_COLUMNS)}`
      : `\uFEFF${toCsv(sessionRows(sessions, items), sessionColumns(items))}`;
  return { csv, storage };
}
