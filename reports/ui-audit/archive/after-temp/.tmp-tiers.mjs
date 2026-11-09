import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(300);
console.log(JSON.stringify(await p.evaluate(() => {
  const row = document.querySelector('details[data-resource]:not([hidden])');
  const pick = (sel) => { const el = row.querySelector(sel); if (!el) return null; const s = getComputedStyle(el); return { sel, color: s.color, fs: s.fontSize, fw: s.fontWeight, ff: s.fontFamily.split(',')[0] }; };
  const title = document.querySelector('.ledger-catalog__title');
  return {
    tiers: [pick('.ledger-row__name h3 a'), pick('.ledger-row__summary-text'), pick('.ledger-row__cell'), pick('.ledger-row__cell--muted'), pick('.ledger-state'), pick('.ledger-chip')],
    catalogTitle: title ? { text: title.innerText, color: getComputedStyle(title).color, fs: getComputedStyle(title).fontSize, fw: getComputedStyle(title).fontWeight } : null,
    h1: { text: document.querySelector('h1').innerText, fs: getComputedStyle(document.querySelector('h1')).fontSize },
  };
})));
await b.close();
