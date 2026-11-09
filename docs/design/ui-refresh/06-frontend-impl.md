# 第三阶段 · C 方案（档案）前端实现说明

> 本文只写**已经落地的代码**：改了哪些文件、为什么这样拆、怎么回滚、怎么验。
> 设计依据仍是 [02 设计系统](./02-design-system.md)、[03 C 方案 IA](./03-scheme-c-ledger.md)、
> [04 实施计划](./04-implementation-plan.md)、[05 动效三档](./05-scheme-c-motion.md)；
> 本文档与它们冲突时，以四份设计文档为准，并把差异写进 §8。

---

## 1. 落点清单

| 文件 | 性质 | 规模 | 说明 |
|---|---|---|---|
| `src/styles/site.css` | 追加 | +130 行（尾部 `site.css:1398` 起） | 中性面 / 文本四级 / 语义色 / 间距 / 圆角 / 动效 tokens；`body`、页头、页脚切到新 token。旧 `--portal-*` 与全部旧规则**原样保留** |
| `src/styles/ledger.css` | 新增 | 1250 行 | C 布局 + 三档断点 + C-2 动效。**只在首页 import**，内页与后台不下载 |
| `src/pages/index.astro` | 重写 | 200 → 150 行 | `rail + toolbar + intro + featured-strip + table`；删场景格子 / 图片墙 / 首页处理记录 / 信任色块 |
| `src/components/LedgerRail.astro` | 新增 | 57 行 | 侧栏：品牌 + 分类计数 + 核验口径 + 文字入口 + 赞助位 |
| `src/components/FilterBar.astro` | 新增 | 35 行 | 吸顶工具条：搜索（GET `/#catalog`）+ 类型 + 平台 + 重置 + 计数 |
| `src/components/LedgerFeatured.astro` | 新增 | 47 行 | 精选条（一行，不是卡）；带 `data-resource` 参与计数与筛选 |
| `src/components/LedgerRow.astro` | 新增 | 68 行 | `<details>` 目录行 + 就地展开面板（6 项事实 + 3 个动作） |
| `src/scripts/ledger-home.ts` | 新增 | 429 行 | 筛选 / 精选去重互换 / 展开动画 / FLIP / 计数 / 入场 `/`、`Esc` |
| `src/lib/media-availability.ts` | 新增 | 39 行 | 04 计划 C1："图片能不能渲染"的唯一判断（`/images/` 查清单、`/media/` 查运行时） |
| `src/lib/resource-state.ts` | 新增 | 44 行 | 04 计划 C4：三态语义（已核对 / 待核对 / 已过期）的唯一投影，行与精选共用 |
| `src/layouts/Layout.astro` | 改动 | +1 prop | 新增 `header?: 'full' \| 'none'`；首页传 `none`（侧栏已有品牌与导航，避免双品牌） |
| `tests/admin-e2e.mjs` | 改动 1 条断言 | — | "首页编排"改验精选条 + 场景页（见 §7.3） |

**没有动的**：`src/server/*`、`src/pages/api/*`、`src/pages/admin/*`、`src/lib/resource-schema.ts`、
`src/styles/admin.css`、`src/styles/sponsor.css`、`/admin/` 的任何视觉。

## 2. 组件拆分边界

拆出去的判据是"**会不会被第二个页面用**"，而不是"能不能拆"：

| 抽成组件 | 理由 |
|---|---|
| `LedgerRow` | `03 §6` 要求 `/scenarios/[id]/` 复用同一行（当前场景页仍在用旧 `ResourceDetail` 的样式，复用是本轮之后的活；先把接口稳定下来） |
| `LedgerRail` / `FilterBar` | 侧栏与工具条是 C 的骨架，主页与（将来的）筛选型页面共用 |
| `LedgerFeatured` | 精选条有自己的降级规则（无图 / 1–5 项不渲染），与行不同源 |

**留在页面内**（`index.astro`）：引导句、目录标题、空状态、脚注。
它们各自只出现一次、文案与页面强绑定，抽出去只会多一层 props。

