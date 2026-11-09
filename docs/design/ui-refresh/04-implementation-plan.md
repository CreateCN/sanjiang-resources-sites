# 第三–五阶段 · 实施、验证与对比计划

方案选定后按本文执行。三套方案共用 §1 的公共改造项，§2 之后的差异按所选方案取用。

---

## 1. 公共改造项（与方案无关，必须先做完）

| # | 事项 | 落点 | 为什么先做 |
|---|---|---|---|
| C1 | 抽出"图片是否可渲染"判断 | 新增 `src/lib/media-availability.ts`，`ResourceImage` 与版式降级共用 | 现状 `image` 字段存在 ≠ 可渲染（`legacyUnconfirmed` 三张默认被排除），这是 P7/P15 的根因 |
| C2 | 精选与目录去重 | `index.astro` + 首页脚本：默认隐藏精选行，筛选生效时互换 | 任务书 P6；三方案都要用 |
| C3 | 首页按规模适配 | `resourceCount` 分支：0 / 1–5 / ≥6 | 任务书 P4；避免小站空、大站挤 |
| C4 | 统一状态徽标 | `StatusBadge.astro`：圆点 + 文案 + 日期，三态语义 | 现状状态点与正文同色，P2 |
| C5 | 分类零值处理 | 过滤掉 0 条资源的分类（导航/章节/侧栏/筛选器一致） | P4 子项 |
| C6 | 移除首页"反馈已处理"摘要 | 首页不再渲染；`/updates/` 保留 | P9：首页展示了 `1111…` 测试数据 |
| C7 | tokens 落地 | `site.css` 顶部新增中性面/字号/间距/圆角/语义色 tokens；保留 `--portal-*` 供后台 | 02 文档 §1、§8 |
| C8 | 焦点与键盘 | `:focus-visible` 统一环、`/` 与 `Esc`、`#result-count` 的 `aria-live` 保持 | 任务书 §5 |
| C9 | 动效降级 | `prefers-reduced-motion` 下过渡归零，删除逐行入场动画 | 现状 `portal-row-in` 每次筛选都重放 |
| C10 | 响应式三档重排 | 375 / 768 / 1440 各自排版，禁止 `scale`/隐藏撑版 | 任务书 §4 |

> C1–C6 只动首页与组件层，不触碰 `src/server/*`、`src/pages/api/*`、`src/pages/admin/*`、`src/lib/resource-schema.ts`。

## 2. 按方案分叉的实施

| | A · 索引 | B · 期刊 | C · 档案 |
|---|---|---|---|
| 新增组件 | `SearchField`、`ResourceRow`（精选=行变体） | `Masthead`、`ChapterSection`、`ResourceEntry` | `LedgerRail`、`FilterBar`、`LedgerRow` |
| 首页区块 | hero → tabs → featured → catalog → footnote | masthead → hero → featured → chapters → footnote | rail + toolbar → intro → featured-strip → table |
| 删除 | 场景模块、图片墙、首页处理记录、侧栏、独立精选版块 | 场景模块、图片墙、首页处理记录、侧栏 | 侧栏装饰块、场景模块、图片墙、首页处理记录 |
| CSS 规模 | 约 +420 / −380 行 | 约 +520 / −360 行 | 约 +560 / −340 行 |
| 详情页顺带 | `facts` 六卡改为两栏表格式（P14） | 同左，标题改衬线 | 同左 |
| 场景页 | 复用 `ResourceRow` | 复用 `ResourceEntry` | 复用 `LedgerRow`（默认展开首条） |

## 2.5 动效（C 方案）

方案定为 C 后新增三档动效示范，实施时按选定档位取用，规则见
[05-scheme-c-motion.md](./05-scheme-c-motion.md)：

- 只动 `transform / opacity / box-shadow / grid-template-rows`，单次操作 ≤ 450ms、入场 ≤ 900ms；
- 行内新增一层 `panelWrap` 与侧栏指示条 `span`，`<details>/<summary>` 与全部 `data-*` 钩子不变；
- `prefers-reduced-motion` 下动画归零、内容直显，状态变化照常；
- 验收口径：`document.getAnimations()` 在 reduced-motion 下为 0；300ms 时可见行数按档位为 6 / 4 / 1；三档无横向溢出。

## 3. 实施顺序（每步都可独立验证）

```text
1. tokens 与基础层（C7）                 → 截图对比：颜色面积、圆角数
2. 组件层（C1–C4）                       → 单页渲染验证：有图/无图/过期/待核对四种状态
3. 首页结构（C2/C3/C5/C6 + 方案分区）    → 12 / 4 / 0 三档截图
4. 目录与详情（信息密度、元数据层级）      → 与 02 文档 §4 逐条对照
5. 响应式（375/768/1440）                → 三档 `scrollWidth` 断言 + 截图
6. 交互与可访问性（C8/C9）               → 键盘走查、reduced-motion、对比度脚本
7. 回归（§5）                            → 全量测试
8. 对比报告（§6）                        → 改前/改后指标表
```

## 4. 兼容性检查清单

