# 第四阶段 · 内页迁移到 C 视觉系统（R2 实现说明）

> 只写**已经落地的代码**：改了哪些文件、为什么这样拆、怎么回滚、怎么验。
> 设计依据是 [02 设计系统](./02-design-system.md)、[03 C 方案](./03-scheme-c-ledger.md)、
> [05 动效 C-2′](./05-scheme-c-motion.md)、[07 R2 非目录页视觉系统](./07-r2-visual-system.md)；
> 首页 R1 的实现见 [06 首页实现](./06-frontend-impl.md)。
> 与实现冲突时以 `src/` 与测试为准，并把差异写回本页。

---

## 1. 落点清单

| 文件 | 性质 | 说明 |
|---|---|---|
| `src/styles/pages.css` | 新增 | 内页唯一的 C 皮肤（`.page` 命名空间）。**只有内页 import**，首页与后台不下载 |
| `src/components/PageHead.astro` | 新增 | 面包屑 + h1 + 引导句/标签槽。8 个内页共用，让「h1 里只有标题」只在一个地方成立 |
| `src/pages/404.astro` | 重写 | 编号刻度 + 标题 + 2 个动作 + 3 行真实目的地（不再是居中空白页） |
| `src/pages/updates.astro` | 重写 | 「日志」版式：日期独占一列（mono + tabular-nums）+ 类型 chip + 正文 + 资源链接 |
| `src/pages/feedback.astro` | 重写 | 表单状态矩阵（default / focus / :user-invalid / pending / ok / error）+ 提示与 `aria-describedby` |
| `src/pages/about.astro` | 重写 | 7 章 + 目次（≥1001 吸顶右列 / 以下横条）+ 每章 `--ink` 实线 + 三列定义表 + 授权清单 |
| `src/pages/guides/index.astro` | 重写 | 行列表（直角 hairline、hover 只换底色），空状态 3 步 + 2 动作 |
| `src/components/GuideArticle.astro` | 重写 | 长文 66ch/1.85 + markdown h2 自带 hairline + 「文中提到的资源」带状态圆点 |
| `src/components/ResourceDetail.astro` | 重写 | 摘要条（费用/主按钮/状态/日期）在 DOM 前、右列展示；事实表 2 列；区块编号按实际区块计算 |
| `src/pages/scenarios/[id].astro` | 重写 | 资源行 + 指南行 + 「换个场景」chip 行；装饰方块改为 mono 分类名（仍保留后台配置的 glyph） |
| `src/components/FilterBar.astro` | 改 3 行 | `portal-sr-only` → `sr-only`（清掉新组件里的旧命名空间） |
| `src/styles/site.css` | 追加 | `.sr-only` 别名、页脚导航 24px 触控高度、全站焦点环统一 2px（后台不读本文件） |
| `tests/browser.mjs` | 改 2 处选择器 | `#report .portal-button` → `#report [data-report-cta]`。断言强度不变（仍查 href 含 id + 点击跳转） |

**没有动的**：`src/pages/index.astro`、`src/components/Ledger*.astro`、`src/scripts/ledger-home.ts`、
`src/styles/ledger.css`、`src/server/*`、`src/pages/api/*`、`src/pages/admin/*`、`src/styles/admin.css`、
`src/styles/sponsor.css`、`src/lib/*`。

**范围更正**：任务书把 `RevisionHistory.astro` 列为待改造共享组件，但它只被两个后台页面使用
（`src/pages/admin/guides/[slug].astro:50`、`src/pages/admin/resources/[id].astro:72`），
改造它会直接改后台视觉，与本轮「不动 /admin」冲突，**本轮不动**，留给后台单独排期。
`GuideArticle` / `ResourceDetail` 被 `src/pages/admin/preview/*` 复用，那两页用的是公开 `Layout`，
改完后预览与公开页一致 —— 这是预期行为，不是后台被刷了皮肤。

## 2. 隔离与回滚

三层隔离：

1. **文件级**：`pages.css` 只被 8 个内页（及两个被预览复用的组件）import。回滚 = 删掉这些 import
   并把页面 `git checkout` 回 HEAD；`site.css` / `ledger.css` 不需要动。
2. **命名空间级**：所有规则形如 `.page .btn`（特异性 ≥ (0,2,0)），因此不可能覆盖
   `.portal-*` / 旧的 `.page-title` / `.facts`（`src/pages/admin/security.astro:14` 仍在用 `.facts`）。
3. **token 级**：新增 token 只在 `.page { }` 内声明，**不写 `:root`** —— 内页的排版刻度不会
   影响首页、后台或彼此。

