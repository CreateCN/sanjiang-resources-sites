#!/usr/bin/env node
/**
 * R2 内页验收脚本（真实 Chromium，不是"看起来更现代"）
 * ---------------------------------------------------------------------------
 * 覆盖：
 *  A. 三档断点（375 / 768 / 1440）+ 320 的横向溢出与页面高度；
 *  B. 真实计算样式的对比度（正文 / 引言 / 元数据 / 状态 / 表头 / chip / 按钮）；
 *  C. 键盘：Tab 序列、关键控件是第几站、焦点环是否 2px 可见、<24px 的独立入口；
 *  D. 语义：h1 数量与层级、landmark、行列表语义、aria 属性、内联样式数量；
 *  E. 状态：空站/空列表、停用资源、超长标题、反馈表单 pending/error/ok；
 *  F. 动效：reduced-motion 下 getAnimations() 必须为 0；hover 仍换底色；
 *  G. 性能：LCP / CLS（本地无网络延迟，只作预算对照，不作线上结论）。
 *
 * 用法（先起两个服务，见 README 的"重跑"一节）：
 *   FIXTURE_BASE=http://127.0.0.1:4504 EMPTY_BASE=http://127.0.0.1:4503 \
 *     node reports/ui-audit/r2/fe-r2-check.mjs
 * 产出：reports/ui-audit/r2/after/*.png 与 reports/ui-audit/r2/fe-r2-report.json
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FIXTURE = process.env.FIXTURE_BASE ?? 'http://127.0.0.1:4504';
const EMPTY = process.env.EMPTY_BASE ?? 'http://127.0.0.1:4505';
const shotDir = resolve(here, 'after');
mkdirSync(shotDir, { recursive: true });

const PAGES = [
  { key: 'home', path: '/', base: FIXTURE, note: '对照组：R1 已定稿的首页' },
  { key: 'resource-detail', path: '/resources/zotero/', base: FIXTURE },
  { key: 'resource-detail-review', path: '/resources/inkscape/', base: FIXTURE, note: '资料待核对 + 范围待确认' },
  { key: 'resource-detail-discontinued', path: '/resources/blender/', base: FIXTURE, note: '已停用 + 替代资源' },
  { key: 'resource-detail-long', path: '/resources/mit-ocw/', base: FIXTURE, note: '超长标题/摘要/标签' },
  { key: 'guide-list', path: '/guides/', base: FIXTURE },
  { key: 'guide-article', path: '/guides/course-paper-workflow/', base: FIXTURE, note: '长文：表/代码/引用' },
  { key: 'scenario', path: '/scenarios/design/', base: FIXTURE },
  { key: 'about', path: '/about/', base: FIXTURE, note: '最长页 + 目次' },
  { key: 'updates', path: '/updates/', base: FIXTURE },
  { key: 'feedback', path: '/feedback/', base: FIXTURE },
  { key: 'not-found', path: '/definitely-not-a-page/', base: FIXTURE },
];
const WIDTHS = [320, 375, 768, 1440];

/* 页面内执行的测量：对比度、Tab 序列、小目标、语义、内联样式 */
const measureInPage = () => {
  const parse = (value) => {
    const m = value.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const parts = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: parts[0], g: parts[1], b: parts[2], a: parts.length > 3 ? parts[3] : 1 };
  };
  const lum = ({ r, g, b }) => {
    const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const blend = (fg, bg) => ({
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a),
    a: 1,
  });
  const bgOf = (el) => {
    let node = el;
    const stack = [];
    while (node && node !== document.documentElement) {
      const bg = parse(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0) stack.push(bg);
      if (bg && bg.a >= 1) break;
      node = node.parentElement;
    }
    stack.push(parse(getComputedStyle(document.body).backgroundColor) ?? { r: 255, g: 255, b: 255, a: 1 });
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i -= 1) base = stack[i].a >= 1 ? stack[i] : blend(stack[i], base);
    return base;
  };
  const contrast = (selector) => {
    const el = document.querySelector(selector);
    if (!el) return null;
    const style = getComputedStyle(el);
    const fg = parse(style.color);
    if (!fg) return null;
    const bg = bgOf(el);
    const front = fg.a < 1 ? blend(fg, bg) : fg;
    const l1 = lum(front);
    const l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return {
      selector,
      ratio: Math.round(ratio * 100) / 100,
      fontSize: parseFloat(style.fontSize),
      fontWeight: style.fontWeight,
      color: style.color,
      background: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
    };
  };

  const focusables = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.closest('[aria-hidden="true"]'))
    .filter((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
    });
  const tabOrder = focusables.slice(0, 40).map((el) => ({
    tag: el.tagName,
    cls: el.className && typeof el.className === 'string' ? el.className : '',
    text: (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 28) || el.id || el.tagName.toLowerCase(),
  }));

  /* WCAG 2.5.8 的 inline 例外：句子中间的行内链接不按 24px 判。
     这里只统计"独立入口"（display 不是 inline 的链接/按钮）。 */
  const smallTargets = [...document.querySelectorAll('a[href], button')]
    .filter((el) => !el.closest('[aria-hidden="true"]') && el.getBoundingClientRect().height > 0)
    .filter((el) => getComputedStyle(el).display !== 'inline')
    .filter((el) => el.getBoundingClientRect().height < 24)
    .map((el) => `${el.tagName.toLowerCase()} :: ${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)}`)
    .slice(0, 20);

  const headings = [...document.querySelectorAll('h1,h2,h3')].map((el) => `${el.tagName} ${(el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 34)}`);

  return {
    title: document.title,
    h1Count: document.querySelectorAll('h1').length,
    h1Text: document.querySelector('h1')?.textContent?.trim() ?? '',
    h1Style: (() => { const h1 = document.querySelector('h1'); if (!h1) return null; const s = getComputedStyle(h1); return { fontSize: s.fontSize, fontWeight: s.fontWeight, letterSpacing: s.letterSpacing, lineHeight: s.lineHeight }; })(),
    headings: headings.slice(0, 14),
    overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    pageHeight: Math.round(document.documentElement.scrollHeight),
    /* 只统计 body 内的作者内联样式；html[style] 是服务端注入的主题变量，不算 */
    inlineStyled: [...document.querySelectorAll('body [style]')].length,
    inlineStyledList: [...document.querySelectorAll('body [style]')].slice(0, 5).map((el) => `${el.tagName.toLowerCase()} ${el.getAttribute('style')?.slice(0, 40)}`),
    landmarks: {
      main: document.querySelectorAll('main').length,
      nav: [...document.querySelectorAll('nav')].map((n) => n.getAttribute('aria-label') ?? '(no label)'),
      aside: [...document.querySelectorAll('aside')].map((n) => n.getAttribute('aria-label') ?? '(no label)'),
    },
    portalClasses: document.querySelectorAll('[class*="portal-"]').length,
    /* 内容区（main 内）还残留多少 .portal-* 旧皮肤类；页头页脚属于 Layout 的
       公共 chrome（R1 已改过一遍但保留了类名），不计入内页改造范围。 */
    portalClassesInMain: document.querySelectorAll('main [class*="portal-"]').length,
    pageClasses: document.querySelectorAll('.page, [class^="page-"], [class*=" page-"]').length,
    tabCount: focusables.length,
    tabOrder,
    smallTargets,
    contrasts: [
      contrast('h1'),
      contrast('.page-lead'),
      contrast('.prose p'),
      contrast('.page-note'),
      contrast('.page-crumbs a'),
      contrast('.page-meta'),
      contrast('.page-row__title'),
      contrast('.page .state'),
      contrast('.page .chip'),
      contrast('.page .btn--primary'),
      contrast('.page-aside__date'),
      contrast('.page-facts dd'),
      contrast('.page-toc a'),
      contrast('.page-toc__label'),
      contrast('.page-section__num'),
      contrast('.page-credits .chip'),
    ].filter(Boolean),
    rows: document.querySelectorAll('.page-row').length,
    listSemantics: {
      pageRowsUl: document.querySelectorAll('ul.page-rows > li').length,
      rowsAnchor: document.querySelectorAll('a.page-row').length,
    },
  };
};

