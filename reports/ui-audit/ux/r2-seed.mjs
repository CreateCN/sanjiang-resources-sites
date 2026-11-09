/**
 * R2 走查用的探测实例数据：把 data/site.sqlite 复制到 .ux-tmp/data，并补齐走查必需的内容。
 *
 * 为什么需要：仓库 data/ 里 guides=0、公告只有 1 条、没有停用资源，
 * 直接跑会看不到 /guides/[slug]/、/updates/ 列表态、详情页停用横幅这三类状态。
 * 本脚本只写副本库，不改 data/。
 *
 * 用法：
 *   node reports/ui-audit/ux/r2-seed.mjs          # 生成 .ux-tmp/data/site.sqlite
 *   DATABASE_PATH=./.ux-tmp/data/site.sqlite PORT=4398 node ./dist/server/entry.mjs
 *   UX_BASE_URL=http://localhost:4398 node reports/ui-audit/ux/r2-ux-walk.mjs
 *
 * 注意：走查必须用 http://localhost:<port> 访问。SSR 适配器会把请求 URL 重建成
 * `localhost`，而 Origin 校验拿 SITE_URL/请求 origin 比对（src/server/security.ts:257）；
 * 未配置 SITE_URL 时用 127.0.0.1 访问会让所有表单 POST 返回 403。
 */
import { DatabaseSync } from 'node:sqlite';
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const target = join(root, '.ux-tmp/data');
if (existsSync(join(root, '.ux-tmp'))) rmSync(join(root, '.ux-tmp'), { recursive: true, force: true });
mkdirSync(target, { recursive: true });
for (const file of ['site.sqlite', 'site.sqlite-shm', 'site.sqlite-wal']) {
  if (existsSync(join(root, 'data', file))) copyFileSync(join(root, 'data', file), join(target, file));
}

const db = new DatabaseSync(join(target, 'site.sqlite'));
const now = new Date().toISOString();

const longGuide = {
  slug: 'course-paper-workflow',
  title: '用四步完成一篇课程论文的资料准备',
  summary: '从确定题目到导出参考文献，把选工具、找资料、管理引用拆成四个可执行步骤。先确认校园网络与账号资格，再决定用哪个工具。',
  body: [
    '## 先确认三件事', '', '开始之前，先确认：课程是否允许使用生成式工具、学校是否已订阅文献数据库、你是否已经有可用的机构账号。',
    '', '- 课程要求：有些课程要求手写参考文献格式，工具只能辅助导出。', '- 机构订阅：校内 IP 或统一认证通常能访问订阅库。',
    '', '## 第一步：确定关键词', '', '把题目拆成 2–3 组关键词，中英文各准备一组。', '',
    '| 语种 | 示例关键词 | 适用库 |', '| --- | --- | --- |', '| 中文 | 学习动机、任务设计 | 中文期刊库 |', '| 英文 | motivation, task design | 国际期刊库 |',
    '', '## 第二步：检索与筛选', '', '先按年份和学科筛选，再读摘要。', '', '> 结果少于 10 条说明关键词太窄。',
    '', '## 第三步：管理引用', '', '```', '作者. 题名. 期刊, 年份, 卷(期): 页码.', '```',
    '', '## 第四步：导出与复核', '', '按课程要求的格式导出，再逐条复核。', '',
    '## 常见问题', '', '1. 作者字段为空：检查导出格式是否为 RIS。', '2. 页码丢失：回到原始记录补齐。',
    '', '## 还要注意', '', '具体格式要求以课程说明为准；资源可用性会变化。',
  ].join('\n'),
  resources: ['zotero'],
};
const shortGuide = {
  slug: 'first-week-setup',
  title: '开学第一周：把常用工具装好',
  summary: '一份最短的开学准备清单。',
  body: '## 装什么\n\n先装文档、压缩、阅读三件套。\n\n## 别装什么\n\n来源不明的安装包不要装。',
  resources: [],
};
const insertGuide = db.prepare('INSERT INTO guides (slug,draft,published,version,updated_at) VALUES (?,?,?,1,?)');
for (const guide of [longGuide, shortGuide]) {
  insertGuide.run(guide.slug, JSON.stringify(guide), JSON.stringify(guide), now);
}

const insertReport = db.prepare(`INSERT INTO reports (resource_id,kind,title,body,status,note,created_at,announce_title,announce_body,announced_at)
  VALUES (?,?,?,?,'resolved','',?,?,?,?)`);
insertReport.run('zotero', '链接失效', 'Zotero 下载页链接变化', '官方下载页地址调整，已更新外链。', now,
  'Zotero 官方下载页地址已更新', '原来的下载入口返回 404，现已替换为官方新地址。资源本身的免费条件没有变化。', now);
insertReport.run(null, '信息有误', '关于页核验说明措辞调整', '读者反馈"已核对"容易被理解成可用保证。', now,
  '核验说明补充"不等于可用保证"', '按读者反馈调整了说明页措辞，明确核验只代表读过官方公开页面。', now);

// 长文本 + 多平台：验证不靠截断、不产生横向溢出的压力样本
const gimp = JSON.parse(db.prepare("select published from resources where id='gimp'").get().published);
gimp.title = 'GNU Image Manipulation Program（GIMP）图像编辑与合成工具';
gimp.summary = `${gimp.summary} 这是一段用于压力测试的超长摘要，`.repeat(6);
gimp.cost = '免费，部分插件与云同步服务需付费，教育机构站点授权另计';
gimp.platforms = ['Windows', 'macOS', 'GNU/Linux', 'FreeBSD', 'ChromiumOS'];
db.prepare("update resources set published=?, draft=? where id='gimp'").run(JSON.stringify(gimp), JSON.stringify(gimp));

// 停用资源：验证停用横幅与替代资源入口
db.prepare("update resources set discontinued_at='2026-10-01', discontinued_reason='提供方已停止学生免费计划，改为仅限校园邮箱申请。', replaced_by='inkscape' where id='vlc'").run();

console.log('seeded', {
  guides: db.prepare('select count(*) c from guides').get().c,
  announcements: db.prepare('select count(*) c from reports where announced_at is not null').get().c,
  discontinued: db.prepare('select count(*) c from resources where discontinued_at is not null').get().c,
});
