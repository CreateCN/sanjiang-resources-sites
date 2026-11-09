# 出厂终审 · C 方案（模板味）· finish-gate-c

审的对象：`docs/design/ui-refresh/preview/scheme-c.html`、`preview/scheme-c-media.html`、
`preview/scheme-c-motion-1/2/3.html`、`prototype/?scheme=c`。
方法：真实 Chromium（Playwright 1.56，本机 chromium-1248）在 1440 / 768 / 375 渲染并测量，
脚本 `reports/ui-audit/finish-gate/probe*.mjs`，原始数据 `probe.json` / `probe2.json` / `probe3.json` / `panels.json`，
截图 `c-1440-viewport.png`、`c-375.png`、`m2-hover.png`、`m2-375-viewport.png`、`c-search-focus-settled.png`。

## 判定：HOLD（4 项必修，0 项需要重做）

C 的结构与降级规则是真的（无图不留位、直角表格、核验三态、caveat 文案），
但**页面最外层可被替换的三样东西全部是通用的**：h1/引导句、四个列里的三个、精选条。换掉 logo，
这个页面可以属于任何一家软件目录站——这正是 gate 要拦的东西。

## 必修（必须改）

| # | 问题 | 证据 | 改法 |
|---|---|---|---|
| M1 | h1 是栏目名、引导句是操作说明，产品主张被丢掉 | `preview/scheme-c.html:3284-3285`；原型同一句 `prototype/app.js:472-474`；对照 A/B 反而写了主张 `app.js:165`、`app.js:343`；服务端已有可用文案 `src/lib/site-config.ts:104` | h1 用现站 `为学习，找到好工具。`（`index.astro:47` 已在 title 用），引导句用 `site.description`（含"三江学院 / 开源工具、开放课程与学生资源 / 先了解条件"）；"展开任意一行…"降级为表格下方一行 muted 说明或删除 |
| M2 | 四列里三列在真实数据上近乎常量，是假密度 | 实测取值分布（`panels.json`）：费用 8/12 为"免费"、平台 7/12 为"Windows · macOS +1"（唯一变化的 Linux 被折进 "+1"）、核验 10/12 为"官方信息已核对"；`c-375.png` 中 8 条"免费"各占一整行 | 改"例外优先"列：`资源` / `条件`（仅 `access !== 'open'` 时显示徽标，夹具 12 条里 3 条例外）/ `费用`（仅非"免费"显示文字）/ `核验`（状态 + 日期，日期本身有 10 有/2 无）；平台降级为摘要行尾 muted 文本 |
| M3 | 精选条脱离"目录即详情"，且丢了编辑理由 | `preview/scheme-c.html:3300-3318` 渲染为 `<a>`；实测 `hiddenFeaturedRow: 1`（该行在表内隐藏）→ 全站唯一不能就地展开的资源；现站精选有 `适合做什么 / 使用前先看`（`index.astro:102`），C 版只剩名称+摘要 | 精选条改 `<details>` 复用同一面板；或至少在第二行补 `适合：论文写作 · 文献管理 · 参考文献`（来自 `tags`）+ caveat 一行 |
| M4 | 中文标签套了 mono + uppercase + 字距，纯装饰且伤可读性 | 实测 `.C-rail__label` mono/uppercase/1.26px/10.5px、`.C-thead` uppercase 0.66px/11px、`.C-featured__label` 1.26px、`.C-panel__facts dt` uppercase 0.44px，均见 `probe.json`；与 `02-design-system.md:72`（"不要给中文加 text-transform"）直接冲突 | 中文标签去掉 `text-transform` 与 mono；mono + `tabular-nums` 只留给数字和日期 |

## 必须改（无障碍/降级，gate 硬门槛）

| # | 问题 | 证据 | 改法 |
|---|---|---|---|
| M5 | ≤1080px 起"核验不等于实测"整块消失；≤600px 品牌名消失，链接无可读名 | `preview/scheme-c.html:1980-1983`（≤1080 隐藏 note/label/foot）；`2274-2276`（`.brand > div { display:none }`）；实测 375 下 `brandInnerText = "三"` 且 mark `aria-hidden="true"`，`aria-label` 为 null | 核验口径并入 `.C-intro` 副句或表格脚注（现站 `index.astro:92` 已有该句）；`.brand` 必须保留 `aria-label={`${site.name}首页`}`（`Layout.astro:59`） |
| M6 | 搜索框的焦点环被 `outline:none` 吃掉，只剩 1px 边框变色 + 约 1.1:1 的光晕 | `.C-toolbar__search input { outline: none }` + `:focus-within` 边框实测 `rgb(107,109,113)`（5.18:1）、`box-shadow` accent@10%；与 `02-design-system.md:141` 的 2px 环规则不符 | 用 `:has(:focus-visible)` 给 wrapper 补 `outline: 2px solid var(--accent); outline-offset: 2px`，保留光晕 |
| M7 | 表头 `aria-hidden`，读屏拿不到列名 | `preview/scheme-c.html:3289`；实测 `theadAriaHidden: "true"`，行内只有裸文本序列 | 每个单元格前缀 `<span class="sr-only">费用：</span>`，或表头改 `role="row" + columnheader` |
| M8 | 键盘要 14 次 Tab 才到搜索 | `probe3.json` 的 tabOrder：skip → brand → 6 个分类 → 了解收录标准 → 4 个页脚链接 → 搜索 | 把 `C-rail__note a` 与 `C-rail__foot` 4 个链接移到 main 之后（视觉位置靠 rail 的 grid 保持到底部） |

## 可以留（不要因为"看着普通"就改）

