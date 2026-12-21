# AI 对话象棋 → DSH 插件：改造方案（含 Web UI 实测）

> 编写日期：2026-12-13
> 事实基础：DSH Web UI 已从 `0.2.0-rc.2` 升级到 `0.2.2-rc.5`；在此基础上做出了原型插件
> `dsh-xiangqi`，并在真实 Web UI 里跑通了「人机对战」与「跨会话投递」两条链路。
> 本文所有数字都来自本机实测，不是估算；估算部分会单独标注。

---

## 0. 一页速览

| 结论 | 状态 |
|---|---|
| Web UI 升级 | ✅ `dsh` npm 全局包 0.2.0-rc.2 → 0.2.2-rc.5，profile 自动迁移，启动正常 |
| 人机对战（单会话） | ✅ **已跑通**：3 轮对话、4 步棋，中文记谱「炮二平五」直接可用 |
| 跨会话投递（机机地基） | ✅ **已跑通**：create 14ms + prompt 1ms + wait 647ms，子会话继承象棋工具 |
| 引擎在宿主内运行 | ✅ 直接复用 `engine/ai/book`，深度 3 搜索 70ms 出候选 |
| 图形棋盘 | ⏳ 未做（方案 P3），本机 `dsh-coach` 已证明客户端面板路径可行 |
| 主要遗留问题 | 模型会「手抄盘面」并抄错；工具卡片折叠导致用户看不到盘面；token 增长快 |

**一句话**：技术上全部打通，剩下的都是工程量与产品取舍。

---

## 1. 实测记录（可复现）

### 1.1 环境变更

```text
升级前：@deepseek-ai/dsh 0.2.0-rc.2（npm 全局，%APPDATA%\npm）
升级后：@deepseek-ai/dsh 0.2.2-rc.5（= 当时 dist-tags.latest）
命令：  npm i -g @deepseek-ai/dsh@latest
影响：  web profile（%USERPROFILE%\.dsh\profiles\web）原样保留并自动升级依赖
启动：  dsh --profile web --no-open --port 18800
```

> 桌面端（app.asar 内置 0.2.2-rc.5）与本次升级的 Web UI 相互独立，互不影响。

### 1.2 原型插件

目录：`.dsh-xiangqi-plugin/`（仓库内，未提交）

```
package.json          # dsh.bundle.patch 指向 cordis.patch.yml
cordis.patch.yml      # 插入 id: dsh-xiangqi 一行
index.js              # 6 个工具 + 棋局流程（约 380 行）
lib/engine.js         # ← 直接复制自 js/engine.js
lib/book.js           # ← 直接复制自 js/book.js
lib/ai.js             # ← 直接复制自 js/ai.js
lib/board.js          # 盘面渲染 + 走法解析（中文记谱/坐标）
lib/store.js          # 按 sessionId 存盘到 $DSH_HOME/dsh-xiangqi/games.json
selftest.mjs          # 无 DSH 的单元自测：12/12 通过
e2e/*.mjs             # 无头 Edge + CDP 驱动真实 Web UI 的端到端脚本
```

安装方式（profile 级，不是桌面端）：

```powershell
# 1) package.json 增加依赖与 bundle
#    "dependencies": { "dsh-xiangqi": "link:D:/工作表/网页小游戏/AI对话象棋/.dsh-xiangqi-plugin" }
#    "dsh.profile.bundles": [..., "dsh-xiangqi"]
# 2) 安装
dsh plugin --profile web install
# 3) 重启 web UI
```

### 1.3 人机对战实测（真实 Web UI）

会话：`session-3b4d2c0c-3720-443e-9552-00c5aad1b1ee`，界面截图见 `e2e/out/turn-2.png`。

| 轮次 | 玩家输入 | 模型实际调用 | 耗时 |
|---|---|---|---|
| 1 | 用 xiangqi_new_game 开一局，你执黑 | `xiangqi_new_game{agent_color:"black"}` | 3s |
| 2 | 炮二平五 | `xiangqi_move` → `xiangqi_candidates` → `xiangqi_move` | 4s |
| 3 | 我再走一步：马二进三 | `xiangqi_move` → `xiangqi_candidates` → `xiangqi_move` | 4s |

