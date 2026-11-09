// 只录悬停：用来对比"上浮 150ms"与"下划线 280ms"的先后顺序。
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
await page.waitForTimeout(1200);
await page.evaluate(() => window.scrollTo(0, 0));
const point = await page.evaluate(() => {
  const rect = document.querySelector('.C-row:not([hidden])').getBoundingClientRect();
  return { x: Math.round(rect.left + rect.width * 0.3), y: Math.round(rect.top + rect.height / 2) };
});
await page.mouse.move(point.x, point.y);
await page.waitForTimeout(900);
await page.mouse.move(point.x, point.y + 120);
await page.waitForTimeout(500);
const video = page.video();
await context.close();
copyFileSync(await video.path(), `${outDir}/hover.webm`);
console.log('recorded hover');
await browser.close();
