// 三套方案 × 三档宽度截图，用于评审对比。
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve('docs/design/ui-refresh/prototype');
const outDir = resolve('reports/ui-audit/prototype');
const widths = [375, 768, 1440];
const variants = [
  ['a', 'full'],
  ['b', 'full'],
  ['c', 'full'],
  ['a', 'few'],
  ['b', 'few'],
  ['c', 'few'],
  ['b', 'empty'],
  ['c', 'empty'],
];
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const errors = [];
for (const [scheme, n] of variants) {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    page.on('pageerror', (error) => errors.push(`${scheme}/${n}/${width}: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`${scheme}/${n}/${width} console: ${message.text()}`);
    });
    await page.goto(`file://${root}/index.html?scheme=${scheme}&n=${n}`, { waitUntil: 'load' });
    await page.addStyleTag({ content: '.switcher{display:none!important}' });
    await page.waitForTimeout(200);
    const name = `${scheme}-${n}-${width}`;
    const png = await page.screenshot({ fullPage: true });
    await sharp(png).webp({ quality: 88, effort: 6 }).toFile(`${outDir}/${name}.webp`);
    console.log('shot', name);
    await page.close();
  }
}
await browser.close();
if (errors.length) {
  console.error('ERRORS:\n' + errors.join('\n'));
  process.exitCode = 1;
}
