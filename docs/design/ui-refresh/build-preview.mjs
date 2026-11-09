#!/usr/bin/env node
/**
 * 把交互原型打包成三个「单文件示例页」。
 *
 * 目的：评审时不需要起服务器、也不需要懂查询参数——双击 preview/scheme-*.html 就能看到一个完整方案。
 * 数据、样式、脚本全部内联，唯一的外部依赖是 prototype/img/ 下的两张示意截图。
 *
 * 用法：node docs/design/ui-refresh/build-preview.mjs
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('./', import.meta.url));
const prototype = join(root, 'prototype');
const motionDir = join(root, 'motion');
const previewDir = join(root, 'preview');

const { createHash } = await import('node:crypto');
const css = await readFile(join(prototype, 'prototype.css'), 'utf8');
const data = await readFile(join(prototype, 'data.js'), 'utf8');
const app = await readFile(join(prototype, 'app.js'), 'utf8');
const motionCss = (await readFile(join(motionDir, 'motion.css'), 'utf8')).replace(
  '@import url("../prototype/prototype.css");',
  '',
);
const motionApp = await readFile(join(motionDir, 'app.js'), 'utf8');
const BUILD = createHash('sha256').update(css + motionCss + app + motionApp).digest('hex').slice(0, 8);

// 示例页在 preview/ 里，图片相对路径上移一层。
const appForPreview = app.replaceAll("'./img/", "'../prototype/img/");

const SCHEMES = {
  a: {
    file: 'scheme-a.html',
    title: '示例 A · 索引',
    lead: '搜索 + 对齐目录表，精选作为加权首行。密度最高，适合资源持续增长。',
  },
  b: {
    file: 'scheme-b.html',
    title: '示例 B · 期刊',
    lead: '衬线标题 + 分类章节，精选独立成版块。阅读节奏最好，品牌感最强。',
  },
  c: {
    file: 'scheme-c.html',
    title: '示例 C · 档案',
    lead: '左侧分类 + 可就地展开的目录表。一屏看 9 行，比对成本最低。',
  },
};

// B/C 的精选在「有可用配图」时会切换成另一套版式；单独出一个变体页方便对照。
const MEDIA_VARIANTS = {
  b: { file: 'scheme-b-media.html', title: '示例 B · 期刊（精选配图）', lead: '同一版式在精选资源有可用截图时的形态：双栏、图在右。' },
  c: { file: 'scheme-c-media.html', title: '示例 C · 档案（精选配图）', lead: '同一版式在精选资源有可用截图时的形态：精选条右侧出现缩略图。' },
};

function page(scheme, meta, override = '') {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="${meta.lead}" />
    <meta name="x-build" content="${BUILD}" />
    <title>${meta.title} · ${BUILD}</title>
    <style>
${css}
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script>
${data}
    </script>
    <script>
      window.__SJRS_SCHEME = ${JSON.stringify(scheme)};
      window.__SJRS_COUNT = 'full';${override ? `\n      ${override}` : ''}
    </script>
    <script>
${appForPreview}
    </script>
  </body>
</html>
`;
}

await mkdir(previewDir, { recursive: true });
for (const [scheme, meta] of Object.entries(SCHEMES)) {
  await writeFile(join(previewDir, meta.file), page(scheme, meta));
  console.log('wrote', meta.file);
}
// 用一条带可用截图的资源做精选（实例里 LibreOffice 的截图进入默认发行物）
for (const [scheme, meta] of Object.entries(MEDIA_VARIANTS)) {
  await writeFile(join(previewDir, meta.file), page(scheme, meta, "window.SJRS_DATA.featuredId = 'libreoffice';"));
  console.log('wrote', meta.file);
}

const list = Object.entries(SCHEMES)
  .map(
    ([scheme, meta]) => `        <li>
          <a class="card" href="./${meta.file}?v=${BUILD}">
            <span class="tag">${scheme.toUpperCase()}</span>
            <strong>${meta.title.replace('示例 ', '')}</strong>
            <span class="lead">${meta.lead}</span>
            <span class="go">打开示例页 ↗</span>
          </a>
        </li>`,
  )
  .join('\n');

await writeFile(
  join(previewDir, 'index.html'),
  `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>SJRS 前台改造 · 三套方案示例页</title>
    <style>
      :root { color-scheme: light; --ink: #17181a; --ink-2: #4b4c50; --ink-3: #6b6d71; --line: #e7e6e1; --paper: #fcfcfb; --accent: #245c42; }
      * { box-sizing: border-box; }
      body { margin: 0; background: var(--paper); color: var(--ink);
        font: 400 15px/1.65 "Inter", "Noto Sans CJK SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; }
      main { width: min(920px, 100% - 40px); margin-inline: auto; padding: 64px 0 80px; }
      h1 { font-size: 30px; letter-spacing: -0.03em; margin: 0 0 10px; }
      p.lead { color: var(--ink-2); margin: 0 0 36px; max-width: 60ch; }
      ul { list-style: none; padding: 0; margin: 0; display: grid; gap: 14px; }
      p.sub { margin: 34px 0 12px; font-size: 13px; color: var(--ink-3); letter-spacing: .02em; }
      ul.variants .card { padding: 16px 20px; }
      .card { display: grid; gap: 6px; padding: 22px 24px; border: 1px solid var(--line); border-radius: 10px;
        background: #fff; text-decoration: none; color: inherit; transition: border-color .15s; }
      .card:hover { border-color: var(--ink-3); }
      .tag { font: 500 11px/1 ui-monospace, monospace; letter-spacing: .12em; color: var(--accent); }
      .card strong { font-size: 18px; letter-spacing: -0.01em; }
      .card .lead { color: var(--ink-2); font-size: 14px; }
      .card .go { margin-top: 6px; font-size: 13px; color: var(--ink-3); }
      footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--line); color: var(--ink-3); font-size: 12.5px; }
      code { font-family: ui-monospace, monospace; font-size: 12px; }
    </style>
  </head>
  <body>
    <main>
      <h1>三套方案示例页</h1>
      <p class="lead">同一份真实数据（12 条资源 / 5 个分类 / 品牌"三江资源"），三种信息架构。全部为静态页面，直接打开即可；也可在页内搜索、切分类、展开行。</p>
      <ul>
${list}
      </ul>
      <p class="sub">C 方案 · 三档动效（同一结构，只加运动）</p>
      <ul class="variants">
        <li><a class="card" href="./scheme-c-motion-1.html?v=${BUILD}"><span class="tag">C-1</span><strong>克制</strong><span class="lead">200ms 起止过渡、一次性入场、计数递增；筛选项直接切换。</span><span class="go">打开示例页 ↗</span></a></li>
        <li><a class="card" href="./scheme-c-motion-2.html?v=${BUILD}"><span class="tag">C-2</span><strong>手感</strong><span class="lead">弹性曲线 + FLIP 重排 + 数字逐位滚动，展开 380ms 回弹。</span><span class="go">打开示例页 ↗</span></a></li>
        <li><a class="card" href="./scheme-c-motion-3.html?v=${BUILD}"><span class="tag">C-3</span><strong>编排</strong><span class="lead">侧栏滑入、标题逐字、表格线生长、阅读进度条、展开 420ms 错峰。</span><span class="go">打开示例页 ↗</span></a></li>
      </ul>
      <p class="sub">附带：精选资源有可用截图时的版式</p>
      <ul class="variants">
        <li><a class="card" href="./scheme-b-media.html?v=${BUILD}"><span class="tag">B′</span><strong>期刊 · 精选配图</strong><span class="lead">精选变成双栏，图在右，文字仍在一栏阅读宽度内。</span><span class="go">打开示例页 ↗</span></a></li>
        <li><a class="card" href="./scheme-c-media.html?v=${BUILD}"><span class="tag">C′</span><strong>档案 · 精选配图</strong><span class="lead">精选条右侧出现 96×60 缩略图，表格节奏不变。</span><span class="go">打开示例页 ↗</span></a></li>
      </ul>
      <footer>重新生成：<code>node docs/design/ui-refresh/build-preview.mjs</code> · 数据来自实例数据库导出，不含任何账号或隐私字段。</footer>
    </main>
  </body>
</html>
`,
);
console.log('wrote index.html');

/* --------------------------------------------------------------------------
   C 动效三档：单文件示例页
   -------------------------------------------------------------------------- */
