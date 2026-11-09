# R2 前台改造 · 证据化验收报告（Reality Check）

> 角色：testing-reality-checker。默认结论 NEEDS WORK，只有实测证据能翻案。
> 本文件只写**实测到的东西**；推断与未验证项单列在 §7。
> 复现命令见 §6，原始数据在同目录 `before/`、`now/`（JSON + 截图）。

生成时间：2026-11-01T16:05+08:00
被测对象：`HEAD 9f54530`（改造前基线）与 **工作区 15:49 冻结快照**（R1 首页 + R2 进行中）

---

## 0. 结论

**NEEDS WORK（不通过）。** 3 项阻断、4 项重大、2 项口径待定。

| 编号 | 项 | 实测 | 判定 |
|---|---|---|---|
| **B1** | 文字对比度（硬门槛，WCAG 1.4.3） | `/about/` 的「本页目录」= **3.50:1**（11.5px，需 4.5） | ❌ 阻断 |
| **B2** | 控件边界对比度（硬门槛，1.4.11） | `.field` 的 input/select/textarea 边框 = **1.45:1**（需 3.0） | ❌ 阻断，且比改前更差 |
| **B3** | 焦点环一致性（本轮自定硬指标 #2） | 采样 5/5 页，**同页内 3px 与 2px 并存** | ❌ 阻断 |
| **M1** | G3 键盘顺序（PM 目标 ≤10） | 1440 首页搜索 = 第 **14** 站 | ❌ 重大，未达标 |
| **M2** | 性能预算（"先定后写"） | 单页 CSS **29.5KB → 52.0KB**（+76%）；死规则 34.7–41.5KB（56–67%）；服务端**无压缩** | ❌ 重大，预算缺位 |
| **M3** | CLS | 首页 0 → **0.093**（375） | ⚠ 未破 0.1，余量仅 7% |
| **M4** | 表单错误状态 | 空提交后**DOM 内无错误文案**，只有原生英文 tooltip + 红边 | ⚠ 重大，状态不完整 |
| P1 | G2 页高口径 | 已实测两种口径：**含赞助位 1654 / 无赞助位 1437**（1440）。"≤1300 无赞助口径"这一目标当前**未达成**，差 137px | ⚠ 口径已拆开，目标需重定 |
| P2 | G4 列密度 | 未改，无实测 | ⚠ 未进入本轮 |

判定口径：题面把可访问性定为硬门槛，因此 B1/B2/B3 任一未修即"不通过"，不因其余 20 项通过而折抵。
**必须同时说明：被测的 R2 成品是 15:49 的进行中快照，不是收口版本。** 下表 R2 数值只对该快照负责；收口后须整份重跑（§6），本报告不构成对未完成工作的判决。

一句话建议：**先修 B1/B2/B3 三处（都是 CSS 单行级改动），再决定 M2 的预算口径，然后才谈"R2 完成"。**

---

## 1. 基线怎么取的（先交代，避免"拿错对照"）

改造前的 8 个页面**已经不在工作区里**：15:44–15:46 期间 `404 / about / feedback / updates / guides/index / scenarios / GuideArticle / ResourceDetail` 被逐个改写（`git status` 的 `M` 从 5 个涨到 12 个）。所以基线不能取工作区，取的是 `git archive HEAD`：

| 步骤 | 做法 | 位置 |
|---|---|---|
| 基线树 | `git archive HEAD \| tar -x -C .reality-tmp/before`（HEAD 里 8 页仍是旧 `.portal-*`） | `.reality-tmp/before/` |
| 依赖 | `node_modules` 符号链接到工作区（不重装、不改 lock） | 同上 |
| 数据 | `sqlite VACUUM INTO` 快照工作区 DB，避免读写他人正在用的库 | `.reality-tmp/before/data/site.sqlite` |
| 构建 | `astro build`（**绕过 `astro check`**：G5 的 9 个 zod 错误让 `npm run build` 必然失败） | `.reality-tmp/before/dist` |
| 运行 | `node dist/server/entry.mjs`，生产模式，:4398 | — |

