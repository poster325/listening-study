const { headerKey, keyMatches, readJson, reply } = require('./_lib/auth.js');
const { deleteFromRecord, loadRecord, saveToRecord } = require('./_lib/record.js');

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'POST') {
      const session = await readJson(req);
      const result = await saveToRecord(session);
      return reply(req, res, result.status, result.body);
    }
    if (!keyMatches(headerKey(req.headers))) return reply(req, res, 401, { ok: false });
    if (req.method === 'GET') return reply(req, res, 200, await loadRecord());
    if (req.method === 'DELETE') {
      const fromUrl = (() => {
        try {
          return new URL(req.url ?? '/', 'https://local').searchParams.get('mode');
        } catch {
          return null;
        }
      })();
      const mode = req.query?.mode ?? fromUrl;
      const value = Array.isArray(mode) ? mode[0] : mode;
      if (value !== 'live' && value !== 'demo') return reply(req, res, 400, { ok: false });
      const result = await deleteFromRecord(value);
      return reply(req, res, result.status, result.body);
    }
    return reply(req, res, 405, { ok: false });
  } catch (err) {
    console.error(err);
    return reply(req, res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
