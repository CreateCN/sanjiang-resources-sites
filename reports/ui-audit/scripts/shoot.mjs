// 视觉审查取证脚本：对若干 URL 在 375 / 768 / 1440 三档宽度下整页截图。
// 用法：node reports/ui-audit/shoot.mjs <outDir> [baseUrl]
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const outDir = resolve(process.argv[2] ?? 'reports/ui-audit/shots');
const base = process.argv[3] ?? 'http://127.0.0.1:4321';
const targets = [
  ['home', '/'],
  ['detail', '/resources/zotero/'],
  ['scenario', '/scenarios/design/'],
  ['guides', '/guides/'],
];
const widths = [375, 768, 1440];
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
for (const [name, path] of targets) {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1 });
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.waitForTimeout(350);
    const png = await page.screenshot({ fullPage: true });
    await sharp(png).webp({ quality: 88, effort: 6 }).toFile(`${outDir}/${name}-${width}.webp`);
    await page.close();
    console.log(`shot ${name}-${width}`);
  }
}
await browser.close();
