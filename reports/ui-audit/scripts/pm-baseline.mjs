import { chromium } from '@playwright/test';
const base = 'http://127.0.0.1:4321';
const b = await chromium.launch();
const out = {};
for (const [w,h] of [[1440,900],[768,900],[375,812]]) {
  const page = await b.newPage({ viewport: { width: w, height: h } });
  const res = {};
  page.on('response', async (r) => {
    const t = r.request().resourceType();
    if (t === 'stylesheet' || t === 'script') {
      const len = Number((await r.allHeaders())['content-length'] ?? 0);
      res[t+':'+r.url().split('/').pop()] = len;
    }
  });
  await page.goto(base + '/', { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-resource]')];
    const vh = window.innerHeight;
    const fullyVisible = rows.filter(r => r.getBoundingClientRect().bottom <= vh).length;
    const firstTop = rows[0]?.getBoundingClientRect().top + window.scrollY;
    return {
      scrollHeight: document.documentElement.scrollHeight,
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      rows: rows.length,
      rowsFullyVisibleFirstScreen: fullyVisible,
      firstRowTop: Math.round(firstTop),
      catalogTop: Math.round(document.querySelector('#catalog')?.getBoundingClientRect().top + window.scrollY),
    };
  });
  out[w] = { ...m, transfer: res };
  await page.close();
}
// LCP / CLS at 1440 cold
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(base + '/', { waitUntil: 'load' });
const perf = await p.evaluate(() => new Promise((resolve) => {
  const r = { lcp: null, cls: 0, lcpElement: null };
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries()) { r.lcp = Math.round(e.startTime); r.lcpElement = e.element?.tagName + '.' + (e.element?.className || ''); } })
      .observe({ type: 'largest-contentful-paint', buffered: true });
  } catch {}
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) r.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
  setTimeout(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    r.domContentLoaded = Math.round(nav.domContentLoadedEventEnd);
    r.load = Math.round(nav.loadEventEnd);
    r.cls = Number(r.cls.toFixed(4));
    resolve(r);
  }, 2500);
}));
out.perf1440 = perf;
console.log(JSON.stringify(out, null, 2));
await b.close();
