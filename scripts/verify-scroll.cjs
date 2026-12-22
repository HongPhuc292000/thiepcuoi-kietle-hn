const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const server = spawn(process.execPath, ['server.cjs', '--port', '3002'], { cwd: path.resolve(__dirname, '..'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Test server exited: ${code}`)));
    });
    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const errors = [];
    async function newPage(options = {}) {
      const page = await browser.newPage(options);
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://www.google.com/**', route => route.abort());
      return page;
    }
    for (const mobile of [false, true]) {
      const page = await newPage({ viewport: { width: mobile ? 390 : 1440, height: 844 }, hasTouch: mobile });
      await page.goto('http://localhost:3002');
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => scrollY), 0, 'Cover must remain still');
      await page.locator('#envelope a').click();
      await page.waitForFunction(() => scrollY > 20);
      if (mobile) await page.touchscreen.tap(10, 100);
      else await page.mouse.wheel(0, 100);
      await page.waitForFunction(() => !document.documentElement.classList.contains('auto-scrolling'));
      await page.waitForTimeout(300);
      const stoppedAt = await page.evaluate(() => scrollY);
      await page.waitForTimeout(450);
      assert.equal(await page.evaluate(() => scrollY), stoppedAt, 'Auto-scroll must stop after manual input');
      await page.close();
    }
    const direct = await newPage();
    await direct.goto('http://localhost:3002/?open=1');
    await direct.waitForFunction(() => scrollY > 20);
    await direct.keyboard.press('ArrowDown');
    await direct.waitForTimeout(300);
    const stoppedAt = await direct.evaluate(() => scrollY);
    await direct.waitForTimeout(400);
    assert.equal(await direct.evaluate(() => scrollY), stoppedAt);
    await direct.close();
    const pending = await newPage();
    await pending.goto('http://localhost:3002/?open=1');
    await pending.keyboard.press('Escape');
    await pending.waitForTimeout(3300);
    assert.equal(await pending.evaluate(() => scrollY), 0, 'Input during the delay must cancel auto-scroll');
    await pending.close();
    const reduced = await newPage({ reducedMotion: 'reduce' });
    await reduced.goto('http://localhost:3002/?open=1');
    await reduced.waitForTimeout(3300);
    assert.equal(await reduced.evaluate(() => scrollY), 0, 'Respect reduced-motion preference');
    assert.deepEqual(errors, []);
    console.log('PASS: desktop/mobile auto-scroll, cover stays still, wheel/touch/keyboard cancellation, direct URL, cancellation during delay, reduced motion.');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
