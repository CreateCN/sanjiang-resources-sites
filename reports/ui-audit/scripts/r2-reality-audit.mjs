#!/usr/bin/env node
/**
 * R2 验收实测脚本（真实 Chromium，非 jsdom）。
 *
 *   node reports/ui-audit/scripts/r2-reality-audit.mjs \
 *     --base http://127.0.0.1:4399 --out reports/ui-audit/r2-reality/before --label before
 *
 * 采什么：HTTP 状态、控制台/页面错误、失败请求、语义结构、横向溢出与越界元素、
 * 触控目标尺寸、文本对比度实测（含 alpha 合成）、键盘 Tab 顺序与焦点可见性、
 * LCP/CLS/FCP/TTFB、传输字节、截图（整页 + 首屏）。
 *
 * 口径说明（写进报告，不要当成生产数字）：
 * - 对比度按 WCAG 2.x 相对亮度公式现算，背景取"渲染后实际合成色"，遇到
 *   background-image 的元素标记为 unknown，不猜。
 * - 触控目标同时报 <24（WCAG 2.2 AA 2.5.8 下限）与 <44（常用舒适值）。
 * - LCP/CLS 在 dev server 与 preview server 上数值不同；报告里用 source 字段标出来源。
 * - 键盘顺序只走前 N 站（默认 30），够覆盖导航 + 主内容入口。
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};

const BASE = option('base', 'http://127.0.0.1:4321').replace(/\/$/, '');
const OUT = resolve(option('out', 'reports/ui-audit/r2-reality/run'));
const LABEL = option('label', 'run');
const MAX_TABS = Number(option('tabs', '30'));
const source = option('source', 'unknown');

const PAGES = [
  { key: 'home', path: '/', note: 'R1 已改（对照基线）' },
  { key: 'resource-detail', path: '/resources/zotero/', note: '资源详情' },
  { key: 'guides-list', path: '/guides/', note: '指南列表' },
  { key: 'guide-article', path: '/guides/writing-report-with-zotero/', note: '指南长文' },
  { key: 'scenario', path: '/scenarios/writing/', note: '场景详情' },
  { key: 'about', path: '/about/', note: '收录说明' },
  { key: 'updates', path: '/updates/', note: '处理记录' },
  { key: 'feedback', path: '/feedback/', note: '反馈表单' },
  { key: 'not-found', path: '/this-page-does-not-exist-xyz/', note: '404 错误页' },
];

const VIEWPORTS = [
  { width: 375, height: 812, name: '375' },
  { width: 768, height: 1024, name: '768' },
  { width: 1440, height: 900, name: '1440' },
];

const only = option('only', null);
const targets = only ? PAGES.filter((page) => only.split(',').includes(page.key)) : PAGES;
const widths = option('widths', null);
const viewports = widths ? VIEWPORTS.filter((v) => widths.split(',').includes(v.name)) : VIEWPORTS;

/** 页面内注入：颜色解析、合成、对比度、语义、溢出、触控目标。 */
const PAGE_PROBE = () => {
  const parseColor = (value) => {
    if (!value) return null;
    const match = value.match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(/[,/\s]+/).filter(Boolean).map(Number);
    if (parts.length < 3 || parts.some((part) => Number.isNaN(part))) return null;
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  };
  const over = (src, dst) => {
    const a = src[3];
    return [0, 1, 2].map((i) => Math.round(src[i] * a + dst[i] * (1 - a))).concat(1);
  };
  const channel = (value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  const luminance = (rgb) => 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2]);
  const ratio = (a, b) => {
    const la = luminance(a);
    const lb = luminance(b);
    const [hi, lo] = la > lb ? [la, lb] : [lb, la];
    return (hi + 0.05) / (lo + 0.05);
  };
  const hex = (rgb) => '#' + [0, 1, 2].map((i) => Math.max(0, Math.min(255, rgb[i])).toString(16).padStart(2, '0')).join('');

  /** 渲染后的实际背景：向上找第一个不透明底色，逐层 alpha 合成。 */
  const effectiveBg = (el) => {
    const chain = [];
    for (let node = el; node instanceof Element; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.backgroundImage !== 'none') {
        const hasGradient = !/^none$/.test(style.backgroundImage);
        if (hasGradient) return { unknown: 'background-image', rgb: null };
      }
      const color = parseColor(style.backgroundColor);
      if (color && color[3] > 0.001) {
        chain.push(color);
        if (color[3] >= 0.999) break;
      }
    }
    if (chain.length === 0) return { rgb: [255, 255, 255, 1], fallback: true };
    let result = chain[chain.length - 1];
    for (let i = chain.length - 2; i >= 0; i -= 1) result = over(chain[i], result);
    return { rgb: over(result, [255, 255, 255, 1]) };
  };

  const path = (el) => {
    const parts = [];
    for (let node = el; node instanceof Element && parts.length < 4; node = node.parentElement) {
      const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      parts.unshift(node.tagName.toLowerCase() + (cls ? `.${cls}` : ''));
    }
    return parts.join(' > ');
  };

  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    for (let node = el; node instanceof Element; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (Number(s.opacity) < 0.05) return false;
      if (s.visibility === 'hidden') return false;
    }
    return true;
  };

  const accessibleName = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();
    const labelledby = el.getAttribute('aria-labelledby');
    if (labelledby) {
      const text = labelledby.split(/\s+/).map((id) => document.getElementById(id)?.textContent?.trim() ?? '').join(' ').trim();
      if (text) return text;
    }
    if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
      const id = el.id;
      if (id) {
        const label = document.querySelector(`label[for="${CSS.escape(id)}"]`);
        if (label?.textContent?.trim()) return label.textContent.trim();
      }
      const wrapping = el.closest('label');
      if (wrapping?.textContent?.trim()) return wrapping.textContent.trim();
      if (el.getAttribute('placeholder')) return el.getAttribute('placeholder');
      if (el.getAttribute('title')) return el.getAttribute('title');
      return '';
    }
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text) return text;
    const img = el.querySelector('img[alt]');
    if (img?.getAttribute('alt')?.trim()) return img.getAttribute('alt').trim();
    return '';
  };

  // ---- 对比度 ----
  const contrast = { checked: 0, failures: [], unknown: 0 };
  for (const el of document.querySelectorAll('body *')) {
    if (el.closest('svg')) continue;
    const direct = [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim().length > 0);
    if (!direct) continue;
    if (!visible(el)) continue;
    const style = getComputedStyle(el);
    const fgRaw = parseColor(style.color);
    if (!fgRaw) continue;
    const bg = effectiveBg(el);
    if (bg.unknown) { contrast.unknown += 1; continue; }
    let fg = fgRaw;
    if (fg[3] < 0.999) fg = over(fg, bg.rgb);
    const size = parseFloat(style.fontSize);
    const weight = Number(style.fontWeight) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    contrast.checked += 1;
    const value = ratio(fg, bg.rgb);
    if (value + 0.005 < need) {
      contrast.failures.push({
        selector: path(el),
        text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
        fg: hex(fg), bg: hex(bg.rgb),
        ratio: Number(value.toFixed(2)), need,
        fontSize: size, fontWeight: weight,
      });
    }
  }

  // ---- 语义 ----
  const headings = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((el) => ({
    level: Number(el.tagName[1]),
    text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 70),
  }));
  const jumps = [];
  for (let i = 1; i < headings.length; i += 1) {
    if (headings[i].level - headings[i - 1].level > 1) jumps.push({ from: headings[i - 1], to: headings[i] });
  }
  const images = [...document.images].map((img) => ({ src: img.currentSrc || img.src, alt: img.getAttribute('alt') }));
  const controls = [...document.querySelectorAll('input,select,textarea')].filter((el) =>
    !['hidden', 'submit', 'button', 'reset'].includes((el.getAttribute('type') ?? '').toLowerCase()));
  const unlabelled = controls.filter((el) => !accessibleName(el)).map((el) => path(el));
  const links = [...document.querySelectorAll('a[href]')];
  const namelessLinks = links.filter((el) => !accessibleName(el)).map((el) => path(el));
  const ids = [...document.querySelectorAll('[id]')].map((el) => el.id);
  const dupeIds = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  const focusableInAriaHidden = [...document.querySelectorAll('[aria-hidden="true"]')]
    .flatMap((el) => [...el.querySelectorAll('a[href],button,input,select,textarea,[tabindex]:not([tabindex="-1"])')])
    .filter((el) => visible(el))
    .map((el) => path(el));
  const tables = [...document.querySelectorAll('table')].map((t) => ({
    rows: t.rows.length,
    th: t.querySelectorAll('th').length,
    caption: Boolean(t.querySelector('caption')),
    scope: t.querySelectorAll('th[scope]').length,
  }));

  // ---- 溢出 ----
  const viewportWidth = window.innerWidth;
  const docOverflow = {
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    delta: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.right > viewportWidth + 1 || rect.left < -1) {
      const style = getComputedStyle(el);
      if (style.position === 'fixed') continue;
      // 找最近的滚动祖先：落在 overflow:auto/scroll 容器里的是"容器内可滚到"，
      // 没有滚动祖先的是"真的出界"。门禁只把后者算失败（见 ACCEPTANCE.md R-8）。
      let scroller = null;
      for (let node = el.parentElement; node instanceof Element; node = node.parentElement) {
        const s = getComputedStyle(node);
        if (s.overflowX === 'auto' || s.overflowX === 'scroll') {
          scroller = { tag: node.tagName.toLowerCase(), cls: typeof node.className === 'string' ? node.className.trim().split(/\s+/).slice(0, 2).join('.') : '', scrollWidth: node.scrollWidth, clientWidth: node.clientWidth };
          break;
        }
        if (s.overflowX === 'hidden' || s.overflowX === 'clip') {
          scroller = { tag: node.tagName.toLowerCase(), cls: typeof node.className === 'string' ? node.className.trim().split(/\s+/).slice(0, 2).join('.') : '', clipped: true };
          break;
        }
      }
      offenders.push({
        selector: path(el),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
        width: Math.round(rect.width),
        overflowX: style.overflowX,
        text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40),
        scroller,
      });
    }
  }

  // ---- 触控目标 ----
  const interactive = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[role="button"],[tabindex]:not([tabindex="-1"])')];
  const small = [];
  for (const el of interactive) {
    if (!visible(el)) continue;
    const rect = el.getBoundingClientRect();
    const inline = el.matches('p a, li a, .prose a, td a, em a, strong a');
    if (rect.width < 24 || rect.height < 24) {
      small.push({
        selector: path(el),
        name: accessibleName(el).slice(0, 40),
        w: Math.round(rect.width), h: Math.round(rect.height),
        below24: rect.width < 24 || rect.height < 24,
        below44: rect.width < 44 || rect.height < 44,
        inline,
      });
    } else if (rect.width < 44 || rect.height < 44) {
      small.push({
        selector: path(el),
        name: accessibleName(el).slice(0, 40),
        w: Math.round(rect.width), h: Math.round(rect.height),
        below24: false, below44: true, inline,
      });
    }
  }

  // ---- 排印实测 ----
  const measure = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const style = getComputedStyle(el);
    const rect = el.getBoundingClientRect();
    const charsPerLine = Math.round(rect.width / (parseFloat(style.fontSize) * 1));
    return {
      selector,
      width: Math.round(rect.width),
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      fontFamily: style.fontFamily.split(',')[0],
      approxCharsPerLine: charsPerLine,
      color: style.color,
    };
  };

  return {
    url: location.pathname,
    title: document.title,
    lang: document.documentElement.lang,
    skipLink: Boolean(document.querySelector('a[href^="#main"], .skip-link, .portal-skip')),
    h1Count: headings.filter((h) => h.level === 1).length,
    h1Text: headings.find((h) => h.level === 1)?.text ?? null,
    headings, jumps,
    landmarks: {
      header: document.querySelectorAll('header').length,
      main: document.querySelectorAll('main').length,
      footer: document.querySelectorAll('footer').length,
      nav: document.querySelectorAll('nav').length,
      navLabeled: [...document.querySelectorAll('nav')].filter((n) => n.getAttribute('aria-label') || n.getAttribute('aria-labelledby')).length,
    },
    images: { total: images.length, missingAlt: images.filter((i) => i.alt === null).length, emptyAlt: images.filter((i) => i.alt === '').length },
    forms: { controls: controls.length, unlabelled },
    links: { total: links.length, namelessLinks },
    dupeIds,
    focusableInAriaHidden,
    tables,
    contrast: { checked: contrast.checked, unknown: contrast.unknown, failureCount: contrast.failures.length, failures: contrast.failures.slice(0, 40) },
    overflow: {
      ...docOverflow,
      offenderCount: offenders.length,
      clipped: offenders.filter((o) => o.scroller?.clipped).length,
      inScrollContainer: offenders.filter((o) => o.scroller && !o.scroller.clipped).length,
      realOverflow: offenders.filter((o) => !o.scroller).length,
      offenders: offenders.slice(0, 20),
    },
    tapTargets: {
      total: interactive.length,
      below24: small.filter((s) => s.below24).length,
      below44: small.filter((s) => s.below44).length,
      nonInlineBelow24: small.filter((s) => s.below24 && !s.inline).length,
      worst: small.sort((a, b) => a.h - b.h).slice(0, 20),
    },
    typography: {
      body: measure('main p'),
      h1: measure('main h1'),
      h2: measure('main h2'),
      lede: measure('main .page-lead, main .portal-lead'),
      article: measure('.prose, .guide-body, article .portal-prose'),
    },
    pageHeight: document.documentElement.scrollHeight,
    textLength: document.body.innerText.length,
  };
};

