/**
 * Google Sheet connection, same idea as a Google Form.
 * WEBHOOK is the Apps Script web app URL (ends in /exec) after you deploy
 * scripts/listening-study-sheet.gs. Until it is set, live responses are not
 * written to a spreadsheet.
 */
const TOKEN = 'lst_9k3mQ7wP2nX8vR4tL6hJ';
const WEBHOOK = process.env.SHEETS_WEBHOOK_URL?.trim() || 'https://script.google.com/macros/s/AKfycbzQEiPhnZOEW1GxC5HkxV0EJDOF_Y1VrwwA6lwc45JFNOq4CCQxVCHKUayPjZYWEz8DuQ/exec';

function configured() {
  return WEBHOOK.length > 0;
}

async function callSheet(payload) {
  const res = await fetch(WEBHOOK, {
    method: 'POST',
    headers: { 'content-type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ token: TOKEN, ...payload }),
    redirect: 'follow',
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('The spreadsheet did not accept the response.');
  }
  if (!data.ok) throw new Error(data.error || 'The spreadsheet rejected the response.');
  return data;
}

async function save(session, tables) {
  const data = await callSheet({
    action: 'save',
    session,
    response: tables.response,
    recordings: tables.recordings,
    codes: tables.codes,
  });
  return { result: data.result === 'duplicate' ? 'duplicate' : 'saved', sheetUrl: data.sheetUrl || '' };
}

async function syncCodes(codes) {
  const data = await callSheet({ action: 'codes', codes });
  return data.sheetUrl || '';
}

async function load() {
  const data = await callSheet({ action: 'load' });
  return { sessions: Array.isArray(data.sessions) ? data.sessions : [], sheetUrl: data.sheetUrl || '' };
}

async function remove(mode, codes) {
  const data = await callSheet({ action: 'delete', mode, codes });
  return data.removed ?? 0;
}

module.exports = { configured, save, load, remove, syncCodes };
