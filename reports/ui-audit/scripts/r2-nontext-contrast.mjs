#!/usr/bin/env node
/**
 * 非文本对比度实测（WCAG 1.4.11 / 2.4.11）：控件边界、焦点环、状态圆点。
 *
 *   node reports/ui-audit/scripts/r2-nontext-contrast.mjs --base http://127.0.0.1:4398 \
 *     --out reports/ui-audit/r2-reality/before/nontext.json
 *
 * 为什么单独一个脚本：正文对比度（1.4.3）测的是文字色对背景；控件边框（1.4.11）
 * 测的是"相邻两块色"的 3:1，焦点环测的是"环色对环外背景"的 3:1。三者不能混。
 * 口径：边框取其四边中最差的一边；背景取"控件自身底色"与"父级底色"两者中更差的。
 */
import { chromium } from '@playwright/test';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 && argv[index + 1] ? argv[index + 1] : fallback;
};
const BASE = option('base', 'http://127.0.0.1:4321').replace(/\/$/, '');
const OUT = option('out', 'reports/ui-audit/r2-reality/nontext.json');
const PAGES = (option('pages', '/,/feedback/,/resources/zotero/,/guides/writing-report-with-zotero/')).split(',');

const PROBE = () => {
  const parse = (value) => {
    const match = (value ?? '').match(/rgba?\(([^)]+)\)/);
    if (!match) return null;
    const parts = match[1].split(/[,/\s]+/).filter(Boolean).map(Number);
    return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
  };
  const over = (src, dst) => {
    const a = src[3];
    return [0, 1, 2].map((i) => Math.round(src[i] * a + dst[i] * (1 - a))).concat(1);
  };
  const ch = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const lum = (rgb) => 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2]);
  const ratio = (a, b) => { const la = lum(a); const lb = lum(b); const [hi, lo] = la > lb ? [la, lb] : [lb, la]; return (hi + 0.05) / (lo + 0.05); };
  const hex = (rgb) => '#' + [0, 1, 2].map((i) => Math.max(0, Math.min(255, Math.round(rgb[i]))).toString(16).padStart(2, '0')).join('');

  const bgOf = (el) => {
    const chain = [];
    for (let node = el; node instanceof Element; node = node.parentElement) {
      const s = getComputedStyle(node);
      const c = parse(s.backgroundColor);
      if (c && c[3] > 0.001) { chain.push(c); if (c[3] >= 0.999) break; }
    }
    if (!chain.length) return [255, 255, 255, 1];
    let out = chain[chain.length - 1];
    for (let i = chain.length - 2; i >= 0; i -= 1) out = over(chain[i], out);
    return over(out, [255, 255, 255, 1]);
  };
  const path = (el) => {
    const parts = [];
    for (let node = el; node instanceof Element && parts.length < 3; node = node.parentElement) {
      const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
      parts.unshift(node.tagName.toLowerCase() + (cls ? '.' + cls : ''));
    }
    return parts.join(' > ');
  };

  // ---- 1. 控件边界 ----
  const controls = [];
  for (const el of document.querySelectorAll('input,select,textarea,button,.field input,.field select,.field textarea')) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) continue;
    const s = getComputedStyle(el);
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => ({
      side,
      width: parseFloat(s[`border${side}Width`]) || 0,
      color: parse(s[`border${side}Color`]),
      style: s[`border${side}Style`],
    }));
    const drawn = sides.filter((side) => side.width > 0 && side.style !== 'none' && side.color && side.color[3] > 0.01);
    if (!drawn.length) { controls.push({ selector: path(el), kind: el.tagName.toLowerCase(), type: el.getAttribute('type') ?? '', border: null, note: 'no-border' }); continue; }
    const ownBg = bgOf(el);
    const parentBg = el.parentElement ? bgOf(el.parentElement) : [255, 255, 255, 1];
    let worst = null;
    for (const side of drawn) {
      const color = side.color[3] < 0.999 ? over(side.color, ownBg) : side.color;
      for (const [where, bg] of [['self', ownBg], ['parent', parentBg]]) {
        const value = ratio(color, bg);
        if (!worst || value < worst.ratio) worst = { border: hex(color), against: where, bg: hex(bg), ratio: Number(value.toFixed(2)), width: side.width };
      }
    }
    controls.push({ selector: path(el), kind: el.tagName.toLowerCase(), type: el.getAttribute('type') ?? '', bg: hex(ownBg), border: worst });
  }

  // ---- 2. 焦点环 ----
  const rings = [];
  const focusables = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])')].slice(0, 12);
  for (const el of focusables) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) continue;
    el.focus({ preventScroll: true });
    const s = getComputedStyle(el);
    const outerBg = el.parentElement ? bgOf(el.parentElement) : [255, 255, 255, 1];
    const outlineColor = parse(s.outlineColor);
    const width = parseFloat(s.outlineWidth) || 0;
    const hasOutline = width >= 1 && s.outlineStyle !== 'none' && outlineColor;
    let ringRatio = null;
    if (hasOutline) {
      const color = outlineColor[3] < 0.999 ? over(outlineColor, outerBg) : outlineColor;
      ringRatio = Number(ratio(color, outerBg).toFixed(2));
    }
    rings.push({
      selector: path(el),
      name: (el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30),
      outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`,
      offset: s.outlineOffset,
      boxShadow: s.boxShadow === 'none' ? 'none' : s.boxShadow.slice(0, 60),
      ringContrast: ringRatio,
      indicator: hasOutline ? 'outline' : (s.boxShadow !== 'none' ? 'box-shadow' : 'none'),
    });
    el.blur();
  }

  // ---- 3. 状态圆点 / 徽标色块 ----
  const dots = [];
  for (const el of document.querySelectorAll('[class*="dot"],[class*="badge"],[class*="state"],[class*="chip"]')) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4 || rect.width > 400) continue;
    const s = getComputedStyle(el);
    const fg = parse(s.backgroundColor);
    if (!fg || fg[3] < 0.01) continue;
    const bg = bgOf(el.parentElement ?? el);
    dots.push({ selector: path(el), size: `${Math.round(rect.width)}x${Math.round(rect.height)}`, bg: hex(fg), against: hex(bg), ratio: Number(ratio(fg[3] < 0.999 ? over(fg, bg) : fg, bg).toFixed(2)) });
  }

  return { url: location.pathname, controls, rings, dots };
};

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const result = { base: BASE, at: new Date().toISOString(), chromium: browser.version(), pages: [] };
for (const path of PAGES) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${BASE}${path}`, { waitUntil: 'load' }).catch(() => {});
  await page.waitForTimeout(300);
  const probe = await page.evaluate(PROBE);
  result.pages.push(probe);
  await page.close();
}
await browser.close();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(result, null, 2));
for (const p of result.pages) {
  console.log(`\n## ${p.url}`);
  for (const c of p.controls) console.log(' control', c.selector, c.kind, c.type, c.border ? `${c.border.border} vs ${c.border.against} ${c.border.bg} = ${c.border.ratio}` : c.note);
  for (const r of p.rings) console.log(' ring   ', r.selector, r.indicator, r.outline, 'contrast=', r.ringContrast);
  const worst = p.dots.filter((d) => d.ratio < 3);
  if (worst.length) for (const d of worst) console.log(' dot    ', d.selector, d.size, d.bg, 'vs', d.against, '=', d.ratio);
}
console.log('\nwritten:', OUT);
