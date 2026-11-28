# SJRS 前台 UI/UX 视觉优化 · 方案包

本目录是本次前台改造的完整设计依据：现状审查 → 统一视觉系统 → 三套信息架构方案 → 实施与验收计划。
三套方案共用同一份 tokens 与同一套约束，差异在**信息架构与密度**，不是换色换圆角。

## 当前进度

| 阶段 | 内容 | 状态 |
|---|---|---|
| 一 | 审查现有前台，形成视觉问题清单 | 已完成 → [01-audit.md](./01-audit.md) |
| 二 | 制定三份统一的设计系统与改造方案 | 已完成 → [02-design-system.md](./02-design-system.md)、[03-scheme-a-index.md](./03-scheme-a-index.md)、[03-scheme-b-editorial.md](./03-scheme-b-editorial.md)、[03-scheme-c-ledger.md](./03-scheme-c-ledger.md) |
| 3.5 | C 方案动效三档（克制 / 手感 / 编排） | 已完成，最终定为 **C-2′** → [05-scheme-c-motion.md](./05-scheme-c-motion.md) §9 |
| 三 | 前台 UI 改造 | **已完成落地**：首页改为 C 布局，tokens / 组件 / 断点 / 动效全部进代码 |
| 四 | 响应式 / 可访问性 / 功能回归 | **已实测**：三档无横向溢出、reduced-motion 归零、焦点环 2px、`test:browser` 10/10、`test:instances` 4/4 |
| 五 | 改前改后对比、确认无功能退化 | 指标已产出，**部分未达标项如实记录**（见下节）→ [04-implementation-plan.md](./04-implementation-plan.md) §6 |
| 六 | 内页统一（R2）：8 个前台内页 + `pages.css` + `PageHead` | **已完成**：页框/档头带/事实表规则、G3 键盘 14→10、焦点环与控件边界达标、表单字段级错误补齐 → [07-r2-visual-system.md](./07-r2-visual-system.md)、[08-inner-pages-impl.md](./08-inner-pages-impl.md) |
| 七 | 缺口收口：G2 页高 / G5 依赖 / G7 剪枝，G4 明确不做 | **已完成**（2026-11-27）：无赞助 1295 / 含赞助 1339、check 0 error、site.css −25.6KB、Tab 14→7；内页死规则残留与手机既有回归如实记录 → [09-gap-closeout.md](./09-gap-closeout.md) |

## 落地产物（第三阶段）

逐文件的拆分理由、回滚方式与实现差异见 [06-frontend-impl.md](./06-frontend-impl.md)。


| 文件 | 作用 |
|---|---|
| `src/pages/index.astro` | C 布局：侧栏 + 吸顶工具条 → 引导句 → 精选条 → 目录表 → 脚注 |
| `src/components/LedgerRail.astro` | 左侧分类脊（手机折叠为吸顶 chip 条，品牌与回首页入口不丢） |
| `src/components/LedgerRow.astro` | 目录行：`<details>` 行内展开 7 项事实 + 3 个动作，名称仍是 `<h3><a>` |
| `src/components/LedgerFeatured.astro` | 精选条（一条通栏，不是卡片）；带 `data-resource`，与表格行互斥 |
| `src/components/FilterBar.astro` | 搜索 + 类型/平台 + 重置 + 计数（`#result-count` 带 `aria-live`） |
| `src/styles/ledger.css` | C 布局全部样式，挂在 `.ledger` 命名空间；旧 `.portal-*` 死规则已剪（G7），回滚靠 git 历史 |
| `src/scripts/ledger-home.ts` | 筛选 / FLIP / 展开高度动画 / 指示条 / 计数；无入场编排 |
| `src/lib/media-availability.ts` | "图片是否可渲染"唯一判断，`ResourceImage` 与版式降级共用 |
| `src/lib/resource-state.ts` | 三态核验语义（已核对 / 待核对 / 已过期） |

## 已知缺口（如实记录，不要当成已完成）

