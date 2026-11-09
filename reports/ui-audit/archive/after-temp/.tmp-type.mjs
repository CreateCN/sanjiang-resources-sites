import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(300);
for (const w of [375, 768, 1440]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.waitForTimeout(200);
  const r = await p.evaluate(() => {
    const g = (sel) => { const el = document.querySelector(sel); if (!el) return null; const s = getComputedStyle(el); return { fs: s.fontSize, fw: s.fontWeight, lh: s.lineHeight, ls: s.letterSpacing, ff: s.fontFamily.split(',')[0] }; };
    return { h1: g('h1'), summary: g('.ledger-row__summary-text'), name: g('.ledger-row__name h3 a'), h2: g('.ledger-catalog__title'), intro: g('.ledger-intro p'), state: g('.ledger-state'), thead: g('.ledger-thead'), featuredSummary: g('.ledger-featured__summary') };
  });
  console.log(w, JSON.stringify(r));
}
await b.close();
