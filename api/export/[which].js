import { headerKey, keyMatches, reply } from '../_lib/auth.js';
import { recordCsv } from '../_lib/record.js';

export const config = { runtime: 'nodejs' };

export default async function handler(req, res) {
  try {
    if (req.method !== 'GET') return reply(req, res, 405, { ok: false });
    if (!keyMatches(headerKey(req.headers))) return reply(req, res, 401, { ok: false });
    const fromPath = (() => {
      try {
        return decodeURIComponent(new URL(req.url ?? '/', 'https://local').pathname.split('/').pop() ?? '');
      } catch {
        return '';
      }
    })();
    const raw = req.query?.which ?? fromPath;
    const which = (Array.isArray(raw) ? raw[0] : raw) ?? '';
    const kind = which.startsWith('sessions') ? 'sessions' : which.startsWith('recordings') ? 'recordings' : null;
    if (!kind) return reply(req, res, 404, { ok: false });
    const csv = await recordCsv(kind);
    return reply(req, res, 200, csv, { 'content-disposition': `attachment; filename="${kind}.csv"` });
  } catch (err) {
    console.error(err);
    return reply(req, res, 500, { ok: false });
  }
}