对照快照：15:49 复制 `src/ scripts/ public/ 配置` 到 `.reality-tmp/now/`，同法构建运行在 :4397。
浏览器：Chromium **156.0.8078.4**（Playwright 1.64.1，`--no-sandbox`）。
断点：375×812 / 768×1024 / 1440×900，另加 **320×640**（WCAG 1.4.10 Reflow 要求）。

两处数据夹具必须交代：
- 基线库 `guides` 表 **0 行**，无法测"指南长文"页。为此在两份快照库里各写 2 篇指南（一长一短），**只进 `.reality-tmp` 下的快照库，不碰工作区 `data/site.sqlite`**（脚本 `r2-guide-fixtures.mjs` 强制要求显式 `--db`）。
- 基线库 `sponsors` 表 **0 行**。这直接影响 G2：`UI/README.md` 的 1654px 是"含 2 个赞助位"的数字，当前库不含赞助位——**两者不是同一个页面**。
  已用仓库自带的 `tests/fixtures/seed-site.mjs`（空库初始化 + 12 资源 + 2 赞助位）建了第三个实例（:4396）把两种口径都量出来：**含赞助位 1654px / 无赞助位 1437px**（1440），375 档 2831 / 2588。1654 与文档一致，说明文档写的是含赞助口径；那么文档里"≤1300 是无赞助口径"这个目标，对着实测 1437 **差 137px，当前未达成**。

> 自查记录：本轮第一次全量跑 `now` 时，我自己的边界夹具（清空 `guides`、改 `python` 内容）污染了快照库，导致 `/guides/<slug>/` 被 404 改写、详情页少了"相关指南"区块。发现后已重建干净库并整份重跑，`now/` 下数据为干净库结果；夹具结果单独留在 `now/states/`。

---

## 2. 逐项实测（三档断点）

### 2.1 通过项（先给证据，不掩盖）

| 检查 | 方法 | 基线（HEAD） | R2 快照 | 判定 |
|---|---|---|---|---|
| 横向溢出（文档级） | `scrollWidth − clientWidth` | 9 页 × 3 档全 **0** | 全 **0** | ✅ |
| 320px Reflow | 320×640 出界元素计数 | 9 页全 **0** | 文档级 0；12 个元素落在 `overflow:auto` 容器内（`realOverflow = 0`） | ✅（见 R8 说明） |
| 语义：h1 | DOM 统计 | 每页 1 个 | 每页 1 个 | ✅ |
| 语义：标题跳级 | h1→h6 序列 | 0 | 0 | ✅ |
| 语义：地标 | header/main/footer/nav | main=1、nav 全部带 `aria-label` | 同 | ✅ |
| 语义：跳转链接 | `a[href^="#main"]` | 9/9 存在 | 9/9 | ✅ |
| 表单标签 | label / aria-label 覆盖 | 0 个无标签控件 | 0 | ✅ |
| 空链接名 | 可访问名计算 | 0 | 0 | ✅ |
| 重复 id | — | 0 | 0 | ✅ |
| reduced-motion | `document.getAnimations()` | 0 动画 | 载入后 0、交互后 0 | ✅ |
| 触控目标 <24px | 逐元素包围盒（详见 §7.10 的假阳性更正） | 详情页 **9** 处独立小目标 | 内容页 **0**；首页 11–12 处（多为 `<summary>` 内标题链接） | ✅ 已修 |
| h1 字号一致性 | computed fontSize | 8 页+404 = **5 种**（375: 28/30/32；1440: 32/44/46）；含 R1 前旧首页则 7 种 | **4 种**（375: 30、404 26；1440: 37.44、404 34） | ✅ 大幅收敛（404 仍例外） |
| 非常规状态 · 空数据 | 清空 `guides` 后 `/guides/` | 空状态渲染、0 溢出 | 同 + 「0 篇指南」计数 | ✅ |
| 非常规状态 · 超长内容 | 96 字标题 + 不可断长 URL + 长平台名 | 0 溢出（375/768/1440） | 0 溢出 | ✅ |
| 非常规状态 · 停用资源 | `discontinued_at` + 替代资源 | 「这条资源已停止展示」+ 原因 + 替代 | 同，且补了「这一页保留下来是为了…」 | ✅ |
| 非常规状态 · 404 | `/resources/no-such-resource/`、`/does-not-exist/` | 404 页 + 恢复入口 | 同（HTTP 404 保持） | ✅ |
| 非常规状态 · 提交回执 | 真实 POST 一次 | `.notice` + `role=status` + 回执号 | 同 | ✅ |
| 无 JS 依赖 | `transfer.js` | 8 页 **0 字节 JS** | 8 页仍 0；仅首页 +7,188B | ✅（首页除外） |
| 既有门禁 `test:browser` | 对 R2 快照跑（`TEST_BASE_URL` 指向 :4396 夹具实例） | 10/10 pass | **10/10 pass** | ✅ 未破既有契约 |

