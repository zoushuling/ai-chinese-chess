# 把「AI 对话象棋」做成 DSH 插件：可行性评估

> 评估对象：本仓库（AI 对话象棋 V0.5.3，纯前端网页游戏）
> 目标形态：DSH（DeepSeek Harness）插件
> 运行环境事实：DSH `0.2.2-rc.5`，Desktop profile（`DSH_PROFILE=desktop`），Web GUI
> 评估日期：2026-12-12
> 结论基于安装目录内包源码/README 与本机已有插件（`dsh-coach`）的实证，未做实现。

---

## 0. 结论

| 目标 | 判定 | 一句话 |
|---|---|---|
| **人机对战（一个会话内）** | ✅ **可行，中低成本** | 工具插件 + 专用 preset 即可，DSH 原生替代了原项目的整个 LLM 适配层 |
| **机机对战（两个会话对战）** | ✅ **可行，但要自建编排器** | DSH 没有通用「跨会话消息通道」，`sessionController.prompt/wait` 是可用的原语，编排、关联、防循环要自己写 |
| **棋盘图形界面** | ✅ **可行，成本最高** | 本机 `dsh-coach` 已证明「客户端插件 + 侧栏面板 + HTTP 路由」这套在本环境跑得通 |
| **整体是否值得做** | ⚠️ **看目的** | 作为「和 AI 下棋」的产品，网页版仍更好；作为「用 DSH 的模型让两个会话对打 / 可编排的实验平台」，插件版有独特价值 |

**最大的好消息**：原项目里最重的一块——`js/llm.js`（18KB）+ `js/fc.js` + JSON 提取、Function Calling 降级、CORS 绕行、API Key 管理——在 DSH 里**整层不需要**，因为「模型 + 工具调用 + 流式 + 会话」都是宿主能力。插件版反而比网页版更薄。

**最大的坏消息**：「机机对战」不是一等公民。DSH 的 agent 之间只有「委派（subagent 树）」这一条通道，`dsh-agent` README 的 Dev Note 明确写着「inter-agent channels beyond delegation … remain outside the current delegation seam」。两个**平级会话**互相对打，需要插件自己当裁判。

---

## 1. 需求拆解

用户给出的两条玩法：

- **人机对战 = 在一个会话里对战**：会话就是棋盘。玩家在聊天里说「炮二平五」（或点棋盘），对手 agent 按人设走棋。
- **机机对战 = 选择两个会话进行对战**：会话 A 和会话 B 各自是一个棋手，插件在中间传话。

拆成能力项：

| # | 能力 | 用在哪 |
|---|---|---|
| C1 | 模型可调用的象棋工具（落子/看盘/悔棋…） | 人机、机机 |
| C2 | 只有棋局会话能看到这些工具 | 人机、机机 |
| C3 | 对手人设 / 系统提示 | 人机、机机 |
| C4 | 枚举会话、新建会话、绑定 agent | 机机 |
| C5 | 向某个会话投递消息并取回回复 | 机机 |
| C6 | 两个会话之间的轮转与仲裁 | 机机 |
| C7 | 棋盘可视化 / 点选走子 | 人机（可选） |
| C8 | 棋局状态持久化 | 全部 |
| C9 | 音效 / TTS / 动画 | 可选，体验向 |

---

## 2. DSH 侧能力核对（逐条证据）

