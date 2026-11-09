// 悬停时序检查：上浮应在 ~150ms 内完成，下划线在 ~280ms 后画完。
import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c-motion-2.html`);
await page.waitForTimeout(1000);
await page.evaluate(() => window.scrollTo(0, 0));

const point = await page.evaluate(() => {
  const rect = document.querySelector('.C-row:not([hidden])').getBoundingClientRect();
  return { x: Math.round(rect.left + rect.width * 0.3), y: Math.round(rect.top + rect.height / 2) };
});

const sample = () =>
  page.evaluate(() => {
    const row = document.querySelector('.C-row:not([hidden])');
    const underline = row.querySelector('.C-row__name strong');
    const style = getComputedStyle(row);
    const pseudo = getComputedStyle(underline, '::after');
    return {
      translate: style.translate,
      shadow: style.boxShadow.slice(0, 24),
      underline: pseudo.transform,
      rowHeight: Math.round(row.getBoundingClientRect().height),
    };
  });

const baseline = await sample();
await page.mouse.move(point.x, point.y);

const series = [];
const stamps = [40, 80, 120, 160, 200, 280, 360];
let elapsed = 0;
for (const at of stamps) {
  await page.waitForTimeout(at - elapsed);
  elapsed = at;
  series.push({ at, ...(await sample()) });
}

console.log(JSON.stringify({ baseline, series }, null, 2));
await browser.close();