> 结论：这 8 页的**结构层是干净的**。问题不在语义，在视觉门槛与预算。

### 2.2 阻断项

#### B1 文字对比度：`--ink-4` 被当文字用（3.50:1）

| 项 | 内容 |
|---|---|
| 位置 | `src/styles/pages.css:831-833` `.page-toc__label { color: var(--ink-4) }`；token `src/styles/site.css:1423` `--ink-4: #86878b` |
| 实测 | `/about/` 三档一致：fg `#86878b` / bg `#fcfcfb` = **3.50:1**，11.5px / 400（小字需 4.5:1） |
| 证据 | `now/now.json` → `pages[about/375|768|1440].contrast.failures[0]`；截图 `now/now-about-375.png` |
| 判定 | 违反 1.4.3；且违反本方案自定硬指标「`--ink-4` 不出现在任何文字上」「所有正文文字 ≥4.5:1」（`docs/design/ui-refresh/07-r2-visual-system.md:450`） |
| 覆盖度 | 27 组页面×断点里，3 组（about 的三档）各 1 处，指向**同一个**元素；其余 24 组 0 失败。共抽查文本节点 36–176 个/页，`background-image` 未知项 0 |
| 其余 `--ink-4` 用法经逐个核对均非文字 | `pages.css:87`（`/`）、`:165`（`·`）、`:196`（`·`）、`:308`（`li::marker`）、`:955`（实测页面未渲染）——3.50:1 用于非文本装饰可接受 |

**最小修法**：`.page-toc__label` 的 `--ink-4` → `--ink-3`。实测 `--ink-3 #6b6d71` 对纸色 **5.05:1**，对 `#f7f7f4` 4.83:1，均达标。一行改动。

#### B2 控件边界对比度：1.45:1，比改前更差

| 项 | 内容 |
|---|---|
| 位置 | `src/styles/pages.css:990-994` `.page .field :where(input, select, textarea) { border: 1px solid var(--line-strong) }`；`--line-strong: #d5d4ce`（`site.css:1418`） |
| 实测 | `/feedback/`：`#d5d4ce` vs 相邻底色 `#fcfcfb` = **1.45:1**；首页工具栏两个 select = **1.47:1**（vs `#fefefe`） |
| 对比基线 | 旧版 `#c4d2c4` 对自身底色 **1.43:1**。改后 1.45 > 1.43 —— **实质未改善** |
| 判定 | 违反 1.4.11（需 3:1）；违反方案文档 §3.6 指定值（那里写的是 `--ink-4` → 3.50:1）与硬指标 #3「所有控件边界 ≥3:1」 |
| 证据 | `before/nontext.json` / `now/nontext.json` → `pages[].controls[].border` |
| 影响面 | 全部表单控件（反馈页 4 个 + 首页工具栏 2 个 select）。`aria-invalid` 红边 `#973434` 是另一条规则，不受影响 |