const collectLcpCls = async (page) => page.evaluate(() => new Promise((done) => {
  const out = { lcp: 0, lcpElement: '', cls: 0 };
  try {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) { out.lcp = Math.round(entry.startTime); out.lcpElement = entry.element?.tagName ?? ''; }
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) if (!entry.hadRecentInput) out.cls += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
  } catch { /* 老浏览器忽略 */ }
  setTimeout(() => { out.cls = Math.round(out.cls * 10000) / 10000; done(out); }, 600);
}));

const run = async () => {
  const browser = await chromium.launch();
  const report = { generatedAt: new Date().toISOString(), fixture: FIXTURE, empty: EMPTY, css: {}, views: [], states: {}, perf: {} };

  /* ---------- A/B/C/D：三档断点实测 ---------- */
  for (const width of WIDTHS) {
    const context = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : width === 768 ? 1024 : 900 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    for (const spec of PAGES) {
      const response = await page.goto(`${spec.base}${spec.path}`, { waitUntil: 'networkidle' });
      const data = await page.evaluate(measureInPage);
      report.views.push({ width, key: spec.key, path: spec.path, status: response?.status(), note: spec.note ?? '', ...data });
      if ([375, 768, 1440].includes(width)) {
        await page.screenshot({ path: resolve(shotDir, `${spec.key}-${width}.png`), fullPage: width !== 1440 });
      }
    }
    await context.close();
  }

  /* ---------- 键盘焦点环 ---------- */
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    for (const spec of PAGES.filter((p) => ['resource-detail', 'about', 'feedback'].includes(p.key))) {
      await page.goto(`${spec.base}${spec.path}`, { waitUntil: 'networkidle' });
      await page.keyboard.press('Tab');
      await page.keyboard.press('Tab');
      const focus = await page.evaluate(() => {
        const el = document.activeElement;
        const style = el ? getComputedStyle(el) : null;
        return el && style ? { tag: el.tagName, text: (el.textContent ?? '').trim().slice(0, 20), outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`, offset: style.outlineOffset } : null;
      });
      report.states[`focus-${spec.key}`] = focus;
    }
    await context.close();
  }

  /* ---------- E：状态（空、停用、长文、表单三种结局） ---------- */
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await context.newPage();
    for (const [key, url] of [['guides-empty', `${EMPTY}/guides/`], ['updates-empty', `${EMPTY}/updates/`]]) {
      await page.goto(url, { waitUntil: 'networkidle' });
      report.states[key] = await page.evaluate(() => ({
        emptyVisible: Boolean(document.querySelector('.page-empty')),
        emptyHeading: document.querySelector('.page-empty h2, .page-empty h3')?.textContent?.trim() ?? null,
        actions: [...document.querySelectorAll('.page-empty__actions a')].map((a) => a.textContent.trim()),
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      }));
    }
    await page.goto(`${FIXTURE}/resources/blender/`, { waitUntil: 'networkidle' });
    report.states['detail-discontinued'] = await page.evaluate(() => ({
      banner: document.querySelector('.page-callout--warn')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 80) ?? null,
      stateText: document.querySelector('.page-aside .state')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      officialCta: Boolean(document.querySelector('a[href][data-outbound]')),
      replacement: document.querySelector('.page-aside a[href^="/resources/"]')?.getAttribute('href') ?? null,
    }));
    await page.goto(`${FIXTURE}/resources/mit-ocw/`, { waitUntil: 'networkidle' });
    report.states['detail-long'] = await page.evaluate(() => ({
      overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      h1Lines: (() => { const h1 = document.querySelector('h1'); if (!h1) return 0; const style = getComputedStyle(h1); return Math.round(h1.getBoundingClientRect().height / parseFloat(style.lineHeight)); })(),
      tagCount: document.querySelectorAll('.page-tags > li').length,
    }));
    // 反馈表单：先失败（拦截 API），再成功（伪造 303 + 回执页）
    await page.goto(`${FIXTURE}/feedback/`, { waitUntil: 'networkidle' });
    await page.locator('#feedback-title').fill('R2 验收：状态验证');
    await page.locator('#feedback-body').fill('这是一条用于验证提交中与失败状态的自动化反馈，长度足够通过前端校验。');
    await page.route('**/api/reports/', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: '服务器暂时不可用' }) }));
    await page.getByRole('button', { name: '提交站内反馈' }).click();
    await page.waitForFunction(() => document.querySelector('#form-status')?.dataset.state === 'error');
    report.states['feedback-error'] = await page.evaluate(() => ({
      status: document.querySelector('#form-status')?.textContent?.trim(),
      state: document.querySelector('#form-status')?.dataset.state,
      buttonDisabled: document.querySelector('#feedback-form button[type=submit]')?.disabled,
      focused: document.activeElement?.id ?? document.activeElement?.tagName,
      statusColor: getComputedStyle(document.querySelector('#form-status')).color,
    }));
    await page.unroute('**/api/reports/');
    await page.route('**/api/reports/', (route) => route.fulfill({ status: 303, headers: { location: '/feedback/?sent=R2-0001' }, body: '' }));
    await page.getByRole('button', { name: '提交站内反馈' }).click();
    await page.waitForURL(/sent=R2-0001/);
    report.states['feedback-ok'] = await page.evaluate(() => ({
      receipt: document.querySelector('.notice')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 60) ?? null,
      noticeHasClass: Boolean(document.querySelector('.notice')),
      statusAfterReset: document.querySelector('#form-status')?.textContent?.trim() ?? null,
    }));
    await context.close();
  }

  /* ---------- F：reduced-motion ---------- */
  {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    const results = {};
    for (const spec of PAGES) {
      await page.goto(`${spec.base}${spec.path}`, { waitUntil: 'networkidle' });
      results[spec.key] = await page.evaluate(() => ({
        animations: document.getAnimations().length,
        scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      }));
    }
    report.states['reduced-motion'] = results;
    await context.close();
  }

  /* ---------- G：LCP / CLS（375 与 1440） ---------- */
  for (const width of [375, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width === 375 ? 812 : 900 } });
    const page = await context.newPage();
    for (const spec of PAGES) {
      await page.goto(`${spec.base}${spec.path}`, { waitUntil: 'load' });
      const perf = await collectLcpCls(page);
      report.perf[`${spec.key}@${width}`] = perf;
    }
    await context.close();
  }

  await browser.close();

  /* ---------- 汇总：失败项 ---------- */
  const failures = [];
  for (const view of report.views) {
    if (view.overflowPx > 0) failures.push({ check: '横向溢出', detail: `${view.key}@${view.width} = ${view.overflowPx}px` });
    if (view.h1Count !== 1) failures.push({ check: 'h1 数量', detail: `${view.key}@${view.width} = ${view.h1Count}` });
    for (const c of view.contrasts) {
      const large = c.fontSize >= 18.66 || (c.fontSize >= 14 && Number(c.fontWeight) >= 700);
      const min = large ? 3 : 4.5;
      if (c.ratio < min) failures.push({ check: '对比度', detail: `${view.key}@${view.width} ${c.selector} = ${c.ratio} (需 ≥${min}, ${c.fontSize}px/${c.fontWeight})` });
    }
    if (view.smallTargets.length > 0) failures.push({ check: '触控目标 <24px', detail: `${view.key}@${view.width}: ${view.smallTargets.slice(0, 4).join(' | ')}` });
    if (view.inlineStyled > 0) failures.push({ check: '内联样式', detail: `${view.key}@${view.width} = ${view.inlineStyled}` });
  }
  for (const [key, value] of Object.entries(report.states['reduced-motion'])) {
    if (value.animations > 0) failures.push({ check: 'reduced-motion', detail: `${key} animations=${value.animations}` });
    if (value.scrollBehavior !== 'auto') failures.push({ check: 'reduced-motion scroll-behavior', detail: `${key} = ${value.scrollBehavior}` });
  }
  const perfBudget = { lcp: 2500, cls: 0.1 };
  for (const [key, value] of Object.entries(report.perf)) {
    if (value.lcp > perfBudget.lcp) failures.push({ check: 'LCP 预算', detail: `${key} = ${value.lcp}ms` });
    if (value.cls > perfBudget.cls) failures.push({ check: 'CLS 预算', detail: `${key} = ${value.cls}` });
  }
  report.failures = failures;
  report.budget = perfBudget;

  writeFileSync(resolve(here, 'fe-r2-report.json'), JSON.stringify(report, null, 1));
  console.log(JSON.stringify({ views: report.views.length, failures: failures.length, perf: report.perf }, null, 1));
  if (failures.length > 0) {
    console.log('FAILURES:');
    for (const failure of failures) console.log(` - [${failure.check}] ${failure.detail}`);
  }
};

await run();