| # | 缺口 | 现状实测 | 目标 | 状态 |
|---|---|---|---|---|
| G1 | 手机首屏完整可见行数 | @375×812 无赞助 **2 行**；含赞助 **1 行**（firstTop 546，2e5fe93 起的既有回归，见 09 §6） | ≥2 | ⚠ 含赞助口径待单独修复（无赞助口径达标） |
| G2 | 桌面页高 | @1440 无赞助 **1295px** / 含赞助 **1339px**（12 项夹具） | 双口径：无赞助 ≤1300、含赞助 ≤1400 | ✅ 已修（2026-11-27，桌面垂直节奏收紧 + 目录赞助紧凑条；手机/平板逐像素不变）→ [09](./09-gap-closeout.md) |
| G3 | 键盘 Tab 到搜索 | 三档均 **7 站**（main 在 DOM 先于侧栏，grid 显式定位还原视觉） | ≤10 | ✅ 已修（2026-11-27，DOM 顺序 + grid 定位）→ [09](./09-gap-closeout.md) |
| G4 | 列密度 | 费用 8/12 是「免费」、平台 7/12 相同、核验 10/12 同值，三列近乎常量 | 改「例外优先」列 | ❌ **明确不做**（维护者 2026-11-27 决定：数据前提不成立且不再补做） |
| G5 | `npm run check` | `npm ci` 后 zod=3.25.76，**0 errors / 0 warnings** | 0 error | ✅ 已修（2026-11-27）→ [09](./09-gap-closeout.md) |
| G6 | 手机行高 | 178px → **138px**（平台/核验并排 -21、去重范围标签 -20） | — | ✅ 已修 |
| G7 | 单页 CSS 体积 / 死规则 | site.css 37.9→12.3KB；首页 raw 32.9KB / 死规则 **20.1%**；内页 34.0KB / 死规则 46–67%（共享组件系统，结构性残留） | ≤45KB；首页死规则 ≤40% | ✅ 剪枝完成（2026-11-27，回滚靠 git）；内页 ≤40% 需组件原子化，留单独一轮 → [09 §3](./09-gap-closeout.md) |

> 迭代顺序（2026-11-27 更新）：G5/G2/G7/G3 已收口，G4 不做。剩余：G1 含赞助口径回归、内页组件原子化、G8 CLS / G10 压缩、待确认事项 2/4。

## 实测数据（`reports/ui-audit/after/verify-fixes.json`）

| 指标 | 375 | 768 | 1440 | 判定 |
|---|---|---|---|---|
| 横向溢出（`scrollWidth - innerWidth`） | 0 | 0 | 0 | ✅ |
| 页面高度 | 2831 | 2061 | 1654 | 见 G2 |
| 首屏完整可见行数 | 2 | 5 | 7 | ✅（C 目标 375≥2 / 768≥4 / 1440 见 G2） |
| 首行距顶 | 534 | 545 | 389 | ✅ |
| 分类 chip 可达 | 容器可横滑（265/606） | 全部可见 | 全部可见 | ✅ |
| 赞助位命中自身 | ✅ | ✅ | ✅ | ✅ |
| 品牌 / 回首页入口 | 1 个可见 `a[href="/"]` | 1 | 1 | ✅ |
| 平台信息可见 | ✅ | ✅ | ✅ | ✅ |
| `role=list` / 行 `role=listitem` | ✅ | ✅ | ✅ | ✅ |
| `reduced-motion` 动画数 | — | — | 0 | ✅ |
| 焦点环 | — | — | 2px solid `rgb(36,92,66)` | ✅ |

## 测试门禁（本轮实跑）

| 命令 | 结果 |
|---|---|
| `node --test tests/*.test.mjs`（单元） | **321 pass / 0 fail / 1 skip** |
| `node --test tests/browser.mjs` | **10 / 10 pass** |
| `node --test tests/instances.mjs` | **4 / 4 pass** |
| `node --test tests/admin-e2e.mjs` | **36 / 36 pass** |
| `npx astro build` | 成功（`astro check` 的 9 个 error 见 G5，与本次改动无关） |

## 三套方案一览

