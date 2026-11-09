#!/usr/bin/env node
/**
 * 第三阶段 · C 方案可用性复核（对照 01-audit 的 P1–P16）
 *
 * 直接量 preview/scheme-c.html（单文件原型），回答四个问题：
 *   1. 到达成本：首行距顶部、首屏可见行数、整页高度；
 *   2. 点击面：整行 summary 是否可点；
 *   3. 语义：表头 / 行 / 面板对 AT 是否可读；
 *   4. 去重与计数口径：隐藏精选行后，可见行数与计数是否一致。
 *
 *   node reports/ui-audit/ux-scheme-c-check.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const C = pathToFileURL(root + 'docs/design/ui-refresh/preview/scheme-c.html').href;
const out = {};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath()),
  headless: true, args: ['--no-sandbox'],
});

async function shot(viewport, label, n = 'full') {
  const page = await browser.newPage({ viewport });
  await page.goto(C + `?scheme=c&n=${n}`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const data = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.C-row')];
    const visible = rows.filter((r) => !r.hidden);
    const first = visible[0]?.getBoundingClientRect();
    const summary = visible[0]?.querySelector('summary')?.getBoundingClientRect();
    const count = document.querySelector('[data-count]')?.textContent?.trim();
    const nav = document.querySelector('.C-nav');
    const navBtns = [...document.querySelectorAll('.C-nav button')].map((b) => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top), h: Math.round(r.height) }; });
    return {
      pageHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: innerWidth,
      viewportH: innerHeight,
      rowTotal: rows.length,
      rowVisible: visible.length,
      countText: count,
      countMatchesVisible: count ? count.includes(String(visible.length)) : null,
      firstRowTop: first ? Math.round(first.top + scrollY) : null,
      rowHeight: first ? Math.round(first.height) : null,
      summaryIsWholeRow: first && summary ? Math.round(summary.width) === Math.round(first.width) : null,
      rowsInFirstViewport: visible.filter((r) => { const b = r.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }).length,
      navRows: new Set(navBtns.map((b) => b.top)).size,
      navScrollable: nav ? { scrollW: nav.scrollWidth, clientW: nav.clientWidth } : null,
      theadAriaHidden: document.querySelector('.C-thead')?.getAttribute('aria-hidden'),
      tableRole: document.querySelector('.C-table')?.getAttribute('role') ?? null,
      rowRole: document.querySelector('.C-row:not([hidden])')?.getAttribute('role') ?? null,
      catalogRole: document.querySelector('#catalog-rows')?.getAttribute('role') ?? null,
      featuredHiddenRow: !!document.querySelector('[data-featured-row]')?.hidden,
      featuredBlock: !!document.querySelector('[data-featured-block]'),
      fontSizes: {
        name: document.querySelector('.C-row__name strong') ? getComputedStyle(document.querySelector('.C-row__name strong')).fontSize : null,
        summary: document.querySelector('.C-row__name > span') ? getComputedStyle(document.querySelector('.C-row__name > span')).fontSize : null,
        cost: document.querySelector('.C-row__cell') ? getComputedStyle(document.querySelector('.C-row__cell')).fontSize : null,
        state: document.querySelector('.C-row__state') ? getComputedStyle(document.querySelector('.C-row__state')).fontSize : null,
      },
    };
  });
  out[label] = data;
  await page.close();
  return data;
}

out.full1440 = await shot({ width: 1440, height: 900 }, 'full1440');
out.full768 = await shot({ width: 768, height: 1024 }, 'full768');
out.full375 = await shot({ width: 375, height: 812 }, 'full375');
out.few1440 = await shot({ width: 1440, height: 900 }, 'few1440', 'few');
out.empty1440 = await shot({ width: 1440, height: 900 }, 'empty1440', 'empty');

/* 展开：面板高度、Tab 顺序、开合是否可键盘 */
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(C + '?scheme=c&n=full', { waitUntil: 'networkidle' });
await page.waitForTimeout(300);
const beforeH = await page.evaluate(() => document.documentElement.scrollHeight);
await page.locator('.C-row:not([hidden]) summary').first().click();
await page.waitForTimeout(600);
out.expand = await page.evaluate((before) => {
  const row = document.querySelector('.C-row:not([hidden])');
  const panel = row.querySelector('.C-panel');
  const pr = panel.getBoundingClientRect();
  return {
    open: row.open,
    panelHeight: Math.round(pr.height),
    pageHeightBefore: before,
    pageHeightAfter: document.documentElement.scrollHeight,
    panelFacts: panel.querySelectorAll('dl > div').length,
    actions: [...panel.querySelectorAll('a, button')].map((a) => a.textContent.trim().slice(0, 14)),
    summaryTabIndex: row.querySelector('summary').tabIndex,
    rowRole: row.getAttribute('role'),
    panelRole: panel.getAttribute('role'),
  };
}, beforeH);
// 键盘：在 summary 上按 Enter 关闭
await page.locator('.C-row:not([hidden]) summary').first().focus();
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
out.expand.keyboardToggleWorks = await page.evaluate(() => !document.querySelector('.C-row:not([hidden])').open);

/* 筛选 + 精选去重：搜索命中精选资源时，该行是否回到表格 */
await page.locator('[data-search-input]').fill('Zotero');
await page.waitForTimeout(500);
out.filterDedupe = await page.evaluate(() => ({
  countText: document.querySelector('[data-count]')?.textContent?.trim(),
  visibleRows: [...document.querySelectorAll('.C-row')].filter((r) => !r.hidden).length,
  featuredBlockVisible: (() => { const f = document.querySelector('[data-featured-block]'); return f ? f.getBoundingClientRect().height > 0 : false; })(),
  featuredRowUnhidden: (() => { const r = document.querySelector('[data-featured-row]'); return r ? !r.hidden : null; })(),
  firstVisibleName: [...document.querySelectorAll('.C-row')].filter((r) => !r.hidden)[0]?.querySelector('.C-row__name strong')?.textContent?.trim(),
}));
await page.close();

await browser.close();
const file = root + 'reports/ui-audit/ux-scheme-c-check.json';
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
console.log('\n写入 ' + file);
