/**
 * 验收证据脚本（Reality Checker）——真实浏览器实测。
 *
 * 用法：node reports/ui-audit/after/reality-check.mjs [baseUrl] [outDir]
 *   默认 baseUrl = http://127.0.0.1:4517（dist-qa 生产构建），outDir = reports/ui-audit/after
 *
 * 输出：reality-check.json + 截图。所有断言只读页面，不改动仓库源码。
 * 覆盖：对比度 / Tab 顺序与焦点可见 / 语义与 AX 树 / 三档断点溢出与触控 / LCP-CLS-交互延迟 /
 *      边界状态（筛选空、0 项实例、超长文本、无 JS）/ 动效与 reduced-motion / data 钩子契约。
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const base = process.argv[2] ?? 'http://127.0.0.1:4517';
const outDir = process.argv[3] ?? 'reports/ui-audit/after';
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath(),
  headless: true,
  args: ['--no-sandbox', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text'],
});

const report = { base, at: new Date().toISOString(), sections: {} };

/* ------------------------------------------------------------------ helpers */
const contrastFn = `(() => {
  const parse = (input) => {
    const m = input.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const parts = m[1].split(/[,\\/]/).map((v) => v.trim()).filter(Boolean);
    const [r, g, b] = parts.slice(0, 3).map(Number);
    const a = parts.length > 3 ? Number(parts[3]) : 1;
    return { r, g, b, a };
  };
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const lum = (c) => {
    const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return (hi + 0.05) / (lo + 0.05); };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const effectiveBg = (el) => {
    let node = el;
    let acc = null;
    while (node && node !== document.documentElement.parentNode) {
      const bg = parse(getComputedStyle(node).backgroundColor || 'rgba(0,0,0,0)');
      if (bg && bg.a > 0) {
        acc = acc ? over(acc, bg) : bg;
        if (bg.a >= 1) return { color: acc, from: node };
      }
      node = node.parentElement;
    }
    const bodyBg = parse(getComputedStyle(document.body).backgroundColor || 'rgba(0,0,0,0)');
    const base = bodyBg && bodyBg.a > 0 ? bodyBg : { r: 255, g: 255, b: 255, a: 1 };
    return { color: acc ? over(acc, base) : base, from: document.body };
  };
  window.__splitNodes = (root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => (n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
    });
    const out = [];
    while (walker.nextNode()) out.push(walker.currentNode);
    return out;
  };
  window.__visible = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (rect.width < 1 || rect.height < 1) return false;
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    if (Number(style.opacity) < 0.05) return false;
    if (el.closest('[hidden]')) return false;
    return true;
  };
  window.__path = (el) => {
    const bits = [];
    let node = el;
    while (node && node.nodeType === 1 && bits.length < 5) {
      const cls = typeof node.className === 'string' && node.className.trim() ? '.' + node.className.trim().split(/\\s+/).join('.') : '';
      bits.unshift(node.tagName.toLowerCase() + (node.id ? '#' + node.id : '') + cls);
      node = node.parentElement;
    }
    return bits.join(' > ');
  };
  window.__contrastAudit = () => {
    const problems = [];
    const seen = new Set();
    for (const node of window.__splitNodes(document.body)) {
      const el = node.parentElement;
      if (!el) continue;
      if (!window.__visible(el)) continue;
      const style = getComputedStyle(el);
      const fgRaw = parse(style.color);
      if (!fgRaw) continue;
      const bgi = style.backgroundImage;
      const bg = effectiveBg(el);
      const fg = fgRaw.a < 1 ? over(fgRaw, bg.color) : fgRaw;
      const size = parseFloat(style.fontSize);
      const weight = Number(style.fontWeight) || 400;
      const large = size >= 24 || (size >= 18.66 && weight >= 700);
      const need = large ? 3 : 4.5;
      const measured = ratio(fg, bg.color);
      const key = window.__path(el) + node.nodeValue.trim().slice(0, 24);
      if (measured + 0.001 < need && !seen.has(key)) {
        seen.add(key);
        problems.push({
          ratio: Math.round(measured * 100) / 100, need, fontSize: size, weight,
          fg: hex(fg), bg: hex(bg.color), bgFrom: window.__path(bg.from),
          text: node.nodeValue.trim().slice(0, 40), where: window.__path(el),
          hasBgImage: bgi !== 'none',
        });
      }
    }
    return problems;
  };
  window.__focusAudit = (el) => {
    const style = getComputedStyle(el);
    const bg = effectiveBg(el);
    const outlineWidth = parseFloat(style.outlineWidth) || 0;
    const hasOutline = outlineWidth >= 1 && style.outlineStyle !== 'none';
    const hasShadow = style.boxShadow && style.boxShadow !== 'none';
    let ringContrast = null;
    if (hasOutline) {
      const o = parse(style.outlineColor);
      if (o) ringContrast = Math.round(ratio(o.a < 1 ? over(o, bg.color) : o, bg.color) * 100) / 100;
    }
    const rect = el.getBoundingClientRect();
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      cls: typeof el.className === 'string' ? el.className.trim().split(/\\s+/).slice(0, 3).join('.') : null,
      name: (el.getAttribute('aria-label') || el.innerText || el.value || '').trim().replace(/\\s+/g, ' ').slice(0, 60),
      outline: hasOutline ? style.outline : 'none', shadow: hasShadow ? style.boxShadow.slice(0, 60) : 'none',
      ringContrast, offset: style.outlineOffset,
      inViewport: rect.top > -1 && rect.bottom < innerHeight + 1 && rect.left > -1 && rect.right < innerWidth + 1,
      size: { w: Math.round(rect.width), h: Math.round(rect.height) },
    };
  };
})()`;

