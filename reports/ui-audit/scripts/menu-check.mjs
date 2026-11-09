// 筛选菜单自检：鼠标、键盘、外部点击、Esc、重置、reduced-motion、三档宽度。
import { chromium } from '@playwright/test';

const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
await page.goto(`${base}/scheme-c-motion-2.html`);
await page.waitForTimeout(800);

const button = page.locator('[data-menu="kind"] [data-menu-button]');
const panel = page.locator('[data-menu="kind"] [data-menu-panel]');

// 1. 键盘打开
await button.focus();
await page.keyboard.press('ArrowDown');
await page.waitForTimeout(220);
const openedByKeyboard = await page.evaluate(() => ({
  open: document.querySelector('[data-menu="kind"]').classList.contains('is-open'),
  focusedPanel: document.activeElement?.getAttribute('role') === 'listbox',
  active: document.querySelector('[data-menu="kind"] [data-menu-panel]').getAttribute('aria-activedescendant'),
}));

// 2. 方向键 + Enter 选中第 4 项（开源工具）
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowDown');
await page.keyboard.press('Enter');
await page.waitForTimeout(500);
const afterSelect = await page.evaluate(() => ({
  open: document.querySelector('[data-menu="kind"]').classList.contains('is-open'),
  label: document.querySelector('[data-menu="kind"] [data-menu-value]').textContent,
  selected: document.querySelector('[data-menu="kind"] [aria-selected="true"]').textContent.trim(),
  focusOnButton: document.activeElement?.hasAttribute('data-menu-button'),
  visibleRows: [...document.querySelectorAll('[data-row]')].filter((row) => !row.hidden).length,
  count: document.querySelector('[data-count]').textContent.trim(),
}));

// 3. 鼠标打开 → Esc 关闭
await button.click();
await page.waitForTimeout(200);
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
const afterEsc = await page.evaluate(() => ({
  open: document.querySelector('[data-menu="kind"]').classList.contains('is-open'),
  focusOnButton: document.activeElement?.hasAttribute('data-menu-button'),
}));

// 4. 打开后点外部关闭
await button.click();
await page.waitForTimeout(200);
await page.mouse.click(700, 120);
await page.waitForTimeout(250);
const afterOutside = await page.evaluate(() =>
  document.querySelector('[data-menu="kind"]').classList.contains('is-open'),
);

// 5. 重置
await page.locator('[data-reset]').first().click();
await page.waitForTimeout(450);
const afterReset = await page.evaluate(() => ({
  kindLabel: document.querySelector('[data-menu="kind"] [data-menu-value]').textContent,
  platformLabel: document.querySelector('[data-menu="platform"] [data-menu-value]').textContent,
  visibleRows: [...document.querySelectorAll('[data-row]')].filter((row) => !row.hidden).length,
}));

// 6. 动画时序：面板与选项
await button.click();
await page.waitForTimeout(40);
const midOpen = await page.evaluate(() => {
  const panelEl = document.querySelector('[data-menu="kind"] [data-menu-panel]');
  return {
    panelOpacity: Number(getComputedStyle(panelEl).opacity).toFixed(2),
    panelTransform: getComputedStyle(panelEl).transform,
    options: [...panelEl.querySelectorAll('[role="option"]')].map((option) =>
      Number(getComputedStyle(option).opacity).toFixed(2),
    ),
  };
});
await page.waitForTimeout(400);
await page.keyboard.press('Escape');

// 7. 三档宽度不溢出
const overflow = {};
for (const width of [375, 768, 1440]) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForTimeout(150);
  await page.locator('[data-menu="kind"] [data-menu-button]').click();
  await page.waitForTimeout(220);
  overflow[width] = await page.evaluate(() => ({
    horizontal: document.documentElement.scrollWidth > window.innerWidth,
    panelFits: (() => {
      const rect = document.querySelector('[data-menu="kind"] [data-menu-panel]').getBoundingClientRect();
      return rect.right <= window.innerWidth && rect.left >= 0;
    })(),
  }));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
}

// 8. reduced motion：无过渡
const reduced = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
await reduced.goto(`${base}/scheme-c-motion-2.html`);
await reduced.waitForTimeout(500);
await reduced.locator('[data-menu="kind"] [data-menu-button]').click();
await reduced.waitForTimeout(60);
const reducedState = await reduced.evaluate(() => {
  const panelEl = document.querySelector('[data-menu="kind"] [data-menu-panel]');
  const option = panelEl.querySelector('[role="option"]');
  return {
    panelOpacity: getComputedStyle(panelEl).opacity,
    panelTransform: getComputedStyle(panelEl).transform,
    optionTransition: getComputedStyle(option).transitionDuration,
    running: document.getAnimations().length,
  };
});

console.log(
  JSON.stringify(
    { openedByKeyboard, afterSelect, afterEsc, afterOutside, afterReset, midOpen, overflow, reducedState, errors },
    null,
    2,
  ),
);
await browser.close();
