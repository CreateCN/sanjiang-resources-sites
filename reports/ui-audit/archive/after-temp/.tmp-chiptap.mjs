import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(400);
const r = await p.evaluate(() => {
  const chips = [...document.querySelectorAll('.filter-button')];
  const info = chips.map((c) => { const b = c.getBoundingClientRect(); return { text: c.innerText.replace(/\s+/g, ' ').trim(), left: Math.round(b.left), right: Math.round(b.right), visible: b.left >= 0 && b.right <= innerWidth }; });
  const at350 = document.elementFromPoint(350, 22);
  // 尝试用滚轮/触摸横向滚动 nav
  const nav = document.querySelector('#ledger-nav');
  nav.scrollLeft = 300;
  const afterScroll = { scrollLeft: nav.scrollLeft, chips: [...nav.querySelectorAll('button')].map((c) => Math.round(c.getBoundingClientRect().left)) };
  return { viewport: innerWidth, chips: info, elementAt350: at350 ? at350.tagName + '.' + (typeof at350.className === 'string' ? at350.className : '') : null, navScrollable: nav.scrollWidth > nav.clientWidth, afterScroll };
});
console.log(JSON.stringify(r, null, 1));
// 真实点击第 6 个分类，看是否真的能筛
try {
  const chip = p.locator('.filter-button').nth(5);
  await chip.scrollIntoViewIfNeeded();
  await chip.click({ timeout: 3000 });
  await p.waitForTimeout(400);
  console.log('click6 ->', await p.evaluate(() => ({ count: document.querySelector('#result-count').textContent, pressed: [...document.querySelectorAll('.filter-button')].filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.innerText.replace(/\s+/g, ' ').trim()), scrollX: Math.round(window.scrollX) })));
} catch (e) { console.log('click6 failed:', e.message.split('\n')[0]); }
await p.screenshot({ path: 'reports/ui-audit/after/chiptap-375.png', fullPage: false });
await b.close();