**留在脚本里**：筛选、URL 同步、`search_miss` 上报、展开动画。一个 `<script>` 一次加载，
不拆成多个模块——拆开只会让"谁在改 `hidden`"这个问题变难查。

## 3. 隔离与回滚

三层隔离，从粗到细：

1. **文件级**：`ledger.css` 由 `index.astro` 的 frontmatter `import` 引入 → 只有首页的 CSS 包含它。
   `site.css` 仍由 `Layout.astro` 引入（全站可用）。
2. **命名空间级**：所有新规则挂在 `.ledger` / `.ledger-*` 下；旧 `.portal-shell / .portal-sidebar /
   .shelf-* / .portal-resource` 规则**一行没删**。`LedgerRail` 同时带 `portal-sidebar` 类名，
   既让旧规则仍可命中，也满足 `tests/browser.mjs` 对 `.portal-sidebar .sponsor-slot` 的定位。
3. **状态级**：`<html>` 上的 `m-ready` / `js-ready` 只控制"入场初始态"与"面板初始态"，
   脚本异常时 `ledger-home.ts` 末尾的 `catch` 会移除两个类，内容回到"全部可见"。

**回滚**（不需要动数据库、配置或构建链）：

```bash
git revert <本次提交>          # 唯一推荐方式：DOM 结构变了，CSS 开关救不回来
```

若只想临时关掉动效（保留新布局）：给 `<html>` 去掉 `m-ready`/`js-ready` 即可，
等价于 `prefers-reduced-motion: reduce` 的静态形态。若只想临时回旧首页：
`git checkout HEAD -- src/pages/index.astro`（旧 CSS 仍在，首页会回到旧版外观，但会丢掉
`ledger-*.astro` 的引用——旧模板不 import 它们，所以能编译）。

## 4. 状态矩阵与实现位置

| 状态 | 实现 | 位置 |
|---|---|---|
| default | 行 62px、表头 11px mono、状态圆点 6px | `ledger.css:521`（行）、`:512`（表头） |
| hover | 上浮 3px + 圆角 8px + 1px 描边（`box-shadow`）+ 标题下划线 300ms/延后 30ms | `ledger.css:1090` 起 |
| active（按下） | 导航按钮 `scale(.985)` 90ms；按钮 `translateY(1px)` | `ledger.css` `.ledger-btn:active`、`.ledger-nav button:active` |
| focus | `2px solid var(--accent)` + `2px` 偏移（`ledger.css:1197`） | 全局 `:focus-visible` 保留 |
| expanded | `[open]` 左侧 2px 强调线 + chevron 旋转 180° + 面板 6 项事实 | `LedgerRow.astro:52`、`ledger.css:658` |
| closing | 内容 100ms 淡出 → 高度 220ms 收完 → 才关 `<details>` | `ledger-home.ts:87`（`OPEN_MS/CLOSE_MS`） |
| empty（站点 0 项） | 空状态 3 步 + 2 个动作；无表头、无精选条、侧栏只剩"全部资源 0" | `index.astro:118`、`LedgerRail.astro` |
| empty（筛选无结果） | 同上骨架但换文案 + `#empty-reset`；`#result-count` 变 `共 0 项` | `index.astro:129`、`ledger-home.ts:219` |
| no-JS | 12 条全在表格里、精选条让位（`<noscript><style>`）、搜索 GET 提交 | `index.astro:91` |
| 超长文本 | 标题 `overflow-wrap: anywhere`；摘要 1 行（平板 2 行、手机 3 行）；平台 `2 + n` | `ledger.css` `.ledger-row__name h3 a`、`.ledger-row__summary-text` |
| 极端数量 | 200 行时首屏仍只渲染一次；`content-visibility` **未启用**（会与 FLIP 的 `getBoundingClientRect` 打架），见 §8 |
| 加载中 / 错误 / 无权限 | **不适用**：页面是 SSR 直出，没有客户端数据请求；唯一的异步是 `search_miss` 上报与页脚外跳计数，失败静默（沿用旧行为） | `ledger-home.ts:300` |

