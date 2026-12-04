import { keyMatches, researcherKey } from '../../src/lib/researcherAuth';

type Res = {
  status: (code: number) => { json: (body: unknown) => void; send: (body: string) => void };
  setHeader: (name: string, value: string) => void;
};

export function sendJson(res: Res, status: number, body: unknown) {
  res.setHeader('cache-control', 'no-store');
  res.status(status).json(body);
}

export function sendCsv(res: Res, filename: string, csv: string) {
  res.setHeader('cache-control', 'no-store');
  res.setHeader('content-type', 'text/csv; charset=utf-8');
  res.setHeader('content-disposition', `attachment; filename="${filename}"`);
  res.status(200).send(csv);
}

export function readJson(body: unknown): unknown {
  if (typeof body === 'string') return body ? JSON.parse(body) : {};
  if (body && typeof body === 'object') return body;
  return {};
}

export function headerKey(headers: Record<string, string | string[] | undefined>) {
  const value = headers['x-researcher-key'];
  return Array.isArray(value) ? value[0] : value;
}

export function authorized(headers: Record<string, string | string[] | undefined>) {
  return keyMatches(researcherKey(), headerKey(headers));
}
