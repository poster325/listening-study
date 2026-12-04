import { keyMatches, researcherKey } from '../../src/lib/researcherAuth';
import { readJson, sendJson } from '../_lib/http';

type Req = { method?: string; body?: unknown };
type Res = Parameters<typeof sendJson>[0];

export default function handler(req: Req, res: Res) {
  if (req.method !== 'POST') return sendJson(res, 405, { ok: false });
  try {
    const body = readJson(req.body) as { key?: string };
    if (!keyMatches(researcherKey(), body.key)) return sendJson(res, 401, { ok: false });
    return sendJson(res, 200, { ok: true });
  } catch {
    return sendJson(res, 400, { ok: false });
  }
}
