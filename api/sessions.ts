import type { Session, SessionMode } from '../src/lib/types';
import { authorized, readJson, sendJson } from './_lib/http';
import { RecordError, deleteFromRecord, loadRecord, saveToRecord } from './_lib/record';

type Req = {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
};
type Res = Parameters<typeof sendJson>[0];

export default async function handler(req: Req, res: Res) {
  try {
    if (req.method === 'POST') {
      const session = readJson(req.body) as Session;
      const result = await saveToRecord(session);
      if (result === 'unavailable') return sendJson(res, 503, { ok: false, storage: 'unavailable' });
      return sendJson(res, result === 'duplicate' ? 409 : 200, { ok: true, result });
    }

    if (!authorized(req.headers)) return sendJson(res, 401, { ok: false });

    if (req.method === 'GET') {
      const record = await loadRecord();
      return sendJson(res, 200, record);
    }

    if (req.method === 'DELETE') {
      const mode = req.query?.mode;
      const value = Array.isArray(mode) ? mode[0] : mode;
      if (value !== 'live' && value !== 'demo') return sendJson(res, 400, { ok: false });
      const removed = await deleteFromRecord(value as SessionMode);
      if (removed === 'unavailable') return sendJson(res, 503, { ok: false, storage: 'unavailable' });
      return sendJson(res, 200, { ok: true, removed });
    }

    return sendJson(res, 405, { ok: false });
  } catch (err) {
    if (err instanceof RecordError) return sendJson(res, err.status, { ok: false, error: err.message });
    if (err instanceof SyntaxError) return sendJson(res, 400, { ok: false });
    console.error(err);
    return sendJson(res, 500, { ok: false });
  }
}