**最小修法**：`pages.css:994` 的 `--line-strong` → `--ink-4`（3.50:1，过 3:1 但余量薄）或 `--ink-3`（5.05:1）。**必须同步改 hover(`:1007`) / focus(`:1009`) / invalid(`:1015`) 三态的差值**，否则状态区分反而消失。

#### B3 焦点环两套（同页并存）

| 项 | 内容 |
|---|---|
| 位置 | `src/styles/site.css:69-75`（`a/button/input/select:focus-visible` → **3px / offset 4px**）；`src/styles/pages.css:1184-1187`（`.page :focus-visible` → **2px / offset 2px**）；`src/styles/ledger.css:1268-1271`（`.ledger :focus-visible` → 2px / 2px） |
| 实测 | 采样 `/`、`/feedback/`、`/resources/zotero/`、`/guides/<slug>/`、`/about/` **5/5 页每页都有两种取值**：跳转链接与页头导航 = `solid 3px`，`.page` / `.ledger` 域内元素 = `solid 2px` |
| 判定 | 本轮硬指标 #2「焦点环 8 页一致、可见」**未达成**。可见性两项都过：环色 `rgb(36,92,66)` 对背景 **7.62–7.82:1**（需 3:1），`noRing = 0` |
| 证据 | `now/nontext.json` → `rings[].outline`；`now/now.json` → `keyboard.stops[].outline` |
| 附带修好一处 | 旧版 `textarea` 落到 UA 默认 `outline: auto 1px`（基线实测），新版被 `:where(input, select, textarea)` 覆盖为 2px —— 是改进 |

**最小修法**：把 `site.css:69-75` 的 3px/4px 改成与 `pages.css:1184` 一致的 2px/2px。**风险**：`site.css` 是全局底本，admin 也吃这条规则（`AdminLayout.css` 独立，但 `site.css` 跟随 Layout），改前需确认后台观感——这条需要架构角色点头。

### 2.3 重大项

#### M1 G3：首页搜索仍在第 14 站

| 项 | 内容 |
|---|---|
| 位置 | `src/pages/index.astro:58` `<Layout ... header="none">`；整个 `LedgerRail` 落在 `<main id="main">` 内 |
| 实测（Tab 顺序，1440） | 1 跳转链接 → 2 rail 品牌 → 3–8 六个分类按钮 → 9「了解收录标准」→ 10「使用指南」→ 11「收录说明」→ 12「反馈与推荐」→ 13「管理入口」→ **14 `input#search`** |
| 变化 | 基线首页搜索 = 第 **18** 站（375 第 13、768 第 14）；R1 后 = **9 / 9 / 14**（375/768/1440）。目标 ≤10 **仅 1440 未达标**，差 4 站 |
| 关键副作用 | 「跳到主要内容」指向的 `#main` **包含这 12 个导航站** —— 跳转实际没跳过导航（`header="none"` 让 rail 顶替了 header，但语义上没进 `<header>`） |
| 证据 | `now/now.json` → `pages[home/*].keyboard.stops`（带 `insideMain` 标记）；`before/before.json` 同字段 |

**最小修法（两选一，需与架构的 DOM 顺序 vs grid 定位对比对齐）**：把 rail 里 5 个次级链接（9–13）在 DOM 中移到搜索之后 → 减 5 站，得到 9 站，达标；或把搜索提到分类按钮之前。
**注意**：`tests/browser.mjs:229` 断言「第一站是 `跳到主要内容`」，`tests/browser.mjs:219` 起还断言搜索填值/清空行为 —— 动 DOM 顺序时这两处不能破。

#### M2 性能预算缺位：CSS +76%，死规则 56–67%

