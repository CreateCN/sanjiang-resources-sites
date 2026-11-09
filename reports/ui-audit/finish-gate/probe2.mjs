import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const base = `file://${process.cwd()}/docs/design/ui-refresh/preview`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
await page.goto(`${base}/scheme-c.html`);
await page.waitForTimeout(900);
const rows = page.locator('#catalog-rows .C-row:not([hidden])');
const n = await rows.count();
const panels = [];
for (let i = 0; i < n; i++) {
  const row = rows.nth(i);
  await row.locator('summary').click();
  await page.waitForTimeout(60);
  panels.push(await row.evaluate((el) => ({
    name: el.querySelector('.C-row__name strong')?.textContent.trim(),
    cost: el.querySelectorAll('.C-row__cell')[0]?.textContent.trim(),
    platform: el.querySelectorAll('.C-row__cell')[1]?.textContent.trim(),
    facts: [...el.querySelectorAll('.C-panel__facts > div')].map((d) => `${d.querySelector('dt')?.textContent.trim()} = ${d.querySelector('dd')?.textContent.trim().slice(0, 40)}`),
  })));
}
// 列取值分布（视觉层）
const columns = await page.evaluate(() => {
  const out = { cost: {}, platform: {}, state: {} };
  for (const row of document.querySelectorAll('#catalog-rows .C-row')) {
    const cells = row.querySelectorAll('.C-row__cell');
    const c = cells[0]?.textContent.trim() ?? '';
    const p = cells[1]?.textContent.trim() ?? '';
    const s = row.querySelector('.C-row__state')?.textContent.trim() ?? '';
    out.cost[c] = (out.cost[c] || 0) + 1;
    out.platform[p] = (out.platform[p] || 0) + 1;
    out.state[s] = (out.state[s] || 0) + 1;
  }
  return out;
});
const emptyState = await page.evaluate(() => {
  const steps = [...document.querySelectorAll('.empty__steps li')].map((li) => li.textContent.replace(/\s+/g, ' ').trim());
  return { steps };
});
writeFileSync('reports/ui-audit/finish-gate/panels.json', JSON.stringify({ panels, columns, emptyState }, null, 2));
console.log(JSON.stringify({ columns, emptyState, sample: panels.slice(0, 3) }, null, 2));
await browser.close();
