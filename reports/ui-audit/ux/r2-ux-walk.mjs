/**
 * R2 UX 走查脚本：按真实用户任务逐页取证。
 *
 * 前置：
 *   1) 构建产物已就绪（dist/ 比 src/ 新），或本地 `npm run build` 后 `npm start`。
 *   2) 需要一个**含指南与公告**的实例，否则 /guides/[slug]/ 与 /updates/ 列表态无法走查：
 *        DATABASE_PATH=./.ux-tmp/data/site.sqlite PORT=4398 node ./dist/server/entry.mjs
 *
 * 运行：
 *   node reports/ui-audit/ux/r2-ux-walk.mjs                 # 默认 http://127.0.0.1:4398
 *   UX_BASE_URL=http://127.0.0.1:4399 node reports/ui-audit/ux/r2-ux-walk.mjs
 *
 * 输出：reports/ui-audit/ux/r2-ux-walk.json
 */
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const base = process.env.UX_BASE_URL ?? 'http://127.0.0.1:4398';
const out = join(here, 'r2-ux-walk.json');

const PAGES = [
  { id: 'resource-detail', path: '/resources/zotero/', task: '从目录判断这条资源能不能用，然后去官方页面' },
  { id: 'guide-list', path: '/guides/', task: '从指南列表挑一篇能解决当前作业的文章' },
  { id: 'guide-article', path: '/guides/course-paper-workflow/', task: '照着文章把资料准备流程走完' },
  { id: 'scenario', path: '/scenarios/design/', task: '按场景找工具，比对费用与核验状态' },
  { id: 'about', path: '/about/', task: '确认核验状态、版权与反馈承诺的含义（含 /about/#credits 深链）' },
  { id: 'updates', path: '/updates/', task: '确认自己报的问题是否被处理' },
  { id: 'feedback', path: '/feedback/', task: '报告一条链接失效的反馈' },
  { id: 'not-found', path: '/definitely-not-a-page/', task: '点进坏链接后回到有效内容' },
];

const VIEWPORTS = [
  { id: '375', width: 375, height: 812 },
  { id: '768', width: 768, height: 1024 },
  { id: '1440', width: 1440, height: 900 },
];

/** 页面内取证：不依赖测试库的辅助函数，全部在浏览器上下文里跑。 */
const probe = () => {
  const isVisible = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
  };
  const label = (el) => {
    const text = (el.innerText || el.getAttribute('aria-label') || el.value || el.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
    return `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).filter(Boolean).slice(0, 2).join('.') : ''} :: ${text.slice(0, 48)}`;
  };
  const parse = (color) => {
    const match = color.match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(',').map((value) => parseFloat(value));
    return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
  };
  const luminance = ({ r, g, b }) => {
    const channel = (value) => {
      const v = value / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  };
  const blend = (top, bottom) => ({
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  });
  const effectiveBackground = (el) => {
    let node = el;
    let stack = [];
    while (node && node !== document.documentElement) {
      const bg = parse(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0) stack.push(bg);
      if (bg && bg.a === 1) break;
      node = node.parentElement;
    }
    let result = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i -= 1) result = blend(stack[i], result);
    return result;
  };
  const contrast = (el) => {
    const fg = parse(getComputedStyle(el).color);
    if (!fg) return null;
    const bg = effectiveBackground(el);
    const fgOnBg = fg.a < 1 ? blend(fg, bg) : fg;
    const l1 = luminance(fgOnBg);
    const l2 = luminance(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    return { ratio: Math.round(ratio * 100) / 100, fg: getComputedStyle(el).color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, fontSize: parseFloat(getComputedStyle(el).fontSize), fontWeight: getComputedStyle(el).fontWeight };
  };
  const tabbables = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
    .filter((el) => el.tabIndex >= 0 && isVisible(el) && !el.disabled && !el.closest('[aria-hidden="true"]'));
  const outline = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].filter(isVisible).map((el) => `${el.tagName} ${el.innerText.replace(/\s+/g, ' ').trim().slice(0, 40)}`);
  const prose = document.querySelector('.prose-section p, .markdown-body p, .page-lead');
  let proseMetrics = null;
  if (prose) {
    const style = getComputedStyle(prose);
    const width = prose.getBoundingClientRect().width;
    proseMetrics = { element: label(prose), widthPx: Math.round(width), fontSizePx: parseFloat(style.fontSize), lineHeight: style.lineHeight, approxCharsPerLine: Math.round(width / parseFloat(style.fontSize)) };
  }
  const smallTargets = tabbables.filter((el) => { const rect = el.getBoundingClientRect(); return rect.height > 0 && rect.height < 24; }).map(label);
  const inlineStyled = [...document.querySelectorAll('[style]')].filter((el) => !el.closest('[aria-hidden="true"]')).length;
  const catalogLinks = [...document.querySelectorAll('a[href*="#catalog"]')].length;
  const externalNoRel = [...document.querySelectorAll('a[target="_blank"]')].filter((el) => !/(noopener|noreferrer)/.test(el.getAttribute('rel') ?? '')).length;
  return {
    title: document.title,
    lang: document.documentElement.lang,
    overflowPx: document.documentElement.scrollWidth - window.innerWidth,
    pageHeight: Math.round(document.documentElement.scrollHeight),
    h1Count: document.querySelectorAll('h1').length,
    h1Text: document.querySelector('h1')?.innerText.trim() ?? null,
    headingOutline: outline,
    headingSkips: outline.reduce((acc, entry, index) => {
      if (index === 0) return acc;
      const prev = Number(outline[index - 1].slice(1));
      const current = Number(entry.slice(1));
      if (current - prev > 1) acc.push(`${outline[index - 1]} → ${entry}`);
      return acc;
    }, []),
    landmarks: {
      main: document.querySelectorAll('main').length,
      nav: [...document.querySelectorAll('nav')].map((el) => el.getAttribute('aria-label') ?? '(无 aria-label)'),
      aside: [...document.querySelectorAll('aside')].map((el) => `${el.className} / ${el.getAttribute('aria-label') ?? '(无 aria-label)'}`),
      sections: document.querySelectorAll('section').length,
    },
    tabCount: tabbables.length,
    tabOrder: tabbables.map(label),
    prose: proseMetrics,
    inlineStyledElements: inlineStyled,
    catalogAnchorLinks: catalogLinks,
    externalLinksMissingRel: externalNoRel,
    smallTargets,
    repeats: (() => {
      const text = (document.querySelector('#main')?.innerText ?? '').replace(/\s+/g, ' ');
      const counts = new Map();
      for (const name of ['Zotero', 'LibreOffice', 'GIMP', 'VLC']) {
        const hits = text.split(name).length - 1;
        if (hits > 1) counts.set(name, hits);
      }
      return [...counts.entries()];
    })(),
  };
};

