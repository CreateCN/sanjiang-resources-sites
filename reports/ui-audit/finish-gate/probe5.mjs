import { chromium } from '@playwright/test';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c.html`);
await page.waitForTimeout(500);
// 用键盘 Tab 到搜索框（模拟真实键盘用户）
const states = [];
for (let i = 0; i < 14; i++) await page.keyboard.press('Tab');
const active = await page.evaluate(() => {
  const el = document.activeElement;
  const wrap = el.closest('.C-toolbar__search');
  return {
    activeTag: el.tagName, activeId: el.getAttribute('data-search-input') !== null,
    wrapFocusWithin: wrap?.matches(':focus-within') ?? null,
    wrapBorder: wrap ? getComputedStyle(wrap).borderColor : null,
    wrapShadow: wrap ? getComputedStyle(wrap).boxShadow : null,
  };
});
// 直接聚焦，再测一次
await page.locator('[data-search-input]').focus();
const forced = await page.evaluate(() => {
  const wrap = document.querySelector('.C-toolbar__search');
  return { focusWithin: wrap.matches(':focus-within'), border: getComputedStyle(wrap).borderColor, shadow: getComputedStyle(wrap).boxShadow };
});
// 真实像素：截图后采样 halo 区域颜色（用 clip 截图 + 读像素）
await page.screenshot({ path: 'reports/ui-audit/finish-gate/c-search-focus.png', clip: { x: 270, y: 20, width: 500, height: 44 } });
console.log(JSON.stringify({ active, forced }, null, 2));
await browser.close();
