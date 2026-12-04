// 戈莱姆耳朵（host 半边）：
//   · 麦克风在浏览器端采集，转成 16kHz 单声道 PCM16 WAV 后 POST 到 /golem-ear/api/*；
//   · 识别引擎可换：speechToText（官方本地 SenseVoice）或 pet（借桌宠 /voice/hear）；
//   · 声纹（CAM++，本地 Python sidecar）：注册三句后，麦克风里“不是你”的声音不触发；
//   · 系统声音：本地 WASAPI 回环，默认关闭，由 /ambient 显式开启后才能进认知；
//   · 识别结果按唤醒词过滤后，ctx.emit("golem/percept", { kind:"hearing", text, final:true, source })。
//
// 不回答、不播报——回答归认知器官，播报归显示器（桌宠）。

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createVoiceSidecar } from './sidecar.js'

const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-ear')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const VOICEPRINT_PATH = join(DATA_DIR, 'voiceprint.json')
const PET_ROUTE = '/dsh-pet-7340'

const DEFAULT_CONFIG = {
  engine: 'auto',            // auto | speechToText | pet
  language: 'zh',
  wakeWord: '',
  vadThreshold: 0.02,
  silenceMs: 900,
  minMs: 300,
  maxMs: 30000,
  petProvider: 'deepseek',
  alwaysListen: true,
  vpThreshold: 0.55,         // 声纹相似度门槛
  vpEnabled: true,           // 是否启用声纹过滤
  ambientMinutes: 5,         // 开启系统声音的默认时长
  echoSuppressMs: 2500,      // 她说话后忽略系统声音的时长
  autoLoadLocal: true,       // 启动后自动准备本地识别引擎
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const messageOf = (error) => (error instanceof Error ? error.message : String(error))

export const name = 'golem-ear'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const ORGAN_SLOT = 'hearing'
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
  let petProbe = { at: 0, online: false }
  let localPrepare = null
  let localError = null
  let localPrepareAt = 0
  let localRetryAt = 0

  const status = {
    count: 0,
    lastText: '',
    lastAt: 0,
    lastEngine: '',
    lastSource: 'mic',
    latencyMs: 0,
    lastError: null,
  }
  const history = []

  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register({
      slot: 'hearing',
      id: 'dsh-golem-ear',
      interfaceVersion: 'golem.hearing/1',
      capabilities: () => ({ asr: true, voiceprint: true, ambient: true, wakeWord: !!config.wakeWord }),
      status: () => ({ ok: true, count: status.count, lastError: status.lastError, ambient: ambient.enabled }),
    })
    if (!registered.ok) { warn(`[golem-ear] 未接入听觉槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('hearing', 'dsh-golem-ear'))
  }
  tryRegisterOrgan()
  void (async () => {
    await loadConfig()
    if (config.engine === 'pet' || config.autoLoadLocal === false) return
    for (let i = 0; i < 60; i++) {
      const service = sttService()
      if (service && firstProvider(service)) {
        await ensureLocalEngine(60000)
        return
      }
      await sleep(500)
    }
    warn('[golem-ear] 启动预热：speechToText 服务 30 秒内没有出现')
  })().catch((error) => warn(`[golem-ear] 本地识别预热失败：${messageOf(error)}`))
  ctx.effect(() => {
    const timer = setInterval(() => {
      if (config.autoLoadLocal === false || config.engine === 'pet') return
      const provider = firstProvider(sttService())
      if (provider && provider.preparation?.phase !== 'ready') void ensureLocalEngine(30000)
    }, 60000)
    return () => clearInterval(timer)
  })
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))


  const voiceprint = { templates: [], dim: 0, updatedAt: 0, lastScore: null, lastVerdict: null }
  const ambient = { enabled: false, until: 0, device: null }
  let ambientRunning = false
  let echoUntil = 0

  const sidecar = createVoiceSidecar(ctx, { log: info, warn })

  const loadConfig = async () => {
    if (configLoaded) return
    configLoaded = true
    try {
      const parsed = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
      config = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
      delete config.hotwords
      delete config.aliases
    } catch { /* 默认值 */ }
    try {
      const parsed = JSON.parse(await readFile(VOICEPRINT_PATH, 'utf8'))
      if (Array.isArray(parsed?.templates) && parsed.templates.length > 0) {
        voiceprint.templates = parsed.templates.filter((t) => Array.isArray(t) && t.length > 0)
        voiceprint.dim = Number(parsed.dim) || voiceprint.templates[0]?.length || 0
        voiceprint.updatedAt = Number(parsed.updatedAt) || 0
      }
    } catch { /* 未注册 */ }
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

  const saveVoiceprint = async () => {
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(VOICEPRINT_PATH, JSON.stringify({
      templates: voiceprint.templates,
      dim: voiceprint.dim,
      updatedAt: voiceprint.updatedAt,
    }, null, 0), 'utf8')
  }

  const sttService = () => {
    try { return ctx.get('speechToText') } catch { return undefined }
  }

  const hasStt = () => {
    const service = sttService()
    if (!service) return false
    try {
      const providers = service.snapshot()?.providers ?? []
      return providers.some((p) => !p.preparation || p.preparation.phase === 'ready')
    } catch {
      return false
    }
  }

  function firstProvider(service) {
    try {
      const providers = service?.snapshot?.()?.providers ?? []
      return providers.find((p) => p.id === 'sensevoice-local') || providers[0] || null
    } catch {
      return null
    }
  }

  async function ensureLocalEngine(timeoutMs = 15000) {
    if (!config.autoLoadLocal) return false
    const service = sttService()
    if (!service) return false
    const initial = firstProvider(service)
    if (!initial) return false
    if (initial.preparation?.phase === 'ready') {
      localRetryAt = 0
      return true
    }
    if (Date.now() < localRetryAt) return false
    if (localPrepare) {
      return Promise.race([localPrepare, sleep(Math.max(0, timeoutMs)).then(() => false)])
    }
    localPrepareAt = Date.now()
    localPrepare = (async () => {
      try {
        if (initial.preparation?.phase !== 'loading' && initial.preparation?.phase !== 'downloading') {
          service.prepare(initial.id)
        }
        const started = Date.now()
        while (Date.now() - started < timeoutMs) {
          const provider = firstProvider(service)
          const phase = provider?.preparation?.phase
          if (phase === 'ready') {
            localError = null
            info('[golem-ear] 本地识别引擎已就绪')
            return true
          }
          if (phase === 'failed') {
            localError = provider?.preparation?.message || '本地识别准备失败'
            localRetryAt = Date.now() + 30000
            warn(`[golem-ear] 本地识别准备失败：${localError}`)
            return false
          }
          await sleep(250)
        }
        localError = `本地识别准备超时（${Math.round(timeoutMs / 1000)}s）`
        localRetryAt = Date.now() + 30000
        warn(`[golem-ear] ${localError}`)
        return false
      } catch (error) {
        localError = messageOf(error)
        localRetryAt = Date.now() + 30000
        warn(`[golem-ear] 本地识别准备异常：${localError}`)
        return false
      } finally {
        localPrepare = null
      }
    })()
    return localPrepare
  }

  const petOnline = async () => {
    if (!webServer) return false
    if (Date.now() - petProbe.at < 5000) return petProbe.online
    try {
      const res = await fetch(webServer.getOrigin() + PET_ROUTE + '/state', { signal: AbortSignal.timeout(1200) })
      petProbe = { at: Date.now(), online: res.ok }
    } catch {
      petProbe = { at: Date.now(), online: false }
    }
    return petProbe.online
  }

  const pickEngine = async () => {
    if (config.engine === 'speechToText') {
      if (hasStt() || await ensureLocalEngine(20000)) return 'speechToText'
      throw new Error(`speechToText 引擎不可用：${localError || '请安装并启用官方「语音输入」包'}`)
    }
    if (config.engine === 'pet') {
      if (!(await petOnline())) throw new Error('pet 引擎不可用：桌宠没在运行')
      return 'pet'
    }
    if (hasStt()) return 'speechToText'
    if (await ensureLocalEngine(6000)) return 'speechToText'
    if (await petOnline()) return 'pet'
    throw new Error(`没有可用的识别引擎：${localError || '装/启用官方「语音输入」包，或让桌宠在跑'}`)
  }

  async function transcribeWav(wav) {
    const engine = await pickEngine()
    const started = Date.now()
    let text = ''
    let confidence = null
    if (engine === 'speechToText') {
      const service = sttService()
      const spec = service.resolve({ audio: wav, language: config.language || undefined })
      const transcript = await service.transcribe(spec, AbortSignal.timeout(60000))
      text = String(transcript?.text ?? '')
      const rawConfidence = Number(transcript?.confidence ?? transcript?.score)
      if (Number.isFinite(rawConfidence)) confidence = rawConfidence
    } else {
      const res = await fetch(webServer.getOrigin() + PET_ROUTE + '/voice/hear', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          audio: Buffer.from(wav).toString('base64'),
          ...(config.petProvider ? { provider: config.petProvider } : {}),
        }),
        signal: AbortSignal.timeout(60000),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || data?.ok === false) throw new Error(data?.error?.message ?? data?.message ?? `HTTP ${res.status}`)
      text = String(data?.text ?? '')
      const rawConfidence = Number(data?.confidence ?? data?.score)
      if (Number.isFinite(rawConfidence)) confidence = rawConfidence
    }
    return { text, engine, latencyMs: Date.now() - started, confidence }
  }

  function publish(text, engine, latencyMs, source = 'mic', confidence = null) {
    if (!powerOn()) return { emitted: false, reason: 'power-off' }
    const raw = String(text ?? '').trim()
    if (!raw) return { emitted: false, reason: 'empty' }
    const wake = String(config.wakeWord ?? '').trim()
    if (wake && !raw.includes(wake)) return { emitted: false, reason: 'wake-word' }
    const spoken = wake ? raw.split(wake).join('').trim() : raw
    if (!spoken) return { emitted: false, reason: 'empty' }
    ctx.emit('golem/percept', {
      kind: 'hearing',
      source,
      text: spoken,
      rawText: raw,
      final: true,
      engine,
      latencyMs,
      confidence: Number.isFinite(confidence) ? confidence : null,
      at: Date.now(),
    })
    ctx.emit('golem/feedback', {
      organ: 'hearing',
      kind: 'transcript',
      status: 'ok',
      payload: { text: spoken, rawText: raw, source, engine, latencyMs, confidence: Number.isFinite(confidence) ? confidence : null, final: true },
      at: Date.now(),
    })
    return { emitted: true, text: spoken }
  }

  function remember(text, engine, latencyMs, source = 'mic') {
    status.count += 1
    status.lastText = text
    status.lastAt = Date.now()
    status.lastEngine = engine
    status.lastSource = source
    status.latencyMs = latencyMs
    status.lastError = null
    history.push({ text, engine, latencyMs, source, at: status.lastAt })
    while (history.length > 20) history.shift()
  }

  async function verifySpeaker(wav) {
    if (!wav || voiceprint.templates.length === 0) return { skipped: true }
    if (config.vpEnabled === false) return { skipped: true, disabled: true }
    try {
      const result = await sidecar.verify(wav, voiceprint.templates, Number(config.vpThreshold) || 0.55)
      voiceprint.lastScore = Number(result.score)
      voiceprint.lastVerdict = !!result.match
      return { skipped: false, score: voiceprint.lastScore, match: voiceprint.lastVerdict }
    } catch (error) {
      warn(`[golem-ear] 声纹校验失败（本次放行）：${messageOf(error)}`)
      voiceprint.lastVerdict = null
      return { skipped: true, error: messageOf(error) }
    }
  }

  async function stopAmbient(reason = 'off') {
    ambient.enabled = false
    ambient.until = 0
    try { await sidecar.loopbackStop() } catch { /* ignore */ }
    info(`[golem-ear] 系统声音已停止（${reason}）`)
  }

  async function ambientLoop() {
    if (ambientRunning) return
    ambientRunning = true
    try {
      while (ambient.enabled) {
        if (Date.now() >= ambient.until) {
          await stopAmbient('timeout')
          break
        }
        let payload = null
        try {
          payload = await sidecar.loopbackNext(15)
        } catch (error) {
          warn(`[golem-ear] 系统声音采集失败：${messageOf(error)}`)
          await sleep(1500)
          continue
        }
        if (!payload) continue
        if (Date.now() < echoUntil) continue
        const wav = Buffer.from(payload, 'base64')
        let result
        try {
          result = await transcribeWav(wav)
        } catch (error) {
          warn(`[golem-ear] 系统声音识别失败：${messageOf(error)}`)
          continue
        }
        if (!result.text || Date.now() < echoUntil) continue
        remember(result.text, result.engine, result.latencyMs, 'system')
        publish(result.text, result.engine, result.latencyMs, 'system')
      }
    } finally {
      ambientRunning = false
    }
  }

  async function startAmbient(minutes) {
    const span = Math.max(1, Number(minutes) || Number(config.ambientMinutes) || 5)
    try {
      const started = await sidecar.loopbackStart()
      ambient.enabled = true
      ambient.until = Date.now() + span * 60 * 1000
      ambient.device = started?.device ?? null
      info(`[golem-ear] 系统声音已开启 ${span} 分钟（${ambient.device ?? '默认扬声器回环'}）`)
      void ambientLoop()
      return { ok: true, until: ambient.until, device: ambient.device }
    } catch (error) {
      ambient.enabled = false
      throw error
    }
  }

  const readBody = (req, limit = 8 * 1024 * 1024) => new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) { reject(new Error('音频太大')); req.destroy(); return }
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

  const audioOf = async (req) => {
    const raw = await readBody(req)
    if (String(req.headers['content-type'] ?? '').includes('application/json')) {
      const body = JSON.parse(raw.toString('utf8') || '{}')
      return Buffer.from(String(body.audio ?? ''), 'base64')
    }
    return raw
  }

  async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const rest = url.pathname.replace(/^\/golem-ear\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await loadConfig()

      if (rest === 'state' && method === 'GET') {
        const service = sttService()
        let providers = []
        try { providers = service?.snapshot().providers ?? [] } catch { providers = [] }
        const provider = providers[0]
        if (config.autoLoadLocal !== false && config.engine !== 'pet' && provider && provider.preparation?.phase !== 'ready' && Date.now() >= localRetryAt) {
          void ensureLocalEngine(60000)
        }
        return json(res, 200, {
          ok: true,
          config,
          engines: { speechToText: hasStt(), pet: await petOnline() },
          power: powerOn(),
          local: { preparing: !!localPrepare, error: localError, autoLoad: config.autoLoadLocal !== false },
          providers,
          status,
          history,
          voiceprint: {
            count: voiceprint.templates.length,
            dim: voiceprint.dim,
            updatedAt: voiceprint.updatedAt,
            threshold: Number(config.vpThreshold) || 0.55,
            lastScore: voiceprint.lastScore,
            lastVerdict: voiceprint.lastVerdict,
            sidecar: await sidecar.status(),
          },
          ambient: { enabled: ambient.enabled, until: ambient.until, device: ambient.device },
        })
      }

      if (rest === 'config') {
        if (method === 'GET') return json(res, 200, { ok: true, config })
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        const next = await saveConfig(body)
        info(`[golem-ear] 配置已更新：engine=${next.engine} lang=${next.language} wake=${next.wakeWord || '（无）'}`)
        return json(res, 200, { ok: true, config: next })
      }

      if (rest === 'chunk' && method === 'POST') {
        const wav = await audioOf(req)
        if (!wav.length) return json(res, 400, { ok: false, error: '音频为空' })
        const result = await transcribeWav(wav)
        return json(res, 200, { ok: true, ...result })
      }

      // 提交整句：text 在 query，音频在 body（用于声纹）。先校验说话人，再决定是否发事件。
      if (rest === 'commit' && method === 'POST') {
        if (!powerOn()) return json(res, 409, { ok: false, error: 'Golems 已关闭' })
        const text = String(url.searchParams.get('text') ?? '').trim()
        const source = String(url.searchParams.get('source') ?? 'mic')
        const confidence = Number(url.searchParams.get('confidence'))
        if (!text) return json(res, 400, { ok: false, error: 'text 为空' })
        const wav = await readBody(req).catch(() => Buffer.alloc(0))
        let verdict = { skipped: true }
        if (source !== 'system') verdict = await verifySpeaker(wav)
        if (verdict.skipped === false && !verdict.match) {
          remember(text, 'chunked', 0, source)
          return json(res, 200, { ok: true, emitted: false, reason: 'speaker', score: verdict.score, text })
        }
        remember(text, 'chunked', 0, source)
        const emitted = publish(text, 'chunked', 0, source, Number.isFinite(confidence) ? confidence : null)
        info(`[golem-ear] commit(${source}) ← ${text.slice(0, 40)}${emitted.emitted ? '' : '（未触发）'}`)
        return json(res, 200, { ok: true, ...emitted, score: verdict.score ?? null })
      }

      if (rest === 'transcribe' && method === 'POST') {
        if (!powerOn()) return json(res, 409, { ok: false, error: 'Golems 已关闭' })
        const wav = await audioOf(req)
        if (!wav.length) return json(res, 400, { ok: false, error: '音频为空' })
        const result = await transcribeWav(wav)
        const verdict = await verifySpeaker(wav)
        if (verdict.skipped === false && !verdict.match) {
          remember(result.text, result.engine, result.latencyMs, 'mic')
          return json(res, 200, { ok: true, ...result, emitted: false, reason: 'speaker', score: verdict.score })
        }
        remember(result.text, result.engine, result.latencyMs, 'mic')
        const emitted = publish(result.text, result.engine, result.latencyMs, 'mic', result.confidence)
        return json(res, 200, { ok: true, ...result, ...emitted, score: verdict.score ?? null })
      }

      if (rest === 'voiceprint' && method === 'GET') {
        return json(res, 200, {
          ok: true,
          count: voiceprint.templates.length,
          dim: voiceprint.dim,
          updatedAt: voiceprint.updatedAt,
          threshold: Number(config.vpThreshold) || 0.55,
          lastScore: voiceprint.lastScore,
          lastVerdict: voiceprint.lastVerdict,
          sidecar: await sidecar.status(),
        })
      }

      if (rest === 'voiceprint/setup' && method === 'POST') {
        void sidecar.ensure().catch((error) => warn(`[golem-ear] 声纹服务启动失败：${messageOf(error)}`))
        return json(res, 200, { ok: true, sidecar: await sidecar.status() })
      }

      if (rest === 'voiceprint/enroll' && method === 'POST') {
        const wav = await audioOf(req)
        if (!wav.length) return json(res, 400, { ok: false, error: '音频为空' })
        const embedding = await sidecar.embed(wav)
        let best = null
        for (const template of voiceprint.templates) {
          const a = embedding
          const b = template
          let dot = 0, na = 0, nb = 0
          for (let i = 0; i < a.length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i] }
          const score = dot / Math.sqrt(na * nb)
          best = best === null ? score : Math.max(best, score)
        }
        voiceprint.templates.push(embedding)
        if (voiceprint.templates.length > 5) voiceprint.templates.shift()
        voiceprint.dim = embedding.length
        voiceprint.updatedAt = Date.now()
        await saveVoiceprint()
        info(`[golem-ear] 声纹已收录 ${voiceprint.templates.length} 条${best === null ? '' : `（与已有模板最高 ${best.toFixed(2)}）`}`)
        return json(res, 200, {
          ok: true,
          count: voiceprint.templates.length,
          dim: voiceprint.dim,
          score: best,
        })
      }

      if (rest === 'voiceprint' && method === 'DELETE') {
        voiceprint.templates = []
        voiceprint.dim = 0
        voiceprint.updatedAt = 0
        voiceprint.lastScore = null
        voiceprint.lastVerdict = null
        await saveVoiceprint()
        return json(res, 200, { ok: true })
      }

      if (rest === 'voiceprint/test' && method === 'POST') {
        const wav = await audioOf(req)
        if (!wav.length) return json(res, 400, { ok: false, error: '音频为空' })
        const verdict = await verifySpeaker(wav)
        return json(res, 200, { ok: true, ...verdict })
      }

      if (rest === 'ambient') {
        if (method === 'GET') return json(res, 200, { ok: true, ...ambient })
        const body = JSON.parse((await readBody(req)).toString('utf8') || '{}')
        if (body.enabled === false) {
          await stopAmbient('api')
          return json(res, 200, { ok: true, enabled: false })
        }
        const result = await startAmbient(body.minutes)
        return json(res, 200, { ok: true, enabled: true, ...result })
      }

      if (rest === 'prepare' && method === 'POST') {
        const service = sttService()
        if (!service) return json(res, 409, { ok: false, error: 'speechToText 不可用' })
        const providerId = service.snapshot().providers?.[0]?.id
        if (!providerId) return json(res, 409, { ok: false, error: '没有注册识别提供者' })
        service.prepare(providerId)
        return json(res, 200, { ok: true, providerId, snapshot: service.snapshot() })
      }

      return json(res, 404, { ok: false, error: `未知接口 /golem-ear/api/${rest}` })
    } catch (error) {
      const message = messageOf(error)
      status.lastError = message
      warn(`[golem-ear] ${method} /${rest} 失败：${message}`)
      return json(res, 500, { ok: false, error: message })
    }
  }

  // 她说话时，系统回环会拾到她自己的声音：短暂忽略，避免自问自答。
  ctx.effect(() => ctx.on('golem/say', () => {
    echoUntil = Date.now() + (Number(config.echoSuppressMs) || 2500)
  }))

  ctx.effect(() => ctx.on('golem/power', (event) => {
    if (event?.enabled !== false) return
    void stopAmbient('power').catch(() => {})
    void sidecar.loopbackStop().catch(() => {})
  }))

  ctx.effect(() => ctx.on('golem/organ-state', (event) => {
    if (event?.slot !== 'hearing' || event?.enabled !== false) return
    void stopAmbient('organ-off').catch(() => {})
    void sidecar.loopbackStop().catch(() => {})
  }))

  ctx.effect(() => () => {
    void stopAmbient('dispose')
    void sidecar.dispose()
  })

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-ear/api', handler: handle }))
    info(`[golem-ear] 接口就绪：${child.webServer.getOrigin()}/golem-ear/api`)
  })

  info('[golem-ear] 已加载：分块识别 · 声纹校验 · 系统声音（默认关）')
}
