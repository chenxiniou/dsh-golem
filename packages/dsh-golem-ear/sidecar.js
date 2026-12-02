// 本地声纹 / 系统声音 sidecar 的进程管理与 HTTP 客户端。
// Python 脚本 voiceprint_server.py 用 sherpa-onnx 做 CAM++ 说话人嵌入，
// 用 soundcard 做 WASAPI 回环采集；只在 127.0.0.1 随机端口监听。

import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-ear')
const VENV_DIR = join(DATA_DIR, '.venv')
const MODEL_DIR = join(DATA_DIR, 'models')
const MODEL_PATH = join(MODEL_DIR, 'campplus.onnx')
const SCRIPT = join(HERE, 'voiceprint_server.py')
const IS_WIN = process.platform === 'win32'
const MODEL_URL = 'https://hf-mirror.com/csukuangfj/speaker-embedding-models/resolve/main/3dspeaker_speech_campplus_sv_zh-cn_16k-common.onnx'

const venvPython = () => (IS_WIN ? join(VENV_DIR, 'Scripts', 'python.exe') : join(VENV_DIR, 'bin', 'python'))

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function run(command, args, { onLine } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true })
    let output = ''
    child.stdout.on('data', (chunk) => {
      const text = chunk.toString()
      output += text
      if (onLine) for (const line of text.split(/\r?\n/)) if (line.trim()) onLine(line.trim())
    })
    child.stderr.on('data', (chunk) => {
      const text = chunk.toString()
      output += text
      if (onLine) for (const line of text.split(/\r?\n/)) if (line.trim()) onLine(line.trim())
    })
    child.on('error', reject)
    child.on('exit', (code) => (code === 0 ? resolve(output) : reject(new Error(`${command} exited ${code}: ${output.slice(-500)}`))))
  })
}

