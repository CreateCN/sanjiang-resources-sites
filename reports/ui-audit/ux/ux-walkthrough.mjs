#!/usr/bin/env node
/**
 * 第三阶段 · UX 现状走查（任务流视角）
 *
 * 目的：用真实浏览器把 4 条用户任务走一遍"现状首页"，把 01-audit 的视觉清单
 * 换成**可用性证据**：到达成本、点击面、可达性、无脚本行为、屏幕阅读器语义。
 *
 *   node reports/ui-audit/ux-walkthrough.mjs            # 需要 dev/preview 在 4321
 *   BASE=http://127.0.0.1:4321 node reports/ui-audit/ux-walkthrough.mjs
 *
 * 只读：不写数据库、不改源码；输出 JSON 到 reports/ui-audit/ux-walkthrough.json
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const out = { base: BASE, ranAt: new Date().toISOString(), tasks: {}, findings: [] };
const root = fileURLToPath(new URL('../../', import.meta.url));

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath()),
  headless: true,
  args: ['--no-sandbox'],
});

/* ---------- 对比度 ---------- */
const parseRgb = (value) => {
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number);
  return { r, g, b, a };
};
const lum = ({ r, g, b }) => {
  const f = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (fg, bg) => {
  const a = lum(fg), b = lum(bg);
  return Number(((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2));
};
const blend = (fg, bg) => ({
  r: Math.round(fg.r * fg.a + bg.r * (1 - fg.a)),
  g: Math.round(fg.g * fg.a + bg.g * (1 - fg.a)),
  b: Math.round(fg.b * fg.a + bg.b * (1 - fg.a)),
  a: 1,
});

/* 取元素的有效前景/背景（向上找到第一个非透明背景） */
async function contrastOf(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { selector: sel, missing: true };
    const cs = getComputedStyle(el);
    const chain = [];
    let node = el;
    while (node && node !== document.documentElement) {
      const bg = getComputedStyle(node).backgroundColor;
      chain.push({ tag: node.tagName, cls: node.className?.toString?.().slice(0, 40), bg });
      if (bg && !/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) break;
      node = node.parentElement;
    }
    return {
      selector: sel,
      fontSize: cs.fontSize,
      fontWeight: cs.fontWeight,
      color: cs.color,
      backgrounds: chain,
      text: (el.textContent ?? '').trim().slice(0, 30),
    };
  }, selector).then((raw) => {
    if (raw.missing) return raw;
    const fg = parseRgb(raw.color);
    const bgRaw = raw.backgrounds.at(-1)?.bg ?? 'rgb(255,255,255)';
    const bg = parseRgb(bgRaw) ?? { r: 255, g: 255, b: 255, a: 1 };
    const bgOpaque = bg.a < 1 ? blend(bg, { r: 255, g: 255, b: 255, a: 1 }) : bg;
    const fgOpaque = fg.a < 1 ? blend(fg, bgOpaque) : fg;
    const size = parseFloat(raw.fontSize);
    const bold = Number(raw.fontWeight) >= 700;
    const large = size >= 24 || (size >= 18.66 && bold);
    return { ...raw, bg: bgRaw, ratio: contrast(fgOpaque, bgOpaque), large, min: large ? 3 : 4.5 };
  });
}

