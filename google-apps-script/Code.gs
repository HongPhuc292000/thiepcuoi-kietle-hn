/* Paste into Google Apps Script. Configure SPREADSHEET_ID in Script Properties. */
var WISH_HEADERS = ['ID', 'Tên', 'Lời chúc', 'Thời gian', 'Đã duyệt'];
var WISH_SHEET = 'LoiChuc';
var MAX_WISHES = 5000;

function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
function settings_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('CONFIG');
  return { props: props, id: id };
}
function sheet_(settings) {
  var sheet = SpreadsheetApp.openById(settings.id).getSheetByName(WISH_SHEET);
  if (!sheet || sheet.getRange(1, 1, 1, 5).getDisplayValues()[0].join('|') !== WISH_HEADERS.join('|')) throw new Error('CONFIG');
  return sheet;
}
function lastWishRow_(sheet) {
  var last = sheet.getLastRow();
  if (last <= 1) return 1;
  // Checkbox FALSE values in E are not guestbook entries.
  var data = sheet.getRange(2, 1, last - 1, 4).getValues();
  for (var i = data.length - 1; i >= 0; i--) {
    if (data[i].some(function (value) { return value !== '' && value !== null; })) return i + 2;
  }
  return 1;
}
function checkboxRows_(sheet, start, count) {
  if (count <= 0) return;
  var checkbox = SpreadsheetApp.newDataValidation().requireCheckbox().build();
  sheet.getRange(start, 5, count, 1).setDataValidation(checkbox);
}
// Run manually in the editor as the owner. No HTTP route calls this function.
function setupGuestbook() {
  var settings = settings_();
  var book = SpreadsheetApp.openById(settings.id);
  var sheet = book.getSheetByName(WISH_SHEET) || book.insertSheet(WISH_SHEET);
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, 5).setValues([WISH_HEADERS]);
  sheet_(settings); // Refuse to overwrite a sheet with an unexpected schema.
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, 5).setFontWeight('bold');
  checkboxRows_(sheet, 2, lastWishRow_(sheet) - 1);
}
// Owner-only maintenance: preserve a full backup, then move existing wishes to row 2.
// This function is never exposed through doGet/doPost.
function repairGuestbookRows() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new Error('Guestbook busy. Try again shortly.');
  try {
    var settings = settings_();
    var book = SpreadsheetApp.openById(settings.id);
    var sheet = sheet_(settings);
    var last = sheet.getLastRow();
    if (last <= 1) return { movedRows: 0 };
    var saved = sheet.getRange(2, 1, last - 1, 5).getValues().filter(function (row) {
      return row.slice(0, 4).some(function (value) { return value !== '' && value !== null; });
    });
    var backupName = 'LoiChuc_backup_' + Date.now();
    sheet.copyTo(book).setName(backupName);
    var body = sheet.getRange(2, 1, last - 1, 5);
    body.clearContent();
    body.clearDataValidations();
    if (saved.length) {
      saved.forEach(function (row) {
        if (typeof row[1] === 'string') row[1] = literal_(row[1]);
        if (typeof row[2] === 'string') row[2] = literal_(row[2]);
      });
      sheet.getRange(2, 1, saved.length, 5).setValues(saved);
      checkboxRows_(sheet, 2, saved.length);
    }
    SpreadsheetApp.flush();
    console.log(JSON.stringify({ backup: backupName, movedRows: saved.length, firstRow: saved.length ? 2 : null }));
    return { backup: backupName, movedRows: saved.length };
  } finally { lock.releaseLock(); }
}
function doGet(e) {
  try {
    if (!e || !e.parameter || e.parameter.action !== 'list') return json_({ ok: false, code: 'VALIDATION' });
    var sheet = sheet_(settings_());
    var count = lastWishRow_(sheet) - 1;
    if (count <= 0) return json_({ ok: true, wishes: [] });
    if (count > MAX_WISHES) throw new Error('CAPACITY');
    var values = sheet.getRange(2, 1, count, 5).getValues();
    var display = sheet.getRange(2, 1, count, 5).getDisplayValues();
    var wishes = [];
    for (var i = values.length - 1; i >= 0 && wishes.length < 100; i--) {
      // Only an actual checked checkbox grants approval; arbitrary text cannot.
      if (values[i][4] !== true) continue;
      var date = new Date(values[i][3]);
      if (!isFinite(date.getTime())) continue;
      wishes.push({ name: display[i][1].slice(0, 80), message: display[i][2].slice(0, 2000), createdAt: date.toISOString() });
    }
    return json_({ ok: true, wishes: wishes });
  } catch (_) { return json_({ ok: false, code: 'UNAVAILABLE' }); }
}
function literal_(text) {
  // Prevent spreadsheet formula execution, including formulas after whitespace.
  return /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
}
function doPost(e) {
  var lock;
  try {
    if (!e || !e.postData || e.postData.length > 16000) throw new Error('VALIDATION');
    var p = e.parameter || {};
    if (p.action !== 'submit') throw new Error('VALIDATION');
    if (p.website) throw new Error('VALIDATION');
    var name = typeof p.name === 'string' ? p.name.trim() : '';
    var message = typeof p.message === 'string' ? p.message.trim() : '';
    var id = String(p.requestId || '');
    if (!name || name.length > 80 || !message || message.length > 2000 || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)) throw new Error('VALIDATION');
    if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(name + message)) throw new Error('VALIDATION');
    if (!isFinite(Number(p.elapsedMs)) || Number(p.elapsedMs) < 3000) throw new Error('TOO_FAST');
    var settings = settings_();
    if (settings.props.getProperty('GUESTBOOK_CLOSED') === 'true') throw new Error('CLOSED');
    lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) throw new Error('RATE_LIMIT');
    var sheet = sheet_(settings);
    var count = lastWishRow_(sheet) - 1;
    if (count > MAX_WISHES) throw new Error('CLOSED');
    var range = count > 0 ? sheet.getRange(2, 1, count, 5) : null;
    var rows = range ? range.getDisplayValues() : [];
    var raw = range ? range.getValues() : [];
    var safeName = literal_(name);
    var safeMessage = literal_(message);
    for (var i = rows.length - 1; i >= 0; i--) {
      // Retry after an ambiguous network result must not append a second copy.
      if (rows[i][0] === id) return json_({ ok: true, status: 'pending' });
      if (rows[i][1] === name && rows[i][2] === message && Date.now() - new Date(raw[i][3]).getTime() < 600000) return json_({ ok: true, status: 'pending' });
    }
    if (count >= MAX_WISHES) throw new Error('CLOSED');
    // Durable global limits. They bound writes, not all traffic reaching Apps Script.
    var hour = new Date().toISOString().slice(0, 13);
    var day = hour.slice(0, 10);
    var rate;
    try { rate = JSON.parse(settings.props.getProperty('SUBMISSION_RATE') || '{}'); } catch (_) { rate = {}; }
    var hourly = rate.hour === hour ? Number(rate.hourly) || 0 : 0;
    var daily = rate.day === day ? Number(rate.daily) || 0 : 0;
    if (hourly >= 100 || daily >= 500) throw new Error('RATE_LIMIT');
    settings.props.setProperty('SUBMISSION_RATE', JSON.stringify({ hour: hour, day: day, hourly: hourly + 1, daily: daily + 1 }));
    var nextRow = count + 2;
    if (nextRow > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 1);
    sheet.getRange(nextRow, 1, 1, 5).setValues([[id, safeName, safeMessage, new Date(), false]]);
    checkboxRows_(sheet, nextRow, 1);
    SpreadsheetApp.flush();
    return json_({ ok: true, status: 'pending' });
  } catch (error) {
    var allowed = ['VALIDATION', 'RATE_LIMIT', 'TOO_FAST', 'CLOSED'];
    return json_({ ok: false, code: allowed.indexOf(error.message) >= 0 ? error.message : 'UNAVAILABLE' });
  } finally { if (lock && lock.hasLock()) lock.releaseLock(); }
}
