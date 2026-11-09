import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const out = {};

// 1) 375 下 C-2：分类是否搬进工具条、侧栏说明是否消失
{
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await page.goto(`${base}/scheme-c-motion-2.html`);
  await page.waitForTimeout(1200);
  out.mobile375 = await page.evaluate(() => {
    const rail = document.querySelector('.C-rail');
    const note = document.querySelector('.C-rail__note');
    const nav = document.querySelector('.C-nav');
    return {
      railDisplay: rail ? getComputedStyle(rail).display : null,
      navParent: nav?.parentElement?.className ?? null,
      navInsideToolbar: Boolean(document.querySelector('.C-toolbar .C-nav')),
      noteDisplay: note ? getComputedStyle(note).display : null,
      noteText: note?.textContent.replace(/\s+/g, ' ').trim().slice(0, 40) ?? null,
      toolbarHeight: Math.round(document.querySelector('.C-toolbar').getBoundingClientRect().height),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
  await page.screenshot({ path: 'reports/ui-audit/finish-gate/m2-375-viewport.png' });
  await page.close();
}

// 2) 键盘顺序 + 焦点可见性（C 正式示例）
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/scheme-c.html`);
  await page.waitForTimeout(600);
  const order = [];
  for (let i = 0; i < 22; i++) {
    await page.keyboard.press('Tab');
    order.push(await page.evaluate(() => {
      const el = document.activeElement;
      const s = getComputedStyle(el);
      return `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0] || '-'}|${(el.textContent || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 14)}|outline:${s.outlineWidth}/${s.outlineStyle}`;
    }));
  }
  out.tabOrder = order;
  // 焦点环在行 summary 上是否可见
  const sum = page.locator('#catalog-rows .C-row:not([hidden]) summary').first();
  await sum.focus();
  out.summaryFocus = await sum.evaluate((el) => {
    const s = getComputedStyle(el);
    return { outline: `${s.outlineWidth} ${s.outlineStyle} ${s.outlineColor}`, offset: s.outlineOffset };
  });
  await page.screenshot({ path: 'reports/ui-audit/finish-gate/c-focus-summary.png' });
  await page.close();
}

// 3) reduced-motion：悬停是否仍上浮（C-2）
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(`${base}/scheme-c-motion-2.html`);
  await page.waitForTimeout(900);
  const row = page.locator('#catalog-rows .C-row:not([hidden])').nth(1);
  const before = await row.evaluate((el) => {
    const s = getComputedStyle(el);
    return { radius: s.borderRadius, shadow: s.boxShadow === 'none' ? 'none' : 'has', translate: s.translate, bg: s.backgroundColor, anims: document.getAnimations().length };
  });
  await row.hover();
  await page.waitForTimeout(350);
  const after = await row.evaluate((el) => {
    const s = getComputedStyle(el);
    return { radius: s.borderRadius, shadow: s.boxShadow === 'none' ? 'none' : 'has', translate: s.translate, bg: s.backgroundColor, anims: document.getAnimations().length };
  });
  out.reducedMotionHover = { before, after };
  // 展开在 reduced-motion 下是否也归零
  await page.locator('#catalog-rows .C-row:not([hidden]) summary').first().click();
  await page.waitForTimeout(120);
  out.reducedMotionExpand = await page.evaluate(() => ({ anims: document.getAnimations().length }));
  await ctx.close();
}

await browser.close();
writeFileSync('reports/ui-audit/finish-gate/probe3.json', JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
