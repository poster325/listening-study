import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Session, SessionMode } from '../src/lib/types';
import { StoreError, deleteSessions, keyMatches, listSessions, loadResearcherKey, readCsv, saveSession } from './store';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const port = Number(process.env.PORT) || 8787;

function send(res: ServerResponse, status: number, body: unknown, type = 'application/json; charset=utf-8') {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(payload);
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buf.length;
    if (size > 2_000_000) throw new StoreError('Upload is too large.', 413);
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString('utf8');
}

function headerKey(req: IncomingMessage) {
  const header = req.headers['x-researcher-key'];
  return Array.isArray(header) ? header[0] : header;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const key = await loadResearcherKey(root);

    if (req.method === 'POST' && url.pathname === '/api/researcher/check') {
      const body = JSON.parse(await readBody(req)) as { key?: string };
      if (!keyMatches(key, body.key)) return send(res, 401, { ok: false });
      return send(res, 200, { ok: true });
    }

    if (req.method === 'POST' && url.pathname === '/api/sessions') {
      const session = JSON.parse(await readBody(req)) as Session;
      const result = await saveSession(root, session);
      return send(res, result === 'duplicate' ? 409 : 200, { ok: true, result });
    }

    const allowed = keyMatches(key, headerKey(req));
    if (!allowed && url.pathname.startsWith('/api/')) return send(res, 401, { ok: false });

    if (req.method === 'GET' && url.pathname === '/api/sessions') {
      return send(res, 200, { sessions: await listSessions(root) });
    }

    if (req.method === 'GET' && (url.pathname === '/api/export/recordings.csv' || url.pathname === '/api/export/sessions.csv')) {
      const which = url.pathname.endsWith('sessions.csv') ? 'sessions' : 'recordings';
      try {
        const csv = await readCsv(root, which);
        res.writeHead(200, {
          'content-type': 'text/csv; charset=utf-8',
          'content-disposition': `attachment; filename="${which}.csv"`,
          'cache-control': 'no-store',
        });
        return res.end(csv);
      } catch {
        return send(res, 404, { ok: false, error: 'No responses saved yet.' });
      }
    }

    if (req.method === 'DELETE' && url.pathname === '/api/sessions') {
      const mode = url.searchParams.get('mode');
      if (mode !== 'live' && mode !== 'demo') return send(res, 400, { ok: false });
      const removed = await deleteSessions(root, mode as SessionMode);
      return send(res, 200, { ok: true, removed });
    }

    send(res, 404, { ok: false });
  } catch (err) {
    if (err instanceof StoreError) return send(res, err.status, { ok: false, error: err.message });
    if (err instanceof SyntaxError) return send(res, 400, { ok: false, error: 'The upload was not valid JSON.' });
    console.error(err);
    send(res, 500, { ok: false });
  }
});

const researcherKey = await loadResearcherKey(root);
server.listen(port, () => {
  console.log(`Study server  http://localhost:${port}`);
  console.log(`Researcher key  ${researcherKey}`);
  console.log(`Manager  http://localhost:5173/#/researcher`);
  console.log(`Recordings CSV  ${path.join(root, 'recordings.csv')}`);
  console.log(`Sessions CSV  ${path.join(root, 'sessions.csv')}`);
});