| | A · 索引 | B · 期刊 | C · 档案 |
|---|---|---|---|
| 信息架构 | 搜索 + 对齐目录表；精选是"加权首行" | 引导句 + 分类章节，阅读优先；精选独立成块 | 左侧分类 + 可就地展开的目录表；精选是一条通栏 |
| 视觉基调 | Linear / GitHub Docs：中性、紧凑、靠字重与分割线分层 | 编辑出版：衬线标题、章节编号、宽留白 | Notion 数据库：工具条 + 行 + 展开面板 |
| 12 项资源页面高度 @1440 | 2329px | 2889px | 1181px |
| 首屏可见目录行数 @1440×900 | 4 | 1（精选占首屏，目录从第二屏开始） | 9 |
| 页面级色块 | 白 + 纸色，无整块填充 | 几乎全部纸色，靠细分隔线分区 | 白底表格 + 左侧栏，无整块填充 |
| 圆角 | 只在控件（19 处） | 只在控件（8 处） | 控件与展开面板（53 处） |
| 适合的资源规模 | 10 项以上、长期增长 | 6–30 项、愿意维护文案 | 10 项以上、强调筛选与快速比对 |
| 主要代价 | 首屏较"素"，需要好的摘要文案；精选权重低 | 需要衬线字体可用性与更长的文案；首屏只有一条精选 | 展开面板要严格控制信息量 |

## C 方案 · 三档动效（本轮新增）

方案已定为 C。在同一套结构上做了三档动效强度，DOM 与信息层级完全一致：

| 档位 | 示例页 | 一句话 |
|---|---|---|
| C-1 克制 | [scheme-c-motion-1.html](./preview/scheme-c-motion-1.html) | 起止过渡 + 一次性入场，几乎意识不到动画 |
| C-2 手感 | [scheme-c-motion-2.html](./preview/scheme-c-motion-2.html) | 弹性曲线 + FLIP 重排 + 数字滚动 |
| C-3 编排 | [scheme-c-motion-3.html](./preview/scheme-c-motion-3.html) | 侧栏滑入、标题逐字、表格线生长、阅读进度 |

对比：[入场节奏 GIF](../../../reports/ui-audit/motion/compare-entrance.gif) · 录像 [C-1](../../../reports/ui-audit/motion/level-1.mp4) [C-2](../../../reports/ui-audit/motion/level-2.mp4) [C-3](../../../reports/ui-audit/motion/level-3.mp4)
说明与动效清单：[05-scheme-c-motion.md](./05-scheme-c-motion.md)

## 三个示例页（单文件，双击即可打开）

| 方案 | 示例页 | 截图（1440 / 768 / 375） |
|---|---|---|
| A · 索引 | [scheme-a.html](./preview/scheme-a.html) | [1440](../../../reports/ui-audit/preview/scheme-a-1440.webp) · [768](../../../reports/ui-audit/preview/scheme-a-768.webp) · [375](../../../reports/ui-audit/preview/scheme-a-375.webp) |
| B · 期刊 | [scheme-b.html](./preview/scheme-b.html) | [1440](../../../reports/ui-audit/preview/scheme-b-1440.webp) · [768](../../../reports/ui-audit/preview/scheme-b-768.webp) · [375](../../../reports/ui-audit/preview/scheme-b-375.webp) |
| C · 档案 | [scheme-c.html](./preview/scheme-c.html) | [1440](../../../reports/ui-audit/preview/scheme-c-1440.webp) · [768](../../../reports/ui-audit/preview/scheme-c-768.webp) · [375](../../../reports/ui-audit/preview/scheme-c-375.webp) |
| B′ 精选配图 | [scheme-b-media.html](./preview/scheme-b-media.html) | [1440](../../../reports/ui-audit/preview/scheme-b-media-1440.webp) |
| C′ 精选配图 | [scheme-c-media.html](./preview/scheme-c-media.html) | [1440](../../../reports/ui-audit/preview/scheme-c-media-1440.webp) |

打开 [preview/index.html](./preview/index.html) 可以看到五个示例页的入口。
每个示例页都是**单文件**：样式、数据、交互脚本全部内联，唯一外部依赖是 `prototype/img/` 下两张示意截图；
搜索、切分类、类型/平台筛选、C 的行内展开都能直接点。生成命令：`node docs/design/ui-refresh/build-preview.mjs`。

