# 方案 C · 三档动效示范（保留原结构）

> 方案定为 C 之后，这一轮只回答一个问题：**在同一套 C 结构上，动效该做到多深。**
> DOM、信息层级、筛选语义、读屏顺序全部不变；三份示例的差别只在"运动"。

示例页（单文件，直接打开）：

| 档位 | 示例页 | 动效强度 | 首屏可见行 @1440×900 |
|---|---|---|---|
| C-1 · 克制 | [scheme-c-motion-1.html](./preview/scheme-c-motion-1.html) | 起止过渡 + 一次性入场 | 9 |
| C-2 · 手感 | [scheme-c-motion-2.html](./preview/scheme-c-motion-2.html) | 弹性曲线 + FLIP 重排 + 数字滚动 | 9 |
| C-3 · 编排 | [scheme-c-motion-3.html](./preview/scheme-c-motion-3.html) | 侧栏/标题/表格线编排 + 阅读进度 | 9 |

切换示意：`motion/index.html?m=1|2|3`（右下角可切档位与数据规模）。

![三档入场节奏对比](../../../reports/ui-audit/motion/compare-entrance.gif)

> 上图为三档同时开场的前 3 秒：1 档齐步淡入；2 档带弹性、行微微上浮；3 档先撑结构、再逐行落下。
> 完整流程录像：[C-1](../../../reports/ui-audit/motion/level-1.mp4) · [C-2](../../../reports/ui-audit/motion/level-2.mp4) · [C-3](../../../reports/ui-audit/motion/level-3.mp4)；
> 展开过程：[C-1](../../../reports/ui-audit/motion/level-1-expand.gif) · [C-2](../../../reports/ui-audit/motion/level-2-expand.gif) · [C-3](../../../reports/ui-audit/motion/level-3-expand.gif)。

---

## 1. 三档的差别（逐项对照）

| 环节 | C-1 克制 | C-2 手感 | C-3 编排 |
|---|---|---|---|
| 页面入场 | 结构 + 前 14 行 20ms 阶梯淡入，起点 0ms，400ms 内结束 | 同左，弹性曲线、位移 10px，起点 20ms | 侧栏先滑入（-14px）、标题逐字（55ms/字）、表格线 520ms 生长、行 34ms 阶梯，约 900ms 收尾 |
| 侧栏分类指示 | 2px 竖线 200ms 平移 | 320ms 弹簧跟随 + 超出回弹 | 同 2 档，另加侧栏整体入场 |
| 悬停目录行 | 底色 120ms；标题下划线 `scaleX` 0→1 | 底色 + 整行右移 2px + 下划线 | 底色 + 标题转强调色 + 下划线 |
| 展开面板 | 高度 240ms + 内容 160ms 淡入 | 高度 **320ms** 弹簧 + 事实项 **24ms** 错峰上浮 | 高度 420ms 弹簧 + 事实项 60ms 错峰、动作按钮最后到位 |
| 收起面板 | 高度 180ms，内容同速淡出 | **内容 100ms 先消失**，高度 220ms 收完，收完才关闭 `<details>` | 内容 100ms 先消失，高度 240ms 收完 |
| 筛选 | 行直接显隐（无位移） | FLIP：存活行从旧位置滑到新位置（260ms），计数逐位滚动 | FLIP + 计数滚动 + 面板自动收起 |
| 搜索聚焦 | 边框/底线变化 | 底线 `scaleX` 生长 + 图标放大 1.08 + 外发光 | 同 2 档 |
| 滚动 | 吸顶工具条加投影 | 同左 + 侧栏说明轻微视差（≤10px） | 同左 + 右侧 2px 阅读进度条（`scaleY`） |
| 键盘焦点 | 系统焦点环 | 同左 | 同左 + 一次性外扩脉冲（640ms） |
| 计数 | 数字 420ms 递增 | 每位数字 320ms 滚入（40ms 错峰） | 同 2 档 |
| 观感 | "稳"：几乎意识不到动画，只觉顺手 | "有手感"：每次操作都有轻微回弹 | "被编排"：开场有节奏，滚动有进度感 |

## 2. 动效清单（实现口径）

