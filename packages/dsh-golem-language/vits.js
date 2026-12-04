// 本地 VITS：用 sherpa-onnx 的 Python 绑定跑离线中文合成。
// 复用机器上已有的 Python 环境（优先语言器官自己的 venv，其次耳朵的 venv，最后系统 Python）。

import { spawn } from 'node:child_process'
import { cp, mkdir, readdir, stat } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { homedir } from 'node:os'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-language')
const VITS_DIR = join(DATA_DIR, 'models', 'vits')
const SCRIPT = join(HERE, 'tts_server.py')
const IS_WIN = process.platform === 'win32'
const venvPython = (root) => (IS_WIN ? join(root, 'Scripts', 'python.exe') : join(root, 'bin', 'python'))

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true })
    let output = ''
    child.stdout.on('data', (chunk) => { output += chunk.toString() })
    child.stderr.on('data', (chunk) => { output += chunk.toString() })
    child.on('error', reject)
    child.on('exit', (code) => (code === 0 ? resolve(output) : reject(new Error(`${command} 退出 ${code}：${output.slice(-300)}`))))
  })
}

async function hasModel() {
  try {
    const files = await readdir(VITS_DIR)
    return files.some((f) => f.endsWith('.onnx'))
  } catch {
    return false
  }
}

async function ensureModel() {
  if (await hasModel()) return
  // 复用耳朵已经下好的 VITS 模型（同一份 sherpa 模型），避免重复下载。
  const source = join(HOME_DIR, 'dsh-pet-ear', 'models', 'tts')
  try {
    const info = await stat(source)
    if (info.isDirectory()) {
      await mkdir(VITS_DIR, { recursive: true })
      await cp(source, VITS_DIR, { recursive: true })
      if (await hasModel()) return
    }
  } catch { /* 没有可复制的模型 */ }
  throw new Error('本地 VITS 模型缺失：请把 sherpa-onnx 的 vits-aishell3 模型放进 ' + VITS_DIR)
}

async function pickPython() {
  const candidates = []
  if (process.env.GOLEM_LANGUAGE_PYTHON) candidates.push(process.env.GOLEM_LANGUAGE_PYTHON)
  candidates.push(
    venvPython(join(DATA_DIR, '.venv')),
    venvPython(join(HOME_DIR, 'golem-ear', '.venv')),
  )
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    try {
      await run(candidate, ['-c', 'import sherpa_onnx, numpy'])
      return candidate
    } catch { /* 换下一个 */ }
  }
  for (const candidate of IS_WIN ? ['py', 'python'] : ['python3', 'python']) {
    try {
      await run(candidate, ['-c', 'import sherpa_onnx, numpy'])
      return candidate
    } catch { /* 换下一个 */ }
  }
  throw new Error('本地 VITS 需要 Python + sherpa-onnx；没有找到可用环境')
}

export function createVits({ log }) {
  const state = { phase: 'idle', error: null, port: null, python: null }
  let child = null
  let starting = null

  async function ensure() {
    if (child && state.port) {
      try {
        const res = await fetch(`http://127.0.0.1:${state.port}/health`, { signal: AbortSignal.timeout(1500) })
        if (res.ok) return state.port
      } catch { /* 重启 */ }
    }
    if (starting) return starting
    starting = (async () => {
      state.phase = 'starting'
      await ensureModel()
      const python = await pickPython()
      state.python = python
      setPhaseSafe('starting')
      await new Promise((resolve, reject) => {
        const proc = spawn(python, [SCRIPT, '--model-dir', VITS_DIR], { windowsHide: true })
        child = proc
        let buffer = ''
        const timer = setTimeout(() => reject(new Error('VITS 服务启动超时')), 30000)
        const onData = (chunk) => {
          buffer += chunk.toString()
          const lines = buffer.split(/\r?\n/)
          buffer = lines.pop() ?? ''
          for (const line of lines) {
            if (line.startsWith('PORT ')) {
              state.port = Number(line.slice(5).trim())
              clearTimeout(timer)
              resolve()
            }
          }
        }
        proc.stdout.on('data', onData)
        proc.stderr.on('data', (chunk) => log?.(`[golem-language/vits] ${chunk.toString().trim()}`))
        proc.on('exit', () => {
          child = null
          state.port = null
          state.phase = 'idle'
        })
        proc.on('error', reject)
      })
      const health = await fetch(`http://127.0.0.1:${state.port}/health`, { signal: AbortSignal.timeout(20000) })
      if (!health.ok) throw new Error('VITS 服务健康检查失败')
      state.phase = 'ready'
      log?.(`[golem-language] 本地 VITS 就绪（端口 ${state.port}）`)
      return state.port
    })().catch((error) => {
      state.phase = 'error'
      state.error = error instanceof Error ? error.message : String(error)
      throw error
    }).finally(() => {
      starting = null
    })
    return starting
  }

  function setPhaseSafe(phase) {
    state.phase = phase
  }

  return {
    state,
    status: () => ({
      phase: state.phase,
      error: state.error,
      model: existsSync(VITS_DIR),
      python: state.python,
    }),
    async synthesize(text, speed) {
      await ensure()
      const res = await fetch(`http://127.0.0.1:${state.port}/tts`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text, speed }),
        signal: AbortSignal.timeout(60000),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => null)
        throw new Error(data?.error || `VITS HTTP ${res.status}`)
      }
      return Buffer.from(await res.arrayBuffer())
    },
    async dispose() {
      if (child) {
        try { child.kill() } catch { /* ignore */ }
        child = null
        state.port = null
      }
    },
  }
}
