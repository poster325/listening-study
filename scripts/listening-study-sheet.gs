/**
 * Bound to the response spreadsheet: Extensions → Apps Script.
 * Deploy → New deployment → Web app → Execute as Me → Who has access: Anyone.
 * Paste the web app URL (ends in /exec) into api/_lib/sheets.js as WEBHOOK.
 *
 * The sheet then works like a Google Form: one Responses row per person,
 * and one Recordings row per person and song. The full session is kept in
 * the owner's Drive so the manager can reload it.
 */
var TOKEN = 'lst_9k3mQ7wP2nX8vR4tL6hJ';

function doGet() {
  return out({ ok: true, sheetUrl: SpreadsheetApp.getActive().getUrl() });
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
    if (body.action === 'load') return out({ ok: true, storage: 'ready', sheetUrl: ss.getUrl(), sessions: loadSessions() });
    if (body.action === 'delete') return out(deleteMode(ss, body.mode));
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
  var existing = readFile(session.sessionId);
  if (existing && existing.status === 'completed') return { ok: true, result: 'duplicate' };
  writeFile(session);
  upsert(sheetNamed(ss, 'Responses'), body.response.columns, body.response.rows, session.sessionId);
  upsert(sheetNamed(ss, 'Recordings'), body.recordings.columns, body.recordings.rows, session.sessionId);
  return { ok: true, result: 'saved', sheetUrl: ss.getUrl() };
}

function loadSessions() {
  var sessions = [];
  var files = folder().getFiles();
  while (files.hasNext()) {
    var file = files.next();
    if (!/\.json$/.test(file.getName())) continue;
    try {
      sessions.push(JSON.parse(file.getBlob().getDataAsString()));
    } catch (err) {
      /* skip a damaged file */
    }
  }
  sessions.sort(function (a, b) {
    return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
  });
  return sessions;
}

function deleteMode(ss, mode) {
  var removed = 0;
  var files = folder().getFiles();
  var ids = {};
  while (files.hasNext()) {
    var file = files.next();
    if (!/\.json$/.test(file.getName())) continue;
    try {
      var session = JSON.parse(file.getBlob().getDataAsString());
      if (session.mode !== mode) continue;
      ids[session.sessionId] = true;
      file.setTrashed(true);
      removed++;
    } catch (err) {
      /* skip */
    }
  }
  dropIds(sheetNamed(ss, 'Responses'), ids);
  dropIds(sheetNamed(ss, 'Recordings'), ids);
  return { ok: true, removed: removed };
}

function folder() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('folderId');
  if (id) {
    try {
      return DriveApp.getFolderById(id);
    } catch (err) {
      /* folder was deleted */
    }
  }
  var created = DriveApp.createFolder('Listening study sessions');
  props.setProperty('folderId', created.getId());
  return created;
}

function readFile(sessionId) {
  var found = folder().getFilesByName(sessionId + '.json');
  if (!found.hasNext()) return null;
  return JSON.parse(found.next().getBlob().getDataAsString());
}

function writeFile(session) {
  var name = session.sessionId + '.json';
  var found = folder().getFilesByName(name);
  var json = JSON.stringify(session);
  if (found.hasNext()) found.next().setContent(json);
  else folder().createFile(name, json, MimeType.JSON);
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