会话日志统计（解压 `session.v4.jsonl.zstd` 后按事件计数）：

```json
{ "xiangqi_new_game": 1, "xiangqi_move": 4, "xiangqi_candidates": 2 }
```

棋局落盘（`games.json`）证明 4 步全部生效：

```
1. 红方 炮二平五 (h7e7)     2. 黑方 马8进7 (h0g2)
3. 红方 马二进三 (h9g7)     4. 黑方 马2进3 (b0c2)
```

**关键点**：玩家只说了中文记谱，插件用「生成全部合法着法的记谱再反查」的方式匹配，
模型不需要做坐标推算——这是弱模型也能稳定下棋的原因。

### 1.4 跨会话投递实测（机机地基）

通过一个调试工具 `xiangqi_debug_relay` 在真实 Host 里执行 `sessionController.create / prompt / wait`：

```
子会话：session-0bce1981-ed57-4c99-831c-00c586b990d4
create 14ms　prompt 1ms　wait 647ms（reason=idle）
回答（1 条 assistant/message）：象棋就绪
```

第二次（让子会话调用象棋工具）：

```
子会话：session-5be25b46-003e-4ec7-bbee-883f75f17428
create 15ms　prompt 1ms　wait 1572ms（reason=idle）
子会话回答：子会话已开局   ← 它成功调用了 xiangqi_new_game
```

**结论**：程序化新建的会话会继承插件工具，且「投递 → 等 idle → 取回复」是现成原语。
机机对战不需要自己造消息通道，只需要自己写**裁判逻辑**（共享棋局 + 轮转）。

### 1.5 成本实测

| 指标 | 数值 |
|---|---|
| 单轮响应 | 3–4 秒（DeepSeek-V4.1-Flash，High 思考） |
| 会话 token | 第 1 轮 33.9K → 第 2 轮 72.2K → 第 3 轮 77.9K（累计 184K） |
| 前缀缓存命中 | 49% → 95%（第二轮起显著生效） |
| 引擎搜索 | 深度 3：70ms 出 5 条候选；深度 2/3/4 首着搜索 42/56/37ms |

> token 高是因为 web 默认是**标准编码 agent**：系统提示长、工具多（本会话一次就挂了十几类工具）。
> 换成专用象棋 preset（只挂 5–6 个工具 + 短提示）后，预计可降到每轮 2–4K。

---

## 2. 实测暴露的问题（方案要解的）

| # | 问题 | 证据 | 影响 |
|---|---|---|---|
| P1 | **模型手抄盘面会抄错** | 第 2 轮它先贴了一版盘面，自己发现「第 6 行有一处笔误」，又贴一版 | 用户看到的棋盘不一定可信 |
| P2 | **工具结果被折叠** | 会话里只看到模型复述，看不到工具返回的原始盘面（工具卡片默认收起） | 盘面真相不可见 |
| P3 | **token 偏高** | 3 轮 78K | 长局成本高 |
| P4 | **工具全局可见** | 插件是 profile 级，所有会话都能看到象棋工具 | 会干扰正常编码会话 |
| P5 | **每会话独立棋局** | 当前按 sessionId 存棋局 | 机机对战需要**共享**棋局，得改 |

P1/P2 的根因相同：**盘面应该由 UI 渲染，而不是让模型用文字转述**。这直接决定了 P3 阶段要做客户端面板。

---

## 3. 目标架构

