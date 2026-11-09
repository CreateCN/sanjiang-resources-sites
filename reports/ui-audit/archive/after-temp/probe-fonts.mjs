import { chromium } from '@playwright/test';
const base = process.argv[2] ?? 'http://127.0.0.1:4517';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(base + '/', { waitUntil: 'load' });
await p.waitForTimeout(400);
const out = await p.evaluate(() => {
  const buckets = new Map();
  for (const el of document.querySelectorAll('body *')) {
    if (['SCRIPT', 'STYLE', 'OPTION', 'TITLE'].includes(el.tagName)) continue;
    // 只统计元素自身直属文本节点，避免父元素重复计入
    let own = '';
    for (const node of el.childNodes) if (node.nodeType === 3) own += node.nodeValue;
    own = own.trim();
    if (!own) continue;
    if (el.closest('.ledger-row__panelwrap') && !el.closest('details[open]')) continue;
    const rects = el.getClientRects();
    const s = getComputedStyle(el);
    if (!rects.length || s.visibility === 'hidden' || Number(s.opacity) < 0.05) continue;
    const key = `${parseFloat(s.fontSize)}px/${s.fontWeight}`;
    if (!buckets.has(key)) buckets.set(key, { chars: 0, samples: [] });
    const bucket = buckets.get(key);
    bucket.chars += own.length;
    if (bucket.samples.length < 3) bucket.samples.push(`${el.tagName}.${(typeof el.className === 'string' ? el.className.split(' ')[0] : '')} "${own.slice(0, 20)}" lh=${s.lineHeight}`);
  }
  const total = [...buckets.values()].reduce((sum, v) => sum + v.chars, 0);
  return { total, buckets: [...buckets.entries()].sort((a, b) => b[1].chars - a[1].chars).map(([k, v]) => ({ size: k, chars: v.chars, pct: Math.round((v.chars / total) * 100), samples: v.samples })) };
});
console.log(JSON.stringify(out, null, 1));
await b.close();
