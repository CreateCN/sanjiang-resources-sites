import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 375, height: 812 } });
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(300);
const out = {};
for (const w of [375, 768, 1024, 1440]) {
  await p.setViewportSize({ width: w, height: 900 });
  await p.waitForTimeout(250);
  out[w] = await p.evaluate(() => {
    const brand = document.querySelector('.ledger-rail__brand');
    const note = document.querySelector('.ledger-rail__note');
    const foot = document.querySelector('.ledger-rail__foot');
    const label = document.querySelector('.ledger-rail__label');
    const info = (el) => { if (!el) return null; const s = getComputedStyle(el); const r = el.getBoundingClientRect(); return { display: s.display, visibility: s.visibility, h: Math.round(r.height), w: Math.round(r.width), top: Math.round(r.top) }; };
    const header = document.querySelector('.portal-header');
    const homeLinks = [...document.querySelectorAll('a[href="/"]')].map((a) => ({ cls: typeof a.className === 'string' ? a.className : '', visible: a.getBoundingClientRect().height > 0 }));
    return { brand: info(brand), note: info(note), foot: info(foot), label: info(label), header: info(header), homeLinks, rail: info(document.querySelector('.ledger-rail')) };
  });
}
console.log(JSON.stringify(out, null, 1));
await b.close();