```
┌─────────────────────────── DSH Web/Desktop ───────────────────────────┐
│                                                                        │
│  客户端（可选，P3）              宿主（P1/P2）                           │
│  ┌──────────────────┐          ┌───────────────────────────────────┐   │
│  │ 象棋面板          │  remote  │ dsh-xiangqi (Host plugin)         │   │
│  │ sidebar 标签页    │ ←──────→ │  ├ tools.js    6 个工具            │   │
│  │ SVG 棋盘/点选走子 │  command │  ├ match.js    裁判/轮转           │   │
│  │ 走子历史/评估      │          │  ├ games.js    棋局状态 + 落盘      │   │
│  └──────────────────┘          │  ├ engine/     engine,book,ai(复用)│   │
│                                │  └ boards.js   盘面渲染/记谱解析     │   │
│                                └───────────┬───────────────────────┘   │
│                                            │ ctx.tools / ctx.storage    │
│  会话 A（人机 / 红方 AI） ──────────────────┤                            │
│  会话 B（黑方 AI）        ──────────────────┤ prompt / wait              │
│                                            ▼                            │
│  Agent preset「象棋对手」：persona 前缀 + 只挂象棋工具（P1）             │
└────────────────────────────────────────────────────────────────────────┘
```

三种玩法跑同一套内核：

1. **人机（单会话）**：会话里既有人又有 AI；玩家报记谱/点面板，AI 用候选工具选子。
2. **机机（双会话）**：裁判在插件里，两个会话各执一色，轮流 `prompt → wait → 落子`。
3. **观战（可选）**：裁判会话只发系统行，或面板同时显示双方。

---

## 4. 模块设计

### 4.1 建议目录（P1 产品化后的形态）

```
dsh-xiangqi/
├── package.json
├── cordis.patch.yml
├── index.js              # 装配：注册工具 / 命令 / 路由 / preset 依赖
├── lib/
│   ├── engine.js         # 原样复制（规则）
│   ├── book.js           # 原样复制（开局库）
│   ├── ai.js             # 原样复制（搜索）
│   ├── board.js          # 盘面渲染（文本 + 供 UI 的 JSON）+ 记谱解析
│   ├── games.js          # 棋局/对局模型，按 matchId/sessionId 存
│   ├── store.js          # 持久化（ctx.storageDomain 或 JSON）
│   ├── match.js          # 机机裁判：轮转、超时、判负
│   └── tools.js          # defineTool 定义（手写对象，不 import DSH 包）
├── client/
│   └── client.js         # P3：window.__ModuleLoader__ 面板（无构建）
├── locale/{zh,en}.json
└── icon.svg
```

### 4.2 核心数据结构

```js
// 一盘棋的规则状态（纯引擎数据，可直接 JSON 化）
Game = {
  id, board, turn, history: [{no, side, notation, coord, captured}],
  fen, over, result, createdAt
}

// 一次对局（人机或机机）
Match = {
  id, mode: 'human' | 'ai-vs-ai',
  game: Game,
  seats: {
    red:  { kind: 'human' | 'session', sessionId?, agentColor? },
    black:{ kind: 'human' | 'session', sessionId? }
  },
  status: 'playing' | 'over',
  watchdog: { turnStartedAt, timeoutMs }
}

// 会话绑定：工具被调用时，先查这个会话属于哪场对局
Binding = Map<sessionId, { matchId, seat: 'red'|'black' }>
```

**关键改动**：现在原型是 `sessionId → Game`；产品化要改成 `sessionId → (matchId, seat)`，
棋局挂在 match 上。人机模式下 seats 里有一方是 `kind:'human'`，另一方是会话。

### 4.3 工具协议（v1 定稿建议）

| 工具 | 参数 | 返回 | 用途 |
|---|---|---|---|
| `xiangqi_new_game` | `agent_color?`, `depth?` | 盘面/轮次/评估 | 人机开局 |
| `xiangqi_board` | — | 盘面+历史+评估+状态 | 随时查盘 |
| `xiangqi_candidates` | `top_n?`, `depth?` | 候选（记谱+坐标+分） | AI 选子前必调 |
| `xiangqi_move` | `move`（记谱或坐标） | 新盘面/轮次/结束判定 | 落子（人/AI 共用） |
| `xiangqi_undo` | `steps?` | 结果 | 悔棋（可限制次数） |
| `xiangqi_resign` | `winner?`, `reason?` | 结束语 | 认输 |
| `xiangqi_match_start` | `red_session`, `black_session?`, `depth?` | matchId | 机机开赛 |
| `xiangqi_match_status` | `match_id?` | 比分/当前轮/日志 | 观战查询 |

