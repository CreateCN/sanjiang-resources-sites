#!/usr/bin/env node
/**
 * G2/G5/G7 收口探针：页高 / CSS 字节与 CSSOM 死规则 / 全元素计算样式快照 / 整页截图。
 *
 *   node reports/ui-audit/scripts/gap-closeout-probe.mjs \
 *     --base http://127.0.0.1:4396 --out reports/ui-audit/gap-closeout/baseline
 *
 * 可选：--pages home,about（默认全部）；--widths 375,768,1440；--no-shots。
 * 计算样式快照 gzip 存 styles.json.gz；截图存 shots/；汇总存 probe.json。
 * 与 r2-reality 同口径：reduced-motion=reduce、networkidle 后稳定 600ms 再采集。
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const argv = process.argv.slice(2);
const arg = (name, fallback) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback; };
const base = arg('--base', 'http://127.0.0.1:4396');
const out = arg('--out', 'reports/ui-audit/gap-closeout/probe');
const noShots = argv.includes('--no-shots');

const ALL_PAGES = [
  { key: 'home', path: '/' },
  { key: 'resource-detail', path: '/resources/zotero/' },
  { key: 'guides-list', path: '/guides/' },
  { key: 'guide-article', path: '/guides/writing-report-with-zotero/' },
  { key: 'scenario', path: '/scenarios/writing/' },
  { key: 'about', path: '/about/' },
  { key: 'updates', path: '/updates/' },
  { key: 'feedback', path: '/feedback/' },
  { key: 'not-found', path: '/this-page-does-not-exist-xyz/' },
  { key: 'admin-login', path: '/admin/login/' },
];
const pageFilter = arg('--pages', '');
const pages = pageFilter ? ALL_PAGES.filter((p) => pageFilter.split(',').includes(p.key)) : ALL_PAGES;
const widths = arg('--widths', '375,768,1440').split(',').map(Number);
const heights = { 375: 812, 768: 1024, 1440: 900 };

const STYLE_PROPS = [
  'display', 'position', 'top', 'right', 'bottom', 'left', 'float', 'clear',
  'width', 'height', 'min-width', 'min-height', 'max-width', 'max-height',
  'margin-top', 'margin-right', 'margin-bottom', 'margin-left',
  'padding-top', 'padding-right', 'padding-bottom', 'padding-left',
  'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width',
  'border-top-style', 'border-right-style', 'border-bottom-style', 'border-left-style',
  'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color',
  'border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius',
  'box-sizing', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing',
  'color', 'background-color', 'background-image', 'text-align', 'text-decoration-line', 'text-decoration-color',
  'text-overflow', 'white-space', 'overflow-wrap', 'word-break', 'overflow-x', 'overflow-y',
  'row-gap', 'column-gap', 'grid-template-columns', 'grid-template-rows', 'grid-column-start', 'grid-column-end',
  'grid-row-start', 'grid-row-end', 'flex-direction', 'flex-wrap', 'flex-grow', 'flex-shrink', 'flex-basis',
  'align-items', 'align-self', 'justify-content', 'order', 'z-index', 'opacity', 'visibility',
  'outline-width', 'outline-style', 'outline-color', 'outline-offset', 'box-shadow', 'transform',
  'transition-property', 'transition-duration', 'animation-name', 'animation-duration',
  'list-style-type', 'list-style-position', 'vertical-align', 'object-fit', 'cursor', 'user-select',
  'appearance', 'aspect-ratio', 'scroll-margin-top', 'isolation', 'filter', 'clip-path', 'contain',
];

mkdirSync(out, { recursive: true });
if (!noShots) mkdirSync(join(out, 'shots'), { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome',
  headless: true, args: ['--no-sandbox'],
});
const report = { meta: { base, at: new Date().toISOString(), widths, props: STYLE_PROPS }, pages: [] };
const styles = {};

try {
  for (const width of widths) {
    const context = await browser.newContext({
      viewport: { width, height: heights[width] ?? 900 },
      reducedMotion: 'reduce', deviceScaleFactor: 1,
    });
    for (const { key, path } of pages) {
      const page = await context.newPage();
      const consoleErrors = [];
      page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); });
      await page.goto(base + path, { waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      const data = await page.evaluate((props) => {
        const cssResources = performance.getEntriesByType('resource')
          .filter((e) => e.name.endsWith('.css') || e.initiatorType === 'css')
          .map((e) => ({ url: e.name.split('/').pop(), decoded: e.decodedBodySize, transfer: e.transferSize }));
        const inlineStyleBytes = [...document.querySelectorAll('style')].reduce((n, s) => n + (s.textContent?.length ?? 0), 0);
        // CSSOM 死规则：去掉伪元素/状态伪类后 querySelector 零命中即死；分组规则递归。
        const strip = (sel) => sel
          .replace(/::[a-z-]+(\([^)]*\))?/gi, '')
          .replace(/:(hover|active|focus|focus-visible|focus-within|visited|user-invalid|user-valid|checked|disabled|enabled|target|open|closed|playing|paused|autofill|placeholder-shown|default|indeterminate|in-range|out-of-range|valid|invalid|optional|required|read-only|read-write|empty|first-child|last-child|only-child|first-of-type|last-of-type|only-of-type|nth-child\([^)]*\)|nth-last-child\([^)]*\)|nth-of-type\([^)]*\)|nth-last-of-type\([^)]*\)|not\([^)]*\)|is\([^)]*\)|where\([^)]*\)|has\([^)]*\))/gi, '')
          .trim();
        const matches = (sel) => { try { return Boolean(document.querySelector(sel)); } catch { return false; } };
        const animationNames = new Set();
        let total = 0, dead = 0, keyframesTotal = 0, keyframesDead = 0;
        const walk = (rules) => {
          for (const rule of rules) {
            if (rule.type === CSSRule.STYLE_RULE) {
              total += 1;
              const parts = rule.selectorText.split(',').map((s) => strip(s)).filter(Boolean);
              if (parts.length && !parts.some(matches)) dead += 1;
            } else if (rule.type === CSSRule.KEYFRAMES_RULE) {
              keyframesTotal += 1;
            } else if (rule.cssRules) {
              walk(rule.cssRules);
            }
          }
        };
        const sheets = [];
        for (const sheet of document.styleSheets) {
          let rules; try { rules = sheet.cssRules; } catch { continue; }
          const before = { total, dead };
          walk(rules);
          sheets.push({ href: sheet.href ? sheet.href.split('/').pop() : '(inline)', rules: total - before.total, dead: dead - before.dead });
        }
        for (const el of document.querySelectorAll('*')) {
          const cs = getComputedStyle(el);
          if (cs.animationName && cs.animationName !== 'none') cs.animationName.split(',').forEach((n) => animationNames.add(n.trim()));
        }
        // keyframes 死判定：没有任何元素的 animation-name 引用它
        const keyframeNames = [];
        const collectKf = (rules) => { for (const r of rules) { if (r.type === CSSRule.KEYFRAMES_RULE) keyframeNames.push(r.name); else if (r.cssRules) collectKf(r.cssRules); } };
        for (const sheet of document.styleSheets) { try { collectKf(sheet.cssRules); } catch { /* cross-origin */ } }
        keyframesDead = keyframeNames.filter((n) => !animationNames.has(n)).length;
        // 全元素计算样式快照（DOM 序路径 + tag + class 作键）
        const snapshot = {};
        const all = [...document.querySelectorAll('html *')];
        all.forEach((el, i) => {
          const cs = getComputedStyle(el);
          const pathIdx = [];
          let node = el;
          while (node && node !== document.body && node.parentElement) {
            pathIdx.unshift([...node.parentElement.children].indexOf(node));
            node = node.parentElement;
          }
          const k = `${i}|${el.tagName.toLowerCase()}|${typeof el.className === 'string' ? el.className : ''}|${pathIdx.join('.')}`;
          snapshot[k] = props.map((p) => cs.getPropertyValue(p)).join('|');
        });
        const rows = [...document.querySelectorAll('#resource-list [data-resource]')].filter((r) => r.getBoundingClientRect().height > 0);
        const firstRow = rows[0]?.getBoundingClientRect();
        const sponsors = [...document.querySelectorAll('.sponsor-slot')].map((s) => {
          const r = s.getBoundingClientRect();
          return { cls: s.className, height: Math.round(r.height), top: Math.round(r.top + scrollY) };
        });
        return {
          url: location.pathname, status: document.querySelector('title')?.textContent ?? '',
          pageHeight: document.documentElement.scrollHeight,
          overflow: document.documentElement.scrollWidth - innerWidth,
          cssResources, cssRawBytes: cssResources.reduce((n, e) => n + (e.decoded || 0), 0), inlineStyleBytes,
          cssom: { total, dead, deadPct: total ? Math.round((dead / total) * 1000) / 10 : 0, keyframesTotal, keyframesDead, sheets },
          home: location.pathname === '/' ? {
            visibleRows: rows.length,
            fullyVisibleRows: rows.filter((r) => { const b = r.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }).length,
            firstRowTop: firstRow ? Math.round(firstRow.top + scrollY) : null,
            sponsors,
          } : undefined,
          snapshot,
        };
      }, STYLE_PROPS);
      const { snapshot, ...rest } = data;
      styles[`${key}@${width}`] = snapshot;
      report.pages.push({ key, path, width, consoleErrors, ...rest });
      if (!noShots) await page.screenshot({ path: join(out, 'shots', `${key}-${width}.png`), fullPage: true });
      await page.close();
      console.log(`${key}@${width}: h=${rest.pageHeight} css=${rest.cssRawBytes}B dead=${rest.cssom.deadPct}%`);
    }
    await context.close();
  }
} finally {
  await browser.close();
}
writeFileSync(join(out, 'probe.json'), JSON.stringify(report, null, 1));
writeFileSync(join(out, 'styles.json.gz'), gzipSync(JSON.stringify(styles)));
console.log(JSON.stringify({ status: 'ok', out, pages: report.pages.length }));