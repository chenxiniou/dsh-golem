// 戈莱姆行动器官（简单版）：只做白名单里的安全动作。
//   open_url / open_app / write_note / reminder / screenshot
// 每次执行发 golem/action，结束后发 golem/observation，供认知和反思观测。

import { execFile, spawn } from 'node:child_process'
import { AsyncLocalStorage } from 'node:async_hooks'
import { mkdir, appendFile, readFile, writeFile, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { doubaoSend, doubaoSubmit } from './cdp.js'

const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-hand')
const execContext = new AsyncLocalStorage()
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const NOTES_PATH = join(HOME_DIR, 'golem-notes.md')
const CONTROL_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'control.ps1')
const CHAT_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'chat.ps1')
const APP_CATALOG_SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'apps.ps1')

const DEFAULT_CONFIG = {
  enabled: true,
  allowedApps: ['notepad', 'calc', 'mspaint', 'explorer', 'msedge'],
  maxHistory: 50,
  maxOsSteps: 40,
  osStepTimeoutMs: 30000,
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
    QQ: 'QQ',
    微信: 'WeChat',
    记事本: 'notepad',
    计算器: 'CalculatorApp',
    画图: 'mspaint',
    资源管理器: 'explorer',
  },
  highRiskTools: ['run_command'],
  confirmHighRisk: true,
  desktopRequireConfirm: true,
  doubaoDebugPort: 9333,
}