实现要点（沿用已验证的做法）：

- **工具定义手写对象**，不 `import '@deepseek-ai/dsh-tools'`。`defineTool` 的产物就是
  `{name, description, parameters(JSON Schema), output:{schema, render}, execute}`，
  手写等价对象即可，避免 profile 里再装 DSH 内部包。
- **参数用标准 JSON Schema**；`output.render` 返回 `[{type:'text', text}]` 即模型与界面看到的内容。
- **工具结果里同时给「文本盘面」和「候选列表」**：弱模型只做选择，不做坐标推算。
- **用 `register(def, { when })` 做条件注册**：只有当会话绑定了棋局/对局时才暴露象棋工具（解决 P4）。

### 4.4 机机裁判算法

```js
async function runMatch(match) {
  while (!match.game.over) {
    const seat = match.game.turn === 'r' ? 'red' : 'black';
    const sessionId = match.seats[seat].sessionId;

    // 1) 把「当前盘面 + 该你走」投递进去
    const afterSeq = cursorOf(sessionId);
    await sessionController.prompt({
      requestId: nextId(), sessionId, mode: 'queue',
      content: [{ type: 'text', text: renderTurnPrompt(match) }],
    }, signal);

    // 2) 等它这一轮结束（它应当调用 xiangqi_move）
    const res = await sessionController.wait({ sessionId, afterSeq, timeoutMs }, signal);

    // 3) 落子结果由 xiangqi_move 工具直接写进 match.game；
    //    这里只检查「这一步有没有真的落」——没落就补救
    if (!moveAppliedSince(afterSeq)) {
      if (++match.misses > 2) return forfeit(match, seat);
      await nudge(sessionId);        // 再投一条：「请调用 xiangqi_move」
      continue;
    }
    match.misses = 0;
    broadcastProgress(match);        // 面板/日志
  }
  return finish(match);
}
```

要点：

- **回合所有权由裁判保证**：`xiangqi_move` 里校验 `seat === 当前轮次`，非本方回合直接返回错误让模型重试。
- **超时**：单步 60–90s；连续 2 次不出招判负（或由引擎代走）。
- **并发安全**：两个会话各自串行（DSH 天然保证），裁判串行调度，不需要锁。
- **中断**：对局可取消，`match.status='over'` + 释放两个会话（可保留为普通会话供回看）。
- **失败重试**：`prompt` 可能遇到 `session/agent-busy` / `session/writer-held`，退避重试；开赛前检查 `agentAvailable`。

### 4.5 人机模式

- 入口一（零 UI，已验证）：玩家在聊天里报记谱 → agent 调 `xiangqi_move` → 调候选 → 落子。
- 入口二（有 UI，P3）：面板点选 → Client 发 `commands.execute('/xiangqi move h7e7')` →
  Host 命令处理器落子 **并** `followup` 告知 agent「玩家已走炮二平五，该你了」。
  同一条操作路径同时服务 UI 与工具（DSH 官方推荐的「一个操作、两个调用方」）。

---

## 5. 与 DSH 的集成点（逐条对照，均已核实）

| 需求 | DSH 机制 | 状态 |
|---|---|---|
| 模型调用象棋工具 | `ctx.tools.register(defineTool 等价对象)` | ✅ 实测 |
| 只在棋局会话暴露工具 | `register(def, { when })` / preset 白名单 | 设计（`when` 已在文档确认） |
| 对手人格 | `@deepseek-ai/dsh-persona` 的 `config.prefix` | 文档确认 |
| 专用 agent 类型 | `@deepseek-ai/dsh-agent-preset` + `plugins: [...]` | 文档确认 |
| 棋局持久化 | `ctx.storageDomain`（本 profile 已挂载）或 JSON 文件 | ✅ 原型用 JSON 已验证 |
| 程序化建会话 | `sessionController.create({cwd?, agentPreset?})` | ✅ 实测 14ms |
| 向会话投递 | `sessionController.prompt({requestId, sessionId, mode, content}, signal)` | ✅ 实测 1ms |
| 等回复并取回 | `sessionController.wait({sessionId, afterSeq, timeoutMs}, signal)` | ✅ 实测 647ms |
| 面板 UI | `window.__ModuleLoader__.load` + `ctx.slots.inject('sidebar.panellist'/'main')` | 本机 `dsh-coach` 实证 |
| 面板↔宿主 | `ctx.remote.commands.execute` 或 `ctx.webServer.register` 路由 | 文档 + 本机实证 |
| 实时刷新 | `wire.view` 投影 / `useResource` / `openWebSocket` | 文档确认 |
| 不污染会话日志 | 禁止新增 session 事件类型 → 状态放插件存储 | 文档明确 |

