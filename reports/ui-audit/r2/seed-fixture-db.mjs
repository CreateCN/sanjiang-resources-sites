#!/usr/bin/env node
/**
 * R2 前台内页 · 验证用夹具库（不是生产数据，也别指向工作区数据库）
 * ---------------------------------------------------------------------------
 * 目的：workspace 的 data/site.sqlite 只有 12 条资源、0 篇指南、0 条公告，
 * 恰好覆盖不到本轮要验收的状态。这里复制一份到 reports/ui-audit/r2/，
 * 补上：2 篇指南（含长文/表/代码/引用）、3 条公告（含超长正文与已删除资源）、
 * 1 条停用资源（有替代）、以及一份超长标题的资源，用于验证换行与截断。
 *
 * 用法：
 *   node reports/ui-audit/r2/seed-fixture-db.mjs
 *   PORT=4504 DATABASE_PATH=$PWD/reports/ui-audit/r2/db/site.sqlite node dist/server/entry.mjs
 */
import { copyFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const target = resolve(here, 'db/site.sqlite');
mkdirSync(dirname(target), { recursive: true });
if (existsSync(target)) rmSync(target);
copyFileSync(resolve(repo, 'data/site.sqlite'), target);

const db = new DatabaseSync(target);
const now = new Date().toISOString();
const long = (n, text) => Array.from({ length: n }, () => text).join('');

const guides = [
  {
    slug: 'course-paper-workflow',
    title: '用四步完成一篇课程论文的资料准备',
    summary: '从确定题目到导出参考文献：把选工具、找资料、管文献、核对引用四件事拆开，每一步都先确认使用条件。',
    resources: ['zotero', 'libreoffice', 'mit-ocw', 'python'],
    body: [
      '## 先确定题目，再挑工具',
      '',
      '工具解决的是"哪一步最费时间"，不是"哪一步最难"。多数课程论文的时间花在两件事上：找得到来源、记得住出处。',
      '',
      '### 判断这一步要不要工具',
      '',
      '- 参考文献少于 5 条：手写也行，不必先学工具。',
      '- 需要反复改引用格式：值得用文献管理工具。',
      '- 需要和同学合并稿件：先约定文件格式，再谈工具。',
      '',
      '## 四步流程',
      '',
      '1. **选题**：先写出三句"我想回答什么"，再去找资料。',
      '2. **检索**：公开课程与开放获取期刊优先，付费墙内容先确认学校是否已有入口。',
      '3. **管理**：一条文献一条记录，标题、作者、年份、链接四件套齐全。',
      '4. **核对**：导出前逐条点开来源，确认页面还在、信息没变。',
      '',
      '> 引用格式错了通常只扣格式分；来源点不开，会让整段论证失去依据。',
      '',
      '## 常见错误',
      '',
      '| 现象 | 原因 | 处理 |',
      '| --- | --- | --- |',
      '| 导出后序号全乱 | 中途删过条目 | 重新生成引用，不要手改序号 |',
      '| 链接 404 | 用了搜索结果页 | 换成机构页面或 DOI |',
      '| 作者名重复 | 同一文献录了两次 | 按 DOI 去重 |',
      '',
      '```text',
      '题目 -> 检索 -> 记录 -> 核对 -> 导出',
      '```',
      '',
      '最后一步别省：把导出的参考文献列表逐条点开一遍，比改十次格式更省时间。',
    ].join('\n'),
  },
  {
    slug: 'free-tools-first-week',
    title: '开学第一周：把免费工具配好',
    summary: '装机、账号、同步三件事一次做完，避免上课时才发现打不开文件。',
    resources: ['libreoffice', 'vlc', 'obs-studio', 'git'],
    body: [
      '## 先装能打开作业文件的软件',
      '',
      '课程作业最常见的事故不是"功能不够"，而是"对方打不开你的文件"。先装一套能互相打开的办公套件，再谈别的。',
      '',
      '## 再处理账号与同步',
      '',
      '学生认证类资源只在官方页面申请，任何代申请都不要碰。',
      '',
      long(3, '这一节故意写得很长，用来验证长文页的行宽、行高与滚动表现；正常内容不会这样重复。'),
    ].join('\n'),
  },
];

const insertGuide = db.prepare(
  'INSERT INTO guides (slug,draft,published,version,updated_at,deleted_at,uid) VALUES (?,?,?,?,?,NULL,?)',
);
for (const guide of guides) {
  const payload = JSON.stringify(guide);
  insertGuide.run(guide.slug, payload, payload, 2, now, `fixture-${guide.slug}`);
}

// 公告：reports 里 announced_at 非空的行就是「处理记录」
const insertReport = db.prepare(
  `INSERT INTO reports (resource_id,kind,title,body,status,note,created_at,revision_id,version,announce_title,announce_body,announced_at)
   VALUES (?,?,?,?,?,?,?,NULL,1,?,?,?)`,
);
insertReport.run('zotero', '链接失效', '反馈：Zotero 下载页链接已更新', '用户报告下载页 404。', 'resolved', '', now,
  'Zotero 下载入口已更新到新的官方页面', '官方把下载页并入了主站，站内链接与指南引用已同步更新；旧的下载地址仍然会跳转。', '2026-10-28T09:00:00.000Z');
insertReport.run('inkscape', '费用或资格变化', '反馈：Inkscape 说明有误', '用户指出付费说明过时。', 'resolved', '', now,
  'Inkscape 的费用说明已更正', '官方说明免费，云服务另计。站内条目更新了费用与许可字段，核验状态回到「资料待核对」，等下一次复核。', '2026-10-21T09:00:00.000Z');
insertReport.run(null, '其他建议', '建议：增加一门公开课', '推荐一门公开课。', 'resolved', '', now,
  '新增一条公开课程条目', long(6, '这是一段用来验证超长公告正文的说明文字，处理记录页不应把它截断成两行就结束。'), '2026-10-12T09:00:00.000Z');

// 停用一条资源并给替代项：详情页的 lifecycle 分支只有这里才有数据
db.prepare('UPDATE resources SET discontinued_at=?, discontinued_reason=?, replaced_by=? WHERE id=?')
  .run('2026-09-30', '提供方已停止免费额度，改为仅付费方案。', 'gimp', 'blender');

// 超长标题与超长摘要：验证 320px 下的换行，不允许横向溢出
// 前台读的是 published 快照，不能只改 draft
const row = db.prepare('SELECT draft,published FROM resources WHERE id=?').get('mit-ocw');
if (row) {
  for (const column of ['draft', 'published']) {
    const value = JSON.parse(String(row[column]));
    value.title = 'MIT OpenCourseWare（麻省理工开放课程，含讲义、作业与考试题，按学科分类的完整公开课程资料库）';
    value.summary = long(4, '全学科公开课程资料，含讲义、作业与考试题；不同课程的资料完整度差异很大，使用前请先看课程页的说明。');
    value.tags = ['公开课', '讲义', '作业', '考试题', '自学', '英文', '免费', '无需注册'];
    db.prepare(`UPDATE resources SET ${column}=? WHERE id=?`).run(JSON.stringify(value), 'mit-ocw');
  }
}

const counts = {
  resources: Number(db.prepare('SELECT COUNT(*) AS c FROM resources').get().c),
  guides: Number(db.prepare('SELECT COUNT(*) AS c FROM guides').get().c),
  announcements: Number(db.prepare('SELECT COUNT(*) AS c FROM reports WHERE announced_at IS NOT NULL').get().c),
  sponsors: Number(db.prepare('SELECT COUNT(*) AS c FROM sponsors').get().c),
};
db.close();
console.log(JSON.stringify({ status: 'seeded', path: target, ...counts }));
