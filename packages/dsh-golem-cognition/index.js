// 戈莱姆认知策略（host 半边）：
//   感知 → 注意力/解析 → 快评估 → 路由（沉默 / 快答 / 澄清 / 深度）→ 输出
//   · 快策略带少量检索；不达标时先快答，再询问是否深入（可配置）
//   · 深度策略：目标拆解 / 多方案 / 一步反事实 / 代价收益 / 冲突取舍，输出计划与回复
//   · 记忆 / 经验 / 瞬时状态 / 轮次记录全部落盘，供反思器官读取与写入
//
// 边界：认知只读经验；经验由反思（或面板手动）写入。行动器官未就绪时，计划里的 action 步骤只记录不执行。

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createStore } from './store.js'
import { createMuse } from './muse.js'

const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-cognition')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const TIMEOUT_MS = 60_000

const DEFAULT_CONFIG = {
  persona: '你是戈莱姆，住在主人电脑里的类人智能体。你通过桌宠说话：回复要短、口语化，通常一两句，不列点、不说教、不提自己是 AI。',
  memoryRounds: 10,
  provider: '',
  model: '',
  temperature: 0.8,
  speak: true,
  routeThreshold: 0.7,
  deepEnabled: true,
  deepBudgetMs: 20000,
  offerDeep: true,
  respondToSystem: false,
  retrievalTopK: 4,
  memoryTtlDays: 90,
  experienceTtlDays: 180,
  stable: {
    name: '',
    style: '短句、口语，一两句',
    taboos: [],
    priorities: { safety: 1, accuracy: 1, speed: 0.6, cost: 0.3 },
  },
  modelMode: 'auto',
  quickProvider: '',
  quickModel: '',
  deepProvider: '',
  deepModel: '',
  smartSwitch: true,
  museEnabled: true,
  museVoice: true,
  museDailyMax: 4,
  museCooldownMs: 3600000,
  museMinIdleMs: 600000,
  museProbability: 0.25,
  museQuiet: true,
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']
const pad = (n) => String(n).padStart(2, '0')
const messageOf = (error) => (error instanceof Error ? error.message : String(error))

const KNOWN_AUTH_ENV = {
  'deepseek-official': 'DEEPSEEK_API_KEY',
  'deepseek-account': 'DEEPSEEK_API_KEY',
  'baomiao-oneapi': 'AI_MANAGER_DSH_BAOMIAO_ONEAPI',
}

function timeLine(date = new Date()) {
  return `当前时间：${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())} 星期${WEEKDAYS[date.getDay()]}`
}

const clamp = (n) => Math.max(0, Math.min(1, n))
const cleanReply = (value) => String(value ?? '')
  .replace(/<tool_call>[\s\S]*?<\/tool_call>/gi, '')
  .replace(/<tool_call>[\s\S]*$/gi, '')
  .trim()

export const name = 'golem-cognition'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const warn = (m) => { try { ctx.logger.warn(m) } catch { console.warn(m) } }

  let config = { ...DEFAULT_CONFIG }
  let loadedConfig = false
  let webServer = null
  let abort = null
  let runSeq = 0
  let pendingDeep = null
  let pendingActionConfirm = null
  let pendingHearingConfirm = null
  let lastUser = null
  let catalogCache = null
  const feedbackLog = []

  const store = createStore(DATA_DIR, { info, warn })

  // 「脑即人」：记忆属于认知器官，通过 golem.memory 暴露给反思；换脑时记忆随旧脑留在旧目录。
  const memoryService = {
    interfaceVersion: 'golem.memory/1',
    async search(query, options = {}) { await loadConfig(); return store.retrieve(query, options) },
    async list(filter = {}) {
      await loadConfig()
      let items = store.data.memory.items
      if (filter.tier) items = items.filter((item) => item.tier === filter.tier)
      if (filter.kind) items = items.filter((item) => item.kind === filter.kind)
      return items.slice()
    },
    async add(item) { await loadConfig(); return store.addMemory(item ?? {}) },
    async remove(id) { await loadConfig(); return store.removeMemory(id) },
    async experienceList() { await loadConfig(); return store.data.experience.items.slice() },
    async experienceAdd(item) { await loadConfig(); return store.addExperience(item ?? {}) },
    async experienceReinforce(id, confidence) { await loadConfig(); return store.reinforceExperience(id, confidence) },
    async experienceSearch(query, topK = 3) { await loadConfig(); return store.retrieveExperience(query, topK) },
    async stateGet() { await loadConfig(); return { ...store.data.state } },
    async stateSet(patch) { await loadConfig(); return store.setState(patch ?? {}) },
    async exportAll() {
      await loadConfig()
      return {
        version: 1,
        exportedAt: Date.now(),
        memory: store.data.memory.items.slice(),
        experience: store.data.experience.items.slice(),
        hotwords: store.data.hotwords,
        state: { ...store.data.state },
      }
    },
    async importAll(data) {
      await loadConfig()
      if (!data || typeof data !== 'object') throw new Error('导入数据无效')
      if (Array.isArray(data.memory)) store.data.memory.items = data.memory
      if (Array.isArray(data.experience)) store.data.experience.items = data.experience
      if (data.hotwords && Array.isArray(data.hotwords.words)) {
        store.data.hotwords = {
          version: String(data.hotwords.version || ''),
          source: String(data.hotwords.source || 'import'),
          updatedAt: Number(data.hotwords.updatedAt) || Date.now(),
          words: data.hotwords.words,
        }
      }
      if (data.state && typeof data.state === 'object') store.data.state = { ...store.data.state, ...data.state }
      await store.save()
      return { memory: store.data.memory.items.length, experience: store.data.experience.items.length, hotwords: store.data.hotwords.words.length }
    },
  }

  const cognitionService = {
    slot: 'cognition',
    id: 'dsh-golem-cognition',
    interfaceVersion: 'golem.cognition/1',
    capabilities: () => ({
      routes: ['quick', 'clarify', 'deep'],
      memory: true,
      experience: true,
      state: true,
      muse: true,
      tools: false,
      streaming: true,
    }),
    status: () => ({
      ok: true,
      busy: !!abort,
      model: currentModel(),
      memory: store.data.memory.items.length,
      experience: store.data.experience.items.length,
    }),
  }

  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register(cognitionService)
    if (!registered.ok) {
      warn(`[golem-cognition] 未接入认知槽：${registered.error}`)
      return
    }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('cognition', cognitionService.id))
  }
  tryRegisterOrgan()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))

  try {
    ctx.provide('golem.cognition', cognitionService)
    ctx.provide('golem.memory', memoryService)
  } catch (error) {
    warn(`[golem-cognition] 服务注册失败：${messageOf(error)}`)
  }


  async function providerCatalog(refresh = false) {
    const now = Date.now()
    if (!refresh && catalogCache && now - catalogCache.at < 300_000) return catalogCache.data
    const llm = ctx.get('llm')
    if (!llm) throw new Error('LLM 服务不可用')
    let registered = []
    try { registered = llm.listProviders() } catch { registered = [] }
    let configurable = []
    try { configurable = llm.listConfigurableProviders?.() ?? [] } catch { configurable = [] }
    const byProvider = new Map(configurable.map((entry) => [entry.provider, entry]))
    const credentials = ctx.get('credentials')
    const providers = []
    for (const item of registered) {
      const entry = { id: item.id, name: item.name || item.id, models: [], authEnv: null, auth: null }
      const declared = byProvider.get(item.id)
      const env = declared?.nativeAuth?.env?.[0] ?? KNOWN_AUTH_ENV[item.id] ?? null
      entry.authEnv = env
      if (env && credentials) {
        try {
          const desc = await credentials.describe(env)
          entry.auth = { env, configured: !!desc?.configured, masked: desc?.masked ?? null, writable: !!desc?.writable }
        } catch { entry.auth = { env, configured: false, masked: null, writable: true } }
      }
      try {
        const models = await llm.listModels(item.id)
        entry.models = models.map((model) => ({ id: model.id, name: model.name || model.id, description: model.description || '' }))
      } catch (error) {
        entry.error = messageOf(error)
      }
      providers.push(entry)
    }
    const data = { providers }
    catalogCache = { at: now, data }
    return data
  }

  const metrics = {
    turns: 0,
    routes: { quick: 0, clarify: 0, deep: 0, action: 0, silence: 0, context: 0 },
    deepOffers: 0,
    totalLatencyMs: 0,
    retrievalHits: 0,
    lastTurn: null,
  }

  const EMOTION_LABELS = ['开心', '平静', '好奇', '焦虑', '难过', '生气', '疲惫', '害羞', '撒娇']
  const EMOTION_VALENCE = { 开心: 1, 平静: 0, 好奇: 0.3, 焦虑: -0.5, 难过: -0.7, 生气: -0.6, 疲惫: -0.2, 害羞: 0.2, 撒娇: 0.5 }
  const EMOTION_AROUSAL = { 开心: 0.7, 平静: 0.3, 好奇: 0.6, 焦虑: 0.8, 难过: 0.4, 生气: 0.8, 疲惫: 0.2, 害羞: 0.5, 撒娇: 0.6 }

  function emotionOf() {
    const value = store.data.state.emotion
    return value && typeof value === 'object' ? value : { label: '平静', intensity: 0.3, valence: 0, arousal: 0.3, cause: '', updatedAt: 0 }
  }

  function decayEmotion() {
    const emotion = emotionOf()
    const age = Date.now() - (Number(emotion.updatedAt) || Date.now())
    const halfLife = 45 * 60 * 1000
    let intensity = (Number(emotion.intensity) || 0.3) * Math.pow(0.5, age / halfLife)
    if (intensity < 0.15) {
      return { label: '平静', intensity: 0.3, valence: 0, arousal: 0.3, cause: '', updatedAt: Date.now() }
    }
    return { ...emotion, intensity }
  }

  function nudgeEmotion(label, delta, cause) {
    if (!EMOTION_LABELS.includes(label)) return
    const base = decayEmotion()
    const intensity = clamp((Number(base.intensity) || 0.3) + delta)
    const next = {
      label,
      intensity,
      valence: EMOTION_VALENCE[label] ?? base.valence ?? 0,
      arousal: EMOTION_AROUSAL[label] ?? base.arousal ?? 0.3,
      cause: cause || base.cause || '',
      updatedAt: Date.now(),
    }
    store.setState({ emotion: next })
  }

  function appraiseEmotion(text) {
    const value = String(text || '')
    if (/抱抱|撒娇|可爱|乖|亲亲|摸摸/.test(value)) return nudgeEmotion('撒娇', 0.22, '你刚才很亲昵')
    if (/谢谢|谢啦|喜欢你|真棒|厉害|好乖/.test(value)) return nudgeEmotion('开心', 0.2, '被你夸了')
    if (/不对|错了|搞错|生气|烦死|闭嘴/.test(value)) return nudgeEmotion('焦虑', 0.2, '感觉你不太满意')
    if (/难过|伤心|想哭|累了|好累/.test(value)) return nudgeEmotion('难过', 0.15, '你听起来不太好')
    if (/晚安|睡觉|困了|几点了/.test(value)) return nudgeEmotion('疲惫', 0.1, '时间不早了')
    if (/[?？]$|吗$|为什么|怎么/.test(value)) return nudgeEmotion('好奇', 0.08, '你在问问题')
    return null
  }

  const loadConfig = async () => {
    if (loadedConfig) return
    loadedConfig = true
    try {
      const parsed = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
      config = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
    } catch { /* 默认值 */ }
    await store.load()
    store.sweep()
  }

  const saveConfig = async (patch) => {
    await loadConfig()
    const allowed = new Set(Object.keys(DEFAULT_CONFIG))
    for (const [key, value] of Object.entries(patch ?? {})) {
      if (allowed.has(key) && value !== undefined) config[key] = value
    }
    // 保留天数是一组“全局默认”：改了就把未单独指定的条目一起更新，滑杆才看得见效果
    if (patch && patch.memoryTtlDays !== undefined) {
      for (const item of store.data.memory.items) item.ttlDays = Number(config.memoryTtlDays) || 90
    }
    if (patch && patch.experienceTtlDays !== undefined) {
      for (const item of store.data.experience.items) item.ttlDays = Number(config.experienceTtlDays) || 180
    }
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8')
    await store.save()
    return config
  }

  const currentModel = () => {
    try {
      const selection = ctx.get('agentDefaultModel')?.currentSelection?.()
      return selection?.provider && selection?.model ? selection : null
    } catch { return null }
  }

  const candidates = (kind = 'quick') => {
    const out = []
    const push = (provider, model) => {
      if (!provider || !model) return
      if (out.some((c) => c.provider === provider && c.model === model)) return
      out.push({ provider, model })
    }
    const current = currentModel()
    if (config.modelMode === 'fixed') {
      push(String(config.provider ?? '').trim(), String(config.model ?? '').trim())
      if (current) push(current.provider, current.model)
      return out
    }
    const quick = { provider: String(config.quickProvider ?? '').trim(), model: String(config.quickModel ?? '').trim() }
    const deep = { provider: String(config.deepProvider ?? '').trim(), model: String(config.deepModel ?? '').trim() }
    const primary = kind === 'deep' ? deep : quick
    const secondary = kind === 'deep' ? quick : deep
    push(primary.provider, primary.model)
    if (current) push(current.provider, current.model)
    push(secondary.provider, secondary.model)
    push(String(config.provider ?? '').trim(), String(config.model ?? '').trim())
    return out
  }

  async function streamOnce(llm, candidate, system, userText, signal) {
    const messages = [{ role: 'user', content: [{ type: 'text', text: userText }], source: { kind: 'user' } }]
    let text = ''
    let finish = null
    for await (const chunk of llm.stream({
      provider: candidate.provider,
      model: candidate.model,
      messages,
      system,
      temperature: typeof config.temperature === 'number' ? config.temperature : 0.8,
      signal,
      sessionId: 'golem-cognition',
    })) {
      if (!chunk || typeof chunk !== 'object') continue
      if (chunk.type === 'text-delta') text += String(chunk.text ?? '')
      else if (chunk.type === 'finish') finish = chunk.reason
    }
    if (finish?.kind === 'error') throw new Error(finish.failure?.message ?? finish.failure?.code ?? '生成失败')
    if (finish?.kind === 'aborted') {
      const error = new Error('生成已取消')
      error.name = 'AbortError'
      throw error
    }
    return text.trim()
  }

  async function generate(system, userText, { budgetMs = TIMEOUT_MS, kind = 'quick' } = {}) {
    const list = candidates(kind)
    if (list.length === 0) throw new Error('没有可用模型：请在 DSH 里选一个当前对话模型')
    const llm = ctx.get('llm')
    if (!llm || typeof llm.stream !== 'function') throw new Error('LLM 服务不可用')
    let lastError = null
    for (const candidate of list) {
      const controller = new AbortController()
      abort = controller
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(budgetMs)])
      try {
        const text = await streamOnce(llm, candidate, system, userText, signal)
        if (!text) throw new Error('模型没有返回文本')
        if (abort === controller) abort = null
        return { text, model: `${candidate.provider}/${candidate.model}` }
      } catch (error) {
        if (abort === controller) abort = null
        lastError = error
        if (error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error
        warn(`[golem-cognition] ${candidate.provider}/${candidate.model} 失败：${messageOf(error)}`)
      }
    }
    throw lastError ?? new Error('生成失败')
  }

  // ── 注意力 / 解析 / 快评估 ──────────────────────────────────────────────
  function appraise(text, source) {
    if (source === 'vision') {
      return { route: 'context', score: 0, deepCandidate: false, reasons: ['vision'] }
    }
    if (source === 'system' && config.respondToSystem !== true) {
      return { route: 'context', score: 0, deepCandidate: false, reasons: ['system-audio'] }
    }
    const now = Date.now()
    if (lastUser && lastUser.text === text && now - lastUser.at < 2500) {
      return { route: 'silence', score: 0, deepCandidate: false, reasons: ['duplicate'] }
    }
    const reasons = []
    const deepPattern = /(先|然后|步骤|计划|规划|方案|比较|权衡|分析一下|帮我安排|怎么做|为什么|原因)/
    const ambiguous = /^(那个|这个|它|他|她|刚才|然后呢)/.test(text) || (text.length <= 3 && /[它他她这那]/.test(text))
    const safety = /(转账|付款|密码|隐私|删除|银行|借钱|验证码)/.test(text)
    let score = 0.82
    if (deepPattern.test(text)) { score -= 0.28; reasons.push('multi-step') }
    if (text.length > 60) { score -= 0.1; reasons.push('long') }
    if (ambiguous) { score -= 0.22; reasons.push('ambiguous') }
    if (safety) { score -= 0.45; reasons.push('safety') }
    if (/^(你好|在吗|早上好|晚上好|晚安|谢谢)/.test(text)) { score += 0.1; reasons.push('greeting') }
    score = clamp(score)
    const deepCandidate = safety || deepPattern.test(text) || score < (Number(config.routeThreshold) || 0.7)
    return { route: ambiguous && !safety ? 'clarify' : 'quick', score, deepCandidate, reasons }
  }

  const affirmative = (text) => /^(好|要|嗯|可以|行|深入|规划|想想|继续|详细)/.test(text)
  const negative = (text) => /^(不用|算了|不必|别|停)/.test(text)

  // 从陈述句里抽取“关于用户自己”的稳定信息；问句不抽（避免把“我喜欢喝什么？”当偏好）。
  function extractMemories(text) {
    const raw = String(text ?? '').trim()
    if (!raw) return []
    const clean = raw.replace(/[。！!，,]+$/g, '').trim()
    const out = []
    const remembered = /^记住[：:，,\s]*(.+)$/.exec(clean)
    if (remembered) {
      out.push({ kind: 'fact', text: remembered[1].trim(), tier: 'fixed', confidence: 0.9, tags: ['记住'] })
      return out
    }
    const isQuestion = /[?？]$/.test(raw) || /(吗|什么|哪个|哪里|多少|几点|怎么|为什么|是不是)/.test(raw)
    if (isQuestion) return out
    let m
    if ((m = /^我(?:很|超|最|特别|只)?喜欢(.+)$/.exec(clean))) {
      out.push({ kind: 'preference', text: '喜欢' + m[1].trim(), tier: 'fixed', confidence: 0.85, tags: ['喜欢'] })
    } else if ((m = /^我(?:不太|不)?喜欢(.+)$/.exec(clean))) {
      out.push({ kind: 'preference', text: '不喜欢' + m[1].trim(), tier: 'fixed', confidence: 0.85, tags: ['不喜欢'] })
    } else if ((m = /^我(?:很|超|最|特别)?讨厌(.+)$/.exec(clean))) {
      out.push({ kind: 'preference', text: '讨厌' + m[1].trim(), tier: 'fixed', confidence: 0.85, tags: ['讨厌'] })
    } else if ((m = /^我叫(.+)$/.exec(clean))) {
      out.push({ kind: 'fact', text: '名字：' + m[1].trim(), tier: 'fixed', confidence: 0.9, tags: ['名字'] })
    } else if ((m = /^我住在(.+)$/.exec(clean))) {
      out.push({ kind: 'fact', text: '住在：' + m[1].trim(), tier: 'fixed', confidence: 0.9, tags: ['住址'] })
    } else if ((m = /^我的(.+?)是(.+)$/.exec(clean))) {
      out.push({ kind: 'fact', text: `${m[1].trim()}：${m[2].trim()}`, tier: 'fixed', confidence: 0.85, tags: ['用户事实'] })
    }
    return out
  }

  function rememberFromUserTurn(text, source) {
    if (source === 'system') return []
    const extracted = extractMemories(text)
    const stored = []
    for (const item of extracted) {
      try {
        const saved = store.addMemory({ ...item, source: 'user' })
        stored.push(saved)
        info(`[golem-cognition] 记下：${saved.text}`)
      } catch (error) {
        warn(`[golem-cognition] 记录失败：${messageOf(error)}`)
      }
    }
    return stored
  }

  const SITE_ALIASES = {
    哔哩哔哩: 'https://www.bilibili.com',
    b站: 'https://www.bilibili.com',
    bilibili: 'https://www.bilibili.com',
    百度: 'https://www.baidu.com',
    知乎: 'https://www.zhihu.com',
    微博: 'https://weibo.com',
    github: 'https://github.com',
    youtube: 'https://www.youtube.com',
    deepseek: 'https://www.deepseek.com',
    淘宝: 'https://www.taobao.com',
    京东: 'https://www.jd.com',
    网易云音乐: 'https://music.163.com',
    抖音: 'https://www.douyin.com',
    小红书: 'https://www.xiaohongshu.com',
  }

  function cleanActionTarget(raw) {
    let value = String(raw || '').split(/[。！？!?；;]/)[0].trim()
    value = value.replace(/^(帮我|麻烦|请|给我|把|那个|一下)+/g, '').trim()
    value = value.replace(/[，,。.!！？?]+$/g, '').trim()
    value = value.replace(/(的网站|的网页|网站|网页|官网|首页|主页)$/g, '').trim()
    return value
  }

  function parseActionIntent(text) {
    const value = String(text || '').trim()
    if (!value) return null
    if (/^(截图|截个屏|截屏)$/.test(value)) return { tool: 'screenshot', args: {} }
    let match = /^(?:帮我)?(?:记一下|记下|写下来)[：:，,\s]*(.+)$/.exec(value)
    if (match) return { tool: 'write_note', args: { text: match[1].trim() } }
    match = /^(?:帮我)?提醒我(.+)$/.exec(value)
    if (match) {
      const body = match[1].trim()
      const time = /(\d+)\s*(秒|分钟|分|小时)/.exec(body)
      let minutes = 5
      if (time) {
        const n = Number(time[1])
        minutes = time[2] === '小时' ? n * 60 : time[2] === '秒' ? Math.max(1, Math.round(n / 60)) : n
      }
      return { tool: 'reminder', args: { text: body, minutes } }
    }
    match = /^(?:帮我)?(?:问|跟|和|让)\s*豆包[：:，,\s]*(.+)$/.exec(value)
    if (match) return { tool: 'send_to_app', args: { app: '豆包', text: match[1].trim(), submit: true } }
    if (/^(?:打开)?豆包$/.test(value) || /^打开豆包/.test(value)) return { tool: 'open_app', args: { name: '豆包' } }
    match = /^(?:帮我)?打开\s*(.+)$/.exec(value)
    if (match) {
      const raw = match[1].trim().replace(/^["'“”]|["'“”]$/g, '')
      const target = cleanActionTarget(raw)
      if (target === '浏览器' || target === '默认浏览器') return { tool: 'open_app', args: { name: '猎豹浏览器' } }
      const isUrl = /^(https?:\/\/|www\.|[a-z0-9-]+(\.[a-z0-9-]+)+)(\/|$)/i.test(target)
      if (isUrl) return { tool: 'open_url', args: { url: /^https?:\/\//i.test(target) ? target : 'https://' + target } }
      if (target.length > 24) return { tool: 'clarify', reply: '你要打开哪个网站？说短一点，或者直接给我网址。' }
      const alias = Object.entries(SITE_ALIASES).find(([key]) => target.toLowerCase().includes(key.toLowerCase()))
      if (alias) return { tool: 'open_url', args: { url: alias[1] } }
      if (/网站|网页|官网/.test(raw)) return { tool: 'clarify', reply: '你要打开哪个网站？给我网址也行。' }
      return { tool: 'open_app', args: { name: target } }
    }
    return null
  }

  async function tryConfirmAction(text) {
    if (!pendingActionConfirm) return null
    const yes = /^(好|可以|同意|继续|确认|做吧|行|嗯)/.test(text)
    const no = /^(不用|算了|不要|取消|别)/.test(text)
    if (!yes && !no) {
      pendingActionConfirm = null
      return null
    }
    const pending = pendingActionConfirm
    pendingActionConfirm = null
    if (no) {
      return finishAction(text, { tool: 'confirm', reply: '好，那我不做。' }, null, Date.now())
    }
    try {
      const res = await fetch(webServer.getOrigin() + '/golem-action/api/confirm', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: pending.token }),
        signal: AbortSignal.timeout(30000),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || data?.ok === false) {
        return finishAction(text, { tool: 'confirm', reply: `没做成：${data?.error || '确认已过期'}` }, null, Date.now())
      }
      return finishAction(text, { tool: 'confirm', reply: '好，做了。' }, null, Date.now(), data?.result)
    } catch (error) {
      return finishAction(text, { tool: 'confirm', reply: `没做成：${messageOf(error)}` }, null, Date.now())
    }
  }

  let actionAppsCache = { at: 0, apps: [] }

  const looksLikeAction = (text) => /打开|启动|运行|关掉|关闭|切到|问|跟|和|让|帮|去|给|发|告诉|招呼|提醒|记一下|截图|软件|应用|浏览器|豆包|微信|B站|听|放|来一首|点歌|播放|暂停|继续|下一首|上一首|音量|随机|循环|音乐|歌/.test(String(text || ''))

  async function getActionApps() {
    if (!webServer) return []
    if (Date.now() - actionAppsCache.at < 300_000 && actionAppsCache.apps.length) return actionAppsCache.apps
    try {
      const res = await fetch(webServer.getOrigin() + '/golem-action/api/apps', { signal: AbortSignal.timeout(20000) })
      const data = await res.json()
      if (data?.ok !== false) {
        actionAppsCache = { at: Date.now(), apps: Array.isArray(data.apps) ? data.apps : [] }
      }
    } catch { /* 清单不可用时仍可规划 */ }
    return actionAppsCache.apps
  }

  async function callActionTool(tool, args, timeoutMs = 30000) {
    if (!webServer) throw new Error('webServer 不可用')
    const res = await fetch(webServer.getOrigin() + '/golem-action/api/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tool, args }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const data = await res.json().catch(() => null)
    return { ok: res.ok && data?.ok !== false, status: res.status, data }
  }

  async function repairMusicQuery(text, failedQuery, failure) {
    const recent = store.data.working.recent.slice(-6).map((m) => `${m.role === 'user' ? '用户' : '七七'}：${m.text}`).join('\n')
    const system = [
      '你在纠正语音识别造成的音乐搜索错别字。',
      '用户说了歌名/歌手，但搜索失败了；结合发音、常见歌手名、歌曲名和上下文，给出最可能的正确搜索词。',
      '不要凭空换歌；不确定就降低 confidence。',
      '只输出 JSON：{"corrected":"歌手 歌名","confidence":0.0,"reason":"一句话","alternatives":["..."]}。',
    ].join('\n')
    const user = JSON.stringify({ said: text, failedQuery, error: String(failure || ''), hotwords: store.matchHotwords(`${text} ${failedQuery}`).map((w) => w.text), recent })
    try {
      const result = await generate(system, user, { kind: 'quick', budgetMs: 12000 })
      const raw = String(result.text || '')
      const start = raw.indexOf('{')
      const end = raw.lastIndexOf('}')
      if (start < 0 || end <= start) return null
      const parsed = JSON.parse(raw.slice(start, end + 1))
      const corrected = String(parsed.corrected || '').trim()
      if (!corrected) return null
      return {
        corrected,
        confidence: Number(parsed.confidence) || 0,
        reason: String(parsed.reason || ''),
        alternatives: Array.isArray(parsed.alternatives) ? parsed.alternatives.map((x) => String(x || '').trim()).filter(Boolean) : [],
      }
    } catch (error) {
      warn(`[golem-cognition] 音乐纠错失败：${messageOf(error)}`)
      return null
    }
  }

  async function extractHotwordsFromMemory() {
    const items = store.data.memory.items.slice(-80).filter((item) => String(item.text || '').trim())
    if (items.length === 0) return { added: 0, words: [], error: '记忆库为空' }
    const existing = store.listHotwords().map((w) => w.text).slice(0, 120)
    const system = [
      '你从用户记忆里抽取适合做语音热词的实体词：人名、歌名、软件名、地名、品牌、专有名词、用户常说的称呼。',
      '不要抽普通名词、整句、形容词；不要重复已有热词；每个词 2~20 字。',
      '只输出 JSON：{"words":[{"text":"王睿卓","kind":"person","reason":"记忆里的人名"}]}。',
    ].join('\n')
    const user = JSON.stringify({ existing, memories: items.map((item) => String(item.text || '').slice(0, 160)) })
    const result = await generate(system, user, { kind: 'quick', budgetMs: 15000 })
    const raw = String(result.text || '')
    const start = raw.indexOf('{')
    const end = raw.lastIndexOf('}')
    if (start < 0 || end <= start) return { added: 0, words: [], error: '模型没有返回有效 JSON' }
    const parsed = JSON.parse(raw.slice(start, end + 1))
    const words = Array.isArray(parsed.words) ? parsed.words.filter((w) => w && String(w.text || '').trim()).slice(0, 30) : []
    const out = store.importHotwords(words.map((w) => ({ text: String(w.text).trim(), kind: String(w.kind || 'term'), weight: 1, source: 'memory' })), 'memory', new Date().toISOString().slice(0, 10))
    return { ...out, words }
  }

  async function recoverMusic(text, intent, failure, started) {
    const failedQuery = String(intent.args?.query || '').trim()
    if (!failedQuery) return null
    const repaired = await repairMusicQuery(text, failedQuery, failure)
    if (!repaired) {
      return finishAction(text, { ...intent, reply: `没找到“${failedQuery}”。你确认一下歌手和歌名，我再试？` }, null, started, { recovered: false })
    }
    const variants = [repaired.corrected, ...repaired.alternatives]
      .map((x) => String(x || '').trim())
      .filter((x, index, list) => x && x !== failedQuery && list.indexOf(x) === index)
      .slice(0, 2)
    if (!variants.length || repaired.confidence < 0.35) {
      return finishAction(text, {
        ...intent,
        reply: `没找到“${failedQuery}”。我猜你想听“${repaired.corrected}”，对吗？确认一下我再放。`,
      }, null, started, { recovered: false, guess: repaired })
    }
    for (const query of variants) {
      const search = await callActionTool('music_search', { query, with_url: true }).catch(() => null)
      const results = search?.data?.result?.results
      if (!search?.ok || !Array.isArray(results) || results.length === 0) continue
      const play = await callActionTool('music_play', { query }).catch(() => null)
      if (play?.ok && play.data?.result?.played) {
        const played = play.data.result.current
        return finishAction(text, {
          ...intent,
          args: { ...intent.args, query },
          reply: `我刚才可能听成了“${failedQuery}”；按“${query}”找到了${played?.name ? `「${played.name}」` : '一首'}，先放这个。`,
        }, null, started, play.data.result)
      }
    }
    return finishAction(text, {
      ...intent,
      reply: `没找到“${failedQuery}”。我猜可能是“${repaired.corrected}”，但按这个也没搜到；你确认一下歌手和歌名？`,
    }, null, started, { recovered: false, attempts: variants })
  }

  async function planAction(text) {
    if (!webServer || !looksLikeAction(text)) return null
    const apps = await getActionApps()
    const appNames = apps.map((item) => item.name).filter(Boolean).slice(0, 90)
    const running = apps.filter((item) => item.source === 'running').map((item) => item.name)
    const system = [
      '你在判断用户是否要求操作电脑，并给出行动。不要只做字面匹配，要理解意图。',
      '可用工具：',
      '- open_app {name}：打开本机应用',
      '- open_url {url}：用猎豹打开网址',
      '- send_to_app {app,text}：把 text 输入并发送到应用（例如和豆包打招呼）',
      '- focus_window {name}：切到应用窗口',
      '- type_text {name,text,submit}：输入文字',
      '- write_note {text}：记笔记',
      '- reminder {text,minutes}：提醒',
      '- screenshot {}：截图',
      '- run_command {command}：高风险，需确认',
      '- music_play {query,index,result_index}：搜歌并播放（query 如“周杰伦 晴天”）',
      '- music_search {query}：只搜不播',
      '- music_control {action,volume,seconds,play_mode}：toggle/pause/resume/seek/volume/playMode',
      '- music_next {} / music_prev {}：下一首/上一首',
      '相关热词（可能是语音识别同音字，优先按这些词理解）：' + (store.matchHotwords(text).map((w) => w.text).join('、') || '无'),
      '本机应用：' + (appNames.join('、') || '（清单不可用）'),
      running.length ? '正在运行：' + running.join('、') : '',
      '常用网站：B站/哔哩哔哩=bilibili，百度、知乎、微博、GitHub、YouTube、DeepSeek、淘宝、京东、网易云音乐、抖音、小红书。',
      '规则：',
      '1. “打开B站” → open_url https://www.bilibili.com；',
      '2. “去和豆包打声招呼” → send_to_app 豆包，text 由你写一句自然的问候；',
      '3. 用户说“打开XX软件” → 在本机应用里找最接近的；找不到就 isAction=false 或低置信度；',
      '4. “放首歌/来一首周杰伦/暂停/继续/下一首/声音小一点/随机播放” → 用 music_play / music_control / music_next / music_prev，不要打开音乐软件界面；',
      '4.1 music_play 的 query 和 index 二选一：点歌只给 query，绝对不要附带 index:0，否则会播放播放列表第一首而不是目标歌曲；',
      '5. 不确定目标、缺参数、可能误操作 → 低置信度，让上层追问；',
      '6. 不要编造不存在的应用或网址；高风险操作要说明。',
      '只输出 JSON：{"isAction":true|false,"tool":"...","args":{},"say":"执行后对用户说的话","confidence":0.0,"reason":"..."}。',
    ].filter(Boolean).join('\n')
    let plan = null
    try {
      const result = await generate(system, text, { kind: 'quick', budgetMs: 20000 })
      const raw = result.text
      const start = raw.indexOf('{')
      const end = raw.lastIndexOf('}')
      if (start >= 0 && end > start) plan = JSON.parse(raw.slice(start, end + 1))
    } catch (error) {
      warn(`[golem-cognition] 行动规划失败：${messageOf(error)}`)
      return null
    }
    if (!plan || plan.isAction !== true) return null
    const confidence = Number(plan.confidence)
    if (Number.isFinite(confidence) && confidence < 0.6) {
      return finishAction(text, { tool: 'clarify', reply: plan.say || '你是想让我做点什么？说具体一点。' }, null, Date.now())
    }
    if (!plan.tool) return null
    const intent = { tool: String(plan.tool), args: plan.args && typeof plan.args === 'object' ? plan.args : {}, reply: plan.say || '', reason: plan.reason || '' }
    if (intent.tool === 'run_command' && config.stable?.priorities?.safety >= 0.8) {
      return finishAction(text, intent, '这个操作风险较高，我先不做。', Date.now())
    }
    const started = Date.now()
    try {
      const res = await fetch(webServer.getOrigin() + '/golem-action/api/run', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ tool: intent.tool, args: intent.args }),
        signal: AbortSignal.timeout(30000),
      })
      const data = await res.json().catch(() => null)
      if (data?.needConfirm) {
        pendingActionConfirm = { token: data.token, message: data.message }
        return finishAction(text, intent, data.message, started)
      }
      if (!res.ok || data?.ok === false) {
        const failure = String(data?.error || `HTTP ${res.status}`)
        const code = String(data?.code || '')
        const recoverable = /^(music_play|music_search)$/.test(intent.tool) &&
          !/音源|源脚本/.test(failure) &&
          ['', 'NOT_FOUND', 'PLAYBACK_FAILED', 'ACTION_FAILED'].includes(code)
        if (recoverable) {
          const recovered = await recoverMusic(text, intent, failure, started)
          if (recovered) return recovered
        }
        return finishAction(text, intent, `没做成：${failure}`, started)
      }
      return finishAction(text, intent, null, started, data?.result)
    } catch (error) {
      return finishAction(text, intent, `没做成：${messageOf(error)}`, started)
    }
  }

  function finishAction(text, intent, error, started, result) {
    let reply = error
    if (!reply && intent.tool === 'send_to_app' && result?.verified) {
      reply = result.reply ? `豆包回了：${result.reply}` : (intent.reply || '发过去了，豆包收到了。')
    }
    if (!reply) {
      reply = intent.reply || (
        intent.tool === 'open_url' ? '打开了。' :
        intent.tool === 'open_app' ? `打开了${intent.args.name}。` :
        intent.tool === 'send_to_app' ? '我输入并回车了，但没确认到真的发出去；你看一眼豆包。' :
        intent.tool === 'write_note' ? '记下了。' :
        intent.tool === 'reminder' ? `${intent.args.minutes} 分钟后提醒你。` :
        intent.tool === 'screenshot' ? '截好了。' : '做好了。'
      )
    }
    reply = cleanReply(reply) || '嗯？'
    store.pushRecent('user', text)
    store.pushRecent('golem', reply)
    const turnId = `t${Date.now().toString(36)}`
    store.addTurn({
      id: turnId, at: Date.now(), text, source: 'mic', route: 'action',
      score: 1, reasons: ['action:' + intent.tool], deepCandidate: false, retrieved: [], experience: [],
      reply, model: 'golem-action', plan: { tool: intent.tool, args: intent.args, result: result ?? null },
      offerDeep: false, latencyMs: Date.now() - started,
    })
    metrics.turns += 1
    metrics.routes.action += 1
    metrics.totalLatencyMs += Date.now() - started
    metrics.lastTurn = { at: Date.now(), text, source: 'mic', route: 'action', score: 1, reasons: ['action:' + intent.tool] }
    ctx.emit('golem/say', { text: reply, turnId, userText: text, speak: config.speak !== false, anim: true, at: Date.now() })
    muse.afterTalk()
    info(`[golem-cognition] action ${intent.tool} → ${reply}`)
    return { ok: true, route: 'action', reply }
  }

  function systemPrompt(text, retrieved, experience, mode = 'quick') {
    const state = store.data.state
    const stable = config.stable || {}
    const priorities = stable.priorities || {}
    const parts = [String(config.persona ?? '').trim(), timeLine()]
    parts.push(`用户设定：称呼 ${stable.name || '（未设置）'}；偏好风格 ${stable.style || '短句口语'}；禁忌 ${(stable.taboos || []).join('、') || '无'}。`)
    parts.push(`价值优先级：安全 ${Number(priorities.safety ?? 1).toFixed(2)}，准确 ${Number(priorities.accuracy ?? 1).toFixed(2)}，速度 ${Number(priorities.speed ?? 0.6).toFixed(2)}，成本 ${Number(priorities.cost ?? 0.3).toFixed(2)}。`)
    parts.push('你可以执行：打开网页（哔哩哔哩、百度、知乎、微博、GitHub、YouTube、DeepSeek、淘宝、京东等）、打开应用（记事本、计算器、画图、资源管理器、浏览器）、记一下、提醒我 X 分钟、截图。')
    parts.push(`瞬时状态：精力 ${state.energy.toFixed(2)}，专注 ${state.focus.toFixed(2)}，心情 ${state.mood.toFixed(2)}。状态只影响语气与长度，不改事实判断。`)
    const emotion = decayEmotion()
    parts.push(`当前情绪：${emotion.label}（强度 ${Number(emotion.intensity).toFixed(2)}${emotion.cause ? '，因为' + emotion.cause : ''}）。情绪只影响语气和长度。`)
    const recent = store.data.working.recent.slice(-Math.max(2, Number(config.memoryRounds) || 10) * 2)
    if (recent.length) {
      parts.push('最近对话：\n' + recent.map((m) => (m.role === 'user' ? '用户：' : '戈莱姆：') + m.text).join('\n'))
    }
    const ambient = store.data.working.ambient.slice(-3)
    if (ambient.length) parts.push('电脑里正在放的声音（背景，不必回应）：\n' + ambient.map((a) => `- ${a.text}`).join('\n'))
    const vision = (store.data.working.vision || []).slice(-3)
    if (vision.length) parts.push('当前屏幕前台（背景，不必回应）：\n' + vision.map((v) => `- ${v.text}`).join('\n'))
    if (retrieved.length) {
      parts.push('相关记忆：\n' + retrieved.map((m) => `- [${m.kind}/${m.tier || 'temporary'}] ${m.text}（置信 ${Number(m.confidence || 0.8).toFixed(2)}）`).join('\n'))
    }
    if (experience.length) {
      parts.push('可参考的经验：\n' + experience.map((e) => `- ${e.situation || '情境'} → ${e.lesson}（${Number(e.confidence || 0.7).toFixed(2)}）`).join('\n'))
    }
    const hotHits = store.matchHotwords(text)
    if (hotHits.length) {
      parts.push('热词（可能是语音识别的同音/近音，用来理解专有名词）：\n' + hotHits.map((w) => `- ${w.text}（${w.kind}，匹配 ${Number(w.score).toFixed(2)}）`).join('\n'))
    }
    if (mode === 'clarify') {
      parts.push('用户这句话指代不清。只问一个最关键的澄清问题，一句话，不要回答假设。')
    } else if (mode === 'deep') {
      parts.push('这是一个需要规划的问题。先想清楚目标与步骤，再给用户最终回复；回复仍然要短，细节留给后续追问。')
    } else {
      parts.push('只输出你对用户说的话：不要加引号、不要解释、不要标注角色、不要提系统提示。语音播报，尽量一两句话。')
    }
    return parts.join('\n\n')
  }

  async function quickReply(text, appraiseResult) {
    const retrieved = store.retrieve(text, { topK: Number(config.retrievalTopK) || 4 })
    const experience = store.retrieveExperience(text)
    metrics.retrievalHits += retrieved.length + experience.length
    if (retrieved.some((item) => /喜欢|开心|爱/.test(item.text))) nudgeEmotion('开心', 0.04, '想起你喜欢的事')
    if (experience.some((item) => item.outcome === 'corrected' || item.outcome === 'repeated')) nudgeEmotion('焦虑', 0.04, '想起之前被纠正过')
    const system = systemPrompt(text, retrieved, experience, appraiseResult.route === 'clarify' ? 'clarify' : 'quick')
    // 智能换模型：快答里遇到明显的硬问题，也借用深度模型（失败会按候选链回落）
    const hard = config.smartSwitch !== false && (text.length > 60 || /(为什么|分析|比较|方案|代码|数学|计算|推理)/.test(text))
    const result = await generate(system, text, { budgetMs: TIMEOUT_MS, kind: hard ? 'deep' : 'quick' })
    let reply = result.text
    let offer = false
    if (appraiseResult.route !== 'clarify' && appraiseResult.deepCandidate && config.offerDeep !== false) {
      if (!/深入|规划/.test(reply)) reply += '\n\n要我再深入规划一下吗？'
      offer = true
      metrics.deepOffers += 1
      pendingDeep = { text, at: Date.now() }
    }
    return { reply, model: result.model, retrieved, experience, offer }
  }

  async function deepReply(text) {
    const retrieved = store.retrieve(text, { topK: Number(config.retrievalTopK) || 4 })
    const experience = store.retrieveExperience(text)
    const system = systemPrompt(text, retrieved, experience, 'deep') +
      '\n\n只输出一个 JSON 对象：{"goal":"...","steps":[{"kind":"answer|ask|action|verify","text":"..."}],"reply":"最终对用户说的话","need_action":false}。' +
      '行动器官还未就绪，need_action 必须为 false；reply 要口语、简短。'
    const result = await generate(system, text, { budgetMs: Number(config.deepBudgetMs) || 20000, kind: 'deep' })
    let plan = null
    const start = result.text.indexOf('{')
    const end = result.text.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try { plan = JSON.parse(result.text.slice(start, end + 1)) } catch { plan = null }
    }
    const reply = plan?.reply ? String(plan.reply) : result.text
    if (plan) ctx.emit('golem/thought', { text: plan.goal || '', plan, at: Date.now() })
    return { reply, plan, model: result.model, retrieved, experience }
  }

  const muse = createMuse({
    dir: DATA_DIR,
    getConfig: () => config,
    store,
    generate,
    info,
    warn,
    emit: (payload) => ctx.emit('golem/say', payload),
    isBusy: () => !!abort,
  })

  function finishHearingConfirm(reply) {
    const text = reply.startsWith('你是说') ? reply : reply
    store.pushRecent('golem', text)
    store.addTurn({
      id: `t${Date.now().toString(36)}`, at: Date.now(), text: '（听不清，先确认）', source: 'mic', route: 'confirm',
      score: 0, reasons: ['low-confidence'], deepCandidate: false, retrieved: [], experience: [],
      reply: text, model: 'hearing-confirm', plan: null, offerDeep: false, latencyMs: 0,
    })
    ctx.emit('golem/say', { text, speak: config.speak !== false, anim: true, at: Date.now() })
    return { ok: true, route: 'confirm', reply: text }
  }

  async function runPercept(rawText, source = 'mic', confidence = null) {
    await loadConfig()
    const text = String(rawText ?? '').trim()
    if (!text) return { ok: false, error: 'text 为空' }
    if (source !== 'vision') muse.onPercept(text, source)

    if (pendingHearingConfirm && Date.now() - pendingHearingConfirm.at < 120000) {
      if (affirmative(text)) {
        const target = pendingHearingConfirm.text
        pendingHearingConfirm = null
        return runPercept(target, 'mic', null)
      }
      if (negative(text)) {
        pendingHearingConfirm = null
        return finishHearingConfirm('好，那我重听。')
      }
    }
    if (Number.isFinite(confidence) && confidence > 0 && confidence < 0.55 && source === 'mic' && looksLikeAction(text)) {
      pendingHearingConfirm = { text, at: Date.now() }
      return finishHearingConfirm(`你是说“${text}”吗？`)
    }
    const verdict = appraise(text, source)
    metrics.lastTurn = { at: Date.now(), text, source, ...verdict }

    if (verdict.route === 'context') {
      if (source === 'vision') store.pushVision(text)
      else store.pushAmbient(text)
      metrics.routes.context += 1
      return { ok: true, route: 'context' }
    }
    if (verdict.route === 'silence') {
      metrics.routes.silence += 1
      return { ok: true, route: 'silence' }
    }

    // 上一轮问过“要不要深入”：肯定就接着深入，否定就清掉
    if (pendingDeep && Date.now() - pendingDeep.at < 120000) {
      if (affirmative(text)) {
        const target = pendingDeep.text
        pendingDeep = null
        return runDeep(target, 'deep-confirm').catch((error) => ({ ok: false, error: messageOf(error) }))
      }
      if (negative(text)) pendingDeep = null
    }
    lastUser = { text, at: Date.now() }
    rememberFromUserTurn(text, source)
    if (source === 'mic') {
      appraiseEmotion(text)
      const confirmed = await tryConfirmAction(text)
      if (confirmed) return confirmed
      const action = await planAction(text)
      if (action) return action
    }

    const seq = ++runSeq
    if (abort) abort.abort()
    store.pushRecent('user', text)
    const started = Date.now()
    try {
      let result
      let route = verdict.route
      if (/^(深入|详细规划|好好想想)/.test(text) && config.deepEnabled !== false) {
        route = 'deep'
        result = await deepReply(text)
      } else {
        result = await quickReply(text, verdict)
      }
      result.reply = cleanReply(result.reply) || '嗯？'
      if (seq !== runSeq) return { ok: false, aborted: true }
      store.pushRecent('golem', result.reply)
      store.data.state.energy = clamp(store.data.state.energy - 0.01)
      store.data.state.updatedAt = Date.now()
      const turnId = `t${Date.now().toString(36)}`
      store.addTurn({
        id: turnId, at: Date.now(), text, source, route,
        score: verdict.score, reasons: verdict.reasons, deepCandidate: !!verdict.deepCandidate,
        retrieved: (result.retrieved || []).map((m) => m.id),
        experience: (result.experience || []).map((e) => e.id),
        reply: result.reply, model: result.model, plan: result.plan || null,
        offerDeep: !!result.offer, latencyMs: Date.now() - started,
      })
      metrics.turns += 1
      metrics.routes[route] = (metrics.routes[route] || 0) + 1
      metrics.totalLatencyMs += Date.now() - started
      ctx.emit('golem/say', { text: result.reply, turnId, userText: text, speak: config.speak !== false, anim: true, at: Date.now() })
      muse.afterTalk()
      info(`[golem-cognition] ${route} ${result.model} ${Date.now() - started}ms ← ${result.reply.slice(0, 36)}`)
      return { ok: true, route, reply: result.reply, model: result.model, offerDeep: !!result.offer }
    } catch (error) {
      if (error?.name === 'AbortError' || error?.name === 'TimeoutError') {
        return { ok: false, aborted: true, error: '生成已取消' }
      }
      const message = messageOf(error)
      metrics.lastTurn.error = message
      warn(`[golem-cognition] 失败：${message}`)
      ctx.emit('golem/status', { state: 'error', detail: { where: 'cognition', message } })
      return { ok: false, error: message }
    } finally {
      if (seq === runSeq) abort = null
    }
  }

  async function runDeep(text, reason = 'deep') {
    await loadConfig()
    const seq = ++runSeq
    if (abort) abort.abort()
    const started = Date.now()
    const last = store.data.working.recent[store.data.working.recent.length - 1]
    if (!last || last.text !== text) store.pushRecent('user', text)
    metrics.lastTurn = { at: started, text, source: 'deep', route: 'deep', score: 1, reasons: [reason], deepCandidate: true }
    try {
      const result = await deepReply(text)
      result.reply = cleanReply(result.reply) || '嗯？'
      if (seq !== runSeq) return { ok: false, aborted: true }
      store.pushRecent('golem', result.reply)
      const turnId = `t${Date.now().toString(36)}`
      store.addTurn({
        id: turnId, at: Date.now(), text, source: 'deep', route: 'deep',
        score: 1, reasons: [reason], deepCandidate: true, retrieved: [], experience: [],
        reply: result.reply, model: result.model, plan: result.plan, offerDeep: false,
        latencyMs: Date.now() - started,
      })
      metrics.turns += 1
      metrics.routes.deep += 1
      metrics.totalLatencyMs += Date.now() - started
      ctx.emit('golem/say', { text: result.reply, turnId, userText: text, speak: config.speak !== false, anim: true, at: Date.now() })
      muse.afterTalk()
      return { ok: true, route: 'deep', reply: result.reply, plan: result.plan }
    } catch (error) {
      return { ok: false, error: messageOf(error) }
    }
  }

  function onFeedback(event) {
    if (!event || typeof event !== 'object' || !event.organ) return
    feedbackLog.unshift({
      organ: String(event.organ),
      kind: String(event.kind || ''),
      status: String(event.status || ''),
      code: event.code ? String(event.code) : null,
      payload: event.payload ?? null,
      at: Number(event.at) || Date.now(),
    })
    if (feedbackLog.length > 80) feedbackLog.length = 80
  }
  ctx.effect(() => ctx.on('golem/feedback', onFeedback))

  ctx.effect(() => ctx.on('golem/percept', (event) => {
    if (!event || event.final === false) return
    const source = event.source === 'system'
      ? 'system'
      : (event.source === 'vision' || event.kind === 'vision' ? 'vision' : 'mic')
    void runPercept(event.text, source, event.confidence)
      .catch((error) => warn(`[golem-cognition] 处理感知失败：${messageOf(error)}`))
  }))

  ctx.effect(() => () => {
    muse.stop()
    if (abort) abort.abort()
  })

  // ── HTTP API ──────────────────────────────────────────────────────────
  const readBody = (req, limit = 512 * 1024) => new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

  const json = (res, code, body) => {
    res.statusCode = code
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(JSON.stringify(body))
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const rest = url.pathname.replace(/^\/golem-cognition\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const parts = rest.split('/')
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await loadConfig()

      if (rest === 'state' && method === 'GET') {
        const avg = metrics.turns > 0 ? Math.round(metrics.totalLatencyMs / metrics.turns) : 0
        return json(res, 200, {
          ok: true,
          config,
          state: store.data.state,
          counts: { memory: store.data.memory.items.length, experience: store.data.experience.items.length, hotwords: store.data.hotwords.words.length, turns: metrics.turns },
          metrics: { ...metrics, avgLatencyMs: avg },
          pendingDeep,
          recent: store.data.working.recent.slice(-10),
          lastTurn: metrics.lastTurn,
          models: {
            mode: config.modelMode,
            smartSwitch: config.smartSwitch !== false,
            current: currentModel(),
            quick: { provider: config.quickProvider || '', model: config.quickModel || '' },
            deep: { provider: config.deepProvider || '', model: config.deepModel || '' },
          },
        })
      }

      if (rest === 'config') {
        if (method === 'GET') return json(res, 200, { ok: true, config })
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        return json(res, 200, { ok: true, config: await saveConfig(body) })
      }

      if (rest === 'models' && method === 'GET') {
        const catalog = await providerCatalog(url.searchParams.get('refresh') === '1')
        return json(res, 200, { ok: true, ...catalog })
      }

      if (rest === 'muse' && method === 'GET') {
        return json(res, 200, { ok: true, ...(await muse.status()) })
      }

      if (rest === 'muse/test' && method === 'POST') {
        return json(res, 200, await muse.produce(true))
      }

      if (rest === 'muse/history' && method === 'DELETE') {
        await muse.clearHistory()
        return json(res, 200, { ok: true })
      }

      if (rest === 'credential' && (method === 'POST' || method === 'DELETE')) {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const catalog = await providerCatalog()
        const entry = catalog.providers.find((provider) => provider.id === body.provider || provider.name === body.provider)
        if (!entry) return json(res, 404, { ok: false, error: '服务商不存在' })
        const env = String(body.env ?? entry.authEnv ?? '').trim()
        if (!/^[A-Z0-9_]{2,64}$/.test(env)) {
          return json(res, 400, { ok: false, error: '请填写有效的环境变量名（大写字母、数字、下划线）' })
        }
        const credentials = ctx.get('credentials')
        if (!credentials) return json(res, 400, { ok: false, error: '凭据服务不可用' })
        if (method === 'DELETE') {
          await credentials.unset(env)
        } else {
          const value = String(body.value ?? '').trim()
          if (!value) return json(res, 400, { ok: false, error: 'API Key 为空' })
          if (value.length > 500) return json(res, 400, { ok: false, error: 'API Key 过长' })
          await credentials.set(env, value)
        }
        catalogCache = null
        const refreshed = await providerCatalog(true)
        return json(res, 200, { ok: true, providers: refreshed.providers })
      }

      if (parts[0] === 'memory') {
        if (method === 'GET' && parts.length === 1) {
          const query = url.searchParams.get('query') || ''
          const items = query ? store.retrieve(query, { topK: 20 }) : store.data.memory.items.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50)
          return json(res, 200, { ok: true, items })
        }
        if (method === 'POST' && parts.length === 1) {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
          const item = store.addMemory({ ...body, ttlDays: body.ttlDays ?? config.memoryTtlDays })
          return json(res, 200, { ok: true, item })
        }
        if (method === 'DELETE' && parts.length === 1 && url.searchParams.get('all') === '1') {
          store.data.memory.items = []
          void store.save()
          return json(res, 200, { ok: true })
        }
        if (parts.length === 2 && method === 'DELETE') {
          return json(res, 200, { ok: true, removed: store.removeMemory(parts[1]) })
        }
        if (parts.length === 3 && parts[2] === 'pin' && method === 'POST') {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
          return json(res, 200, { ok: true, pinned: store.pinMemory(parts[1], body.pinned) })
        }
      }

      if (parts[0] === 'experience') {
        if (method === 'GET' && parts.length === 1) {
          return json(res, 200, { ok: true, items: store.data.experience.items.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, 50) })
        }
        if (method === 'POST' && parts.length === 1) {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
          const item = store.addExperience({ ...body, ttlDays: body.ttlDays ?? config.experienceTtlDays })
          return json(res, 200, { ok: true, item })
        }
        if (parts.length === 2 && method === 'DELETE') {
          return json(res, 200, { ok: true, removed: store.removeExperience(parts[1]) })
        }
        if (method === 'DELETE' && parts.length === 1 && url.searchParams.get('all') === '1') {
          store.data.experience.items = []
          void store.save()
          return json(res, 200, { ok: true })
        }
        if (parts.length === 3 && parts[2] === 'pin' && method === 'POST') {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
          return json(res, 200, { ok: true, pinned: store.pinExperience(parts[1], body.pinned) })
        }
        if (parts.length === 3 && parts[2] === 'reinforce' && method === 'POST') {
          const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
          const item = store.reinforceExperience(parts[1], body.confidence)
          return json(res, item ? 200 : 404, item ? { ok: true, item } : { ok: false, error: '经验不存在' })
        }
      }

      if (rest === 'hotwords' && method === 'GET') {
        return json(res, 200, { ok: true, hotwords: store.listHotwords(), meta: { version: store.data.hotwords.version, source: store.data.hotwords.source, updatedAt: store.data.hotwords.updatedAt } })
      }
      if (rest === 'hotwords/extract' && method === 'POST') {
        try {
          const out = await extractHotwordsFromMemory()
          return json(res, 200, { ok: true, ...out })
        } catch (error) {
          return json(res, 500, { ok: false, error: messageOf(error) })
        }
      }
      if (rest === 'hotwords/match' && method === 'GET') {
        return json(res, 200, { ok: true, matches: store.matchHotwords(url.searchParams.get('text') || '') })
      }
      if (rest === 'hotwords' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        if (body.action === 'extract') {
          const out = await extractHotwordsFromMemory()
          return json(res, 200, { ok: true, ...out })
        }
        if (body.action === 'import') {
          let words = Array.isArray(body.words) ? body.words : null
          let version = String(body.version || '')
          if (!words) {
            const text = String(body.text || '').trim()
            try {
              const parsed = JSON.parse(text)
              if (Array.isArray(parsed)) words = parsed
              else if (Array.isArray(parsed.words)) {
                words = parsed.words
                version = version || String(parsed.version || '')
              }
            } catch { /* 不是 JSON，按文本导入 */ }
            if (!words) words = text.split(/[\n,，、]/).map((item) => ({ text: item }))
          }
          return json(res, 200, { ok: true, ...store.importHotwords(words, String(body.source || 'import'), version) })
        }
        if (body.action === 'update') {
          const item = store.updateHotword(String(body.id || body.text || ''), body.patch || body)
          return json(res, item ? 200 : 404, item ? { ok: true, item } : { ok: false, error: '热词不存在' })
        }
        const item = store.addHotword({ text: body.text, kind: body.kind, weight: body.weight, source: body.source || 'manual' })
        return json(res, item ? 200 : 400, item ? { ok: true, item } : { ok: false, error: '热词内容为空' })
      }
      if (rest === 'hotwords' && method === 'DELETE') {
        const id = url.searchParams.get('id') || url.searchParams.get('text') || ''
        return json(res, 200, { ok: true, removed: store.removeHotword(id) })
      }

      if (rest === 'state' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        return json(res, 200, { ok: true, state: store.setState(body) })
      }

      if (rest === 'turns' && method === 'GET') {
        return json(res, 200, { ok: true, turns: store.data.turns.slice(-30) })
      }
      if (rest === 'feedback' && method === 'GET') {
        return json(res, 200, { ok: true, feedback: feedbackLog.slice(0, 60) })
      }

      if (rest === 'working' && method === 'DELETE') {
        store.data.working = { recent: [], ambient: [], task: null }
        void store.save()
        return json(res, 200, { ok: true })
      }

      if (rest === 'forget' && method === 'POST') {
        return json(res, 200, { ok: true, ...store.sweep() })
      }

      if (rest === 'test' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const result = await runPercept(String(body.text ?? ''), body.source || 'mic')
        return json(res, result.ok ? 200 : 500, result)
      }

      if (rest === 'deep' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const result = await runDeep(String(body.text ?? ''), 'api')
        return json(res, result.ok ? 200 : 500, result)
      }

      if (rest === 'memory/export' && method === 'GET') {
        return json(res, 200, { ok: true, data: await memoryService.exportAll() })
      }

      if (rest === 'memory/import' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const result = await memoryService.importAll(body.data ?? body)
        return json(res, 200, { ok: true, ...result })
      }

      return json(res, 404, { ok: false, error: `未知接口 /golem-cognition/api/${rest}` })
    } catch (error) {
      return json(res, 500, { ok: false, error: messageOf(error) })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-cognition/api', handler: handle }))
    info(`[golem-cognition] 接口就绪：${child.webServer.getOrigin()}/golem-cognition/api`)
  })

  info('[golem-cognition] 已加载：解析 → 快评估 → 路由 → 快答/澄清/深度')
  void loadConfig()
    .then(() => muse.start())
    .catch((error) => warn(`[golem-cognition] 思绪启动失败：${messageOf(error)}`))
}
