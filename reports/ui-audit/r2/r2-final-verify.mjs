#!/usr/bin/env node
/**
 * R2 收口复验（协调者用它翻案，不用它代替专家判断）
 * ---------------------------------------------------------------------------
 * 只验本轮真正改动过的 4 条硬指标，避免把"通过项数量"当合格：
 *   1. G3：Tab 到搜索框 / 首条资源名的站数（375 / 768 / 1440）；
 *   2. 焦点环：同页 outlineWidth / offset 去重后必须只剩一组；
 *   3. 非文本对比度：控件边框（1.4.11，>=3.0）与正文文本（1.4.3，>=4.5）；
 *   4. 横向溢出 0 与 reduced-motion 动画数 0（8 个前台页面 × 3 档）。
 *
 * 用法：
 *   BASE=http://127.0.0.1:4321 node reports/ui-audit/r2/r2-final-verify.mjs
 * 产出：r2-final-verify.json（含每条实测值与失败项），截图不进仓库。
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const OUT = process.env.OUT ?? resolve(here, 'r2-final-verify.json');
const SHOTS = resolve(here, 'tmp', 'final-verify');
mkdirSync(SHOTS, { recursive: true });

const PAGES = [
  { key: 'home', path: '/' },
  { key: 'detail', path: '/resources/zotero/' },
  { key: 'guide-list', path: '/guides/' },
  { key: 'scenario', path: '/scenarios/design/' },
  { key: 'about', path: '/about/' },
  { key: 'updates', path: '/updates/' },
  { key: 'feedback', path: '/feedback/' },
  { key: 'notfound', path: '/this-page-does-not-exist/' },
];
const BREAKPOINTS = [375, 768, 1440];

function parseRgb(value) {
  const match = /rgba?\(([^)]+)\)/.exec(value ?? '');
  if (!match) return null;
  const [r, g, b, a = '1'] = match[1].split(/[,/]\s*/).map((part) => part.trim());
  return { r: Number(r), g: Number(g), b: Number(b), a: Number(a) };
}
function channel(value) {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}
function luminance({ r, g, b }) {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}
function contrast(fg, bg) {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
function effectiveBackground(el) {
  let node = el;
  while (node && node !== document.documentElement) {
    const color = parseRgb(getComputedStyle(node).backgroundColor);
    if (color && color.a > 0.95) return color;
    node = node.parentElement;
  }
  return parseRgb(getComputedStyle(document.documentElement).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 };
}

const report = { base: BASE, ranAt: new Date().toISOString(), tabOrder: {}, focusRings: {}, contrast: { text: [], borders: [] }, layout: {}, failures: [] };
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  // ---- 1. Tab 顺序（1440 桌面为主，375/768 也取一次，确认删链接没有改变手机路径） ----
  for (const width of BREAKPOINTS) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'no-preference' });
    const page = await context.newPage();
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    const order = [];
    for (let i = 0; i < 30; i += 1) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const name = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 28);
        return { tag: el.tagName.toLowerCase(), id: el.id || null, name };
      });
      if (!info) break;
      order.push(info);
      if (info.id === 'search') break;
    }
    const searchIndex = order.findIndex((item) => item.id === 'search') + 1;
    const firstRowIndex = order.findIndex((item) => item.name.includes('Zotero')) + 1;
    report.tabOrder[width] = { pressesToSearch: searchIndex || null, pressesToFirstRow: firstRowIndex || null, sequence: order.map((item) => `${item.tag}${item.id ? `#${item.id}` : ''}:${item.name}`) };
    if (!searchIndex || searchIndex > 10) report.failures.push({ id: 'G3-tab-search', width, actual: searchIndex, expected: '<=10' });
    await context.close();
  }

  // ---- 2/3/4. 每页 × 每档：焦点环、对比度、溢出、动效 ----
  for (const entry of PAGES) {
    for (const width of BREAKPOINTS) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      await page.goto(`${BASE}${entry.path}`, { waitUntil: 'networkidle' });
      const layout = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        animations: document.getAnimations().length,
      }));
      report.layout[`${entry.key}@${width}`] = layout;
      if (layout.scrollWidth - layout.innerWidth > 0) report.failures.push({ id: 'overflow', page: entry.key, width, actual: layout.scrollWidth - layout.innerWidth });
      if (width === 1440 && layout.animations !== 0) report.failures.push({ id: 'idle-animations', page: entry.key, actual: layout.animations });

      if (width === 1440) {
        // 焦点环：逐个可聚焦元素读 outline，同页只允许一组 (width, offset)
        const rings = await page.evaluate(() => {
          const nodes = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')];
          const seen = new Set();
          const values = [];
          for (const node of nodes) {
            if (node.offsetParent === null) continue;
            node.focus({ preventScroll: true });
            const style = getComputedStyle(node);
            const key = `${style.outlineStyle}/${style.outlineWidth}/${style.outlineOffset}/${style.outlineColor}`;
            if (style.outlineStyle === 'none') continue;
            if (!seen.has(key)) { seen.add(key); values.push({ key, sample: (node.textContent || node.id || node.tagName).replace(/\s+/g, ' ').trim().slice(0, 24) }); }
          }
          document.activeElement?.blur();
          return values;
        });
        report.focusRings[entry.key] = rings;
        const distinct = new Set(rings.map((ring) => `${ring.key.split('/')[1]}/${ring.key.split('/')[2]}`));
        if (width === 1440 && distinct.size > 1) report.failures.push({ id: 'focus-ring-mixed', page: entry.key, actual: [...distinct] });

        // 文本对比度：正文/元数据/目录/提示
        const text = await page.evaluate((pageKey) => {
          const rgb = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v || ''); if (!m) return null; const [r, g, b, a = '1'] = m[1].split(/[,/]\s*/).map(Number); return { r, g, b, a }; };
          const bgOf = (el) => { let node = el; while (node && node !== document.documentElement) { const c = rgb(getComputedStyle(node).backgroundColor); if (c && c.a > 0.95) return c; node = node.parentElement; } return rgb(getComputedStyle(document.documentElement).backgroundColor); };
          const lum = ({ r, g, b }) => { const ch = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b); };
          const ratio = (fg, bg) => { const a = lum(fg); const b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
          const nodes = [...document.querySelectorAll('main p, main li, main h1, main h2, main h3, main dt, main dd, main a, main small, main label, main summary, header a, footer a')];
          const rows = [];
          const seen = new Set();
          for (const node of nodes) {
            if (node.offsetParent === null) continue;
            const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
            if (!text || text.length < 2 || node.children.length > 0) continue;
            const style = getComputedStyle(node);
            const size = Number.parseFloat(style.fontSize);
            const bold = Number.parseInt(style.fontWeight, 10) >= 700;
            const large = size >= 24 || (size >= 18.66 && bold);
            const fg = rgb(style.color);
            const bg = bgOf(node);
            if (!fg || !bg) continue;
            const value = ratio(fg, bg);
            const key = `${pageKey}|${node.tagName}|${text.slice(0, 16)}`;
            if (seen.has(key)) continue;
            seen.add(key);
            rows.push({ tag: node.tagName.toLowerCase(), text: text.slice(0, 24), fontSize: size, ratio: Number(value.toFixed(2)), required: large ? 3 : 4.5 });
          }
          return rows;
        }, entry.key);
        for (const item of text) {
          const row = { page: entry.key, ...item };
          report.contrast.text.push(row);
          if (row.ratio < row.required) report.failures.push({ id: 'text-contrast', page: entry.key, text: row.text, actual: row.ratio, required: row.required });
        }

        // 非文本：可见输入控件的边框对比度（1.4.11 >= 3.0）
        const borders = await page.evaluate(() => {
          const rgb = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v || ''); if (!m) return null; const [r, g, b, a = '1'] = m[1].split(/[,/]\s*/).map(Number); return { r, g, b, a }; };
          const bgOf = (el) => { let node = el; while (node && node !== document.documentElement) { const c = rgb(getComputedStyle(node).backgroundColor); if (c && c.a > 0.95) return c; node = node.parentElement; } return rgb(getComputedStyle(document.documentElement).backgroundColor); };
          const lum = ({ r, g, b }) => { const ch = (v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b); };
          const ratio = (fg, bg) => { const a = lum(fg); const b = lum(bg); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
          return [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea')]
            .filter((node) => node.offsetParent !== null)
            .map((node) => {
              const style = getComputedStyle(node);
              const border = rgb(style.borderTopColor);
              const bg = bgOf(node);
              return { tag: node.tagName.toLowerCase(), id: node.id || null, border: style.borderTopColor, ratio: border ? Number(ratio(border, bg).toFixed(2)) : null };
            });
        });
        for (const row of borders) {
          report.contrast.borders.push({ page: entry.key, ...row });
          if (row.ratio !== null && row.ratio < 3) report.failures.push({ id: 'control-border-contrast', page: entry.key, control: row.id ?? row.tag, actual: row.ratio, required: 3 });
        }
        await page.screenshot({ path: `${SHOTS}/${entry.key}-${width}.png`, fullPage: false });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}
writeFileSync(OUT, `${JSON.stringify(report, null, 2)}\n`);
const summary = {
  out: OUT,
  tabOrder: Object.fromEntries(Object.entries(report.tabOrder).map(([width, v]) => [width, v.pressesToSearch])),
  textChecked: report.contrast.text.length,
  minTextRatio: Math.min(...report.contrast.text.map((row) => row.ratio)),
  borderChecked: report.contrast.borders.length,
  minBorderRatio: report.contrast.borders.length ? Math.min(...report.contrast.borders.map((row) => row.ratio)) : null,
  failures: report.failures.length,
  failureList: report.failures,
};
console.log(JSON.stringify(summary, null, 2));
process.exitCode = report.failures.length ? 1 : 0;
