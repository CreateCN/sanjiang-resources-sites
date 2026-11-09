/**
 * 探针 3：多实例规模（0 / 4 / 12 项）+ 面板内键盘焦点环 + 赞助位在 C 布局中的位置。
 * node reports/ui-audit/after/probe3.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = 'reports/ui-audit/after';
mkdirSync(outDir, { recursive: true });
const FULL = 'http://127.0.0.1:4530', SMALL = 'http://127.0.0.1:4531', EMPTY = 'http://127.0.0.1:4532';

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath(),
  headless: true, args: ['--no-sandbox', '--force-color-profile=srgb'],
});
const out = {};

const snapshot = async (page) => page.evaluate(() => {
  const rows = [...document.querySelectorAll('details[data-resource]')];
  return {
    resourceNodes: document.querySelectorAll('[data-resource]').length,
    detailsRows: rows.length,
    visibleRows: rows.filter((r) => !r.hidden).length,
    strip: Boolean(document.querySelector('[data-featured-strip]')),
    badge: document.querySelector('.ledger-badge')?.innerText ?? null,
    thead: (() => { const t = document.querySelector('.ledger-thead'); return t ? { present: true, visible: getComputedStyle(t).display !== 'none' } : { present: false }; })(),
    count: document.querySelector('#result-count')?.textContent,
    emptyVisible: (() => { const e = document.querySelector('#empty-state'); return e ? !e.hidden && getComputedStyle(e).display !== 'none' : false; })(),
    emptyHeading: document.querySelector('#empty-state h3')?.innerText ?? null,
    railButtons: [...document.querySelectorAll('.filter-button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
    sponsors: [...document.querySelectorAll('.sponsor-slot')].map((s) => ({ cls: s.className, inRail: Boolean(s.closest('.ledger-rail')), visible: s.getBoundingClientRect().height > 0 })),
    h1s: [...document.querySelectorAll('h1')].map((h) => h.innerText.trim()),
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent).map?.((x) => x['@type'])),
    pageHeight: document.documentElement.scrollHeight,
    firstRowTop: Math.round((document.querySelector('details[data-resource]:not([hidden])')?.getBoundingClientRect().top) ?? -1),
    headings: [...document.querySelectorAll('h1,h2,h3')].map((h) => h.tagName + ':' + h.innerText.trim().slice(0, 30)),
  };
});

/* 1. 12 项 + 赞助位：C 布局位置与 375 溢出 */
const c1 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p1 = await c1.newPage();
await p1.goto(FULL + '/', { waitUntil: 'load' });
await p1.waitForTimeout(500);
out.full = await snapshot(p1);
out.full.sponsorOverflow = {};
for (const width of [375, 1440]) {
  await p1.setViewportSize({ width, height: 900 });
  await p1.waitForTimeout(300);
  out.full.sponsorOverflow[width] = await p1.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth, innerWidth,
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    sponsorRects: [...document.querySelectorAll('.sponsor-slot')].map((s) => { const r = s.getBoundingClientRect(); return { cls: s.className, w: Math.round(r.width), h: Math.round(r.height), top: Math.round(r.top) }; }),
  }));
}
await p1.screenshot({ path: join(outDir, 'instance-full-1440.png'), fullPage: true });

/* 2. 面板内键盘焦点：真实 Tab 进入，逐个记录焦点环 */
await p1.setViewportSize({ width: 1440, height: 900 });
await p1.goto(FULL + '/', { waitUntil: 'load' });
await p1.waitForTimeout(400);
await p1.locator('details[data-resource]:not([hidden]) > summary').first().click();
await p1.waitForTimeout(500);
await p1.locator('details[data-resource]:not([hidden]) > summary').first().focus();
const panelStops = [];
for (let i = 0; i < 8; i++) {
  await p1.keyboard.press('Tab');
  const info = await p1.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const s = getComputedStyle(el);
    return { tag: el.tagName, cls: typeof el.className === 'string' ? el.className : '', text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 24), outline: s.outline, offset: s.outlineOffset, minH: Math.round(el.getBoundingClientRect().height) };
  });
  panelStops.push(info);
  if (info.cls.includes('ledger-btn') && i > 3) break;
}
out.panelFocus = panelStops;
await p1.screenshot({ path: join(outDir, 'panel-open-1440.png'), fullPage: false });

/* 3. 4 项实例 */
const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p2 = await c2.newPage();
await p2.goto(SMALL + '/', { waitUntil: 'load' });
await p2.waitForTimeout(400);
out.small = await snapshot(p2);
out.small.countVsRows = { count: out.small.count, visibleRows: out.small.visibleRows, strip: out.small.strip };
await p2.screenshot({ path: join(outDir, 'instance-small-1440.png'), fullPage: true });
await p2.setViewportSize({ width: 375, height: 812 });
await p2.waitForTimeout(300);
out.small.overflow375 = await p2.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 1 }));
await p2.screenshot({ path: join(outDir, 'instance-small-375.png'), fullPage: true });

/* 4. 0 项实例 */
const c3 = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const p3 = await c3.newPage();
const errs = [];
p3.on('pageerror', (e) => errs.push(e.message));
await p3.goto(EMPTY + '/', { waitUntil: 'load' });
await p3.waitForTimeout(500);
out.empty = await snapshot(p3);
out.empty.errors = errs;
// 空站 Tab 顺序
const emptyTabs = [];
await p3.evaluate(() => document.body.focus());
for (let i = 0; i < 14; i++) {
  await p3.keyboard.press('Tab');
  emptyTabs.push(await p3.evaluate(() => { const el = document.activeElement; if (!el || el === document.body) return null; const s = getComputedStyle(el); return `${el.tagName}${el.id ? '#' + el.id : ''}.${(typeof el.className === 'string' ? el.className.split(' ')[0] : '')} outline=${s.outline} "${(el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 18)}"`; }));
}
out.empty.tabOrder = emptyTabs.filter(Boolean);
out.empty.contrast = await p3.evaluate(() => {
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\/]/).map((v) => v.trim()).filter(Boolean); return { r: +p[0], g: +p[1], b: +p[2], a: p.length > 3 ? +p[3] : 1 }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const bgOf = (el) => { let n = el, acc = null; while (n) { const bg = parse(getComputedStyle(n).backgroundColor || 'rgba(0,0,0,0)'); if (bg && bg.a > 0) { acc = acc ? over(acc, bg) : bg; if (bg.a >= 1) return acc; } n = n.parentElement; } return { r: 255, g: 255, b: 255, a: 1 }; };
  const bad = [];
  for (const el of document.querySelectorAll('#empty-state *, .ledger-rail *, .ledger-footnote *')) {
    if (!el.textContent.trim() || el.children.length) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const s = getComputedStyle(el);
    const fg = parse(s.color);
    if (!fg) continue;
    const bg = bgOf(el);
    const c = ratio(fg.a < 1 ? over(fg, bg) : fg, bg);
    const size = parseFloat(s.fontSize);
    const need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
    if (c < need) bad.push({ text: el.textContent.trim().slice(0, 24), cls: el.className, c: Math.round(c * 100) / 100, need, size });
  }
  return bad;
});
await p3.screenshot({ path: join(outDir, 'instance-empty-1440.png'), fullPage: true });
await p3.setViewportSize({ width: 375, height: 812 });
await p3.waitForTimeout(300);
out.empty.overflow375 = await p3.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 1 }));
await p3.screenshot({ path: join(outDir, 'instance-empty-375.png'), fullPage: true });

writeFileSync(join(outDir, 'probe3.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 1));
await browser.close();