| 项 | 内容 |
|---|---|
| 实测（单页 CSS，未压缩字节） | `/` **29,467 → 52,006**；其余 8 页 **29,467 → 51,951** |
| CSSOM 死规则（本页 0 命中） | 基线 13.0–21.7KB（36.7–64.5%）→ R2 **27.4–41.5KB（44.6–67.3%）** |
| 传输层 | 有强缓存（`Cache-Control: public, max-age=31536000, immutable`，指纹文件），但**无 `Content-Encoding`**：服务器裸发 31,447 字节 CSS，无 gzip/br（`compose.release.yml`、`docker-compose.yml`、`Dockerfile`、`src/server/` 均无压缩中间件） |
| JS | 基线 8 页 **0 JS**；R2 首页 **+7,188B**（筛选/FLIP/展开），其余 8 页仍 0 |
| 判定 | 「性能预算先定后写」没有落成数字。现状：首访每页多付 ~22.5KB CSS，其中一半以上是 0 命中规则；页内还留着为回滚保留的旧 `.portal-*` 全量 |
| 附带发现 | 这 8 页**改造前就有 37–65% 死规则**——死代码不是 R2 引入的，但 R2 让它翻了一倍 |

**这是本轮最该被产品/架构拍板的一项**：回滚靠 git 还是靠"线上保留旧规则"，成本差 20KB/页/首访。
另：服务端无压缩是**独立于本轮**的部署问题，收益比任何 CSS 重构都大（64KB → gzip 约 10–12KB；此数为估算，**未实测**，属假设）。

#### M3 CLS 从 0 升到 0.093

| 项 | 内容 |
|---|---|
| 实测 | 首页 375 = **0.093**、768 = **0.0557**、1440 = **0.0365**；基线三档全 **0**；其余 8 页全 **0** |
| 位移源 | 375：`SECTION`；1440：`SECTION` + `A` + `svg`（`now.json` → `perf.shifts[].sources`） |
| 判定 | 未破 0.1（"good" 线），但余量仅 7% —— 这类"刚好及格"的数值最容易被下一轮一个动效改回红 |
| 未验证 | 未定位到具体元素（`sources` 只给 nodeName），需 Performance 面板 Layout Shift 区复核 |

#### M4 表单错误状态：只有红边，没有文案

| 项 | 内容 |
|---|---|
| 实测 | `/feedback/` 空提交后（375 与 1440 一致）：`:user-invalid` 红边生效（`border = rgb(151,52,52)` ✅）、焦点落到 `#feedback-title` ✅、`aria-describedby` 只指向 hint；**`aria-invalid` 缺失**、**DOM 内无任何错误文案节点**（`.error` / `[role=alert]` 均 0 个）；唯一提示是浏览器原生 **英文** "Please fill out this field."（页面 `lang="zh-CN"`） |
| 对照基线 | 基线同样无 DOM 文案，且连红边都没有 → R2 修了一半 |
| 判定 | 本方案状态矩阵要求错误「进 `.error` 6.57:1 + 状态行播报」，实测未达成。对读屏用户等于"提交失败但没有任何可读原因" |
| 证据 | `now/states/now-states.json`；`before/states/before-states.json` |

**最小修法**：提交失败时给 invalid 控件写 `aria-invalid="true"` + 中文 `.error` 节点并追加进 `aria-describedby`；或在已有 `#form-status[role=status]` 播报中文原因。

---

## 3. 非阻断摩擦（不判失败，但需要有人认领）

| # | 现象 | 实测 | 位置 |
|---|---|---|---|
| F1 | 手机首页分类条只露出 2 / 6 | 375：`nav.ledger-nav` `scrollLeft=0` 时 `scrollWidth 606 / clientWidth 277`；768 才 606/606 全见。无渐隐/箭头提示可横向滚动 | `LedgerRail.astro` + `ledger.css` |
| F2 | 「收录说明」目录条在手机是横向滚动 | 375：`nav.page-toc` `scrollWidth 836 / clientWidth 339`，7 条里 5 条不在视口内，无提示 | `about.astro` + `pages.css` `.page-toc` |
| F3 | about 页 Tab 站数上升 | 17 → **25**（新增 7 条目录 + 页脚按钮），其中 8–15 是目录。对屏幕阅读器与键盘用户是新增成本 | `about.astro` |
| F4 | 首屏填充色面积 | 未做像素统计（本报告不覆盖视觉配额），仅记录未测 | — |

