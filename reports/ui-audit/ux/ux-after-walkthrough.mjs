#!/usr/bin/env node
/**
 * 第三阶段 · 改造后任务流复核（与 ux-walkthrough*.mjs 同口径）
 * 注意：工作树由实现方并行修改，本脚本取样时刻会写进 JSON；结论只对应该时刻。
 *   BASE=http://127.0.0.1:4321 node reports/ui-audit/ux-after-walkthrough.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../../', import.meta.url));
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const out = { base: BASE, ranAt: new Date().toISOString() };
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });

for (const [label, viewport] of [['desktop1440', { width: 1440, height: 900 }], ['tablet768', { width: 768, height: 1024 }], ['mobile375', { width: 375, height: 812 }]]) {
  const page = await browser.newPage({ viewport });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  out[label] = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-resource]')];
    const visible = rows.filter((r) => r.offsetParent !== null || getComputedStyle(r).display !== 'none');
    const counts = document.querySelector('#result-count')?.textContent?.trim() ?? null;
    return {
      pageHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: innerWidth,
      totalDataResource: rows.length,
      visibleDataResource: visible.length,
      countText: counts,
      firstRowTop: Math.round((visible[0]?.getBoundingClientRect().top ?? 0) + scrollY),
      rowHeight: visible[0] ? Math.round(visible[0].getBoundingClientRect().height) : null,
      rowsInFirstViewport: visible.filter((r) => { const b = r.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }).length,
      modules: [...document.querySelectorAll('.ledger-body > *, .ledger-catalog')].map((s) => s.className).slice(0, 8),
      fonts: {
        name: (() => { const el = document.querySelector('.ledger-row h3 a'); return el ? getComputedStyle(el).fontSize + '/' + getComputedStyle(el).fontWeight : null; })(),
        summary: (() => { const el = document.querySelector('.ledger-row__summary-text'); return el ? getComputedStyle(el).fontSize : null; })(),
        cost: (() => { const el = document.querySelector('.ledger-row__cell'); return el ? getComputedStyle(el).fontSize : null; })(),
        state: (() => { const el = document.querySelector('.ledger-row__state'); return el ? getComputedStyle(el).fontSize : null; })(),
      },
      chipRows: new Set([...document.querySelectorAll('.ledger-nav button, .ledger-nav a')].map((b) => Math.round(b.getBoundingClientRect().top))).size,
      h1: document.querySelector('h1')?.textContent?.trim(),
      headingCount: document.querySelectorAll('h1,h2,h3').length,
      headerPresent: !!document.querySelector('header.portal-header'),
    };
  });
  await page.close();
}

/* Tab 到达 + 手机端搜索反馈 + 无 JS */
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  const stops = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const s = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return { tag: el.tagName, text: (el.textContent || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 20), inRow: !!el.closest('[data-resource]'), outline: getComputedStyle(el).outlineStyle };
    });
    if (!s) break;
    stops.push(s);
    if (s.inRow) break;
  }
  out.tab = { pressesToFirstRow: stops.length, stops };
  out.ariaRow = await page.locator('[data-resource]').filter({ has: page.locator('.ledger-row__summary') }).first().ariaSnapshot().catch(() => null);
  out.headings = await page.getByRole('heading').allInnerTexts();
  await page.close();
}
{
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(400);
  await page.locator('#search').fill('Python');
  await page.waitForTimeout(400);
  out.mobileSearch = await page.evaluate(() => ({
    scrollY: Math.round(scrollY),
    countText: document.querySelector('#result-count')?.textContent?.trim(),
    countTop: Math.round(document.querySelector('#result-count')?.getBoundingClientRect().top ?? -1),
    visibleRows: [...document.querySelectorAll('[data-resource]')].filter((r) => r.offsetParent !== null).length,
    anythingInViewport: [...document.querySelectorAll('body *')].some((el) => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight && /共 \d+ 项|\d+ 项/.test(el.children.length === 0 ? el.textContent : ''); }),
  }));
  await page.locator('#search').fill('没有这个资源xyz');
  await page.waitForTimeout(400);
  out.mobileEmpty = await page.evaluate(() => ({
    scrollY: Math.round(scrollY),
    emptyVisible: (() => { const e = document.querySelector('#empty-state'); if (!e) return null; const r = e.getBoundingClientRect(); return { hidden: e.hidden, top: Math.round(r.top), inViewport: r.top < innerHeight }; })(),
  }));
  await page.close();
}
{
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE + '/?q=Python', { waitUntil: 'domcontentloaded' });
  out.noJs = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-resource]').length,
    visible: [...document.querySelectorAll('[data-resource]')].filter((r) => r.offsetParent !== null).length,
    countText: document.querySelector('#result-count')?.textContent?.trim(),
    searchValue: document.querySelector('#search')?.value,
    categoryButtons: document.querySelectorAll('.filter-button').length,
    categoryAnchors: document.querySelectorAll('a[data-category]').length,
    detailsCount: document.querySelectorAll('details').length,
    h3Links: document.querySelectorAll('h3 a').length,
  }));
  await context.close();
}
await browser.close();
writeFileSync(root + 'reports/ui-audit/ux-after-walkthrough.json', JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
