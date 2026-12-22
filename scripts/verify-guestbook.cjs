const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');

(async () => {
  const server = spawn(process.execPath, ['server.cjs', '--port', '3005'], { cwd: path.resolve(__dirname, '..'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Test server exited: ${code}`)));
    });
    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const errors = [];
    const endpoint = 'https://script.google.com/macros/s/test-deployment/exec';
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    page.on('pageerror', error => errors.push(error.message));
    await page.route('https://www.google.com/**', route => route.abort());
    await page.goto('http://localhost:3005/?open=1');
    await page.keyboard.press('Escape');
    const form = page.locator('textarea[placeholder="Nhập lời chúc*"]').locator('xpath=ancestor::form');
    await form.scrollIntoViewIfNeeded();
    assert.equal(await form.locator('button[type="submit"]').isDisabled(), true);
    assert.match(await page.locator('.guestbook-status').textContent(), /chưa mở/);
    let result = 'RATE_LIMIT';
    const submissions = [];
    await page.route('**/guestbook-config.js', route => route.fulfill({ contentType: 'text/javascript', body: `window.WEDDING_GUESTBOOK={endpoint:'${endpoint}'};` }));
    await page.route(`${endpoint}*`, async route => {
      const request = route.request();
      let data;
      if (request.method() === 'GET') data = { ok: true, wishes: [{ name: '<img src=x onerror=alert(1)>', message: 'Lời chúc công khai <script>alert(1)</script>', createdAt: '2026-12-22T12:00:00Z' }] };
      else {
        const values = Object.fromEntries(new URLSearchParams(request.postData()));
        assert.equal(values.token, undefined);
        assert.equal(request.method(), 'POST');
        submissions.push(values);
        if (result === 'NETWORK') { await route.abort(); return; }
        data = result === 'OK' ? { ok: true, status: 'pending' } : { ok: false, code: result };
      }
      await route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(data) });
    });
    await page.reload();
    await page.keyboard.press('Escape');
    await form.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('.guestbook-wish'));
    assert.equal(await page.locator('#guestbook-list img, #guestbook-list script').count(), 0);
    assert.match(await page.locator('#guestbook-list').textContent(), /<script>/);
    const name = form.locator('input[placeholder="Nhập tên*"]');
    const message = form.locator('textarea');
    const submit = form.locator('button[type="submit"]');
    await name.fill('Khách mới');
    await message.fill('Chúc hai bạn thật hạnh phúc!');
    await submit.click();
    await page.waitForFunction(() => document.querySelector('.guestbook-status').textContent.includes('Hiện có nhiều lời chúc'));
    assert.equal(await message.inputValue(), 'Chúc hai bạn thật hạnh phúc!');
    assert.equal(await submit.isDisabled(), false);
    result = 'NETWORK';
    await submit.click();
    await page.waitForFunction(() => document.querySelector('.guestbook-status').textContent.includes('Chưa xác nhận'));
    assert.equal(await message.inputValue(), 'Chúc hai bạn thật hạnh phúc!');
    result = 'OK';
    await submit.click();
    await page.waitForFunction(() => document.querySelector('.guestbook-status').textContent.includes('sau khi được duyệt'));
    assert.equal(await message.inputValue(), '');
    assert.equal(submissions.length, 3);
    assert.equal(new Set(submissions.map(item => item.requestId)).size, 1, 'Retries must keep the same request ID');
    assert.equal(await page.locator('#guestbook-list').textContent().then(text => text.includes('Khách mới')), false, 'Pending wish must not appear publicly');
    assert.equal(await page.evaluate(() => localStorage.getItem('wedding-wishes')), null);
    await fs.mkdir('artifacts', { recursive: true });
    await form.screenshot({ path: 'artifacts/guestbook-connected-mobile.png' });
    await page.reload();
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('.guestbook-wish'));
    assert.equal(await page.locator('.guestbook-wish').count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS: unconfigured lock, public API list, text-only rendering, server rejection, network ambiguity, preserved draft/request ID, pending moderation, no local publication, reload.');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