const run = async () => {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const report = {
    meta: {
      label: LABEL,
      base: BASE,
      source,
      chromium: browser.version(),
      startedAt: new Date().toISOString(),
      viewports: viewports.map((v) => v.width),
      maxTabs: MAX_TABS,
    },
    pages: [],
  };

  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, deviceScaleFactor: 1 });
    for (const page of targets) {
      const tabPage = await context.newPage();
      const consoleErrors = [];
      const pageErrors = [];
      const failed = [];
      tabPage.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 300)); });
      tabPage.on('pageerror', (error) => pageErrors.push(String(error.message).slice(0, 300)));
      tabPage.on('requestfailed', (request) => failed.push({ url: request.url().slice(0, 160), reason: request.failure()?.errorText ?? '' }));

      let status = 0;
      try {
        const response = await tabPage.goto(`${BASE}${page.path}`, { waitUntil: 'load', timeout: 30000 });
        status = response?.status() ?? 0;
      } catch (error) {
        report.pages.push({ key: page.key, path: page.path, viewport: viewport.name, error: String(error.message).slice(0, 300) });
        await tabPage.close();
        continue;
      }
      await tabPage.waitForTimeout(400);

      const perf = await tabPage.evaluate(() => new Promise((done) => {
        const result = { lcp: null, lcpElement: null, cls: 0, shifts: [] };
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              result.lcp = Math.round(entry.startTime);
              result.lcpElement = entry.element ? entry.element.tagName.toLowerCase() + (typeof entry.element.className === 'string' && entry.element.className ? '.' + entry.element.className.trim().split(/\s+/)[0] : '') : null;
            }
          }).observe({ type: 'largest-contentful-paint', buffered: true });
        } catch {}
        try {
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries()) {
              if (entry.hadRecentInput) continue;
              result.cls += entry.value;
              if (entry.value > 0.001) result.shifts.push({ value: Number(entry.value.toFixed(4)), sources: (entry.sources ?? []).map((s) => s.node?.nodeName ?? '?').slice(0, 3) });
            }
          }).observe({ type: 'layout-shift', buffered: true });
        } catch {}
        setTimeout(() => {
          const nav = performance.getEntriesByType('navigation')[0];
          const paint = performance.getEntriesByType('paint');
          result.ttfb = Math.round(nav?.responseStart ?? 0);
          result.fcp = Math.round(paint.find((p) => p.name === 'first-contentful-paint')?.startTime ?? 0);
          result.domContentLoaded = Math.round(nav?.domContentLoadedEventEnd ?? 0);
          result.load = Math.round(nav?.loadEventEnd ?? 0);
          result.cls = Number(result.cls.toFixed(4));
          done(result);
        }, 1200);
      }));

      const transfer = await tabPage.evaluate(() => {
        const totals = {};
        for (const entry of performance.getEntriesByType('resource')) {
          const type = entry.initiatorType === 'link' || entry.name.endsWith('.css') ? 'css'
            : entry.name.endsWith('.js') || entry.initiatorType === 'script' ? 'js'
            : /\.(woff2?|ttf|otf)$/.test(entry.name) ? 'font'
            : /\.(png|jpe?g|webp|avif|svg|gif)$/.test(entry.name) ? 'image' : 'other';
          totals[type] = (totals[type] ?? 0) + (entry.encodedBodySize || entry.transferSize || 0);
        }
        return totals;
      });

      const probe = await tabPage.evaluate(PAGE_PROBE);

      // ---- 键盘 Tab 顺序 + 焦点可见性 ----
      await tabPage.evaluate(() => window.scrollTo(0, 0));
      await tabPage.evaluate(() => document.body.focus?.());
      const tabStops = [];
      for (let index = 0; index < MAX_TABS; index += 1) {
        await tabPage.keyboard.press('Tab');
        const stop = await tabPage.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body || el === document.documentElement) return null;
          const style = getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          const outlineVisible = (parseFloat(style.outlineWidth) || 0) >= 1 && style.outlineStyle !== 'none';
          const shadowVisible = style.boxShadow !== 'none' && style.boxShadow !== '';
          const name = (el.getAttribute('aria-label') ?? '').trim()
            || (el.labels && el.labels[0]?.textContent?.trim())
            || (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40)
            || el.getAttribute('placeholder') || el.tagName.toLowerCase();
          const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
          return {
            tag: el.tagName.toLowerCase(),
            selector: el.tagName.toLowerCase() + (cls ? '.' + cls : '') + (el.id ? '#' + el.id : ''),
            name,
            insideMain: Boolean(el.closest('main')),
            inViewport: rect.top >= 0 && rect.bottom <= window.innerHeight,
            rect: { top: Math.round(rect.top), height: Math.round(rect.height), width: Math.round(rect.width) },
            ring: outlineVisible || shadowVisible,
            outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
            boxShadow: style.boxShadow === 'none' ? 'none' : style.boxShadow.slice(0, 80),
            scrollY: Math.round(window.scrollY),
          };
        });
        if (!stop) continue;
        if (tabStops.some((s) => s.selector === stop.selector && s.name === stop.name)) break;
        tabStops.push({ index: index + 1, ...stop });
      }
      const searchIndex = tabStops.find((s) => /#search/.test(s.selector))?.index ?? null;
      const firstMainIndex = tabStops.find((s) => s.insideMain)?.index ?? null;

      const shotBase = `${page.key}-${viewport.name}`;
      await tabPage.evaluate(() => window.scrollTo(0, 0));
      await tabPage.screenshot({ path: join(OUT, `${LABEL}-${shotBase}.png`), fullPage: true, timeout: 15000 }).catch(() => {});
      await tabPage.screenshot({ path: join(OUT, `${LABEL}-${shotBase}-viewport.png`), fullPage: false, timeout: 15000 }).catch(() => {});

      report.pages.push({
        key: page.key,
        path: page.path,
        viewport: viewport.name,
        status,
        consoleErrors: [...new Set(consoleErrors)],
        pageErrors,
        failedRequests: failed,
        perf,
        transfer,
        ...probe,
        keyboard: {
          stops: tabStops,
          stopCount: tabStops.length,
          searchIndex,
          firstMainIndex,
          stopsBeforeMain: firstMainIndex === null ? null : firstMainIndex - 1,
          noVisibleRing: tabStops.filter((s) => !s.ring).length,
          noRingDetail: tabStops.filter((s) => !s.ring).slice(0, 12),
        },
        screenshots: [`${LABEL}-${shotBase}.png`, `${LABEL}-${shotBase}-viewport.png`],
      });
      await tabPage.close();
    }
    await context.close();
  }

  // ---- reduced-motion 复核（首页 + 一个内容页）----
  const reduceContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const reduceReport = [];
  for (const target of [PAGES[0], PAGES[3]]) {
    const page = await reduceContext.newPage();
    await page.goto(`${BASE}${target.path}`, { waitUntil: 'load' }).catch(() => {});
    await page.waitForTimeout(500);
    const before = await page.evaluate(() => document.getAnimations().length);
    const summary = await page.locator('summary').first();
    if (await summary.count() > 0) { await summary.click().catch(() => {}); await page.waitForTimeout(400); }
    const after = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length);
    reduceReport.push({ path: target.path, animationsOnLoad: before, runningAfterInteraction: after });
    await page.close();
  }
  await reduceContext.close();
  report.reducedMotion = reduceReport;

  await browser.close();
  writeFileSync(join(OUT, `${LABEL}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    out: join(OUT, `${LABEL}.json`),
    pages: report.pages.length,
    summary: report.pages.map((p) => ({
      key: p.key, vp: p.viewport, status: p.status,
      cls: p.perf?.cls, lcp: p.perf?.lcp,
      overflow: p.overflow?.delta, contrastFail: p.contrast?.failureCount,
      tap24: p.tapTargets?.nonInlineBelow24, noRing: p.keyboard?.noVisibleRing,
      searchIndex: p.keyboard?.searchIndex, errs: (p.pageErrors?.length ?? 0) + (p.consoleErrors?.length ?? 0),
    })),
  }, null, 2));
};

run().catch((error) => { console.error(error); process.exit(1); });
