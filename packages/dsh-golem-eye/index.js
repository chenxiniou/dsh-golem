// 戈莱姆视觉器官（简单版）：
//   · 前台窗口：进程名 + 标题，变化时发 golem/percept {kind:'vision'}
//   · 截图：按需截主屏，保存到 %DSH_HOME%/golem-eye/shots，面板可看
//   · 只做背景信息，不触发回答；不自动上传截图

import { execFile } from 'node:child_process'
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { domSnapshot } from './dom.js'
import { readChat as readChatMessages } from './dom.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-eye')
const SHOT_DIR = join(DATA_DIR, 'shots')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const WINDOW_SCRIPT = join(HERE, 'vision.ps1')
const OCR_SCRIPT = join(HERE, 'ocr.ps1')
const INSPECT_SCRIPT = join(HERE, 'inspect.ps1')

const DEFAULT_CONFIG = {
  enabled: true,
  window: true,
  autoSample: true,
  intervalMs: 15000,
  screenshot: true,
  maxShots: 20,
  blacklist: [],
  ocr: true,
  ocrLanguage: '',
  uia: true,
  uiaDepth: 4,
  dom: true,
  domPort: 9333,
  understand: true,
}

const messageOf = (error) => (error instanceof Error ? error.message : String(error))

function runScript(args, script = WINDOW_SCRIPT) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script, ...args], {
      timeout: 10000,
      windowsHide: true,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr?.trim() || error.message))
      try { resolve(JSON.parse(stdout.trim())) } catch { reject(new Error(`脚本输出无法解析：${stdout.slice(0, 120)}`)) }
    })
  })
}