---

## 6. 原项目改造清单

| 原文件 | 处理 | 具体做法 |
|---|---|---|
| `js/engine.js` 24KB | ✅ 直接复制 | `require`/`import` 即用，Node 下已验证 |
| `js/book.js` 4KB | ✅ 直接复制 | 同上 |
| `js/ai.js` 18.5KB | ✅ 直接复制 | 同上（依赖 ChessEngine/ChessBook） |
| `js/game.js` 6KB | 🔁 参考重写 | 状态机思路可用，但要改成 Match/Seat 模型 |
| `js/personas.js` 7KB | 🔁 抽文案 | 7 套人设的 desc/style/systemPrompt → preset 的 persona prefix |
| `js/affinity.js` 8KB | 🔁 可选 | 好感度 → 插件自有状态（影响提示/悔棋/发言风格） |
| `js/board.js`（新） | 🆕 已写 | 文本盘面 + 记谱反查（原型已验证） |
| `js/llm.js` 18.5KB | ❌ 删除 | 模型/流式/JSON 提取/重试全由 DSH 承担 |
| `js/fc.js` 5KB | ❌ 删除 | 工具 schema 改 JSON Schema |
| `js/chat.js` 44.6KB | ❌ 删除 | 会话 UI 由 DSH 提供 |
| `js/main.js` 79KB | ❌ 重写 | 只保留「候选+人设提示词」思路 |
| `js/tts.js` / `js/sound.js` | ⏳ P4 | 客户端面板里可用 Web Audio / speechSynthesis |
| `index.html` / `css/` | ⏳ P3 | 仅面板可能借鉴样式 |
| 单文件构建 / CI / Pages | ❌ 作废 | 插件走 profile 安装 |

---

## 7. 分阶段实施

### P0 原型（已完成，本次交付）

- 产出：`.dsh-xiangqi-plugin/`（6 工具 + 引擎复用 + 落盘 + 自测 + e2e 脚本）
- 验收：selftest 12/12；Web UI 实战 4 步棋；跨会话 relay 跑通

### P1 产品化 Host（估 2–3 人日）

1. 棋局模型改为 `Match + Seat + Binding`（支持共享棋局）
2. 工具加 `when` 条件注册 + 会话绑定
3. 新增 `xiangqi_undo`，实现悔棋限次
4. 专用 preset「象棋对手」：persona + 只挂象棋工具（预计把每轮 token 压到 2–4K）
5. 持久化切 `ctx.storageDomain`，加 `session/created` 清理
6. 补单测（沿用 `selftest.mjs` 形态，目标 ≥30 断言）

**验收**：在一个全新会话里，用象棋 preset 完成一整局；工具不出现在普通编码会话；进程重启后棋局可恢复。

### P2 机机对战（估 2–3 人日）

1. `xiangqi_match_start` / `_status` 工具 + `match.js` 裁判
2. 默认「新建两个专用会话」，可选「指定两个已有会话」
3. 超时/不出招/非法走法三种补救策略
4. 观战输出：每一步写一条系统行；可选「裁判会话」

**验收**：两个会话在 Web UI 侧栏各自可见，自动下完一局（≥20 回合），异常情况能判负收敛。

### P3 客户端棋盘面板（估 3–5 人日）