const addHelpers = async (page) => page.addScriptTag({ content: contrastFn });

/* ------------------------------------------------------------------ 1. 桌面主页面审计 */
const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
await page.goto(base + '/', { waitUntil: 'load' });
await page.waitForTimeout(600);
await addHelpers(page);

report.sections.contrast = await page.evaluate(() => window.__contrastAudit());

/* --------------------------------------------------- 2. Tab 顺序 + 焦点可见性 */
const tabOrder = [];
await page.evaluate(() => { document.body.focus(); window.scrollTo(0, 0); });
const seenStops = new Set();
for (let i = 0; i < 60; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    return window.__focusAudit(el);
  });
  if (!info) break;
  const key = `${info.tag}|${info.id ?? ''}|${info.cls ?? ''}|${info.name}`;
  tabOrder.push({ i: i + 1, ...info });
  if (seenStops.has(key) && tabOrder.length > 6) break;
  seenStops.add(key);
}
report.sections.tabOrder = {
  stops: tabOrder.length,
  sequence: tabOrder.map((t) => `${t.i}. ${t.tag}${t.id ? '#' + t.id : ''} [${t.name}] outline=${t.outline} ring=${t.ringContrast} inView=${t.inViewport}`),
  focusFailures: tabOrder.filter((t) => t.outline === 'none' && t.shadow === 'none'),
  lowRingContrast: tabOrder.filter((t) => t.ringContrast !== null && t.ringContrast < 3),
  offscreenFocus: tabOrder.filter((t) => !t.inViewport),
  raw: tabOrder,
};

/* ------------------------------------------------------------ 3. 语义 / AX 树 */
const cdp = await desktop.newCDPSession(page);
await cdp.send('Accessibility.enable');
const axTree = await cdp.send('Accessibility.getFullAXTree');
const roleOf = (n) => n.role?.value;
const interesting = new Set(['main', 'banner', 'navigation', 'contentinfo', 'search', 'form', 'heading', 'link', 'button', 'DisclosureTriangle', 'status', 'list', 'listitem', 'group', 'region', 'complementary']);
const axNodes = (axTree.nodes ?? [])
  .filter((n) => interesting.has(roleOf(n)) && !n.ignored)
  .map((n) => ({ role: roleOf(n), name: (n.name?.value ?? '').slice(0, 60), level: n.properties?.find((p) => p.name === 'level')?.value?.value, expanded: n.properties?.find((p) => p.name === 'expanded')?.value?.value }));
const roleCounts = axNodes.reduce((acc, n) => ((acc[n.role] = (acc[n.role] ?? 0) + 1), acc), {});

