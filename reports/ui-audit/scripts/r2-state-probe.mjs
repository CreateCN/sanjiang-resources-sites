#!/usr/bin/env node
/**
 * 非常规状态实测：空数据、超长内容、停用资源、404、表单校验与提交回执。
 *
 *   node reports/ui-audit/scripts/r2-state-probe.mjs --base http://127.0.0.1:4398 \
 *     --out reports/ui-audit/r2-reality/before/states --label before
 *
 * 依赖：数据库里 guides 表已清空（空态）、resources.python 已改成超长内容、
 * resources.inkscape 已标记 discontinued。改库的 SQL 在 reports/ui-audit/README
 * 的"边界状态夹具"一节，只动 .reality-tmp 下的快照库，不碰工作区 data/site.sqlite。
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const BASE = option('base', 'http://127.0.0.1:4321').replace(/\/$/, '');
const OUT = option('out', 'reports/ui-audit/r2-reality/states');
const LABEL = option('label', 'run');

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const results = [];

const measure = async (page) => page.evaluate(() => {
  const vw = window.innerWidth;
  const offenders = [];
  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) continue;
    if (rect.right > vw + 1 || rect.left < -1) {
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
      offenders.push({ selector: el.tagName.toLowerCase() + (cls ? '.' + cls : ''), left: Math.round(rect.left), right: Math.round(rect.right) });
    }
  }
  return {
    path: location.pathname + location.search,
    status: 'rendered',
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    overflowDelta: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    offenders: offenders.slice(0, 8),
    pageHeight: document.documentElement.scrollHeight,
    h1: document.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
    textSample: (document.querySelector('main')?.innerText ?? '').replace(/\s+/g, ' ').slice(0, 400),
    emptyStateLike: [...document.querySelectorAll('main section, main div')].filter((el) => /empty|空|还没有|暂无|整理中/.test(el.className + ' ' + el.textContent.slice(0, 80))).length,
  };
});

const shot = async (page, name) => {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: join(OUT, `${LABEL}-${name}.png`), fullPage: true, timeout: 15000 }).catch(() => {});
};

// ---------- 1. 空数据态 ----------
for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${BASE}/guides/`, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  const data = await measure(page);
  results.push({ case: 'guides-empty', viewport: viewport.width, ...data });
  await shot(page, `guides-empty-${viewport.width}`);
  await page.close();
}

// ---------- 2. 超长内容 ----------
for (const viewport of [{ width: 375, height: 812 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${BASE}/resources/python/`, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  const data = await measure(page);
  results.push({ case: 'resource-long-content', viewport: viewport.width, ...data });
  await shot(page, `resource-long-${viewport.width}`);
  await page.close();
}

// ---------- 3. 停用资源 ----------
for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  const page = await browser.newPage({ viewport });
  const responses = [];
  page.on('response', (response) => { if (response.url().includes('/resources/inkscape')) responses.push(response.status()); });
  await page.goto(`${BASE}/resources/inkscape/`, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  const data = await measure(page);
  results.push({ case: 'resource-discontinued', viewport: viewport.width, httpStatus: responses[0] ?? null, ...data });
  await shot(page, `resource-discontinued-${viewport.width}`);
  await page.close();
}

// ---------- 4. 详情页 404 ----------
for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  const page = await browser.newPage({ viewport });
  const response = await page.goto(`${BASE}/resources/no-such-resource/`, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  const data = await measure(page);
  results.push({ case: 'resource-not-found', viewport: viewport.width, httpStatus: response?.status() ?? null, url: page.url(), ...data });
  await shot(page, `resource-404-${viewport.width}`);
  await page.close();
}

// ---------- 5. 反馈表单：空提交 / 超长 / 成功回执 ----------
for (const viewport of [{ width: 375, height: 812 }, { width: 1440, height: 900 }]) {
  const page = await browser.newPage({ viewport });
  await page.goto(`${BASE}/feedback/`, { waitUntil: 'load' });

  // 5a 空提交：HTML 校验应拦截，且错误必须"看得见 + 可被读屏"
  await page.locator('form[action="/api/reports/"] button[type="submit"]').first().click().catch(() => {});
  await page.waitForTimeout(300);
  const invalid = await page.evaluate(() => {
    const field = document.querySelector('#feedback-title') ?? document.querySelector('input[required]');
    const style = field ? getComputedStyle(field) : null;
    const validity = field instanceof HTMLInputElement ? field.validationMessage : null;
    return {
      url: location.pathname,
      activeIsField: document.activeElement === field,
      invalidCount: document.querySelectorAll(':invalid').length,
      ariaInvalid: field?.getAttribute('aria-invalid') ?? null,
      describedBy: field?.getAttribute('aria-describedby') ?? null,
      borderColor: style?.borderColor ?? null,
      outline: style ? `${style.outlineStyle} ${style.outlineWidth}` : null,
      nativeMessage: validity,
      visibleErrorText: [...document.querySelectorAll('.error, [role="alert"], .field__error')].map((el) => el.textContent.trim()).slice(0, 3),
    };
  });
  results.push({ case: 'feedback-empty-submit', viewport: viewport.width, ...invalid });
  await shot(page, `feedback-invalid-${viewport.width}`);

  // 5b 超长输入：title 151 字（maxlength=150）
  await page.fill('#feedback-title', '超长'.repeat(80));
  const titleLength = await page.inputValue('#feedback-title');
  const overflowText = await page.evaluate(() => {
    const textarea = document.querySelector('#feedback-body');
    const rect = textarea?.getBoundingClientRect();
    return { titleLen: document.querySelector('#feedback-title').value.length, bodyBox: rect ? { w: Math.round(rect.width), h: Math.round(rect.height) } : null };
  });
  results.push({ case: 'feedback-maxlength', viewport: viewport.width, typed: 160, storedLength: titleLength.length, ...overflowText });

  // 5c 正常提交 → 回执
  await page.fill('#feedback-title', '学生认证入口换地址了');
  await page.fill('#feedback-body', '原来的学生认证地址已经跳转到新的验证页面，旧链接失效；建议更新资源详情里的入口说明与截图。');
  const submitResponse = await Promise.all([
    page.waitForNavigation({ waitUntil: 'load', timeout: 15000 }).catch(() => null),
    page.locator('form[action="/api/reports/"] button[type="submit"]').first().click(),
  ]);
  await page.waitForTimeout(400);
  const receipt = await page.evaluate(() => ({
    url: location.pathname + location.search,
    noticeText: document.querySelector('.notice')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 120) ?? null,
    noticeRole: document.querySelector('.notice')?.getAttribute('role') ?? null,
    statusText: document.querySelector('#form-status')?.textContent?.trim() ?? null,
  }));
  results.push({ case: 'feedback-submit-receipt', viewport: viewport.width, ...receipt });
  await shot(page, `feedback-receipt-${viewport.width}`);
  await page.close();
}

await browser.close();
writeFileSync(join(OUT, `${LABEL}-states.json`), JSON.stringify(results, null, 2));
console.log(JSON.stringify(results.map((r) => ({
  case: r.case, vp: r.viewport, status: r.status ?? r.httpStatus,
  overflow: r.overflowDelta, offenders: r.offenders?.length,
  h1: (r.h1 ?? '').slice(0, 24),
  extra: r.noticeText ?? r.nativeMessage ?? r.storedLength ?? r.textSample?.slice(0, 40) ?? '',
})), null, 1));
