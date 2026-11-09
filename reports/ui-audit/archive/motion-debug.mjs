import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
for (const level of [1, 2, 3]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${base}/scheme-c-motion-${level}.html`);
  await page.waitForTimeout(140);
  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('#catalog-rows .C-row')].slice(0, 5).map((row) => ({
      opacity: Number(getComputedStyle(row).opacity).toFixed(2),
      delay: row.style.getPropertyValue('--m-delay'),
      isIn: row.classList.contains('is-in'),
      transition: getComputedStyle(row).transitionDuration,
      transitionDelay: getComputedStyle(row).transitionDelay,
    })),
  );
  console.log('level', level, JSON.stringify(rows));
  await page.close();
}
await browser.close();
