// 生成收起过程的时间切片（40 / 90 / 150 / 230ms），以及 hover 前后对比图。
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const base = `file://${resolve('docs/design/ui-refresh/preview')}`;
const out = resolve('reports/ui-audit/motion');
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/scheme-c-motion-2.html`);
await page.waitForTimeout(1000);

const rowBox = await page.evaluate(() => {
  const rect = document.querySelector('.C-row:not([hidden])').getBoundingClientRect();
  return {
    x: Math.round(rect.left - 10),
    y: Math.round(rect.top - 18),
    width: Math.round(rect.width + 20),
    height: Math.round(rect.height + 44),
  };
});

// hover 前 / 后
const before = await page.screenshot({ clip: rowBox });
const point = await page.evaluate(() => {
  const rect = document.querySelector('.C-row:not([hidden])').getBoundingClientRect();
  return { x: Math.round(rect.left + rect.width * 0.32), y: Math.round(rect.top + rect.height / 2) };
});
await page.mouse.move(point.x, point.y);
await page.waitForTimeout(420);
const after = await page.screenshot({ clip: rowBox });

const gap = 18;
await sharp({
  create: { width: rowBox.width, height: rowBox.height * 2 + gap, channels: 3, background: '#fcfcfb' },
})
  .composite([
    { input: before, top: 0, left: 0 },
    { input: after, top: rowBox.height + gap, left: 0 },
  ])
  .webp({ quality: 92 })
  .toFile(`${out}/hover-before-after.webp`);

// 展开一张，再截取收起过程
await page.mouse.click(point.x, point.y);
await page.waitForTimeout(560);
const panelBox = await page.evaluate(() => {
  const rect = document.querySelector('.C-row:not([hidden])').getBoundingClientRect();
  return {
    x: Math.round(rect.left - 10),
    y: Math.round(rect.top - 18),
    width: Math.round(rect.width + 20),
    height: Math.round(rect.height + 44),
  };
});

await page.mouse.click(point.x, point.y);
const frames = [];
const stamps = [40, 90, 150, 230];
let elapsed = 0;
for (const at of stamps) {
  await page.waitForTimeout(at - elapsed);
  elapsed = at;
  frames.push({ at, buffer: await page.screenshot({ clip: panelBox }) });
}

const labelHeight = 34;
const width = panelBox.width;
const height = panelBox.height + labelHeight;
const tiles = await Promise.all(
  frames.map(async (frame) => {
    const label = Buffer.from(
      `<svg width="${width}" height="${labelHeight}"><rect width="100%" height="100%" fill="#fcfcfb"/>
       <text x="14" y="22" font-family="Noto Sans CJK SC" font-size="15" fill="#6b6d71">收起后 ${frame.at} ms</text></svg>`,
    );
    return sharp({
      create: { width, height, channels: 3, background: '#fcfcfb' },
    })
      .composite([
        { input: label, top: 0, left: 0 },
        { input: frame.buffer, top: labelHeight, left: 0 },
      ])
      .png()
      .toBuffer();
  }),
);

// 竖向排列：四帧在聊天里按原宽度显示也能读清标签
const stripWidth = width;
const stripHeight = height * tiles.length + 10 * (tiles.length - 1);

await sharp({
  create: { width: stripWidth, height: stripHeight, channels: 3, background: '#e7e6e1' },
})
  .composite(tiles.map((tile, index) => ({ input: tile, top: index * (height + 10), left: 0 })))
  .png()
  .toBuffer()
  .then((strip) => sharp(strip).resize({ width: Math.round(width * 0.86) }).webp({ quality: 90 }).toFile(`${out}/collapse-timeline.webp`));

console.log(JSON.stringify({ hover: rowBox, panel: panelBox, frames: stamps }));
await browser.close();
