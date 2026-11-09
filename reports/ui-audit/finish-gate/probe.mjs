// 模板味终审探针：在真实 Chromium 里测量 preview/scheme-c.html 的"可互换性"证据。
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const out = `reports/ui-audit/finish-gate`;
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const result = {};

const txt = (el) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
const cs = (el, props) => {
  if (!el) return null;
  const s = getComputedStyle(el);
  return Object.fromEntries(props.map((p) => [p, s.getPropertyValue(p)]));
};

for (const [name, file] of [['c', 'scheme-c.html'], ['c-media', 'scheme-c-media.html'], ['m2', 'scheme-c-motion-2.html']]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/${file}`);
  await page.waitForTimeout(1200);

  result[name] = await page.evaluate(({ csSrc }) => {
    const cs = eval(`(${csSrc})`);
    const txt = (el) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    const rows = [...document.querySelectorAll('#catalog-rows .C-row')];
    const firstRow = rows.find((r) => !r.hidden);
    const rect = (el) => (el ? el.getBoundingClientRect() : null);
    return {
      h1: txt(document.querySelector('.sC h1')),
      introP: txt(document.querySelector('.sC .C-intro p')),
      railLabel: txt(document.querySelector('.C-rail__label')),
      railNote: txt(document.querySelector('.C-rail__note')),
      brandMark: txt(document.querySelector('.brand__mark')),
      brandText: txt(document.querySelector('.brand')),
      toolbarCount: txt(document.querySelector('.C-toolbar__count')),
      theadCells: [...document.querySelectorAll('.C-thead > *')].map((el) => txt(el)),
      theadAriaHidden: document.querySelector('.C-thead')?.getAttribute('aria-hidden'),
      rowCount: rows.length,
      hiddenFeaturedRow: rows.filter((r) => r.hidden).length,
      firstRowTop: Math.round(rect(firstRow).top + window.scrollY),
      firstRowHeight: Math.round(rect(firstRow).height),
      arrows: [...document.querySelectorAll('.arrow')].map((el) => ({ text: txt(el.parentElement)?.slice(0, 18), top: Math.round(rect(el).top) })),
      arrowCount: document.querySelectorAll('.arrow').length,
      brandMarkStyle: cs(document.querySelector('.brand__mark'), ['border-radius', 'background-color', 'font-size']),
      railLabelStyle: cs(document.querySelector('.C-rail__label'), ['font-family', 'text-transform', 'letter-spacing', 'font-size']),
      theadStyle: cs(document.querySelector('.C-thead'), ['text-transform', 'letter-spacing', 'font-family', 'font-size']),
      featuredLabelStyle: cs(document.querySelector('.C-featured__label'), ['text-transform', 'letter-spacing', 'font-family']),
      panelDts: [...document.querySelectorAll('.C-panel__facts dt')].slice(0, 5).map((el) => txt(el)),
      panelDtStyle: cs(document.querySelector('.C-panel__facts dt'), ['text-transform', 'letter-spacing', 'font-size']),
      // 折叠行里承载了哪些决策信息
      collapsedRowText: txt(firstRow?.querySelector('summary')),
      hasAccessInCollapsedRow: /需学生认证|需校园网|需申请审核|无需申请/.test(txt(firstRow?.querySelector('summary')) ?? ''),
      // 空状态文案
      emptyZero: txt(document.querySelector('.empty')),
      scrollWidth: [document.documentElement.scrollWidth, window.innerWidth],
    };
  }, { csSrc: cs.toString() });

  await page.screenshot({ path: `${out}/${name}-1440-viewport.png` });
  await page.screenshot({ path: `${out}/${name}-1440-full.png`, fullPage: true });
  await page.close();
}

// 375 / 768 溢出与首屏
for (const width of [375, 768]) {
  const page = await browser.newPage({ viewport: { width, height: 812 } });
  await page.goto(`${base}/scheme-c.html`);
  await page.waitForTimeout(900);
  result[`w${width}`] = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('#catalog-rows .C-row')].filter((r) => !r.hidden);
    const vh = window.innerHeight;
    return {
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      rowsInFirstViewport: rows.filter((r) => r.getBoundingClientRect().top < vh).length,
      toolbarHeight: Math.round(document.querySelector('.C-toolbar').getBoundingClientRect().height),
      railHidden: getComputedStyle(document.querySelector('.C-rail')).display === 'none',
      h1Size: getComputedStyle(document.querySelector('.sC h1')).fontSize,
    };
  });
  await page.screenshot({ path: `${out}/c-${width}.png`, fullPage: true });
  await page.close();
}

// C-2 的 hover：是否把行变成"圆角卡片"
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/scheme-c-motion-2.html`);
  await page.waitForTimeout(1400);
  const row = page.locator('#catalog-rows .C-row:not([hidden])').nth(1);
  const before = await row.evaluate((el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return { h: Math.round(r.height), radius: s.borderRadius, shadow: s.boxShadow, bg: s.backgroundColor, translate: s.translate, z: s.zIndex };
  });
  await row.hover();
  await page.waitForTimeout(420);
  const after = await row.evaluate((el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const n = el.querySelector('.C-row__name');
    return {
      h: Math.round(r.height), radius: s.borderRadius, shadow: s.boxShadow, bg: s.backgroundColor, translate: s.translate, z: s.zIndex,
      belowShift: Math.round(el.nextElementSibling ? el.nextElementSibling.getBoundingClientRect().top - r.bottom : 0),
      underlineScale: n ? getComputedStyle(n.querySelector('strong') ?? n).getPropertyValue('--x') : null,
    };
  });
  await page.screenshot({ path: `${out}/m2-hover.png` });
  result.hoverC2 = { before, after };
  await page.close();
}

// C-3 标题逐字拆分的 DOM 形态
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/scheme-c-motion-3.html`);
  await page.waitForTimeout(1200);
  result.c3title = await page.evaluate(() => {
    const h1 = document.querySelector('.sC h1');
    return { html: h1.innerHTML.slice(0, 300), charCount: h1.querySelectorAll('.char').length, text: h1.textContent.replace(/\s+/g, '') };
  });
  await page.close();
}

await browser.close();
writeFileSync(`${out}/probe.json`, JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2).slice(0, 6000));
