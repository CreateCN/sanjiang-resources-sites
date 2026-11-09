// 录分类切换：药丸滑动 + 行淡入。
import { chromium } from '@playwright/test';
import { mkdirSync, copyFileSync } from 'node:fs';

const outDir = '/tmp/mv';
mkdirSync(outDir, { recursive: true });
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: outDir, size: { width: 1440, height: 900 } },
});
const page = await context.newPage();
await page.goto(`${base}/scheme-c-motion-2.html`);
await page.waitForTimeout(1300);

const clickCategory = async (index, wait = 1100) => {
  const point = await page.evaluate((i) => {
    const button = document.querySelectorAll('.C-nav button')[i];
    const rect = button.getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width * 0.55), y: Math.round(rect.top + rect.height / 2) };
  }, index);
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(280);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(wait);
};

await clickCategory(1);
await clickCategory(3);
await clickCategory(0, 1400);

const video = page.video();
await context.close();
copyFileSync(await video.path(), `${outDir}/category.webm`);
console.log('recorded category');
await browser.close();
