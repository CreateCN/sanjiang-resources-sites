import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
for (const width of [375, 768, 1440]) {
  const page = await browser.newPage({ viewport: { width, height: width === 375 ? 812 : 900 } });
  await page.goto('http://127.0.0.1:4530/', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  const info = await page.evaluate(() => {
    const rail = document.querySelector('.ledger-rail');
    const sponsor = document.querySelector('.sponsor-sidebar');
    const toolbar = document.querySelector('.ledger-toolbar');
    const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height) }; };
    const ra = rect(rail), sa = rect(sponsor), ta = rect(toolbar);
    const overlap = (a, b) => (a && b && a.top < b.bottom && b.top < a.bottom && a.left < b.right && b.left < a.right) ? { y: Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top), x: Math.min(a.right, b.right) - Math.max(a.left, b.left) } : null;
    const rs = getComputedStyle(rail), ss = getComputedStyle(sponsor);
    // 命中测试：sponsor 中心点最上层元素是不是 sponsor 自己
    let hit = null;
    if (sponsor) { const r = sponsor.getBoundingClientRect(); const el = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + Math.min(20, r.height / 2))); hit = el ? { tag: el.tagName, cls: typeof el.className === 'string' ? el.className.slice(0, 60) : '', insideSponsor: sponsor.contains(el) } : null; }
    return { width: innerWidth, rail: ra, sponsor: sa, toolbar: ta, railOverflow: rs.overflow, railPosition: rs.position, railZ: rs.zIndex, sponsorDisplay: ss.display, overlapSponsorToolbar: overlap(sa, ta), sponsorOutsideRail: sa && ra ? sa.bottom > ra.bottom + 1 : null, hitTestTopOfSponsor: hit, scrollY: 0 };
  });
  console.log(JSON.stringify({ width, ...info }));
  // 滚动后是否被吸顶工具条遮住
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => {
    const sponsor = document.querySelector('.sponsor-sidebar');
    const toolbar = document.querySelector('.ledger-toolbar');
    const r = (el) => el ? el.getBoundingClientRect() : null;
    const s = r(sponsor), t = r(toolbar);
    if (!s || !t) return null;
    const el = document.elementFromPoint(Math.round(s.left + s.width / 2), Math.round(s.top + Math.min(20, s.height / 2)));
    return { sponsorTop: Math.round(s.top), sponsorBottom: Math.round(s.bottom), toolbarBottom: Math.round(t.bottom), covered: s.top < t.bottom, topElement: el ? el.tagName + '.' + (typeof el.className === 'string' ? el.className.slice(0, 40) : '') : null, scrollY: Math.round(window.scrollY) };
  });
  console.log(JSON.stringify({ width, afterScroll: after }));
  await page.screenshot({ path: `reports/ui-audit/after/sponsor-${width}.png`, fullPage: false });
  await page.close();
}
await browser.close();
