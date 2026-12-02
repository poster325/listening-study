import type { Session, SessionMode } from './types';

export class DuplicateSubmissionError extends Error {}

/**
 * Persistence boundary for the experiment. The UI only talks to this
 * interface, so a server-backed implementation can replace the browser one.
 */
export interface SessionStore {
  /** Session currently in progress (or just completed) on this device for the given mode. */
  loadActive(mode: SessionMode): Promise<Session | null>;
  setActive(mode: SessionMode, sessionId: string | null): Promise<void>;
  /** Saves progress. Rejects with DuplicateSubmissionError if the stored session was already submitted. */
  save(session: Session): Promise<void>;
  /** Final submission. Idempotent: a second call for the same session returns 'duplicate' and changes nothing. */
  submit(session: Session): Promise<'submitted' | 'duplicate'>;
  list(): Promise<Session[]>;
  deleteSessions(filter: (s: Session) => boolean): Promise<number>;
}

export class LocalStorageStore implements SessionStore {
  constructor(
    private readonly storage: Storage,
    private readonly prefix = 'mps:v1:',
  ) {}

  private key(...parts: string[]) {
    return this.prefix + parts.join(':');
  }

  private read(id: string): Session | null {
    const raw = this.storage.getItem(this.key('session', id));
    if (!raw) return null;
    try {
      return JSON.parse(raw) as Session;
    } catch {
      return null;
    }
  }

  private index(): string[] {
    try {
      const raw = this.storage.getItem(this.key('index'));
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  }

  private write(session: Session) {
    this.storage.setItem(this.key('session', session.sessionId), JSON.stringify(session));
    const idx = this.index();
    if (!idx.includes(session.sessionId)) {
      idx.push(session.sessionId);
      this.storage.setItem(this.key('index'), JSON.stringify(idx));
    }
  }

  async loadActive(mode: SessionMode) {
    const id = this.storage.getItem(this.key('active', mode));
    return id ? this.read(id) : null;
  }

  async setActive(mode: SessionMode, sessionId: string | null) {
    if (sessionId) this.storage.setItem(this.key('active', mode), sessionId);
    else this.storage.removeItem(this.key('active', mode));
  }

  async save(session: Session) {
    const existing = this.read(session.sessionId);
    if (existing?.status === 'completed') throw new DuplicateSubmissionError('Session already submitted.');
    this.write(session);
  }

  async submit(session: Session) {
    if (session.status !== 'completed') throw new Error('Only completed sessions can be submitted.');
    const existing = this.read(session.sessionId);
    if (existing?.status === 'completed') return 'duplicate' as const;
    this.write(session);
    return 'submitted' as const;
  }

  async list() {
    return this.index()
      .map((id) => this.read(id))
      .filter((s): s is Session => s !== null)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async deleteSessions(filter: (s: Session) => boolean) {
    const all = await this.list();
    const remove = new Set(all.filter(filter).map((s) => s.sessionId));
    for (const id of remove) this.storage.removeItem(this.key('session', id));
    this.storage.setItem(this.key('index'), JSON.stringify(this.index().filter((id) => !remove.has(id))));
    for (const mode of ['live', 'demo'] as const) {
      const active = this.storage.getItem(this.key('active', mode));
      if (active && remove.has(active)) this.storage.removeItem(this.key('active', mode));
    }
    return remove.size;
  }
}

/** In-memory Storage implementation (tests and environments without localStorage). */
export class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length() {
    return this.map.size;
  }
  clear() {
    this.map.clear();
  }
  getItem(key: string) {
    return this.map.has(key) ? this.map.get(key)! : null;
  }
  key(i: number) {
    return [...this.map.keys()][i] ?? null;
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
  setItem(key: string, value: string) {
    this.map.set(key, String(value));
  }
}
