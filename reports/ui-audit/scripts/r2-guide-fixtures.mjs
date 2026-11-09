#!/usr/bin/env node
/**
 * 指南夹具：基线库 guides 表 0 行，无法测"指南长文"页与"指南列表（有内容）"页。
 * 本脚本往**快照库**里写 2 篇指南（一篇长文含 h2/h3/表格/超长 URL，一篇短文）。
 *
 *   node reports/ui-audit/scripts/r2-guide-fixtures.mjs --db .reality-tmp/now/data/site.sqlite
 *
 * 只接受显式 --db，避免误写工作区 data/site.sqlite。
 */
import { DatabaseSync } from 'node:sqlite';

const argv = process.argv.slice(2);
const index = argv.indexOf('--db');
if (index < 0 || !argv[index + 1]) {
  console.error('必须显式给 --db（避免误写工作区数据库）');
  process.exit(2);
}
const db = new DatabaseSync(argv[index + 1]);
const now = new Date().toISOString();

const longBody = [
  '## 先确认这三件事', '',
  '在动手之前，先确认课程要求提交的格式、你能使用的软件版本，以及是否需要联网协作。这三件事决定了后面所有选择的顺序。', '',
  '### 1. 交付格式', '',
  '- 如果是 **PDF**，先确认字体是否内嵌；',
  '- 如果是 **DOCX**，确认对方能否打开较新版本；',
  '- 如果需要 **LaTeX**，确认模板来源与编译环境。', '',
  '### 2. 软件版本', '',
  '| 场景 | 建议版本 | 说明 |', '| --- | --- | --- |', '| 文献管理 | Zotero 7 及以上 | 浏览器连接器需同步升级 |', '| 排版 | LibreOffice 24 | 兼容性更好 |', '',
  '### 3. 数据与备份', '',
  '> 只要引文来自网页，就必须保留访问日期。', '',
  '把整个写作过程拆成四步：收集、筛选、引用、排版。每一步都可以独立回退，不要一次性做完再检查。', '',
  '一个可执行的路径是：先把所有候选文献放进一个集合，再用标签区分「已读」「待读」「已引用」。标签一旦定下来，就不要中途改名，否则筛选条件会失效。', '',
  '如果条件允许，把参考文献库放在同步目录里，并在每个阶段结束时导出一次快照。这样即使同步冲突，也能回到上一个可用状态。', '',
  '常见误区是把「下载了」当成「读过了」。判断标准不是文件数量，而是能否用自己的话复述这篇文献的结论与适用条件。', '',
  '本节最后提醒：不同院系对引用格式的要求可能不同，遇到冲突时以任课教师的要求为准。', '',
  '### 4. 关于超长内容与链接', '',
  '有些资源的官方文档地址很长，例如 https://example.org/docs/very-long-path-segment-that-should-not-break-layout/writing/zotero/citation-styles-and-export-options-reference 这类链接在窄屏上容易撑破容器，需要在视觉验收时专门检查。', '',
  '## 收尾检查', '',
  '提交前逐项确认：格式、字体、页边距、引文编号、附件命名。任何一项不确定，就回到对应小节重新确认。', '',
  '最后，把这次任务的可复用部分记下来：哪些步骤是重复的，哪些判断是临时的。下一次同类任务可以直接复用前者。',
].join('\n');

const shortBody = '## 最短流程\n\n1. 用 Whisper 转写并导出 SRT；\n2. 逐条校对专有名词；\n3. 压制或外挂。\n\n时间轴错位通常来自采样率不一致，先统一到 48kHz 再对齐。';

const rows = [
  {
    slug: 'writing-report-with-zotero',
    title: '用 Zotero 完成一份课程报告的完整路径（含格式与引用检查）',
    summary: '从确定交付格式开始，到引文编号与提交前检查：把一次课程报告拆成可回退的四步，并说明每一步先确认什么条件。',
    body: longBody,
    resources: ['zotero', 'libreoffice'],
  },
  {
    slug: 'quick-video-subtitle',
    title: '给录屏加字幕的最短流程',
    summary: '三步完成：转写、校对、压制。附常见时间轴错位的处理办法。',
    body: shortBody,
    resources: ['obs-studio', 'vlc'],
  },
];

const statement = db.prepare('INSERT OR REPLACE INTO guides (slug, draft, published, version, updated_at, deleted_at, uid) VALUES (?,?,?,?,?,NULL,?)');
for (const row of rows) {
  const payload = JSON.stringify({ schemaVersion: 1, ...row });
  statement.run(row.slug, payload, payload, 1, now, row.slug);
}
console.log(JSON.stringify({ guides: db.prepare('select count(*) c from guides').get().c, slugs: rows.map((r) => r.slug) }));
db.close();