以下路径省略前缀 `D:\deepseek_desktop\resources\app.asar\dsh\node_modules\@deepseek-ai\`。

| # | DSH 能力 | 证据 | 判定 |
|---|---|---|---|
| C1 | 工具注册：`ctx.tools.register(defineTool({name, description, parameters, output, execute}))`，schema 自动进系统提示 | `dsh-tools/README.md:32-62` | ✅ 直接支持 |
| C2 | 按 agent 裁剪工具：preset 的 `plugins` 列表只挂象棋工具；或 `ctx.tools.restrict()` | `dsh-agent-preset` skill `references/compositions.md:29-46`；`dsh-tools/README.md:86-88` | ✅ |
| C3 | 人设：preset 里挂 `@deepseek-ai/dsh-persona`（`config.prefix`），或 `ctx.systemPrompt.section()` | `references/compositions.md:38-44`；`dsh-agent` skill `references/practices.md:18` | ✅ 原项目 7 套人设文案可直接复用 |
| C4a | 枚举会话（含用户在 UI 里建的、以及冷会话） | `dsh-api-session-controller/src/index.ts:281` `list()` → `SessionSummary[]`；实现走 `sessionQuery.listSessions`（`src/list.ts:145-194`）。注意：**没有 title 字段**，标题在 `projections.values.title`，冷会话可能缺 | ✅ 带一个坑 |
| C4b | 新建会话 + 绑定 agent（无需浏览器） | `dsh-agent/src/index.ts:410` `ctx.agents.create({sessionId, agentOptions, meta, setup})` → `AgentHandle`；Web 层另有 `sessionController.create()` + `resolveAgent()`（`dsh-api-session-controller/src/agent.ts:436-451`） | ✅ |
| C4c | 新会话进侧栏、起标题、挂工作区 | `create` 只在显式给 `workspaceId` 时自动 attach（`src/commands.ts:147-157`）；官方 Schedule 的做法是自己补：`workspaceRegistry.resolveByPath(cwd).attachSession()` + `sessionTitle.rename()`（`dsh-schedule/src/runtime.ts:481-502`） | ⚠️ 要自己补两步 |
| C5a | 投递消息到任意普通会话 | `sessionController.prompt({sessionId, mode, content})`，`mode` 取 `queue` 或 `steer`（`src/commands.ts:321-387`）；拒绝 subagent 会话（`src/agent.ts:98-113`），忙时 `session/agent-busy` | ✅ |
| C5b | 等回复并取回 | `sessionController.wait({sessionId, afterSeq, timeoutMs, maxMessages})` → `{reason, state, output:{records}}`（`src/state/controller.ts:56-122`）；内部用 `agent.whenIdle()` | ✅ 现成的请求/应答原语 |
| C5c | 消息在目标会话里长什么样 | `prompt` 记录 `source.kind='user'` + `rpcId`（`src/index.ts:485-491`）；`followup/inject` 也是 user-role 且进模型可见历史（`dsh-agent/src/runtime-types.ts:245-271`） | ⚠️ **会污染目标会话**，且看起来像用户自己说的 |
| C6 | 跨会话通道 | 只有 subagent 树内 `send_message`（`dsh-subagent/README.md:78,237`，且只回「已投递」不回内容）；`dsh-agent/README.md:217` Dev Note 明确：委派之外的 agent 间通道未支持 | ❌ 无原语；但可用 C5a+C5b 拼出来 |
| C7a | 客户端插件（React、无构建） | `window.__ModuleLoader__.load({id, factory})` + `require('react')`；模板 `dsh-agent-preset/skills/dsh-doc/templates/decoration/client.js` | ✅ |
| C7b | 面板/页面落位 | ①**推荐**：会话绑定的右侧栏标签页 `ctx.sidebarRightTabs.register` + `sidebar.right.pane.tab`，可 45%→70% 拖宽、可全屏、按会话隔离（`dsh-client-ui-sidebar-right/README.md:12,63,86`；`dsh-client-ui-layout/README.md:30`）②**已实证**：`main` 全页 + `sidebar.panellist` 入口，本机 `dsh-coach/lib/client.js:574-584` 正在跑 ③ 其他：`shell.overlay` 浮层、`conversation.composer.dock`（太窄）、`conversation.chat.node`（卡片宽） | ✅ |
| C7c | 客户端 ↔ 宿主 | ①`ctx.remote.commands.execute(sessionId, '/chess move …')` —— 官方「一个操作、两个调用方」模式（`dsh-agent-preset` skill `references/user-actions.md:7-11`）②插件自有 HTTP 路由 `ctx.webServer.register({kind, path, handler})` + `fetch`（`dsh-coach/lib/seams/routes.js:176`；注意命名路由**无鉴权**，仅 127.0.0.1）③推送：`wire.view` 会话投影 / `useResource` 自定义协议 / `ctx.connection.openWebSocket` | ✅ |
| C8 | 状态持久化 | `ctx.storageDomain`（服务键是 `ctx.storageDomain`，本 profile 已挂载：`dsh-base/cordis.patch.yml:179-190`）；或插件自有 `dataDir` JSON（coach 做法）。**禁止新增 session 事件类型**（`references/practices.md:21`） | ✅ |
| C9 | 音效 / TTS | 浏览器侧 Web Audio / `speechSynthesis`；DSH 会话不提供 | ⚠️ 全要自建，价值低 |

**结论**：C1–C5、C7、C8 都有直接支持或本地实证；只有 C6（跨会话通道）与 C9 需要从零写。

---

## 3. 三种架构方案

### 方案 A：纯工具插件（文本棋盘）

```
用户 ⇄ DSH 会话(agent) ⇄ xiangqi_* 工具 ⇄ 插件内棋局状态 ⇄ engine.js
```

- 棋盘用等宽文本渲染在工具结果里（`車馬砲…` + 坐标），模型和人都能读。
- 人机：用户说「炮二平五」→ agent 调 `xiangqi_move` → 工具校验并返回新盘面。
- 机机：编排器向两个会话 `prompt` + `wait`，交替进行。
- **工作量最小**：Host 插件 1–2 人日 + preset 0.5 人日。
- 缺点：没有图形棋盘，弱模型读文本盘面容易错。

### 方案 B：工具插件 + 客户端棋盘面板

```
方案 A
  + client 插件：会话绑定的右侧栏标签页渲染 SVG 棋盘（可拖宽/全屏）
  + 落子入口：ctx.remote.commands.execute('/chess move …') 或自有 /api/xiangqi 路由
  + 实时更新：wire.view 投影 / useResource / openWebSocket
