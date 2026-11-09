// 顶部布局自检（原型页）：手机端分类并入吸顶工具栏、无夹层空白；平板/桌面侧栏保留。
import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const UA =
  'Mozilla/5.0 (Linux; Android 14; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';
const browser = await chromium.launch();
const results = [];

for (const width of [375, 393, 412, 430, 768, 1440]) {
  const page = await browser.newPage({
    viewport: { width, height: 915 },
    isMobile: width <= 600,
    hasTouch: width <= 600,
    deviceScaleFactor: width <= 600 ? 3 : 2,
    userAgent: width <= 600 ? UA : undefined,
  });
  await page.goto(`${base}/scheme-c-motion-2.html`);
  await page.waitForTimeout(700);

  const state = await page.evaluate(() => {
    const rail = document.querySelector('.C-rail');
    const toolbar = document.querySelector('.C-toolbar');
    const nav = document.querySelector('.C-nav');
    const chipsWrapper = document.querySelector('.C-toolbar__chips');
    const railRect = rail.getBoundingClientRect();
    const toolbarRect = toolbar.getBoundingClientRect();
    const mobile = window.matchMedia('(max-width: 600px)').matches;
    return {
      mode: mobile ? 'mobile' : 'wide',
      railDisplay: getComputedStyle(rail).display,
      chipsInToolbar: Boolean(chipsWrapper),
      toolbarTop: Math.round(toolbarRect.top),
      toolbarHeight: Math.round(toolbarRect.height),
      // 仅堆叠布局（手机）才比较"侧栏底 → 工具栏顶"的间隙
      gap: mobile ? Math.round(toolbarRect.top - railRect.bottom) : null,
      horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
      navScrollable: nav.scrollWidth > nav.clientWidth,
    };
  });

  results.push({ width, ...state });
  await page.close();
}

await browser.close();
console.log(JSON.stringify(results, null, 2));
