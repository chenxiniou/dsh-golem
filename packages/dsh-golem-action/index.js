// 戈莱姆行动器官（简单版）：只做白名单里的安全动作。
//   open_url / open_app / write_note / reminder / screenshot
// 每次执行发 golem/action，结束后发 golem/observation，供认知和反思观测。

import { execFile, spawn } from 'node:child_process'
import { mkdir, appendFile, readFile, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { doubaoSend } from './cdp.js'

const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-action')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const NOTES_PATH = join(HOME_DIR, 'golem-notes.md')
const CONTROL_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'control.ps1')
const APP_CATALOG_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'apps.ps1')

const DEFAULT_CONFIG = {
  enabled: true,
  allowedApps: ['notepad', 'calc', 'mspaint', 'explorer', 'msedge'],
  maxHistory: 50,
  reminderMaxHours: 24,
  browserExe: '',
  apps: {
    记事本: 'notepad',
    计算器: 'calc',
    画图: 'mspaint',
    资源管理器: 'explorer',
  },
  processNames: {
    猎豹浏览器: 'liebao',
    豆包: 'Doubao',
    记事本: 'notepad',
    计算器: 'CalculatorApp',
    画图: 'mspaint',
    资源管理器: 'explorer',
  },
  highRiskTools: ['run_command'],
  confirmHighRisk: true,
  doubaoDebugPort: 9333,
}

const TOOL_CATALOG = [
  { name: 'open_url', label: '打开网页', description: '用默认浏览器打开一个网址。', example: { url: 'https://www.bilibili.com' } },
  { name: 'open_app', label: '打开应用', description: '按名称从本机应用清单里启动软件。', example: { name: '豆包' } },
  { name: 'focus_window', label: '切换窗口', description: '把已打开的应用窗口拉到前台。', example: { name: '豆包' } },
  { name: 'type_text', label: '输入文字', description: '把文字输入到指定应用（可直接回车）。', example: { name: '豆包', text: '你好', submit: false } },
  { name: 'send_to_app', label: '给豆包发消息', description: '优先走 CDP：写入、回车、验证并读取回复。', example: { app: '豆包', text: '你好呀，我是七七' } },
  { name: 'screenshot', label: '截图', description: '截当前屏幕，返回图片路径。', example: {} },
  { name: 'write_note', label: '记笔记', description: '追加一条到本机笔记文件。', example: { text: '今天要记得喝水' } },
  { name: 'reminder', label: '定时提醒', description: '到点通过语言器官提醒。', example: { text: '休息一下', minutes: 5 } },
  { name: 'music_play', label: '放歌', description: '通过 lx-music 搜索并播放。', example: { query: '周杰伦 晴天' }, requires: 'music' },
  { name: 'music_control', label: '播放控制', description: '暂停/继续/音量/进度/模式。', example: { action: 'toggle' }, requires: 'music' },
  { name: 'music_next', label: '下一首', description: '按当前播放模式切下一首。', example: {}, requires: 'music' },
  { name: 'music_prev', label: '上一首', description: '按当前播放模式切上一首。', example: {}, requires: 'music' },
]

function classifyError(message) {
  const text = String(message || '')
  if (/音源|源脚本/.test(text)) return 'NO_SOURCE'
  if (/未找到|没找到|找不到|无结果|not found/i.test(text)) return 'NOT_FOUND'
  if (/直链|播放失败|playback/i.test(text)) return 'PLAYBACK_FAILED'
  if (/超时|timeout/i.test(text)) return 'TIMEOUT'
  if (/未知工具/.test(text)) return 'UNKNOWN_TOOL'
  return 'ACTION_FAILED'
}

function normalizeMusicArgs(tool, args) {
  const next = { ...(args || {}) }
  // lx-music 的 music_play：query 和 index 同时存在时 index 会赢。
  // 点歌时 query 才是用户意图，删掉 index，避免“胡广生”被放成播放列表第 1 首。
  if (tool === 'music_play' && String(next.query ?? '').trim()) delete next.index
  return next
}