const TOOL_CATALOG = [
  { name: 'open_url', label: '打开网页', description: '用默认浏览器打开一个网址。', example: { url: 'https://www.bilibili.com' } },
  { name: 'open_app', label: '打开应用', description: '按名称从本机应用清单里启动软件。', example: { name: '豆包' } },
  { name: 'focus_window', label: '切换窗口', description: '把已打开的应用窗口拉到前台。', example: { name: '豆包' } },
  { name: 'send_to_app', label: '给豆包发消息', description: '优先走 CDP：写入、回车、验证并读取回复。', example: { app: '豆包', text: '你好呀，我是七七' } },
  { name: 'write_note', label: '记笔记', description: '追加一条到本机笔记文件。', example: { text: '今天要记得喝水' } },
  { name: 'reminder', label: '定时提醒', description: '到点通过语言器官提醒。', example: { text: '休息一下', minutes: 5 } },
  { name: 'music_play', label: '放歌', description: '通过 lx-music 搜索并播放。', example: { query: '周杰伦 晴天' }, requires: 'music' },
  { name: 'music_control', label: '播放控制', description: '暂停/继续/音量/进度/模式。', example: { action: 'toggle' }, requires: 'music' },
  { name: 'music_next', label: '下一首', description: '按当前播放模式切下一首。', example: {}, requires: 'music' },
  { name: 'music_prev', label: '上一首', description: '按当前播放模式切上一首。', example: {}, requires: 'music' },
  { name: 'os_task_start', label: '启动桌面任务', description: '按步骤执行桌面操作；认知负责规划步骤，手负责点击/输入。', example: { goal: '打开记事本并输入', steps: [{ type: 'focus', app: '记事本' }, { type: 'type', app: '记事本', text: '你好' }] } },
  { name: 'os_task_status', label: '桌面任务状态', description: '查看 OS 手任务的进度和结果。', example: { taskId: '' } },
  { name: 'os_task_cancel', label: '取消桌面任务', description: '停止当前 OS 手任务。', example: { taskId: '' } },
  { name: 'desktop_click', label: '桌面点击', description: '按屏幕绝对坐标点击，适合没有控件树的自绘界面。', example: { x: 800, y: 500 } },
  { name: 'desktop_key', label: '桌面按键', description: '聚焦指定应用并发送按键，如 {ENTER}、^V、{TAB}。', example: { app: '豆包', keys: '{ENTER}' } },
  { name: 'desktop_type', label: '桌面输入', description: '向指定应用输入文字，可选回车。', example: { app: '豆包', text: '你好', submit: true } },
  { name: 'desktop_scroll', label: '桌面滚动', description: '在指定屏幕坐标滚动鼠标滚轮。', example: { x: 800, y: 500, delta: -3 } },
  { name: 'desktop_chat_send', label: '桌面聊天发送', description: '通过 UI Automation 找到聊天输入框并发送文字（前台）。', example: { app: '豆包', text: '你好', confirmed: true } },
  { name: 'desktop_chat_read', label: '桌面聊天读取', description: '通过 UI Automation 读取聊天窗口里的文字。', example: { app: '豆包' } },
  { name: 'make_folder', label: '新建文件夹', description: '在桌面新建一个文件夹。', example: { name: '七七' } },
  { name: 'file_read', label: '读文件', description: '读取一个文本文件。', example: { path: 'C:\\Users\\a boy\\Desktop\\note.txt' } },
  { name: 'file_list', label: '列目录', description: '列出目录内容。', example: { path: 'C:\\Users\\a boy\\Desktop' } },
  { name: 'file_write', label: '写文件', description: '写入文本文件；覆盖已有文件需确认。', example: { path: 'C:\\Users\\a boy\\Desktop\\note.txt', content: '你好' } },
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
  if (tool === 'music_play' && /^(随便|随机|随便放|随便来|来一首|放一首|任何|都行)[一首歌]*$/i.test(String(next.query || '').trim())) {
    delete next.query
    delete next.index
  }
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

export const name = 'golem-hand'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const ORGAN_SLOT = 'action'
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
    if (event?.enabled === false) {
      for (const task of osTasks.values()) task.cancelled = true
    }
  }))
  ctx.effect(() => ctx.on('golem/organ-state', (event) => {
    if (event?.slot === 'action' && event?.enabled === false) {
      for (const task of osTasks.values()) task.cancelled = true
    }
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

  const osTasks = new Map()
  let osSeq = 0

  async function runOsTask(task) {
    task.status = 'running'
    task.startedAt = Date.now()
    const nerveTask = {
      taskId: task.id, organ: 'action', tool: 'os_task', action: 'os_task',
      status: 'running', startedAt: Date.now(), result: null, error: null,
    }
    nerveTasks.set(task.id, nerveTask)
    ctx.emit('golem/feedback', {
      organ: 'action',
      kind: 'os_task_progress',
      status: 'running',
      payload: { taskId: task.id, goal: task.goal, step: 0, total: task.steps.length },
      at: Date.now(),
    })
    try {
      for (let i = 0; i < task.steps.length; i++) {
        if (task.cancelled || !powerOn()) throw new Error(task.cancelled ? '任务已取消' : 'Golems 已关闭')
        const step = task.steps[i] || {}
        task.current = i + 1
        const type = String(step.type || '')
        if (type === 'wait') {
          await new Promise((resolve) => setTimeout(resolve, Math.max(0, Number(step.ms) || 500)))
        } else if (type === 'screenshot') {
          task.results.push({ step: i + 1, type, shot: await captureShot() })
        } else if (type === 'focus') {
          task.results.push({ step: i + 1, type, result: await runControl(['-Action', 'focus', '-Name', String(step.app || '')]) })
        } else if (type === 'click') {
          task.results.push({ step: i + 1, type, result: await runControl(['-Action', 'click', '-Name', String(step.app || ''), '-ClickX', String(Number(step.x) || 0.5), '-ClickY', String(Number(step.y) || 0.5)]) })
        } else if (type === 'click_screen') {
          task.results.push({ step: i + 1, type, result: await runControl(['-Action', 'clickAt', '-X', String(Math.round(Number(step.x) || 0)), '-Y', String(Math.round(Number(step.y) || 0))]) })
        } else if (type === 'type') {
          task.results.push({ step: i + 1, type, result: await runControl(['-Action', 'type', '-Name', String(step.app || ''), '-Text', String(step.text || ''), ...(step.submit ? ['-Submit'] : [])]) })
        } else if (type === 'key') {
          task.results.push({ step: i + 1, type, result: await runControl(['-Action', 'key', '-Name', String(step.app || ''), '-Text', String(step.text || '')]) })
        } else {
          throw new Error(`未知步骤：${type || '空'}`)
        }
        ctx.emit('golem/feedback', {
          organ: 'action',
          kind: 'os_task_progress',
          status: 'running',
          payload: { taskId: task.id, goal: task.goal, step: i + 1, total: task.steps.length },
          at: Date.now(),
        })
        try {
          ctx.emit('golem/nerve', {
            organ: 'action', taskId: task.id, type: 'progress', phase: 'step',
            step: i + 1, total: task.steps.length, at: Date.now(),
          })
        } catch { /* ignore */ }
      }
      task.status = 'done'
      task.ok = true
    } catch (error) {
      task.ok = false
      task.error = messageOf(error)
      task.status = task.cancelled ? 'cancelled' : 'failed'
    } finally {
      task.finishedAt = Date.now()
      nerveTask.status = task.ok ? 'done' : (task.cancelled ? 'cancelled' : 'failed')
      nerveTask.result = task
      nerveTask.error = task.ok ? null : (task.error || null)
      nerveTask.finishedAt = task.finishedAt
      try {
        ctx.emit('golem/nerve', {
          organ: 'action', taskId: task.id,
          type: task.ok ? 'result' : (task.cancelled ? 'cancelled' : 'result'),
          ok: !!task.ok, result: task, error: nerveTask.error, at: Date.now(),
        })
      } catch { /* ignore */ }
      ctx.emit('golem/feedback', {
        organ: 'action',
        kind: 'os_task_result',
        status: task.ok ? 'ok' : 'failed',
        code: task.ok ? null : 'ACTION_FAILED',
        payload: task,
        at: Date.now(),
      })
    }
  }

  function startOsTask(goal, steps) {
    const normalized = Array.isArray(steps) ? steps.filter((step) => step && typeof step === 'object') : []
    if (!goal && normalized.length === 0) throw new Error('OS 任务缺少目标或步骤')
    if (normalized.length === 0) throw new Error('OS 任务需要 steps：由认知规划每一步 focus/click/type/key/wait')
    if (normalized.length > (Number(config.maxOsSteps) || 40)) throw new Error(`OS 任务步骤超过上限 ${config.maxOsSteps || 40}`)
    if (osTasks.size > 0) throw new Error('已有 OS 任务在运行，请先查询或取消')
    const task = { id: `os_${++osSeq}_${Date.now().toString(36)}`, goal: String(goal || ''), steps: normalized, status: 'idle', current: 0, results: [], ok: false, error: null, startedAt: 0, finishedAt: 0 }
    osTasks.set(task.id, task)
    void runOsTask(task)
    return { taskId: task.id, status: task.status, total: task.steps.length }
  }

  const requireAllowed = (name) => {
    const key = String(name || '').trim()
    if (!key) throw new Error('应用名为空')
    if (!(config.allowedApps || []).includes(key)) throw new Error(`应用 ${key} 不在白名单（allowedApps）`)
    return key
  }

  const pendingConfirms = new Map()
  const nerveTasks = new Map()
  let nerveSeq = 0

  const emitNerve = (payload) => {
    try { ctx.emit('golem/nerve', { at: Date.now(), ...payload }) } catch { /* ignore */ }
  }

  function startNerve(tool, args = {}) {
    const taskId = `n${Date.now().toString(36)}${++nerveSeq}`
    const task = { taskId, tool, args, status: 'running', startedAt: Date.now(), result: null, error: null, issue: null, controller: new AbortController() }
    nerveTasks.set(taskId, task)
    emitNerve({ taskId, type: 'progress', tool, phase: 'started' })
    emitNerve({ taskId, type: 'progress', tool, phase: 'executing' })
    const finish = (result) => {
      if (task.status === 'cancelled') {
        emitNerve({ taskId, type: 'cancelled', tool })
        return
      }
      if (!result || result.ok === false) {
        if (result?.needConfirm) {
          task.status = 'awaiting'
          task.issue = { message: result.message, token: result.token, options: ['approve', 'deny'] }
          emitNerve({ taskId, type: 'issue', tool, issue: task.issue })
          return
        }
        task.status = 'failed'
        task.error = result?.error || '执行失败'
        task.finishedAt = Date.now()
        emitNerve({ taskId, type: 'result', tool, ok: false, error: task.error })
        return
      }
      task.status = 'done'
      task.result = result
      task.finishedAt = Date.now()
      emitNerve({ taskId, type: 'progress', tool, phase: 'finished' })
      emitNerve({ taskId, type: 'result', tool, ok: true, result })
    }
    Promise.resolve().then(() => execute(tool, args, { signal: task.controller.signal })).then(finish).catch((error) => {
      if (task.status === 'cancelled' || task.controller.signal.aborted) {
        task.status = 'cancelled'
        task.finishedAt = Date.now()
        emitNerve({ taskId, type: 'cancelled', tool })
        return
      }
      task.status = 'failed'
      task.error = messageOf(error)
      task.finishedAt = Date.now()
      emitNerve({ taskId, type: 'result', tool, ok: false, error: task.error })
    })
    return { taskId, status: task.status }
  }

  async function decideNerve(taskId, decision) {
    const task = nerveTasks.get(String(taskId || ''))
    if (!task) throw new Error('任务不存在')
    if (task.status !== 'awaiting') throw new Error('任务不在等待决策')
    if (decision === 'deny' || decision === 'cancel') {
      task.status = 'cancelled'
      task.finishedAt = Date.now()
      emitNerve({ taskId: task.taskId, type: 'cancelled', tool: task.tool })
      return { ok: true, status: task.status }
    }
    task.status = 'running'
    let result
    try {
      result = await execute(task.tool, { ...task.args, confirmed: true }, { signal: task.controller.signal })
    } catch (error) {
      if (task.status === 'cancelled' || task.controller.signal.aborted) {
        task.status = 'cancelled'
        task.finishedAt = Date.now()
        emitNerve({ taskId: task.taskId, type: 'cancelled', tool: task.tool })
        return { ok: true, status: 'cancelled' }
      }
      task.status = 'failed'
      task.error = messageOf(error)
      task.finishedAt = Date.now()
      emitNerve({ taskId: task.taskId, type: 'result', tool: task.tool, ok: false, error: task.error })
      return { ok: false, error: task.error }
    }
    if (task.status === 'cancelled' || task.controller.signal.aborted) {
      task.status = 'cancelled'
      task.finishedAt = Date.now()
      emitNerve({ taskId: task.taskId, type: 'cancelled', tool: task.tool })
      return { ok: true, status: 'cancelled' }
    }
    if (result?.ok === false) {
      task.status = 'failed'
      task.error = result.error || '执行失败'
      task.finishedAt = Date.now()
      emitNerve({ taskId: task.taskId, type: 'result', tool: task.tool, ok: false, error: task.error })
      return { ok: false, error: task.error }
    }
    task.status = 'done'
    task.result = result
    task.finishedAt = Date.now()
    emitNerve({ taskId: task.taskId, type: 'result', tool: task.tool, ok: true, result })
    return { ok: true, status: task.status, result }
  }

  const runControl = (args) => new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', CONTROL_SCRIPT, ...args], {
      timeout: 15000,
      windowsHide: true,
      encoding: 'utf8',
      signal: execContext.getStore()?.signal,
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(stderr?.trim() || error.message))
      try { resolve(JSON.parse(stdout.trim())) } catch { resolve({ ok: true, raw: stdout.trim() }) }
    })
  })

  const runChat = (args) => new Promise((resolve, reject) => {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', CHAT_SCRIPT, ...args], {
      timeout: 20000,
      windowsHide: true,
      encoding: 'utf8',
      signal: execContext.getStore()?.signal,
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
      signal: execContext.getStore()?.signal,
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
      warn(`[golem-hand] 扫描应用失败：${messageOf(error)}`)
    }
    return catalogCache.data
  }

  async function waitDoubaoReady(port = 9333, timeoutMs = 12000) {
    const started = Date.now()
    while (Date.now() - started < timeoutMs) {
      try {
        const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(1500) })
        if (res.ok) {
          const list = await res.json()
          const chat = Array.isArray(list) && list.some((item) => String(item.url || '').includes('doubao-launcher/chat') || String(item.url || '').includes('doubao-chat/chat'))
          if (chat) {
            await new Promise((resolve) => setTimeout(resolve, 1200))
            return { ready: true, port }
          }
        }
      } catch { /* not ready */ }
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    return { ready: false, port }
  }

  async function resolveApp(name) {
    const key = String(name || '').trim()
    if (!key) throw new Error('应用名为空')
    // 豆包走固定进程名，避免应用扫描返回中文窗口名后被当成进程名。
    if (/豆包|doubao/i.test(key)) {
      const processName = config.processNames?.[key] || config.processNames?.['豆包'] || 'Doubao'
      const configured = config.appPaths?.[key] || config.appPaths?.['豆包'] || ''
      const known = configured || (existsSync('D:\\Doubao\\Doubao.exe') ? 'D:\\Doubao\\Doubao.exe' : '')
      if (known) return { target: known, name: key, process: processName }
      return { target: 'explorer.exe', args: ['shell:AppsFolder\\Doubao.ChatApp'], name: key, process: processName }
    }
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
    const res = await fetch(webServer.getOrigin() + '/golem-eye/api/capture', { method: 'POST', signal: execContext.getStore()?.signal || AbortSignal.timeout(15000) })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.ok === false) throw new Error(data?.error || `截图失败 HTTP ${res.status}`)
    return data.shot
  }

  function execute(tool, args = {}, options = {}) {
    return execContext.run({ signal: options.signal }, () => executeInner(tool, args))
  }

  async function executeInner(tool, args = {}) {
    await loadConfig()
    if (!powerOn()) throw new Error('Golems 已关闭')
    const highRisk = (config.highRiskTools || []).includes(tool) ||
      (config.desktopRequireConfirm !== false && ((tool.startsWith('desktop_') && tool !== 'desktop_chat_read') || tool === 'os_task_start' || tool === 'file_write'))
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
      if (tool === 'file_read') {
        const target = String(args.path || '').trim()
        if (!target) throw new Error('path 为空')
        const info = await stat(target)
        if (!info.isFile()) throw new Error('不是文件')
        if (info.size > 500000) throw new Error('文件太大（>500KB）')
        const text = await readFile(target, 'utf8')
        result = { path: target, size: info.size, text }
      } else if (tool === 'file_list') {
        const target = String(args.path || '').trim()
        if (!target) throw new Error('path 为空')
        const rows = await readdir(target, { withFileTypes: true })
        result = {
          path: target,
          items: rows.slice(0, 200).map((row) => ({ name: row.name, type: row.isDirectory() ? 'dir' : 'file' })),
        }
      } else if (tool === 'file_write') {
        const target = String(args.path || '').trim()
        if (!target) throw new Error('path 为空')
        const content = String(args.content ?? '')
        await mkdir(dirname(target), { recursive: true })
        if (args.append === true) await appendFile(target, content, 'utf8')
        else await writeFile(target, content, 'utf8')
        result = { path: target, bytes: Buffer.byteLength(content), append: args.append === true }
      } else if (tool === 'make_folder') {
        const name = String(args.name || args.folder || '').trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/^[. ]+|[. ]+$/g, '')
        if (!name) throw new Error('文件夹名为空')
        const desktop = join(homedir(), 'Desktop')
        const target = join(desktop, name)
        if (!target.startsWith(desktop)) throw new Error('路径越界')
        const existed = existsSync(target)
        await mkdir(target, { recursive: true })
        result = { path: target, name, existed }
      } else if (tool === 'desktop_chat_send') {
        const app = await resolveApp(args.app || args.name)
        const text = String(args.text || '')
        if (!text) throw new Error('发送内容为空')
        result = await runChat(['-Action', 'send', '-Process', app.process, '-Text', text])
      } else if (tool === 'desktop_chat_read') {
        const app = await resolveApp(args.app || args.name)
        result = await runChat(['-Action', 'read', '-Process', app.process, '-Max', '80'])
      } else if (tool === 'desktop_click') {
        const x = Math.round(Number(args.x))
        const y = Math.round(Number(args.y))
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('desktop_click 需要屏幕坐标 x/y')
        result = await runControl(['-Action', 'clickAt', '-X', String(x), '-Y', String(y)])
      } else if (tool === 'desktop_scroll') {
        const x = Math.round(Number(args.x))
        const y = Math.round(Number(args.y))
        const delta = Math.round(Number(args.delta) || -3)
        if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('desktop_scroll 需要屏幕坐标 x/y')
        result = await runControl(['-Action', 'scrollAt', '-X', String(x), '-Y', String(y), '-Delta', String(delta)])
      } else if (tool === 'desktop_key') {
        const app = await resolveApp(args.app || args.name)
        const keys = String(args.keys || '').trim()
        if (!keys) throw new Error('desktop_key 需要 keys')
        result = await runControl(['-Action', 'key', '-Name', app.process, '-Text', keys])
      } else if (tool === 'desktop_type') {
        const app = await resolveApp(args.app || args.name)
        const text = String(args.text || '')
        if (!text) throw new Error('输入内容为空')
        result = await runControl(['-Action', 'type', '-Name', app.process, '-Text', text, ...(args.submit ? ['-Submit'] : [])])
      } else if (tool === 'os_task_start') {
        result = startOsTask(String(args.goal || ''), args.steps)
      } else if (tool === 'os_task_status') {
        const task = osTasks.get(String(args.taskId || ''))
        if (!task) throw new Error('OS 任务不存在')
        result = task
      } else if (tool === 'os_task_cancel') {
        const task = osTasks.get(String(args.taskId || ''))
        if (!task) throw new Error('OS 任务不存在')
        task.cancelled = true
        result = { taskId: task.id, status: 'cancelling' }
      } else if (MUSIC_TOOLS.has(tool)) {
        const tools = ctx.get('tools')
        const definition = tools && typeof tools.get === 'function' ? tools.get(tool) : null
        if (!definition || typeof definition.execute !== 'function') {
          throw new Error('音乐插件未安装或未启用（lx-music-for-dsh）')
        }
        const musicArgs = normalizeMusicArgs(tool, args)
        if (tool === 'music_play' && !String(musicArgs.query || '').trim() && musicArgs.index === undefined) {
          const playlistTool = tools.get('music_playlist')
          if (playlistTool && typeof playlistTool.execute === 'function') {
            const listed = await playlistTool.execute({ action: 'list' }, { signal: AbortSignal.timeout(15000) })
            const list = Array.isArray(listed?.playlist) ? listed.playlist : []
            if (list.length) {
              const pick = list[Math.floor(Math.random() * list.length)]
              result = await definition.execute({ index: pick.index }, { signal: AbortSignal.timeout(30000) })
              result = { ...result, random: true, picked: pick }
            }
          }
        }
        if (!result) result = await definition.execute(musicArgs, { signal: AbortSignal.timeout(30000) })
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
        await launch(app.target, [...(app.args || []), ...extra])
        const ready = app.name.includes('豆包') ? await waitDoubaoReady(config.doubaoDebugPort || 9333) : null
        result = { app: app.name, target: app.target, args: [...(app.args || []), ...extra], ready }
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
            const cdp = args.background === true
              ? await doubaoSubmit({ port: Number(config.doubaoDebugPort) || 9333, text })
              : await doubaoSend({ port: Number(config.doubaoDebugPort) || 9333, text })
            if (!cdp.ok) throw new Error(cdp.error || '豆包没有确认收到')
            result = { ...cdp, app: app.name, text }
          } catch (cdpError) {
            if (args.background === true) throw new Error(`CDP 失败，后台模式不退回键盘：${messageOf(cdpError)}`)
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
    if (ok) info(`[golem-hand] ${tool} ok ${entry.ms}ms`)
    else warn(`[golem-hand] ${tool} 失败：${error}`)
    return { ok, result, error, code: errorCode, ms: entry.ms }
  }

  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register({
      slot: 'action',
      id: 'dsh-golem-hand',
      interfaceVersion: 'golem.action/1',
      capabilities: () => ({ tools: true, openUrl: true, openApp: true, notes: true, reminders: true, screenshot: true, music: Boolean(ctx.get('tools')?.get('music_play')), osHand: true }),
      status: () => ({ ok: true, runs: history.length, enabled: powerOn(), music: Boolean(ctx.get('tools')?.get('music_play')), osTasks: osTasks.size }),
    })
    if (!registered.ok) { warn(`[golem-hand] 未接入行动槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('action', 'dsh-golem-hand'))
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
      listTools: () => TOOL_CATALOG.map((item) => ({
        ...item,
        available: !item.requires || Boolean(ctx.get('tools')?.get(item.name)),
        risk: /run_command|file_write|desktop_click|desktop_key|os_task_start/.test(item.name) ? 'high' : 'normal',
      })),
      cancel: (taskId) => {
        const task = osTasks.get(String(taskId || ''))
        if (!task) {
          const nerve = nerveTasks.get(String(taskId || ''))
          if (!nerve) return false
          nerve.controller?.abort()
          nerve.status = 'cancelled'
          nerve.finishedAt = Date.now()
          emitNerve({ taskId: nerve.taskId, type: 'cancelled', tool: nerve.tool })
          return true
        }
        task.cancelled = true
        const nerve = nerveTasks.get(String(taskId || ''))
        if (nerve) {
          nerve.status = 'cancelled'
          nerve.finishedAt = Date.now()
          emitNerve({ taskId: nerve.taskId, type: 'cancelled', tool: nerve.tool })
        }
        return true
      },
      startNerve,
      decideNerve,
      nerveTasks: () => [...nerveTasks.values()].slice(-20),
      history: () => history.slice(),
    })
  } catch (error) {
    warn(`[golem-hand] 服务暴露失败：${messageOf(error)}`)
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
    const rest = url.pathname.replace(/^\/golem-hand\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await loadConfig()
      if (rest === 'state' && method === 'GET') {
        return json(res, 200, { ok: true, power: powerOn(), music: Boolean(ctx.get('tools')?.get('music_play')), config, history: history.slice(0, 20), reminders: reminders.size, pendingConfirms: pendingConfirms.size })
      }
      if (rest === 'contract' && method === 'GET') {
        const vision = (() => { try { return ctx.get('golem.vision') } catch { return null } })()
        const action = (() => { try { return ctx.get('golem.action') } catch { return null } })()
        const language = (() => { try { return ctx.get('golem.language') } catch { return null } })()
        const reflection = (() => { try { return ctx.get('golem.reflection') } catch { return null } })()
        const visionMethods = ['capture', 'ocr', 'uia', 'dom', 'understand', 'chat']
        return json(res, 200, {
          ok: Boolean(vision && action),
          vision: { available: Boolean(vision), methods: visionMethods.filter((name) => typeof vision?.[name] === 'function') },
          action: { available: Boolean(action), tools: typeof action?.listTools === 'function' ? action.listTools().map((item) => item.name) : [] },
          language: { available: Boolean(language), methods: ['say', 'stop', 'status'].filter((name) => typeof language?.[name] === 'function') },
          reflection: { available: Boolean(reflection), methods: ['status', 'outcomes'].filter((name) => typeof reflection?.[name] === 'function') },
        })
      }
      if (rest === 'nerve/start' && method === 'POST') {
        const body = await readBody(req)
        return json(res, 200, { ok: true, ...startNerve(String(body.tool || ''), body.args || {}) })
      }
      if (rest === 'nerve/decide' && method === 'POST') {
        const body = await readBody(req)
        const result = await decideNerve(String(body.taskId || ''), String(body.decision || 'deny'))
        return json(res, result.ok ? 200 : 500, { ok: result.ok, ...result })
      }
      if (rest === 'nerve/tasks' && method === 'GET') {
        return json(res, 200, { ok: true, tasks: [...nerveTasks.values()].slice(-20) })
      }
      if (rest === 'contract/test' && method === 'GET') {
        const vision = (() => { try { return ctx.get('golem.vision') } catch { return null } })()
        const action = (() => { try { return ctx.get('golem.action') } catch { return null } })()
        const language = (() => { try { return ctx.get('golem.language') } catch { return null } })()
        const reflection = (() => { try { return ctx.get('golem.reflection') } catch { return null } })()
        const expectedVision = ['capture', 'ocr', 'uia', 'dom', 'understand']
        const expectedAction = ['open_app', 'open_url', 'file_read', 'file_write', 'make_folder', 'music_play']
        const visionMissing = expectedVision.filter((name) => typeof vision?.[name] !== 'function')
        const tools = typeof action?.listTools === 'function' ? action.listTools().map((item) => item.name) : []
        const actionMissing = expectedAction.filter((name) => !tools.includes(name))
        const checks = {
          visionService: Boolean(vision),
          actionService: Boolean(action),
          languageService: Boolean(language),
          reflectionService: Boolean(reflection),
          listTools: typeof action?.listTools === 'function',
          startNerve: typeof action?.startNerve === 'function',
          decideNerve: typeof action?.decideNerve === 'function',
          visionNerve: typeof vision?.startNerve === 'function',
          visionDecide: typeof vision?.decideNerve === 'function',
          languageNerve: typeof language?.startNerve === 'function',
          languageDecide: typeof language?.decideNerve === 'function',
          reflectionNerve: typeof reflection?.startNerve === 'function',
          visionMissing,
          actionMissing,
        }
        const ok = Object.entries(checks)
          .filter(([key]) => key !== 'visionMissing' && key !== 'actionMissing')
          .every(([, value]) => value === true) && !visionMissing.length && !actionMissing.length
        return json(res, ok ? 200 : 500, { ok, checks })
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
      return json(res, 404, { ok: false, error: `未知接口 /golem-hand/api/${rest}` })
    } catch (error) {
      return json(res, 500, { ok: false, error: messageOf(error) })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-hand/api', handler: handle }))
    info(`[golem-hand] 接口就绪：${child.webServer.getOrigin()}/golem-hand/api`)
  })

  ctx.effect(() => () => {
    for (const timer of reminders) clearTimeout(timer)
    reminders.clear()
  })

  info('[golem-hand] 已加载：白名单工具 + 观察事件')
}