F1/F2 都满足 WCAG 1.4.10（内容可滚动到，`realOverflow = 0`），所以**不算失败**；但「2/6 可见且无提示」是手机端主导航的可发现性问题，建议由设计终审判断是否接受。

---

## 4. 截图与数据索引

| 用途 | 文件 |
|---|---|
| 8 页 × 3 档整页 / 首屏 | `before/before-<page>-<width>[-viewport].png`、`now/now-<page>-<width>[-viewport].png` |
| 非常规状态 | `before/states/*.png`、`now/states/*.png`（空态 / 超长 / 停用 / 404 / 校验 / 回执） |
| 主数据 | `before/before.json`、`now/now.json`（27 组页面×断点） |
| 非文本对比度 | `before/nontext.json`、`now/nontext.json` |
| 状态数据 | `before/states/before-states.json`、`now/states/now-states.json` |

关键截图：`now/now-about-375-viewport.png` 能直接看到目录条在右边缘被切断（7 条目录不换行，836px 内容塞进 339px 窗口）。
空状态对照用 `before/states/before-guides-empty-1440.png` 与 `now/states/now-guides-empty-1440.png`（注意：主审计目录 `before/` 与 `now/` 里的 guides 页是**有内容**版本，因为两份快照库都写了 2 篇指南夹具；空状态只在 `states/` 下）。

---

## 5. 产品指标可达性（回答"PM 指标是否可测量"）

没有拿到 PM 的 R2 指标表，所以只给"能否测量 + 当前实测值"，不替 PM 定目标：

| 指标 | 可测？ | 仪器 | 当前实测 |
|---|---|---|---|
| 键盘到搜索站数（G3） | ✅ | Tab 遍历 | 9 / 9 / 14（375/768/1440） |
| 桌面页高（G2） | ✅ 但**口径必须写清** | `scrollHeight` | 首页 1440：**含赞助位 1654 / 无赞助位 1437**；375：2831 / 2588。内容页（无赞助位）：900（guides）/ 983（404）/ 1218（feedback）/ 1306（scenario）/ 2253（guide）/ 2247（detail）/ 3534（about） |
| h1 字号一致性 | ✅ | computed style | 4 种（26 / 30 / 34 / 37.44） |
| 文字对比度 | ✅ | 亮度公式 + alpha 合成 | 唯一失败 3.50:1 |
| 控件边界对比度 | ✅ | 同上 | 1.45–1.47:1 |
| 焦点环一致性 | ✅ | `outline` 去重 | 2 个值 |
| 横向溢出 / Reflow | ✅ | 包围盒 + 滚动祖先判定 | 真溢出 0 |
| CSS/JS 预算 | ✅ | 资源字节 + CSSOM 命中率 | 52.0KB / 死 56–67% / 首页 +7.2KB JS |
| CLS / LCP | ✅（局限见 §7） | PerformanceObserver | CLS ≤0.093；LCP 48–140ms（回环） |
| 「不像通用模板」「有辨识度」 | ❌ | — | 不可测，须设计终审给可核对判据 |

---

## 6. 验收清单（可执行）

**前置：先把工作区冻结**（提交 / `git stash` / 复制快照）。本次实测期间工作区在 4 分钟内被改了 7 个文件，不冻结就没有可比对照。

