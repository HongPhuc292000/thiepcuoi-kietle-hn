const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');

(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  try {
    await fs.mkdir('artifacts', { recursive: true });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    const missing = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('response', response => { if (response.url().startsWith('http://localhost:3000') && response.status() >= 400) missing.push(response.url()); });
    await page.route('https://www.google.com/maps**', route => route.fulfill({ contentType: 'text/html', body: '<html lang="vi"><body style="background:#eee9df;color:#511419;text-align:center;padding:60px;font-family:serif">White Palace · Bản đồ trực tuyến</body></html>' }));
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('#envelope').isVisible(), true);
    await page.screenshot({ path: 'artifacts/desktop-envelope.png' });
    await page.locator('#envelope a').click();
    await page.waitForFunction(() => document.querySelector('#envelope').hidden);
    assert.equal(await page.locator('#invitation').getAttribute('inert'), null);
    assert.equal(await page.locator('.wedding-countdown strong').count(), 4);
    await page.screenshot({ path: 'artifacts/desktop-invitation.png', fullPage: true });
    await page.getByRole('button', { name: 'Next photo', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Go to photo 2', exact: true }).getAttribute('aria-current'), 'true');
    await page.getByRole('button', { name: 'Xem ảnh cưới 2', exact: true }).click();
    assert.equal(await page.locator('dialog[open]').count(), 1);
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.locator('dialog[open] img[alt="Ảnh cưới 3"]').count(), 1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'XÁC NHẬN THAM DỰ', exact: true }).click();
    await page.locator('input[name="guest"]').fill('Khách kiểm tra');
    await page.getByRole('button', { name: 'Gửi xác nhận', exact: true }).click();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('wedding-rsvp')).guest), 'Khách kiểm tra');
    await page.getByRole('textbox', { name: 'Tên của bạn', exact: true }).fill('Khách kiểm tra');
    await page.getByRole('textbox', { name: 'Lời chúc gửi cô dâu chú rể', exact: true }).fill('Chúc hai bạn trăm năm hạnh phúc!');
    assert.equal(await page.getByRole('button', { name: 'GỬI LỜI CHÚC', exact: true }).isDisabled(), true);
    assert.match(await page.locator('.guestbook-status').textContent(), /chưa mở nhận lời chúc/);
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.evaluate(() => localStorage.getItem('wedding-wishes')), null);
    await page.getByRole('button', { name: 'Mở hộp mừng cưới', exact: true }).click();
    assert.equal(await page.getByRole('dialog', { name: 'Hộp quà mừng cưới', exact: true }).isVisible(), true);
    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Lưu QR', exact: true }).first().click();
    assert.match((await downloadPromise).suggestedFilename(), /qr-mung-cuoi-chu-re/);
    await page.getByRole('button', { name: 'Đóng hộp quà', exact: true }).click();
    const broken = await page.locator('#invitation img').evaluateAll(images => images.filter(image => !image.complete || !image.naturalWidth).map(image => image.src));
    assert.deepEqual(broken, []);
    for (const width of [390, 320, 768]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
      await page.screenshot({ path: `artifacts/envelope-${width}.png` });
      await page.locator('#envelope a').click();
      await page.waitForFunction(() => document.querySelector('#envelope').hidden);
      const dimensions = await page.evaluate(() => ({ content: document.documentElement.scrollWidth, viewport: innerWidth }));
      assert.ok(dimensions.content <= dimensions.viewport, `Horizontal overflow at ${width}: ${JSON.stringify(dimensions)}`);
      await page.screenshot({ path: `artifacts/invitation-${width}.png`, fullPage: true });
    }
    assert.deepEqual(errors, []);
    assert.deepEqual(missing, []);
    console.log('PASS: desktop/mobile layouts, local images/fonts, envelope, countdown, album/lightbox, RSVP, guestbook configuration lock, QR download.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
