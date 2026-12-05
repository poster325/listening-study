/**
 * Bound to the response spreadsheet: Extensions → Apps Script.
 * Deploy → New deployment → Web app → Execute as Me → Who has access: Anyone.
 * Paste the web app URL (ends in /exec) into api/_lib/sheets.js as WEBHOOK.
 *
 * This script only reads and writes the spreadsheet it is bound to.
 * It does not use Google Drive. Google still shows an "unverified app"
 * screen because a personal script is not reviewed by Google.
 */
var TOKEN = 'lst_9k3mQ7wP2nX8vR4tL6hJ';
var SCRIPT = 'handed-out-2';

function doGet() {
  var ss = SpreadsheetApp.getActive();
  return out({ ok: true, script: SCRIPT, sheetUrl: ss.getUrl(), headers: headerRow(ss) });
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.token !== TOKEN) return out({ ok: false, error: 'rejected' });
    var ss = SpreadsheetApp.getActive();
    if (!ss) return out({ ok: false, error: 'Bind this script to the spreadsheet.' });
    if (body.action === 'save') return out(saveSession(ss, body));
    if (body.action === 'headers') return out({ ok: true, script: SCRIPT, headers: headerRow(ss) });
    if (body.action === 'codes') {
      writeCodes(ss, body.codes);
      return out({ ok: true, script: SCRIPT, sheetUrl: ss.getUrl(), headers: headerRow(ss) });
    }
    if (body.action === 'load') return out({ ok: true, storage: 'ready', sheetUrl: ss.getUrl(), sessions: loadSessions(ss) });
    if (body.action === 'delete') return out(deleteMode(ss, body.mode, body.codes));
    return out({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function out(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function saveSession(ss, body) {
  var session = body.session;
  if (!session || !session.sessionId) return { ok: false, error: 'Missing session.' };
  var existing = readSession(ss, session.sessionId);
  if (existing && existing.status === 'completed') return { ok: true, result: 'duplicate' };
  writeSession(ss, session);
  upsert(sheetNamed(ss, 'Responses'), body.response.columns, body.response.rows, session.sessionId);
  upsert(sheetNamed(ss, 'Recordings'), body.recordings.columns, body.recordings.rows, session.sessionId);
  var codeChanged = !existing || session.status === 'completed' || !ss.getSheetByName('Codes');
  if (body.codes && codeChanged) writeCodes(ss, body.codes);
  return { ok: true, result: 'saved', sheetUrl: ss.getUrl() };
}

function loadSessions(ss) {
  if (!ss) ss = SpreadsheetApp.getActive();
  var sessions = [];
  var groups = rawGroups(ss);
  Object.keys(groups).forEach(function (id) {
    try {
      sessions.push(JSON.parse(groups[id].join('')));
    } catch (err) {
      /* skip a damaged row */
    }
  });
  sessions.sort(function (a, b) {
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
  return sessions;
}

function deleteMode(ss, mode, codes) {
  var removed = 0;
  var ids = {};
  loadSessions(ss).forEach(function (session) {
    if (session.mode !== mode) return;
    ids[session.sessionId] = true;
    removed++;
  });
  dropRaw(ss, ids);
  dropIds(sheetNamed(ss, 'Responses'), ids);
  dropIds(sheetNamed(ss, 'Recordings'), ids);
  if (codes) writeCodes(ss, codes);
  return { ok: true, removed: removed };
}

function writeCodes(ss, roster) {
  if (!roster || !roster.columns || !roster.rows) return;
  var sessions = loadSessions(ss);
  var byCode = {};
  sessions.forEach(function (s) {
    if (!s || s.mode !== 'live' || !s.assignment || !s.assignment.code) return;
    var code = String(s.assignment.code).trim().toUpperCase();
    var prev = byCode[code];
    if (!prev || (prev.status !== 'completed' && s.status === 'completed')) byCode[code] = s;
  });
  var marks = readHandedOut(ss);
  var extra = ['status', 'handed_out', 'session_id', 'started_at', 'completed_at'];
  var columns = roster.columns.slice();
  var codeAt = columns.indexOf('code');
  if (columns.indexOf('handed_out') === -1) {
    if (codeAt === -1) columns.push('handed_out');
    else columns.splice(codeAt + 1, 0, 'handed_out');
  }
  extra.forEach(function (name) {
    if (columns.indexOf(name) === -1) columns.push(name);
  });
  var codeIdx = roster.columns.indexOf('code');
  var rows = roster.rows.map(function (row) {
    var code = codeIdx === -1 ? '' : String(row[codeIdx] || '').trim().toUpperCase();
    var session = byCode[code];
    var status = !session ? 'available' : session.status === 'completed' ? 'completed' : 'in progress';
    var padded = align(columns, roster.columns, row);
    var extraValues = {
      status: status,
      handed_out: marks[code] || 'X',
      session_id: session ? String(session.sessionId || '') : '',
      started_at: session ? String(session.createdAt || '') : '',
      completed_at: session && session.status === 'completed' ? String(session.completedAt || '') : '',
    };
    return columns.map(function (name, i) {
      return extra.indexOf(name) === -1 ? padded[i] : extraValues[name];
    });
  });
  writeTable(ss, 'Codes', columns, rows);
}

function writeTable(ss, name, columns, rows) {
  var sheet = sheetNamed(ss, name);
  var all = [columns].concat(rows);
  sheet.clear();
  sheet.getRange(1, 1, all.length, columns.length).setValues(all);
  sheet.setFrozenRows(1);
  if (name === 'Codes' && sheet.getIndex() !== 1) {
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(1);
  }
  var mark = columns.indexOf('handed_out');
  if (mark !== -1 && rows.length) {
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(['O', 'X'], true).setAllowInvalid(false).build();
    var markRange = sheet.getRange(2, mark + 1, rows.length, 1);
    markRange.setDataValidation(rule);
    sheet.getRange(1, mark + 1).setNote('O = you gave this code out. X = not yet.');
    sheet.setColumnWidth(mark + 1, 120);
    markRange.setBackgrounds(rows.map(function (row) {
      return [row[mark] === 'O' ? '#d9ead3' : '#fff3bf'];
    }));
  }
}

function headerRow(ss) {
  var sheet = ss.getSheetByName('Codes');
  if (!sheet || sheet.getLastColumn() < 1) return [];
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (cell) {
    return String(cell);
  });
}

function readHandedOut(ss) {
  var marks = {};
  var sheet = ss.getSheetByName('Codes');
  if (!sheet || sheet.getLastRow() < 2) return marks;
  var values = sheet.getDataRange().getValues();
  var header = values[0].map(function (c) { return String(c); });
  var codeCol = header.indexOf('code');
  var markCol = header.indexOf('handed_out');
  if (codeCol === -1 || markCol === -1) return marks;
  for (var r = 1; r < values.length; r++) {
    var code = String(values[r][codeCol] || '').trim().toUpperCase();
    var raw = String(values[r][markCol] || '').trim().toUpperCase();
    if (!code) continue;
    if (raw === 'O' || raw === 'X') marks[code] = raw;
  }
  return marks;
}

function readSession(ss, sessionId) {
  var groups = rawGroups(ss);
  if (!groups[sessionId]) return null;
  try {
    return JSON.parse(groups[sessionId].join(''));
  } catch (err) {
    return null;
  }
}

function writeSession(ss, session) {
  var sheet = rawSheet(ss);
  var json = JSON.stringify(session);
  var parts = [];
  for (var i = 0; i < json.length; i += 40000) parts.push(json.substring(i, i + 40000));
  var values = sheet.getLastRow() ? sheet.getDataRange().getValues() : [['session_id', 'part', 'text']];
  var kept = [values[0][0] ? values[0] : ['session_id', 'part', 'text']];
  if (String(kept[0][0]) !== 'session_id') kept = [['session_id', 'part', 'text']];
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][0] || '') === session.sessionId) continue;
    kept.push([String(values[r][0] || ''), String(values[r][1] || ''), String(values[r][2] || '')]);
  }
  parts.forEach(function (part, index) {
    kept.push([session.sessionId, String(index), part]);
  });
  sheet.clear();
  sheet.getRange(1, 1, kept.length, 3).setValues(kept);
  sheet.hideSheet();
}

