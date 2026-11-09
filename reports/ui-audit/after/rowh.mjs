import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const w of [375, 768]) {
  const c = await b.newContext({ viewport: { width: w, height: w === 375 ? 812 : 1024 } });
  const p = await c.newPage();
  await p.goto('http://127.0.0.1:4321', { waitUntil: 'networkidle' });
  console.log(w, JSON.stringify(await p.evaluate(() => {
    const rows = [...document.querySelectorAll('#resource-list .ledger-row')].filter(r => r.getBoundingClientRect().height > 0);
    const h = rows.map(r => Math.round(r.getBoundingClientRect().height));
    const first = rows[0];
    const parts = [...first.querySelector('.ledger-row__summary').children].map(el => ({ cls: el.className.split(' ')[0], h: Math.round(el.getBoundingClientRect().height) }));
    return { heights: h.slice(0, 4), firstTop: Math.round(first.getBoundingClientRect().top), firstBottom: Math.round(first.getBoundingClientRect().bottom), parts };
  })));
  await c.close();
}
await b.close();