const run = async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH ?? (process.env.CI ? undefined : '/usr/bin/google-chrome'),
    headless: true,
    args: ['--no-sandbox'],
  });
  const report = { generatedAt: new Date().toISOString(), base, pages: [] };

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    for (const entry of PAGES) {
      const response = await page.goto(`${base}${entry.path}`, { waitUntil: 'networkidle' });
      const data = await page.evaluate(probe);

      // 焦点可见性：Tab 到第一个内联交互元素后读 outline。
      await page.keyboard.press('Tab');
      const firstFocus = await page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const style = getComputedStyle(el);
        return { tag: el.tagName, text: (el.innerText || el.getAttribute('aria-label') || '').slice(0, 40), outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`, outlineOffset: style.outlineOffset, boxShadow: style.boxShadow.slice(0, 60) };
      });

      // 关键控件在 Tab 序列里的位置（每页不同目标）。
      const targets = {
        'resource-detail': '.detail-aside a.portal-button',
        'guide-list': '.guide-row',
        'guide-article': '.guide-actions .portal-button',
        'scenario': '.related-link',
        'about': '.portal-button',
        'updates': '.update-item .text-link',
        'feedback': '#feedback-title',
        'not-found': '.empty-page .portal-button',
      };
      const targetSelector = targets[entry.id];
      const targetDirect = await page.evaluate((selector) => {
        const all = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
          .filter((el) => el.tabIndex >= 0 && el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden');
        const index = all.findIndex((el) => el.matches(selector));
        return { index: index === -1 ? null : index + 1, text: index === -1 ? null : (all[index].innerText || all[index].id || '').replace(/\s+/g, ' ').trim().slice(0, 40) };
      }, targetSelector ?? 'body');

      // 关键文本对比度
      const contrastTargets = ['.page-lead', '.prose-section p', '.markdown-body p', '.muted', '.form-help', '.update-item time', '.detail-tags span', '.scenario-link strong', '.freshness-warning', '.image-flag', '.checkbox small'];
      const contrasts = await page.evaluate((selectors) => {
        const parse = (color) => { const m = color.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
        const lum = ({ r, g, b }) => { const c = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b); };
        const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
        const bgOf = (el) => { let n = el; const stack = []; while (n && n !== document.documentElement) { const bg = parse(getComputedStyle(n).backgroundColor); if (bg && bg.a > 0) stack.push(bg); if (bg && bg.a === 1) break; n = n.parentElement; } let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = stack.length - 1; i >= 0; i -= 1) base = blend(stack[i], base); return base; };
        return selectors.flatMap((selector) => {
          const el = document.querySelector(selector);
          if (!el) return [];
          const style = getComputedStyle(el);
          const fg = parse(style.color);
          const bg = bgOf(el);
          const on = fg.a < 1 ? blend(fg, bg) : fg;
          const l1 = lum(on); const l2 = lum(bg);
          const ratio = Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100;
          return [{ selector, ratio, fontSize: parseFloat(style.fontSize), fontWeight: style.fontWeight, fg: style.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})` }];
        });
      }, contrastTargets);

      // 首屏信息：视口内可见的一级/二级标题与行动点
      const firstScreen = await page.evaluate(() => {
        const visible = [...document.querySelectorAll('h1,h2,a.portal-button,.portal-button,.guide-row,.related-link')]
          .filter((el) => { const rect = el.getBoundingClientRect(); return rect.top < window.innerHeight && rect.bottom > 0; })
          .map((el) => ({ tag: el.tagName, text: el.innerText.replace(/\s+/g, ' ').trim().slice(0, 40), top: Math.round(el.getBoundingClientRect().top) }));
        return visible;
      });

      report.pages.push({
        viewport: vp.id,
        page: entry.id,
        path: entry.path,
        task: entry.task,
        status: response?.status() ?? null,
        ...data,
        firstTabFocus: firstFocus,
        keyControl: { selector: targetSelector, ...targetDirect },
        contrasts,
        firstScreen,
      });
    }
    await context.close();
  }

  // 状态与交互专项
  const context = await browser.newContext({ viewport: { width: 375, height: 812 } });
  const page = await context.newPage();
  const states = {};

  // 反馈：无 JS 提交 / 伪造回执 / 必填校验
  await page.goto(`${base}/feedback/?sent=FORGED-1234`, { waitUntil: 'networkidle' });
  states.fakeReceipt = await page.evaluate(() => {
    const notice = document.querySelector('.notice');
    return notice ? { text: notice.innerText.replace(/\s+/g, ' ').trim().slice(0, 80), role: notice.getAttribute('role'), shownWithoutSubmission: true } : null;
  });
  await page.goto(`${base}/feedback/`, { waitUntil: 'networkidle' });
  await page.locator('#feedback-form button[type=submit]').click();
  states.emptySubmit = await page.evaluate(() => ({
    statusText: document.querySelector('#form-status')?.textContent ?? '',
    activeElement: document.activeElement?.id ?? null,
    invalidFields: [...document.querySelectorAll('#feedback-form :invalid')].map((el) => el.id),
    statusRole: document.querySelector('#form-status')?.getAttribute('role') ?? null,
  }));
  states.feedbackFieldHints = await page.evaluate(() => [...document.querySelectorAll('#feedback-form input, #feedback-form textarea, #feedback-form select')]
    .map((el) => ({ id: el.id, describedBy: el.getAttribute('aria-describedby'), hintNext: el.parentElement?.querySelector('small') ? el.parentElement.querySelector('small').textContent.slice(0, 40) : null })));
  states.resourceSelectOptions = await page.evaluate(() => document.querySelector('#feedback-resource')?.options.length ?? 0);

  // 真实提交一条（写入探测实例的副本库，不影响仓库 data/）
  const resourcePage = await context.newPage();
  await resourcePage.goto(`${base}/resources/zotero/`, { waitUntil: 'networkidle' });
  const feedbackHref = await resourcePage.evaluate(() => document.querySelector('a[href*="/feedback/"]')?.getAttribute('href') ?? null);
  await page.goto(`${base}${feedbackHref}`, { waitUntil: 'networkidle' });
  states.prefill = await page.evaluate(() => ({
    resource: document.querySelector('#feedback-resource')?.value,
    kind: document.querySelector('#feedback-kind')?.value,
    url: location.search,
  }));
  await page.fill('#feedback-title', 'UX 走查：提交链路验证');
  await page.fill('#feedback-body', '这是一条来自走查脚本的测试反馈，用于验证提交后的回执与表单状态。');
  await page.click('#feedback-form button[type=submit]');
  await page.waitForTimeout(1500);
  states.afterSubmit = await page.evaluate(() => ({
    url: location.href,
    statusText: document.querySelector('#form-status')?.textContent ?? '',
    notice: document.querySelector('.notice')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 90) ?? null,
    focus: document.activeElement?.id || document.activeElement?.tagName,
    formReset: { title: document.querySelector('#feedback-title')?.value ?? null, resource: document.querySelector('#feedback-resource')?.value ?? null },
  }));

  // 资源详情：键盘从页首到「前往官方资源」的实际 Tab 次数
  await page.goto(`${base}/resources/zotero/`, { waitUntil: 'networkidle' });
  const stops = [];
  for (let i = 0; i < 45; i += 1) {
    await page.keyboard.press('Tab');
    const current = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      return { tag: el.tagName, id: el.id, text: (el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 34), cls: typeof el.className === 'string' ? el.className.split(' ')[0] : '', href: el.getAttribute?.('href') ?? null };
    });
    if (!current) break;
    stops.push(current);
    if (current.text.includes('前往官方资源')) break;
  }
  states.detailTabStopsToOfficial = { count: stops.length, stops };

  // 指南页：有无目录 / 长文定位手段
  await page.goto(`${base}/guides/course-paper-workflow/`, { waitUntil: 'networkidle' });
  states.guideArticle = await page.evaluate(() => ({
    h2Count: document.querySelectorAll('.markdown-body h2').length,
    hasToc: Boolean(document.querySelector('.markdown-body ~ nav, nav[aria-label*="目录"], .toc')),
    internalLinksInBody: [...document.querySelectorAll('.markdown-body a[href^="#"]')].length,
    stickyElements: [...document.querySelectorAll('body *')].filter((el) => ['sticky', 'fixed'].includes(getComputedStyle(el).position) && el.getBoundingClientRect().width > 0).map((el) => el.className || el.tagName).slice(0, 6),
    tableOverflow: [...document.querySelectorAll('.markdown-body table')].map((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth })),
  }));

  // 关于页深链：/about/#credits 落点是否给了上下文
  await page.goto(`${base}/about/#credits`, { waitUntil: 'networkidle' });
  states.aboutDeepLink = await page.evaluate(() => {
    const target = document.getElementById('credits');
    const rect = target?.getBoundingClientRect();
    return { hash: location.hash, scrollY: Math.round(window.scrollY), targetTop: rect ? Math.round(rect.top) : null, headingText: target?.querySelector('h2')?.innerText ?? null, inPageToc: document.querySelectorAll('nav a[href^="#"]').length };
  });

  // 场景页：与目录页的能力差（有无筛选/计数/列）
  await page.goto(`${base}/scenarios/design/`, { waitUntil: 'networkidle' });
  states.scenarioPage = await page.evaluate(() => ({
    resourceLinks: document.querySelectorAll('.scenario-resource').length,
    hasFilter: Boolean(document.querySelector('#resource-search, [data-filter], .ledger-toolbar')),
    hasCount: Boolean(document.querySelector('#result-count')),
    resourceTextSample: document.querySelector('.scenario-resource')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 120) ?? null,
    otherScenes: document.querySelectorAll('.scenario-link').length,
    catalogLink: document.querySelector('a[href*="#catalog"]')?.getAttribute('href') ?? null,
  }));

  // 404 页：从坏链接到有效内容的步数
  await page.goto(`${base}/definitely-not-a-page/`, { waitUntil: 'networkidle' });
  states.notFound = await page.evaluate(() => ({
    status: document.title,
    h1: document.querySelector('h1')?.innerText ?? null,
    actions: [...document.querySelectorAll('.empty-page a')].map((a) => a.innerText.trim()),
    hasSearch: Boolean(document.querySelector('#resource-search, input[type=search]')),
    hasCatalog: Boolean(document.querySelector('#catalog')),
    linksToCatalogAnchor: [...document.querySelectorAll('a[href*="#catalog"]')].map((a) => a.getAttribute('href')),
  }));

  // 更新页：列表项呈现与筛选
  await page.goto(`${base}/updates/`, { waitUntil: 'networkidle' });
  states.updates = await page.evaluate(() => ({
    items: document.querySelectorAll('.update-item').length,
    firstItem: document.querySelector('.update-item')?.innerText.replace(/\s+/g, ' ').trim().slice(0, 120) ?? null,
    hasFilter: Boolean(document.querySelector('input[type=search], #resource-search')),
    kinds: [...new Set([...document.querySelectorAll('.update-meta span')].map((el) => el.textContent.trim()))],
  }));

  // 指南列表：每条的可比信息
  await page.goto(`${base}/guides/`, { waitUntil: 'networkidle' });
  states.guideList = await page.evaluate(() => ({
    rows: [...document.querySelectorAll('.guide-row')].map((el) => el.innerText.replace(/\s+/g, ' ').trim().slice(0, 80)),
    hasMeta: Boolean(document.querySelector('.guide-row .guide-resource-meta, .guide-row time')),
  }));

  await context.close();
  await browser.close();
  report.states = states;
  writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(`wrote ${out} with ${report.pages.length} page snapshots`);
};

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