function rawGroups(ss) {
  var sheet = ss.getSheetByName('Raw');
  var groups = {};
  if (!sheet || sheet.getLastRow() < 2) return groups;
  var values = sheet.getDataRange().getValues();
  for (var r = 1; r < values.length; r++) {
    var id = String(values[r][0] || '');
    if (!id) continue;
    var part = Number(values[r][1] || 0);
    if (!groups[id]) groups[id] = [];
    groups[id][part] = String(values[r][2] || '');
  }
  return groups;
}

function dropRaw(ss, ids) {
  var sheet = ss.getSheetByName('Raw');
  if (!sheet || !sheet.getLastRow()) return;
  var values = sheet.getDataRange().getValues();
  var kept = [['session_id', 'part', 'text']];
  for (var r = 1; r < values.length; r++) {
    if (ids[String(values[r][0] || '')]) continue;
    kept.push([String(values[r][0] || ''), String(values[r][1] || ''), String(values[r][2] || '')]);
  }
  sheet.clear();
  sheet.getRange(1, 1, kept.length, 3).setValues(kept);
  sheet.hideSheet();
}

function rawSheet(ss) {
  return sheetNamed(ss, 'Raw');
}

function sheetNamed(ss, name) {
  if (name === 'Responses') {
    var only = ss.getSheets();
    if (!ss.getSheetByName('Responses') && only.length === 1 && only[0].getLastRow() === 0) only[0].setName('Responses');
  }
  var sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  sheet.setFrozenRows(1);
  return sheet;
}

