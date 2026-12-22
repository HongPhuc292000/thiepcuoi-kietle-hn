const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const headers = ['ID', 'Tên', 'Lời chúc', 'Thời gian', 'Đã duyệt'];
let rows = [headers.slice()];
const properties = { SPREADSHEET_ID: 'private-sheet' };
let locked = false;
const sheet = {
  getLastRow: () => rows.length,
  getRange: (row, col, height, width) => ({
    getValues: () => rows.slice(row - 1, row - 1 + height).map(cells => cells.slice(col - 1, col - 1 + width)),
    getDisplayValues: () => rows.slice(row - 1, row - 1 + height).map(cells => cells.slice(col - 1, col - 1 + width).map(value => value instanceof Date ? value.toISOString() : String(value).replace(/^'(?=[=+@-])/, '')))
  }),
  appendRow: row => rows.push(row)
};
const context = vm.createContext({
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: value => ({ setMimeType: () => JSON.parse(value) }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties[key] ?? null, setProperty: (key, value) => { properties[key] = value; } }) },
  SpreadsheetApp: { openById: () => ({ getSheetByName: () => sheet }), flush: () => {} },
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
delete properties.SPREADSHEET_ID;
properties.GUESTBOOK_CLOSED = 'false';
assert.equal(post().ok, false, 'Missing sheet configuration must fail closed');
assert.equal(context.doGet({ parameter: { action: 'delete' } }).ok, false);
console.log('PASS: moderation, private fields, validation, formula protection, idempotency, duplicate content, write limits, close switch, missing sheet configuration, lock release.');