report.sections.semantics = await page.evaluate(() => {
  const headings = [...document.querySelectorAll('h1,h2,h3,h4')].map((h) => ({ level: h.tagName, text: h.innerText.trim().slice(0, 40) }));
  const firstRow = document.querySelector('details[data-resource]');
  const imgs = [...document.querySelectorAll('img')].map((i) => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt'), hasAltAttr: i.hasAttribute('alt') }));
  return {
    h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.trim()),
    headings: headings.slice(0, 24),
    headingSkips: headings.filter((h, i) => i > 0 && Number(h.level[1]) - Number(headings[i - 1].level[1]) > 1).map((h) => h.text),
    theadAriaHidden: document.querySelector('.ledger-thead')?.getAttribute('aria-hidden'),
    theadText: document.querySelector('.ledger-thead')?.innerText?.replace(/\s+/g, ' ').trim(),
    rowCellLabels: firstRow ? [...firstRow.querySelectorAll('summary > span')].map((s) => ({ cls: s.className, text: s.innerText.replace(/\s+/g, ' ').trim().slice(0, 40), ariaLabel: s.getAttribute('aria-label'), title: s.getAttribute('title') })) : [],
    rowCount: document.querySelectorAll('details[data-resource]').length,
    visibleRows: [...document.querySelectorAll('details[data-resource]')].filter((d) => !d.hidden).length,
    listSemantics: { resourceListRole: document.querySelector('#resource-list')?.getAttribute('role') ?? 'none (div)', detailsInside: document.querySelector('#resource-list')?.tagName },
    live: { id: 'result-count', role: document.querySelector('#result-count')?.getAttribute('role'), live: document.querySelector('#result-count')?.getAttribute('aria-live'), text: document.querySelector('#result-count')?.textContent },
    imgs,
    lang: document.documentElement.lang, title: document.title,
    canonical: !!document.querySelector('link[rel=canonical]'),
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent).map?.((x) => x['@type']) ?? null),
    skipLink: document.querySelector('.portal-skip')?.getAttribute('href'),
    headers: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter((h) => getComputedStyle(h).display === 'none').length,
  };
});
report.sections.ax = { roleCounts, sample: axNodes.filter((n) => ['heading', 'DisclosureTriangle', 'status', 'main', 'navigation'].includes(n.role)).slice(0, 16) };

/* --------------------------------------------------- 4. 三档断点：溢出 + 触控 */
const breakpoints = [375, 768, 1440];
report.sections.breakpoints = {};
for (const width of breakpoints) {
  const height = width === 375 ? 812 : width === 768 ? 1024 : 900;
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(350);
  const data = await page.evaluate(() => {
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!window.__visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.right > innerWidth + 1.5 || r.left < -1.5) {
        const style = getComputedStyle(el);
        const scrollable = ['auto', 'scroll'].includes(style.overflowX);
        offenders.push({ where: window.__path(el), left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), overflowX: style.overflowX, scrollable });
      }
    }
    const small = [];
    for (const el of document.querySelectorAll('a, button, summary, input, select, [role="button"]')) {
      if (!window.__visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 44 || r.height < 44) small.push({ where: window.__path(el), w: Math.round(r.width), h: Math.round(r.height), text: (el.innerText || el.value || '').trim().slice(0, 24) });
    }
    return {
      innerWidth, docScrollWidth: document.documentElement.scrollWidth, bodyScrollWidth: document.body.scrollWidth,
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1,
      offenders: offenders.slice(0, 12), offenderCount: offenders.length,
      below44: small.length, below24: small.filter((s) => s.w < 24 || s.h < 24).length, smallSample: small.slice(0, 14),
      pageHeight: document.documentElement.scrollHeight,
      firstRowTop: Math.round(document.querySelector('details[data-resource]:not([hidden])')?.getBoundingClientRect().top ?? -1),
      visibleRowsInViewport: [...document.querySelectorAll('details[data-resource]')].filter((d) => { const r = d.getBoundingClientRect(); return !d.hidden && r.top < innerHeight && r.bottom > 0; }).length,
      railVisible: (() => { const rail = document.querySelector('.ledger-rail'); if (!rail) return null; const r = rail.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), display: getComputedStyle(rail).display }; })(),
    };
  });
  report.sections.breakpoints[width] = data;
  await page.screenshot({ path: join(outDir, `after-${width}.png`), fullPage: true });
}

