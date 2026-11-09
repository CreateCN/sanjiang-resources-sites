// 录筛选菜单：打开 → 方向键 → 选中 → 再打开平台菜单。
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

const kindButton = page.locator('[data-menu="kind"] [data-menu-button]');
await kindButton.click();
await page.waitForTimeout(750);
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(500);
await page.keyboard.press('Enter');
await page.waitForTimeout(900);

const platformButton = page.locator('[data-menu="platform"] [data-menu-button]');
await platformButton.click();
await page.waitForTimeout(700);
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(400);
await page.keyboard.press('Escape');
await page.waitForTimeout(600);

const video = page.video();
await context.close();
copyFileSync(await video.path(), `${outDir}/menu.webm`);
console.log('recorded menu');
await browser.close();