```

- 体验最接近原版；点选走子可行（点击 → 命令 → 宿主落子 → 同时告知 agent）。
- **额外 3–5 人日**。
- 本机 `dsh-coach` 已经把「客户端面板 + HTTP 路由 + 无构建 React」这条路走通，是现成模板；客户端文件改动由 client-hmr 每 500ms 轮询并**原地热替换，无需刷新页面、无需 `pnpm run dev:web`**（`dsh-client-hmr/README.md:27-36`）。

### 方案 C：网页版保留 + 插件桥接（不推荐）

插件用 HTTP 调本地 `scripts/serve.js`，把网页版当后端。省了引擎移植，但引入两套状态、两套生命周期、端口与鉴权问题，且 DSH 会话里看不到棋局。**不建议**。

### 推荐：A → B 分阶段

先 A 跑通规则与编排，再决定要不要 B。理由：A 已经把「棋怎么下」和「两个会话怎么打」这两件有风险的事验证完，B 只是把同一份状态换个界面展示。

---

## 4. 原项目改造清单

| 原文件 | 处理 | 说明 |
|---|---|---|
| `js/engine.js` (24KB) | ✅ **直接复用** | 纯逻辑 IIFE，`require()` 即可加载（`tests/test_engine.js:3-8` 已实证）；实测开局搜索 depth 2/3/4 = 42/56/37ms |
| `js/ai.js` (18KB) | ✅ **直接复用** | 依赖 `ChessEngine` + `ChessBook` + `Logger`，Node 下可跑 |
| `js/book.js` (4KB) | ✅ 直接复用 | |
| `js/game.js` (6KB) | ✅ 基本复用 | 状态机与长将判罚可留，事件回调改成插件内部通知 |
| `js/personas.js` (7KB) | 🔁 **转成 preset/persona 文案** | 7 套人设的 `desc/style/systemPrompt` 直接搬进 `dsh-persona` 的 prefix |
| `js/affinity.js` (8KB) | 🔁 可选保留 | 好感度逻辑可留，持久化改 storage domain / JSON |
| `js/llm.js` (18KB) | ❌ **删除** | 模型调用、SSE、JSON 提取、重试、超时全由 DSH 承担 |
| `js/fc.js` (5KB) | ❌ **删除** | 工具 schema 改成 `defineTool`，降级逻辑不再需要 |
| `js/chat.js` (44KB) | ❌ **删除** | 会话 UI（流式、历史、多会话、消息操作）是 DSH 免费提供的 |
| `js/main.js` (79KB) | ❌ **重写** | DOM/画布/弹窗全部作废；其中「候选走法 + 人设提示词」的拼装逻辑有价值，迁到工具结果与 preset |
| `js/tts.js` / `js/sound.js` | ⚠️ 可选重写 | 浏览器能力，客户端插件里可复刻；DSH 场景价值低 |
| `index.html` / `css/style.css` | ❌ 作废 | 仅方案 B 的棋盘面板可能借鉴样式 |
| `ai-chinese-chess.html` + `scripts/build-single-file.js` | ❌ 作废 | 插件不需要单文件打包 |
| `.github/workflows/*` | ❌ 作废 | 插件走 profile 安装，不走 Pages |

**净效果**：`js/llm.js`（18.5KB）+ `js/fc.js`（5.1KB）+ `js/chat.js`（44.6KB）+ `js/main.js`（79.2KB）≈ **147KB 源码**中，前两者整层作废、后两者大部分作废；真正要新写的只有「工具层 + 编排器 + 可选面板」。

---

## 5. 关键风险与对策

| # | 风险 | 依据 | 对策 |
|---|---|---|---|
| R1 | **会话污染**：机机对战时投递的消息以 `source.kind='user'` 进对方会话，看起来像用户自己说的，且永久留在历史里 | `dsh-api-session-controller/src/index.ts:485-491` | 用**新建的两个专用会话**而不是用户的工作会话；给消息加显式前缀（「【棋局裁判】…」）；对局结束后可归档 |
| R2 | **忙锁/写句柄冲突**：目标会话正在跑、或被别的 agent 持有写句柄 | `session/agent-busy`（`src/agent.ts:98-113`）、`session/writer-held`（`src/agent.ts:199-201`） | 只用自己创建的会话；对 `prompt` 的失败做重试与退避；开赛前检查 `agentAvailable`/`running` |
| R3 | **agent 不守规矩**：不出招、连出两招、走非法棋、跑题 | 模型行为不可控 | 工具侧强制校验（`legalMoves`）；非本方回合直接返回错误让模型重试；回合超时后由编排器注入提醒；连续失败则判负或由引擎代走 |
| R4 | **profile 级污染**：插件装在整个 profile，象棋工具会出现在所有会话 | 插件是 profile 级（`references/plugin-development.md:3`） | 工具用条件注册 `register(def, {when})`（`dsh-tools/README.md:69`）只在棋局会话暴露；或只通过 preset 挂载 |
| R5 | **上下文膨胀**：机机对战每步都是一个完整 turn，两会话历史线性增长 | 估算见 §6 | 每局新建会话；文本盘面精简到只给「最近 N 步 + 当前盘面」；必要时周期性 `compact`；或改用「每步新建短生命周期 agent」 |
| R6 | **客户端插件开发循环**：改客户端代码要重新构建/刷新 | 实测：client-hmr 每 500ms 轮询插件客户端 bundle，变更后**原地热替换、无需刷新**；只有「替换已安装的包」才需要重启宿主（`dsh-client-hmr/README.md:27-36`；`references/host-plugin.md:75`） | 开发期直接改 `lib/client.js` 即可；注意热替换会丢失面板内 React state，失败的替换不会回滚 |
| R7 | **弱模型读文本盘面易错** | 无依据，属经验判断 | 工具结果同时给「候选走法列表（坐标+中文记谱+评分）」，让模型只做选择而不做坐标推算——这正是原项目 `aiPick` 的做法 |
| R8 | **观战体验割裂**：两个会话各自在侧栏滚动，没有统一视图 | 会话 UI 是按会话组织的 | 方案 B 的棋盘面板同时展示双方；或增加一个「裁判会话」只发系统行 |
| R9 | **不能新增会话事件类型**：棋局若想作为「会话事件」持久化，DSH 会拒绝重开会话 | `references/practices.md:21` | 棋局状态放 `ctx.storageDomain` 或插件 JSON；UI 侧用 `wire.view` 投影或自有路由推送，不碰会话日志 |

---

## 6. 成本估算（粗估，量级参考）

### Token

- 人机（单会话）：系统提示 1–2k + 工具 schema 0.3k + 每步盘面 0.2–0.4k，历史随步数增长。一局 30–40 步 ≈ **6–12 万 input tokens**（有前缀缓存时实付更低）。
- 机机（两个持久会话）：60 回合 = 120 turns，每 turn 输入 ≈ 基础 2k + 历史累积，末段每 turn 可达 3–5 万 tokens，整局 ≈ **200–400 万 input tokens**（未计前缀缓存；缓存命中可把实付成本压下一个量级，但**时延不会降**）。
- 机机（每步新建短生命周期 agent）：每步只带盘面 + 人设，≈ 1.5–2k tokens × 120 步 ≈ **20–25 万 tokens**。**若在意成本，选这个**——代价是丢失「会话连续性」。

### 时延

- 每步 3–15 秒（取决于模型与思考模式）→ 一局 10–30 分钟。
- 定位：适合后台/观战，不适合盯着看。建议做成「开一局 → 你干别的 → 回来看结果」。

### 人日

| 阶段 | 内容 | 估时 |
|---|---|---|
| P0 | 零插件原型（skill + Node CLI + 两个 subagent 对打） | 0.5 天 |
| P1 | Host 插件：引擎移植 + 6 个工具 + 按会话棋局 + preset | 2–3 天 |
| P2 | 机机编排：选会话 / 建会话 / 轮转 / 超时 / 终局 | 2–3 天 |
| P3 | 客户端棋盘面板（方案 B） | 3–5 天 |
| P4 | 音效、TTS、好感度、复盘（可选） | 2–3 天 |

---

## 7. 建议路线

1. **先做 P0（半天，零插件）**：写一个 `scripts/xiangqi-cli.js` 包住 `engine/ai`，再配一个 skill 告诉 agent 怎么用；然后用两个 subagent 各扮一方，主会话当裁判。这一步能回答三个问题：会话里下棋好玩吗？token 烧得起吗？agent 会守规矩吗？
2. **P0 通过再做 P1**：工具 + preset，人机对战落地。
3. **P2 是分水岭**：如果只是想要「两个 AI 对打」，P0 的 subagent 方案可能已经够用；只有需要**长期、可重复、可观测**的对局才值得写编排器。
4. **P3 最后做**：棋盘是体验投资，不是可行性问题。

---

## 8. 一句话建议

> 做成插件**技术上没有拦路虎**，而且比网页版少写一半代码；
> 真正的取舍不在技术，而在**产品形态**：插件版是「会话里的象棋」，网页版是「象棋游戏」。
> 建议先用 P0 原型验证体验，再决定投入。
