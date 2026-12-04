const { keyMatches, readJson, reply } = require('../_lib/auth.js');

module.exports = async function handler(req, res) {
  try {
    if (req.method !== 'POST') return reply(req, res, 405, { ok: false });
    const body = await readJson(req);
    if (!keyMatches(body?.key)) return reply(req, res, 401, { ok: false });
    return reply(req, res, 200, { ok: true });
  } catch (err) {
    console.error(err);
    return reply(req, res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
