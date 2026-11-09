import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 375, height: 812 } });
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(300);
console.log(JSON.stringify(await p.evaluate(() => {
  const nav = document.querySelector('#ledger-nav');
  const s = getComputedStyle(nav);
  const last = [...nav.querySelectorAll('button')].at(-1);
  return { overflowX: s.overflowX, maskImage: s.maskImage, webkitMask: s.webkitMaskImage, scrollWidth: nav.scrollWidth, clientWidth: nav.clientWidth, lastChipRight: Math.round(last.getBoundingClientRect().right), viewport: innerWidth, focusable: last.tabIndex };
})));
await b.close();