/* --------------------------------------------------- 5. 性能：LCP / CLS / 交互 */
const perfContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await perfContext.addInitScript(() => {
  window.__perf = { lcp: 0, lcpElement: null, cls: 0, shifts: [], longTasks: [], events: [], paints: {} };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) { window.__perf.lcp = entry.startTime; window.__perf.lcpElement = entry.element ? (entry.element.className || entry.element.tagName) : null; }
  }).observe({ type: 'largest-contentful-paint', buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) if (!entry.hadRecentInput) { window.__perf.cls += entry.value; window.__perf.shifts.push({ value: Math.round(entry.value * 10000) / 10000, start: Math.round(entry.startTime) }); }
  }).observe({ type: 'layout-shift', buffered: true });
  new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.longTasks.push({ start: Math.round(entry.startTime), d: Math.round(entry.duration) }); }).observe({ type: 'longtask', buffered: true });
  new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.events.push({ name: entry.name, d: Math.round(entry.duration), processing: Math.round(entry.processingEnd - entry.processingStart), delay: Math.round(entry.startTime - entry.startTime) }); }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
  new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__perf.paints[entry.name] = Math.round(entry.startTime); }).observe({ type: 'paint', buffered: true });
});
const perfPage = await perfContext.newPage();
const perfErrors = [];
perfPage.on('pageerror', (e) => perfErrors.push(e.message));
const t0 = Date.now();
await perfPage.goto(base + '/', { waitUntil: 'load' });
const domContentLoaded = Date.now() - t0;
await perfPage.waitForTimeout(2500);
const paint = await perfPage.evaluate(() => ({
  ...window.__perf,
  nav: (() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { ttfb: Math.round(n.responseStart), dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), transfer: n.transferSize } : null; })(),
  resources: performance.getEntriesByType('resource').map((r) => ({ name: r.name.split('/').slice(-2).join('/'), type: r.initiatorType, bytes: r.transferSize, decoded: r.decodedBodySize, duration: Math.round(r.duration) })),
}));
const jsCss = paint.resources.filter((r) => /\.(js|css)/.test(r.name));
report.sections.performance = {
  ttfb: paint.nav?.ttfb, domContentLoaded: paint.nav?.dcl, load: paint.nav?.load,
  lcp: Math.round(paint.lcp), lcpElement: paint.lcpElement,
  cls: Math.round(paint.cls * 10000) / 10000, shifts: paint.shifts.slice(0, 6),
  longTasks: paint.longTasks.length, longTaskMax: paint.longTasks.reduce((m, t) => Math.max(m, t.d), 0),
  paints: paint.paints,
  jsBytes: jsCss.filter((r) => r.name.endsWith('.js')).reduce((s, r) => s + (r.bytes || 0), 0),
  cssBytes: jsCss.filter((r) => r.name.endsWith('.css')).reduce((s, r) => s + (r.bytes || 0), 0),
  assetList: jsCss.map((r) => ({ name: r.name, bytes: r.bytes })),
  eventTiming: paint.events.slice(0, 10),
  errors: perfErrors,
};

/* 交互延迟：点击分类 → 计数文案变化 + 下一帧 */
const interaction = await perfPage.evaluate(async () => {
  const before = document.querySelector('#result-count').textContent;
  const target = [...document.querySelectorAll('.filter-button')].find((b) => b.dataset.category !== 'all' && b.getAttribute('aria-pressed') === 'false');
  const start = performance.now();
  target.click();
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const paintDone = performance.now() - start;
  await new Promise((resolve) => setTimeout(resolve, 400));
  const after = document.querySelector('#result-count').textContent;
  const rowsNow = [...document.querySelectorAll('details[data-resource]:not([hidden])')].length;
  return { category: target.dataset.category, before, after, paintDone: Math.round(paintDone), visibleRows: rowsNow };
});
const eventsAfter = await perfPage.evaluate(() => window.__perf.events.slice(-4));
report.sections.interaction = { ...interaction, eventTiming: eventsAfter };
await perfPage.locator('#reset-search').click().catch(() => {});
await perfPage.waitForTimeout(300);

