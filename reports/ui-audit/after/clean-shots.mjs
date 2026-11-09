import { chromium } from '@playwright/test';
const base = 'http://127.0.0.1:4517';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--force-color-profile=srgb'] });
const out = {};
for (const [w, h] of [[375, 812], [768, 1024], [1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.goto(base + '/', { waitUntil: 'load' });
  await p.waitForTimeout(500);
  await p.evaluate(() => document.activeElement?.blur());
  await p.screenshot({ path: `reports/ui-audit/after/clean-${w}.png`, fullPage: true });
  out[w] = await p.evaluate(() => {
    const edges = () => {
      const head = [...document.querySelectorAll('.ledger-thead > *')].map((e) => Math.round(e.getBoundingClientRect().left));
      const row = document.querySelector('details[data-resource]:not([hidden]) summary');
      const cells = [...row.children].map((e) => Math.round(e.getBoundingClientRect().left));
      return { head, cells };
    };
    const t = document.querySelector('.ledger-thead');
    return { aligned: edges(), theadVisible: t ? getComputedStyle(t).display !== 'none' : false, pageHeight: document.documentElement.scrollHeight };
  });
  // 焦点态截图（Tab 到第一个分类按钮）
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  await p.keyboard.press('Tab');
  await p.screenshot({ path: `reports/ui-audit/after/focus-${w}.png`, fullPage: false });
  await p.close();
}
console.log(JSON.stringify(out, null, 1));
await b.close();
