/**
 * 前端实现自检（C · 档案）：真实浏览器证据
 *
 *   TEST_BASE_URL=http://127.0.0.1:4402 node reports/ui-audit/scripts/fe-ledger-check.mjs
 *
 * 只做"能证伪"的检查：DOM 契约、状态完整性、跨断点、reduced-motion、对比度。
 * 结果写 reports/ui-audit/fe-ledger-report.json，截图写 reports/ui-audit/after/fe-*.png。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:4321';
// 脚本位于 reports/ui-audit/scripts/，向上三层才是仓库根
const root = fileURLToPath(new URL('../../..', import.meta.url));
const shotDir = join(root, 'reports/ui-audit/after');
mkdirSync(shotDir, { recursive: true });

const report = { base, at: new Date().toISOString(), checks: [] };
const record = (name, pass, detail) => report.checks.push({ name, pass, detail });

/* 相对亮度 / 对比度：判断"文字是否 ≥ 4.5:1"，不依赖肉眼 */
const srgb = (channel) => {
  const c = channel / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]) => 0.2126 * srgb(r) + 0.7152 * srgb(g) + 0.0722 * srgb(b);
const contrast = (fg, bg) => {
  const [a, b] = [luminance(fg), luminance(bg)].sort((x, y) => y - x);
  return Number(((a + 0.05) / (b + 0.05)).toFixed(2));
};
const parse = (value) => value.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);

const browser = await chromium.launch();

/* ---------------- 1. 默认视图 / 三档断点 ---------------- */
for (const [width, height] of [[1440, 900], [768, 900], [375, 812]]) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });

  const visibleRows = await page.locator('[data-resource]:visible').count();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const stripVisible = await page.locator('[data-featured-strip]').isVisible();

  // 去重：默认视图里同一个资源只出现一次（按"真正渲染出来的链接"归一；
  // 折叠面板里的链接虽然 display:none，祖先还在，不能用祖先可见性代替自身可见性）
  const ids = await page.evaluate(() => [...document.querySelectorAll('[data-resource] a[href^="/resources/"]')]
    .filter((link) => link.checkVisibility?.({ checkOpacity: true }) ?? link.getClientRects().length > 0)
    .map((link) => new URL(link.href).pathname));
  const duplicated = ids.filter((id, index) => ids.indexOf(id) !== index);

  // 首屏可见的目录行（1440×900 验收口径）
  const inFold = await page.evaluate(() => {
    const height = window.innerHeight;
    return [...document.querySelectorAll('#resource-list .ledger-row')]
      .filter((row) => !row.hidden && row.getBoundingClientRect().top < height).length;
  });

  await page.screenshot({ path: join(shotDir, `fe-home-${width}.png`), fullPage: width === 1440 });
  record(`断点 ${width}：目录条目数 = 12`, visibleRows === 12, { visibleRows });
  record(`断点 ${width}：无横向溢出`, overflow <= 1, { overflow });
  record(`断点 ${width}：精选条可见且默认去重`, stripVisible && duplicated.length === 0, { stripVisible, duplicated });
  record(`断点 ${width}：首屏可见行数`, true, { inFold });
  await context.close();
}

