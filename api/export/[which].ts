import { authorized, sendCsv, sendJson } from '../_lib/http';
import { recordCsv } from '../_lib/record';

type Req = { method?: string; headers: Record<string, string | string[] | undefined>; query?: Record<string, string | string[] | undefined> };
type Res = Parameters<typeof sendJson>[0];

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'GET') return sendJson(res, 405, { ok: false });
  if (!authorized(req.headers)) return sendJson(res, 401, { ok: false });
  const raw = req.query?.which;
  const which = (Array.isArray(raw) ? raw[0] : raw) ?? '';
  const kind = which.startsWith('sessions') ? 'sessions' : which.startsWith('recordings') ? 'recordings' : null;
  if (!kind) return sendJson(res, 404, { ok: false });
  try {
    const { csv } = await recordCsv(kind);
    return sendCsv(res, `${kind}.csv`, csv);
  } catch (err) {
    console.error(err);
    return sendJson(res, 500, { ok: false });
  }
}