| # | 元素 | 触发 | 属性 | C-1 | C-2 | C-3 | 降级 |
|---|---|---|---|---|---|---|---|
| 1 | `.C-rail` | 加载 | transform / opacity | — | — | 460ms | 立即到位 |
| 2 | `h1` 字符 | 加载 | transform / opacity | 300ms | 320ms | 55ms×字 | 整块直显 |
| 3 | `.C-row`（≤14 行） | 加载 | transform / opacity | 200ms，20ms 阶梯 | 380ms 弹簧，26ms 阶梯 | 460ms 弹簧，34ms 阶梯 | 直显 |
| 4 | `.C-rail__indicator` | 分类切换 / 加载 | transform / height | 200ms | 320ms 弹簧 | 320ms 弹簧 | 无动画，位置直接跳 |
| 5 | `summary` | 点击 / Enter | **height（WAAPI）** | 240ms | 320ms | 380ms | 立即展开 |
| 5b | 收起 | 点击 / Enter | height + 内容 opacity | 180ms | **220ms（内容 100ms）** | 240ms | 立即收起 |
| 6 | `.C-panel > *` | 展开 | transform / opacity | 160ms | 240/320ms，30ms 错峰 | 280/400ms，60ms 错峰 | 直显 |
| 7 | 目录行 | 筛选 | transform（FLIP） | — | 260ms | 260ms | — |
| 8 | `.num` | 计数变化 | transform / 文本 | 420ms 递增 | 逐位滚入 320ms | 逐位滚入 320ms | 直接写值 |
| 9 | `.C-toolbar` | 滚动 > 8px | box-shadow / padding | 200ms | 200ms | 220ms | 状态直接切换 |
| 10 | `.m-progress span` | 滚动 | transform: scaleY | — | — | 90ms 线性 | 隐藏 |
| 11 | `:focus-visible` | 键盘 | outline-offset | — | — | 640ms 脉冲 | 静态焦点环 |
| 12 | 筛选菜单面板 | 点击 / 键盘打开 | opacity + transform | 140/180ms | 140/180ms | 140/180ms | 直接显示 |
| 13 | 菜单选项 | 面板打开 | opacity + transform | 16ms 阶梯 | 16ms 阶梯 | 16ms 阶梯 | 直接显示 |
| 14 | 勾选标记 | 选中 | opacity + scale | 220ms，延后 70ms | 同左 | 同左 | 直接显示 |
| 15 | 分类"药丸"底 | 分类切换 | transform / width / height | — | 320ms 弹簧 | 320ms 弹簧 | 直接跳位 |
| 16 | 分类计数 | 选中变化 | transform / opacity | — | 320ms | 320ms | 直接显示 |
| 17 | 分类按钮入场 | 首次加载 | transform / opacity | — | 260ms，24ms 阶梯 | 260ms，24ms 阶梯 | 直显 |
| 18 | 新进入的目录行 | 分类切换 | opacity + transform | — | 240ms，18ms 阶梯 | 240ms，18ms 阶梯 | 直显 |

只用 `transform` / `opacity` / `box-shadow`，以及展开时的 `height`（WAAPI 直接动画，单元素）；**没有** `width/top/left` 过渡，
也没有 `filter: blur` 之类的重绘大户。`will-change` 不常驻，动画结束后由浏览器自然回收。

## 3. 节奏约束（写进代码评审）

- 单次操作 **≤ 450ms**；入场整体 **≤ 900ms**（C-3），首屏结构在 **≤ 300ms** 内可见（实测：150ms 时侧栏与工具条已就位）。
- 收起时**先让内容消失、再收高度**：内容 100ms，高度 220ms（C-2）。
- 阶梯 **≤ 40ms/项**，同时参与动画的元素 **≤ 14 个**（12 行 + 精选 + 表头），避免一次动全页。
- 入场只跑一次，不做"每次筛选重播"，也不给每行加常驻 `animation`。
- 滚动相关全部 `passive` + `requestAnimationFrame` 节流，一帧最多一次写入。
- 数字计数使用等宽数字（`tabular-nums`），避免宽度抖动导致二次布局。

## 3.5 本轮针对 C-2 的修正

1. **悬停上浮**：目录行 hover 由“右移 2px”改为“上浮 3px + 投影 + `z-index`”，精选条上浮 1px。
   选择器加了 `html[data-motion="2"].m-ready` 前缀，避免被入场结束时的 `transform: none` 覆盖。
   浮起时整行变成**圆角卡片**：`border-radius: 8px`、背景转白、底部分割线淡出、用 1px 的 `box-shadow`
   描边（不占布局，行内文字不会左右抖动）。展开中的行保留左侧 2px 强调线，用组合阴影与描边共存。
