#!/usr/bin/env node
/**
 * 现状：筛选后重新显示的行是否重放入场动画（02 §1.10 的依据是否成立）。
 * 结论（实测）：清空筛选后有 10 行重放 `portal-row-in` 450ms，约 500ms 才静止。
 *   BASE=http://127.0.0.1:4321 node reports/ui-audit/ux-current-row-animation.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
const atRest = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
await page.locator('.filter-button[data-category="writing"]').click();
await page.waitForTimeout(700);
const hiddenNow = await page.evaluate(() => [...document.querySelectorAll('[data-resource]')].filter((r) => r.hidden).length);
await page.locator('.filter-button[data-category="all"]').click();
const samples = [];
for (const [index, wait] of [16, 40, 100, 250, 500].entries()) {
  await page.waitForTimeout(index === 0 ? 16 : wait - [16, 40, 100, 250, 500][index - 1]);
  samples.push(await page.evaluate((t) => ({
    t,
    running: document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName ?? a.transitionProperty).length,
    rowIn: document.getAnimations().filter((a) => a.playState === 'running' && a.animationName === 'portal-row-in').length,
    rowTransforms: [...document.querySelectorAll('[data-resource]')].slice(0, 3).map((r) => getComputedStyle(r).transform),
  }), wait));
}
const out = { atRestRunningAnimations: atRest, rowsHiddenByFilter: hiddenNow, samples };
await browser.close();
writeFileSync(root + 'reports/ui-audit/ux-current-row-animation.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
