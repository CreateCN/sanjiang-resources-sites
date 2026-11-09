#!/usr/bin/env node
/**
 * 第三阶段 · UX 走查第 2 组：Tab 到达成本、手机端搜索反馈、
 * "跨条比对"任务的实际操作成本、详情页（P7/P14）复核。
 *
 *   node reports/ui-audit/ux-walkthrough-2.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const BASE = process.env.BASE ?? 'http://127.0.0.1:4321';
const root = fileURLToPath(new URL('../../', import.meta.url));
const out = {};
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? (!process.env.CI && existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath()),
  headless: true, args: ['--no-sandbox'],
});

/* 1. Tab 到第一条资源的步数 */
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
const stops = [];
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return { tag: 'BODY' };
    return {
      tag: el.tagName,
      cls: (el.className || '').toString().slice(0, 36),
      text: (el.textContent || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 24),
      inRow: !!el.closest('[data-resource]'),
      top: Math.round(el.getBoundingClientRect().top),
      size: (() => { const r = el.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; })(),
    };
  });
  stops.push(info);
  if (info.inRow) break;
}
out.tabToFirstResource = { presses: stops.length, stops };

/* 2. 手机端：输入搜索词后，视口里有没有任何反馈 */
const mobile = await browser.newPage({ viewport: { width: 375, height: 812 } });
await mobile.goto(BASE + '/', { waitUntil: 'networkidle' });
const before = await mobile.evaluate(() => ({
  scrollY: Math.round(scrollY),
  countTop: Math.round(document.querySelector('#result-count').getBoundingClientRect().top),
  firstRowTop: Math.round(document.querySelector('[data-resource]').getBoundingClientRect().top),
  viewport: innerHeight,
}));
await mobile.locator('#search').fill('Python');
const after = await mobile.evaluate(() => ({
  scrollY: Math.round(scrollY),
  countText: document.querySelector('#result-count').textContent.trim(),
  countTop: Math.round(document.querySelector('#result-count').getBoundingClientRect().top),
  visibleRows: [...document.querySelectorAll('[data-resource]')].filter((r) => !r.hidden).length,
  anythingVisibleChanged: (() => {
    // 视口内是否有任何文字反映结果变化
    const nodes = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.top >= 0 && r.top < innerHeight && r.height > 0 && el.children.length === 0;
    });
    return nodes.filter((n) => /共 \d+ 项/.test(n.textContent || '')).map((n) => n.textContent.trim());
  })(),
}));
await mobile.locator('#search').fill('没有这个资源xyz');
const empty = await mobile.evaluate(() => ({
  scrollY: Math.round(scrollY),
  emptyVisible: !document.querySelector('#empty-state').hidden,
  emptyTop: Math.round(document.querySelector('#empty-state').getBoundingClientRect().top),
  viewport: innerHeight,
}));
out.mobileSearchFeedback = { before, after, empty };
await mobile.close();

/* 3. 跨条比对任务：读 3 条资源的使用条件需要几次导航 */
await page.goto(BASE + '/?q=&category=all#catalog', { waitUntil: 'networkidle' });
const step = async (label) => page.evaluate((l) => ({ label: l, url: location.pathname + location.search, scrollY: Math.round(scrollY) }), label);
const journey = [await step('在首页')];
const detailLinks = await page.locator('[data-resource] a[href$="/"]').evaluateAll((els) => els.slice(0, 3).map((e) => ({ href: e.getAttribute('href'), text: e.textContent.trim().slice(0, 14) })));
journey.push({ detailLinks });
for (const link of detailLinks.slice(0, 2)) {
  await page.click(`[data-resource] a[href="${link.href}"]`);
  await page.waitForLoadState('networkidle');
  journey.push(await page.evaluate(() => ({
    label: '进入详情', url: location.pathname,
    factsCount: document.querySelectorAll('.fact, .facts > *, dl > div').length,
    conditionsAnchor: !!document.querySelector('#conditions'),
    costVisible: document.querySelector('main')?.innerText.match(/免费|收费/g)?.length ?? 0,
  })));
  await page.goBack();
  await page.waitForLoadState('networkidle');
  journey.push(await page.evaluate(() => ({ label: '返回列表', url: location.pathname + location.search, scrollY: Math.round(scrollY) })));
}
out.compareJourney = journey;

/* 4. 详情页 P7 / P14 复核 */
await page.goto(BASE + '/resources/zotero/', { waitUntil: 'networkidle' });
out.detailZotero = await page.evaluate(() => ({
  mediaMissing: [...document.querySelectorAll('.media-missing')].map((el) => ({ text: el.textContent.trim().slice(0, 40), rect: { w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) } })),
  pictureCount: document.querySelectorAll('picture').length,
  factBlocks: [...document.querySelectorAll('.facts > div, .fact')].map((el) => ({ dt: el.querySelector('dt, h3, strong')?.textContent?.trim().slice(0, 12), fontSize: getComputedStyle(el).fontSize, h: Math.round(el.getBoundingClientRect().height) })),
  copyrightNote: !!document.body.innerText.match(/来源与授权未确认/),
  h1Count: document.querySelectorAll('h1').length,
}));
await page.close();

await browser.close();
const file = root + 'reports/ui-audit/ux-walkthrough-2.json';
writeFileSync(file, JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
console.log('\n写入 ' + file);
