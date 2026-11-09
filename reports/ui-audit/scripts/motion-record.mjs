// 录制三档动效的演示片段：入场 → 展开 → 收起 → 分类筛选 → 搜索。
// 输出到 /tmp/mv/level-N.webm，由 ffmpeg 再转 mp4 / gif。
import { chromium } from '@playwright/test';
import { mkdirSync, copyFileSync } from 'node:fs';

const outDir = '/tmp/mv';
mkdirSync(outDir, { recursive: true });
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();

for (const level of [1, 2, 3]) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: outDir, size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();
  await page.goto(`${base}/scheme-c-motion-${level}.html`);
  await page.waitForTimeout(1400);
  await page.evaluate(() => window.scrollTo(0, 0));
  // 用坐标悬停/点击，避免 locator 自动滚动把演示画面带走
  const point = await page.evaluate(() => {
    const row = document.querySelector('.C-row:not([hidden])');
    const rect = row.getBoundingClientRect();
    return { x: Math.round(rect.left + rect.width * 0.35), y: Math.round(rect.top + rect.height / 2) };
  });
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(700);
  await page.mouse.move(point.x, point.y + 66);
  await page.waitForTimeout(500);
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(220);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(1000);
  await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(700);
  await page.locator('[data-cat-btn]').nth(2).click();
  await page.waitForTimeout(1000);
  await page.locator('[data-cat-btn]').first().click();
  await page.waitForTimeout(800);
  await page.fill('[data-search-input]', '论文');
  await page.waitForTimeout(1000);
  const video = page.video();
  await context.close();
  copyFileSync(await video.path(), `${outDir}/level-${level}.webm`);
  console.log('recorded level', level);
}
await browser.close();