`scheme-b-media` / `scheme-c-media` 用一条带可用截图的资源（LibreOffice）当精选，用来对照
"精选有图 / 无图"两种版式；三个主示例页展示的是无可用截图时的降级形态。

## 产物索引

截图、录像、验收 JSON 与可重跑的脚本统一放在 [`reports/ui-audit/`](../../../reports/ui-audit/README.md)，
目录职责、引用关系与重跑命令见该目录的 README。

## 原型（可在浏览器里切换方案）

```bash
# 任选一个静态服务器，或用编辑器内置预览打开
npx serve docs/design/ui-refresh/prototype
# http://localhost:3000/?scheme=a|b|c&n=full|few|empty
```

- `scheme` 切换 A/B/C，右下角切换条同步；
- `n=full` 12 项、`n=few` 4 项、`n=empty` 0 项，用来验收"按资源数量适配首页"；
- 三套方案都实现了：搜索、分类筛选、类型/平台筛选、结果计数、空状态、`/` 聚焦搜索、Esc 清空、C 的行内展开。

数字取自真实实例数据（12 条已发布资源、5 个分类、`featuredResourceId=zotero`、品牌"三江资源"、强调色 `#245c42`），
但**品牌信息没有写死在任何 CSS 或组件里**：原型里的站名、副标题、分类、场景文案都来自数据对象，正式实现继续走 `getPublicSiteConfig()` / `listCategories()`。

## 截图

| | 375 | 768 | 1440 |
|---|---|---|---|
| 现状首页 | [before/home-375](../../../reports/ui-audit/before/home-375.webp) | [before/home-768](../../../reports/ui-audit/before/home-768.webp) | [before/home-1440](../../../reports/ui-audit/before/home-1440.webp) |
| A 索引 | [a-full-375](../../../reports/ui-audit/prototype/a-full-375.webp) | [a-full-768](../../../reports/ui-audit/prototype/a-full-768.webp) | [a-full-1440](../../../reports/ui-audit/prototype/a-full-1440.webp) |
| B 期刊 | [b-full-375](../../../reports/ui-audit/prototype/b-full-375.webp) | [b-full-768](../../../reports/ui-audit/prototype/b-full-768.webp) | [b-full-1440](../../../reports/ui-audit/prototype/b-full-1440.webp) |
| C 档案 | [c-full-375](../../../reports/ui-audit/prototype/c-full-375.webp) | [c-full-768](../../../reports/ui-audit/prototype/c-full-768.webp) | [c-full-1440](../../../reports/ui-audit/prototype/c-full-1440.webp) |

边界态：`{a,b,c}-few-*`（4 项简化首页）、`{a,b,c}-empty-*`（0 项空状态）、`c-expanded-*`（行内展开）、`{a,b,c}-filter-*`（搜索命中去重）。

原型已通过脚本自检：三套方案的搜索过滤、精选互斥、`/` 聚焦、`Esc` 清空、分类筛选、
reduced-motion 过渡归零、三档无横向溢出、0/4/12 三档结构切换，均无运行时错误。

## 需要维护者确认的事（C 已落地；1/3 已裁定，剩 2 条）

1. **页高口径**：✅ 已裁定（2026-11-27）——双口径预算：无赞助 ≤1300px、含赞助 ≤1400px；
   桌面目录赞助位压成单行紧凑条（202→52px）。实测 1295 / 1339，见 [09 §4](./09-gap-closeout.md)。
2. **手机摘要行数**：现在是 2 行（3 行会把首屏挤到只剩 1 条资源）。如果认为"它能干什么"必须给满 3 行，
   G1 的 ≥2 行目标就要下调。
3. **G4「例外优先」列**：❌ 已裁定（2026-11-27）——**明确不做**。`access`/`scope` 数据前提不成立，
   维护者决定不再补做该列语义；表头与断言维持现状。
4. **下一轮范围**：详情页 `facts` 六卡（01-audit P14）、场景页复用 `LedgerRow`、深色模式，都还没动。

> 原 A/B/C 的选择已在第三阶段落定为 **C**；B 的衬线标题、精选去重规则等前置问题随方案确定一并关闭
> （去重规则见 02 文档 §6，实现上是"精选条与表格行共用同一个 `data-resource`，默认视图二选一"）。
