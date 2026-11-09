// 展开/收起逐帧采样：高度、内联高度、子元素透明度、耗时。
import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c-motion-2.html`);
await page.waitForTimeout(900);

const frames = (label) =>
  page.evaluate((tag) => {
    const row = document.querySelector('.C-row:not([hidden])');
    const wrap = row.querySelector('.C-row__panelWrap');
    const child = row.querySelector('.C-panel > *');
    return {
      tag,
      t: Math.round(performance.now()),
      h: Math.round(wrap.getBoundingClientRect().height),
      inline: wrap.style.height || null,
      childOpacity: Number(getComputedStyle(child).opacity).toFixed(2),
      open: row.open,
      dataOpen: row.hasAttribute('data-open'),
    };
  }, label);

const row = page.locator('.C-row:not([hidden])').first();
const openSeries = [];
await row.locator('summary').click();
for (let i = 0; i < 24; i += 1) {
  openSeries.push(await frames('open'));
  await page.waitForTimeout(20);
}

const closeSeries = [];
await row.locator('summary').click();
for (let i = 0; i < 24; i += 1) {
  closeSeries.push(await frames('close'));
  await page.waitForTimeout(20);
}

console.log(JSON.stringify({ openSeries, closeSeries }, null, 2));
await browser.close();
