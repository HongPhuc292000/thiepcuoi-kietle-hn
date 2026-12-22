const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

(async () => {
  const server = spawn(process.execPath, ['server.cjs', '--port', '3004'], { cwd: path.resolve(__dirname, '..'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Test server exited: ${code}`)));
    });
    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const errors = [];
    await fs.mkdir('artifacts', { recursive: true });
    for (const mobile of [false, true]) {
      const page = await browser.newPage({ viewport: { width: mobile ? 390 : 1440, height: 844 }, hasTouch: mobile, isMobile: mobile });
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://www.google.com/**', route => route.abort());
      await page.goto('http://localhost:3004/?open=1');
      await page.keyboard.press('Escape');
      const button = page.locator('.gift-envelope');
      await button.scrollIntoViewIfNeeded();
      await page.locator('.ienv-card').evaluate(image => image.decode());
      const front = page.locator('.ienv-card');
      const back = page.locator('.ienv-back');
      assert.equal(await front.evaluate(node => getComputedStyle(node).animationName), 'ienvFloatMain');
      assert.match(await back.evaluate(node => getComputedStyle(node).animationName), /ienvFloat/);
      if (!mobile) {
        await button.hover();
        assert.match(await front.evaluate(node => getComputedStyle(node).animationName), /ienvGrow.*ienvWave/);
        assert.match(await back.evaluate(node => getComputedStyle(node).animationName), /ienvBackWave/);
        await page.waitForTimeout(450);
      }
      await button.locator('..').screenshot({ path: `artifacts/gift-${mobile ? 'mobile' : 'desktop'}.png` });
      if (mobile) await button.tap();
      else await button.click();
      assert.equal(await page.locator('#gift-dialog').evaluate(dialog => dialog.open), true);
      assert.equal(await button.getAttribute('aria-expanded'), 'true');
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Lưu QR', exact: true }).first().click();
      assert.match((await download).suggestedFilename(), /qr-mung-cuoi-chu-re\.png/);
      await page.getByRole('button', { name: 'Đóng hộp quà', exact: true }).click();
      await page.waitForFunction(() => document.querySelector('.gift-envelope').getAttribute('aria-expanded') === 'false');
      await button.click();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.querySelector('#gift-dialog').open);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      assert.equal(await front.evaluate(node => getComputedStyle(node).animationName), 'none');
      assert.match(await front.evaluate(node => getComputedStyle(node).translate), /-15%/);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: two-envelope float, hover growth/wave, mobile tap, QR dialog, close/reopen/Escape, download, reduced-motion layout.');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