/* --------------------------------------------------- 6. 边界状态 */
const states = {};
// 6a 筛选无结果
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(base + '/', { waitUntil: 'load' });
await addHelpers(page);
await page.fill('#search', '没有这个资源xyz');
await page.waitForTimeout(450);
states.noResult = await page.evaluate(() => ({
  count: document.querySelector('#result-count').textContent,
  emptyVisible: !document.querySelector('#empty-state').hidden && getComputedStyle(document.querySelector('#empty-state')).display !== 'none',
  visibleRows: [...document.querySelectorAll('details[data-resource]')].filter((d) => !d.hidden).length,
  stripHidden: document.querySelector('[data-featured-strip]')?.hidden,
  emptyHeading: document.querySelector('#empty-state h3')?.innerText,
  resetVisible: !!document.querySelector('#empty-reset')?.offsetParent,
  remainingTabStops: document.querySelectorAll('a[href],button,summary,input,select').length,
}));
await page.screenshot({ path: join(outDir, 'state-no-result.png'), fullPage: false });

// 6b 展开面板（键盘 Enter）
await page.fill('#search', '');
await page.waitForTimeout(400);
const firstSummary = page.locator('details[data-resource]:not([hidden]) > summary').first();
await firstSummary.focus();
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
states.expanded = await page.evaluate(() => {
  const row = document.querySelector('details[data-resource]:not([hidden])');
  const panel = row.querySelector('.ledger-panel');
  const rect = panel?.getBoundingClientRect();
  return {
    open: row.open, ariaExpanded: row.querySelector('summary')?.getAttribute('aria-expanded'),
    panelHeight: rect ? Math.round(rect.height) : 0,
    facts: [...row.querySelectorAll('.ledger-panel dt')].map((d) => d.innerText.trim()),
    actions: [...row.querySelectorAll('.ledger-panel__actions a')].map((a) => ({ text: a.innerText.trim().slice(0, 20), href: a.getAttribute('href'), outbound: a.dataset.outbound ?? null, target: a.getAttribute('target'), rel: a.getAttribute('rel') })),
    overflowX: document.documentElement.scrollWidth > innerWidth + 1,
    tabbableInside: row.querySelectorAll('a[href],button,summary').length,
  };
});
await page.screenshot({ path: join(outDir, 'state-expanded.png'), fullPage: false });

// 6c 超长文本（注入，合成数据）
await page.goto(base + '/', { waitUntil: 'load' });
await addHelpers(page);
await page.evaluate(() => {
  const row = document.querySelector('details[data-resource]:not([hidden])');
  row.querySelector('h3 a').textContent = '这是一个用于验收换行行为的超长资源名称'.repeat(6);
  row.querySelector('.ledger-row__summary-text').textContent = '超长摘要'.repeat(60);
  const strip = document.querySelector('[data-featured-strip]');
  if (strip) strip.querySelector('strong').textContent = '精选超长标题'.repeat(8);
});
await page.waitForTimeout(300);
states.longText = {};
for (const width of [375, 768, 1440]) {
  await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
  await page.waitForTimeout(250);
  states.longText[width] = await page.evaluate(() => {
    const row = document.querySelector('details[data-resource]:not([hidden])');
    const summary = row.querySelector('summary');
    const cells = [...summary.children].map((c) => { const r = c.getBoundingClientRect(); return { cls: c.className, w: Math.round(r.width), right: Math.round(r.right) }; });
    return {
      docScrollWidth: document.documentElement.scrollWidth, innerWidth,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      rowHeight: Math.round(summary.getBoundingClientRect().height),
      cells,
      clipped: cells.filter((c) => c.right > innerWidth + 1).length,
    };
  });
  await page.screenshot({ path: join(outDir, `state-longtext-${width}.png`), fullPage: false });
}

// 6d 无 JS
const noJsContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
const noJsPage = await noJsContext.newPage();
await noJsPage.goto(base + '/', { waitUntil: 'load' });
states.noJs = await noJsPage.evaluate(() => ({
  rows: document.querySelectorAll('details[data-resource]').length,
  visibleRows: [...document.querySelectorAll('details[data-resource]')].filter((d) => !d.hidden).length,
  formAction: document.querySelector('#resource-search')?.getAttribute('action'),
  formMethod: document.querySelector('#resource-search')?.getAttribute('method'),
  noscriptVisible: !!document.querySelector('.ledger-noscript') && getComputedStyle(document.querySelector('.ledger-noscript')).display !== 'none',
  noscriptText: document.querySelector('.ledger-noscript')?.innerText,
  countText: document.querySelector('#result-count')?.textContent,
  detailsClickable: getComputedStyle(document.querySelector('details[data-resource] > summary')).cursor,
  emptyStateHiddenAttr: document.querySelector('#empty-state')?.hidden,
}));
await noJsPage.screenshot({ path: join(outDir, 'state-nojs.png'), fullPage: false });
// 无 JS 提交搜索：验证 GET 到 /#catalog，并检查是否有任何服务端过滤
await noJsPage.fill('#search', 'Python');
await Promise.all([noJsPage.waitForNavigation({ waitUntil: 'load' }).catch(() => null), noJsPage.press('#search', 'Enter')]);
states.noJs.afterSubmit = { url: noJsPage.url(), visibleRows: await noJsPage.evaluate(() => [...document.querySelectorAll('details[data-resource]')].filter((d) => !d.hidden).length), countText: await noJsPage.evaluate(() => document.querySelector('#result-count')?.textContent) };
await noJsContext.close();