2. **上浮快于下划线**（本轮按反馈调整）：上浮改用独立的 `translate` 属性过渡，**150ms** 到位并带一点过冲；
   标题下划线放慢到 **300ms** 并延后 30ms 起笔。两个属性分离，入场动画（`transform` 380ms）也不受影响。
   实测：40ms 时上浮已过 55%、下划线只有 3%；160ms 上浮到位、下划线 84%；300ms 下划线画完。
   证据：[hover-lift.gif](../../../reports/ui-audit/motion/hover-lift.gif)。
3. **收起不再“卡一下”**：原来用 `grid-template-rows` 过渡 + 等 `transitionend` 再关 `<details>`，
   有两个问题：每帧都在做布局；`transitionend` 会被子元素的 opacity 过渡触发，导致关闭时机不稳。
   现在改为：
   - 高度用 **WAAPI** 直接动画（0 ↔ 内容高度），不再动网格轨道；
   - 收起时给行加 `.is-closing`，面板内容 **100ms 内淡出**，不等高度；
   - 高度收完（220ms）才把 `<details>` 置为关闭，避免“内容还在、框突然没了”；
   - `html { overflow-anchor: none }`：关掉滚动锚定，否则浏览器会在行高变化时补偿 `scrollTop`，
     这正是收起过程里那种“顿一下”的来源。
4. **展开的错峰真正可见**：打开前先把子项钉在 `opacity: 0; translateY(6px)` 并强制一帧，再放行；
   否则在同一个任务里加 `data-open` 会直接到终态，看起来像“瞬间出现”。

证据：悬停前后 [hover-before-after.webp](../../../reports/ui-audit/motion/hover-before-after.webp)；
收起过程逐帧 [collapse-timeline.webp](../../../reports/ui-audit/motion/collapse-timeline.webp)（40 / 90 / 150 / 230ms）。

## 3.6 筛选菜单（类型 / 平台）

原生 `<select>` 的弹层由操作系统绘制，无法参与页面动效，所以换成了「按钮 + listbox」：

![筛选菜单开合与选项错峰](../../../reports/ui-audit/motion/menu.gif)

| 环节 | 做法 |
|---|---|
| 面板进入 | `opacity` 140ms + `translateY(-6px) scale(.98) → 0/1` 180ms 弹簧，原点在按钮左上 |
| 选项 | 每项 16ms 阶梯，`opacity` 140ms + `translateY(4px)` 180ms（最多 6 项，总时长 ≤ 260ms） |
| 勾选 | `scale(.6) → 1` + 淡入，220ms，延后 70ms，强调色 |
| 箭头 | 旋转 180°，200ms 弹簧 |
| 关闭 | 120ms 收起；`visibility` 用 `transition-delay` 在结束后切换，避免收起时被点中 |

**可访问性**：按钮 `aria-haspopup="listbox"` / `aria-expanded` / `aria-controls`；面板 `role="listbox"` +
`aria-activedescendant`；支持 ↑ ↓ Home End Enter Space Esc Tab；点击外部关闭；关闭后焦点回到按钮。
焦点指示放在"当前选项"（底色 + 1px 描边）上，面板本身不套外框，避免弹层被一整圈强调色包住。

**无 JS**：正式实现保留原生 `<select>` 作为回退（服务端渲染），脚本检测到后隐藏 select、挂上菜单；
原型里只演示增强后的形态。

**降级**：`prefers-reduced-motion` 下面板与选项都不位移、不淡入，直接出现；键盘与状态语义不变。

## 3.7 分类导航（左侧分类 / 手机顶部 chip）

![分类切换：药丸底滑动 + 行淡入](../../../reports/ui-audit/motion/category.gif)

