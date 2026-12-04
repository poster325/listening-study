const { readJson, reply } = require('./_lib/auth');
const { loadRecord } = require('./_lib/record');

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return reply(req, res, 405, { ok: false });
  try {
    const body = await readJson(req);
    const code = String(body.code || '').trim().toUpperCase();
    if (!code) return reply(req, res, 400, { ok: false });
    const record = await loadRecord();
    const used = (record.sessions || []).some(
      (session) => session.mode === 'live' && String(session.assignment?.code || '').trim().toUpperCase() === code,
    );
    return reply(req, res, 200, { ok: true, used });
  } catch (err) {
    console.error(err);
    return reply(req, res, 200, { ok: true, used: false });
  }
};