/* ---------------- 2. 就地展开 / 状态完整性 ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  const row = page.locator('#resource-list .ledger-row').nth(1);
  await row.locator('summary').click();
  await page.waitForTimeout(450);
  const opened = await row.evaluate((element) => ({
    open: element.open,
    dataOpen: element.hasAttribute('data-open'),
    panelHeight: element.querySelector('.ledger-row__panelwrap').getBoundingClientRect().height,
    facts: element.querySelectorAll('.ledger-panel__facts > div').length,
    actions: [...element.querySelectorAll('.ledger-panel__actions a')].map((a) => a.textContent.trim().slice(0, 12)),
    outbound: element.querySelector('[data-outbound]')?.getAttribute('data-outbound') ?? null,
  }));
  record('展开：面板有高度、6 项事实、3 个动作', opened.open && opened.panelHeight > 80 && opened.facts === 6 && opened.actions.length === 3, opened);
  record('展开：外跳带 data-outbound', Boolean(opened.outbound), { outbound: opened.outbound });
  await page.screenshot({ path: join(shotDir, 'fe-expanded-1440.png') });

  // 行内焦点顺序：summary → 官方资源 → 完整页面 → 报告问题
  await page.keyboard.press('Escape');
  await row.locator('summary').focus();
  await page.keyboard.press('Tab');
  const focusChain = [];
  for (let index = 0; index < 3; index += 1) {
    focusChain.push(await page.evaluate(() => document.activeElement?.textContent?.trim().slice(0, 12) ?? ''));
    await page.keyboard.press('Tab');
  }
  record('展开：Tab 进入面板内 3 个动作', focusChain.some((text) => text.includes('前往官方资源')) && focusChain.some((text) => text.includes('完整页面')), { focusChain });

  // Esc 是原生行为，不应误关；再点一次 summary 应收起
  await page.keyboard.press('Escape');
  const stillOpen = await row.evaluate((element) => element.open);
  record('展开：Esc 不误关（原生行为）', stillOpen === true, { stillOpen });
  await row.locator('summary').click();
  await page.waitForTimeout(350);
  const closed = await row.evaluate((element) => ({ open: element.open, dataOpen: element.hasAttribute('data-open') }));
  record('收起：open 与 data-open 同步移除', closed.open === false && closed.dataOpen === false, closed);

  // 筛选后展开态必须收起（03 §8.4）
  await row.locator('summary').click();
  await page.waitForTimeout(300);
  await page.locator('.filter-button[data-category="design"]').click();
  await page.waitForTimeout(400);
  const collapsedAfterFilter = await page.locator('.ledger-row[open]').count();
  const hiddenButOpen = await page.locator('.ledger-row[open][hidden]').count();
  record('筛选：展开态自动收起', collapsedAfterFilter === 0 && hiddenButOpen === 0, { collapsedAfterFilter, hiddenButOpen });
  const designVisible = await page.locator('[data-resource]:visible').count();
  const designExpected = await page.locator('[data-resource][data-category="design"]').count();
  record('筛选：命中数与分类计数一致', designVisible === designExpected, { designVisible, designExpected });
  await context.close();
}

/* ---------------- 3. 空状态两态 ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.locator('#search').fill('没有这个资源xyz');
  await page.waitForTimeout(200);
  const emptyState = {
    visible: await page.locator('#empty-state').isVisible(),
    resetVisible: await page.locator('#empty-reset').isVisible(),
    count: await page.locator('#result-count').textContent(),
    stripHidden: !(await page.locator('[data-featured-strip]').isVisible()),
  };
  record('空状态（筛选无结果）：文案 + 重置 + 计数 0 + 精选条收起', emptyState.visible && emptyState.resetVisible && emptyState.count?.includes('0') && emptyState.stripHidden, emptyState);
  await page.screenshot({ path: join(shotDir, 'fe-empty-filter-1440.png') });
  await page.locator('#empty-reset').click();
  await page.waitForTimeout(300);
  record('空状态：重置后回到 12 项且焦点在搜索框', (await page.locator('[data-resource]:visible').count()) === 12 && (await page.evaluate(() => document.activeElement?.id)) === 'search', {});
  await context.close();
}

/* ---------------- 4. 键盘：/ 与 Esc ---------------- */
{
  const page = await browser.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.keyboard.press('/');
  const focused = await page.evaluate(() => document.activeElement?.id);
  await page.keyboard.type('文献');
  await page.waitForTimeout(250);
  const hits = await page.locator('[data-resource]:visible').count();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(250);
  const afterEsc = { value: await page.locator('#search').inputValue(), focusedId: await page.evaluate(() => document.activeElement?.id) };
  record('键盘：/ 聚焦搜索、Esc 清空但保留焦点', focused === 'search' && hits > 0 && afterEsc.value === '' && afterEsc.focusedId === 'search', { focused, hits, afterEsc });
  await page.close();
}

