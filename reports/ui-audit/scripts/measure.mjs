// 视觉审查量化：统计首页实际使用的颜色面积、字号分布、模块数量与信息重复。
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://127.0.0.1:4321';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(base + '/', { waitUntil: 'networkidle' });

const report = await page.evaluate(() => {
  const toHex = (color) => {
    const m = color.match(/rgba?\(([^)]+)\)/);
    if (!m) return color;
    const [r, g, b, a = '1'] = m[1].split(',').map((v) => v.trim());
    if (Number(a) === 0) return 'transparent';
    return '#' + [r, g, b].map((v) => Number(v).toString(16).padStart(2, '0')).join('');
  };
  // 颜色面积：只算有背景色的可见元素，按元素面积累加
  const area = new Map();
  const fonts = new Map();
  const sections = [];
  for (const el of document.querySelectorAll('body *')) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) continue;
    const style = getComputedStyle(el);
    const bg = toHex(style.backgroundColor);
    if (bg !== 'transparent' && style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
      // 只统计"面积较大"的块，避免每个文字行内联背景干扰
      const px = Math.round(rect.width * rect.height);
      if (px > 20000) area.set(bg, (area.get(bg) ?? 0) + px);
    }
    if (el.textContent && el.children.length === 0 && el.textContent.trim()) {
      const key = `${style.fontSize}/${style.fontWeight}`;
      fonts.set(key, (fonts.get(key) ?? 0) + el.textContent.trim().length);
    }
  }
  for (const el of document.querySelectorAll('main section, main > div > *')) {
    const rect = el.getBoundingClientRect();
    const cls = el.className && typeof el.className === 'string' ? el.className.trim().split(/\s+/)[0] : el.tagName.toLowerCase();
    if (rect.height > 40) sections.push({ cls, h: Math.round(rect.height) });
  }
  // 重复出现的资源标题
  const titles = new Map();
  for (const el of document.querySelectorAll('h2, h3, h3 a, strong')) {
    const t = el.textContent?.trim();
    if (t && t.length < 30) titles.set(t, (titles.get(t) ?? 0) + 1);
  }
  const duplicated = [...titles.entries()].filter(([, n]) => n > 1);
  // 矩形元素（border-radius = 0 的比例）
  let boxed = 0;
  let rounded = 0;
  for (const el of document.querySelectorAll('article, aside, section, div, button, a, input, select')) {
    const r = el.getBoundingClientRect();
    if (r.width < 20 || r.height < 20) continue;
    const radius = getComputedStyle(el).borderTopLeftRadius;
    if (radius === '0px') boxed++; else rounded++;
  }
  return {
    colorArea: [...area.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([hex, px]) => ({ hex, px })),
    fonts: [...fonts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 16),
    sections,
    duplicated,
    radius: { boxed, rounded },
    totalHeight: document.documentElement.scrollHeight,
    textChars: document.body.innerText.length,
  };
});
console.log(JSON.stringify(report, null, 2));
await browser.close();
