// 示例页截图：三档宽度整页 + 1440 首屏裁切，供文档与评审对比。
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const base = `file://${resolve('docs/design/ui-refresh/preview')}`;
const out = resolve('reports/ui-audit/preview');
mkdirSync(out, { recursive: true });

const pages = [
  ['scheme-a', '全站索引'],
  ['scheme-b', '期刊'],
  ['scheme-c', '档案'],
  ['scheme-b-media', '期刊（精选配图）'],
  ['scheme-c-media', '档案（精选配图）'],
];
const widths = [375, 768, 1440];

const browser = await chromium.launch();
const errors = [];
for (const [name] of pages) {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on('pageerror', (error) => errors.push(`${name}@${width}: ${error.message}`));
    await page.goto(`${base}/${name}.html`, { waitUntil: 'load' });
    await page.waitForTimeout(200);
    const shot = await page.screenshot({ fullPage: true });
    await sharp(shot).webp({ quality: 88, effort: 6 }).toFile(`${out}/${name}-${width}.webp`);
    if (width === 1440) {
      const fold = await page.screenshot({ clip: { x: 0, y: 0, width, height: 900 } });
      await sharp(fold).webp({ quality: 90, effort: 6 }).toFile(`${out}/${name}-fold.webp`);
    }
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(`${name}-${width}`, overflow === 0 ? 'ok' : `overflow ${overflow}px`);
    await page.close();
  }
}
await browser.close();
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