回滚命令：

```bash
git revert <本次提交>                      # 推荐：DOM 结构变了，CSS 开关救不回来
git checkout HEAD -- src/pages/about.astro  # 只回某一页（pages.css 留着不影响其它页）
```

## 3. 非目录型页面的 C 规则（本轮定稿）

| 项 | 取值 | 理由 |
|---|---|---|
| h1 | `clamp(30px, 2.6vw, 40px)` / 600 / 1.2 / -0.03em | 与首页 `.ledger-intro h1` 完全一致；跨页切换标题不跳号 |
| h1（404） | `clamp(26px, 2.4vw, 34px)` | 错误页不是主入口，压低一级 |
| 区块 h2 | 19px / 600 + 上方 1px `--ink` 实线（「档案线」） | 长文用线而不是字号分层；与首页表格顶端那根线同源。19px 是**文档页例外**（02 §1.6 记 26、旧页 22），07 §10 #4 已裁定接受 |
| 区块 h3 | 17px / 600 | 与 `.ledger-empty h3` 同值；15.5px 与正文只差 0.5px，层级会只剩字重（07 §10 #3） |
| 章节编号 | 11.5px mono + tabular-nums，`--ink-3` | 2026 的「数据」用 mono；同时是长文的黄页刻度 |
| 引导句 | 16.5px / 1.7 / `--ink`，34em | 引言比正文更重（深色 + 大一号）。07 规格给的是 16px/`--ink-2`（与正文同值），本轮取 16.5/`--ink` 以免导语与正文同层级 —— **待设计口裁定** |
| 正文 | 15px / 1.85 / `--ink-2`，**34em**（= 34 个汉字） | 旧版 17px 引言 + 17px 正文没有层级；行宽从 `74ch/70ch/62ch` 三套硬编码收成一个 `em` 值（`ch` 随字体栈漂 3 字/行，07 §10 #1） |
| 元数据 | 12.5px / `--ink-3`（5.05:1） | 全站最小字号 11.5px 只给标签与编号 |
| 状态 | 6px 圆点 + 12.5px 文案 | 与首页一致；色觉障碍靠文案区分 |
| 事实表 | hairline 两列（`dl`），值 15px/1.75，长字段 `is-wide` 整行 | 6 条是同一张表的 6 行，卡片化会让读者当成 6 个模块；值字号与正文同档（07 §3.4 `--fs-fact-value`） |
| 行列表 | `ul.page-rows > li > a.page-row`，直角 + hairline | 行 = 一个可点入口；hover 只换底色，不上浮不投影 |
| 右侧摘要 | 300px，`border-top: 2px --ink`，DOM 在正文之前 | 键盘第 10 站就能到主按钮（改前第 21 站） |
| 圆角 | 只有控件有（`--r-sm` 6px / `--r-xs` 3px） | 行与表格保持直角（02 §1.8） |