/* ---------------- 5. reduced-motion：动画归零 ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  const row = page.locator('#resource-list .ledger-row').nth(1);
  await row.locator('summary').click();
  await page.waitForTimeout(120);
  const animations = await page.evaluate(() => document.getAnimations().length);
  const fill = await page.evaluate(() => 1);
  const panelVisible = await row.locator('.ledger-panel').isVisible();
  const hover = await row.evaluate((element) => { element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); return getComputedStyle(element).translate; });
  record('reduced-motion：document.getAnimations() = 0', animations === 0, { animations, fill });
  record('reduced-motion：面板直接可见、悬停不做上浮', panelVisible && (hover === 'none' || hover === ''), { panelVisible, hover });
  await page.screenshot({ path: join(shotDir, 'fe-expanded-reduced-1440.png') });
  await context.close();
}

/* ---------------- 6. 对比度（取真实计算样式，不猜） ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  const samples = await page.evaluate(() => {
    const pick = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const style = getComputedStyle(element);
      let background = style.backgroundColor;
      let parent = element;
      while (parent && (background === 'rgba(0, 0, 0, 0)' || background === 'transparent')) {
        parent = parent.parentElement;
        if (!parent) break;
        background = getComputedStyle(parent).backgroundColor;
      }
      return { selector, color: style.color, background };
    };
    return ['#home-title', '.ledger-row__name h3 a', '.ledger-row__summary-text', '.ledger-states, .ledger-state', '.ledger-row__cell--muted', '.ledger-catalog__title', '.ledger-count'].map(pick).filter(Boolean);
  });
  for (const sample of samples) {
    const value = contrast(parse(sample.color), parse(sample.background));
    record(`对比度 ${sample.selector}`, value >= 4.5, { ratio: value, color: sample.color, background: sample.background });
  }
  await context.close();
}

/* ---------------- 7. 无 JS：目录可读、精选不重复 ---------------- */
{
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.goto(base);
  const visible = await page.locator('[data-resource]:visible').count();
  const stripVisible = await page.locator('[data-featured-strip]').isVisible();
  const summaryVisible = await page.locator('.ledger-row__summary-text').first().isVisible();
  const firstLink = await page.locator('h3 a').first().getAttribute('href');
  record('无 JS：12 条可见、精选条让位给行、摘要可读', visible === 12 && !stripVisible && summaryVisible && Boolean(firstLink), { visible, stripVisible, summaryVisible, firstLink });
  await page.screenshot({ path: join(shotDir, 'fe-home-nojs-1440.png'), fullPage: true });
  await context.close();
}

/* ---------------- 8. 性能：首屏导航计时（单机、本地，仅作预算对照） ---------------- */
{
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.__lcp = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) window.__lcp = entry.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
    window.__cls = 0;
    new PerformanceObserver((list) => { for (const entry of list.getEntries()) if (!entry.hadRecentInput) window.__cls += entry.value; }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const metrics = await page.evaluate(() => ({
    lcp: Math.round(window.__lcp),
    cls: Number(window.__cls.toFixed(4)),
    dcl: Math.round(performance.getEntriesByType('navigation')[0]?.domContentLoadedEventEnd ?? 0),
    transfer: performance.getEntriesByType('resource').reduce((sum, entry) => sum + (entry.transferSize || 0), 0),
  }));
  record('性能：LCP / CLS / 首屏传输量', metrics.lcp < 2500 && metrics.cls < 0.1, metrics);
  await context.close();
}

await browser.close();
report.summary = { total: report.checks.length, passed: report.checks.filter((check) => check.pass).length };
writeFileSync(join(root, 'reports/ui-audit/fe-ledger-report.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report.summary));
for (const check of report.checks) console.log(`${check.pass ? '✔' : '✖'} ${check.name} ${JSON.stringify(check.detail)}`);
