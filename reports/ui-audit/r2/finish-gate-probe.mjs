// R2 出厂终审 · 模板味探针
// 目的：拿真实渲染结果判定「可互换元素」，不靠感觉。
// 用法：node reports/ui-audit/r2/finish-gate-probe.mjs（需先起 dist 服务，见 README 命令）
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const base = process.env.R2_BASE ?? 'http://127.0.0.1:4404';
const out = join(here, 'before');
mkdirSync(out, { recursive: true });

const pages = [
  ['home', '/'],
  ['resource-detail', '/resources/zotero/'],
  ['guides-index', '/guides/'],
  ['about', '/about/'],
  ['updates', '/updates/'],
  ['feedback', '/feedback/'],
  ['scenario', '/scenarios/writing/'],
  ['404', '/nope-404/'],
];
const widths = [1440, 768, 375];

const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
const result = { base, capturedAt: new Date().toISOString(), shots: [], metrics: {}, tabOrder: {}, densities: {}, arrowLinks: [], outline: {} };

for (const [name, path] of pages) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(base + path, { waitUntil: 'load' });

  for (const w of widths) {
    await page.setViewportSize({ width: w, height: w === 375 ? 812 : 900 });
    await page.waitForTimeout(150);
    const file = join(out, `${name}-${w}.png`);
    await page.screenshot({ path: file, fullPage: true });
    const m = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const cs = (el, p) => (el ? getComputedStyle(el).getPropertyValue(p) : null);
      const h1 = q('h1');
      return {
        h1: h1 ? h1.textContent.trim() : null,
        h1Size: cs(h1, 'font-size'),
        h1Weight: cs(h1, 'font-weight'),
        h1Color: cs(h1, 'color'),
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        docHeight: document.documentElement.scrollHeight,
        bodyClass: document.body.className,
        shellClass: q('main, .page-shell, .ledger')?.className ?? null,
        firstTextTop: (() => { const el = q('h1'); return el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : null; })(),
        portalRules: [...document.querySelectorAll('[class*="portal-"]')].length,
        ledgerRules: [...document.querySelectorAll('[class*="ledger-"]')].length,
        h2: [...document.querySelectorAll('h2')].slice(0, 6).map((el) => ({ text: el.textContent.trim().slice(0, 24), size: getComputedStyle(el).fontSize })),
      };
    });
    result.metrics[`${name}@${w}`] = m;
    result.shots.push({ name, width: w, file });
  }

  // Tab 顺序（1440 下走前 18 站）
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base + path, { waitUntil: 'load' });
  const order = [];
  for (let i = 0; i < 18; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return { tag: 'BODY' };
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName.toLowerCase(),
        id: el.id || null,
        cls: typeof el.className === 'string' ? el.className.slice(0, 46) : null,
        text: (el.textContent || '').trim().slice(0, 22),
        outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
        boxShadow: cs.boxShadow.slice(0, 40),
      };
    }));
  }
  result.tabOrder[name] = order;
  await ctx.close();
}

// 首页列密度：三列各有多少个不同取值
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'load' });
  result.densities.home = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.ledger-row')];
    const grab = (sel) => rows.map((r) => (r.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim());
    const cost = grab('.ledger-row__summary > .ledger-row__cell:first-of-type');
    const platform = grab('.ledger-row__cell--muted');
    const state = grab('.ledger-state');
    const tally = (arr) => arr.reduce((acc, v) => { acc[v] = (acc[v] || 0) + 1; return acc; }, {});
    return { rows: rows.length, cost: tally(cost), platform: tally(platform), state: tally(state) };
  });
  // 内部链接上的 ↗
  result.arrowLinks = await page.evaluate(() => [...document.querySelectorAll('a')]
    .filter((a) => a.textContent.includes('↗'))
    .map((a) => ({ href: a.getAttribute('href'), text: a.textContent.replace(/\s+/g, ' ').trim().slice(0, 34), internal: (a.getAttribute('href') || '').startsWith('/') })));
  await ctx.close();
}

// 品牌标记在三档下的可见文本与可访问名
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await ctx.newPage();
  await page.goto(base + '/', { waitUntil: 'load' });
  result.brand = {};
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForTimeout(120);
    result.brand[w] = await page.evaluate(() => {
      const rail = document.querySelector('.ledger-rail');
      const brand = document.querySelector('.ledger-rail__brand');
      const box = brand?.getBoundingClientRect();
      return {
        brandVisible: brand ? getComputedStyle(brand).display !== 'none' && (box?.width ?? 0) > 0 && (box?.top ?? 9999) < window.innerHeight : false,
        brandText: brand ? brand.textContent.replace(/\s+/g, ' ').trim() : null,
        brandAriaLabel: brand?.getAttribute('aria-label') ?? null,
        markText: document.querySelector('.ledger-rail__mark')?.textContent ?? null,
        markAriaHidden: document.querySelector('.ledger-rail__mark')?.getAttribute('aria-hidden') ?? null,
        railVisible: rail ? getComputedStyle(rail).display !== 'none' : false,
        topBar: (() => { const el = document.querySelector('.ledger-rail__navwrap'); const r = el?.getBoundingClientRect(); return r ? { top: Math.round(r.top), h: Math.round(r.height) } : null; })(),
      };
    });
  }
  await ctx.close();
}

await browser.close();
writeFileSync(join(here, 'finish-gate-probe.json'), JSON.stringify(result, null, 2));
console.log('wrote', join(here, 'finish-gate-probe.json'));
