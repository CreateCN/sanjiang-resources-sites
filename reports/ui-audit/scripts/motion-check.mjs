// C 动效三档自检：入场节奏、展开、筛选、三档溢出、reduced-motion。
import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const levels = ['scheme-c-motion-1.html', 'scheme-c-motion-2.html', 'scheme-c-motion-3.html'];
const browser = await chromium.launch();
const report = [];

for (const file of levels) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto(`${base}/${file}`);

  const timeline = [];
  let elapsed = 0;
  for (const at of [150, 300, 700, 1200]) {
    await page.waitForTimeout(at - elapsed);
    elapsed = at;
    timeline.push(
      await page.evaluate((ms) => ({
        at: ms,
        visibleRows: [...document.querySelectorAll('#catalog-rows .C-row')].filter(
          (row) => !row.hidden && Number(getComputedStyle(row).opacity) > 0.5,
        ).length,
        railNavOpacity: Number(getComputedStyle(document.querySelector('.C-nav')).opacity),
        h1Opacity: Number(getComputedStyle(document.querySelector('.sC h1')).opacity),
        running: document.getAnimations().length,
      }), at),
    );
  }

  // 键盘展开 / 收起
  const row = page.locator('.C-row:not([hidden])').first();
  await row.locator('summary').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(520);
  const opened = await page.evaluate(() => {
    const open = document.querySelector('.C-row[data-open]');
    return open
      ? { nativeOpen: open.open, panelHeight: Math.round(open.querySelector('.C-panel').getBoundingClientRect().height) }
      : null;
  });
  await page.keyboard.press('Enter');
  await page.waitForTimeout(620);
  const closed = await page.evaluate(() => ({
    dataOpenLeft: Boolean(document.querySelector('.C-row[data-open]')),
    anyNativeOpen: [...document.querySelectorAll('.C-row')].some((item) => item.open),
  }));

  // 筛选与空结果
  await page.locator('[data-cat-btn]').nth(3).click();
  await page.waitForTimeout(520);
  const filtered = await page.evaluate(() => ({
    visible: [...document.querySelectorAll('[data-row]')].filter((item) => !item.hidden).length,
    count: document.querySelector('[data-count]').textContent.trim(),
  }));
  await page.fill('[data-search-input]', 'zzz');
  await page.waitForTimeout(520);
  const empty = await page.evaluate(() => ({
    visible: [...document.querySelectorAll('[data-row]')].filter((item) => !item.hidden).length,
    emptyShown: !document.querySelector('.empty[data-empty]:not([data-empty="zero"])')?.hidden,
    count: document.querySelector('[data-count]').textContent.trim(),
  }));

  // 三档溢出
  const overflow = {};
  for (const width of [375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(140);
    overflow[width] = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  }

  report.push({ file, timeline, opened, closed, filtered, empty, overflow, errors });
  await page.close();
}

// reduced-motion：不跑任何动画，但状态必须照常变化
const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await reduced.goto(`${base}/scheme-c-motion-3.html`);
await reduced.waitForTimeout(500);
const reducedState = await reduced.evaluate(() => ({
  running: document.getAnimations().length,
  rows: [...document.querySelectorAll('#catalog-rows .C-row')].slice(0, 3).map((row) => getComputedStyle(row).opacity),
  chars: document.querySelectorAll('h1 .char').length,
  progress: getComputedStyle(document.querySelector('.m-progress span')).transform,
}));
await reduced.locator('.C-row:not([hidden]) summary').first().click();
await reduced.waitForTimeout(80);
const reducedExpand = await reduced.evaluate(() => {
  const open = document.querySelector('.C-row[data-open]');
  return open ? Math.round(open.querySelector('.C-panel').getBoundingClientRect().height) : null;
});

console.log(JSON.stringify({ report, reduced: { reducedState, reducedExpand } }, null, 2));
await browser.close();
