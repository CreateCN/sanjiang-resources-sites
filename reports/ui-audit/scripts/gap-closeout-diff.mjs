#!/usr/bin/env node
/**
 * 收口探针对比：node gap-closeout-diff.mjs --before <dirA> --after <dirB> [--shots]
 * 输出 metrics.json（高度/CSS/死规则差值）与 stylediff.json（计算样式差异明细）。
 * --shots 时用 sharp 逐像素比截图，输出 shotdiff.json。
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const argv = process.argv.slice(2);
const arg = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : null; };
const before = arg('--before'), after = arg('--after');
if (!before || !after) { console.error('用法: --before <dir> --after <dir> [--shots]'); process.exit(2); }

const load = (dir) => ({
  probe: JSON.parse(readFileSync(join(dir, 'probe.json'), 'utf8')),
  styles: JSON.parse(gunzipSync(readFileSync(join(dir, 'styles.json.gz'))).toString('utf8')),
});
const A = load(before), B = load(after);
const keyOf = (p) => `${p.key}@${p.width}`;
const aMap = new Map(A.probe.pages.map((p) => [keyOf(p), p]));
const bMap = new Map(B.probe.pages.map((p) => [keyOf(p), p]));

const metrics = [];
for (const [k, a] of aMap) {
  const b = bMap.get(k);
  if (!b) { metrics.push({ key: k, missing: 'after' }); continue; }
  metrics.push({
    key: k,
    height: [a.pageHeight, b.pageHeight, b.pageHeight - a.pageHeight],
    overflow: [a.overflow, b.overflow],
    cssRawBytes: [a.cssRawBytes, b.cssRawBytes, b.cssRawBytes - a.cssRawBytes],
    deadPct: [a.cssom.deadPct, b.cssom.deadPct],
    deadRules: [a.cssom.dead, b.cssom.dead],
    totalRules: [a.cssom.total, b.cssom.total],
    home: a.home && b.home ? {
      fullyVisibleRows: [a.home.fullyVisibleRows, b.home.fullyVisibleRows],
      firstRowTop: [a.home.firstRowTop, b.home.firstRowTop],
      sponsors: [a.home.sponsors, b.home.sponsors],
    } : undefined,
    consoleErrors: b.consoleErrors,
  });
}

const props = A.probe.meta.props; // 属性名数组（旧版探针只存数量时退化为索引）
const propName = (i) => (Array.isArray(props) ? props[i] : `prop#${i}`);
const styleDiffs = [];
for (const k of Object.keys(A.styles)) {
  const sa = A.styles[k], sb = B.styles[k];
  if (!sb) { styleDiffs.push({ key: k, missing: 'after' }); continue; }
  const keysA = Object.keys(sa), keysB = Object.keys(sb);
  if (keysA.length !== keysB.length) styleDiffs.push({ key: k, elementCount: [keysA.length, keysB.length] });
  for (const el of keysA) {
    if (!(el in sb)) { styleDiffs.push({ key: k, el, missing: 'after' }); continue; }
    if (sa[el] !== sb[el]) {
      const va = sa[el].split('|'), vb = sb[el].split('|');
      const changed = [];
      // 属性名清单与探针一致；从 probe.meta 无法取名字时按索引报告
      va.forEach((v, i) => { if (v !== vb[i]) changed.push({ prop: propName(i), before: v, after: vb[i] }); });
      styleDiffs.push({ key: k, el, changed: changed.slice(0, 12), changedCount: changed.length });
    }
  }
  for (const el of keysB) if (!(el in sa)) styleDiffs.push({ key: k, el, missing: 'before' });
}

const result = { before, after, metrics, styleDiffCount: styleDiffs.length, styleDiffs: styleDiffs.slice(0, 60) };
writeFileSync(join(after, 'diff.json'), JSON.stringify(result, null, 1));

if (argv.includes('--shots')) {
  const sharp = (await import('sharp')).default;
  const shotDiff = [];
  const dirA = join(before, 'shots'), dirB = join(after, 'shots');
  if (existsSync(dirA) && existsSync(dirB)) {
    for (const f of readdirSync(dirA)) {
      if (!f.endsWith('.png') || !existsSync(join(dirB, f))) continue;
      const [ra, rb] = await Promise.all([
        sharp(join(dirA, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
        sharp(join(dirB, f)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
      ]);
      if (ra.info.width !== rb.info.width || ra.info.height !== rb.info.height) {
        shotDiff.push({ file: f, size: [[ra.info.width, ra.info.height], [rb.info.width, rb.info.height]] });
        continue;
      }
      let diff = 0;
      for (let i = 0; i < ra.data.length; i += 4) {
        if (ra.data[i] !== rb.data[i] || ra.data[i + 1] !== rb.data[i + 1] || ra.data[i + 2] !== rb.data[i + 2]) diff += 1;
      }
      shotDiff.push({ file: f, diffPixels: diff, totalPixels: ra.info.width * ra.info.height });
    }
  }
  result.shotDiff = shotDiff;
  writeFileSync(join(after, 'diff.json'), JSON.stringify(result, null, 1));
}

const badHeight = metrics.filter((m) => m.height && m.height[2] !== 0);
const badStyle = styleDiffs.length;
console.log(JSON.stringify({
  pages: metrics.length,
  heightChanges: badHeight.map((m) => ({ key: m.key, delta: m.height[2] })),
  styleDiffCount: badStyle,
  shotDiffPixels: result.shotDiff ? result.shotDiff.reduce((n, s) => n + (s.diffPixels ?? 0), 0) : 'skipped',
}, null, 1));