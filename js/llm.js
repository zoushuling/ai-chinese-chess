/* ============================================================
 * llm.js — 多协议 LLM API 客户端（纯前端直连）
 * 支持：
 *   1. OpenAI 兼容协议 & Anthropic Messages 原生协议（自动转换 messages/tools/SSE）
 *   2. 统一服务商账号池（settings.providers）+ 槽位级覆盖（human/red/black）
 *   3. 27+ 国内外官方 API、编程套餐（含 OpenCode Go）与主流中转大站预设
 *   4. 填 Key 自动探测模型列表（probeProvider）+ 非聊天模型过滤 + CORS/404 优雅回退
 *   5. 模型思考能力自动识别（detectModelCapabilities）+ 按模型族分派原生思考参数
 * ============================================================ */
(function (global) {
  'use strict';

  const GROUP_LABELS = {
    featured: '热门与编程套餐',
    global: '国际官方 API',
    china: '国内官方 API',
    relay: '聚合与中转大站',
    custom: '自定义接入',
  };

  const PROVIDERS = [
    // ── 热门与编程套餐 ──
    {
      id: 'opencode-go',
      name: 'OpenCode Go (OpenAI)',
      group: 'featured',
      protocol: 'openai',
      baseUrl: 'https://opencode.ai/zen/go/v1',
      model: 'deepseek-v4-flash',
      models: ['deepseek-v4-flash', 'deepseek-v4-pro', 'glm-5', 'kimi-k2.5', 'minimax-m2.5'],
      hint: 'OpenCode Go 订阅 OpenAI 兼容入口，填写 Go API Key 后可自动探测可用模型。',
    },
    {
      id: 'opencode-go-anthropic',
      name: 'OpenCode Go (Anthropic)',
      group: 'featured',
      protocol: 'anthropic',
      baseUrl: 'https://opencode.ai/inference/go/anthropic/v1',
      model: 'deepseek-v4-flash',
      models: ['deepseek-v4-flash', 'deepseek-v4-pro', 'glm-5', 'kimi-k2.5', 'minimax-m2.5'],
      hint: 'OpenCode Go 原生 Anthropic 协议入口（/v1/messages），适合需要原生思考块时选用。',
    },
    {
      id: 'deepseek',
      name: 'DeepSeek 官方',
      group: 'featured',
      protocol: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-chat',
      models: ['deepseek-chat', 'deepseek-reasoner', 'deepseek-v3.2', 'deepseek-v4-flash', 'deepseek-v4-pro'],
      hint: 'DeepSeek 官方开放平台，deepseek-reasoner 为内建思考链模型。',
    },

    // ── 国际官方 API ──
    {
      id: 'openai',
      name: 'OpenAI',
      group: 'global',
      protocol: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      models: ['gpt-5', 'gpt-5-mini', 'gpt-4.1', 'gpt-4.1-mini', 'gpt-4o', 'gpt-4o-mini', 'o3', 'o3-mini', 'o4-mini', 'o1-mini'],
      hint: 'OpenAI 官方接口；o 系列与 GPT-5 支持 reasoning_effort 多档思考。',
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude',
      group: 'global',
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      model: 'claude-sonnet-4-20250514',
      models: ['claude-opus-4-20250514', 'claude-sonnet-4-20250514', 'claude-3-7-sonnet-20250219', 'claude-3-5-haiku-20241022'],
      hint: '原生 Anthropic /v1/messages 协议（浏览器直连自动附带 CORS 头）。',
    },
    {
      id: 'gemini',
      name: 'Google Gemini',
      group: 'global',
      protocol: 'openai',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: 'gemini-2.5-flash',
      models: ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'],
      hint: 'Google AI Studio OpenAI 兼容入口，Gemini 2.5+ 支持多档思考强度。',
    },
    {
      id: 'xai',
      name: 'xAI Grok',
      group: 'global',
      protocol: 'openai',
      baseUrl: 'https://api.x.ai/v1',
      model: 'grok-3-mini',
      models: ['grok-4', 'grok-3', 'grok-3-mini', 'grok-3-fast'],
      hint: 'xAI 官方接口，grok-3-mini / grok-4 支持思考强度调节。',
    },
    {
      id: 'mistral',
      name: 'Mistral AI',
      group: 'global',
      protocol: 'openai',
      baseUrl: 'https://api.mistral.ai/v1',
      model: 'mistral-small-latest',
      models: ['mistral-large-latest', 'mistral-medium-latest', 'mistral-small-latest', 'magistral-medium-latest'],
      hint: 'Mistral 官方 OpenAI 兼容接口。',
    },
    {
      id: 'groq',
      name: 'Groq',
      group: 'global',
      protocol: 'openai',
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'llama-3.3-70b-versatile',
      models: ['llama-3.3-70b-versatile', 'qwen/qwen3-32b', 'deepseek-r1-distill-llama-70b', 'openai/gpt-oss-120b'],
      hint: '超高速推理云平台，低延迟适合快节奏对弈与观战。',
    },

    // ── 国内官方 API ──
    {
      id: 'qwen',
      name: '阿里云百炼 / 通义千问',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      model: 'qwen-plus',
      models: ['qwen3-235b-a22b', 'qwen3-32b', 'qwen-plus', 'qwen-max', 'qwen-turbo', 'qwq-plus'],
      hint: '通义千问 OpenAI 兼容模式，Qwen3 系列支持 enable_thinking 开关思考。',
    },
    {
      id: 'glm',
      name: '智谱 BigModel (GLM)',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
      model: 'glm-4.5',
      models: ['glm-5', 'glm-4.6', 'glm-4.5', 'glm-4.5-air', 'glm-4-flash', 'glm-z1-flash'],
      hint: '智谱开放平台，GLM-4.5/4.6/5 支持 thinking 开关，Z1 为思考模型。',
    },
    {
      id: 'kimi',
      name: 'Moonshot Kimi',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://api.moonshot.cn/v1',
      model: 'kimi-k2-0905-preview',
      models: ['kimi-k2-thinking', 'kimi-k2.5', 'kimi-k2-0905-preview', 'moonshot-v1-8k', 'moonshot-v1-32k'],
      hint: '月之暗面 Kimi 官方 API，K2 系列兼顾对话幽默感与推理能力。',
    },
    {
      id: 'ark',
      name: '火山方舟 (豆包)',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
      model: 'doubao-seed-1-6-250615',
      models: ['doubao-seed-1-6-250615', 'doubao-seed-1-6-thinking-250615', 'deepseek-v3-250324', 'deepseek-r1-250528'],
      hint: '若使用自定义接入点，可在模型框手填 ep-xxxx ID。',
    },
    {
      id: 'minimax',
      name: 'MiniMax',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://api.minimaxi.com/v1',
      model: 'MiniMax-M2.5',
      models: ['MiniMax-M2.5', 'MiniMax-M2.1', 'MiniMax-M1', 'MiniMax-Text-01'],
      hint: 'MiniMax 官方 OpenAI 兼容入口，国内站点为 api.minimaxi.com。',
    },
    {
      id: 'stepfun',
      name: '阶跃星辰 StepFun',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://api.stepfun.com/v1',
      model: 'step-2-16k',
      models: ['step-r1-v-mini', 'step-2-16k', 'step-2-mini', 'step-1-8k'],
      hint: '阶跃星辰开放平台。',
    },
    {
      id: 'mimo',
      name: '小米 MiMo',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://api.xiaomimimo.com/v1',
      model: 'mimo-v2-flash',
      models: ['mimo-v2-flash', 'mimo-v2-pro', 'mimo-7b-rl'],
      hint: '小米 MiMo 开放平台，可复用同一个 Key。',
    },
    {
      id: 'hunyuan',
      name: '腾讯混元',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://api.hunyuan.cloud.tencent.com/v1',
      model: 'hunyuan-turbos-latest',
      models: ['hunyuan-t1-latest', 'hunyuan-turbos-latest', 'hunyuan-standard'],
      hint: '腾讯混元 OpenAI 兼容接口，hunyuan-t1 为思考模型。',
    },
    {
      id: 'spark',
      name: '讯飞星火',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://spark-api-open.xf-yun.com/v1',
      model: 'generalv3.5',
      models: ['x1', '4.0Ultra', 'generalv3.5', 'lite'],
      hint: '讯飞星火 OpenAI 兼容接口，Key 为 APIPassword。',
    },
    {
      id: 'qianfan',
      name: '百度千帆',
      group: 'china',
      protocol: 'openai',
      baseUrl: 'https://qianfan.baidubce.com/v2',
      model: 'ernie-4.5-turbo-128k',
      models: ['ernie-x1-turbo-32k', 'ernie-4.5-turbo-128k', 'deepseek-v3', 'deepseek-r1'],
      hint: '百度智能云千帆 V2 接口（Bearer bce-v3/...）。',
    },

    // ── 聚合与中转大站 ──
    {
      id: 'openrouter',
      name: 'OpenRouter',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'deepseek/deepseek-chat-v3-0324',
      models: [
        'deepseek/deepseek-chat-v3-0324',
        'deepseek/deepseek-r1',
        'anthropic/claude-sonnet-4',
        'openai/gpt-4.1-mini',
        'openai/o4-mini',
        'google/gemini-2.5-flash',
        'qwen/qwen3-235b-a22b',
      ],
      hint: '全球最大聚合网关，探测模型时自动读取 supported_parameters 识别思考能力。',
    },
    {
      id: 'siliconflow',
      name: '硅基流动 SiliconFlow',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://api.siliconflow.cn/v1',
      model: 'deepseek-ai/DeepSeek-V3',
      models: [
        'deepseek-ai/DeepSeek-V3',
        'deepseek-ai/DeepSeek-R1',
        'Qwen/Qwen3-235B-A22B',
        'Qwen/Qwen3-32B',
        'zai-org/GLM-4.5',
      ],
      hint: '国内高速开源模型聚合平台，支持绝大多数国产开源与推理模型。',
    },
    {
      id: 'together',
      name: 'Together AI',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://api.together.xyz/v1',
      model: 'deepseek-ai/DeepSeek-V3',
      models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-R1', 'Qwen/Qwen3-235B-A22B-fp8-tput'],
      hint: '海外开源模型推理聚合站。',
    },
    {
      id: 'fireworks',
      name: 'Fireworks AI',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://api.fireworks.ai/inference/v1',
      model: 'accounts/fireworks/models/deepseek-v3',
      models: ['accounts/fireworks/models/deepseek-v3', 'accounts/fireworks/models/deepseek-r1', 'accounts/fireworks/models/qwen3-235b-a22b'],
      hint: '低延迟开源模型 API 平台。',
    },
    {
      id: 'deepinfra',
      name: 'DeepInfra',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://api.deepinfra.com/v1/openai',
      model: 'deepseek-ai/DeepSeek-V3',
      models: ['deepseek-ai/DeepSeek-V3', 'deepseek-ai/DeepSeek-R1', 'Qwen/Qwen3-235B-A22B'],
      hint: '性价比高的海外模型托管中转平台。',
    },
    {
      id: '302ai',
      name: '302.AI',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://api.302.ai/v1',
      model: 'deepseek-chat',
      models: ['deepseek-chat', 'deepseek-reasoner', 'gpt-4o-mini', 'claude-sonnet-4-20250514', 'gemini-2.5-flash'],
      hint: '常用全模型聚合中转站，填 Key 后可一键探测可用模型。',
    },
    {
      id: 'dmxapi',
      name: 'DMXAPI',
      group: 'relay',
      protocol: 'openai',
      baseUrl: 'https://www.dmxapi.cn/v1',
      model: 'gpt-4o-mini',
      models: ['gpt-4o-mini', 'deepseek-chat', 'deepseek-reasoner', 'claude-sonnet-4-20250514', 'gemini-2.5-flash'],
      hint: '国内多模型中转聚合站。',
    },
    {
      id: 'oneapi',
      name: 'One-API / New-API 中转',
      group: 'relay',
      protocol: 'openai',
      baseUrl: '',
      model: '',
      models: [],
      hint: '自建或第三方 One-API / New-API 网关，在高级选项填写网关 Base URL（如 https://your-host/v1）。',
    },

    // ── 自定义 ──
    {
      id: 'custom',
      name: '自定义接入',
      group: 'custom',
      protocol: 'openai',
      baseUrl: '',
      model: '',
      models: [],
      hint: '任意兼容 OpenAI Chat Completions 或 Anthropic Messages 的接口地址。',
    },
  ];

  const PROFILE_KEYS = ['human', 'red', 'black'];
  const NON_CHAT_MODEL_RE = /(embedding|embed|rerank|whisper|tts|audio|speech|dall-e|imagen|flux|stable-diffusion|moderation|bge-|text-embedding|sora|veo|midjourney)/i;

  function findProviderPreset(id) {
    return PROVIDERS.find(p => p.id === id) || null;
  }

  /**
   * 合并获取指定槽位的有效 LLM 配置：
   *   优先级：槽位自身非空字段 > settings.providers[slot.provider] 服务商池 > 预设默认值
   * 兼容老版 AppSettings（仅含 settings.llm.{human,red,black}）与新版统一账号池。
   */
  function getConfig(profile) {
    const s = (global.AppSettings && global.AppSettings.get()) || {};
    const groups = (s.llm && typeof s.llm === 'object') ? s.llm : {};
    const pool = (s.providers && typeof s.providers === 'object') ? s.providers : {};
    const key = PROFILE_KEYS.indexOf(profile) >= 0 ? profile : 'human';
    const g = (groups[key] && typeof groups[key] === 'object') ? groups[key] : {};
    const provId = (g.provider || '').trim() || 'openai';
    const poolEntry = (pool[provId] && typeof pool[provId] === 'object') ? pool[provId] : null;
    const preset = findProviderPreset(provId);

    const baseUrl = ((g.baseUrl || '') || (poolEntry && poolEntry.baseUrl) || (preset && preset.baseUrl) || '').trim();
    const apiKey = ((g.apiKey || '') || (poolEntry && poolEntry.apiKey) || '').trim();
    const protocol = (g.protocol === 'anthropic' || g.protocol === 'openai')
      ? g.protocol
      : (poolEntry && (poolEntry.protocol === 'anthropic' || poolEntry.protocol === 'openai')
        ? poolEntry.protocol
        : ((preset && preset.protocol) || 'openai'));
    const model = (g.model || '').trim();

    return {
      provider: provId,
      protocol,
      baseUrl,
      apiKey,
      model,
      useFc: g.useFc !== false,
      cotGuide: g.cotGuide || 'off',
      reasoning: g.reasoning || 'off',
    };
  }

  /* ============================================================
   * 模型思考能力自动识别（纯函数，供 UI 动态联动与单测复用）
   * ============================================================ */
  function detectModelCapabilities(modelId, rawMeta) {
    const id = String(modelId || '').trim();
    const m = id.toLowerCase();
    const supportedParams = Array.isArray(rawMeta && rawMeta.supported_parameters)
      ? rawMeta.supported_parameters.map(x => String(x).toLowerCase())
      : [];
    const metaReasoning = supportedParams.includes('reasoning') || supportedParams.includes('include_reasoning');

    // 内建强制思考链（不可关闭）
    if (/reasoner|deepseek-r1|(^|\/|-)(r1)(-|\/|$)|qwq|hunyuan-t1|ernie-x1|step-r1|doubao.*thinking/.test(m)) {
      return {
        id,
        family: 'deepseek-r',
        reasoningType: 'always',
        reasoningLevels: ['always'],
        supportsFc: !/deepseek-reasoner|deepseek-r1/.test(m),
        badge: '🧠 内建思考',
        note: '该模型原生内置思考链（默认自动思考，已自动放宽 token 上限）。',
      };
    }

    // OpenAI o 系列 / GPT-5
    if (/(^|[-_/])o[134](-|$)|gpt-5/.test(m)) {
      const hasXhigh = /gpt-5|(^|[-_/])o3(-|$)/.test(m);
      return {
        id,
        family: /gpt-5/.test(m) ? 'openai-gpt5' : 'openai-o',
        reasoningType: 'effort',
        reasoningLevels: hasXhigh ? ['off', 'low', 'medium', 'high', 'xhigh'] : ['off', 'low', 'medium', 'high'],
        supportsFc: !/(^|[-_/])o1(-mini|-preview)?$/.test(m),
        badge: '🧠 多档思考',
        note: hasXhigh ? '支持低 / 中 / 高 / 极高四档 reasoning_effort 调节。' : '支持低 / 中 / 高三档 reasoning_effort 调节。',
      };
    }

    // Anthropic Claude 3.7 / 4 / Opus / Sonnet 思考系列
    if (/claude-(3[-.]7|4|opus-4|sonnet-4|haiku-4)/.test(m) || /claude.*(opus|sonnet).*4/.test(m)) {
      const hasXhigh = /opus-4|claude-4-opus/.test(m);
      return {
        id,
        family: 'claude-thinking',
        reasoningType: 'effort',
        reasoningLevels: hasXhigh ? ['off', 'low', 'medium', 'high', 'xhigh'] : ['off', 'low', 'medium', 'high'],
        supportsFc: true,
        badge: '🧠 多档思考',
        note: '支持 Anthropic 原生扩展思考（budget_tokens 自动换算）。',
      };
    }

    // Google Gemini 2.5 / 3 / 4 思考系列
    if (/gemini-(2\.5|3|4)/.test(m)) {
      return {
        id,
        family: 'gemini-thinking',
        reasoningType: 'effort',
        reasoningLevels: ['off', 'low', 'medium', 'high'],
        supportsFc: true,
        badge: '🧠 多档思考',
        note: '支持 Gemini 思考预算调节（reasoning_effort）。',
      };
    }

    // xAI Grok 3 mini / Grok 4
    if (/grok-(3-mini|4)/.test(m)) {
      return {
        id,
        family: 'grok-thinking',
        reasoningType: 'effort',
        reasoningLevels: ['off', 'low', 'medium', 'high'],
        supportsFc: true,
        badge: '🧠 多档思考',
        note: '支持 Grok 推理强度（reasoning_effort）。',
      };
    }

    // Qwen3 开关思考
    if (/qwen3/.test(m)) {
      return {
        id,
        family: 'qwen-thinking',
        reasoningType: 'toggle',
        reasoningLevels: ['off', 'on'],
        supportsFc: true,
        badge: '🧠 开关思考',
        note: 'Qwen3 支持 enable_thinking 开关原生思考模式。',
      };
    }

    // 智谱 GLM-4.5 / 4.6 / 5 / Z1
    if (/glm-(4\.[56]|5|z1)/.test(m)) {
      return {
        id,
        family: 'glm-thinking',
        reasoningType: 'toggle',
        reasoningLevels: ['off', 'on'],
        supportsFc: true,
        badge: '🧠 开关思考',
        note: '智谱 GLM 支持 thinking.type=enabled 开关思考模式。',
      };
    }

    // Kimi K2 / DeepSeek V3.2 & V4 / MiniMax M2
    if (/kimi-k2|deepseek-v3\.2|deepseek-v4|minimax-m2/.test(m)) {
      return {
        id,
        family: /kimi/.test(m) ? 'kimi-thinking' : 'deepseek-v',
        reasoningType: 'toggle',
        reasoningLevels: ['off', 'on'],
        supportsFc: true,
        badge: '🧠 开关思考',
        note: /kimi-k2-thinking/.test(m) ? '支持 Kimi 深度思考通道。' : '支持思考模式开关（或兼容网关 effort 参数）。',
      };
    }

    // 来自 OpenRouter 等 /models 接口的元数据识别
    if (metaReasoning) {
      return {
        id,
        family: 'standard',
        reasoningType: 'effort',
        reasoningLevels: ['off', 'low', 'medium', 'high'],
        supportsFc: !supportedParams.length || supportedParams.includes('tools'),
        badge: '🧠 多档思考',
        note: '由服务商 /models 元数据自动识别支持思考参数。',
      };
    }

    return {
      id,
      family: 'standard',
      reasoningType: 'none',
      reasoningLevels: ['off'],
      supportsFc: true,
      badge: '⚡ 标准',
      note: '标准对话模型（无原生思考档位；如需辅助推演可开启上方「CoT 引导」）。',
    };
  }

  /* ============================================================
   * 模式一：本地 CoT 引导（提示词工程）
   * ============================================================ */
  const COT_LEVELS = ['off', 'brief', 'standard', 'deep'];
  const COT_SPEC = {
    off: null,
    brief: { steps: 2, max: 12 },
    standard: { steps: 3, max: 20 },
    deep: { steps: 4, max: 30 },
  };
  const COT_STEPS = {
    move: [
      '看清局面：子力对比与当前威胁',
      '比较候选：各步的代价与收益',
      '按你的棋风取舍并定下走法',
      '反问一句：这步有没有被反吃的漏洞',
    ],
    analyze: [
      '提炼局面关键：子力、威胁、弱点',
      '判断谁占优、差距有多大',
      '挑出最值得说的一两个要点',
      '检查：有没有漏掉对方的反击',
    ],
    taunt: [
      '确认对手这一步错在哪里',
      '找出更优的替代着法',
      '决定嘲讽的角度与力度',
      '收束：话要短，别变成讲棋',
    ],
    good: [
      '确认这一步好在哪里',
      '判断是否值得开口称赞',
      '按你的性格决定夸的尺度',
    ],
    review: [
      '回顾开局到中局的转折点',
      '定位决定胜负的关键几手',
      '给出一两条能落地的建议',
      '收尾：用你自己的语气做总结',
    ],
    undo: [
      '判断这次悔棋请求是否合理',
      '结合你对他的态度决定给不给面子',
      '给出裁决与一句话回应',
    ],
    comment: [
      '看清这步棋的意图',
      '点出它的优劣',
      '用解说的口吻说一句话',
    ],
    chat: [
      '判断他这话的意图与情绪',
      '决定回应的态度',
      '组织一句符合你性格的话',
    ],
  };

  function buildCoTGuide(level, kind) {
    const spec = COT_SPEC[level];
    if (!spec) return null;
    const pool = COT_STEPS[kind] || COT_STEPS.chat;
    const steps = pool.slice(0, Math.max(1, Math.min(spec.steps, pool.length)));
    const head = kind === 'move'
      ? `【思考方式】给出最终选择前，先按下面 ${steps.length} 步快速推演，每步不超过 ${spec.max} 字。推演要点写进 thought 字段，不要写进正文。`
      : `【思考方式】组织回答前先按下面 ${steps.length} 步理清思路，每步不超过 ${spec.max} 字。这只是你的内部依据，不要写进回答正文。`;
    return head + '\n' + steps.map((s, i) => `${i + 1}. ${s}`).join('\n');
  }

  /* ============================================================
   * 模式二：推理模型参数推断（兼容 OpenAI / 国产 / Anthropic）
   * ============================================================ */
  const EFFORT = { on: 'medium', low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh' };
  const ANTHROPIC_BUDGET = { on: 6144, low: 2048, medium: 6144, high: 12288, xhigh: 20480 };

  function inferReasoning(o) {
    const level = (o && o.reasoning) || 'off';
    const protocol = (o && o.protocol) || 'openai';
    const out = { params: null, omitTemp: false, tokenKey: 'max_tokens', tokenFloor: 0 };
    if (level === 'off') return out;
    const model = String((o && o.model) || '').toLowerCase();
    const effort = EFFORT[level] || 'medium';

    // Anthropic 原生扩展思考协议
    if (protocol === 'anthropic') {
      const budget = ANTHROPIC_BUDGET[level] || 6144;
      out.params = { thinking: { type: 'enabled', budget_tokens: budget } };
      out.omitTemp = true; // Anthropic thinking 模式要求省略自定义 temperature
      out.tokenFloor = budget + 2048;
      return out;
    }

    if (/reasoner|deepseek-r1|qwq/.test(model)) {
      out.tokenFloor = 2048;
      return out;
    }
    if (/qwen3/.test(model)) {
      out.params = { enable_thinking: true };
      return out;
    }
    if (/glm-(4\.[56]|5|z1)/.test(model)) {
      out.params = { thinking: { type: 'enabled' } };
      return out;
    }
    if (/(^|[-_/])o[134](-|$)|^o3|gpt-5/.test(model)) {
      out.params = { reasoning_effort: effort };
      out.tokenKey = 'max_completion_tokens';
      out.tokenFloor = 4096;
      out.omitTemp = true;
      return out;
    }
    // 兜底：OpenAI 兼容 effort（Gemini/Grok/OpenRouter 等普遍兼容）
    out.params = { reasoning_effort: effort };
    out.omitTemp = true;
    return out;
  }

  /** 该组配置是否完整（可发起请求）且开启 Function Calling */
  function fcEnabled(profile) {
    const c = getConfig(profile);
    return !!(c.baseUrl && c.apiKey && c.model) && c.useFc;
  }

  function trimBase(baseUrl) {
    return String(baseUrl || '').trim().replace(/\/+$/, '');
  }

  function endpointFor(baseUrl, protocol, path) {
    const clean = trimBase(baseUrl);
    if (path) return clean + (path.startsWith('/') ? path : '/' + path);
    return clean + (protocol === 'anthropic' ? '/messages' : '/chat/completions');
  }

  function authHeaders(apiKey, protocol) {
    if (protocol === 'anthropic') {
      return {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      };
    }
    return {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + apiKey,
    };
  }

  /* ============================================================
   * 自动探测服务商可用模型（/models）
   * ============================================================ */
  function buildFallbackModels(preset) {
    const list = (preset && Array.isArray(preset.models)) ? preset.models : [];
    return list.map(id => detectModelCapabilities(id, null));
  }

  function parseModelsList(json) {
    const arr = Array.isArray(json) ? json : (Array.isArray(json && json.data) ? json.data : (Array.isArray(json && json.models) ? json.models : []));
    const seen = new Set();
    const out = [];
    for (const item of arr) {
      const id = typeof item === 'string' ? item.trim() : String((item && (item.id || item.name)) || '').trim();
      if (!id || seen.has(id)) continue;
      if (NON_CHAT_MODEL_RE.test(id)) continue;
      seen.add(id);
      out.push(detectModelCapabilities(id, typeof item === 'object' ? item : null));
    }
    // 思考模型与热门前缀靠前排序，便于一眼挑出
    out.sort((a, b) => {
      const score = x => (x.reasoningType === 'effort' ? 3 : x.reasoningType === 'toggle' ? 2 : x.reasoningType === 'always' ? 1 : 0);
      const ds = score(b) - score(a);
      if (ds !== 0) return ds;
      return a.id.localeCompare(b.id);
    });
    return out;
  }

  async function probeProvider(opts) {
    opts = opts || {};
    const preset = findProviderPreset(opts.provider);
    const baseUrl = trimBase(opts.baseUrl || (preset && preset.baseUrl) || '');
    const apiKey = String(opts.apiKey || '').trim();
    const protocol = (opts.protocol === 'anthropic' || opts.protocol === 'openai')
      ? opts.protocol
      : ((preset && preset.protocol) || 'openai');
    const timeoutMs = opts.timeout != null ? opts.timeout : 12000;
    const L = global.Logger;
    const t0 = Date.now();

    if (!baseUrl) {
      throw new Error('请先填写服务商接口地址（Base URL）');
    }
    if (!apiKey) {
      throw new Error('请先填写 API Key');
    }

    const inner = new AbortController();
    const onOuter = () => inner.abort();
    if (opts.signal) {
      if (opts.signal.aborted) inner.abort();
      else opts.signal.addEventListener('abort', onOuter, { once: true });
    }
    const timer = setTimeout(() => inner.abort(), timeoutMs);
    const url = endpointFor(baseUrl, protocol, (preset && preset.modelsPath) || '/models');

    try {
      const resp = await fetch(url, {
        method: 'GET',
        headers: authHeaders(apiKey, protocol),
        signal: inner.signal,
      });

      if (resp.status === 401 || resp.status === 403) {
        if (L) L.warn('llm', 'probe_error', { provider: opts.provider, status: resp.status, ms: Date.now() - t0 });
        throw new Error('API Key 验证失败（HTTP ' + resp.status + '），请检查密钥是否正确或已过期');
      }

      if (!resp.ok) {
        const fallback = buildFallbackModels(preset);
        if (L) L.warn('llm', 'probe_fallback', { provider: opts.provider, status: resp.status, ms: Date.now() - t0 });
        if (fallback.length) {
          return {
            ok: true,
            source: 'fallback',
            warning: '接口未开放 /models（HTTP ' + resp.status + '），已回退到内置精选模型列表。',
            models: fallback,
          };
        }
        throw new Error('探测模型失败（HTTP ' + resp.status + '），请手动填写模型名');
      }

      const json = await resp.json();
      const models = parseModelsList(json);
      if (L) L.info('llm', 'probe_ok', { provider: opts.provider, count: models.length, ms: Date.now() - t0 });
      if (!models.length) {
        const fallback = buildFallbackModels(preset);
        if (fallback.length) {
          return {
            ok: true,
            source: 'fallback',
            warning: '返回模型列表为空，已使用内置精选模型列表。',
            models: fallback,
          };
        }
      }
      return { ok: true, source: 'live', warning: '', models };
    } catch (e) {
      if (opts.signal && opts.signal.aborted && e.name === 'AbortError') throw e;
      if (/API Key 验证失败/.test(e.message || '')) throw e;
      const fallback = buildFallbackModels(preset);
      if (L) L.warn('llm', 'probe_fallback', { provider: opts.provider, err: (e && e.message) || String(e), ms: Date.now() - t0 });
      if (fallback.length) {
        const reason = e.name === 'AbortError' ? '探测超时' : '网络或浏览器跨域（CORS）限制';
        return {
          ok: true,
          source: 'fallback',
          warning: reason + '，已自动切换为内置精选模型列表（仍可手动输入任意模型名）。',
          models: fallback,
        };
      }
      throw new Error('探测模型失败：' + (e.message || e));
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onOuter);
    }
  }

  /* ============================================================
   * Anthropic 协议适配（OpenAI 形状 ↔ Anthropic /v1/messages）
   * ============================================================ */
  function toAnthropicBody(messages, opts, cfg) {
    const sysParts = [];
    const conv = [];
    for (const m of (messages || [])) {
      if (!m) continue;
      if (m.role === 'system') {
        sysParts.push(String(m.content || ''));
        continue;
      }
      if (m.role === 'tool') {
        conv.push({
          role: 'user',
          content: [{
            type: 'tool_result',
            tool_use_id: m.tool_call_id || 'tool_1',
            content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content || ''),
          }],
        });
        continue;
      }
      if (m.role === 'assistant' && Array.isArray(m.tool_calls) && m.tool_calls.length) {
        const blocks = [];
        if (m.content) blocks.push({ type: 'text', text: String(m.content) });
        for (const tc of m.tool_calls) {
          let input = {};
          try { input = typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments) : (tc.function.arguments || {}); } catch { input = {}; }
          blocks.push({ type: 'tool_use', id: tc.id || 'tool_1', name: tc.function.name, input });
        }
        conv.push({ role: 'assistant', content: blocks });
        continue;
      }
      conv.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '') });
    }

    const r = inferReasoning({ model: cfg.model, reasoning: cfg.reasoning, protocol: 'anthropic' });
    const body = {
      model: cfg.model,
      messages: conv.length ? conv : [{ role: 'user', content: '你好' }],
      max_tokens: Math.max(opts.maxTokens || 1024, r.tokenFloor || 0),
      stream: !!opts.stream,
    };
    if (sysParts.length) body.system = sysParts.join('\n\n');
    if (r.params) Object.assign(body, r.params);
    if (!r.omitTemp) body.temperature = opts.temperature != null ? opts.temperature : 0.8;

    if (Array.isArray(opts.tools) && opts.tools.length) {
      body.tools = opts.tools.map(t => {
        const fn = (t && t.function) || t;
        return {
          name: fn.name,
          description: fn.description || '',
          input_schema: fn.parameters || { type: 'object', properties: {} },
        };
      });
      if (opts.toolChoice === 'required') {
        body.tool_choice = { type: 'any' };
      } else if (opts.toolChoice && typeof opts.toolChoice === 'object' && opts.toolChoice.function) {
        body.tool_choice = { type: 'tool', name: opts.toolChoice.function.name };
      }
    }
    return body;
  }

  function parseAnthropicResponse(j) {
    const blocks = Array.isArray(j && j.content) ? j.content : [];
    let content = '';
    const toolCalls = [];
    for (const b of blocks) {
      if (!b) continue;
      if (b.type === 'text' && b.text) content += b.text;
      if (b.type === 'tool_use' && b.name) {
        toolCalls.push({
          id: b.id || '',
          name: b.name,
          args: (b.input && typeof b.input === 'object') ? b.input : {},
        });
      }
    }
    return { content, toolCalls, raw: j };
  }

  /* ============================================================
   * SSE 流式解析（自动兼容 OpenAI & Anthropic）
   * ============================================================ */
  function parseSSE(resp, onDelta, protocol) {
    const reader = resp.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '', full = '';
    function handleLine(line) {
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      try {
        const j = JSON.parse(data);
        let piece = '';
        if (protocol === 'anthropic') {
          if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') {
            piece = j.delta.text || '';
          }
        } else {
          const delta = j.choices && j.choices[0] && j.choices[0].delta;
          piece = (delta && delta.content) || '';
        }
        if (piece) {
          full += piece;
          if (onDelta) onDelta(piece);
        }
      } catch (e) { /* 忽略无法解析的行 */ }
    }
    async function pump() {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let idx;
        while ((idx = buffer.indexOf('\n')) >= 0) {
          handleLine(buffer.slice(0, idx).trim());
          buffer = buffer.slice(idx + 1);
        }
      }
      if (buffer.trim()) handleLine(buffer.trim());
      return full;
    }
    return pump();
  }

  function effectiveTimeout(profile) {
    const s = (global.AppSettings && global.AppSettings.get()) || {};
    const sec = (s.llmTimeout != null && +s.llmTimeout > 0) ? +s.llmTimeout : 60;
    const cfg = getConfig(profile);
    const r = inferReasoning({ model: cfg.model, reasoning: cfg.reasoning, protocol: cfg.protocol });
    if (r.params || cfg.reasoning !== 'off') return Math.max(sec, 90) * 1000;
    if (cfg.cotGuide !== 'off') return (sec + 10) * 1000;
    return sec * 1000;
  }

  async function postChatImpl(body, opts, timeoutMs) {
    const cfg = getConfig(opts.profile);
    if (!cfg.baseUrl || !cfg.apiKey) throw new Error('未配置 API：请在右上角「设置 → 服务商与模型」填写 API Key');
    if (!cfg.model) throw new Error('未配置模型名称');
    const inner = new AbortController();
    const onOuterAbort = () => inner.abort();
    if (opts.signal) {
      if (opts.signal.aborted) inner.abort();
      else opts.signal.addEventListener('abort', onOuterAbort, { once: true });
    }
    const timer = setTimeout(() => inner.abort(), timeoutMs);
    let resp;
    try {
      resp = await fetch(endpointFor(cfg.baseUrl, cfg.protocol), {
        method: 'POST',
        headers: authHeaders(cfg.apiKey, cfg.protocol),
        body: JSON.stringify(body),
        signal: inner.signal,
      });
    } catch (e) {
      if (e.name === 'AbortError') {
        if (opts.signal && opts.signal.aborted) throw e;
        throw new Error('请求超时（' + Math.round(timeoutMs / 1000) + ' 秒），请检查网络或稍后重试');
      }
      throw new Error('网络请求失败：' + (e.message || e));
    } finally {
      clearTimeout(timer);
      if (opts.signal) opts.signal.removeEventListener('abort', onOuterAbort);
    }
    if (!resp.ok) {
      let detail = '';
      try {
        const j = await resp.json();
        detail = (j.error && (j.error.message || j.error.code)) || JSON.stringify(j).slice(0, 300);
      } catch (e) {
        detail = (await resp.text().catch(() => '')).slice(0, 300);
      }
      throw new Error('API 返回错误 ' + resp.status + '：' + detail);
    }
    return resp;
  }

  async function postChat(body, opts) {
    const cfg = getConfig(opts.profile);
    const t0 = Date.now();
    const timeoutMs = opts.timeout != null ? opts.timeout : effectiveTimeout(opts.profile);
    try {
      const resp = await postChatImpl(body, opts, timeoutMs);
      const L = global.Logger;
      if (L) L.info('llm', 'chat_ok', { ms: Date.now() - t0, profile: opts.profile, provider: cfg.provider, protocol: cfg.protocol, model: cfg.model, stream: !!body.stream, tools: !!(body.tools && body.tools.length) });
      return resp;
    } catch (e) {
      const cancelled = !!(opts.signal && opts.signal.aborted && e.name === 'AbortError');
      const L = global.Logger;
      if (L && !cancelled) {
        L.warn('llm', 'chat_error', { ms: Date.now() - t0, profile: opts.profile, provider: cfg.provider, protocol: cfg.protocol, model: cfg.model, stream: !!body.stream, err: (e && e.message) || String(e) });
      }
      throw e;
    }
  }

  function baseBody(messages, opts) {
    const cfg = getConfig(opts.profile);
    if (cfg.protocol === 'anthropic') {
      return toAnthropicBody(messages, opts, cfg);
    }
    const body = {
      model: cfg.model,
      messages,
      stream: !!opts.stream,
    };
    const r = inferReasoning({ model: cfg.model, reasoning: cfg.reasoning, protocol: cfg.protocol });
    if (r.params) Object.assign(body, r.params);
    if (!r.omitTemp) body.temperature = opts.temperature != null ? opts.temperature : 0.8;
    body[r.tokenKey] = Math.max(opts.maxTokens || 1024, r.tokenFloor || 0);
    return body;
  }

  async function request(messages, opts) {
    opts = opts || {};
    const cfg = getConfig(opts.profile);
    const body = baseBody(messages, opts);
    if (cfg.protocol !== 'anthropic') {
      if (opts.tools) body.tools = opts.tools;
      if (opts.toolChoice != null) body.tool_choice = opts.toolChoice;
    }
    const resp = await postChat(body, opts);
    if (!opts.stream) {
      const j = await resp.json();
      if (cfg.protocol === 'anthropic') return parseAnthropicResponse(j).content;
      const msg = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message : {};
      return typeof msg.content === 'string' ? msg.content : '';
    }
    return parseSSE(resp, opts.onDelta, cfg.protocol);
  }

  function parseArgs(s) {
    if (!s) return {};
    try { return JSON.parse(s); } catch (e) { /* fallthrough */ }
    const j = extractJSON(s);
    return j || {};
  }

  async function requestFull(messages, opts) {
    opts = opts || {};
    const cfg = getConfig(opts.profile);
    const body = baseBody(messages, Object.assign({}, opts, { stream: false }));
    body.stream = false;
    if (cfg.protocol !== 'anthropic') {
      if (opts.tools) body.tools = opts.tools;
      if (opts.toolChoice != null) body.tool_choice = opts.toolChoice;
    }
    const resp = await postChat(body, opts);
    const j = await resp.json();
    if (cfg.protocol === 'anthropic') return parseAnthropicResponse(j);
    const msg = j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message : {};
    const content = typeof msg.content === 'string' ? msg.content : (msg.content ? String(msg.content) : '');
    const toolCalls = [];
    if (Array.isArray(msg.tool_calls)) {
      for (const tc of msg.tool_calls) {
        if (!tc.function || !tc.function.name) continue;
        toolCalls.push({
          id: tc.id || '',
          name: tc.function.name,
          args: parseArgs(tc.function.arguments),
        });
      }
    }
    return { content, toolCalls, raw: j };
  }

  function extractJSON(text) {
    if (!text) return null;
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    const cand = fence ? fence[1] : text;
    const start = cand.indexOf('{');
    if (start < 0) return null;
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < cand.length; i++) {
      const ch = cand[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { inStr = true; continue; }
      if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          try { return JSON.parse(cand.slice(start, i + 1)); } catch (e) { return null; }
        }
      }
    }
    return null;
  }

  async function testConnection(profile) {
    const r = await request(
      [{ role: 'user', content: '请只回复四个字：连接成功' }],
      { stream: false, maxTokens: 32, temperature: 0, profile }
    );
    return (r || '').trim();
  }

  global.LLMClient = {
    PROVIDERS,
    GROUP_LABELS,
    findProviderPreset,
    getConfig,
    fcEnabled,
    detectModelCapabilities,
    probeProvider,
    toAnthropicBody,
    parseAnthropicResponse,
    parseModelsList,
    request,
    requestFull,
    extractJSON,
    testConnection,
    inferReasoning,
    effectiveTimeout,
    COT_LEVELS,
    COT_SPEC,
    COT_STEPS,
    buildCoTGuide,
  };
})(typeof window !== 'undefined' ? window : globalThis);
