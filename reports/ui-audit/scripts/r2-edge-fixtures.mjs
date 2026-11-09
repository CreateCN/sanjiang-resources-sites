// 边界状态夹具：只作用于 .reality-tmp 下的快照库，不碰工作区 data/site.sqlite。
// 用法：node reports/ui-audit/scripts/r2-edge-fixtures.mjs --db .reality-tmp/before/data/site.sqlite
import { DatabaseSync } from 'node:sqlite';

const argv = process.argv.slice(2);
const index = argv.indexOf('--db');
if (index < 0 || !argv[index + 1]) {
  console.error('必须显式给 --db（避免误写工作区数据库）');
  process.exit(2);
}
const db = new DatabaseSync(argv[index + 1]);

// 1) 空指南态
db.prepare('DELETE FROM guides').run();

// 2) 超长内容
const row = db.prepare("select published from resources where id='python'").get();
const data = JSON.parse(row.published);
data.title = 'Python 编程语言与科学计算生态入门（含课程作业、数据整理、自动化脚本与第三方包来源核验的完整说明）';
data.summary = '这是一段刻意加长的摘要，用来测试窄屏下的换行与容器撑破问题：学术写作与数据处理常常需要在同一份环境里完成安装、依赖管理与结果复现，官方文档地址见 https://docs.python.org/zh-cn/3/library/unittest.mock.html#patch-object-and-attribute-references 这类超长不可断链接；再补一句：' + '长文本'.repeat(20);
data.platforms = ['Windows 10/11（含 ARM64）', 'macOS 12 及以上（Apple Silicon / Intel）', 'Linux（glibc 2.28+，含 WSL2）'];
data.cost = '免费（Python 本体）；第三方包与云算力服务可能另行收费';
data.license = 'PSF-2.0；第三方包各自许可（MIT / Apache-2.0 / GPL-3.0 混用），分发前须逐个核验。' + '许可证正文较长且存在版本差异，'.repeat(20);
data.caveat = '未实测；' + '本节刻意写长以验证长文本不会把详情页侧栏挤爆。'.repeat(12);
data.steps = [
  '从官网获取适合系统的稳定版本，核对校验和与签名。',
  '阅读官方入门指南，运行第一个输出程序，确认路径与虚拟环境可用。',
  '用一份不含隐私的样例数据练习小脚本，并记录依赖版本以便复现。',
];
db.prepare("update resources set published=? where id='python'").run(JSON.stringify(data));

// 3) 停用资源
db.prepare("update resources set discontinued_at=?, discontinued_reason=?, replaced_by=? where id='inkscape'")
  .run('2026-10-01T00:00:00.000Z', '官方站点连续三次抓取超时，暂停展示。', 'gimp');

console.log(JSON.stringify({
  guides: db.prepare('select count(*) c from guides').get().c,
  discontinued: db.prepare("select discontinued_at from resources where id='inkscape'").get().discontinued_at,
  pythonTitleLength: data.title.length,
}, null, 2));
db.close();