const MOTION = {
  1: { file: 'scheme-c-motion-1.html', title: 'C-1 · 克制', lead: '只做起止过渡与一次性入场：200ms 减速，行随筛选不动，展开为高度过渡。' },
  2: { file: 'scheme-c-motion-2.html', title: 'C-2 · 手感', lead: '弹性曲线 + FLIP 重排 + 数字逐位滚动；hover 有轻微磁吸，展开 380ms 回弹。' },
  3: { file: 'scheme-c-motion-3.html', title: 'C-3 · 编排', lead: '首屏编排：侧栏滑入、标题逐字、表格线生长；右侧阅读进度，展开 420ms 错峰。' },
};

function motionPage(level, meta) {
  return `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="description" content="${meta.lead}" />
    <meta name="x-build" content="${BUILD}" />
    <title>${meta.title} · ${BUILD}</title>
    <style>
${css}
    </style>
    <style>
${motionCss}
    </style>
  </head>
  <body>
    <div id="app"></div>
    <script>
${data}
    </script>
    <script>
      window.__SJRS_MOTION = ${level};
      window.__SJRS_COUNT = 'full';
    </script>
    <script>
${motionApp}
    </script>
  </body>
</html>
`;
}

for (const [level, meta] of Object.entries(MOTION)) {
  await writeFile(join(previewDir, meta.file), motionPage(Number(level), meta));
  console.log('wrote', meta.file);
}
