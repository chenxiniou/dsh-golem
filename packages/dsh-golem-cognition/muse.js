// 思绪：让她在没有被叫到的时候，偶尔自己冒出一个念头。
// 触发：对话结束后 + 长空闲；冷却后按概率触发；被忽略会降低后续概率。
// 投放：golem/say（muse:true），桌宠冒泡、语言器官按配置出声；回应后视为 engaged。

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const DAY = 24 * 60 * 60 * 1000
const RESPONSE_WINDOW = 120_000

const messageOf = (error) => (error instanceof Error ? error.message : String(error))
const clamp = (n, min, max) => Math.max(min, Math.min(max, n))

function tokens(text) {
  const out = new Set()
  const value = String(text || '').toLowerCase()
  for (const word of value.match(/[a-z0-9_]{2,}/g) || []) out.add(word)
  for (const run of value.match(/[\u4e00-\u9fff]+/g) || []) {
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2))
  }
  return out
}
function overlap(a, b) {
  if (!a.size || !b.size) return 0
  let hit = 0
  for (const token of a) if (b.has(token)) hit++
  return hit / Math.sqrt(a.size * b.size)
}
const dateKey = (date = new Date()) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
const pad = (n) => String(n).padStart(2, '0')

export function createMuse({ dir, getConfig, store, generate, info, warn, emit, isBusy }) {
  const path = join(dir, 'muse.json')
  const data = {
    lastMuseAt: 0,
    lastActivityAt: Date.now(),
    dailyDate: '',
    dailyCount: 0,
    multiplier: 1,
    ignoredStreak: 0,
    pending: null,
    thoughts: [],
  }
  let loaded = false
  let interval = null
  let responseTimer = null

  async function load() {
    if (loaded) return
    loaded = true
    await mkdir(dir, { recursive: true })
    try {
      const parsed = JSON.parse(await readFile(path, 'utf8'))
      if (parsed && typeof parsed === 'object') {
        if (Array.isArray(parsed.thoughts)) data.thoughts = parsed.thoughts.slice(-100)
        for (const key of ['lastMuseAt', 'lastActivityAt', 'dailyDate', 'dailyCount', 'multiplier', 'ignoredStreak']) {
          if (parsed[key] !== undefined) data[key] = parsed[key]
        }
      }
    } catch { /* 首次 */ }
  }

  async function save() {
    try {
      await mkdir(dir, { recursive: true })
      await writeFile(path, JSON.stringify({
        lastMuseAt: data.lastMuseAt,
        lastActivityAt: data.lastActivityAt,
        dailyDate: data.dailyDate,
        dailyCount: data.dailyCount,
        multiplier: data.multiplier,
        ignoredStreak: data.ignoredStreak,
        thoughts: data.thoughts.slice(-100),
      }, null, 0), 'utf8')
    } catch (error) {
      warn(`[golem-cognition] 思绪落盘失败：${messageOf(error)}`)
    }
  }

  const cfg = () => {
    const value = getConfig() || {}
    return {
      enabled: value.museEnabled !== false,
      voice: value.museVoice !== false,
      dailyMax: clamp(Number(value.museDailyMax) || 4, 1, 10),
      cooldownMs: clamp(Number(value.museCooldownMs) || 3600000, 1800000, 5400000),
      minIdleMs: clamp(Number(value.museMinIdleMs) || 600000, 300000, 3600000),
      probability: clamp(Number(value.museProbability) || 0.25, 0.05, 0.6),
      quiet: value.museQuiet !== false,
      voiceAllowed: value.museVoice !== false,
    }
  }

  function inQuietHours(now = new Date()) {
    if (!cfg().quiet) return false
    const hour = now.getHours()
    return hour >= 23 || hour < 8
  }

  function resetDaily() {
    const key = dateKey()
    if (data.dailyDate !== key) {
      data.dailyDate = key
      data.dailyCount = 0
    }
  }

  function buildPrompt(idleMs) {
    const state = store.data.state
    const stable = getConfig()?.stable || {}
    const recent = store.data.working.recent.slice(-6)
    const seed = recent.map((m) => m.text).join(' ')
    const memory = seed ? store.retrieve(seed, { topK: 3 }) : []
    const experience = seed ? store.retrieveExperience(seed, 2) : []
    const now = new Date()
    const idleMin = Math.round(idleMs / 60000)
    return [
      String(getConfig()?.persona || '').trim(),
      `现在是 ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}。`,
      `已经 ${idleMin} 分钟没人跟你说话了。你不是在回答，只是自己冒出一个念头。`,
      `瞬时状态：精力 ${state.energy.toFixed(2)}，专注 ${state.focus.toFixed(2)}，心情 ${state.mood.toFixed(2)}。`,
      stable.name ? `对方称呼：${stable.name}。` : '',
      recent.length ? '最近对话：\n' + recent.map((m) => (m.role === 'user' ? '对方：' : '你：') + m.text).join('\n') : '',
      memory.length ? '相关记忆：\n' + memory.map((m) => `- ${m.text}`).join('\n') : '',
      experience.length ? '可参考经验：\n' + experience.map((e) => `- ${e.lesson}`).join('\n') : '',
      '只输出 JSON：{"kind":"association|care|question|idea|need","text":"...","speak":true}。',
      '要求：一到两句口语；必须落在一个具体的人、事、记忆或时间上；不编造现实经历；不施压、不索取、不重复；可以表达自己的情绪或需要，但不要操控。',
    ].filter(Boolean).join('\n\n')
  }

  function parseThought(raw) {
    const text = String(raw || '').trim()
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(text.slice(start, end + 1))
        if (parsed && typeof parsed.text === 'string' && parsed.text.trim()) {
          return {
            kind: String(parsed.kind || 'idea'),
            text: parsed.text.trim().slice(0, 160),
            speak: parsed.speak !== false,
          }
        }
      } catch { /* 继续兜底 */ }
    }
    if (text && text.length <= 160) return { kind: 'idea', text, speak: true }
    return null
  }

  async function produce(force = false) {
    await load()
    const config = cfg()
    if (!config.enabled && !force) return { ok: false, error: '思绪已关闭' }
    if (!force) {
      if (isBusy?.()) return { ok: false, skipped: 'busy' }
      if (data.pending) return { ok: false, skipped: 'pending' }
      if (inQuietHours()) return { ok: false, skipped: 'quiet' }
      const idle = Date.now() - data.lastActivityAt
      if (idle < config.minIdleMs) return { ok: false, skipped: 'not-idle' }
      if (Date.now() - data.lastMuseAt < config.cooldownMs) return { ok: false, skipped: 'cooldown' }
      resetDaily()
      if (data.dailyCount >= config.dailyMax) return { ok: false, skipped: 'daily-max' }
      const probability = clamp(config.probability * data.multiplier, 0.02, 0.8)
      if (Math.random() > probability) return { ok: false, skipped: 'probability' }
    }
    try {
      const result = await generate(buildPrompt(Date.now() - data.lastActivityAt), '（没有新消息，自己冒出一个念头）', { kind: 'quick' })
      const thought = parseThought(result.text)
      if (!thought) return { ok: false, error: '想法解析失败' }
      const duplicate = data.thoughts.slice(-10).some((item) => overlap(tokens(item.text), tokens(thought.text)) > 0.55)
      if (duplicate) return { ok: false, skipped: 'duplicate' }
      const record = {
        id: `mu${Date.now().toString(36)}`,
        at: Date.now(),
        kind: thought.kind,
        text: thought.text,
        speak: config.voice && thought.speak,
        status: 'surfaced',
        responded: false,
      }
      data.thoughts.push(record)
      if (data.thoughts.length > 100) data.thoughts = data.thoughts.slice(-100)
      data.lastMuseAt = Date.now()
      data.lastActivityAt = Date.now()
      resetDaily()
      data.dailyCount += 1
      data.pending = { id: record.id, at: Date.now() }
      await save()
      emit({
        text: record.text,
        speak: record.speak,
        anim: true,
        muse: true,
        thoughtId: record.id,
        at: Date.now(),
      })
      info(`[golem-cognition] 冒出想法（${record.kind}）：${record.text.slice(0, 40)}`)
      if (responseTimer) clearTimeout(responseTimer)
      responseTimer = setTimeout(() => { void markIgnored() }, RESPONSE_WINDOW)
      if (typeof responseTimer.unref === 'function') responseTimer.unref()
      return { ok: true, thought: record }
    } catch (error) {
      warn(`[golem-cognition] 生成想法失败：${messageOf(error)}`)
      return { ok: false, error: messageOf(error) }
    }
  }

  async function markEngaged() {
    if (!data.pending) return
    const id = data.pending.id
    data.pending = null
    data.multiplier = 1
    data.ignoredStreak = 0
    const record = data.thoughts.find((item) => item.id === id)
    if (record) { record.responded = true; record.status = 'engaged' }
    if (responseTimer) { clearTimeout(responseTimer); responseTimer = null }
    await save()
  }

  async function markIgnored() {
    if (!data.pending) return
    const id = data.pending.id
    data.pending = null
    data.ignoredStreak += 1
    data.multiplier = clamp(data.multiplier * 0.85, 0.4, 1)
    const record = data.thoughts.find((item) => item.id === id)
    if (record) { record.responded = false; record.status = 'ignored' }
    if (responseTimer) { clearTimeout(responseTimer); responseTimer = null }
    await save()
    info(`[golem-cognition] 想法被忽略，后续概率 ×${data.multiplier.toFixed(2)}`)
  }

  function onPercept(text, source) {
    if (!text) return
    data.lastActivityAt = Date.now()
    if (source !== 'system' && data.pending) void markEngaged()
  }

  function afterTalk() {
    data.lastActivityAt = Date.now()
  }

  function tick() {
    if (!cfg().enabled) return
    void produce(false).catch((error) => warn(`[golem-cognition] 思绪 tick 失败：${messageOf(error)}`))
  }

  function start() {
    if (interval) return
    interval = setInterval(tick, 60_000)
    if (typeof interval.unref === 'function') interval.unref()
  }

  function stop() {
    if (interval) { clearInterval(interval); interval = null }
    if (responseTimer) { clearTimeout(responseTimer); responseTimer = null }
  }

  async function status() {
    await load()
    const config = cfg()
    return {
      config: {
        enabled: config.enabled,
        voice: config.voice,
        dailyMax: config.dailyMax,
        cooldownMs: config.cooldownMs,
        minIdleMs: config.minIdleMs,
        probability: config.probability,
        quiet: config.quiet,
      },
      metrics: {
        dailyCount: data.dailyCount,
        dailyDate: data.dailyDate,
        multiplier: Number(data.multiplier.toFixed(2)),
        ignoredStreak: data.ignoredStreak,
        lastMuseAt: data.lastMuseAt,
        lastActivityAt: data.lastActivityAt,
        pending: data.pending,
      },
      thoughts: data.thoughts.slice(-50).reverse(),
    }
  }

  async function clearHistory() {
    data.thoughts = []
    await save()
  }

  return { load, start, stop, tick, produce, afterTalk, onPercept, status, markEngaged, markIgnored, clearHistory }
}