| # | 元素 | 为什么留 |
|---|---|---|
| K1 | 左侧分类 + 计数 + 2px 指示条 | 计数是真实分布（2/3/3/2/2），指示条只标当前项，无装饰 |
| K2 | 核验三态（圆点 + 文案 + 日期） | 三态语义 + 日期是本产品独有；不依赖颜色单独传达 |
| K3 | 展开面板的"需要注意" | 全站最不可替换的文本，如 `本轮官方站点抓取多次超时或连接失败，资料待复核`（`panels.json`），任何模板站都不会有 |
| K4 | 精选是一条通栏而不是卡片 | 直接对抗 `01-audit.md` P3 的卡片网格 |
| K5 | 无图不占位（`RENDERABLE` 白名单，`scheme-c.html:2846-2849`） | 真降级规则，不是所有站都做得到 |
| K6 | 表格直角、行 hover 只换底色（静态版，`preview/scheme-c.html:1820-1822`） | 信息结构是表不是卡 |
| K7 | 三档无横向溢出、reduced-motion 动画归零 | 实测 `scrollWidth == innerWidth`（375/768/1440）、`document.getAnimations().length === 0`（`probe3.json`） |
| K8 | 单字品牌方块 | 只要来自 `site.name` 且 `Layout.astro:59-63` 的 logo 优先逻辑不变，它是合理的回退 |

## 动效档位：选 C-2，但要减三项

**结论：C-2（手感），去掉悬停上浮/卡片化、去掉逐字标题、去掉阅读进度条。** 即"C-2 的时序 + C-1 的悬停"。

证据：
1. **C-2 现在的悬停与设计系统自相矛盾。** 实测 hover 后行变成 `border-radius: 8px` + `1px` 描边 + `18px/30px` 投影 + `translate: 0 -3px` + `z-index:3`（`probe.json` 的 `hoverC2`，截图 `m2-hover.png`，浮起的行与下一行之间裂开 3px）。`02-design-system.md:107` 写"列表行、表格单元保持直角"，`03-scheme-c-ledger.md:69` 写"行 hover 仅 `--surface-2`；不出现圆角卡片"。这就是 `01-audit.md` P1/P3 要清掉的卡片网格，换个方向又请回来了。
2. **C-2 的入场确实比 C-1 慢一档，但可接受。** `05-scheme-c-motion.md:197-199` 实测 300ms 时可见行 4（C-1 为 6），700ms 都到 11，结构 150ms 到位。首屏是"扫目录"的任务，慢 200ms 换弹性手感可以接受；C-3 的 1 行则不可接受。
3. **C-3 的两处编排没有信息量。** 实测 `scheme-c-motion-3.html` 把 h1 拆成 4 个 `.char`，延迟 60/115/170/225ms（`probe.json` 的 `c3title`），而 h1 文本是"资源目录"——给四个字的栏目名做逐字入场；页面高 1181px（约 1.3 屏），右侧 2px 阅读进度条度量的是几乎不存在滚动。
4. **C-2 的降级路径已被验证。** `reduced-motion` 下 hover 只剩底色（radius 0、shadow none、translate none）、展开时 `getAnimations() === 0`（`probe3.json`）。这条降级是 C-2 可以上的前提。

保留的 C-2 内容：展开 320ms 弹簧、收起"内容 100ms 先消失再收高度 220ms"、筛选 FLIP 260ms、计数逐位滚入、分类药丸 320ms 弹簧、`overflow-anchor: none`。

## 与其他角色的交接（必须先对齐，否则会返工）

1. **`[data-resource]:visible === 12` 与"精选行隐藏"冲突**（`tests/browser.mjs:44-47` vs `02-design-system.md:214`）。改法：精选条带上同一组数据钩子（`data-resource data-category data-kind data-platforms data-search`），表内隐藏行保留 `data-resource` 但 `hidden`；无筛选时 11 行 + 精选条 = 12，筛选命中精选时条隐藏、行回表 = 1。
2. **资源名不再是链接**：`<details><summary>` 里放 `<h3><a>` 会与"点行展开"打架（点链接会导航而不是展开）；而 `<summary>` 只接受 phrasing content，`<h3>` 严格来说不合法。`tests/browser.mjs:185,220` 依赖 `h3 a`。需要二选一：`<span role="heading" aria-level="3">` + 改测试定位；或 `<h3>` 放 summary 内接受不规范。
3. **`#result-count` 文案**：`tests/browser.mjs:111` 断言 `共 12 项`，C 版渲染 `12 项`（`preview/scheme-c.html` renderC 的 `C-toolbar__count`）。二选一，别两头改。
4. **搜索框 id**：C 版用 `data-search-input`/`#C-kind`，正式实现必须回到 `#search`/`#portal-kind`/`#portal-platform`（`index.astro:65,78`，测试与 CSS 都依赖）。
5. **占位符退化**：现站 `搜索工具或任务，例如：论文、Python、录屏`（`index.astro:65`）与三个真实示例 chip（`data-search-term`）在 C 版变成通用的 `搜索资源、用途或标签`（实测 placeholder），`search_miss` 上报仍在但示例没了。建议保留示例型占位符。

## 未验证 / 假设

- 真实实例里 `access` / `scope` 的分布：本机 `data/site.sqlite` 无已发布行（`published=0`），只能以夹具 `tests/fixtures/content.ts` 为准（9 open / 1 conditional / 1 student-verification / 1 unknown）。若线上数据里代价门槛占比更高，M2 的"例外优先"仍然成立，但列宽需要按例外比例调。
- 未在真机 iOS Safari 上验证 `backdrop-filter` 与 `<details>` 的组合；玻璃工具条只在 Chromium 下测过。
- 未验证真实站点（`npm run dev` + 数据库）下的 C 实现——目前审的是静态示例页与原型，不是 Astro 渲染结果。