- [ ] 品牌：换 `accentColor` 为 `#7a3ea8` / `#b4530e` 等深色后，页面无"绿底残留"，中性面不变；
- [ ] 品牌：`logoMediaId` 为空时回退品牌首字块（`Layout.astro:59-63` 逻辑不变）；
- [ ] 实例：`SITE_INIT_MODE=empty` 的新站首屏是完整空状态（无空表头、无 0 项模块）；
- [ ] 实例：12 项 / 4 项 / 0 项三种规模分别截图；
- [ ] 赞助位：`home-sidebar` 与 `catalog-promotion` 在新布局中仍有位置（A/B 用精选下方或页脚上方，C 用侧栏底部），`rel` 与"广告 · 赞助"标识不变；
- [ ] SEO：`canonical`、OG/Twitter、`WebSite` + `ItemList` JSON-LD、`BreadcrumbList` 全部保留；首页 `h1` 仍唯一；
- [ ] 无 JavaScript：目录可读、搜索以 GET 提交到 `/#catalog`、筛选按钮不报错；
- [ ] 数据属性：`[data-resource]`、`data-category/kind/platforms/search`、`#search`、`#portal-kind`、`#portal-platform`、`#reset-search`、`#empty-state`、`#empty-reset`、`#result-count`、`.filter-button` 全部保留（浏览器测试依赖它们）；
- [ ] 外跳与漏搜上报：`data-outbound`、`search_miss` 仍触发；
- [ ] 后台：`admin.css` 未改动，`/admin/` 视觉不变；
- [ ] 安全：无内联脚本、无第三方字体/脚本、主题色仍由服务端输出 `#RRGGBB`。

## 5. 回归测试（命令与关注点）

```bash
npm test                  # 单元：catalog / freshness / site-config / sponsors / media …
npm run test:browser      # 浏览器：筛选、空态、详情、反馈、跳转链接、赞助位、375 截图
npm run test:instances    # 多实例：改品牌/主题后页面仍成立
npm run test:admin        # 后台：确认未被前台样式污染
npm run check             # astro check（类型与模板）
```

预期需要同步修改的测试（仅选择器/文本层面，不降低断言强度）：

| 测试 | 可能需要调整 |
|---|---|
| `tests/browser.mjs` | 目录行选择器保持；`#result-count` 文案格式保持"共 N 项"或同步更新断言；`h3 a` 结构保持（A/C 继续使用 `h3`，B 使用 `h3`） |
| `tests/catalog.test.mjs` | 不涉及渲染，应无需改动 |
| `tests/instances.mjs` | 若首页新增元素影响了"无第三方资源"断言（`img[src^="http"]` 等），需确认新图仍是站内路径 |

## 6. 改前/改后对比（第五阶段交付物）

固定使用 `reports/ui-audit/scripts/measure.mjs` 与 `shoot-prototype.mjs` 的方法，产出下表：

| 指标 | 现状 | 目标（按方案） |
|---|---|---|
| 首页高度 @1440（12 项） | 4516px | A ≤ 2500（原型 2329）/ B ≤ 3000（原型 2889）/ C ≤ 1300（原型 1181） |
| 首屏可见资源条数 @1440×900 | 2 | A ≥ 4（原型 4）/ B ≥ 1 精选 + 目录紧随（原型 1）/ C ≥ 9（原型 9） |
| 同色浅底面积（paper 系 ≥ 1M px） | 2.6M px | 0 个整块填充 |
| 矩形 / 圆角元素 | 404 / 0 | 直角仅用于行与表；圆角仅控件 |
| 13px 承载文字量 | 1025 字 | 13px 只用于摘要/手机正文 |
| 重复出现的资源 | Zotero ×3 | 每个资源 ×1（精选模块与行互斥） |
| 三档横向溢出 | 0 / 0 / 0（需复测） | 0 / 0 / 0 |
| 可访问性 | 焦点环存在、无 reduced-motion 逐行动画 | Tab 顺序可预测、对比度全过、reduced-motion 全禁 |

同时保留改前/改后同页截图（375/768/1440），放在 `reports/ui-audit/before|after/`，在 PR 描述里并列。

## 7. 风险与回滚

| 风险 | 缓解 |
|---|---|
| 新布局破坏浏览器测试依赖的选择器 | 先保留旧 class 别名一版；改测试只改"定位方式"，不改断言含义 |
| 首页删掉场景入口后，`/scenarios/*` 入口变少 | 分类导航直接指向 `/?category=<id>`；`/scenarios/*` 仍可被站内搜索与外部链接访问，sitemap 不变 |
| 衬线字体（方案 B）在 Windows 上观感差异 | 先做两版截图评估；必要时改为"衬线标题 + 无衬线正文"的混排上限，或自带子集字体 |
| 精选去重规则被误读为"隐藏了资源" | 计数口径写进 UI 文案（"共 N 项"含精选），并在筛选时空态文案说明"已按关键词过滤"；A 采用首行方案，不存在隐藏 |
| 大改 `site.css` 影响后台 | 新样式全部限定在 `.site-*` / 页面级命名空间；`admin.css` 独立，回归时专门跑 `test:admin` |

回滚方式：单次 PR 内包含"新样式 + 旧样式别名"，出现问题时把 `index.astro` 的根 class 切回 `legacy` 即可，无需回退数据库或配置。

## 8. 工作量估计（按方案）

| 方案 | 组件 | CSS | 模板 | 测试调整 | 合计（人日） |
|---|---|---|---|---|---|
| A | 3 | 大 | 中 | 小 | 3–4 |
| B | 3 | 大 | 大（章节循环 + 页头改版） | 小 | 4–5 |
| C | 3 | 大 | 中（`details` 行 + 侧栏） | 中（展开态需新增断言） | 4–5 |
