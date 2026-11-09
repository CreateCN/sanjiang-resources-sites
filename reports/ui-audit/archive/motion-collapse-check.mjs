// 收起手感检查：时长、是否残留高度、下一行是否平滑上移、hover 是否上浮。
import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.goto(`${base}/scheme-c-motion-2.html`);
await page.waitForTimeout(900);

// hover：上浮 + 投影
const hover = await page.evaluate(() => {
  const row = document.querySelector('.C-row:not([hidden])');
  row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
  return null;
});
const row = page.locator('.C-row:not([hidden])').first();
await row.hover();
await page.waitForTimeout(320);
const hoverState = await row.evaluate((el) => ({
  transform: getComputedStyle(el).transform,
  shadow: getComputedStyle(el).boxShadow,
  zIndex: getComputedStyle(el).zIndex,
}));

// 展开耗时
const t0 = Date.now();
await row.locator('summary').click();
let openAt = null;
for (let i = 0; i < 60; i += 1) {
  const state = await row.evaluate((el) => {
    const wrap = el.querySelector('.C-row__panelWrap');
    return { open: el.open, h: wrap.getBoundingClientRect().height, inline: wrap.style.height };
  });
  if (state.open && state.h > 180 && !state.inline) {
    openAt = Date.now() - t0;
    break;
  }
  await page.waitForTimeout(16);
}

// 收起：采样下一行位置，确认没有跳变
const t1 = Date.now();
await row.locator('summary').click();
const samples = [];
for (let i = 0; i < 30; i += 1) {
  samples.push(
    await page.evaluate(() => {
      const first = document.querySelector('.C-row:not([hidden])');
      const wrap = first.querySelector('.C-row__panelWrap');
      const next = first.nextElementSibling;
      return {
        h: Math.round(wrap.getBoundingClientRect().height),
        nextTop: next ? Math.round(next.getBoundingClientRect().top) : null,
        open: first.open,
        dataOpen: first.hasAttribute('data-open'),
      };
    }),
  );
  await page.waitForTimeout(16);
}
const closeAt = Date.now() - t1;
const last = samples.at(-1);
const monotonic = samples.every((sample, index) => {
  if (index === 0) return true;
  const prev = samples[index - 1];
  return sample.nextTop === null || prev.nextTop === null || sample.nextTop <= prev.nextTop + 1;
});
const maxStep = samples.reduce((max, sample, index) => {
  if (index === 0) return max;
  const prev = samples[index - 1];
  if (sample.nextTop === null || prev.nextTop === null) return max;
  return Math.max(max, prev.nextTop - sample.nextTop);
}, 0);

console.log(
  JSON.stringify(
    {
      hoverState,
      openAt,
      closeAt,
      finalState: last,
      nextRowMovesUpSmoothly: monotonic,
      largestSingleFrameJumpPx: maxStep,
      heightTrail: samples.map((sample) => sample.h).slice(0, 18),
      errors,
    },
    null,
    2,
  ),
);
await browser.close();
