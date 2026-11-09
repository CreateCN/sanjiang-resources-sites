import { chromium } from '@playwright/test';
const target = process.argv[2] ?? 'docs/design/ui-refresh/preview/scheme-c.html';
const b = await chromium.launch();
const out = {};
for (const [w,h] of [[1440,900],[768,900],[375,812]]) {
  const page = await b.newPage({ viewport: { width: w, height: h } });
  await page.goto('file://' + process.cwd() + '/' + target, { waitUntil: 'load' });
  await page.waitForTimeout(900);
  out[w] = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('.C-row')];
    const vis = rows.filter(r => !r.closest('[hidden]') && r.getBoundingClientRect().height > 0);
    const vh = innerHeight;
    return {
      scrollHeight: document.documentElement.scrollHeight,
      overflow: document.documentElement.scrollWidth - innerWidth,
      rows: rows.length,
      visibleRows: vis.length,
      firstRowTop: Math.round((vis[0]?.getBoundingClientRect().top ?? -1) + scrollY),
      rowsFullyVisible: vis.filter(r => r.getBoundingClientRect().bottom <= vh).length,
      countText: document.querySelector('#result-count')?.textContent?.trim(),
      h1: document.querySelector('h1')?.textContent?.trim().slice(0, 40),
    };
  });
  await page.close();
}
console.log(JSON.stringify(out, null, 2));
await b.close();
