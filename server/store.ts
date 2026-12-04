import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { STUDY } from '../src/config/study';
import { RATINGS_COLUMNS, ratingsRows, sessionColumns, sessionRows, toCsv } from '../src/lib/export';
import { allItems } from '../src/lib/questionnaire';
import type { Session, SessionMode } from '../src/lib/types';

const SAFE_ID = /^[A-Za-z0-9_-]{8,80}$/;
const KEY_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export class StoreError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

function sessionsDir(root: string) {
  return path.join(root, 'sessions');
}

function assertId(id: string) {
  if (!SAFE_ID.test(id)) throw new StoreError('Unusable session id.', 400);
}

async function readSession(root: string, id: string): Promise<Session | null> {
  try {
    const raw = await readFile(path.join(sessionsDir(root), `${id}.json`), 'utf8');
    return JSON.parse(raw) as Session;
  } catch {
    return null;
  }
}

async function writeCsvs(root: string, sessions: readonly Session[]) {
  const items = allItems(STUDY.background.sections);
  const recordings = `\uFEFF${toCsv(ratingsRows(sessions), RATINGS_COLUMNS)}`;
  const people = `\uFEFF${toCsv(sessionRows(sessions, items), sessionColumns(items))}`;
  await writeFile(path.join(root, 'recordings.csv'), recordings, 'utf8');
  await writeFile(path.join(root, 'sessions.csv'), people, 'utf8');
}

export async function listSessions(root: string): Promise<Session[]> {
  let names: string[] = [];
  try {
    names = await readdir(sessionsDir(root));
  } catch {
    return [];
  }
  const sessions: Session[] = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const session = await readSession(root, name.slice(0, -'.json'.length));
    if (session) sessions.push(session);
  }
  return sessions.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Saves progress. A completed session is kept and later progress is refused. */
export async function saveSession(root: string, session: Session): Promise<'saved' | 'duplicate'> {
  if (!session || typeof session.sessionId !== 'string' || !Array.isArray(session.stimuli)) {
    throw new StoreError('Session is missing an id or its recordings.', 400);
  }
  assertId(session.sessionId);
  await mkdir(sessionsDir(root), { recursive: true });
  const existing = await readSession(root, session.sessionId);
  if (existing?.status === 'completed') return 'duplicate';
  await writeFile(path.join(sessionsDir(root), `${session.sessionId}.json`), JSON.stringify(session), 'utf8');
  await writeCsvs(root, await listSessions(root));
  return 'saved';
}

export async function deleteSessions(root: string, mode: SessionMode): Promise<number> {
  const all = await listSessions(root);
  const remove = all.filter((s) => s.mode === mode);
  for (const session of remove) {
    await unlink(path.join(sessionsDir(root), `${session.sessionId}.json`));
  }
  await mkdir(root, { recursive: true });
  await writeCsvs(root, all.filter((s) => s.mode !== mode));
  return remove.length;
}

export function readCsv(root: string, which: 'recordings' | 'sessions') {
  return readFile(path.join(root, `${which}.csv`), 'utf8');
}

function newResearcherKey() {
  const bytes = randomBytes(8);
  let key = '';
  for (let i = 0; i < 8; i++) key += KEY_ALPHABET[bytes[i] % KEY_ALPHABET.length];
  return key;
}

export async function loadResearcherKey(root: string): Promise<string> {
  const fromEnv = process.env.RESEARCHER_KEY?.trim();
  if (fromEnv) return fromEnv;
  await mkdir(root, { recursive: true });
  const file = path.join(root, 'researcher-key.txt');
  try {
    const existing = (await readFile(file, 'utf8')).trim();
    if (existing) return existing;
  } catch {
    /* first run */
  }
  const key = newResearcherKey();
  await writeFile(file, `${key}\n`, 'utf8');
  return key;
}

export function keyMatches(expected: string, given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given.trim());
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
