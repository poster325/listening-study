const KEY = (process.env.RESEARCHER_KEY || 'ZXNYH8JY').trim();

function researcherKey() {
  return KEY;
}

function keyMatches(given) {
  if (typeof given !== 'string') return false;
  const a = Buffer.from(KEY);
  const b = Buffer.from(given.trim());
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function headerKey(headers) {
  const value = headers?.['x-researcher-key'] ?? headers?.get?.('x-researcher-key');
  return Array.isArray(value) ? value[0] : value;
}

async function readJson(req) {
  if (req.body != null && req.body !== '') {
    if (typeof req.body === 'string') return JSON.parse(req.body);
    if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8'));
    if (typeof req.body === 'object' && !req.body.getReader) return req.body;
  }
  if (typeof req.json === 'function') {
    try {
      return await req.json();
    } catch {
      return {};
    }
  }
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

async function reply(req, res, status, body, extraHeaders) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = {
    'cache-control': 'no-store',
    'content-type': typeof body === 'string' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
    ...extraHeaders,
  };
  if (res && typeof res.status === 'function') {
    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    res.status(status).send(payload);
    return;
  }
  return new Response(payload, { status, headers });
}

module.exports = { researcherKey, keyMatches, headerKey, readJson, reply };
