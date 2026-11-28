# G2/G5/G7 收口与 G4 决定（2026-11-27）

维护者决定（2026-11-27）：**修复 G2、G5、G7；G4 明确不做。**
本文记录三项修复的落地、实测与门禁，以及 G4 的关闭理由。前置缺口定义见
[README 已知缺口表](./README.md#已知缺口如实记录不要当成已完成) 与 [08 §10.3](./08-inner-pages-impl.md)。

## 1. 决定记录

| 项 | 决定 | 说明 |
|---|---|---|
| G2 页高口径 | **双口径预算**：12 项夹具 @1440×900，无赞助 ≤1300px、含赞助 ≤1400px | 采纳 README 待确认事项 1 的选项二：桌面目录赞助位压成单行紧凑条（照移动侧栏先例），不再为含赞助口径另留大卡 |
| G7 回滚策略 | **靠 git 历史**，线上不再保留旧规则 | UI/README §11.5 要求的拍板，本轮落定；剪枝单独成块，回滚 = `git checkout src/styles/site.css` |
| G4 例外优先列 | **不做** | `access`/`scope` 在 12/12 条资源缺值的前提不成立，且维护者决定不再补做该列语义；表头与断言维持现状 |
| G3 Tab 顺序 | 顺带修复 HEAD 既有回归（14 站 → 7 站） | 见 §5；非本轮引入，但门禁要求 0 failure |

## 2. G5 · 依赖漂移归零

- 病因：`node_modules/zod` 实际为 **4.6.7**，不满足 `package.json` 的 `^3.24.0`，与 lock 的 **3.25.76** 漂移；`astro check` 的 9 个 error 全部由此落在未改文件。
- 修法：`npm ci`（不改 package.json / package-lock.json）。
- 实测：`node_modules/zod` = **3.25.76**；`npm run check` = **0 errors / 0 warnings**（128 hints）；`npm run build`（含 images:build 与 prune-release-assets）成功。

## 3. G7 · site.css 死规则剪枝

### 3.1 剪了什么

对 `src/**` 全量 class 用法做 inventory（静态 class、`class:list`、`classList` 三路），
[site.css](../../../src/styles/site.css) 中 **99 个 class 零引用**，逐一 grep 确认无动态拼接后删除：

| 区域 | 内容 |
|---|---|
| 旧首页块 | `.portal-shell/.portal-main/.portal-intro/.portal-search*/.portal-resource*/.portal-state*/.portal-empty/.portal-featured/.portal-button/.portal-tools/.portal-trust/.sidebar-intro/.shelf-*/.scenario-*/.directory-*/.featured-*/.tool-*` 及 `@keyframes portal-row-in` |
| 媒体查询 1150/800/600 | 上述死类的副本逐条删；块内活的 header/footer/brand 规则保留 |
| 旧内页块 | `.page-shell/.breadcrumbs/.detail-*/.steps/.screenshot/.prose-*/.definition-list/.feedback-layout|form|side/.form-actions/.secondary-button/.guide-*/.update-*/.scenario-head|mark|resource*/.access-chip/.scope-chip/.state-flag/.image-*/.is-overdue/.is-review/.freshness-warning/.lifecycle-banner/.report-link/.empty-page` |
| 头部遗留 | `.preview-notice` 全家族（后台预览用 `.preview-bar`，不受影响） |

**保留**：header/footer/brand/skip/sr-only/demo-banner 全家族、`.portal-sidebar`（LedgerRail 测试钩子）、
`.page-title/.page-lead/.notice/.field/.facts/.form-status/.checked-date.is-stale/.checkbox-line/.markdown-body/.preview-bar/.loading-notice` 与 `:root` tokens。
选择器列表里只要有一个活选择器就整条保留（如 `.field small,.form-help`）。

### 3.2 实测（探针 `reports/ui-audit/scripts/gap-closeout-probe.mjs`）

| 指标 | 剪枝前 | 剪枝后 | 判定 |
|---|---|---|---|
| site.css 体积 | 37,889 B / 1500 行 | **12,322 B / 468 行** | −25,567 B |
| 首页 raw CSS（含内联外全部资源） | 53,346 B | **32,864 B** | ✅ ≤45KB |
| 内页 raw CSS（8 页同值） | 55,775 B | **34,014 B** | ✅ ≤45KB |
| 后台 admin-login raw CSS | 14,742 B | 14,742 B | 未动 |
| 首页 CSSOM 死规则 | 57.4% | **20.1%** | ✅ ≤40% |
| 内页 CSSOM 死规则 | 70.7–82.1% | **46.4–67.1%** | ⚠ 结构性残留，见 §3.3 |
| 30 组（10 页 × 3 档）页高 | 基线 | **逐组不变** | ✅ |
| 全元素计算样式 diff | — | **0 处属性变化** | ✅ |
| 整页截图像素差 | — | **0** | ✅ |

### 3.3 内页死规则残留的量化结论（如实记录）

以 guides-list@1440 为例，剪枝后仍有 249 条死规则，构成：

- **共享组件系统**（大头）：`markdown-body` 23、`prose` 22、`page-facts` 9、`page-aside` 12、
  `page-steps` 5、`page-callout` 9、`page-figure` 5、`page-toc` 11、`page-body--split/toc` 10、
  `page-rows/page-row*` 10、`page-empty` 5、`page-chips` 4 等——每个组件被 2–5 个内页共用，
  在不用它的页面上就是死规则，但**不能删**。
- **按页专属**（可拆）：`page-form/field/form-status` ~25、`page-rows--log` ~3、`page--error` ~2、
  `page-credits` ~3、`page-aside--resource/page-resource-*` ~12、`page-toc--chapters` ~3，合计 ~48。
- site.css 保留的活类规则在本页零命中（facts/notice/checkbox-line 等）~20。

即使把 ~48 条专属规则全部按页拆出，guides-list 死规则仍约 62%。**要达到每页 ≤40%，
必须把整个 `.page` 组件系统原子化（按组件拆文件、按使用方 import，约 25 个文件）**——
那是 pages.css 的架构重构，超出"剪枝"范围，留作单独一轮（与 G8 压缩同级）。
本轮门禁口径：首页 ≤40% 已达标；内页 ≤45KB 已达标；内页死规则比例如实记录如上。

## 4. G2 · 桌面页高

### 4.1 改了什么

[ledger.css](../../../src/styles/ledger.css) 末尾新增 `@media (min-width: 1081px)` 块（**≤1080 的手机/平板零改动**）：

| 选择器 | 改动 |
|---|---|
| `.ledger-toolbar` | padding-block 10→6px |
| `.ledger-body` | padding-block 16/72→12/20px |
| `.ledger-intro` | gap 12→8px、padding-bottom 16→8px、h1 clamp 上限 44→34px、p line-height 1.8→1.6 |
| `.ledger-hints button` | padding-block 6→4px |
| `.ledger-featured` | padding-block 10→6px、margin-bottom 16→12px |
| `.ledger-catalog__header` | margin-bottom 8→4px |
| `.ledger-thead` / `.ledger-row__summary` | padding-block 8/10→6px |
| `.ledger-footnote` | margin-top 12→8px |
| `.ledger-catalog .sponsor-catalog` | 竖排大卡 → 单行紧凑条（grid `auto 1fr auto`：label\|title\|link；body/byline/media 隐藏；padding 8px 12px、margin-bottom 12px、border-left 2px）。作用域限 `.ledger-catalog`，后台赞助预览不受影响 |

### 4.2 实测（12 项夹具，`seed-site.mjs`；无赞助口径 = 副本库 `UPDATE sponsors SET enabled=0`）

| 口径 | 375 | 768 | 1440 | 判定 |
|---|---|---|---|---|
| 无赞助 改前 | 2540 | 1799 | 1505 | — |
| 无赞助 改后 | **2540** | **1799** | **1295** | ✅ ≤1300；手机/平板逐像素不变 |
| 含赞助 改前 | 2799 | 2062 | 1707 | — |
| 含赞助 改后 | **2799** | **2062** | **1339** | ✅ ≤1400；手机/平板逐像素不变 |

| 桌面指标 | 改前 | 改后 |
|---|---|---|
| 目录赞助位高度（含外边距） | 202px | **52px**（40+12） |
| 首屏完整可见行 @1440×900 | 7 | **9** |
| 首行距顶 | 442 | **376** |
| 三档横向溢出 | 0 | 0 |

截图像素差：30 组中仅 home-1440.png 尺寸变化（1707→1339），其余 29 组逐像素一致。

## 5. G3 · Tab 到搜索（顺带修复 HEAD 既有回归）

- HEAD 实测三档均为 **14 站**（skip→brand→页头导航 4→分类 6→侧栏赞助 1→搜索），超出 ≤10 门禁；
  本轮改动前基线即如此（本轮 CSS 在 375/768 完全惰性，计算样式零 diff 可证非本轮引入）。
- 修法即 G3 原注记的方案：**改 `.ledger-shell` 的 DOM 顺序**。[index.astro](../../../src/pages/index.astro)
  里 `ledger-main` 移到 `LedgerRail` 之前；ledger.css 用显式 grid 定位还原视觉
  （桌面 `.ledger-rail{grid-column:1;grid-row:1}` / `.ledger-main{grid-column:2;grid-row:1}`；
  ≤1080 单列时 rail 第 1 行、main 第 2 行）。无兄弟选择器或脚本依赖 DOM 顺序（已 grep 核验）。
- 实测：三档 Tab 到搜索 **7 站**；30 组页高不变、截图像素差 0（计算样式快照的 4506 条差异全部是
  DOM 序号键位移，属性级变化为 0）。读屏顺序变为"主内容先于 complementary 侧栏"，语义更顺。

## 6. 既有观察（非本轮引入，本轮未动，如实记录）

1. **手机含赞助首屏完整行**：R1 验收时 2 行（firstTop 534），HEAD 基线为 1 行（firstTop 546，
   第二行底 822 > 812）；变化来自 2e5fe93 的手机引导区/工具条调整。无赞助口径仍为 2 行。
   本轮手机零改动，该回归留作单独修复（把手机 firstTop 收回 ≤534 即可恢复 2 行）。
2. **内页死规则 >40%**：见 §3.3，需组件原子化，单独一轮。
3. README 待确认事项 2（手机摘要行数）与 4（下一轮范围：详情页 facts 六卡、场景页复用 LedgerRow、深色模式）仍开放。

## 7. 门禁（本轮实跑）

| 命令 | 结果 |
|---|---|
| `npm ci` 后 `npm run check` | **0 errors / 0 warnings** |
| `npm run build` | 成功 |
| `node --test tests/*.test.mjs` | **321 pass / 0 fail / 1 skip** |
| `TEST_BASE_URL=… npm run test:browser` | **13 / 13** |
| `npm run test:admin` | **37 / 37** |
| `npm run test:instances` | **4 / 4** |
| `BASE=… node reports/ui-audit/r2/r2-final-verify.mjs` | **0 failure**（Tab 7/7/7、焦点环 2px、正文对比度最低 4.83、控件边框 3.59） |
| `verify-fixes.mjs`（本轮副本） | desktop 1339 / tablet 2062 / mobile 2799，赞助位命中自身 ✅ |
| `node scripts/check-docs.mjs` | 通过 |

## 8. 证据与复跑

证据目录 `reports/ui-audit/gap-closeout/`：`baseline/`（改前）、`g7/`（剪枝后）、`g2/`（页高后）、
`g3/`（DOM 重排后），各含 `probe.json`、`styles.json.gz`、`shots/`；`diff.json` 为相邻两轮对比；
`baseline-nosponsor/` 为无赞助口径基线；`r2-final-verify.json`、`verify-fixes.json` 为本轮门禁输出。
夹具库 `db/`、`db-nosponsor/`、`db-ci/` 不入库（.gitignore），可重建：

```bash
DATABASE_PATH=$PWD/reports/ui-audit/gap-closeout/db/fixture.sqlite node tests/fixtures/seed-site.mjs
node reports/ui-audit/scripts/r2-guide-fixtures.mjs --db reports/ui-audit/gap-closeout/db/fixture.sqlite
HOST=127.0.0.1 PORT=4396 DATABASE_PATH=$PWD/reports/ui-audit/gap-closeout/db/fixture.sqlite node dist/server/entry.mjs &
node reports/ui-audit/scripts/gap-closeout-probe.mjs --base http://127.0.0.1:4396 --out <dir>
node reports/ui-audit/scripts/gap-closeout-diff.mjs --before <dirA> --after <dirB> --shots
```