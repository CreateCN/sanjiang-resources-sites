import { chromium } from '@playwright/test';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://127.0.0.1:4517/', { waitUntil: 'load' });
await p.waitForTimeout(300);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Accessibility.enable');
const tree = await cdp.send('Accessibility.getFullAXTree');
const discs = tree.nodes.filter((n) => n.role?.value === 'DisclosureTriangle').map((n) => ({ name: n.name?.value ?? '', len: (n.name?.value ?? '').length, expanded: n.properties?.find((x) => x.name === 'expanded')?.value?.value }));
console.log(JSON.stringify({
  dups: await p.evaluate(() => {
    const ids = [...document.querySelectorAll('[data-resource]')].map((e) => e.querySelector('a[href^="/resources/"]')?.getAttribute('href'));
    const counts = ids.reduce((m, id) => ((m[id] = (m[id] ?? 0) + 1), m), {});
    return { total: ids.length, duplicated: Object.entries(counts).filter(([, n]) => n > 1) };
  }),
  axRowNames: discs.slice(0, 3),
  nameLengths: discs.map((d) => d.len),
  listRoles: tree.nodes.filter((n) => ['list', 'listitem'].includes(n.role?.value)).map((n) => n.role.value).length,
}, null, 1));
await b.close();