export const name = 'golem-eye'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const ORGAN_SLOT = 'vision'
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
  let loadedConfig = false
  let webServer = null
  let timer = null
  let current = { text: '', process: '', title: '', at: 0 }
  let lastShot = null

  const loadConfig = async () => {
    if (loadedConfig) return
    loadedConfig = true
    await mkdir(SHOT_DIR, { recursive: true })
    try {
      const parsed = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
      config = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
    } catch { /* 默认 */ }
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

  async function sample({ emit = true } = {}) {
    await loadConfig()
    if (!powerOn()) return current
    if (!config.window) return current
    try {
      const row = await runScript(['-Action', 'window'])
      const process = String(row?.process ?? '')
      const title = String(row?.title ?? '')
      const blocked = (config.blacklist || []).some((item) => process.toLowerCase().includes(String(item).toLowerCase()))
      const text = blocked ? '' : `前台窗口：${process || '未知'}${title ? ' — ' + title : ''}`
      if (text && text !== current.text) {
        current = { text, process, title, at: Date.now() }
        if (emit) {
          ctx.emit('golem/percept', { kind: 'vision', source: 'vision', text, at: Date.now() })
          ctx.emit('golem/feedback', { organ: 'vision', kind: 'percept', status: 'ok', payload: { kind: 'vision', source: 'vision', text }, at: Date.now() })
          info(`[golem-eye] ${text.slice(0, 60)}`)
        }
      }
      return current
    } catch (error) {
      warn(`[golem-eye] 采集窗口失败：${messageOf(error)}`)
      ctx.emit('golem/feedback', { organ: 'vision', kind: 'percept', status: 'failed', payload: { error: messageOf(error) }, at: Date.now() })
      return current
    }
  }

  async function capture({ force = false } = {}) {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!force && !config.screenshot) throw new Error('截图已关闭')
    await mkdir(SHOT_DIR, { recursive: true })
    const name = `shot-${Date.now()}.png`
    const path = join(SHOT_DIR, name)
    const row = await runScript(['-Action', 'shot', '-Path', path])
    lastShot = { name, path, at: Date.now(), width: row?.width ?? null, height: row?.height ?? null }
    const files = (await readdir(SHOT_DIR)).filter((file) => file.endsWith('.png')).sort()
    while (files.length > Math.max(1, Number(config.maxShots) || 20)) {
      const old = files.shift()
      await unlink(join(SHOT_DIR, old)).catch(() => {})
    }
    return lastShot
  }

  function start() {
    if (timer) return
    if (!config.autoSample) return
    void sample({ emit: false })
    timer = setInterval(() => { void sample() }, Math.max(5000, Number(config.intervalMs) || 15000))
    if (typeof timer.unref === 'function') timer.unref()
  }

  async function ocr() {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.ocr) throw new Error('OCR 已关闭')
    const shot = await capture({ force: true })
    const args = ['-Path', shot.path]
    if (config.ocrLanguage) args.push('-Language', String(config.ocrLanguage))
    const row = await runScript(args, OCR_SCRIPT)
    return { ...row, shot }
  }

  async function inspect() {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.uia) throw new Error('UI Automation 已关闭')
    return runScript(['-Depth', String(Math.max(1, Number(config.uiaDepth) || 4)), '-Max', '200'], INSPECT_SCRIPT)
  }

  async function dom() {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.dom) throw new Error('DOM 已关闭')
    return domSnapshot({ port: Math.max(1, Number(config.domPort) || 9333) })
  }

  async function chat({ cursor = 0, timeoutMs = 12000, baseline = false, port, previous = '', stableMs = 2500, stableChecks = 2 } = {}) {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.dom) throw new Error('DOM 已关闭')
    return readChatMessages({ port: Math.max(1, Number(port) || Number(config.domPort) || 9333), cursor, timeoutMs, baseline, previous, stableMs, stableChecks })
  }

  async function understand() {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.understand) throw new Error('视觉理解已关闭')
    const [ocrResult, uiaResult] = await Promise.all([
      config.ocr ? ocr().catch((error) => ({ ok: false, error: messageOf(error), text: '' })) : Promise.resolve({ ok: false, error: 'OCR 已关闭', text: '' }),
      config.uia ? inspect().catch((error) => ({ ok: false, error: messageOf(error), nodes: [] })) : Promise.resolve({ ok: false, error: 'UI Automation 已关闭', nodes: [] }),
    ])
    return {
      ok: true,
      window: current,
      text: String(ocrResult.text || ''),
      controls: (uiaResult.nodes || []).slice(0, 80),
      ocr: { ok: ocrResult.ok !== false, language: ocrResult.language || null },
      uia: { ok: uiaResult.ok !== false, count: (uiaResult.nodes || []).length },
    }
  }

  const nerveTasks = new Map()
  let nerveSeq = 0

  function emitNerve(payload) {
    try { ctx.emit('golem/nerve', { at: Date.now(), organ: 'vision', ...payload }) } catch { /* ignore */ }
  }

  function startNerve(action, args = {}) {
    const taskId = `v${Date.now().toString(36)}${++nerveSeq}`
    const task = { taskId, organ: 'vision', action, args, status: 'running', startedAt: Date.now(), result: null, error: null, issue: null }
    nerveTasks.set(taskId, task)
    emitNerve({ taskId, type: 'progress', phase: 'started', action })
    emitNerve({ taskId, type: 'progress', phase: 'executing', action })
    const run = async () => {
      try {
        const result = action === 'capture' ? { ok: true, shot: await capture() }
          : action === 'ocr' ? await ocr()
            : action === 'uia' ? await inspect()
              : action === 'dom' ? await dom()
                : action === 'chat' ? await chat(args)
                  : await understand()
        task.status = 'done'
        task.result = result
        task.issue = null
        task.finishedAt = Date.now()
        emitNerve({ taskId, type: 'progress', phase: 'finished', action })
        emitNerve({ taskId, type: 'result', ok: true, result })
        return result
      } catch (error) {
        task.status = 'awaiting'
        task.error = messageOf(error)
        task.issue = { message: `视觉 ${action} 失败：${task.error}`, options: ['retry', 'cancel'] }
        emitNerve({ taskId, type: 'issue', action, issue: task.issue })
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
    if (!task) throw new Error('视觉任务不存在')
    if (task.status !== 'awaiting') throw new Error('视觉任务不在等待决策')
    if (decision === 'cancel' || decision === 'deny') {
      task.status = 'cancelled'
      task.finishedAt = Date.now()
      task.resolveDecision?.(null)
      emitNerve({ taskId: task.taskId, type: 'cancelled', action: task.action })
      return { ok: true, status: 'cancelled' }
    }
    task.status = 'running'
    task.issue = null
    const previous = task.resolveDecision
    task.resolveDecision = null
    previous?.(null)
    emitNerve({ taskId: task.taskId, type: 'progress', phase: 'retrying', action: task.action })
    const result = await task.retry()
    return { ok: true, status: task.status, result }
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null }
  }

  // ── 器官注册 ──────────────────────────────────────────────────────────
  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register({
      slot: 'vision',
      id: 'dsh-golem-eye',
      interfaceVersion: 'golem.vision/1',
      capabilities: () => ({ window: config.window !== false, screenshot: config.screenshot !== false, ocr: config.ocr !== false, uia: config.uia !== false, dom: config.dom !== false, chat: config.dom !== false, understand: config.understand !== false, verify: true }),
      status: () => ({ ok: true, current: current.text, lastShot: lastShot?.name ?? null }),
    })
    if (!registered.ok) { warn(`[golem-eye] 未接入视觉槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('vision', 'dsh-golem-eye'))
  }
  tryRegisterOrgan()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))

  try {
    ctx.provide('golem.vision', {
      interfaceVersion: 'golem.vision/1',
      sample,
      capture,
      ocr,
      uia: inspect,
      dom,
      chat,
      understand,
      startNerve,
      decideNerve,
      nerveTasks: () => [...nerveTasks.values()].slice(-20),
      last: () => ({ ...current, shot: lastShot }),
    })
  } catch (error) {
    warn(`[golem-eye] 服务暴露失败：${messageOf(error)}`)
  }

  // ── HTTP ──────────────────────────────────────────────────────────────
  const readBody = (req, limit = 128 * 1024) => new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) return resolve({})
      try { resolve(JSON.parse(raw)) } catch { reject(new Error('JSON 解析失败')) }
    })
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
    const rest = url.pathname.replace(/^\/golem-eye\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await loadConfig()
      if (rest === 'state' && method === 'GET') {
        return json(res, 200, { ok: true, config, current, lastShot, intervalMs: config.intervalMs })
      }
      if (rest === 'config') {
        if (method === 'GET') return json(res, 200, { ok: true, config })
        const body = await readBody(req)
        const next = await saveConfig(body)
        stop(); start()
        return json(res, 200, { ok: true, config: next })
      }
      if (rest === 'sample' && method === 'POST') {
        const row = await sample({ emit: true })
        return json(res, 200, { ok: true, current: row })
      }
      if (rest === 'capture' && method === 'POST') {
        const shot = await capture()
        return json(res, 200, { ok: true, shot })
      }
      if (rest === 'ocr' && method === 'POST') {
        return json(res, 200, { ok: true, ...(await ocr()) })
      }
      if (rest === 'uia' && method === 'POST') {
        return json(res, 200, { ok: true, ...(await inspect()) })
      }
      if (rest === 'dom' && method === 'POST') {
        return json(res, 200, { ok: true, ...(await dom()) })
      }
      if (rest === 'chat' && method === 'POST') {
        const body = await readBody(req)
        return json(res, 200, { ok: true, ...(await chat(body)) })
      }
      if (rest === 'understand' && method === 'POST') {
        return json(res, 200, { ok: true, ...(await understand()) })
      }
      if (rest === 'verify' && method === 'POST') {
        if (!powerOn()) return json(res, 409, { ok: false, error: 'Golems 已关闭' })
        const body = await readBody(req)
        const criteria = Array.isArray(body.criteria) ? body.criteria.map((x) => String(x ?? '').trim()).filter(Boolean) : []
        const row = await sample({ emit: false })
        const hay = String(row?.text || '')
        const missing = criteria.filter((item) => !hay.includes(item))
        return json(res, 200, {
          ok: true,
          matched: criteria.length > 0 && missing.length === 0,
          confidence: criteria.length ? (criteria.length - missing.length) / criteria.length : 0,
          observations: [hay],
          missing,
          evidence: row,
        })
      }
      if (rest === 'shot' && method === 'GET') {
        const name = String(url.searchParams.get('file') ?? '')
        if (!/^shot-\d+\.png$/.test(name)) return json(res, 400, { ok: false, error: '文件名非法' })
        const data = await readFile(join(SHOT_DIR, name))
        res.statusCode = 200
        res.setHeader('content-type', 'image/png')
        res.setHeader('cache-control', 'no-store')
        res.end(data)
        return
      }
      if (rest === 'shots' && method === 'GET') {
        const files = (await readdir(SHOT_DIR)).filter((file) => file.endsWith('.png')).sort().reverse()
        return json(res, 200, { ok: true, shots: files.slice(0, 50) })
      }
      if (rest === 'nerve/start' && method === 'POST') {
        const body = await readBody(req)
        return json(res, 200, { ok: true, ...startNerve(String(body.action || 'look'), body.args || {}) })
      }
      if (rest === 'nerve/decide' && method === 'POST') {
        const body = await readBody(req)
        const result = await decideNerve(String(body.taskId || ''), String(body.decision || 'cancel'))
        return json(res, result.ok ? 200 : 500, { ok: result.ok, ...result })
      }
      if (rest === 'nerve/tasks' && method === 'GET') {
        return json(res, 200, { ok: true, tasks: [...nerveTasks.values()].slice(-20) })
      }
      return json(res, 404, { ok: false, error: `未知接口 /golem-eye/api/${rest}` })
    } catch (error) {
      return json(res, 500, { ok: false, error: messageOf(error) })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-eye/api', handler: handle }))
    info(`[golem-eye] 接口就绪：${child.webServer.getOrigin()}/golem-eye/api`)
  })

  ctx.effect(() => () => stop())
  void loadConfig().then(() => start()).catch((error) => warn(`[golem-eye] 启动失败：${messageOf(error)}`))
  info('[golem-eye] 已加载：窗口感知 + 按需截图')
}