## 5. 断点（每档重新排版，不用 scale / 隐藏撑版）

| 断点 | 布局变化 |
|---|---|
| ≥1281 | 侧栏 224px sticky 100vh；行 `1fr 150px 132px 120px 28px`；工具条与正文 `padding-inline: 56px` |
| 1081–1280 | 同上，行收窄为 `132px 116px 112px 28px`，费用列允许两行 |
| ≤1080 | 侧栏折叠成顶部 chip 条（含品牌 + 紧凑赞助条），表格去掉"平台"列，正文 `padding-inline: 20px` |
| ≤860 | 行改 `1fr 120px 108px 24px`，摘要 2 行、chevron 垂直居中 |
| ≤600 | 分类并入吸顶区（`--chips-h: 45px`，横向滚动 + 右缘渐隐），工具条 `top: 45px`；行改三行堆叠（名称 / 费用+范围 / 状态），摘要 3 行，`<thead>` 隐藏，精选条去缩略图、箭头固定右上；`scroll-margin-top` 跟随吸顶高度 |

刻度依据：02 §7 的 375 / 768 / 1440 三档，加上 1280（留白上限）与 860（表格过渡）
两个中间档，避免 900–1100 之间出现"侧栏还在、列已挤"的带。

## 6. 动效：CSS 与 WAAPI 的分工（含档位建议）

**分工原则**：终值已知、只需两端之间插值的过渡交给 CSS；需要"先测量才知道目标值"的交给 WAAPI。

| 交给 CSS | 交给 WAAPI | 理由 |
|---|---|---|
| hover 上浮 / 下划线 / 圆角化 | `<details>` 展开与收起的高度 | 高度取决于内容与字号，`grid-template-rows` 过渡每帧触发布局，收起最后一帧会掉帧；WAAPI 直接对 `height` 插值，单元素 |
| chevron 旋转、按钮按下 | 筛选后的 FLIP 位移 | FLIP 的起点是"上一帧的 `getBoundingClientRect`"，只有运行时才知道 |
| 面板子项错峰淡入（延迟由 `--m-delay` 注入） | 计数回弹 | 回弹依赖"变了没有"，CSS 无法知道 |
| 入场（`.m-rise/.m-fade` + `is-in`） | — | 入场是"类切换"，用 CSS 过渡可以让主线程保持空闲 |

**档位建议：C-2（手感）**，但按下面的边界裁剪实现：

- **保留**：入场 26ms 阶梯（起点 20ms、≤900ms 收尾）、hover 上浮 + 下划线错时、展开 320ms / 收起 220ms（内容先 100ms 消失）、筛选 FLIP 260ms、计数回弹 320ms、侧栏药丸 + 2px 指示条 320ms 弹簧。
- **不做**：C-3 的逐字标题、阅读进度条、侧栏滑入、焦点脉冲；以及 05 §3.6 的"按钮 + listbox"自定义筛选菜单——原生 `<select>` 这轮保留，理由见 §8。
- **证据**（本地 12 项夹具、Chromium、`reports/ui-audit/fe-ledger-report.json`）：
  - 1440×900 首屏可见目录行 **9 行**（目标 ≥9）；
  - 展开后 `document.getAnimations()` 在 reduced-motion 下 **0**；
  - 三档宽度 `scrollWidth - innerWidth = 0 / 0 / 0`；
  - LCP 100ms、CLS 0.0000（本地无网络延迟，只作预算对照，不作线上结论）；
  - 计数与分类命中数一致（3 / 3）。
- **反 C-3 的理由**（不是审美）：逐字标题会把 h1 的文本拆成 `<span class="char">`，读屏仍读整句但**文本选择与翻译扩展会失效**；阅读进度条与侧栏视差在 `≤1080` 折叠后没有承载对象，属于"只在桌面成立"的动效，维护成本落在每一条新页面上。