/* ---------- 首屏 / 到达成本 ---------- */
async function measureLayout(page, viewport, label) {
  await page.setViewportSize(viewport);
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const data = await page.evaluate(() => {
    const rect = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top + scrollY), height: Math.round(r.height), width: Math.round(r.width) }; };
    const rows = [...document.querySelectorAll('[data-resource]')];
    const firstRow = rows[0]?.getBoundingClientRect();
    const titles = [...document.querySelectorAll('[data-resource] h3')].map((el) => el.textContent.replace('↗', '').trim());
    const featuredTitle = document.querySelector('.portal-featured h3')?.textContent.trim() ?? null;
    const toolsTitles = [...document.querySelectorAll('.portal-tools h3')].map((el) => el.textContent.trim());
    const dupes = {};
    for (const t of [...titles, ...(featuredTitle ? [featuredTitle] : []), ...toolsTitles]) dupes[t] = (dupes[t] ?? 0) + 1;
    // 行内可点击面积占比
    const row = rows[0];
    const link = row?.querySelector('h3 a');
    const rr = row?.getBoundingClientRect();
    const lr = link?.getBoundingClientRect();
    // 侧栏分类按钮尺寸（手机端换行检测）
    const chips = [...document.querySelectorAll('.filter-button')].map((b) => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top), height: Math.round(r.height), width: Math.round(r.width) }; });
    const chipRows = new Set(chips.map((c) => c.top)).size;
    return {
      pageHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      catalogTop: rect('#catalog')?.top,
      searchTop: rect('.portal-search')?.top,
      firstRowTop: firstRow ? Math.round(firstRow.top + scrollY) : null,
      firstRowHeight: firstRow ? Math.round(firstRow.height) : null,
      rowCount: rows.length,
      modules: [...document.querySelectorAll('.portal-main > section')].map((s) => ({ id: s.id || null, cls: s.className, top: Math.round(s.getBoundingClientRect().top + scrollY), height: Math.round(s.getBoundingClientRect().height) })),
      duplicateTitles: Object.entries(dupes).filter(([, n]) => n > 1),
      rowClickableRatio: rr && lr ? Number(((lr.width * lr.height) / (rr.width * rr.height)).toFixed(3)) : null,
      rowWidth: rr ? Math.round(rr.width) : null,
      linkWidth: lr ? Math.round(lr.width) : null,
      chipRows, chipCount: chips.length,
      firstChipHeight: chips[0]?.height,
      fonts: [...document.querySelectorAll('.portal-resource-description > p, .portal-resource-cost strong, .portal-resource-cost > span, .portal-resource-state > span, .portal-resource h3')].slice(0, 6).map((el) => ({ cls: el.className || el.tagName, size: getComputedStyle(el).fontSize, weight: getComputedStyle(el).fontWeight, sample: (el.textContent ?? '').trim().slice(0, 12) })),
    };
  });
  out.tasks[label] = { viewport, ...data };
  return data;
}

