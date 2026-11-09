import { chromium } from '@playwright/test';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const out = {};
for (const [w, file] of [[375, 'scheme-c.html'], [375, 'scheme-c-motion-2.html'], [768, 'scheme-c.html']]) {
  const page = await browser.newPage({ viewport: { width: w, height: 812 } });
  await page.goto(`${base}/${file}`);
  await page.waitForTimeout(900);
  out[`${w}-${file}`] = await page.evaluate(() => {
    const brand = document.querySelector('.brand');
    const note = document.querySelector('.C-rail__note');
    const label = document.querySelector('.C-rail__label');
    const foot = document.querySelector('.C-rail__foot');
    return {
      brandAriaLabel: brand?.getAttribute('aria-label'),
      brandInnerText: brand?.innerText.replace(/\s+/g, ' ').trim() ?? null,
      brandMarkAriaHidden: brand?.querySelector('.brand__mark')?.getAttribute('aria-hidden'),
      note: note ? getComputedStyle(note).display : null,
      label: label ? getComputedStyle(label).display : null,
      foot: foot ? getComputedStyle(foot).display : null,
      // 用可访问性树近似：链接的可读文本
      brandLinkText: brand?.textContent.replace(/\s+/g, ' ').trim(),
    };
  });
  await page.close();
}
console.log(JSON.stringify(out, null, 2));
await browser.close();