| 环节 | 做法 |
|---|---|
| 选中态 | 一块"药丸"底（`accent-quiet`，圆角 6px）随当前项平移，宽度与高度同时过渡（320ms 弹簧） |
| 指示条 | 左侧 2px 强调线跟随移动，高度随行高变化；与药丸共用同一坐标 |
| 计数 | 选中时数字 320ms 轻弹一次（1 → 1.16 → 1），提示"这一项被选中" |
| 点击反馈 | 按下 `scale(.985)` 90ms，松开回弹 |
| 悬停 | 非选中项底色 100ms；选中项保持透明，避免和药丸叠色 |
| 列表切换 | 分类/类型/平台变化时：表格先 120ms 淡出并上移 3px → 换数据 → 200ms 淡入并回位；精选条在淡出阶段同步收起到 0（120ms），切回"全部"时再展开（220ms） |
| 行入场 | 新进入的行 240ms 淡入、18ms 阶梯；留下的行用 FLIP 滑位（两套动画不作用于同一行） |
| 快速连点 | 用 `pendingCategory` 记录"将要去哪"，过渡窗口内点回目标分类不会被当成 no-op；旧的一次切换按 token 丢弃 |
| 入场 | 分类按钮逐个从左侧 6px 滑入，24ms 阶梯 |
| 平板 | 药丸与竖线隐藏（chip 自带边框与底色），分类仍是两行 chip，保留按压缩放与行淡入 |
| 手机 | 分类**并入吸顶工具栏**（作为第一行），原侧栏隐藏；结构上不再存在"分类条 → 工具栏"之间的夹层，分类单行横向滚动 + 右缘渐隐 |

**手机头部结构（2026-10-31 调整）**：≤600px 时脚本把分类导航节点搬进 `.C-toolbar`，
侧栏 `display: none`；工具栏三层依次为「分类 chips / 搜索 / 类型+平台+重置+计数」，
高度约 138px。因此分类与搜索始终在同一吸顶容器内，任何多余元素都无法在中间撑出空白。
桌面与平板不改结构；跨断点旋转/缩放时脚本会把分类节点搬回侧栏。

**降级**：`prefers-reduced-motion` 下药丸直接跳位、计数不弹、行不做淡入，选中状态与筛选结果不变。

## 4. 可访问性

| 要求 | 做法 | 自检结果 |
|---|---|---|
| `prefers-reduced-motion: reduce` | 全部动画归零；`m-ready` 初始态直接置为可见；C-3 不拆字、不画进度条；悬停不做上浮与卡片化，只保留底色高亮 | `document.getAnimations()` = 0，`translate` / `box-shadow` / `border-radius` 均为 none / 0 |
| 信息不被动画拖延 | 入场最多 900ms，且表头/工具条/侧栏先到位；不做"逐行等上一行" | 150ms 时侧栏与工具条可见 |
| 焦点不丢 | 展开/收起只改 `open` 与 `data-open`，焦点留在 `summary` | Enter 展开 → Enter 收起，无焦点跳走 |
| 键盘可达 | 展开仍是原生 `<details>`；筛选菜单支持 ↑ ↓ Home End Enter Space Esc，焦点在关闭后回到按钮 | 通过 |
| 不遮挡 | 进度条 2px、指示条 2px，都是 `pointer-events: none` | 通过 |
| 对比度不受动效影响 | 动效只做透明度/位移，不改颜色值 | 通过 |

## 5. 与原结构的对应（"保留大体结构"具体指什么）

| 原结构 | 是否改动 |
|---|---|
| 左侧分类栏（rail）+ 计数 | 保留；只新增 2px 指示条元素与入场位移 |
| 吸顶工具条（搜索 / 类型 / 平台 / 重置 / 计数） | 保留；只加滚动阴影与聚焦底线 |
| 页面标题 + 引导句 | 保留；C-3 仅在渲染后把标题文本拆成 `<span class="char">`，读屏仍读整句 |
| 精选条（通栏，无图降级） | 保留；只参与入场 |
| 目录表（表头 + 行 + 右侧核验列） | 保留；行内新增一层 `.C-row__panelWrap` 用于高度过渡 |
| 行内展开面板（门槛/范围/费用/核验/注意 + 三个动作） | 保留；只加错峰延迟 |
| 页脚 | 不变 |

DOM 只多了一个包裹层（`panelWrap`）和一个指示条 `span`；`<details>/<summary>`、`data-*` 钩子、`aria-*` 全部保持不变，
因此现有 `tests/browser.mjs` 的选择器（`[data-resource]` 等）不受影响。

## 6. 实施映射（第三阶段落地）

| 文件 | 改动 |
|---|---|
| `src/styles/site.css` | 新增动效 tokens（时长/缓动/阶梯）与 C 方案的 motion 规则；`@media (prefers-reduced-motion)` 分支 |
| `src/pages/index.astro` | 结构不变；给 rail/toolbar/intro/featured/table 加 `data-motion` 钩子 |
| `src/components/LedgerRow.astro` | 行内新增 `.ledger-row__panel` 包裹层，保留全部 `data-*` 与 `aria-*` |
| `src/scripts/site-motion.ts`（新） | 入场编排、指示条、FLIP、计数、滚动状态；编译为内联脚本（与现有首页脚本同方式） |
| 无 JS 时 | 所有内容默认可见（初始态只在 `html.m-ready` 下生效），筛选仍可用 GET 表单 |

