// 戈莱姆语言器官（host 半边）：
//   golem/say → 清洗 → 按标点切句 → SSE 推给浏览器播放器；播放器逐句取桌宠 TTS 并排队播放。
//   第一句合成完先播，后面的边播边合成（合成在浏览器侧，宿主只负责切句与推送）。
//
// 停止：新 say 会覆盖旧的；用户说话（golem/percept 且非系统声音）时广播 stop；
//      面板也能手动停止。桌宠只负责气泡/动作（golem 显示器已把 speak 关掉）。

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { edgeTts } from './edge.js'
import { deepseekTts } from './deepseek.js'
import { createVits } from './vits.js'

const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-language')
const CONFIG_PATH = join(DATA_DIR, 'config.json')

const VOICES = [
  {
    id: 'edge',
    name: 'Edge',
    voices: [
      { id: 'edge/zh-CN-XiaoxiaoNeural', name: '晓晓', tag: '女 · 通用' },
      { id: 'edge/zh-CN-XiaoyiNeural', name: '晓伊', tag: '女 · 活泼' },
      { id: 'edge/zh-CN-YunxiNeural', name: '云希', tag: '男 · 年轻' },
      { id: 'edge/zh-CN-YunjianNeural', name: '云健', tag: '男 · 沉稳' },
    ],
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    voices: [
      { id: 'deepseek/stella', name: '海星', tag: '女声' },
      { id: 'deepseek/tide', name: '暗潮', tag: '男声' },
    ],
  },
  {
    id: 'vits',
    name: '本地 VITS',
    voices: [{ id: 'vits/aishell3', name: '本地女声', tag: '离线 · 稍慢' }],
  },
]

const DEFAULT_CONFIG = {
  enabled: true,
  voice: 'edge/zh-CN-XiaoyiNeural',
  rate: '+0%',
  volume: 1,
  interrupt: true,
  maxChars: 120,
}

const messageOf = (error) => (error instanceof Error ? error.message : String(error))

