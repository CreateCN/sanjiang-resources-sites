import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const [w, h] of [[375, 812], [768, 1024], [1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
  await p.waitForTimeout(400);
  const r = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('details[data-resource]')].filter((d) => d.getBoundingClientRect().height > 0);
    const fully = rows.filter((d) => { const r = d.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
    const partly = rows.filter((d) => { const r = d.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; });
    const first = rows[0]?.getBoundingClientRect();
    return { innerHeight, rows: rows.length, fullyVisible: fully.length, intersecting: partly.length, firstRowTop: first ? Math.round(first.top) : null, firstRowBottom: first ? Math.round(first.bottom) : null };
  });
  console.log(w + 'x' + h, JSON.stringify(r));
  await p.close();
}
await b.close();
