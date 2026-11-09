/**
 * 补充探针（Reality Checker）：焦点环真实对比度、平台列可见性、触控目标逐项、200% 缩放、
 * 第三方请求、C-2 交互动画是否真的在动、快捷键契约。
 * 用法：node reports/ui-audit/after/probe2.mjs [base] [outDir]
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://127.0.0.1:4517';
const outDir = process.argv[3] ?? 'reports/ui-audit/after';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath(),
  headless: true, args: ['--no-sandbox', '--force-color-profile=srgb'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const requests = [];
page.on('request', (r) => requests.push(r.url()));
await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForTimeout(500);

const out = {};

/* 1. 焦点环：环画在元素外部，底板取"父级链"而不是元素自身背景 */
out.rings = await page.evaluate(() => {
  const parse = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\/]/).map((v) => v.trim()).filter(Boolean); return { r: +p[0], g: +p[1], b: +p[2], a: p.length > 3 ? +p[3] : 1 }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b), hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const bgBehind = (el) => {
    let node = el.parentElement, acc = null;
    while (node) {
      const bg = parse(getComputedStyle(node).backgroundColor || 'rgba(0,0,0,0)');
      if (bg && bg.a > 0) { acc = acc ? over(acc, bg) : bg; if (bg.a >= 1) return acc; }
      node = node.parentElement;
    }
    return acc ?? { r: 255, g: 255, b: 255, a: 1 };
  };
  const rows = [];
  for (const el of document.querySelectorAll('a[href],button,summary,input,select')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (el.closest('[hidden]')) continue;
    el.focus({ preventScroll: true });
    const style = getComputedStyle(el);
    const width = parseFloat(style.outlineWidth) || 0;
    if (style.outlineStyle === 'none' || width < 1) { rows.push({ where: el.tagName + '.' + (el.className || ''), ring: 'none', ratio: null }); continue; }
    const oc = parse(style.outlineColor);
    const bg = bgBehind(el);
    rows.push({ where: (el.tagName + (el.id ? '#' + el.id : '') + '.' + (typeof el.className === 'string' ? el.className.split(' ')[0] : '')).slice(0, 40), ring: style.outline, width, ratio: Math.round(ratio(oc, bg) * 100) / 100, offset: style.outlineOffset });
    el.blur();
  }
  return { total: rows.length, none: rows.filter((r) => r.ring === 'none'), lowest: rows.filter((r) => typeof r.ratio === 'number').sort((a, b) => a.ratio - b.ratio).slice(0, 6) };
});

/* 2. 平台列是否在任何断点可见（信息等价性） */
out.platformVisibility = {};
for (const width of [375, 768, 1024, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(220);
  out.platformVisibility[width] = await page.evaluate(() => {
    const row = document.querySelector('details[data-resource]:not([hidden])');
    const summary = row.querySelector('summary');
    const cells = [...summary.children];
    const platformCell = cells[2];
    const cs = getComputedStyle(platformCell);
    const visibleText = document.body.innerText;
    const platformTokens = ['Windows', 'macOS', 'Linux'];
    return {
      platformCellDisplay: cs.display,
      platformCellWidth: Math.round(platformCell.getBoundingClientRect().width),
      platformTextInRow: platformCell.innerText.replace(/\s+/g, ' ').trim(),
      platformTokensVisibleAnywhere: platformTokens.filter((t) => visibleText.includes(t)),
      theadPlatformVisible: (() => { const t = document.querySelectorAll('.ledger-thead > *')[2]; return t ? getComputedStyle(t).display !== 'none' : null; })(),
      panelHasPlatformFact: [...row.querySelectorAll('.ledger-panel dt')].some((d) => /平台/.test(d.innerText)),
    };
  });
}

/* 3. 触控目标：<24px 与 <44px 逐项（375） */
await page.setViewportSize({ width: 375, height: 812 });
await page.waitForTimeout(250);
out.tapTargets375 = await page.evaluate(() => {
  const small = [];
  for (const el of document.querySelectorAll('a[href],button,summary,input,select')) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || el.closest('[hidden]')) continue;
    if (r.width < 24 || r.height < 24) small.push({ where: el.tagName + '.' + (typeof el.className === 'string' ? el.className.split(' ')[0] : '') + (el.id ? '#' + el.id : ''), w: Math.round(r.width), h: Math.round(r.height), text: (el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 20), inlineInText: el.closest('p,li,span,dd') !== null });
  }
  const summary = document.querySelector('details[data-resource]:not([hidden]) summary');
  const sr = summary.getBoundingClientRect();
  const chip = document.querySelector('.filter-button');
  const cr = chip.getBoundingClientRect();
  return { small, summary: { w: Math.round(sr.width), h: Math.round(sr.height) }, chip: { w: Math.round(cr.width), h: Math.round(cr.height) } };
});

