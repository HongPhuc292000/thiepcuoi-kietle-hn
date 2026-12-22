const { chromium } = require('playwright-core');
const { spawn } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');

(async () => {
  const server = spawn(process.execPath, ['server.cjs', '--port', '3003'], { cwd: path.resolve(__dirname, '..'), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await new Promise((resolve, reject) => {
      server.stdout.once('data', resolve);
      server.once('error', reject);
      server.once('exit', code => reject(new Error(`Test server exited: ${code}`)));
    });
    browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
    const errors = [];
    async function newPage(options) {
      const page = await browser.newPage(options);
      page.on('pageerror', error => errors.push(error.message));
      await page.route('https://www.google.com/**', route => route.abort());
      return page;
    }
    await fs.mkdir('artifacts', { recursive: true });
    for (const width of [1440, 390]) {
      const page = await newPage({ viewport: { width, height: 844 } });
      await page.goto('http://localhost:3003');
      await page.evaluate(() => document.fonts.ready);
      await page.locator('#envelope a').click();
      assert.equal(await page.locator('#envelope-seal').evaluate(node => getComputedStyle(node).animationName), 'seal-break');
      assert.equal(await page.locator('.opening-seal-ring').isVisible(), true);
      assert.equal(await page.locator('#invitation').evaluate(node => node.inert), true);
      await page.evaluate(() => document.querySelector('#envelope a').click());
      await page.waitForFunction(() => document.querySelector('#envelope').classList.contains('flying-away'));
      assert.equal(await page.locator('.opening-heart').count(), 36, 'Repeated clicks must not start multiple bursts');
      assert.equal(await page.locator('#envelope-card').evaluate(node => getComputedStyle(node).animationName), 'envelope-away');
      await page.waitForTimeout(250);
      await page.screenshot({ path: `artifacts/opening-${width}.png` });
      await page.waitForFunction(() => document.querySelector('#envelope').hidden);
      assert.equal(await page.locator('#invitation').evaluate(node => node.inert), false);
      assert.equal(await page.locator('#music-toggle').isVisible(), true);
      assert.equal(await page.locator('.opening-particles').count(), 0);
      assert.equal(await page.evaluate(() => document.activeElement.tagName), 'HEADER');
      assert.match(page.url(), /open=1/);
      assert.equal(await page.evaluate(() => scrollY), 0, 'The first section must remain still after the opening');
      await page.waitForFunction(() => scrollY > 15);
      await page.close();
    }
    for (const direct of [false, true]) {
      const page = await newPage({ reducedMotion: 'reduce' });
      await page.goto(`http://localhost:3003/${direct ? '?open=1' : ''}`);
      if (!direct) await page.locator('#envelope a').click();
      assert.equal(await page.locator('#envelope').isVisible(), false);
      assert.equal(await page.locator('#invitation').evaluate(node => node.inert), false);
      assert.equal(await page.locator('.opening-heart').count(), 0);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log('PASS: seal break/ring, upward card animation, heart burst, repeated-click guard, focus/interaction handoff, music control, delayed scroll, reduced motion/direct link.');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