## 7. 验收

### 7.1 命令

```bash
npm run check                                   # 类型/模板；9 个既有错误为本仓库基线（见 §8）
npx astro build                                 # 生产构建（prebuild 会跑 images:build）
npm run test:seed                               # 12 项夹具 + 两个赞助位
TEST_BASE_URL=http://127.0.0.1:4402 node --test tests/browser.mjs    # 10/10 通过
node --test tests/instances.mjs                 # 4/4 通过（含"共 0 项 / 共 2 项"与品牌隔离）
node --test tests/admin-e2e.mjs                 # 全绿（后台未被前台样式污染）
TEST_BASE_URL=http://127.0.0.1:4402 node reports/ui-audit/scripts/fe-ledger-check.mjs   # 33/33 通过
```

`reports/ui-audit/scripts/fe-ledger-check.mjs` 是新增的自检脚本（截图写 `reports/ui-audit/after/fe-*.png`，
报告写 `reports/ui-audit/fe-ledger-report.json`），覆盖：三档断点条目数与溢出、去重、
展开/收起/焦点顺序/Esc、筛选收起、两种空状态、`/` 与 `Esc`、reduced-motion 动画归零、
七组真实计算样式的对比度、无 JS、LCP/CLS。

### 7.2 关键实测（本轮）

| 项 | 结果 |
|---|---|
| `[data-resource]:visible`（默认） | 12（11 行 + 1 精选条）；**同一资源只出现一次** |
| 1440 / 768 / 375 首屏可见行 | 9 / 3 / 2 |
| 横向溢出 | 0 / 0 / 0（另测 320 与 390，见 `tests/browser.mjs`） |
| 对比度（计算样式实测） | 标题 17.31、资源名 17.77、摘要 5.18、状态 8.58、元数据 5.18、表头标签 5.05、计数 5.18 |
| 键盘 | Tab：跳过链接 → 搜索 → 重置 → 分类 → 行 summary → 标题链接 → 面板 3 个动作；`/` 聚焦、`Esc` 清空且焦点留在搜索框 |
| reduced-motion | `document.getAnimations().length = 0`，面板直接可见，hover 无位移（`translate: none`） |
| 无 JS | 12 条可见、精选条隐藏、摘要可读、`h3 a` 可点 |

### 7.3 同步改动的既有测试（只改定位，不放宽断言）

`tests/admin-e2e.mjs:456-472`「首页编排保存后影响首页与场景落地页」：
C 方案删除首页场景格子后，首页不再链到 `/scenarios/*`。断言改为
`精选条跟随 featuredResourceId` + `首页不再出现 /scenarios/ 链接`，
并把场景文案的验证（task / detail / 资源列表）全部落在 `/scenarios/writing/`——
比原来多验一个 `detail` 字段。

## 8. 未覆盖、已知风险、待决

1. **筛选菜单仍是原生 `<select>`**。05 §3.6 的"按钮 + listbox"没做：它要把一个稳定可用的
   平台原生控件换成手写键盘交互（↑↓ Home End Esc + `aria-activedescendant`），
   收益只是"弹层能做动画"，代价约 1.5 人日 + 一类新的可访问性回归。建议单独排期。
2. **`<summary>` 里放 `<h3><a>`**。当前 HTML 规范允许 summary 混入 heading 内容，Chrome/Firefox/Safari
   点链接走导航不展开；但这是"嵌套可交互元素"，Safari 旧版有差异。已用脚本兜底（`closest('a[href]')` 直接放行）。
   **需要真机 Safari 复核**（本轮只在 Chromium 验证）。
3. **`astro check` 的 9 个既有错误**（`src/lib/importer.ts` / `src/server/settings.ts` 的 zod 类型漂移）
   与本轮无关：HEAD worktree 同样是 9 个。因此 `npm run build`（含 `astro check`）在本机本来就失败，
   本轮用 `npx astro build` 验证构建。
