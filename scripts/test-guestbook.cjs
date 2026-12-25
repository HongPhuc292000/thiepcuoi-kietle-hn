const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const headers = ['ID', 'Tên', 'Lời chúc', 'Thời gian', 'Đã duyệt'];
let rows = [headers.slice()];
const properties = { SPREADSHEET_ID: 'private-sheet' };
let locked = false;
const backups = [];
const sheet = {
  getLastRow: () => {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i].some(value => value !== '' && value !== null)) return i + 1;
    return 0;
  },
  getMaxRows: () => Math.max(1000, rows.length),
  insertRowsAfter: () => {},
  copyTo: () => {
    backups.push(rows.map(row => row.slice()));
    return { setName: name => { assert.match(name, /^LoiChuc_backup_/); } };
  },
  getRange: (row, col, height, width) => ({
    getValues: () => rows.slice(row - 1, row - 1 + height).map(cells => cells.slice(col - 1, col - 1 + width)),
    getDisplayValues: () => rows.slice(row - 1, row - 1 + height).map(cells => cells.slice(col - 1, col - 1 + width).map(value => value instanceof Date ? value.toISOString() : String(value).replace(/^'(?=[=+@-])/, ''))),
    setValues: values => {
      values.forEach((cells, i) => {
        if (!rows[row - 1 + i]) rows[row - 1 + i] = ['', '', '', '', ''];
        cells.forEach((value, j) => { rows[row - 1 + i][col - 1 + j] = value; });
      });
    },
    setDataValidation: () => {},
    clearDataValidations: () => {},
    clearContent: () => {
      for (let i = row - 1; i < row - 1 + height; i++) for (let j = col - 1; j < col - 1 + width; j++) rows[i][j] = '';
    }
  })
};
const context = vm.createContext({
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: value => ({ setMimeType: () => JSON.parse(value) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties[key] ?? null, setProperty: (key, value) => { properties[key] = value; } }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush: () => {}, newDataValidation: () => ({ requireCheckbox: () => ({ build: () => ({}) }) }) },
  console: { log: () => {} },
  LockService: { getScriptLock: () => ({ tryLock: () => { locked = true; return true; }, hasLock: () => locked, releaseLock: () => { locked = false; } }) }
});
vm.runInContext(fs.readFileSync('google-apps-script/Code.gs', 'utf8'), context);
function post(overrides = {}) {
  return context.doPost({ postData: { length: 300 }, parameter: { action: 'submit', name: 'Khách', message: 'Chúc hai bạn hạnh phúc!', requestId: randomUUID(), website: '', elapsedMs: '5000', ...overrides } });
}
assert.equal(post({ name: 'a'.repeat(81) }).code, 'VALIDATION');
assert.equal(post({ message: 'x'.repeat(2001) }).code, 'VALIDATION');
assert.equal(post({ website: 'spam' }).code, 'VALIDATION');
assert.equal(post({ elapsedMs: '2' }).code, 'TOO_FAST');
assert.equal(post({ action: 'delete' }).code, 'VALIDATION');
const id = randomUUID();
assert.equal(post({ requestId: id }).ok, true);
assert.equal(rows.length, 2);
assert.equal(rows[1][4], false);
assert.equal(locked, false);
assert.equal(context.doGet({ parameter: { action: 'list' } }).wishes.length, 0);
assert.equal(post({ requestId: id }).ok, true);
assert.equal(rows.length, 2, 'Retries must not duplicate saved wishes');
assert.equal(post().ok, true);
assert.equal(rows.length, 2, 'Same content within 10 minutes must not duplicate');
rows[1][4] = 'true';
assert.equal(context.doGet({ parameter: { action: 'list' } }).wishes.length, 0, 'Text is not approval');
rows[1][4] = true;
const publicData = context.doGet({ parameter: { action: 'list' } });
assert.equal(publicData.wishes.length, 1);
assert.deepEqual(Object.keys(publicData.wishes[0]).sort(), ['createdAt', 'message', 'name']);
assert.equal(post({ name: '=IMPORTXML("x")', message: '=1+1' }).ok, true);
assert.ok(rows.at(-1)[1].startsWith("'="));
assert.ok(rows.at(-1)[2].startsWith("'="));
properties.SUBMISSION_RATE = JSON.stringify({ hour: new Date().toISOString().slice(0, 13), day: new Date().toISOString().slice(0, 10), hourly: 100, daily: 100 });
assert.equal(post({ message: 'Another wish' }).code, 'RATE_LIMIT');
assert.equal(locked, false);
properties.GUESTBOOK_CLOSED = 'true';
assert.equal(post().code, 'CLOSED');
assert.equal(context.doGet({ parameter: { action: 'list' } }).ok, true);
properties.GUESTBOOK_CLOSED = 'false';
delete properties.SUBMISSION_RATE;
rows = [headers.slice(), ...Array.from({ length: 999 }, () => ['', '', '', '', false])];
assert.equal(post({ message: 'First wish with prefilled checkboxes' }).ok, true);
assert.equal(rows[1][2], 'First wish with prefilled checkboxes', 'Checkbox-only rows must not push the first wish to row 1001');
assert.equal(post({ message: 'Second wish with prefilled checkboxes' }).ok, true);
assert.equal(rows[2][2], 'Second wish with prefilled checkboxes');
const legacyDate = new Date();
rows.push([randomUUID(), 'Legacy guest', '=1+1', legacyDate, true]);
const repair = context.repairGuestbookRows();
assert.equal(repair.movedRows, 3);
assert.equal(backups.length, 1, 'Repair must create a full backup before changing data');
assert.equal(backups[0][1000][1], 'Legacy guest');
assert.equal(rows[3][1], 'Legacy guest', 'Legacy wish at row 1001 must move up without loss');
assert.equal(rows[3][4], true, 'Repair must preserve moderation');
assert.equal(rows[3][2], "'=1+1", 'Repair must preserve formula protection');
assert.equal(sheet.getLastRow(), 4);
assert.equal(context.doGet({ parameter: { action: 'list' } }).wishes.length, 1);
delete properties.SPREADSHEET_ID;
properties.GUESTBOOK_CLOSED = 'false';
assert.equal(post().ok, false, 'Missing sheet configuration must fail closed');
assert.equal(context.doGet({ parameter: { action: 'delete' } }).ok, false);
console.log('PASS: moderation, validation, formula protection, deduplication, limits, checkbox-only rows, consecutive writes, backup/repair of row 1001, approval preservation, lock release.');