1. `client/client.js`：`sidebar.panellist` 入口 + 会话绑定面板，SVG 棋盘 + 走子历史 + 评估条
2. 宿主暴露 `GET /api/xiangqi/state`（或 `wire.view` 投影）+ 命令 `/xiangqi move <coord>`
3. 点选走子 → 命令 → 落子 → 通知 agent
4. 明暗主题用 `--dsw-alias-*` 令牌；文案走 `ctx.locale`

**验收**：面板与聊天同步；点选走子后 agent 能接着走；刷新页面棋局不丢。

### P4 体验增强（可选）

音效、TTS、好感度、复盘、棋谱导出（PGN/中文记谱）、开局库提示。

---

## 8. 风险与对策（含本次实测修正）

| # | 风险 | 实测修正 | 对策 |
|---|---|---|---|
| R1 | 会话污染 | 确认：`prompt` 以 `source.kind='user'` 进对方会话 | 只用专用对局会话；消息加「【裁判】」前缀；对局结束归档 |
| R2 | 忙锁冲突 | 未遇到（新建会话为空闲） | 开赛前查 `running`；`session/agent-busy` 退避重试 |
| R3 | agent 不守规矩 | 实测表现良好（4 步全部按协议调用） | 工具侧强制校验 + 非本方回合报错 + 超时补救 |
| R4 | 工具全局可见 | 实测：确实所有会话可见 | `when` 条件注册 / preset 白名单 |
| R5 | 上下文膨胀 | 实测 3 轮 78K（因标准 agent 提示词大） | 专用 preset + 面板渲染替代模型复述；长局考虑定期压缩 |
| R6 | 模型抄错盘面 | **实测发生**（第 6 行笔误） | P3 面板渲染真相；P1 阶段工具结果保持权威、提示模型「不要复述盘面」 |
| R7 | 客户端开发循环 | 已确认 client-hmr 500ms 原地热替换 | 无需 `pnpm run dev:web` |
| R8 | 不能新增会话事件类型 | 已确认 | 状态放 `ctx.storageDomain` / 插件 JSON |
| R9 | 升级破坏 profile | 本次升级未破坏 | 升级前备份 profile `package.json` / lockfile |

---

## 9. 安装 / 降级 / 卸载

**安装（profile 级）**

```powershell
# package.json
#   dependencies: { "dsh-xiangqi": "link:<插件目录绝对路径>" }
#   dsh.profile.bundles: [ ..., "dsh-xiangqi" ]
dsh plugin --profile web install
# 重启 web UI
dsh --profile web --no-open --port 18800
```

**降级（回滚本次所有改动）**

```powershell
# 1) 还原 profile
Copy-Item %USERPROFILE%\.dsh\profiles\web\package.json.bak-20261213 %USERPROFILE%\.dsh\profiles\web\package.json -Force
Copy-Item %USERPROFILE%\.dsh\profiles\web\pnpm-lock.yaml.bak-20261213 %USERPROFILE%\.dsh\profiles\web\pnpm-lock.yaml -Force
dsh plugin --profile web install
# 2) 回滚 CLI 版本（如需）
npm i -g @deepseek-ai/dsh@0.2.0-rc.2
# 3) 删除插件数据
Remove-Item %USERPROFILE%\.dsh\dsh-xiangqi -Recurse -Force
```

**注意**：升级只动了 npm 全局包与 web profile；桌面端（app.asar）未受影响。

---

## 10. 验收清单（P1 结束时逐条打勾）

- [ ] 全新会话 + 象棋 preset：说出「炮二平五」能正确落子
- [ ] 工具在普通编码会话里不可见
- [ ] AI 走子只从候选里选，非法坐标被拒绝且能重试
- [ ] 将死/困毙/认输三种终局都能正确收尾
- [ ] 进程重启后棋局可恢复
- [ ] selftest ≥30 断言通过
- [ ] Web UI e2e：一局 ≥10 回合，无人工干预
- [ ] 机机：两个会话自动下完一局，异常可判负
- [ ] 卸载后 profile 干净、无残留工具