export const name = 'golem-language'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const ORGAN_SLOT = 'language'
  let powerEnabled = false
  const powerOn = () => {
    try {
      const power = ctx.get('golem.power')
      if (!power || power.isOn() === false) return false
      const state = ctx.get('golem.organState')
      if (state && state.isEnabled(ORGAN_SLOT) === false) return false
      powerEnabled = true
      return true
    } catch { return false }
  }
  ctx.effect(() => ctx.on('golem/power', (event) => {
    powerEnabled = event?.enabled !== false
  }))
  const warn = (m) => { try { ctx.logger.warn(m) } catch { console.warn(m) } }

  let config = { ...DEFAULT_CONFIG }
  let configLoaded = false
  let webServer = null
  let sequence = 0
  const clients = new Set()
  const spoken = new Map()
  const ttsCache = new Map()
  const vits = createVits({ log: info })

  const status = {
    speaking: false,
    sayId: null,
    segments: [],
    text: '',
    lastAt: 0,
    lastError: null,
  }

  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register({
      slot: 'language',
      id: 'dsh-golem-language',
      interfaceVersion: 'golem.language/1',
      capabilities: () => ({ tts: true, streaming: true, providers: VOICES.map((item) => item.provider) }),
      status: () => ({ ok: true, speaking: status.speaking, sayId: status.sayId, lastError: status.lastError }),
    })
    if (!registered.ok) { warn(`[golem-language] 未接入语言槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('language', 'dsh-golem-language'))
  }
  tryRegisterOrgan()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))

  const nerveTasks = new Map()
  let nerveSeq = 0
  function startNerve(action, args = {}) {
    const taskId = `l${Date.now().toString(36)}${++nerveSeq}`
    const task = { taskId, organ: 'language', action, args, status: 'running', startedAt: Date.now(), result: null, error: null, issue: null }
    nerveTasks.set(taskId, task)
    try { ctx.emit('golem/nerve', { organ: 'language', taskId, type: 'progress', phase: 'started', action, at: Date.now() }) } catch { /* ignore */ }
    try { ctx.emit('golem/nerve', { organ: 'language', taskId, type: 'progress', phase: 'executing', action, at: Date.now() }) } catch { /* ignore */ }
    const run = async () => {
      try {
        const result = action === 'stop' ? stop('service') : say(String(args.text || ''), 'service', args.turnId ?? null)
        task.status = 'done'
        task.result = result
        task.issue = null
        task.finishedAt = Date.now()
        try { ctx.emit('golem/nerve', { organ: 'language', taskId, type: 'result', ok: true, result, at: Date.now() }) } catch { /* ignore */ }
        if (action !== 'stop') {
          try {
            ctx.emit('golem/say', {
              text: String(args.text || ''), source: 'language-service', speak: false,
              anim: true, turnId: args.turnId ?? null, at: Date.now(),
            })
          } catch { /* display listener unavailable */ }
        }
        return result
      } catch (error) {
        task.status = 'awaiting'
        task.error = messageOf(error)
        task.issue = { message: `语言 ${action} 失败：${task.error}`, options: ['retry', 'cancel'] }
        try { ctx.emit('golem/nerve', { organ: 'language', taskId, type: 'issue', issue: task.issue, at: Date.now() }) } catch { /* ignore */ }
        return new Promise((resolve) => { task.resolveDecision = resolve })
      }
    }
    task.retry = run
    task.promise = run()
    void task.promise.catch(() => {})
    return { taskId, status: task.status }
  }

  async function decideNerve(taskId, decision) {
    const task = nerveTasks.get(String(taskId || ''))
    if (!task) throw new Error('语言任务不存在')
    if (task.status !== 'awaiting') throw new Error('语言任务不在等待决策')
    if (decision === 'cancel' || decision === 'deny') {
      task.status = 'cancelled'
      task.finishedAt = Date.now()
      task.resolveDecision?.(null)
      try { ctx.emit('golem/nerve', { organ: 'language', taskId: task.taskId, type: 'cancelled', at: Date.now() }) } catch { /* ignore */ }
      return { ok: true, status: 'cancelled' }
    }
    task.status = 'running'
    task.issue = null
    const previous = task.resolveDecision
    task.resolveDecision = null
    previous?.(null)
    const result = await task.retry()
    return { ok: true, status: task.status, result }
  }

  try {
    ctx.provide('golem.language', {
      interfaceVersion: 'golem.language/1',
      say: (text, meta = {}) => {
        const result = say(text, meta.source || 'service', meta.turnId ?? null)
        try {
          ctx.emit('golem/say', {
            ...meta,
            text: String(text || ''),
            source: 'language-service',
            speak: false,
            anim: meta.anim !== false,
            turnId: meta.turnId ?? null,
            at: Date.now(),
          })
        } catch { /* display listener unavailable */ }
        return result
      },
      stop,
      startNerve,
      decideNerve,
      nerveTasks: () => [...nerveTasks.values()].slice(-20),
      status: () => ({ ...status }),
      voices,
    })
  } catch (error) {
    warn(`[golem-language] 服务暴露失败：${messageOf(error)}`)
  }


  const loadConfig = async () => {
    if (configLoaded) return
    configLoaded = true
    try {
      const parsed = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
      config = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
    } catch { /* 默认值 */ }
  }

  const saveConfig = async (patch) => {
    await loadConfig()
    const allowed = new Set(Object.keys(DEFAULT_CONFIG))
    for (const [key, value] of Object.entries(patch ?? {})) {
      if (allowed.has(key) && value !== undefined) config[key] = value
    }
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8')
    return config
  }

  // 去掉明显不是“说出来的话”的标记：代码块、行内代码、Markdown 符号、链接语法。
  function cleanText(raw) {
    return String(raw ?? '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_#>~|]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  }

  // 按句末标点切句；太短的粘到下一句，太长的再按逗号切。
  function splitSentences(text, maxChars) {
    const limit = Math.max(40, Math.min(400, Number(maxChars) || 120))
    const raw = text.split(/(?<=[。！？!?；;…\n])/).map((s) => s.trim()).filter(Boolean)
    const merged = []
    for (const part of raw) {
      if (merged.length > 0 && merged[merged.length - 1].length < 10) merged[merged.length - 1] += part
      else merged.push(part)
    }
    const out = []
    for (const part of merged) {
      if (part.length <= limit) {
        out.push(part)
        continue
      }
      let rest = part
      while (rest.length > limit) {
        let cut = -1
        for (let i = limit; i > Math.floor(limit / 2); i--) {
          if ('，,、'.includes(rest[i - 1])) { cut = i; break }
        }
        if (cut < 0) cut = limit
        out.push(rest.slice(0, cut).trim())
        rest = rest.slice(cut).trim()
      }
      if (rest) out.push(rest)
    }
    return out.filter((s) => s.length > 0)
  }

  function send(res, event, data) {
    try {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    } catch { /* 客户端已断开 */ }
  }

  function broadcast(event, data) {
    for (const res of [...clients]) send(res, event, data)
  }

  function say(rawText, source = 'cognition', turnId = null) {
    if (!powerOn()) return { ok: false, error: 'Golems 已关闭' }
    const text = cleanText(rawText)
    if (!text) return { ok: false, error: 'text 为空' }
    const segments = splitSentences(text, config.maxChars)
    if (segments.length === 0) return { ok: false, error: '没有可朗读的句子' }
    if (status.sayId) finishSay(status.sayId, 'replaced', true)
    const id = ++sequence
    spoken.set(id, { turnId, at: Date.now() })
    status.speaking = segments.length > 0 && clients.size > 0
    status.sayId = id
    status.segments = segments
    status.text = text
    status.lastAt = Date.now()
    status.lastError = null
    broadcast('say', {
      id,
      turnId,
      segments,
      voice: config.voice,
      rate: config.rate,
      volume: config.volume,
      text,
      source,
    })
    info(`[golem-language] 切 ${segments.length} 句，推给 ${clients.size} 个播放器：${text.slice(0, 30)}`)
    return { ok: true, id, segments }
  }

  function finishSay(id, reason, interrupted) {
    const record = spoken.get(id)
    if (!record) {
      if (status.sayId === id) { status.sayId = null; status.speaking = false }
      return false
    }
    spoken.delete(id)
    if (status.sayId === id) { status.sayId = null; status.speaking = false }
    ctx.emit('golem/spoken', {
      sayId: id,
      turnId: record.turnId,
      interrupted: !!interrupted,
      reason,
      ms: Date.now() - record.at,
      at: Date.now(),
    })
    ctx.emit('golem/feedback', {
      organ: 'language',
      kind: 'spoken',
      status: interrupted ? 'interrupted' : 'ok',
      payload: { sayId: id, turnId: record.turnId, reason, interrupted: !!interrupted, ms: Date.now() - record.at },
      at: Date.now(),
    })
    info(`[golem-language] 播报结束（${reason}${interrupted ? '，被打断' : ''}）`)
    return true
  }

  function stop(reason = 'manual') {
    if (status.sayId) finishSay(status.sayId, reason, true)
    status.speaking = false
    broadcast('stop', { reason, at: Date.now(), sayId: status.sayId })
    status.sayId = null
    info(`[golem-language] 停止播放（${reason}）`)
    return { ok: true }
  }

  function voices() {
    return { providers: VOICES }
  }

  async function resolveDeepseekKey() {
    try {
      const service = ctx.get('credentials')
      if (service) {
        const credential = await service.resolve('DEEPSEEK_API_KEY')
        if (credential?.value) return credential.value
      }
    } catch { /* 没有凭据服务 */ }
    return process.env.DEEPSEEK_API_KEY
  }

  function ratePercent(rate) {
    const match = /^([+-]?\d{1,3})%$/.exec(String(rate || '+0%'))
    return match ? Number(match[1]) : 0
  }

  async function synthesize(text, voice, rate) {
    const chosen = String(voice || config.voice || 'edge/zh-CN-XiaoyiNeural')
    const key = `${chosen}|${rate || config.rate}|${text}`
    const cached = ttsCache.get(key)
    if (cached) return cached
    let result
    if (chosen.startsWith('edge/')) {
      const audio = await edgeTts({ text, voice: chosen, rate: rate || config.rate })
      result = { audio, contentType: 'audio/mpeg' }
    } else if (chosen.startsWith('deepseek/')) {
      const apiKey = await resolveDeepseekKey()
      result = await deepseekTts({ text, voice: chosen, key: apiKey })
    } else if (chosen.startsWith('vits')) {
      const speed = Math.max(0.5, Math.min(2.0, 1 + ratePercent(rate || config.rate) / 100))
      result = { audio: await vits.synthesize(text, speed), contentType: 'audio/wav' }
    } else {
      throw new Error(`未知音色：${chosen}`)
    }
    ttsCache.set(key, result)
    if (ttsCache.size > 60) ttsCache.delete(ttsCache.keys().next().value)
    return result
  }

  ctx.effect(() => ctx.on('golem/say', (event) => {
    if (!powerOn() || event?.source === 'language-service') return
    try { say(event?.text, 'cognition', event?.turnId ?? null) } catch (error) { warn(`[golem-language] ${messageOf(error)}`) }
  }))

  ctx.effect(() => ctx.on('golem/power', (event) => {
    if (event?.enabled === false) stop('power')
  }))

  ctx.effect(() => ctx.on('golem/organ-state', (event) => {
    if (event?.slot === 'language' && event?.enabled === false) stop('organ-off')
  }))

  // 用户说话（非系统声音）时打断：识别完成才到这一步，属于“说完再打断”。
  ctx.effect(() => ctx.on('golem/percept', (event) => {
    if (config.interrupt === false) return
    if (event?.source === 'system') return
    if (status.speaking) stop('user')
  }))

  const readBody = (req, limit = 1024 * 1024) => new Promise((resolve, reject) => {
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
    const rest = url.pathname.replace(/^\/golem-language\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await loadConfig()

      if (rest === 'events' && method === 'GET') {
        res.writeHead(200, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        })
        res.write(': connected\n\n')
        clients.add(res)
        const timer = setInterval(() => { try { res.write(': ping\n\n') } catch { /* ignore */ } }, 15000)
        if (typeof timer.unref === 'function') timer.unref()
        req.on('close', () => {
          clearInterval(timer)
          clients.delete(res)
        })
        return
      }

      if (rest === 'state' && method === 'GET') {
        return json(res, 200, {
          ok: true,
          config,
          status,
          clients: clients.size,
          tts: { vits: vits.status(), cache: ttsCache.size },
        })
      }

      if (rest === 'voices' && method === 'GET') {
        return json(res, 200, { ok: true, ...voices() })
      }

      if (rest === 'tts' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const text = String(body.text ?? '').trim()
        if (!text) return json(res, 400, { ok: false, error: 'text 为空' })
        const result = await synthesize(text, body.voice, body.rate)
        res.statusCode = 200
        res.setHeader('content-type', result.contentType)
        res.setHeader('cache-control', 'no-store')
        res.end(result.audio)
        return
      }

      if (rest === 'config') {
        if (method === 'GET') return json(res, 200, { ok: true, config })
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        return json(res, 200, { ok: true, config: await saveConfig(body) })
      }

      if (rest === 'say' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const result = say(String(body.text ?? ''), 'api')
        return json(res, result.ok ? 200 : 400, result)
      }

      if (rest === 'stop' && method === 'POST') {
        return json(res, 200, stop('api'))
      }

      if (rest === 'done' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const target = Number(body.id)
        if (Number.isFinite(target) && target > 0) finishSay(target, 'done', false)
        else if (status.sayId) finishSay(status.sayId, 'done', false)
        return json(res, 200, { ok: true })
      }

      if (rest === 'nerve/start' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        return json(res, 200, { ok: true, ...startNerve(String(body.action || 'say'), body.args || {}) })
      }
      if (rest === 'nerve/decide' && method === 'POST') {
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const result = await decideNerve(String(body.taskId || ''), String(body.decision || 'cancel'))
        return json(res, result.ok ? 200 : 500, { ok: result.ok, ...result })
      }
      if (rest === 'nerve/tasks' && method === 'GET') {
        return json(res, 200, { ok: true, tasks: [...nerveTasks.values()].slice(-20) })
      }
      return json(res, 404, { ok: false, error: `未知接口 /golem-language/api/${rest}` })
    } catch (error) {
      const message = messageOf(error)
      status.lastError = message
      warn(`[golem-language] ${method} /${rest} 失败：${message}`)
      return json(res, 500, { ok: false, error: message })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-language/api', handler: handle }))
    info(`[golem-language] 接口就绪：${child.webServer.getOrigin()}/golem-language/api`)
  })

  ctx.effect(() => () => {
    void vits.dispose()
  })

  info('[golem-language] 已加载：golem/say → 切句 → 播放器')
}
