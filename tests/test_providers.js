/* 服务商预设、自动模型探测、思考能力识别与 Anthropic 协议单元测试（Node）
 * 运行：node tests/test_providers.js
 */
'use strict';

const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; },
};
global.AppSettings = {
  get: () => mockSettings,
};
let mockSettings = { providers: {}, llm: { human: {}, red: {}, black: {} } };

require('../js/llm.js');
const LLM = globalThis.LLMClient;

let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  PASS ' + name); }
  else { fail++; console.log('  FAIL ' + name + (extra !== undefined ? ' -> ' + extra : '')); }
}

(async () => {
  console.log('== 服务商预设完整性 ==');
  check('预设数量 >= 22', LLM.PROVIDERS.length >= 22, LLM.PROVIDERS.length);
  const ids = new Set(LLM.PROVIDERS.map(p => p.id));
  check('预设 ID 唯一无重复', ids.size === LLM.PROVIDERS.length);
  const mustHave = [
    'opencode-go', 'opencode-go-anthropic', 'deepseek',
    'openai', 'anthropic', 'gemini', 'xai', 'mistral', 'groq',
    'qwen', 'glm', 'kimi', 'ark', 'minimax', 'stepfun', 'mimo', 'hunyuan', 'spark', 'qianfan',
    'openrouter', 'siliconflow', 'together', 'fireworks', 'deepinfra', '302ai', 'dmxapi', 'oneapi', 'custom',
  ];
  const missing = mustHave.filter(id => !ids.has(id));
  check('包含全部主流官方与中转大站预设', missing.length === 0, missing.join(','));
  check('OpenCode Go 地址与协议正确',
    LLM.findProviderPreset('opencode-go').baseUrl === 'https://opencode.ai/zen/go/v1' &&
    LLM.findProviderPreset('opencode-go-anthropic').protocol === 'anthropic');

  console.log('== detectModelCapabilities 思考能力自动识别 ==');
  let c = LLM.detectModelCapabilities('gpt-4o-mini');
  check('标准模型 gpt-4o-mini = none', c.reasoningType === 'none' && c.reasoningLevels.length === 1);
  c = LLM.detectModelCapabilities('gpt-5');
  check('gpt-5 支持 xhigh', c.reasoningType === 'effort' && c.reasoningLevels.includes('xhigh'), JSON.stringify(c.reasoningLevels));
  c = LLM.detectModelCapabilities('o3-mini');
  check('o3-mini 支持 effort 且含 xhigh', c.reasoningType === 'effort' && c.reasoningLevels.includes('xhigh'));
  c = LLM.detectModelCapabilities('claude-opus-4-20250514');
  check('claude-opus-4 支持 effort 且含 xhigh', c.reasoningType === 'effort' && c.reasoningLevels.includes('xhigh'));
  c = LLM.detectModelCapabilities('claude-sonnet-4-20250514');
  check('claude-sonnet-4 支持 effort', c.reasoningType === 'effort' && c.reasoningLevels.includes('high'));
  c = LLM.detectModelCapabilities('gemini-2.5-flash');
  check('gemini-2.5-flash 支持 effort', c.reasoningType === 'effort');
  c = LLM.detectModelCapabilities('qwen3-235b-a22b');
  check('qwen3 支持 toggle', c.reasoningType === 'toggle' && c.reasoningLevels.includes('on'));
  c = LLM.detectModelCapabilities('glm-5');
  check('glm-5 支持 toggle', c.reasoningType === 'toggle');
  c = LLM.detectModelCapabilities('deepseek-reasoner');
  check('deepseek-reasoner = always 且不支持 FC', c.reasoningType === 'always' && c.supportsFc === false);
  c = LLM.detectModelCapabilities('custom-gateway-model', { supported_parameters: ['tools', 'reasoning'] });
  check('OpenRouter supported_parameters 含 reasoning 自动升格为 effort', c.reasoningType === 'effort' && c.supportsFc === true);

  console.log('== 服务商账号池继承与槽位覆写 ==');
  mockSettings = {
    providers: {
      'opencode-go': { id: 'opencode-go', baseUrl: 'https://opencode.ai/zen/go/v1', apiKey: 'pool-key', protocol: 'openai' },
    },
    llm: {
      human: { provider: 'opencode-go', baseUrl: '', apiKey: '', model: 'deepseek-v4-flash', useFc: true },
      red: { provider: 'opencode-go', baseUrl: 'https://override.example/v1', apiKey: 'slot-key', model: 'glm-5', useFc: true },
      black: { provider: 'anthropic', baseUrl: '', apiKey: '', model: 'claude-sonnet-4-20250514', useFc: true },
    },
  };
  const cfgH = LLM.getConfig('human');
  const cfgR = LLM.getConfig('red');
  const cfgB = LLM.getConfig('black');
  check('槽位留空时自动继承服务商池 Key 与 Base URL', cfgH.apiKey === 'pool-key' && cfgH.baseUrl === 'https://opencode.ai/zen/go/v1');
  check('槽位覆写优先于服务商池', cfgR.apiKey === 'slot-key' && cfgR.baseUrl === 'https://override.example/v1');
  check('预设协议自动带出 (anthropic)', cfgB.protocol === 'anthropic' && cfgB.baseUrl === 'https://api.anthropic.com/v1');

  console.log('== probeProvider 自动探测（实时 / 过滤 / 401 / 降级） ==');
  const origFetch = global.fetch;
  try {
    let seenUrl = '', seenHeaders = null;
    global.fetch = async (url, opts) => {
      seenUrl = url;
      seenHeaders = opts.headers;
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { id: 'text-embedding-3-small' },
            { id: 'whisper-1' },
            { id: 'gpt-4o-mini' },
            { id: 'o3-mini' },
            { id: 'my-router-think', supported_parameters: ['reasoning', 'tools'] },
          ],
        }),
      };
    };
    const p1 = await LLM.probeProvider({ provider: 'openai', apiKey: 'sk-test' });
    check('OpenAI /models 探测成功且附带 Bearer', seenUrl === 'https://api.openai.com/v1/models' && seenHeaders.Authorization === 'Bearer sk-test');
    check('自动过滤 embedding/whisper 非聊天模型',
      p1.source === 'live' && p1.models.length === 3 && !p1.models.some(m => /embedding|whisper/.test(m.id)),
      JSON.stringify(p1.models.map(m => m.id)));
    check('思考模型自动排在普通模型前面', p1.models[0].reasoningType !== 'none');

    global.fetch = async (url, opts) => {
      seenUrl = url; seenHeaders = opts.headers;
      return { ok: true, status: 200, json: async () => ({ data: [{ id: 'claude-sonnet-4-20250514' }] }) };
    };
    const p2 = await LLM.probeProvider({ provider: 'anthropic', apiKey: 'sk-ant-test' });
    check('Anthropic 探测携带 x-api-key 与浏览器直连头',
      seenUrl === 'https://api.anthropic.com/v1/models' &&
      seenHeaders['x-api-key'] === 'sk-ant-test' &&
      seenHeaders['anthropic-dangerous-direct-browser-access'] === 'true' &&
      p2.models.length === 1);

    global.fetch = async () => ({ ok: false, status: 401 });
    let err401 = '';
    try { await LLM.probeProvider({ provider: 'openai', apiKey: 'bad' }); } catch (e) { err401 = e.message; }
    check('401 明确抛出 Key 验证失败', /401/.test(err401), err401);

    global.fetch = async () => { throw new TypeError('Failed to fetch (CORS)'); };
    const p3 = await LLM.probeProvider({ provider: 'deepseek', apiKey: 'sk-ds' });
    check('CORS 阻断时优雅回退内置精选模型列表', p3.ok && p3.source === 'fallback' && p3.models.length >= 2);
  } finally {
    global.fetch = origFetch;
  }

  console.log('== Anthropic 协议转换、thinking 与 tool_use ==');
  const aBody = LLM.toAnthropicBody(
    [{ role: 'system', content: '你是象棋高手' }, { role: 'user', content: '走一步' }],
    {
      maxTokens: 1024,
      temperature: 0.7,
      tools: [{ type: 'function', function: { name: 'play_move', description: '落子', parameters: { type: 'object', properties: { move: { type: 'string' } } } } }],
      toolChoice: 'required',
    },
    { model: 'claude-opus-4-20250514', reasoning: 'xhigh', protocol: 'anthropic' }
  );
  check('system 提升为顶级字段', aBody.system === '你是象棋高手' && aBody.messages.length === 1);
  check('tools 转换为 input_schema 且 tool_choice=any', aBody.tools[0].input_schema.type === 'object' && aBody.tool_choice.type === 'any');
  check('Anthropic xhigh 下发 budget_tokens=20480 并省略 temperature',
    aBody.thinking && aBody.thinking.budget_tokens === 20480 && !('temperature' in aBody) && aBody.max_tokens >= 22528,
    JSON.stringify(aBody));

  const parsedA = LLM.parseAnthropicResponse({
    content: [
      { type: 'thinking', thinking: 'internal' },
      { type: 'text', text: '炮二平五！' },
      { type: 'tool_use', id: 'tu_1', name: 'play_move', input: { move: 'h7e7' } },
    ],
  });
  check('parseAnthropicResponse 正确提取正文与 toolCalls',
    parsedA.content === '炮二平五！' && parsedA.toolCalls.length === 1 && parsedA.toolCalls[0].args.move === 'h7e7');

  // Anthropic SSE 流式解析
  mockSettings = {
    providers: { anthropic: { id: 'anthropic', baseUrl: 'https://api.anthropic.com/v1', apiKey: 'sk-ant', protocol: 'anthropic' } },
    llm: { human: { provider: 'anthropic', model: 'claude-sonnet-4-20250514', useFc: true, reasoning: 'off' }, red: {}, black: {} },
  };
  global.fetch = async (url) => {
    check('Anthropic 请求命中 /messages 端点', url === 'https://api.anthropic.com/v1/messages', url);
    const enc = new TextEncoder();
    const sse = 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"你"}}\n\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"好"}}\n\n';
    let sent = false;
    return {
      ok: true,
      body: { getReader: () => ({ read: async () => sent ? { done: true } : (sent = true, { done: false, value: enc.encode(sse) }) }) },
    };
  };
  let streamed = '';
  const fullText = await LLM.request([{ role: 'user', content: 'hi' }], { stream: true, profile: 'human', onDelta: d => { streamed += d; } });
  check('Anthropic SSE 流式解析正确', fullText === '你好' && streamed === '你好', fullText);
  global.fetch = origFetch;

  console.log(`\n结果：${pass} 通过，${fail} 失败`);
  process.exit(fail > 0 ? 1 : 0);
})();