```bash
# 0) 取基线（只需重取时）
git archive HEAD | tar -x -C .reality-tmp/before
ln -s "$PWD/node_modules" .reality-tmp/before/node_modules
cd .reality-tmp/before && DATABASE_PATH=./data/site.sqlite node node_modules/astro/bin/astro.mjs build
HOST=127.0.0.1 PORT=4398 DATABASE_PATH=./data/site.sqlite node dist/server/entry.mjs &

# 1) 主审计：语义 / 对比度 / 溢出 / 触控 / Tab / 性能 / 截图
node reports/ui-audit/scripts/r2-reality-audit.mjs \
  --base http://127.0.0.1:4397 --out reports/ui-audit/r2-reality/after --label after \
  --source "R2 收口构建"

# 2) 非文本对比度：控件边界 + 焦点环
node reports/ui-audit/scripts/r2-nontext-contrast.mjs \
  --base http://127.0.0.1:4397 --out reports/ui-audit/r2-reality/after/nontext.json

# 3) 非常规状态：先写夹具（只动快照库），再跑探针
node reports/ui-audit/scripts/r2-guide-fixtures.mjs --db <快照库>     # 指南内容（正常态用）
node reports/ui-audit/scripts/r2-edge-fixtures.mjs --db <快照库>      # 空态 / 超长 / 停用（状态测试用）
node reports/ui-audit/scripts/r2-state-probe.mjs \
  --base http://127.0.0.1:4397 --out reports/ui-audit/r2-reality/after/states --label after
```

**建议门禁阈值（需 PM/架构确认后写进 CI）**

| 编号 | 判据 | 当前状态 |
|---|---|---|
| R-1 | 9 页 × 3 档所有文字节点对比度 ≥4.5:1（大字号 ≥3.0） | ❌ about 3.50:1 |
| R-2 | 控件默认态边框对相邻底色 ≥3.0:1；hover/focus/invalid 三态互相可辨 | ❌ 1.45:1 |
| R-3 | 同页 `:focus-visible` 的 `outline` 去重 = 1，且环对背景 ≥3:1 | ❌ 2 个值（环色 7.62 ✅） |
| R-4 | 首页 `searchIndex ≤ 10`（三档） | ❌ 1440 = 14 |
| R-5 | 单页 CSS ≤45KB 原始字节 且 死规则 ≤40% | ❌ 52.0KB / 56–67% |
| R-6 | 首页三档 CLS < 0.05 | ⚠ 0.093 |
| R-7 | 表单失败后存在 `[aria-invalid=true]` + 指向非空中文文案的 `aria-describedby` | ❌ 无 |
| R-8 | 9 页 × 4 档（320/375/768/1440）`realOverflow = 0`（滚动容器内的不计失败，但需白名单登记） | ✅ |
| R-9 | 8 个静态页 JS 字节 = 0（首页除外） | ✅ |
| R-10 | reduced-motion 下运行中动画数 = 0 | ✅ |
| R-11 | 每页 h1=1、跳级=0、main=1、nav 全带 label、0 无标签控件 | ✅ |
| R-12 | 5 类非常规状态（空/超长/停用/404/回执）渲染且 0 溢出 | ✅ |

**若要把 R-1…R-12 落成 CI，最小做法**：把 `r2-reality-audit.mjs` 与 `r2-nontext-contrast.mjs` 各加一个 `--gate` 开关，按上表阈值 `process.exit(1)`，接进 `npm run test:browser` 之后。当前两个脚本只出数据、不判分。

---

## 7. 未覆盖 / 未验证（不得当成已通过）

