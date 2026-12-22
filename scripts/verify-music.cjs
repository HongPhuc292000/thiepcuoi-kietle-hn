const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

(async () => {
  const server = spawn(process.execPath, ['server.cjs', '--port', '3001'], { cwd: path.resolve(__dirname, '..'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Test server exited: ${code}`)));
    });
    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=document-user-activation-required'] });
    const errors = [];
    for (const width of [1440, 390]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      const page = await context.newPage();
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://www.google.com/**', route => route.abort());
      await page.goto('http://localhost:3001');
      assert.equal(await page.locator('#music-toggle').isVisible(), false);
      assert.equal(await page.locator('#wedding-music').evaluate(audio => audio.paused), true);
      await page.locator('#envelope a').click();
      await page.waitForFunction(() => document.querySelector('#wedding-music').currentTime > .2);
      assert.equal(await page.locator('#music-toggle').getAttribute('aria-label'), 'Tắt nhạc');
      assert.equal(await page.locator('#wedding-music').evaluate(audio => audio.loop), true);
      await page.locator('#music-toggle').click();
      assert.equal(await page.locator('#wedding-music').evaluate(audio => audio.paused), true);
      assert.equal(await page.locator('#music-toggle').getAttribute('aria-pressed'), 'false');
      const pausedAt = await page.locator('#wedding-music').evaluate(audio => audio.currentTime);
      await page.locator('#music-toggle').click();
      await page.waitForFunction(time => document.querySelector('#wedding-music').currentTime > time + .2, pausedAt);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(250);
      await fs.mkdir('artifacts', { recursive: true });
      await page.screenshot({ path: `artifacts/music-${width}.png` });
      const box = await page.locator('#music-toggle').boundingBox();
      assert.equal(box.width, 48);
      assert.ok(box.x >= 0 && box.x + box.width <= width);
      assert.ok(box.y + box.height <= 844);
      await context.close();
    }
    const directContext = await browser.newContext();
    const direct = await directContext.newPage();
    direct.on('pageerror', error => errors.push(error.message));
    await direct.route('https://www.google.com/**', route => route.abort());
    await direct.goto('http://localhost:3001/?open=1');
    assert.equal(await direct.locator('#music-toggle').isVisible(), true);
    await direct.waitForFunction(() => document.querySelector('#wedding-music').paused);
    await direct.locator('#music-toggle').click();
    await direct.waitForFunction(() => document.querySelector('#wedding-music').currentTime > .2);
    const response = await direct.request.get('http://localhost:3001/assets/wedding-music.mp3');
    assert.equal(response.headers()['content-type'], 'audio/mpeg');
    assert.deepEqual(errors, []);
    console.log('PASS: MP3 decoding/playback, desktop/mobile toggle, pause/resume, loop, direct-link autoplay fallback, audio MIME.');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