4. **200+ 项的性能未验证**。当前没有虚拟化；`content-visibility: auto` 未启用（会让 FLIP 的测量失真）。
   若单实例资源超过 100 条，先量"筛选时首帧耗时"再决定要不要分页。
5. **平板/手机的赞助位**压成了紧凑一行（`ledger.css` ≤1080 分支）。桌面仍是完整卡片。
   这是为了守住 `tests/browser.mjs` 的 `.portal-sidebar .sponsor-slot` 可见性契约，同时不占首屏。
   如果维护者更希望手机端把赞助位放到页脚上方，需要同时改测试。
6. **场景页入口变少**：首页已无 `/scenarios/*` 链接（04 §7 已预见）。建议后续在分类 chip 上
   加"看这一类怎么用"的次级链接，或让 `/guides/` 承接——属于 UX 决策，不在本轮范围。
7. **手机端缩略图必须继续渲染**：`≤600px` 时精选条是两行网格，缩略图缩到 48×32 但**不能** `display:none`——
   `tests/browser.mjs` 会对每个 `<picture>` 做 `scrollIntoViewIfNeeded()`，隐藏的图片会直接超时，
   顺带也失去"图片真的加载了"的证据。同类规则适用于任何将来加进版式的 `<picture>`。
8. **精选条与行的互换是瞬时切换**（不做高度动画）。05 §3 原型里精选条收起了高度，
   这里直接 `hidden`，代价是表格会跳一下 80px。如果维护者要求"收起也有过渡"，需按
   `syncFeatured()` 的实现补一段 WAAPI 高度动画（约 30 行，与展开动画同源）。

---

## 9. 评审后的修复（本轮）

三份独立评审（产品 / 设计 / 验收）在落地版本上各跑了一遍实测，共同指出的问题已全部修完。
口径变化：**动效定为 C-2′**（保留交互反馈、删掉入场编排与 hover 卡片化），见 [05](./05-scheme-c-motion.md) §9。

### 9.1 Blocker

| # | 问题 | 根因（实测） | 修法 | 复验 |
|---|---|---|---|---|
| B1 | 375 手机上第 4–6 个分类**物理不可达** | `@media ≤600` 里 `.ledger-rail{overflow:hidden; height:45px}`，而 `.ledger-nav` 作为 flex 子项没有 `min-width:0`，`overflow-x:auto` 从不生效（实测 `clientWidth==scrollWidth==638`） | 吸顶职责拆到新的 `.ledger-rail__navwrap`（桌面 `display:contents`、手机才变盒子）；`.ledger-nav{min-width:0}`；rail 不再裁剪 | 375：`nav 265/606`，可横滑；`chipsWithin` 判定按"要么全在视口内、要么容器可滚" |
| B2 | 375 手机**赞助位被整块裁掉**（商务位与「广告·赞助」披露一起消失），而测试是绿的 | 同一处 `overflow:hidden + height:45px`；`tests/browser.mjs` 只用 `isVisible()`，元素在裁剪盒外仍返回 true | rail 手机端改回普通流（`position:static`、`overflow:visible`），赞助位留在 DOM 原处、落到 chip 条下方 | 375：`sponsor top57 h48`、中心点 `elementFromPoint` 命中自身、`.sponsor-label` 可见 |
| B3a | 无 JS 时目录少 1 条，且 `<noscript><style>` 兜底是死代码 | `<noscript>` 在 body 里不是合法 metadata content，实测不生效；同时 `site.css:83` 有 `[hidden]{display:none!important}`，任何 author 规则都盖不过 | SSR 不再输出 `hidden`，改由脚本在 `js-ready` 之前隐藏精选对应的行；CSS 只保留 `html:not(.js-ready) [data-featured-strip]{display:none}` | `test:browser` 无 JS 用例 12 条可见，10/10 绿 |
| B3b | 后台"场景文案"编辑后首页无变化，说明文字仍在讲"首页入口" | C 首页删了场景格子 | 首页编排的效果改由精选条承载（测试断言同步，强度不降），`settings.astro` 文案改成事实（场景文案 → `/scenarios/<id>/`） | `test:admin` 36/36 绿 |

