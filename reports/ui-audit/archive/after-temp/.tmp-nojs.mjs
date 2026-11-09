import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(300);
console.log(JSON.stringify(await p.evaluate(() => {
  const zot = [...document.querySelectorAll('details[data-resource]')].find((d) => d.querySelector('a[href*="zotero"]'));
  const strip = document.querySelector('[data-featured-strip]');
  const cs = zot ? getComputedStyle(zot) : null;
  return {
    zoteroAttrs: zot ? [...zot.attributes].map((a) => a.name) : null,
    zoteroDisplay: cs?.display, zoteroHiddenAttr: zot?.hidden, zoteroRect: zot ? Math.round(zot.getBoundingClientRect().height) : null,
    stripDisplay: strip ? getComputedStyle(strip).display : null,
    noscriptStyles: [...document.querySelectorAll('noscript')].length,
    visibleRowCountRendered: [...document.querySelectorAll('details[data-resource]')].filter((d) => d.getBoundingClientRect().height > 0).length,
  };
})));
await b.close();
