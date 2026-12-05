import type { Session, SessionMode } from './types';

const KEY = 'mps:researcher-key';

export function rememberedResearcherKey(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberResearcherKey(key: string) {
  sessionStorage.setItem(KEY, key);
}

export function forgetResearcherKey() {
  sessionStorage.removeItem(KEY);
}

function headers(key?: string): HeadersInit {
  return key ? { 'content-type': 'application/json', 'x-researcher-key': key } : { 'content-type': 'application/json' };
}

export async function codeAlreadyUsed(code: string): Promise<boolean> {
  try {
    const res = await fetch('/api/codes', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ code }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { used?: boolean };
    return body.used === true;
  } catch {
    return false;
  }
}

export async function checkResearcherKey(key: string): Promise<'ok' | 'rejected' | 'offline'> {
  try {
    const res = await fetch('/api/researcher/check', { method: 'POST', headers: headers(), body: JSON.stringify({ key }) });
    if (res.status === 401) return 'rejected';
    if (!res.ok) return 'offline';
    return 'ok';
  } catch {
    return 'offline';
  }
}

/** Sends a copy of the session to the study server. Local storage remains the resume copy. */
export async function uploadSession(session: Session): Promise<'ok' | 'duplicate' | 'failed'> {
  try {
    const res = await fetch('/api/sessions', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify(session),
      signal: AbortSignal.timeout(20000),
    });
    await res.text().catch(() => '');
    if (res.status === 409) return 'duplicate';
    if (!res.ok) return 'failed';
    return 'ok';
  } catch {
    return 'failed';
  }
}

export async function fetchRemoteSessions(
  key: string,
): Promise<{ ok: true; sessions: Session[]; storage: 'ready' | 'unavailable'; sheetUrl: string } | { ok: false; reason: 'rejected' | 'offline' }> {
  try {
    const res = await fetch('/api/sessions', { headers: headers(key), signal: AbortSignal.timeout(20000) });
    if (res.status === 401) return { ok: false, reason: 'rejected' };
    if (!res.ok) return { ok: false, reason: 'offline' };
    const body = (await res.json()) as { sessions?: Session[]; storage?: 'ready' | 'unavailable'; sheetUrl?: string };
    return {
      ok: true,
      sessions: body.sessions ?? [],
      storage: body.storage === 'unavailable' ? 'unavailable' : 'ready',
      sheetUrl: body.sheetUrl ?? '',
    };
  } catch {
    return { ok: false, reason: 'offline' };
  }
}

export async function deleteRemoteSessions(key: string, mode: SessionMode): Promise<number | null> {
  try {
    const res = await fetch(`/api/sessions?mode=${mode}`, { method: 'DELETE', headers: headers(key), signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const body = (await res.json()) as { removed?: number };
    return body.removed ?? 0;
  } catch {
    return null;
  }
}

export async function fetchRemoteCsv(which: 'recordings' | 'sessions', key: string): Promise<string | null> {
  try {
    const res = await fetch(`/api/export/${which}.csv`, { headers: headers(key), signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}
