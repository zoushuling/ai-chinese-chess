# 🏯 AI 对话象棋

[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![在线试玩](https://img.shields.io/badge/在线试玩-GitHub%20Pages-blue.svg)](https://zoushuling.github.io/ai-chinese-chess/)
[![纯前端 零依赖](https://img.shields.io/badge/纯前端-零依赖-orange.svg)](scripts/serve.js)
[![测试 425 项](https://img.shields.io/badge/测试-425%20项-brightgreen.svg)](tests/)

> 🧩 **正式版 DSH 插件已独立拆分至新仓库**：后续核心迭代在 [**zoushuling/dsh-xiangqi**](https://github.com/zoushuling/dsh-xiangqi) 进行（纯模型原生推理、双会话机机对战、交互式 SVG 棋盘与 `dsh-soul-md` 人设卡集成），支持 `dsh plugin add github:zoushuling/dsh-xiangqi` 一键安装。本仓库定位为**免安装网页在线试玩版**。

<p align="center">
  <img src="docs/assets/game-preview.png" alt="AI 对话象棋界面预览" width="760"/>
</p>

一个**无需打包、纯前端**的中国象棋网页游戏：本地规则引擎 + 搜索引擎出候选走法，再由接入的大模型（LLM）**按对手人设挑选走法**，实现"有风格的 AI 对战"，并支持随时和 AI 聊天——请教、嘲讽、求指导、看解说、听复盘。

▶️ **在线试玩**：<https://zoushuling.github.io/ai-chinese-chess/>（GitHub Pages 托管，打开即玩，无需安装）

**双击 `index.html` 即可游玩**，也可直接部署到任意静态托管（GitHub Pages / 对象存储 / Nginx）。另有单文件版 **`ai-chinese-chess.html`**：内联全部 CSS/JS，双击即玩，由 `scripts/build-single-file.js` 自动生成。

> ⚠️ **推荐用「启动游戏.bat」运行**：某些浏览器（Chrome/Edge）对 `file://` 本地文件有限制，可能提示 *"Unsafe attempt to load URL ... 'file:' URLs are treated as unique security origins"*，尤其是文件夹路径含中文时更容易触发。双击 **`启动游戏.bat`** 会启动一个零依赖本地服务器并自动打开 `http://localhost:8800`，完全绕开该限制，对 LLM 接口的 CORS 也更友好。

---

## ✨ 功能一览

| 功能 | 说明 |
| --- | --- |
| 🎭 人机对战 | 玩家执红/黑自选，对手由 LLM 驱动、带人设 |
| 🎬 AI 观战 | 两个不同人设的 AI 互相对弈，你在旁边看戏+聊天 |
| 🤖 有风格的走子 | 本地引擎计算候选走法 → LLM 结合人设棋风挑选 → 引擎校验合法性（非法自动重试，仍失败则回退引擎最优） |
| 💬 聊天面板 | 自由闲聊、📊分析局面、💡给我提示（棋盘高亮）、😏嘲讽我、🏁复盘，全部支持**流式打字机**输出 |
| 😤 自动反应 | 玩家走出明显好棋/坏棋时，AI 按人设概率触发称赞、警惕或嘲讽。**两级判定**：静态评估闸门过滤平淡着法 → 引擎搜索复核「相对最优着法的亏损」分档（好棋 +3 / 臭棋 -3 / 严重臭棋 -5），因此"吃子后被反吃"不会再被误夸；一般般的正着不触发 |
| 📣 观战解说 | 观战模式下每步棋由 AI 人设实时点评 |
| 🗣️ AI 配音 | AI 发言可自动朗读：浏览器自带离线语音（只列中文音色，可自选，**人设可绑定专属音色**），或云端 TTS（内置 OpenAI / 火山方舟 / 阿里云百炼 / 小米 MiMo 服务商预设），人设棋风映射不同音调/语速 |
| 📖 玩法说明 | 首次打开自动展示玩法说明（只弹一次），之后随时点顶栏「📖 说明」重看 |
| 👤 人设管理 | 内置 7 套预设（嚣张街头棋王、温文尔雅老先生、毒舌解说员、沉默寡言的剑客、可爱的学棋妹妹、雌小鬼「小魅」、暴躁老哥），支持可视化新建/编辑自定义人设（语气、棋风、音色、嘲讽度、话痨度、附加指令） |
| 🔌 多模型接入 | OpenAI / DeepSeek / 智谱 GLM / 通义千问 / Moonshot Kimi / 自定义，统一 OpenAI 兼容格式，配置存浏览器本地 |
| 🧩 Function Calling | AI 走子（play_move）、悔棋裁决（answer_undo）、好感度调分（adjust_affinity）全部通过函数调用完成，输出规范、可校验；聊天两阶段（先非流式预判调分再流式正文）；服务商不支持时自动降级为 JSON/标记模式（设置可关） |
| 🧠 深度思考（两种独立模式） | **① CoT 引导**：本地提示词脚手架，规定模型的推演步骤与每步字数（简/标准/深入 = 2/3/4 步，每步 ≤12/20/30 字），任何模型可用、几乎不增加等待；**② 推理模型**：调用服务商原生思考通道（`reasoning_content`），需模型支持、等待明显变长。两组独立开关，均默认关闭 |
| ⚙️ 对局功能 | 悔棋（限次，LLM 在线时先嘲讽/裁决，同意才悔棋，态度差可被驳回；离线直接悔棋）、禁止长将（同一局面重复 3 次）、最近一步原位置红点标记、落子/吃子音效（设置可开关）、重新开始、认输、走法提示、AI 棋力（LLM 自由选择 / 搜索深度 1–4）、棋谱导出（中文记谱 + FEN 序列） |
| 💗 好感度系统 | 每个对手有独立好感度（0~100，初始 50，按人设持久化）：本地自动调分（重度辱骂 -8、轻度挑衅 -3、礼貌 +2、明显好棋 +3、臭棋 -3、每次悔棋请求 -1、每次提示按公式消耗；FC 模式下辱骂仍为硬性底线）+ LLM 调分（悔棋 answer_undo 的 affinity_delta、聊天两阶段 adjust_affinity 预判）；悔棋审批、提示门槛与消耗、认输/复盘语气全部与好感度联动；悔棋后 4 步内只减不加（惩罚窗口）；顶栏实时显示 ♥，设置弹窗可查看/重置 |
| 📜 运行日志 | 设置弹窗第 4 页签：记录 LLM 请求/引擎/设置/异常四类日志（内存 1000 条 + 本地持久化最近 300 条），支持类别与级别筛选、清空、导出 JSON；**密钥类字段一律丢弃、`sk-…`/`Bearer` 自动打码** |

无 API Key 时自动降级：AI 用本地引擎下棋，聊天/分析/复盘输出本地引擎的评估与推荐（不依赖网络）。

---

## 🚀 快速开始

1. **双击 `启动游戏.bat`**（或手动运行 `node scripts/serve.js`），浏览器会自动打开 `http://localhost:8800`。
   - 如果双击 `index.html` 直接打开时遇到 file:// 相关报错，用上面的方式运行即可解决。
2. 点击右上角 **⚙️ 设置**：
   - 选择服务商（预填 Base URL 与默认模型），粘贴你的 **API Key**，点「测试连接」验证。
   - 配置难度、玩家执子、悔棋次数、人设等；「好感度」区块可查看/重置各对手好感度。
3. 点 **👤 人设** 挑选或编辑对手。
4. 开下！走子后等 AI 应招，随时在右侧聊天框调戏它。

### 各服务商参考配置（OpenAI 兼容接口）

| 服务商 | Base URL | 示例模型 |
| --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4` | `glm-4-flash` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen-plus` |
| Moonshot Kimi | `https://api.moonshot.cn/v1` | `moonshot-v1-8k` |

> ⚠️ 纯前端直连：API Key 仅保存在你自己的浏览器 localStorage 中，请求由浏览器直接发给服务商。若个别服务商对浏览器跨域请求有限制（CORS），请更换服务商或使用支持 CORS 的兼容网关。

### 云端 TTS 服务商预设（OpenAI 兼容 `/audio/speech`，小米 MiMo 除外）

| 服务商 | Base URL | 请求格式 | 示例模型 | 音色示例 |
| --- | --- | --- | --- | --- |
| OpenAI | `https://api.openai.com/v1` | `/audio/speech` | `tts-1` | `alloy` / `echo` / `nova` |
| 火山方舟（豆包） | `https://ark.cn-beijing.volces.com/api/v3` | `/audio/speech` | 推理接入点（`ep-…`） | `zh_female_shuangkuaisisi_mars_bigtts` 等 |
| 阿里云百炼 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `/audio/speech` | `qwen-tts-flash` | `Cherry` / `Serena` / `Claire` |
| 小米 MiMo | `https://api.xiaomimimo.com/v1` | `/chat/completions`（自动适配） | `mimo-v2.5-tts` | `mimo_default` / `冰糖` / `茉莉` 等 |
| 自定义 | 任意 OpenAI 兼容端点 | `/audio/speech` | 按服务商填写 | 按服务商填写 |

> 切换服务商会自动填入 Base URL 与音色候选（音色名可手填任意服务商支持的 ID）。火山方舟需在控制台开通语音合成并填写推理接入点；阿里云百炼需开通 qwen-tts 系列模型；小米 MiMo 在 [MiMo 开放平台](https://mimo.mi.com) 申请 API Key，程序会自动按其官方 `/chat/completions` 格式调用（文本放 assistant 消息、返回 base64 音频），无需手动适配。

---

## 📁 项目结构

```
AI对话象棋/
├── index.html            页面骨架（棋盘 + 聊天 + 弹窗），多文件版入口
├── ai-chinese-chess.html 单文件版（内联 CSS/JS，由 scripts/build-single-file.js 生成，勿手改）
├── 启动游戏.bat          一键启动：本地服务器 + 自动打开浏览器（推荐）
├── LICENSE               MIT 开源协议
├── README.md             项目说明（本文件）
├── CHANGELOG.md          更新日志
├── AGENT.md              AI 编码代理指南
├── css/style.css         全部样式（木色棋盘、棋子、聊天、弹窗、响应式）
├── js/
│   ├── engine.js         象棋规则引擎：走法生成/将军/将死/困毙/中文记谱/局面评估
│   ├── ai.js             本地搜索引擎：negamax α-β + 迭代加深 + 静态搜索 + 候选走法
│   ├── book.js           开局库：手工棋谱线经引擎展开为 FEN → 走法映射
│   ├── personas.js       人设预设与自定义（localStorage 持久化）
│   ├── affinity.js      好感度系统：数值/档位/提示消耗/本地调分/隐藏调分标记（localStorage 持久化）
│   ├── llm.js            OpenAI 兼容客户端：流式 SSE、JSON 提取、Function Calling、CoT 引导脚手架、推理模型参数下发
│   ├── fc.js             FC 工具定义：play_move / answer_undo / adjust_affinity + 降级状态
│   ├── game.js           对局状态机：走子/悔棋/认输/终局/棋谱导出
│   ├── sound.js          落子/吃子音效（Web Audio 合成，无外部文件）
│   ├── tts.js            AI 配音：浏览器 speechSynthesis + 云端 OpenAI 兼容 /audio/speech
│   ├── logger.js         运行日志：环形缓冲 + 本地持久化 + 密钥脱敏 + 导出
│   ├── settings-tabs.js  设置弹窗页签切换
│   ├── chat.js           聊天面板：流式渲染、快捷指令、观战解说、复盘
│   └── main.js           主程序：棋盘渲染与交互、人机/观战流程、弹窗装配、设置
├── scripts/
│   ├── serve.js          零依赖静态文件服务器（node scripts/serve.js）
│   ├── build-single-file.js  生成单文件版：node scripts/build-single-file.js
│   └── probe_*.js        只读探针：量化评估波动分布、复现提示词、校验判定分档（调参用，不参与运行）
├── docs/
│   ├── engine-upgrade-feasibility.md  引擎升级可行性分析
│   ├── llm-reasoning-support.md       推理模型接入方案（对应「推理模型」模式）
│   ├── dsh-plugin-feasibility.md      DSH 插件化可行性分析
│   ├── dsh-plugin-redesign-plan.md    DSH 插件重构与实施计划
│   └── assets/game-preview.png        README 界面预览图（真实游戏截图）
├── dsh-plugin/           DSH 插件版（dsh-xiangqi：纯规则共享、双会话机机对战、dsh-soul-md 人设卡集成）
│   ├── index.js / package.json / cordis.patch.yml / README.md
│   ├── lib/              rules / store / orchestrator / persona-bridge / tools / commands / routes
│   ├── client/client.js  右侧栏会话标签页 + 左侧栏象棋大厅（buildless React）
│   └── tests/selftest.mjs  20 项：插件综合自测与关键 Loop 回归
├── .github/workflows/
│   ├── ci.yml            测试 + 单文件版构建校验（push / PR 自动跑）
│   └── pages.yml         推送到 main 后自动启用并部署 GitHub Pages
└── tests/
    ├── test_engine.js          47 项：规则引擎 + 开局库
    ├── test_affinity.js        59 项：好感度数值/档位/消耗/持久化
    ├── test_fc.js              37 项：Function Calling 请求与解析
    ├── test_llm_reasoning.js   30 项：推理模型参数下发
    ├── test_cot_guide.js       39 项：CoT 引导脚手架
    ├── test_logger.js          19 项：运行日志环形缓冲/脱敏/导出
    ├── test_react_judge.js     23 项：好棋/臭棋判定分档
    ├── smoke_dom.js           142 项：DOM 桩主流程冒烟
    ├── bench_engine.js / ablation_eval.js / eval_match.js  引擎基准与消融实验（手工运行，不进 CI）
    ├── fixtures/               legacy-engine.js / legacy-ai.js 基线对照
    └── cdp_check.js            CDP 浏览器调试辅助（node tests/cdp_check.js <url>）
```

## 📦 单文件版

`ai-chinese-chess.html` 会把 `css/style.css` 和 `js/` 下的全部模块内联进 `index.html`（说明弹窗、设置、人设等全部功能一致）；适合直接双击分发或单文件部署。

```bash
node scripts/build-single-file.js   # 修改源码后重新生成 ai-chinese-chess.html
```

> 该文件是生成产物，请勿直接手改；修改 `index.html` / `css/` / `js/` 后运行上面的命令即可同步。

## 🧩 DSH 插件版（`dsh-xiangqi`）

除独立纯前端网页版外，仓库还包含面向 **DeepSeek Harness（DSH）Web GUI** 的插件 [dsh-plugin/](dsh-plugin/README.md)：

- **纯模型原生思考对弈**：仅共享 `js/engine.js` 作纯规则裁决（零搜索引擎、零开局库、零评分提示），完全依赖模型与 DSH Harness 推理。
- **双图形入口**：右侧栏会话标签页（「中国象棋」）与左侧栏独立大厅（「象棋大厅」），支持人机对战、双会话机机对战、模型与工作区选择、游标分段发言流与对局删除。
- **工具隔离与人设集成**：普通编码会话完全不可见（零 KV cache 污染），支持 `dsh-soul-md` 人设卡一键导入与绑定。

## 🧪 测试

网页端测试只用 Node 内置模块，无需 npm install：

```bash
node tests/test_engine.js         # 47 项  规则引擎：走法生成/记谱/将军/将死/困毙/搜索/评估对称性/开局库
node tests/test_affinity.js       # 59 项  好感度：数值/clamp/档位/提示消耗/持久化/辱骂分级/隐藏标记/悔棋惩罚窗口
node tests/test_fc.js             # 37 项  Function Calling：requestFull/tool_calls 解析/请求体/降级状态/按组取配置
node tests/test_llm_reasoning.js  # 30 项  推理模型参数下发（inferReasoning 各厂商分派）
node tests/test_cot_guide.js      # 39 项  CoT 引导脚手架（buildCoTGuide / 两种模式互不干涉 / 超时策略）
node tests/test_logger.js         # 19 项  运行日志：环形缓冲/持久化/脱敏/导出
node tests/test_react_judge.js    # 23 项  好棋/臭棋判定（moveLoss 分档 / 红黑视角对称）
node tests/smoke_dom.js           # 142 项 主流程冒烟：初始化/走子/AI 应招/悔棋审批/FC 走子·悔棋·聊天/降级/辱骂硬底线/MiMo TTS/好感度联动/长将/TTS
node dsh-plugin/tests/selftest.mjs # 20 项  DSH 插件综合自测：纯规则/条件隔离/人设桥接/机机编排/游标发言/Loop 回归
```

合计 **416 项**（网页端 396 项 + DSH 插件 20 项），push 前应全部通过。CI（`.github/workflows/ci.yml`）会在每次 push / PR 自动跑这 9 个测试脚本，并校验单文件版产物是最新的。

## 🎮 玩法提示

- 人机模式：点击己方棋子选中（绿色高亮 + 落点提示），再点击目标格走子。
- 观战模式：顶栏切换到「AI 观战」，可暂停/继续，速度在设置中调整。
- 「💡 提示」会高亮引擎推荐的一步并让 AI 解释为什么。
- 走坏棋时 AI 可能嘲讽你——也可以主动点「😏 嘲讽我」找骂 😆
- 💗 对手对你有独立好感度（顶栏 ♥ 实时显示）：对 AI 礼貌、走出好棋会加分；辱骂、臭棋、频繁悔棋会减分。好感度低时 AI 会拒绝给你提示、驳回悔棋、复盘时冷嘲热讽；好感度高时悔棋爽快、提示便宜、复盘认真教学。悔棋后 4 步内好感度只减不加（惩罚窗口），防止刚悔棋就被好棋/礼貌加分抵消。在 ⚙️ 设置 的「好感度」区块可查看并重置。

## 📜 技术说明

- 棋盘坐标：row 0–9（上→下），col 0–8（左→右）；红方在下，黑方在上。
- 中文记谱：支持进/退/平、前/中/后、黑方阿拉伯数字、吃子与将军标记。
- 终局判定：将死、困毙（无子可动判负）、认输。
- 引擎：negamax α-β + 置换表 + PVS + killer/history 启发 + 空着裁剪 +  Late Move Reduction + 将军延伸；评估为子力价值 + 位置价值表，深度 1–4 可调。
- 深度思考的两种模式是**互不干涉**的两条链路：CoT 引导只改提示词（任何模型可用），推理模型只改请求参数（需模型支持）。二者可单独开、也可同时开。

## 🔒 隐私说明

- **没有后端，没有 telemetry**：整个项目是纯静态文件，不存在任何数据上报。
- API Key 只保存在**你自己浏览器的 localStorage** 中，请求由浏览器直接发给所选服务商，不经过任何中转。
- 运行日志在写入前会做脱敏：密钥类字段直接丢弃，字符串中的 `sk-…` / `Bearer …` 自动打码，超长字段截断。

## 📦 版本历史

完整更新日志见 [CHANGELOG.md](CHANGELOG.md)。当前版本 **V0.6.0**（2026-12-21）。

## 📄 开源协议

本项目以 **MIT License** 开源，详见 [LICENSE](LICENSE) —— 可自由使用、修改、商用，保留版权声明即可。

喜欢的话给个 ⭐ Star，让更多人看到这个项目，谢谢支持！