export function createVoiceSidecar(ctx, { log, warn }) {
  const state = {
    phase: 'idle', // idle | installing | downloading | starting | ready | error
    error: null,
    modelBytes: 0,
    modelTotal: 0,
    python: null,
  }
  let child = null
  let port = null
  let starting = null
  let lastUsedAt = 0

  const setPhase = (phase, error = null) => {
    state.phase = phase
    state.error = error
  }

  const systemPython = () => {
    const candidates = []
    if (process.env.GOLEM_EAR_PYTHON) candidates.push(process.env.GOLEM_EAR_PYTHON)
    candidates.push(IS_WIN ? 'py' : 'python3', 'python')
    return candidates
  }

  async function ensureVenv() {
    const py = venvPython()
    if (existsSync(py)) {
      try {
        await run(py, ['-c', 'import sherpa_onnx, soundcard, numpy'])
        return py
      } catch {
        /* 依赖缺失，重装 */
      }
    }
    setPhase('installing')
    const base = systemPython().find(Boolean)
    const args = base === 'py' ? ['-3', '-m', 'venv', VENV_DIR] : ['-m', 'venv', VENV_DIR]
    log?.(`[golem-ear] 创建 Python 环境：${base} ${args.join(' ')}`)
    await run(base, args)
    const py2 = venvPython()
    await run(py2, ['-m', 'pip', 'install', '--upgrade', 'pip', '--quiet'])
    log?.('[golem-ear] 安装 sherpa-onnx / soundcard / numpy（首次需要几分钟）')
    await run(py2, ['-m', 'pip', 'install', 'sherpa-onnx', 'soundcard', 'numpy'])
    state.python = py2
    return py2
  }

  async function ensureModel() {
    try {
      const info = await stat(MODEL_PATH)
      if (info.size > 20 * 1024 * 1024) return
    } catch {
      /* 需要下载 */
    }
    setPhase('downloading')
    await mkdir(MODEL_DIR, { recursive: true })
    log?.('[golem-ear] 下载声纹模型（CAM++，约 28MB）')
    const res = await fetch(MODEL_URL, { signal: AbortSignal.timeout(10 * 60 * 1000) })
    if (!res.ok || !res.body) throw new Error(`模型下载失败：HTTP ${res.status}`)
    const total = Number(res.headers.get('content-length') || 0)
    state.modelTotal = total
    state.modelBytes = 0
    const chunks = []
    for await (const chunk of res.body) {
      chunks.push(chunk)
      state.modelBytes += chunk.length
    }
    await writeFile(MODEL_PATH, Buffer.concat(chunks))
  }

  async function ensureProcess() {
    if (child && port) {
      try {
        const health = await call('/health', { timeout: 1500 })
        if (health.ok) {
          lastUsedAt = Date.now()
          setPhase('ready')
          return port
        }
      } catch {
        /* 重启 */
      }
    }
    if (starting) return starting
    starting = (async () => {
      const py = await ensureVenv()
      await ensureModel()
      setPhase('starting')
      await new Promise((resolve, reject) => {
        const proc = spawn(py, [SCRIPT, '--model', MODEL_PATH], { windowsHide: true })
        child = proc
        let buffer = ''
        const timer = setTimeout(() => reject(new Error('sidecar 启动超时')), 30000)
        const onData = (chunk) => {
          buffer += chunk.toString()
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (line.startsWith('PORT ')) {
              port = Number(line.slice(5).trim())
              clearTimeout(timer)
              resolve()
            }
          }
        }
        proc.stdout.on('data', onData)
        proc.stderr.on('data', (chunk) => log?.(`[golem-ear/py] ${chunk.toString().trim()}`))
        proc.on('exit', () => {
          child = null
          port = null
          if (state.phase !== 'error') setPhase('idle')
        })
        proc.on('error', reject)
      })
      const health = await call('/health', { timeout: 20000 })
      if (!health.ready) throw new Error('声纹模型未就绪')
      setPhase('ready')
      log?.(`[golem-ear] 声纹/回环服务就绪（端口 ${port}，dim=${health.dim}）`)
      return port
    })().catch((error) => {
      setPhase('error', error instanceof Error ? error.message : String(error))
      throw error
    }).finally(() => {
      starting = null
    })
    return starting
  }

  async function call(path, { method = 'GET', body, timeout = 60000 } = {}) {
    if (!port) throw new Error('声纹服务尚未启动')
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      body,
      headers: body ? { 'content-type': 'application/octet-stream' } : undefined,
      signal: AbortSignal.timeout(timeout),
    })
    if (res.status === 204) return null
    const data = await res.json()
    if (!res.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${res.status}`)
    return data
  }

  async function callJson(path, obj) {
    if (!port) throw new Error('声纹服务尚未启动')
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(obj),
      signal: AbortSignal.timeout(60000),
    })
    const data = await res.json()
    if (!res.ok || data?.ok === false) throw new Error(data?.error || `HTTP ${res.status}`)
    return data
  }

  return {
    state,
    ensure: ensureProcess,

    async status() {
      return {
        phase: state.phase,
        error: state.error,
        modelBytes: state.modelBytes,
        modelTotal: state.modelTotal,
        modelReady: existsSync(MODEL_PATH),
        venv: existsSync(venvPython()),
      }
    },

    async embed(wav) {
      await ensureProcess()
      const data = await call('/embed', { method: 'POST', body: wav })
      return data.embedding
    },

    async verify(wav, templates, threshold) {
      await ensureProcess()
      const data = await callJson('/verify', {
        audio: Buffer.from(wav).toString('base64'),
        templates,
        threshold,
      })
      return data
    },

    async loopbackStart() {
      await ensureProcess()
      return call('/loopback/start', { method: 'POST' })
    },

    async loopbackStop() {
      if (!port) return { ok: true }
      try { return await call('/loopback/stop', { method: 'POST' }) } catch { return { ok: false } }
    },

    async loopbackNext(timeout = 20) {
      await ensureProcess()
      const data = await call(`/loopback/next?timeout=${timeout}`, { timeout: (timeout + 10) * 1000 })
      return data ? data.audio : null
    },

    async dispose() {
      try { await this.loopbackStop() } catch { /* ignore */ }
      if (child) {
        try { child.kill() } catch { /* ignore */ }
        child = null
        port = null
      }
    },
  }
}