/* ---------- TAB 顺序与焦点可见性 ---------- */
async function measureTabOrder(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const stops = [];
  for (let i = 0; i < 24; i++) {
    await page.keyboard.press('Tab');
    const info = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      return {
        tag: el.tagName,
        id: el.id || null,
        cls: (el.className || '').toString().slice(0, 40),
        text: (el.textContent || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 26),
        outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`,
        boxShadow: cs.boxShadow.slice(0, 40),
        visible: el.getBoundingClientRect().top >= 0 && el.getBoundingClientRect().top < 900,
        top: Math.round(el.getBoundingClientRect().top),
      };
    });
    if (info) stops.push(info);
  }
  const firstResourceStop = stops.findIndex((s) => s.tag === 'A' && /portal-resource|^$/.test(s.cls) === false && s.cls.includes('') && s.top > 0) ;
  out.tasks.tabOrder = { stops };
  return stops;
}

/* ---------- 无 JavaScript ---------- */
async function measureNoJs() {
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  const all = await page.evaluate(() => document.querySelectorAll('[data-resource]').length);
  const emptyHidden = await page.evaluate(() => document.querySelector('#empty-state')?.hasAttribute('hidden'));
  // 模拟：提交搜索表单后落到 /?q=Python#catalog
  await page.goto(BASE + '/?q=Python#catalog', { waitUntil: 'domcontentloaded' });
  const after = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-resource]').length,
    visibleRows: [...document.querySelectorAll('[data-resource]')].filter((r) => !r.hidden).length,
    countText: document.querySelector('#result-count')?.textContent?.trim(),
    categoryButtons: document.querySelectorAll('.filter-button').length,
    categoryAnchors: document.querySelectorAll('a[data-category], a[href*="category="]').length,
    searchValue: document.querySelector('#search')?.value,
  }));
  await context.close();
  out.tasks.noJs = { rowsWhenPlainLoad: all, emptyStateHidden: emptyHidden, afterGetSubmit: after };
  return out.tasks.noJs;
}

/* ---------- 任务 1：论文工具能否用（决策信息是否在列表层） ---------- */
async function measureDecisionPath(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  // 用户在首屏想知道：Zotero 能不能用？要花多少钱？核验到什么时候？
  const inRow = await page.evaluate(() => {
    const row = [...document.querySelectorAll('[data-resource]')].find((r) => r.dataset.search.includes('Zotero'));
    if (!row) return { missing: true };
    const text = row.innerText;
    return {
      rowText: text.replace(/\s+/g, ' ').trim(),
      hasCost: /免费|收费|付费|订阅/.test(text),
      hasCheckedDate: /\d{4}-\d{2}-\d{2}/.test(text),
      hasScope: /范围|校内|学生|个人/.test(text),
      linksInRow: [...row.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim().slice(0, 20), href: a.getAttribute('href') })),
    };
  });
  // 列表层是否能回答"使用条件"：点"查看使用条件"会发生什么
  const condLink = page.locator('[data-resource] a[href$="#conditions"]').first();
  const condHref = await condLink.getAttribute('href').catch(() => null);
  // 搜索时视线位置：输入后是否看见结果变化
  await page.locator('#search').fill('Python');
  const afterSearch = await page.evaluate(() => ({
    scrollY: Math.round(scrollY),
    countText: document.querySelector('#result-count')?.textContent?.trim(),
    countTop: Math.round(document.querySelector('#result-count').getBoundingClientRect().top),
    visibleRows: [...document.querySelectorAll('[data-resource]')].filter((r) => !r.hidden).length,
    liveRegionAnnounced: document.querySelector('#result-count')?.getAttribute('aria-live'),
  }));
  // 空结果时视口在哪
  await page.locator('#search').fill('没有这个资源xyz');
  const afterEmpty = await page.evaluate(() => ({
    scrollY: Math.round(scrollY),
    emptyVisible: !document.querySelector('#empty-state')?.hidden,
    emptyTop: Math.round(document.querySelector('#empty-state').getBoundingClientRect().top),
  }));
  out.tasks.decisionPath = { inRow, condHref, afterSearch, afterEmpty };
  return out.tasks.decisionPath;
}

/* ---------- 语义结构 ---------- */
async function measureSemantics(page) {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const snap = await page.evaluate(() => ({
    tables: document.querySelectorAll('table, [role="table"], [role="grid"]').length,
    lists: document.querySelectorAll('ul, ol, [role="list"]').length,
    rowLands: [...document.querySelectorAll('[data-resource]')].map((r) => r.tagName),
    columnLabels: [...document.querySelectorAll('.directory-column-labels')].map((el) => ({ ariaHidden: el.getAttribute('aria-hidden'), text: el.textContent.trim() })),
    headingOutline: [...document.querySelectorAll('h1,h2,h3')].map((h) => `${h.tagName}:${h.textContent.trim().replace(/\s+/g, ' ').slice(0, 18)}`),
    landmarks: [...document.querySelectorAll('header,nav,main,aside,footer')].map((el) => `${el.tagName}${el.getAttribute('aria-label') ? `[${el.getAttribute('aria-label')}]` : ''}`),
    anchorToFeaturedExists: !!document.querySelector('#featured'),
    categoryButtons: [...document.querySelectorAll('.filter-button')].map((b) => ({ tag: b.tagName, pressed: b.getAttribute('aria-pressed'), text: b.textContent.trim() })),
  }));
  out.tasks.semantics = snap;
  return snap;
}

/* ---------- 运行 ---------- */
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
out.contrast = {
  h1: await contrastOf(page, 'h1'),
  summary: await contrastOf(page, '.portal-resource-description > p'),
  tag: await contrastOf(page, '.portal-resource-tags > span'),
  cost: await contrastOf(page, '.portal-resource-cost strong'),
  kind: await contrastOf(page, '.portal-resource-cost > span'),
  state: await contrastOf(page, '.portal-resource-state > span'),
  date: await contrastOf(page, '.portal-resource-state > span + span'),
  stateDot: await page.evaluate(() => {
    const el = document.querySelector('.portal-state');
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { width: cs.width, height: cs.height, display: cs.display, before: getComputedStyle(el, '::before').backgroundColor, color: cs.color, font: cs.fontSize };
  }),
  focusStyle: await page.evaluate(() => {
    const rules = [];
    for (const sheet of document.styleSheets) {
      let list; try { list = sheet.cssRules; } catch { continue; }
      for (const rule of list) {
        if (!rule.selectorText) continue;
        if (/focus/.test(rule.selectorText)) rules.push(rule.cssText.slice(0, 160));
      }
    }
    return rules;
  }),
};

await measureLayout(page, { width: 1440, height: 900 }, 'desktop1440');
await measureLayout(page, { width: 768, height: 1024 }, 'tablet768');
await measureLayout(page, { width: 375, height: 812 }, 'mobile375');
await measureTabOrder(page);
await measureNoJs();
await measureDecisionPath(page);
await measureSemantics(page);

await browser.close();
const file = join(root, 'reports/ui-audit/ux-walkthrough.json');
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
console.log('\n写入 ' + file);
