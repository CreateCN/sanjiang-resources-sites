#!/usr/bin/env node
/**
 * 第三阶段 · C 方案：键盘到达成本 / 读屏语义 / 动效三档任务延迟
 *
 * 三个问题一次量完：
 *   1. Tab 到第一条资源要按几次（现状 31 次，见 ux-walkthrough-2.mjs）；
 *   2. 行在无障碍树里长什么样（heading / 列名 / 列表语义有没有丢）；
 *   3. 展开与筛选的真实稳定耗时，以及 reduced-motion 是否真的归零。
 *
 *   node reports/ui-audit/ux-c-tab-aria-motion.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const preview = (file) => pathToFileURL(root + 'docs/design/ui-refresh/preview/' + file).href;
const out = {};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath()),
  headless: true, args: ['--no-sandbox'],
});

/* 1. Tab 到达成本 */
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(preview('scheme-c.html'), { waitUntil: 'load' });
  await page.waitForTimeout(500);
  const stops = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return { tag: el.tagName, cls: (el.className || '').toString().slice(0, 30), text: (el.textContent || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 20), inRow: !!el.closest('.C-row') };
    });
    if (!stop) break;
    stops.push(stop);
    if (stop.inRow) break;
  }
  out.tab = { pressesToFirstRow: stops.length, stops };
  await page.close();
}

/* 2. 读屏语义 */
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(preview('scheme-c.html'), { waitUntil: 'load' });
  await page.waitForTimeout(500);
  out.aria = {
    rowCollapsed: await page.locator('.C-row:not([hidden])').first().ariaSnapshot(),
    headingsOnPage: await page.getByRole('heading').allInnerTexts(),
    listRoles: await page.getByRole('list').count(),
    listitemRoles: await page.getByRole('listitem').count(),
    summaryExposedAsButton: await page.getByRole('button', { name: /LibreOffice/ }).count(),
    tabbablesInCollapsedRow: await page.evaluate(() => [...document.querySelector('.C-row:not([hidden])').querySelectorAll('a,button,input,select,textarea,summary,[tabindex]')].filter((e) => e.tabIndex >= 0).map((e) => e.tagName)),
    theadAriaHidden: await page.locator('.C-thead').first().getAttribute('aria-hidden'),
  };
  await page.locator('.C-row:not([hidden]) summary').first().click();
  await page.waitForTimeout(400);
  out.aria.rowExpanded = await page.locator('.C-row:not([hidden])').first().ariaSnapshot();
  out.aria.panelFacts = await page.evaluate(() => [...document.querySelector('.C-row:not([hidden]) .C-panel__facts').children].map((d) => `${d.querySelector('dt').textContent.trim()}=${d.querySelector('dd').textContent.trim().slice(0, 24)}`));
  await page.close();
}

/* 3. 三档动效：展开/筛选稳定耗时 + reduced-motion */
for (const level of ['1', '2', '3']) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(preview(`scheme-c-motion-${level}.html`), { waitUntil: 'load' });
  await page.waitForTimeout(1500);
  const expand = await page.evaluate(async () => {
    const row = document.querySelector('.C-row:not([hidden])');
    const height = () => Math.round(row.getBoundingClientRect().height);
    const start = height();
    const t0 = performance.now();
    row.querySelector('summary').click();
    let last = start, stable = 0, frames = 0;
    const settledMs = await new Promise((resolve) => {
      const tick = () => {
        frames++;
        const current = height();
        if (current === last && current > start) stable++; else stable = 0;
        last = current;
        if (stable >= 3 || frames > 240) resolve(Math.round(performance.now() - t0));
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    return { startHeight: start, settledMs, finalHeight: height() };
  });
  const filter = await page.evaluate(async () => {
    const button = [...document.querySelectorAll('[data-cat-btn]')][2];
    const tops = () => [...document.querySelectorAll('[data-row]')].filter((r) => !r.hidden).map((r) => Math.round(r.getBoundingClientRect().top)).join(',');
    const before = tops();
    const t0 = performance.now();
    button.click();
    let last = '', stable = 0, frames = 0;
    const settledMs = await new Promise((resolve) => {
      const tick = () => {
        frames++;
        const now = tops();
        if (now === last && now !== before) stable++; else stable = 0;
        last = now;
        if (stable >= 3 || frames > 240) resolve(Math.round(performance.now() - t0));
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    return settledMs;
  });
  out['motion' + level] = { expand, filterSettledMs: filter };
  await page.close();
}

const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await reduced.goto(preview('scheme-c-motion-3.html'), { waitUntil: 'load' });
await reduced.waitForTimeout(600);
await reduced.locator('.C-row:not([hidden]) summary').first().click();
await reduced.waitForTimeout(120);
out.reducedMotion = await reduced.evaluate(() => ({
  runningAnimations: document.getAnimations().filter((a) => a.playState === 'running').length,
  allAnimations: document.getAnimations().length,
  rowOpacities: [...document.querySelectorAll('.C-row')].slice(0, 3).map((r) => getComputedStyle(r).opacity),
  perCharHeadingSpans: document.querySelectorAll('h1 .char').length,
  progressTransform: getComputedStyle(document.querySelector('.m-progress span')).transform,
  panelHeightAfter120ms: Math.round(document.querySelector('.C-row[open] .C-panel')?.getBoundingClientRect().height ?? -1),
}));
await reduced.close();

await browser.close();
const file = root + 'reports/ui-audit/ux-c-tab-aria-motion.json';
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
console.log('\n写入 ' + file);