1. **R2 收口版本未测**：快照 15:49，此后工作区仍在改；所有 R2 数值需重跑。
2. **无真实屏幕阅读器会话**（NVDA / VoiceOver / TalkBack 均未跑）。语义结论只到 DOM 结构层（h1 / landmark / label / aria 属性），**不等价于朗读顺序正确**。
3. **仅 Chromium**。未测 Firefox / WebKit / iOS Safari。`outline: auto`、`backdrop-filter`、`dvh`、`scrollbar-gutter` 这类差异最可能在这里翻车。
4. **LCP/CLS 是回环测量**：无网络/CPU 节流、无冷缓存差异。48–140ms 不能当真实用户 LCP，只能用于同环境前后对比。
5. **1.4.12 文本间距、2.5.8 间距例外**未逐条判定（我只按 24×24 包围盒报数，未测"外围 24px 内无其它目标"的例外）。
6. **M3 的位移源未定位到具体元素**（`sources` 只有 nodeName）。
7. **深色模式 / 打印样式 / forced-colors** 未测。
8. **/admin、API、数据层**按范围不动、未测；但 B3 的修法会碰到 `site.css`（admin 也吃），需架构确认。
9. **G2 只覆盖首页**：赞助位只出现在首页（sidebar + catalog-promotion 两个位置），场景/指南/详情页不含赞助位，未做"含赞助"推算。
10. **`test:admin` / `test:instances` 未跑**：两者都要求 `dist/` 不旧于 `src/`，而工作区正在被改（`pretest` 的 freshness 检查会直接失败）。admin 也不在本轮范围。`test:browser` 是绕开 freshness 检查、把 `TEST_BASE_URL` 指到冻结快照实例跑的，所以那条结论成立。
11. **假阳性更正（三条）**：
    - 初版探针把 `/feedback/` 蜜罐 `#website`（`aria-hidden` 容器内的可聚焦元素）报成缺陷；复核后它是 `tabindex="-1"` 的合规蜜罐（`feedback.astro:69-71`），**不成立**。
    - 首页 11–12 处「非行内 <24px 目标」里，约 10 处是 `<summary>` 内的行标题链接（整行 `<summary>` 本身就是点击目标，包围盒远大于 24px）；真正独立的是 rail 的「了解收录标准」（20px）。
    - 初版汇总表只打印了 `delta`（文档级滚动差），我据此说过"溢出 0"；实际 `now/about/375` 有 5 个、`now/home/375` 有 7 个元素出界，只是都落在 `overflow:auto` 容器内。现已在脚本里拆成 `realOverflow` / `inScrollContainer` / `clipped` 三个字段，避免再次混读。

---

## 8. 交接

**给前端（按顺序，都是 CSS/模板单点改动）**
1. B1：`pages.css:831` → `--ink-3`。
2. B2：`pages.css:994` → `--ink-4`（或 `--ink-3`），并同步 `:1007/:1009/:1015` 三态。
3. B3：`site.css:69-75` 3px/4px → 2px/2px（**先问架构**，影响 admin）。
4. M4：补 `aria-invalid` + 中文错误文案。
5. M1：次级链接移序（等架构给方案）。

**给架构**
- 回滚策略要回答：旧 `.portal-*` 是否继续随包发。M2 的数字就是"继续发"的代价。
- B3 的统一环会跨 admin/公开两套布局，需要你判断是改 `site.css` 还是加一层覆盖。
- 服务端无压缩建议单独立项（收益 > 本轮任何 CSS 重构，但属部署层）。

**给设计终审**
- 我能提供的可核对项：`/about/` 目录条在 ≤414px 变成 836px 横向滚动条，7 条里 5 条不可见且无滚动提示（`now-about-375-viewport.png`）——既是可用性问题，也是"成品感"问题。
- 请把「不像模板」落成可数的判据（可互换元素清单、区块节奏、字号档数），否则下一轮无法判定。

**给 PM**
- G2 需选口径（含/不含赞助位）；G4 要决定是否动表头语义（会动 `tests/admin-e2e.mjs:471-475` 与首页对资源标题的断言）。
- 请认领 §6 的 R-1…R-12 是否进 CI —— 否则"改好了"没有判定依据。

**缺失材料**
- PM 的 R2 指标表（基线来源 + 目标值）：我按"可测/不可测"反推，未与其对齐。
- 若有像素级设计稿，我未拿到，因此未做像素比对。
