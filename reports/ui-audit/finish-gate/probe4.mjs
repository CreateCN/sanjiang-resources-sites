import { chromium } from '@playwright/test';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c.html`);
await page.waitForTimeout(600);
const res = await page.evaluate(() => {
  const lum = (rgb) => {
    const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const parse = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const ratio = (fg, bg) => { const a = lum(parse(fg)), b = lum(parse(bg)); const [hi, lo] = a > b ? [a, b] : [b, a]; return +(((hi + 0.05) / (lo + 0.05)).toFixed(2)); };
  const probe = (sel, bgSel) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const s = getComputedStyle(el);
    const bgEl = bgSel ? document.querySelector(bgSel) : el;
    let bg = getComputedStyle(bgEl).backgroundColor;
    let node = el;
    while ((bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') && node) { node = node.parentElement; if (node) bg = getComputedStyle(node).backgroundColor; }
    return { sel, color: s.color, bg, size: s.fontSize, weight: s.fontWeight, ratio: ratio(s.color, bg) };
  };
  return [
    probe('.C-row__name strong'),
    probe('.C-row__name span'),
    probe('.C-row__cell'),
    probe('.C-row__cell--muted'),
    probe('.C-row__state'),
    probe('.C-thead'),
    probe('.C-rail__label'),
    probe('.C-rail__note span'),
    probe('.C-rail__foot', '.C-rail'),
    probe('.C-toolbar__count'),
    probe('.C-intro p'),
    probe('.C-featured__label'),
    probe('.meta'),
  ];
});
// 搜索框聚焦后的可见焦点
const input = page.locator('[data-search-input]');
await input.focus();
const focusStyle = await page.evaluate(() => {
  const wrap = document.querySelector('.C-toolbar__search');
  const s = getComputedStyle(wrap);
  return { inputOutline: getComputedStyle(document.querySelector('[data-search-input]')).outlineStyle, wrapBorder: s.borderColor, wrapShadow: s.boxShadow };
});
await page.screenshot({ path: 'reports/ui-audit/finish-gate/c-search-focus.png', clip: { x: 224, y: 0, width: 900, height: 70 } });
console.log(JSON.stringify({ contrast: res, focusStyle }, null, 2));
await browser.close();