/* 4. 200% 缩放等价（1440 → 720 布局视口）+ 1024 */
out.zoom = {};
for (const width of [720, 1024]) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(250);
  out.zoom[width] = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth, overflow: document.documentElement.scrollWidth > innerWidth + 1 }));
}

/* 5. 第三方请求 / 字体 */
out.network = {
  thirdParty: [...new Set(requests.filter((u) => !u.startsWith(base) && !u.startsWith('data:')))],
  fontFaces: await page.evaluate(() => [...document.fonts].map((f) => f.family).filter((v, i, a) => a.indexOf(v) === i)),
  totalRequests: requests.length,
};

/* 6. C-2 交互动画是否真的在动：FLIP / 面板高度 / 计数回弹 */
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForTimeout(400);
out.interactionAnims = {};
// 筛选 FLIP
await page.evaluate(() => {
  window.__anim = { peak: 0 };
  const tick = () => { window.__anim.peak = Math.max(window.__anim.peak, document.getAnimations().length); if (performance.now() - window.__anim.start < 900) requestAnimationFrame(tick); };
  window.__anim.start = performance.now();
  [...document.querySelectorAll('.filter-button')].find((b) => b.dataset.category !== 'all').click();
  requestAnimationFrame(tick);
});
await page.waitForTimeout(900);
out.interactionAnims.filterFlip = await page.evaluate(() => window.__anim.peak);
await page.locator('#reset-search').click();
await page.waitForTimeout(500);
// 展开：高度动画
await page.evaluate(() => { window.__a2 = { peak: 0, start: performance.now() }; const tick = () => { window.__a2.peak = Math.max(window.__a2.peak, document.getAnimations().length); if (performance.now() - window.__a2.start < 800) requestAnimationFrame(tick); }; document.querySelector('details[data-resource]:not([hidden]) summary').click(); requestAnimationFrame(tick); });
await page.waitForTimeout(800);
out.interactionAnims.expand = await page.evaluate(() => ({ peak: window.__a2.peak, open: document.querySelector('details[data-resource]:not([hidden])').open }));
// 入场：首帧行透明度
await page.goto(base + '/', { waitUntil: 'commit' });
out.entrance = await page.evaluate(() => new Promise((resolve) => {
  const samples = [];
  const t0 = performance.now();
  const tick = () => {
    const rows = [...document.querySelectorAll('#resource-list .ledger-row')];
    const strip = document.querySelector('[data-featured-strip]');
    samples.push({ t: Math.round(performance.now() - t0), opacity: Number(rows[0] ? getComputedStyle(rows[0]).opacity : 1), stripOpacity: strip ? Number(getComputedStyle(strip).opacity) : null, anims: document.getAnimations().length, mReady: document.documentElement.classList.contains('m-ready') });
    if (performance.now() - t0 < 400) requestAnimationFrame(tick); else resolve(samples.filter((s, i) => i % 3 === 0));
  };
  requestAnimationFrame(tick);
}));

/* 7. 快捷键：/ 聚焦、Esc 清空、Enter 展开 */
await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForTimeout(300);
await page.evaluate(() => document.body.focus());
await page.keyboard.press('/');
const slashFocus = await page.evaluate(() => document.activeElement?.id);
await page.keyboard.type('Python');
await page.waitForTimeout(350);
const beforeEsc = await page.evaluate(() => ({ count: document.querySelector('#result-count').textContent, value: document.querySelector('#search').value }));
await page.keyboard.press('Escape');
await page.waitForTimeout(300);
out.shortcuts = { slashFocus, beforeEsc, afterEsc: await page.evaluate(() => ({ count: document.querySelector('#result-count').textContent, value: document.querySelector('#search').value, stillFocused: document.activeElement?.id })) };

/* 8. 空状态下 #empty-reset 键盘可达并真的恢复 */
await page.fill('#search', 'zzz不存在');
await page.waitForTimeout(400);
await page.keyboard.press('Tab');
out.emptyReset = await page.evaluate(() => ({ active: document.activeElement?.id || document.activeElement?.tagName, emptyVisible: !document.querySelector('#empty-state').hidden }));

writeFileSync(join(outDir, 'probe2.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
await browser.close();