function musicQueryMatches(current, query) {
  const q = String(query || '').replace(/\s+/g, '').toLowerCase()
  if (!q || !current) return true
  const hay = `${current.name || ''}${current.singer || ''}`.replace(/\s+/g, '').toLowerCase()
  if (hay.includes(q) || q.includes(hay)) return true
  const chars = [...new Set([...q].filter((ch) => /[\u4e00-\u9fffa-z0-9]/i.test(ch)))]
  if (!chars.length) return true
  const hit = chars.filter((ch) => hay.includes(ch)).length
  return hit / chars.length >= 0.5
}

const APP_ALIASES = {
  记事本: 'notepad',
  计算器: 'calc',
  画图: 'mspaint',
  资源管理器: 'explorer',
  浏览器: 'msedge',
  便签: 'notepad',
}

const messageOf = (error) => (error instanceof Error ? error.message : String(error))

export const name = 'golem-action'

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
  const history = []
  const reminders = new Set()
  let catalogCache = { at: 0, data: { apps: [], running: [] } }

  const loadConfig = async () => {
    if (loadedConfig) return
    loadedConfig = true
    await mkdir(DATA_DIR, { recursive: true })
    try {
      const parsed = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
      config = {
        ...DEFAULT_CONFIG,
        ...(parsed && typeof parsed === 'object' ? parsed : {}),
        apps: { ...DEFAULT_CONFIG.apps, ...(parsed?.apps || {}) },
        processNames: { ...DEFAULT_CONFIG.processNames, ...(parsed?.processNames || {}) },
      }
    } catch { /* 默认 */ }
  }

  const saveConfig = async (patch) => {
    await loadConfig()
    const allowed = new Set(Object.keys(DEFAULT_CONFIG))
    for (const [key, value] of Object.entries(patch ?? {})) {
      if (allowed.has(key) && value !== undefined) config[key] = value
    }
    await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8')
    return config
  }

  const record = (entry) => {
    history.unshift(entry)
    if (history.length > (Number(config.maxHistory) || 50)) history.length = config.maxHistory
  }

  const requireAllowed = (name) => {
    const key = String(name || '').trim()
    if (!key) throw new Error('应用名为空')
    if (!(config.allowedApps || []).includes(key)) throw new Error(`应用 ${key} 不在白名单（allowedApps）`)
    return key
  }

  const pendingConfirms = new Map()

  const runControl = (args) => new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', CONTROL_SCRIPT, ...args], {
      timeout: 15000,
      windowsHide: true,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr?.trim() || error.message))
      try { resolve(JSON.parse(stdout.trim())) } catch { resolve({ ok: true, raw: stdout.trim() }) }
    })
  })

  const runCommand = (command) => new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', command], {
      timeout: 20000,
      windowsHide: true,
      encoding: 'utf8',
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr?.trim() || error.message))
      resolve({ stdout: String(stdout || '').slice(-4000) })
    })
  })

  async function scanApps(force = false) {
    const now = Date.now()
    if (!force && catalogCache.at && now - catalogCache.at < 300_000) return catalogCache.data
    try {
      const row = await new Promise((resolve, reject) => {
        execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', APP_CATALOG_SCRIPT], {
          timeout: 20000,
          windowsHide: true,
          encoding: 'utf8',
        }, (error, stdout, stderr) => {
          if (error) return reject(new Error(stderr?.trim() || error.message))
          try { resolve(JSON.parse(stdout.trim())) } catch { reject(new Error('应用清单解析失败')) }
        })
      })
      catalogCache = { at: now, data: { apps: Array.isArray(row.apps) ? row.apps : [], running: Array.isArray(row.running) ? row.running : [] } }
    } catch (error) {
      warn(`[golem-action] 扫描应用失败：${messageOf(error)}`)
    }
    return catalogCache.data
  }

  async function resolveApp(name) {
    const key = String(name || '').trim()
    if (!key) throw new Error('应用名为空')
    const mapped = config.apps?.[key]
    if (mapped) {
      if (/[\\/]/.test(mapped) && !existsSync(mapped)) throw new Error(`应用路径不存在：${mapped}`)
      return { target: mapped, name: key, process: config.processNames?.[key] || key }
    }
    if (existsSync(key)) return { target: key, name: key, process: config.processNames?.[key] || key }

    const catalog = await scanApps()
    const lower = key.toLowerCase()
    const hit = (catalog.apps || []).find((item) => item.name === key || item.name?.toLowerCase() === lower) ||
      (catalog.apps || []).find((item) => item.name?.toLowerCase().includes(lower) || lower.includes(item.name?.toLowerCase() || '\u0000')) ||
      (catalog.running || []).find((item) => item.name?.toLowerCase() === lower || item.process?.toLowerCase() === lower || item.title?.toLowerCase().includes(lower))
    if (hit?.path && existsSync(hit.path)) {
      return { target: hit.path, name: hit.name || key, process: hit.process || hit.name || key }
    }
    if (hit?.process) {
      return { target: hit.process, name: hit.name || key, process: hit.process }
    }

    const exe = APP_ALIASES[key] || key
    requireAllowed(exe)
    return { target: exe, name: key, process: config.processNames?.[key] || key }
  }

  function launch(target, args = []) {
    return new Promise((resolve, reject) => {
      const child = spawn(target, args, { detached: true, stdio: 'ignore' })
      child.once('spawn', () => {
        child.unref()
        resolve({ target, args })
      })
      child.once('error', (error) => reject(new Error(`启动 ${target} 失败：${messageOf(error)}`)))
    })
  }

  async function captureShot() {
    if (!webServer) throw new Error('webServer 未就绪')
    const res = await fetch(webServer.getOrigin() + '/golem-vision/api/capture', { method: 'POST', signal: AbortSignal.timeout(15000) })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.ok === false) throw new Error(data?.error || `截图失败 HTTP ${res.status}`)
    return data.shot
  }

  async function execute(tool, args = {}) {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    if (!config.enabled) throw new Error('行动器官已关闭')
    const highRisk = (config.highRiskTools || []).includes(tool)
    if (highRisk && config.confirmHighRisk !== false && args.confirmed !== true) {
      const token = `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
      pendingConfirms.set(token, { tool, args, at: Date.now() })
      return { ok: false, needConfirm: true, token, message: `${tool} 属于高风险操作，要我做吗？` }
    }
    const started = Date.now()
    ctx.emit('golem/action', { tool, args, at: started })
    let ok = false
    let result = null
    let error = null
    let errorCode = null
    try {
      const MUSIC_TOOLS = new Set(['music_play', 'music_search', 'music_control', 'music_next', 'music_prev', 'music_playlist', 'music_play_song', 'music_profile', 'music_taste'])
      if (MUSIC_TOOLS.has(tool)) {
        const tools = ctx.get('tools')
        const definition = tools && typeof tools.get === 'function' ? tools.get(tool) : null
        if (!definition || typeof definition.execute !== 'function') {
          throw new Error('音乐插件未安装或未启用（lx-music-for-dsh）')
        }
        const musicArgs = normalizeMusicArgs(tool, args)
        result = await definition.execute(musicArgs, { signal: AbortSignal.timeout(30000) })
        if (tool === 'music_play' && musicArgs.query && result?.current && !musicQueryMatches(result.current, musicArgs.query)) {
          // 播放结果和点歌意图完全对不上：再按纯 query 重放一次。
          const retryArgs = { ...musicArgs, result_index: 0 }
          delete retryArgs.index
          const retry = await definition.execute(retryArgs, { signal: AbortSignal.timeout(30000) })
          if (retry?.played) result = { ...retry, retried: true, first: result }
        }
      } else if (tool === 'open_url') {
        const url = String(args.url || '').trim()
        let parsed
        try { parsed = new URL(url) } catch { throw new Error('URL 无效') }
        if (!/^https?:$/.test(parsed.protocol)) throw new Error('只允许 http/https')
        if (config.browserExe && existsSync(config.browserExe)) await launch(config.browserExe, [parsed.toString()])
        else await launch('rundll32', ['url.dll,FileProtocolHandler', parsed.toString()])
        result = { url: parsed.toString(), browser: config.browserExe || 'system' }
      } else if (tool === 'open_app') {
        const app = await resolveApp(args.name)
        const extra = app.name.includes('豆包') ? [`--remote-debugging-port=${config.doubaoDebugPort || 9333}`] : []
        await launch(app.target, extra)
        result = { app: app.name, target: app.target, args: extra }
      } else if (tool === 'focus_window') {
        const app = await resolveApp(args.name)
        const row = await runControl(['-Action', 'focus', '-Name', app.process])
        result = row
      } else if (tool === 'type_text') {
        const app = await resolveApp(args.name)
        const text = String(args.text || '')
        if (!text) throw new Error('输入内容为空')
        const row = await runControl(['-Action', 'type', '-Name', app.process, '-Text', text, ...(args.submit ? ['-Submit'] : [])])
        result = row
      } else if (tool === 'send_to_app') {
        const app = await resolveApp(args.app || args.name)
        const text = String(args.text || '').trim()
        if (!text) throw new Error('发送内容为空')
        const isDoubao = /豆包|doubao/i.test(app.name) || /Doubao\.exe/i.test(app.target)
        if (isDoubao) {
          try {
            const cdp = await doubaoSend({ port: Number(config.doubaoDebugPort) || 9333, text })
            if (!cdp.ok) throw new Error(cdp.error || '豆包没有确认收到')
            result = { ...cdp, app: app.name, text }
          } catch (cdpError) {
            try { await launch(app.target, [`--remote-debugging-port=${config.doubaoDebugPort || 9333}`]) } catch { /* 已在运行 */ }
            await new Promise((resolve) => setTimeout(resolve, 1200))
            const row = await runControl(['-Action', 'type', '-Name', app.process, '-Text', text, '-Submit',
              ...(args.click === false ? [] : ['-Click']),
              ...(args.fit === false ? [] : ['-Fit'])])
            await new Promise((resolve) => setTimeout(resolve, Math.max(800, Number(args.waitMs) || 2500)))
            let shot = null
            try { shot = await captureShot() } catch { /* 截图可选 */ }
            result = { ...row, text, shot, verified: false, cdpError: messageOf(cdpError) }
          }
        } else {
          try { await launch(app.target) } catch { /* 已在运行 */ }
          await new Promise((resolve) => setTimeout(resolve, 1200))
          const row = await runControl(['-Action', 'type', '-Name', app.process, '-Text', text, '-Submit',
            ...(args.click === false ? [] : ['-Click']),
            ...(args.fit === false ? [] : ['-Fit'])])
          await new Promise((resolve) => setTimeout(resolve, Math.max(800, Number(args.waitMs) || 2500)))
          let shot = null
          try { shot = await captureShot() } catch { /* 截图可选 */ }
          result = { ...row, text, shot, verified: false }
        }
      } else if (tool === 'write_note') {
        const text = String(args.text || '').trim()
        if (!text) throw new Error('笔记内容为空')
        await appendFile(NOTES_PATH, `\n- ${new Date().toISOString()} ${text}\n`, 'utf8')
        result = { path: NOTES_PATH, text }
      } else if (tool === 'reminder') {
        const text = String(args.text || '').trim()
        if (!text) throw new Error('提醒内容为空')
        let minutes = Number(args.minutes)
        if (!Number.isFinite(minutes) || minutes <= 0) minutes = 5
        const maxMs = (Number(config.reminderMaxHours) || 24) * 3600 * 1000
        if (minutes * 60000 > maxMs) throw new Error('提醒时间超过上限')
        const timer = setTimeout(() => {
          reminders.delete(timer)
          ctx.emit('golem/say', { text: `提醒你：${text}`, speak: true, anim: true, at: Date.now(), reminder: true })
        }, minutes * 60000)
        if (typeof timer.unref === 'function') timer.unref()
        reminders.add(timer)
        result = { minutes, text }
      } else if (tool === 'screenshot') {
        result = await captureShot()
      } else if (tool === 'run_command') {
        const command = String(args.command || '').trim()
        if (!command) throw new Error('命令为空')
        result = await runCommand(command)
      } else {
        throw new Error(`未知工具：${tool}`)
      }
      ok = true
    } catch (e) {
      error = messageOf(e)
      errorCode = classifyError(error)
    }
    const entry = { at: started, tool, args, ok, result, error, code: errorCode, ms: Date.now() - started }
    record(entry)
    ctx.emit('golem/observation', { ...entry, at: Date.now() })
    ctx.emit('golem/feedback', { organ: 'action', kind: 'action_result', status: ok ? 'ok' : 'failed', payload: entry, code: errorCode || null, at: Date.now() })
    if (ok) info(`[golem-action] ${tool} ok ${entry.ms}ms`)
    else warn(`[golem-action] ${tool} 失败：${error}`)
    return { ok, result, error, code: errorCode, ms: entry.ms }
  }

  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register({
      slot: 'action',
      id: 'dsh-golem-action',
      interfaceVersion: 'golem.action/1',
      capabilities: () => ({ tools: true, openUrl: true, openApp: true, notes: true, reminders: true, screenshot: true, music: Boolean(ctx.get('tools')?.get('music_play')) }),
      status: () => ({ ok: true, runs: history.length, enabled: config.enabled !== false, music: Boolean(ctx.get('tools')?.get('music_play')) }),
    })
    if (!registered.ok) { warn(`[golem-action] 未接入行动槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('action', 'dsh-golem-action'))
  }
  tryRegisterOrgan()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))
  ctx.effect(() => ctx.on('golem/power', (event) => {
    if (event?.enabled === false) pendingConfirms.clear()
  }))

  try {
    ctx.provide('golem.action', {
      interfaceVersion: 'golem.action/1',
      run: (tool, args) => execute(tool, args),
      tools: () => TOOL_CATALOG.map((item) => item.name),
      history: () => history.slice(),
    })
  } catch (error) {
    warn(`[golem-action] 服务暴露失败：${messageOf(error)}`)
  }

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
    const rest = url.pathname.replace(/^\/golem-action\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await loadConfig()
      if (rest === 'state' && method === 'GET') {
        return json(res, 200, { ok: true, config, history: history.slice(0, 20), reminders: reminders.size, pendingConfirms: pendingConfirms.size })
      }
      if (rest === 'tools' && method === 'GET') {
        const music = Boolean(ctx.get('tools')?.get('music_play'))
        const tools = TOOL_CATALOG.map((item) => ({
          ...item,
          available: !item.requires || Boolean(ctx.get('tools')?.get(item.name)),
        }))
        return json(res, 200, { ok: true, tools, music, apps: Object.keys(config.apps || {}) })
      }
      if (rest === 'config') {
        if (method === 'GET') return json(res, 200, { ok: true, config })
        const body = await readBody(req)
        return json(res, 200, { ok: true, config: await saveConfig(body) })
      }
      if (rest === 'apps' && method === 'GET') {
        const catalog = await scanApps(url.searchParams.get('refresh') === '1')
        return json(res, 200, { ok: true, ...catalog })
      }
      if (rest === 'run' && method === 'POST') {
        const body = await readBody(req)
        const result = await execute(String(body.tool || ''), body.args || {})
        if (result.needConfirm) return json(res, 200, { ok: false, ...result })
        return json(res, result.ok ? 200 : 500, { ok: result.ok, ...result })
      }
      if (rest === 'confirm' && method === 'POST') {
        const body = await readBody(req)
        const token = String(body.token || '')
        const pending = pendingConfirms.get(token)
        if (!pending) return json(res, 404, { ok: false, error: '确认已过期' })
        pendingConfirms.delete(token)
        const result = await execute(pending.tool, { ...pending.args, confirmed: true })
        return json(res, result.ok ? 200 : 500, { ok: result.ok, ...result })
      }
      return json(res, 404, { ok: false, error: `未知接口 /golem-action/api/${rest}` })
    } catch (error) {
      return json(res, 500, { ok: false, error: messageOf(error) })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-action/api', handler: handle }))
    info(`[golem-action] 接口就绪：${child.webServer.getOrigin()}/golem-action/api`)
  })

  ctx.effect(() => () => {
    for (const timer of reminders) clearTimeout(timer)
    reminders.clear()
  })

  info('[golem-action] 已加载：白名单工具 + 观察事件')
}