/* --------------------------------------------------- 7. 动效 + reduced-motion */
const motionNormal = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const motionPage = await motionNormal.newPage();
await motionPage.addInitScript(() => {
  window.__samples = [];
  const sample = () => {
    const rows = [...document.querySelectorAll('details[data-resource]')];
    window.__samples.push({ t: Math.round(performance.now()), anims: document.getAnimations().length, visible: rows.filter((r) => Number(getComputedStyle(r).opacity) > 0.5).length });
    if (window.__samples.length < 40) requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
});
await motionPage.goto(base + '/', { waitUntil: 'load' });
await motionPage.waitForTimeout(700);
const motionData = await motionPage.evaluate(() => window.__samples);
report.sections.motion = {
  normal: {
    peakAnimations: Math.max(...motionData.map((s) => s.anims)),
    samples: motionData.filter((s) => s.t <= 700).map((s) => `${s.t}ms:${s.anims}a/${s.visible}r`),
  },
};
await motionNormal.close();

const reducedContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const reducedPage = await reducedContext.newPage();
await reducedPage.goto(base + '/', { waitUntil: 'load' });
await reducedPage.waitForTimeout(300);
const reducedAtLoad = await reducedPage.evaluate(() => document.getAnimations().length);
await reducedPage.locator('details[data-resource]:not([hidden]) > summary').first().click();
await reducedPage.waitForTimeout(120);
const reducedAfterOpen = await reducedPage.evaluate(() => ({ anims: document.getAnimations().length, open: document.querySelector('details[data-resource]:not([hidden])').open }));
await reducedPage.locator('.filter-button').nth(1).click();
await reducedPage.waitForTimeout(150);
const reducedAfterFilter = await reducedPage.evaluate(() => ({ anims: document.getAnimations().length, count: document.querySelector('#result-count').textContent }));
await reducedPage.screenshot({ path: join(outDir, 'reduced-motion.png'), fullPage: false });
report.sections.motion.reduced = { atLoad: reducedAtLoad, afterOpen: reducedAfterOpen, afterFilter: reducedAfterFilter };
await reducedContext.close();

/* --------------------------------------------------- 8. data 钩子 / SEO 契约 */
const hooks = await page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const list = ['#search', '#catalog', '#portal-kind', '#portal-platform', '#result-count', '#reset-search', '#empty-state', '#empty-reset'];
  const attrs = ['data-category', 'data-kind', 'data-platforms', 'data-search'];
  const firstRow = q('details[data-resource]') ?? q('[data-resource]');
  return {
    ids: Object.fromEntries(list.map((s) => [s, Boolean(q(s))])),
    filterButtons: document.querySelectorAll('.filter-button').length,
    resourceCount: document.querySelectorAll('[data-resource]').length,
    detailsRows: document.querySelectorAll('details[data-resource]').length,
    rowAttrs: firstRow ? Object.fromEntries(attrs.map((a) => [a, firstRow.hasAttribute(a) || firstRow.getAttribute(a) !== null])) : null,
    outbound: document.querySelectorAll('[data-outbound]').length,
    outboundSample: [...document.querySelectorAll('[data-outbound]')].slice(0, 3).map((a) => ({ id: a.dataset.outbound, href: a.href, rel: a.rel, target: a.target })),
    searchRole: q('#resource-search')?.getAttribute('role'),
    searchAction: q('#resource-search')?.getAttribute('action'),
    countRole: q('#result-count')?.getAttribute('role'),
    emptyResetType: q('#empty-reset')?.getAttribute('type'),
    noscript: Boolean(q('.ledger-noscript')),
  };
});
report.sections.contract = hooks;
report.sections.pageErrors = pageErrors;
report.sections.desktop = await page.evaluate(() => ({ pageHeight: document.documentElement.scrollHeight, firstRowTop: Math.round(document.querySelector('details[data-resource]:not([hidden])')?.getBoundingClientRect().top ?? -1) }));