## 7. 三档怎么选

- **C-1**：给"不想被注意到的动画"的站点；性能余量最大，改造成本最低（约 1 人日 CSS + 0.5 人日脚本）。
- **C-2**：推荐给大多数实例。弹性 + FLIP 让筛选"活"起来，但不喧宾夺主（约 1.5 人日）。
- **C-3**：适合要把首页当门面的站点。开场编排 + 进度条最有记忆点，代价是入场多 0.5 秒、CSS/脚本各多约 0.5 人日；
  若站点资源经常 < 6 条，逐字标题与编排的收益会下降。

三档可以混搭，例如：C-2 的展开与 FLIP + C-3 的侧栏指示条，不加逐字标题。

## 8. 自检记录（脚本：[reports/ui-audit/scripts/motion-check.mjs](../../../reports/ui-audit/scripts/motion-check.mjs)）

| 检查 | C-1 | C-2 | C-3 |
|---|---|---|---|
| 300ms 时可见行数（opacity > 0.5） | 6 | 4 | 1 |
| 700ms 时可见行数 | 11 | 11 | 11 |
| 展开 / 收起 | 通过（面板 187px） | 通过（展开 320ms、收起 220ms，内容 110ms 内消失） | 通过 |
| 分类筛选后行数 / 计数 | 3 / 3 项 | 3 / 3 项 | 3 / 3 项 |
| 无结果空状态 | 通过 | 通过 | 通过 |
| 375 / 768 / 1440 横向溢出 | 0 | 0 | 0 |
| `reduced-motion` 动画数 | 0 | 0 | 0 |
| 控制台错误 | 0 | 0 | 0 |

> 注：可见行数按 `opacity > 0.5` 统计（不含默认隐藏的精选行）。150ms 时三档都还没到 0.5，但侧栏、工具条、表头已就位；
> 300ms 的 6 / 4 / 1 就是三档节奏的直接证据：C-1 最快，C-3 最慢但开场最有编排感。

---

## 9. 最终口径：C-2′（本轮回写）

三档评审完成后，实际落地的是 **C-2′**：C-2 的**交互反馈**保留，C-2/C-3 的**入场编排删掉**，
C-2 原案里的「hover 变圆角卡片」「逐位数字滚动」也一并去掉。理由与证据：

| 决定 | 证据 | 落在哪 |
|---|---|---|
| 删掉整页入场 | C-2 原案 300ms 时只有 4 行可见、C-3 只有 1 行；而目录的核心任务是**比对**，"先藏起来再放出来"是净损失。落地时 `entrance()` 在同一次任务里先加 `m-ready` 再加 `is-in`，浏览器根本不产生过渡——空转，还留了一段随时会被后人"补 rAF"的隐患 | `src/scripts/ledger-home.ts` 的入场段已删除；`ledger.css` 里 `.m-rise/.m-fade` 改为直显 |
| 删掉 hover 卡片化 | 原案 hover 上浮 3px + `border-radius: 8px` + 投影，与 02 §1.8「列表行保持直角」、03 §4「不出现圆角卡片」直接冲突，等于把 01-audit P1/P3 的卡片网格请回来 | hover 只换 `--surface-2` 底色 + 标题下划线 `scaleX` |
| 不做逐位数字滚动 | `#result-count` 带 `aria-live="polite"`，逐位滚动会让读屏反复播报 | 计数保留 `is-bump` 缩放反馈，不做逐字 |
| 保留的交互反馈 | 展开/收起（WAAPI 高度 + 内容先消失）、筛选 FLIP、分类指示条/药丸、滚动投影、`:focus-visible` | `ledger-home.ts` + `ledger.css` |

**验收口径（已实测，`reports/ui-audit/after/verify-fixes.json`）**：
`prefers-reduced-motion: reduce` 下 `document.getAnimations().length === 0`；
焦点环 `outline-width: 2px / style: solid / rgb(36,92,66)`；375 / 768 / 1440 三档 `scrollWidth === innerWidth`；
展开面板高度 271px 且面板内含「平台」一行。

`data-motion="2"` 现在表示**交互动效档**，不再表示"有入场编排"。