### 9.2 可访问性与断点

| # | 问题 | 修法 |
|---|---|---|
| F4 | ≤860 平台列被 `display:none`，且展开面板里也没有"平台" → 手机/平板无法判断"能不能装在我这台上" | 860 断点**保留**平台列（压窄费用/核验）；面板新增 `<dt>平台</dt>`；≤600 把平台与核验并到同一行 |
| F5 | ≤600 品牌与全站唯一 `a[href="/"]` 一起 `display:none` | 品牌移入吸顶条，只留名字（副标题与字标在手机上收起） |
| F6 | `#resource-list` 没有列表语义，行名读成 79–104 字的连读串 | `role="list"` + 每行 `role="listitem"`；空状态移出 list；费用/平台/核验加 `.portal-sr-only` 前缀（读屏听到"费用：""平台：""核验："） |
| F9 | `↗` 用 `--ink-4`（3.59:1），但它出现在文本流里 | 改 `--ink-3`（5.1:1） |
| F10 | 页脚两条独立入口触控高度 20px | `min-height:24px`（WCAG 2.5.8） |
| F13 | `entrance()` 同帧加类 → 入场空转，却留着"补一行 rAF 就突然闪 900ms"的隐患 | 整段删除；`.m-rise/.m-fade` 改为直显 |
| F7 | 无 JS 文案承诺"会按关键词过滤"，实际服务端不读 `?q=` | 文案改成事实（目录与详情可用；搜索会刷新但不过滤） |

### 9.3 字阶与中文排版

- h1 `clamp(26,2.2vw,34)` → `clamp(30px,2.6vw,40px)`（02 §1.6：桌面 40 / 手机 30）；
- 摘要 12.5px → **13.5px** 且改用 `--ink-2`（原先与平台同色只差 0.5px，正是 01-audit P2 批评的"层级靠颜色");
- 「资源目录」h2 10.5px mono + uppercase → **16px/600**（中文不吃 `text-transform`，见 02 §1.6 的 C 例外说明）；
- 中文小标签（分类/精选/表头/`dt`/范围 chip）全部去掉 mono 与 `uppercase`，只把数字与日期留在 mono + `tabular-nums`。

### 9.4 手机密度（G1）

行高 **178px → 138px**：平台与核验并排成一行（-21）、费用单元格不再重复范围标签（-20）、
引导区的推荐词在手机上让位（-37，只留"12 项公开资源，不需要本站账户"）。
结果：@375×812 首屏完整可见行数 **1 → 2**，页面高度 3314 → 2831。

### 9.5 复验结果

| 断点 | 横向溢出 | 页面高 | 首屏完整行 | 首行距顶 |
|---|---|---|---|---|
| 375×812 | 0 | 2831 | 2 | 534 |
| 768×1024 | 0 | 2061 | 5 | 545 |
| 1440×900 | 0 | 1654（含 2 赞助位） | 7 | 389 |

`reduced-motion` → `getAnimations()=0`；焦点环 `2px solid rgb(36,92,66)`；展开面板 271px 且含"平台"。
四套门禁：单元 321 / browser 10 / instances 4 / admin 36，全部通过。
脚本：[verify-fixes.mjs](../../../reports/ui-audit/after/verify-fixes.mjs)（数据 [verify-fixes.json](../../../reports/ui-audit/after/verify-fixes.json)）。

### 9.6 仍未处理

G2（含赞助位的页高口径）、G3（Tab 到搜索第 14 站）、G4（三列近乎常量的"假密度"）、
G5（`node_modules/zod@4.6.7` 与 lock 的 `3.25.76` 漂移导致 `astro check` 9 个 error，属环境问题）。
逐条见 [README 的缺口表](./README.md)。