report.states = states;

/* --------------------------------------------------- 9. 首页 12 项之外的规模（0 项实例） */
if (process.env.EMPTY_BASE) {
  const emptyPage = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ep = await emptyPage.newPage();
  const emptyErrors = [];
  ep.on('pageerror', (e) => emptyErrors.push(e.message));
  await ep.goto(process.env.EMPTY_BASE + '/', { waitUntil: 'load' });
  await ep.waitForTimeout(400);
  report.sections.emptyInstance = await ep.evaluate(() => ({
    rows: document.querySelectorAll('details[data-resource]').length,
    emptyStateVisible: (() => { const el = document.querySelector('#empty-state'); if (!el) return false; const s = getComputedStyle(el); return !el.hidden && s.display !== 'none'; })(),
    emptyHeading: document.querySelector('#empty-state h3')?.innerText,
    thead: Boolean(document.querySelector('.ledger-thead')),
    theadVisible: (() => { const el = document.querySelector('.ledger-thead'); return el ? getComputedStyle(el).display !== 'none' : false; })(),
    railButtons: [...document.querySelectorAll('.filter-button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
    countText: document.querySelector('#result-count')?.textContent,
    stripPresent: Boolean(document.querySelector('[data-featured-strip]')),
    featuredBadge: Boolean(document.querySelector('.ledger-badge')),
    pageHeight: document.documentElement.scrollHeight,
    jsonLdTypes: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent).map?.((x) => x['@type']) ?? null),
    h1: [...document.querySelectorAll('h1')].map((h) => h.innerText.trim()),
  }));
  report.sections.emptyInstance.errors = emptyErrors;
  await ep.screenshot({ path: join(outDir, 'state-empty-instance-1440.png'), fullPage: true });
  await emptyPage.close();
}

/* --------------------------------------------------- 10. 1–5 项（小规模）实例 */
if (process.env.SMALL_BASE) {
  const smallCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const sp = await smallCtx.newPage();
  await sp.goto(process.env.SMALL_BASE + '/', { waitUntil: 'load' });
  await sp.waitForTimeout(400);
  report.sections.smallInstance = await sp.evaluate(() => ({
    rows: document.querySelectorAll('details[data-resource]').length,
    visibleRows: [...document.querySelectorAll('details[data-resource]')].filter((d) => !d.hidden).length,
    stripPresent: Boolean(document.querySelector('[data-featured-strip]')),
    badge: document.querySelector('.ledger-badge')?.innerText ?? null,
    railButtons: [...document.querySelectorAll('.filter-button')].map((b) => b.innerText.replace(/\s+/g, ' ').trim()),
    countText: document.querySelector('#result-count')?.textContent,
    pageHeight: document.documentElement.scrollHeight,
  }));
  await sp.screenshot({ path: join(outDir, 'state-small-instance-1440.png'), fullPage: true });
  await smallCtx.close();
}

writeFileSync(join(outDir, 'reality-check.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({
  contrastFailures: report.sections.contrast.length,
  contrastTop: report.sections.contrast.slice(0, 12),
  tabStops: report.sections.tabOrder.stops,
  focusFailures: report.sections.tabOrder.focusFailures.length,
  lowRing: report.sections.tabOrder.lowRingContrast.length,
  roleCounts: report.sections.ax.roleCounts,
  breakpoints: Object.fromEntries(Object.entries(report.sections.breakpoints).map(([w, d]) => [w, { overflow: d.horizontalOverflow, offenders: d.offenderCount, below44: d.below44, below24: d.below24, visibleRows: d.visibleRowsInViewport, pageHeight: d.pageHeight }])),
  performance: { lcp: report.sections.performance.lcp, cls: report.sections.performance.cls, ttfb: report.sections.performance.ttfb, jsBytes: report.sections.performance.jsBytes, cssBytes: report.sections.performance.cssBytes, longTaskMax: report.sections.performance.longTaskMax },
  interaction: report.sections.interaction,
  motion: report.sections.motion,
}, null, 2));

await browser.close();
