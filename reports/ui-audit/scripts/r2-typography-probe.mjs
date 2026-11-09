/**
 * R2 · 非目录页排版基线探针（只读，不改仓库）
 * ---------------------------------------------------------------------------
 * 目的：量出 R1 之后 8 个前台页面在"字号 / 行宽 / 焦点环 / 页高"上的实际口径，
 *      作为 07-r2-visual-system.md 的证据。断言一律不做，只打印。
 *
 * 用法：
 *   ASTRO_TELEMETRY_DISABLED=1 npx astro build
 *   PORT=4599 HOST=127.0.0.1 node ./dist/server/entry.mjs &
 *   node reports/ui-audit/scripts/r2-typography-probe.mjs [baseUrl] [outJson]
 *
 * 口径：
 *   em  = 元素内容宽度 / 字号。中文 1 字 = 1em，所以 em 同时是"每行几个汉字"；
 *         用 em 而不是 ch，是因为 ch 由"0"字形宽度决定，换字体就漂。
 *   docH= 文档滚动高度；ovf = 横向溢出像素。
 */
import { chromium } from '@playwright/test';
import { existsSync, writeFileSync } from 'node:fs';

const base = process.argv[2] ?? 'http://127.0.0.1:4599';
const outPath = process.argv[3];
const pages = ['/', '/resources/zotero/', '/scenarios/writing/', '/guides/', '/about/', '/updates/', '/feedback/', '/resources/does-not-exist/'];
const widths = [375, 768, 1440];

const browser = await chromium.launch({
  executablePath: existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : chromium.executablePath(),
  headless: true,
  args: ['--no-sandbox', '--force-color-profile=srgb'],
});

const rows = [];
for (const width of widths) {
  const context = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await context.newPage();
  for (const path of pages) {
    const response = await page.goto(base + path, { waitUntil: 'load' });
    const metrics = await page.evaluate(() => {
      const box = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        const size = parseFloat(style.fontSize);
        return {
          selector,
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          fontSize: +size.toFixed(2),
          em: +(rect.width / size).toFixed(1),
          lineHeight: style.lineHeight,
          weight: style.fontWeight,
          color: style.color,
          background: style.backgroundColor,
          radius: style.borderRadius,
        };
      };
      const firstLink = document.querySelector('.page-shell a, .ledger-main a');
      if (firstLink) firstLink.focus();
      const ringStyle = firstLink ? getComputedStyle(firstLink) : null;
      return {
        h1: box('h1'),
        lead: box('.ledger-intro p') ?? box('.page-lead') ?? box('.detail-summary'),
        prose: box('.prose-section p') ?? box('.markdown-body p') ?? box('.detail-body p') ?? box('#conditions dd'),
        factsLabel: box('.facts dt') ?? box('.ledger-panel__facts dt'),
        navLink: box('.detail-nav a'),
        primaryButton: box('.portal-button') ?? box('.ledger-btn--primary'),
        focusRing: ringStyle ? `${ringStyle.outlineWidth} ${ringStyle.outlineStyle} offset=${ringStyle.outlineOffset} ${ringStyle.outlineColor}` : null,
        docHeight: Math.round(document.documentElement.scrollHeight),
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        sectionGaps: [...document.querySelectorAll('.prose-section')].map((element) => Math.round(parseFloat(getComputedStyle(element).marginBlockStart))),
      };
    });
    rows.push({ width, path, status: response.status(), ...metrics });
    console.log(`${width} ${path.padEnd(32)} h1=${metrics.h1?.fontSize ?? '-'} lead=${metrics.lead?.em ?? '-'}em prose=${metrics.prose?.em ?? '-'}em docH=${metrics.docHeight} ovf=${metrics.overflowX} ring=${metrics.focusRing}`);
  }
  await context.close();
}

if (outPath) writeFileSync(outPath, `${JSON.stringify({ base, at: new Date().toISOString(), rows }, null, 1)}\n`);
await browser.close();
