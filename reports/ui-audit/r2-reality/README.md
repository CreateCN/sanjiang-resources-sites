# reports/ui-audit/r2-reality —— R2 验收实测产物

R2（把「C·档案」扩到 8 个前台页）的**证据化验收**目录。结论与判定见 [`REPORT.md`](./REPORT.md)。
本目录只放数据与脚本，不放结论副本（结论只有一份，避免两份互相打架）。

## 目录

| 路径 | 内容 |
|---|---|
| `REPORT.md` | 验收报告：结论 / 证据与位置 / 风险 / 验收清单 / 未覆盖项 / 交接 |
| `before/` | **改造前基线**：`HEAD 9f54530` 生产构建，9 页 × 3 档截图 + `before.json` |
| `before/nontext.json` | 基线非文本对比度（控件边框、焦点环、色块） |
| `before/states/` | 基线非常规状态（空态 / 超长 / 停用 / 404 / 校验 / 回执）截图 + JSON |
| `now/` | **R2 进行中快照**（工作区 2026-11-01T15:49 冻结，生产构建），同结构 |
| `now/nontext.json` | R2 非文本对比度 |
| `now/states/` | R2 非常规状态 |
| `recheck/` | 单页复核（排查 about 溢出时用，可忽略） |

脚本在同级 [`../scripts/`](../scripts/)：

| 脚本 | 作用 |
|---|---|
| `r2-reality-audit.mjs` | 主审计：语义 / 文字对比度 / 溢出 / 触控目标 / Tab 顺序与焦点环 / LCP·CLS / 传输字节 / 截图 |
| `r2-nontext-contrast.mjs` | 非文本对比度（WCAG 1.4.11 / 2.4.11）：控件边框、焦点环、色块 |
| `r2-state-probe.mjs` | 非常规状态：空数据 / 超长 / 停用 / 404 / 表单校验 / 提交回执 |
| `r2-guide-fixtures.mjs` | 写 2 篇指南夹具（基线库 `guides` 为 0 行，否则测不了指南长文页） |
| `r2-edge-fixtures.mjs` | 边界夹具：清空 guides、改超长内容、标记停用资源 |

## 重跑

```bash
# 被测站（生产构建，不用 npm run build——astro check 会因 G5 失败）
cd <快照树> && DATABASE_PATH=./data/site.sqlite node node_modules/astro/bin/astro.mjs build
HOST=127.0.0.1 PORT=4397 DATABASE_PATH=./data/site.sqlite node dist/server/entry.mjs &

node reports/ui-audit/scripts/r2-reality-audit.mjs \
  --base http://127.0.0.1:4397 --out reports/ui-audit/r2-reality/after --label after \
  --source "R2 收口构建"

node reports/ui-audit/scripts/r2-nontext-contrast.mjs \
  --base http://127.0.0.1:4397 --out reports/ui-audit/r2-reality/after/nontext.json
```

可选参数：`--only home,about`（只跑指定页）、`--widths 375,1440`、`--tabs 30`。

### 第三个实例：夹具站（量 G2 含赞助口径、跑既有 test:browser）

```bash
cd <快照树>
DATABASE_PATH=./data/fixture.sqlite node tests/fixtures/seed-site.mjs     # 空库 + 12 资源 + 2 赞助位
HOST=127.0.0.1 PORT=4396 DATABASE_PATH=./data/fixture.sqlite node dist/server/entry.mjs &
TEST_BASE_URL=http://127.0.0.1:4396 node --test tests/browser.mjs        # 需先把 tests/ 复制进快照树
```

实测：首页高度 1440 = **1654（含赞助位）/ 1437（无赞助位）**；375 = 2831 / 2588。

## 三条使用须知（否则会读错数据）

1. **快照是冻结点，不是当前工作区**。`now/` 对应 2026-11-01T15:49 的源码；此后工作区仍在改，别拿它当"最新状态"。重跑请用 `--label after` 输出到新目录，不要覆盖 `now/`。
2. **截图是 Tab 遍历之后拍的**。如果看到某个页脚链接带绿框、或手机分类条被滚到中间，那是键盘遍历留下的状态，不是页面初始状态。要初始状态请另开页面直接截。
3. **`before/` 与 `now/` 的主审计里，guides 页是有内容的**（两份快照库都写了 2 篇夹具）。空状态只在 `before/states/`、`now/states/` 下。

## 夹具与工作区数据

两份快照库都在 `.reality-tmp/<before|now>/data/site.sqlite`（`sqlite VACUUM INTO` 自工作区库），**任何夹具只写这两份副本**；`r2-guide-fixtures.mjs` / `r2-edge-fixtures.mjs` 强制要求显式 `--db`，避免误写 `data/site.sqlite`。
`.reality-tmp/` 已写进 `.git/info/exclude`（只影响本地，不提交）。