function upsert(sheet, columns, rows, sessionId) {
  var values = sheet.getLastRow() ? sheet.getDataRange().getValues() : [];
  var oldHeader = values.length ? values[0].map(function (c) { return String(c); }) : [];
  var header = oldHeader.slice();
  columns.forEach(function (c) {
    if (header.indexOf(c) === -1) header.push(c);
  });
  if (!header.length) header = columns.slice();
  var idCol = header.indexOf('session_id');
  var kept = [];
  for (var r = 1; r < values.length; r++) {
    if (idCol !== -1 && String(values[r][idCol] || '') === sessionId) continue;
    if (values[r].join('') === '') continue;
    kept.push(align(header, oldHeader, values[r]));
  }
  var fresh = (rows || []).map(function (row) { return align(header, columns, row); });
  var all = [header].concat(kept).concat(fresh);
  sheet.clear();
  sheet.getRange(1, 1, all.length, header.length).setValues(all);
  sheet.setFrozenRows(1);
}

function dropIds(sheet, ids) {
  if (!sheet.getLastRow()) return;
  var values = sheet.getDataRange().getValues();
  var header = values[0].map(function (c) { return String(c); });
  var idCol = header.indexOf('session_id');
  if (idCol === -1) return;
  var kept = [header];
  for (var r = 1; r < values.length; r++) {
    if (ids[String(values[r][idCol] || '')]) continue;
    kept.push(align(header, header, values[r]));
  }
  sheet.clear();
  sheet.getRange(1, 1, kept.length, header.length).setValues(kept);
  sheet.setFrozenRows(1);
}

function align(header, sourceHeader, row) {
  return header.map(function (name) {
    var i = sourceHeader.indexOf(name);
    if (i === -1 || i >= row.length || row[i] == null) return '';
    return String(row[i]);
  });
}
