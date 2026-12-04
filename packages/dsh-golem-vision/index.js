// 戈莱姆视觉器官（简单版）：
//   · 前台窗口：进程名 + 标题，变化时发 golem/percept {kind:'vision'}
//   · 截图：按需截主屏，保存到 %DSH_HOME%/golem-vision/shots，面板可看
//   · 只做背景信息，不触发回答；不自动上传截图

import { execFile } from 'node:child_process'
import { mkdir, readFile, readdir, unlink, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-vision')
const SHOT_DIR = join(DATA_DIR, 'shots')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const WINDOW_SCRIPT = join(HERE, 'vision.ps1')

const DEFAULT_CONFIG = {
  enabled: true,
  intervalMs: 15000,
  screenshot: true,
  maxShots: 20,
  blacklist: [],
}

const messageOf = (error) => (error instanceof Error ? error.message : String(error))

function runScript(args) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', WINDOW_SCRIPT, ...args], {
      timeout: 10000,
      windowsHide: true,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr?.trim() || error.message))
      try { resolve(JSON.parse(stdout.trim())) } catch { reject(new Error(`脚本输出无法解析：${stdout.slice(0, 120)}`)) }
    })
  })
}

export const name = 'golem-vision'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  let powerEnabled = false
  const powerOn = () => {
    try {
      const power = ctx.get('golem.power')
      if (!power) return false
      powerEnabled = power.isOn() !== false
      return powerEnabled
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
    if (!config.enabled) return current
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
          info(`[golem-vision] ${text.slice(0, 60)}`)
        }
      }
      return current
    } catch (error) {
      warn(`[golem-vision] 采集窗口失败：${messageOf(error)}`)
      ctx.emit('golem/feedback', { organ: 'vision', kind: 'percept', status: 'failed', payload: { error: messageOf(error) }, at: Date.now() })
      return current
    }
  }

  async function capture() {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.screenshot) throw new Error('截图已关闭')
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
    void sample({ emit: false })
    timer = setInterval(() => { void sample() }, Math.max(5000, Number(config.intervalMs) || 15000))
    if (typeof timer.unref === 'function') timer.unref()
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
      id: 'dsh-golem-vision',
      interfaceVersion: 'golem.vision/1',
      capabilities: () => ({ window: true, screenshot: config.screenshot !== false }),
      status: () => ({ ok: true, current: current.text, lastShot: lastShot?.name ?? null }),
    })
    if (!registered.ok) { warn(`[golem-vision] 未接入视觉槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('vision', 'dsh-golem-vision'))
  }
  tryRegisterOrgan()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))

  try {
    ctx.provide('golem.vision', {
      interfaceVersion: 'golem.vision/1',
      sample,
      capture,
      last: () => ({ ...current, shot: lastShot }),
    })
  } catch (error) {
    warn(`[golem-vision] 服务暴露失败：${messageOf(error)}`)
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
    const rest = url.pathname.replace(/^\/golem-vision\/api\/?/, '').replace(/\/+$/, '') || 'state'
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
      return json(res, 404, { ok: false, error: `未知接口 /golem-vision/api/${rest}` })
    } catch (error) {
      return json(res, 500, { ok: false, error: messageOf(error) })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-vision/api', handler: handle }))
    info(`[golem-vision] 接口就绪：${child.webServer.getOrigin()}/golem-vision/api`)
  })

  ctx.effect(() => () => stop())
  void loadConfig().then(() => start()).catch((error) => warn(`[golem-vision] 启动失败：${messageOf(error)}`))
  info('[golem-vision] 已加载：窗口感知 + 按需截图')
}
