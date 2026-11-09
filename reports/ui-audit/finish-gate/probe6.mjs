import { chromium } from '@playwright/test';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c.html`);
await page.waitForTimeout(500);
await page.locator('[data-search-input]').focus();
await page.waitForTimeout(300);
const settled = await page.evaluate(() => {
  const wrap = document.querySelector('.C-toolbar__search');
  const input = document.querySelector('[data-search-input]');
  const s = getComputedStyle(wrap);
  return { border: s.borderColor, shadow: s.boxShadow, inputOutline: getComputedStyle(input).outlineWidth + ' ' + getComputedStyle(input).outlineStyle };
});
await page.screenshot({ path: 'reports/ui-audit/finish-gate/c-search-focus-settled.png', clip: { x: 280, y: 18, width: 460, height: 46 } });
console.log(JSON.stringify(settled, null, 2));
await browser.close();
