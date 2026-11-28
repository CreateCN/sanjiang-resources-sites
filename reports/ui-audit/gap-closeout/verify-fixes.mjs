import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const base = process.env.TEST_BASE_URL ?? 'http://127.0.0.1:4321';
const out = new URL('verify-fixes.json', import.meta.url).pathname;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const report = {};

async function probe(width, height) {
  const context = await browser.newContext({ viewport: { width, height } });
  const page = await context.newPage();
  await page.goto(base, { waitUntil: 'networkidle' });
  const data = await page.evaluate(() => {
    const nav = document.querySelector('#ledger-nav');
    const rail = document.querySelector('.ledger-rail');
    const sponsor = document.querySelector('.ledger-rail > .sponsor-slot');
    const strip = document.querySelector('[data-featured-strip]');
    const rows = [...document.querySelectorAll('#resource-list [data-resource]')];
    const visibleRows = rows.filter((row) => row.getBoundingClientRect().height > 0);
    const chips = [...document.querySelectorAll('.filter-button')].map((el) => {
      const rect = el.getBoundingClientRect();
      return { text: el.textContent.trim().slice(0, 6), left: Math.round(rect.left), right: Math.round(rect.right), visible: rect.width > 0 };
    });
    let sponsorHit = null;
    if (sponsor) {
      const rect = sponsor.getBoundingClientRect();
      const target = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      sponsorHit = { top: Math.round(rect.top), height: Math.round(rect.height), visible: rect.height > 0 && rect.bottom <= innerHeight + 400, hitsSelf: Boolean(target && (target === sponsor || sponsor.contains(target))), label: Boolean(sponsor.querySelector('.sponsor-label')) };
    }
    const homeLinks = [...document.querySelectorAll('a[href="/"]')].filter((el) => el.getBoundingClientRect().width > 0);
    const heading = document.querySelector('h1');
    return {
      innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      pageHeight: document.documentElement.scrollHeight,
      navScrollable: nav ? { clientWidth: Math.round(nav.clientWidth), scrollWidth: Math.round(nav.scrollWidth) } : null,
      chipsAllWithinViewport: chips.every((chip) => chip.right <= innerWidth + 1),
      chips,
      sponsor: sponsorHit,
      railOverflow: rail ? getComputedStyle(rail).overflow : null,
      visibleRows: visibleRows.length,
      firstRowTop: visibleRows[0] ? Math.round(visibleRows[0].getBoundingClientRect().top + scrollY) : null,
      fullyVisibleRows: visibleRows.filter((row) => { const r = row.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).length,
      homeLinks: homeLinks.length,
      homeLinkText: homeLinks[0]?.textContent.trim().slice(0, 8) ?? null,
      stripVisible: strip ? strip.getBoundingClientRect().height > 0 : false,
      listRole: document.querySelector('#resource-list')?.getAttribute('role') ?? null,
      rowRoles: [...new Set(rows.map((row) => row.getAttribute('role')))],
      rowNameSample: rows[0]?.getAttribute('aria-label') ?? null,
      h1Size: heading ? getComputedStyle(heading).fontSize : null,
      platformVisible: visibleRows.some((row) => /Windows|macOS|Linux|Web|iOS|Android/.test(row.innerText)),
    };
  });
  await context.close();
  return data;
}

report.desktop = await probe(1440, 900);
report.tablet = await probe(768, 1024);
report.mobile = await probe(375, 812);
writeFileSync(out, JSON.stringify(report, null, 2));

// reduced motion + focus ring
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const page = await context.newPage();
await page.goto(base, { waitUntil: 'networkidle' });
report.reducedMotion = await page.evaluate(() => document.getAnimations().length);
await page.locator('#search').focus();
await page.keyboard.press('Tab');
report.focusRing = await page.evaluate(() => {
  const active = document.activeElement;
  if (!active) return null;
  const style = getComputedStyle(active);
  return { tag: active.tagName, outlineWidth: style.outlineWidth, outlineStyle: style.outlineStyle, outlineColor: style.outlineColor };
});
// 展开一行，看面板里的平台
const first = page.locator('#resource-list .ledger-row:not([hidden])').first();
await first.locator('summary').click();
report.panel = await first.evaluate((el) => ({ open: el.open, text: el.innerText.replace(/\s+/g, ' ').slice(0, 240), panelHeight: Math.round(el.querySelector('.ledger-row__panelwrap').getBoundingClientRect().height) }));
await context.close();
await browser.close();

writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
