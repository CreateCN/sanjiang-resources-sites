import { chromium } from '@playwright/test';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c.html`);
await page.waitForTimeout(600);
const r = await page.evaluate(() => {
  const f = document.querySelector('.C-featured');
  const body = f.querySelector('.C-featured__body');
  const meta = f.querySelector('.C-featured__meta');
  const arrow = f.querySelector('.arrow');
  const rect = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.x), w: Math.round(b.width), right: Math.round(b.right) }; };
  return {
    placeholder: document.querySelector('[data-search-input]')?.placeholder,
    featured: rect(f), body: rect(body), meta: rect(meta), arrow: rect(arrow),
    gapBodyToMeta: rect(meta).x - rect(body).right,
    gapMetaToArrow: rect(arrow).x - rect(meta).right,
    featuredTextLines: body.querySelectorAll('*').length,
    hasTags: Boolean(f.textContent.match(/论文写作|适合/)),
    railNoteLinks: [...document.querySelectorAll('.C-rail__note a, .C-rail__foot a')].map((a) => a.textContent.trim()),
  };
});
console.log(JSON.stringify(r, null, 2));
await browser.close();
