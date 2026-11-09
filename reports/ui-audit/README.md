# UI 改造 · 产物索引

本目录保存前台 UI/UX 改造的**证据**：改前截图、三套方案原型、动效录像、落地验收截图与自检脚本。
结论写在 [`docs/design/UI/README.md`](../../docs/design/UI/README.md)，推导过程在
[`docs/design/ui-refresh/`](../../docs/design/ui-refresh/README.md)。

原则：**只增不删证据**。临时脚本、一次性探针进 `archive/`；被文档引用的文件路径保持不变。

## 1. 目录

| 目录 | 内容 | 证明什么 | 体积 |
|---|---|---|---|
| `before/` | 改前 `/`、`/resources/zotero/`、`/scenarios/design/`、`/guides/` 三档截图（webp） | 第一阶段审查的原始现场（4516px 高、Zotero ×3 等） | 1.8M |
| `prototype/` | A/B/C 三方案交互原型的整页截图（含 few/empty/filter/expanded 状态） | 方案对比与边界态 | 2.2M |
| `preview/` | 五个单文件示例页的整页截图 + 1440 首屏裁切 | 交付给评审的"可点页面"长什么样 | 2.3M |
| `motion/` | C-1/C-2/C-3 入场对比 GIF、逐档 mp4、展开/收起/菜单/分类 GIF、手机三档截图 | 动效时序与手感（C-2′ 取舍的证据） | 6.6M |
| `after/` | 落地后的验收截图（fe-*、state-*、sponsor-*、focus-* 等）、`verify-fixes.json`、`reality-check.json` | 第三阶段落地是否符合设计；G1–G6 的量化依据 | 7.1M |
| `finish-gate/` | 收尾门禁的一轮完整截图与 `finish-gate-c.md` | 发布前的整体回归现场 | 2.3M |
| `scripts/` | 所有可复跑的生成/自检脚本（见 §3） | 产物可再生产 | 88K |
| `ux/` | `ux-*.mjs` 走查脚本与 `ux-*.json` 结果 | 交互走查（Tab 顺序、ARIA、动效） | 108K |
| `archive/` | 一次性的调试脚本、探针、`.tmp-*` | 保留轨迹，不参与结论 | 104K |

## 2. 关键文件

| 文件 | 用途 | 被谁引用 |
|---|---|---|
| `before/home-1440.webp` 等 12 张 | 改前证据 | [01-audit.md](../../docs/design/ui-refresh/01-audit.md) |
| `prototype/{a,b,c}-full-{375,768,1440}.webp` | 三方案整页 | [ui-refresh/README](../../docs/design/ui-refresh/README.md) |
| `preview/scheme-*-1440.webp` | 示例页截图 | [ui-refresh/README](../../docs/design/ui-refresh/README.md) |
| `motion/compare-entrance.gif` | 三档入场节奏并排 | [05-scheme-c-motion.md](../../docs/design/ui-refresh/05-scheme-c-motion.md) |
| `motion/level-{1,2,3}.mp4` | 全流程录像 | 同上 |
| `motion/{hover-lift,collapse-timeline,category,menu}.gif/webp` | 悬停、收起、分类切换、筛选菜单 | 同上 |
| `after/verify-fixes.json` | 三档实测与缺口核对 | [06-frontend-impl.md](../../docs/design/ui-refresh/06-frontend-impl.md)、[UI/README](../../docs/design/UI/README.md) |
| `after/fe-*.png` | 首页落地后的状态矩阵 | 06 |
| `finish-gate/finish-gate-c.md` | 门禁结论 | 本目录 |

## 3. 脚本与重跑方式

```bash
# 前置：预览页是静态文件，脚本用 file:// 打开；改前/改后截图需要跑站点
npm run dev                      # 改前截图（before/）
node reports/ui-audit/scripts/shoot.mjs reports/ui-audit/before

# 原型与示例页（生成 HTML 再截图）
node docs/design/ui-refresh/build-preview.mjs
node reports/ui-audit/scripts/shoot-prototype.mjs
node reports/ui-audit/scripts/shoot-preview.mjs

# 动效：录屏 → mp4/gif；时序与边界自检
node reports/ui-audit/scripts/motion-record.mjs
node reports/ui-audit/scripts/motion-record-hover.mjs
node reports/ui-audit/scripts/category-record.mjs
node reports/ui-audit/scripts/motion-check.mjs
node reports/ui-audit/scripts/motion-hover-timing.mjs
node reports/ui-audit/scripts/menu-check.mjs
node reports/ui-audit/scripts/mobile-layout-check.mjs

# 落地验收（需要构建产物或 dev server，具体端口见脚本头注释）
node reports/ui-audit/scripts/fe-ledger-check.mjs
node reports/ui-audit/after/verify-fixes.mjs
node reports/ui-audit/scripts/pm-baseline.mjs
node reports/ui-audit/scripts/pm-target-check.mjs
```

依赖：`@playwright/test`、`sharp`、`ffmpeg`（仅动效转码）、以及能跑起来的 Astro 站点。
脚本输出的 png/webp 会落在对应目录；**不要手工改名**，文档按路径引用。

## 4. 命名与清理规则

- `before/`、`after/`：`<page>-<width>.webp`；`fe-*` 表示首页落地后的状态矩阵。
- `prototype/`：`<scheme>-<variant>-<width>.webp`，variant ∈ full / few / empty / filter / expanded。
- `motion/`：`level-<n>-<stage>.{mp4,gif}`、`<topic>.gif`、`mobile-<width>.webp`。
- `archive/`：不再参与结论的脚本与 `.tmp-*`；需要时移回 `scripts/` 再跑。
- 新增产物先落目录，再在 §2 登记；删除前先 grep 文档引用。

## 5. 体积与提交

总计约 23MB。截图均为 webp（质量 88–92），录像为 h264 crf 29；GIF 只保留对比用的短片段。
这些是审计证据，随文档一起提交；如果仓库体积敏感，可只保留 §2 列出的引用文件，其余按 §3 重新生成。