新增 token（**只在内页作用域**，声明在 `pages.css` 的 `.page { }` 里，不写 `:root`）：
`--page-max` `--page-max-doc` `--aside-w` `--toc-w` `--measure`(=34em) `--measure-lead`(=34em)
`--fs-title` `--fs-h2` `--fs-h3` `--fs-lead` `--fs-body` `--fs-meta` `--fs-label` `--lh-body`
`--block` `--block-sm` `--t-slow` `--h-control` `--danger-ink`(#92332d) `--danger-fill`(#973434)
`--danger-line`。

与 [07 规格 §4](./07-r2-visual-system.md) 的差别只有作用域与命名：数值全部采用规格值
（34em / 17px / 19px / 双档页框 / 两个危险色），但声明在 `.page` 内而不是 `:root`，
避免 `--fs-meta` 这类通用名将来被后台或首页误吃。
既有 token 语义一个都没改（`--accent*` / `--ink*` / `--line*` / `--surface*` / `--ok` / `--warn*` /
`--s1..--s11` / `--r-*` / `--ease` / `--t-fast` / `--t-base` 全部复用 `site.css` 的 `:root`）。

## 4. 状态矩阵与实现位置

| 状态 | 实现 | 位置 |
|---|---|---|
| default | 行 12px 上下内边距、hairline 分隔、表头 1px `--ink` | `pages.css` `.page-rows` / `.page-row` |
| hover | 只换 `--surface-2` 底色（120ms linear）+ 标题下划线 | `.page-row:hover`、`a.page-row:hover .page-row__title` |
| active | 按钮 `translateY(1px)` | `.page .btn:active` |
| focus | `2px solid var(--accent)` + 2px 偏移（内页与页头页脚统一） | `.page :focus-visible`、`site.css` 尾部 |
| disabled / pending | `[disabled]` 灰底 + `cursor: progress`；提交中 `aria-busy` + `#form-status[data-state=pending]` | `.page .btn[disabled]`、`feedback.astro` 脚本 |
| error | `#form-status[data-state=error]` 左线 `--danger`；字段 `:user-invalid` 红边（只在用户碰过之后） | `pages.css`、`feedback.astro` |
| ok / 回执 | `.page-callout--ok.notice` + `role="status"`，只在服务端确认后出现 | `feedback.astro` |
| empty（列表 0 条） | `.page-empty`：标题 + 一句解释 + 2 个动作 | `guides/index.astro`、`updates.astro`、`scenarios/[id].astro` |
| 停用资源 | `.page-callout--warn` 说明 + 替代资源 CTA + 状态点「已停止展示」（`state--danger`，`--danger-ink`） | `ResourceDetail.astro` |
| 超长文本 | 标题 `overflow-wrap: anywhere`；行摘要 2 行截断；正文不截断；`pre`/`table` 各自横向滚动 | `pages.css` |
| 极端数量 | 纯 SSR 列表，无虚拟化；公告上限 50 条并在到顶时显式说明 | `updates.astro`、§7 |
| 无权限 | 本组页面无权限位（未发布资源走 404 rewrite；`/admin` 不在本轮） | — |
| 加载中 | SSR 直出，无客户端数据请求；唯一的异步是反馈 POST（见 pending） | — |
| 无 JS | 反馈表单退回原生 POST；内页其余全部是静态链接与文字 | `feedback.astro` |

## 5. 断点（每档重新排版）

| 断点 | 变化 |
|---|---|
| ≥1281 | 页宽 1120（长文 1040），摘要 300 / 目次 188 右列，正文 `--block` 56px |
| 1001–1280 | 页宽 100%，摘要 278、目次 172 |
| ≤1000 | 单列；摘要条落在正文之前（DOM 顺序，无 `order`），目次横排 |
| ≤861 | 事实表转单列、日志行日期换行、区块间距 40px、正文不限宽 |
| ≤601 | h1 30px、引导句 16px、行改两行堆叠、目次横向可滑、按钮 ≥44px |

375 / 768 / 1440 实测见 §8；320 也在自检脚本里（`fe-r2-check.mjs` 的 `WIDTHS`）。

## 6. 动效：C-2′ 在内页的落法

只保留「操作反馈」，不做入场编排（05 §9 的口径）：

| 交互 | 反馈 | 时长 |
|---|---|---|
| 行 hover | 底色 `--surface-2` + 标题下划线 | 120ms linear |
| 按钮 hover / 按下 | 底色/边框 + `translateY(1px)` | 120ms |
| 输入框 focus | 边框转 `--accent` + 2px 焦点环 | 120ms |
| 提交中 | 按钮 disabled + 状态行换文案 | 即时（无骨架） |
| 目次/锚点跳转 | 全局 `scroll-behavior: smooth` + `scroll-margin-top` | 浏览器默认 |

`prefers-reduced-motion: reduce` 下由 `site.css` 的全局块把 transition/animation 归零、`scroll-behavior: auto`，
`pages.css` 再显式关掉按钮位移。实测 12 个页面 `document.getAnimations().length === 0`。

## 7. 测试契约（改这些页面之前先读）

| 断言 | 位置 | 本轮处置 |
|---|---|---|
| `h1.textContent === resource.title` | `tests/browser.mjs:135` | h1 只放标题；分类/标签在 `h1` 之后的 `.page-tags` |
| `getByRole('link', { name: '前往官方资源' })` 唯一 | `tests/browser.mjs:138` | 摘要条里只保留这一个同名入口 |
| `#start li` 计数 = 步骤数 | `tests/browser.mjs:142` | 改用 `ol.page-steps > li`，数量不变 |
| `#report [data-report-cta]` 的 href 含 id | `tests/browser.mjs:143,221` | 新增 `data-report-cta`，选择器由 `.portal-button` 换过来 |
| `#conditions` 含「使用门槛」与 scopeLabel | `tests/browser.mjs:88-90` | 事实表 `dt` 文案未改 |
| `.checked-date` 最后一个含「资料核对」 | `tests/browser.mjs:89` | 摘要条两个日期都保留 `.checked-date`，顺序不变 |
| `/about/` 正文含「赞助与广告」「不加载第三方脚本」 | `tests/browser.mjs:124-127` | 文案一字未改 |
| `#website` 蜜罐存在、第一个 form 的 action/method | `tests/browser.mjs:165-176` | 蜜罐改为 `.field--trap`（仍是 `#website`），表单仍是页内第一个 |
| 回执 `.notice` 含「反馈已保存」 | `tests/admin-e2e.mjs:213` | 回执同时带 `.page-callout` 与 `.notice` |
| 场景页含后台配置的文案/指南/资源 | `tests/admin-e2e.mjs:471-474` | 全部来自 DB，模板未写死 |
| 320/390/768/1440 无横向溢出 | `tests/browser.mjs:195-216` | 实测 0（含 320） |

## 8. 验收与实测

```bash
node reports/ui-audit/r2/seed-fixture-db.mjs        # 造 2 篇指南 / 4 条公告 / 1 条停用资源 / 超长标题
PORT=4504 DATABASE_PATH=$PWD/reports/ui-audit/r2/db/site.sqlite node dist/server/entry.mjs &
FIXTURE_BASE=http://127.0.0.1:4504 EMPTY_BASE=http://127.0.0.1:4505 node reports/ui-audit/r2/fe-r2-check.mjs
```

- 脚本：[fe-r2-check.mjs](../../../reports/ui-audit/r2/fe-r2-check.mjs)（48 个页面×断点视图、388 处对比度探针）
- 数据：[fe-r2-report.json](../../../reports/ui-audit/r2/fe-r2-report.json)；截图：[r2/after/](../../../reports/ui-audit/r2/after/)
- 门禁：单元 **321 pass / 1 skip**、`test:browser` **10/10**、`test:admin` **36/36**、
  `test:instances` **4/4**、`astro build` 成功、`astro check` 仍是既有的 **9 errors**（G5 zod 漂移，未新增）

| 指标 | 结果 |
|---|---|
| 横向溢出（320/375/768/1440 × 12 页） | 全 0 |
| 对比度（388 处） | 最低 5.05:1，低于 AA 的 0 处 |
| 触控目标 <24px（正文行内链接除外） | 内页 0；首页页内仍有（见 §9） |
| reduced-motion | 12/12 页面 `getAnimations() = 0`、`scroll-behavior: auto` |
| 焦点环 | `2px solid rgb(36,92,66)`，偏移 2px |
| LCP / CLS（本地） | 最大 96ms / 0.093（仅首页；内页 CLS 全 0） |
| 内页新增 CSS | `pages.css` 生产构建 21.0KB raw / **4.2KB gzip**（预算 ≤5KB gzip） |
| main 内残留 `.portal-*` | 首页 34 → 内页 **0** |
| 主按钮 Tab 站数（详情页） | 21 → **10** |

## 9. 未覆盖与已知风险

1. **首页 3 个体验缺口的当时状态**（G2/G3/G4 先属范围待裁）：资源名链接高度 <24px、
   首页 375 下 CLS 0.093、Tab 到搜索第 13–14 站。**G3 已在收口时实施**（见 §10.2），
   G2/G4 仍未动，理由见 §10.3。
2. **`RevisionHistory.astro` 未改造**：只服务后台（见 §1），改它会违反「不动 /admin」。
3. **`pages.css` 与 `ledger.css` 有约 50 行同源原子**（`.btn` / `.chip` / `.state` / `.badge`）。
   重复是为了让内页不下载首页那 1300 行布局；合流方案（抽 `primitives.css` 由两边 `@import`）
   涉及首页回归，留给 R3。
4. **没有虚拟化**：`/updates/` 上限 50 条、指南列表当前 2 篇。若单实例超过 100 条指南或公告，
   先量首帧再决定分页。
5. **`about` 目次不跟踪滚动位置**（没有 scroll-spy）。加它会引入一个滚动监听与一次
   `IntersectionObserver`，收益是"当前章节高亮"，本轮不做。
6. **详情页摘要条在 DOM 前、视觉在右列**：≤1000 时两者一致；≥1001 时读屏会先读摘要再读正文，
   这是为了键盘可达性做的取舍（主按钮 21 → 10 站），如需换成"正文优先"须同步改
   `ResourceDetail.astro` 的节点顺序与 `pages.css` 的 `grid-column` 规则。
7. **只看 Chromium**：`<details>` 嵌 `<a>`、`:user-invalid`、`clip-path` 蜜罐在 Safari 旧版的行为未复核。
8. **LCP/CLS 是本地无网络延迟的数字**，只作预算对照，不能当线上结论。

## 10. 收口复核（协调者，2026-11-01 16:10）

专家团的 7 份报告里有 3 项阻断（B1 文本对比度、B2 控件边界、B3 焦点环不一致）与 1 项未达标（G3 Tab 14 站）。
收口时逐条核过代码，只动了确认存在的那几处，并用真实 Chromium 复验：

### 10.1 改了什么

| # | 问题 | 落点 | 改法 |
|---|---|---|---|
| 1 | 焦点环同页并存 3px / 2px | `site.css` 旧 3px/4px、`sponsor.css` 3px/3px | 统一 2px / offset 2px（与 `.ledger`、`.page` 同值） |
| 2 | 控件边界 1.49:1（破 1.4.11） | `ledger.css` `.ledger-toolbar select` 用 `--line-strong` | 改 `--ink-4`（纸面 3.50:1，实测 3.59） |
| 3 | G3 Tab 到搜索 14 站 | `LedgerRail.astro` 侧栏 4 个次级链接 + 1 个「了解收录标准」 | 删重复链接（页头/页脚已覆盖），收纳标准改为说明文字；底部对齐交给赞助位 |
| 4 | 表单错误态只有原生英文气泡 | `feedback.astro` | `invalid` 事件补 `aria-invalid` + 中文说明 + 焦点归位；`pages.css` 加 `[aria-invalid="true"]` 红边兜住 Safari <16.4 |

`about` 目次文字、输入框边框在 16:00 那版已修（`--ink-3` / `--ink-4`），本轮只复验、未再改。

### 10.2 复验（`reports/ui-audit/r2/r2-final-verify.json`）

| 指标 | 改前（专家实测） | 现在 | 判定 |
|---|---|---|---|
| Tab 到搜索 | 14（375/768）、19 到首条资源 | **10 / 10 / 10** | ✅ 目标 ≤10 |
| 同页焦点环取值 | 3px 与 2px 并存 | 1 种（2px/2px） | ✅ |
| 控件边框对比度 | 1.45–1.49 | **3.59** | ✅ ≥3.0 |
| 正文文本对比度（239 处） | about 目次 3.50 | 最低 **4.83** | ✅ ≥4.5 |
| 横向溢出（8 页 × 3 档） | 0 | 0 | ✅ |
| 空闲动画（reduced-motion） | 0 | 0 | ✅ |
| 空提交反馈表单 | 红边 + 英文 tooltip、无 `aria-invalid` | 两个字段 `aria-invalid`、中文说明、焦点回标题 | ✅ |

### 10.3 没做什么（明确记录）

- **G2 页高**：含赞助 1654 / 无赞助 1437，`≤1300` 的目标对无赞助口径仍差 137px；页高不是用户结果，
  已降级为回归预算，主指标换首屏完整可见行与首行距顶。
- **G4 列语义**：12/12 条资源的 `access` / `scope` 缺值，做「例外优先」列只会得到 12 行空值，比现状更假；先补数据。
- **G7 CSS 体积**：单页 52KB（+76%），旧 `.portal-*` 死规则占 CSSOM 56–67%。剪枝要先拍板回滚策略
  （靠 git 还是继续线上保留），不混进视觉改动。
- **G8 CLS / G10 服务端压缩**：首页 375 档 CLS 0.093 仍在预算内；压缩独立立项。

> 后续（2026-11-27）：G2/G7 已收口、G4 明确不做、G5 已归零，见
> [09-gap-closeout.md](./09-gap-closeout.md)。本节保留 R2 当时的记录，不改写。

### 10.4 门禁（本轮实跑）

| 命令 | 结果 |
|---|---|
| `node --test tests/*.test.mjs` | 321 pass / 0 fail / 1 skip |
| `node --test tests/browser.mjs`（fixture 实例） | 10 / 10 |
| `node --test tests/admin-e2e.mjs` | 36 / 36 |
| `node --test tests/instances.mjs` | 4 / 4 |
| `npx astro build` | 成功 |
| `npx astro check` | 9 error（与基线同，0 新增，G5 依赖漂移） |
| `node scripts/check-docs.mjs` | 通过 |
| `node reports/ui-audit/r2/r2-final-verify.mjs` | 0 failure |

复跑：`DATABASE_PATH=<夹具库> node tests/fixtures/seed-site.mjs` → `node dist/server/entry.mjs`（`PORT`/`HOST` 自定）
→ `TEST_BASE_URL=... node --test tests/browser.mjs`、`BASE=... node reports/ui-audit/r2/r2-final-verify.mjs`。
