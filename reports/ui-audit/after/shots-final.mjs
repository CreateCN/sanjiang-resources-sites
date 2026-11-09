import { chromium } from '@playwright/test';
const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:4321';
const dir = new URL('.', import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const [w, h] of [[375, 812], [768, 1024], [1440, 900]]) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${dir}final-${w}.png` });
  await context.close();
}
// 展开面板 + 手机横滑后的 chip 条
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.goto(base, { waitUntil: 'networkidle' });
await page.locator('#resource-list .ledger-row:not([hidden])').first().locator('summary').click();
await page.waitForTimeout(500);
await page.screenshot({ path: `${dir}final-panel-1440.png` });
await context.close();
await browser.close();
console.log('shots done');
