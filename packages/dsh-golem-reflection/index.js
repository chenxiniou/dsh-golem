// 戈莱姆反思策略（host 半边）：
//   golem/say → 记下这一轮 → golem/spoken（播放完成/被打断）→ 等下一句或超时 → 判定结果
//   → 写经验（认知的 /experience）、调瞬时状态（认知的 /state）、事实进待确认队列。
//
// 边界：只写经验/状态/待确认；不回答、不改人格、不直接改事实记忆（确认后才写）。

import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const HOME_DIR = process.env.DSH_HOME ?? join(homedir(), '.dsh')
const DATA_DIR = join(HOME_DIR, 'golem-reflection')
const CONFIG_PATH = join(DATA_DIR, 'config.json')
const OUTCOMES_PATH = join(DATA_DIR, 'outcomes.json')
const PENDING_PATH = join(DATA_DIR, 'pending.json')

const DEFAULT_CONFIG = {
  windowMs: 20000,
  minConfidence: 0.7,
  autoWriteStyle: true,
  stateAdjust: true,
  pendingFacts: false,
  llmJudge: false,
  maxWritesPerDay: 10,
}

const messageOf = (error) => (error instanceof Error ? error.message : String(error))
const clamp = (n) => Math.max(0, Math.min(1, n))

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

export const name = 'golem-reflection'

export function apply(ctx) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const ORGAN_SLOT = 'reflection'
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
  let loaded = false
  let webServer = null
  let current = null
  let lastObservation = null
  let lastRecall = { memoryIds: [], experienceIds: [] }
  let timer = null
  const outcomes = []
  const pending = []
  const evaluatedTurns = new Set()
  const metrics = { evaluated: 0, written: 0, pendingConfirmed: 0, pendingRejected: 0, lastAt: 0 }

  let organRegistered = false
  const tryRegisterOrgan = (force = false) => {
    if (organRegistered && !force) return
    const registry = (() => { try { return ctx.get('golem.organs') } catch { return null } })()
    if (!registry || typeof registry.register !== 'function') return
    const registered = registry.register({
      slot: 'reflection',
      id: 'dsh-golem-reflection',
      interfaceVersion: 'golem.reflection/1',
      capabilities: () => ({ experience: true, state: true, pendingFacts: false, evidence: true, needs: ['golem.memory/1'] }),
      requires: [{ service: 'golem.memory', optional: true }],
      status: () => ({
        ok: true,
        evaluated: metrics.evaluated,
        memory: memoryService()?.interfaceVersion ?? null,
        degraded: !memoryService(),
      }),
    })
    if (!registered.ok) { warn(`[golem-reflection] 未接入反思槽：${registered.error}`); return }
    organRegistered = true
    ctx.effect(() => () => registry.unregister('reflection', 'dsh-golem-reflection'))
  }
  tryRegisterOrgan()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegisterOrgan(true)))

  try {
    const nerveTasks = new Map()
    let nerveSeq = 0
    ctx.provide('golem.reflection', {
      interfaceVersion: 'golem.reflection/1',
      status: () => ({ ...metrics }),
      outcomes: () => outcomes.slice(-20),
      startNerve: (action = 'status', payload = {}) => {
        const taskId = `r${Date.now().toString(36)}${++nerveSeq}`
        let result
        if (action === 'action_result') {
          const record = {
            id: `o${Date.now().toString(36)}`, at: Date.now(), turnId: null,
            outcome: payload.ok === false ? 'action_failed' : 'action_ok',
            tool: String(payload.tool || ''), error: payload.error || null,
            shouldReflect: false, lesson: '', confidence: 0, written: false,
          }
          outcomes.push(record)
          metrics.evaluated += 1
          metrics.lastAt = Date.now()
          void save().catch(() => {})
          result = { recorded: true, outcome: record.outcome }
        } else {
          result = action === 'outcomes' ? { outcomes: outcomes.slice(-20) } : { metrics: { ...metrics } }
        }
        nerveTasks.set(taskId, { taskId, organ: 'reflection', action, status: 'done', result, startedAt: Date.now(), finishedAt: Date.now() })
        try { ctx.emit('golem/nerve', { organ: 'reflection', taskId, type: 'result', ok: true, result, at: Date.now() }) } catch { /* ignore */ }
        return { taskId, status: 'done', result }
      },
      nerveTasks: () => [...nerveTasks.values()].slice(-20),
    })
  } catch (error) {
    warn(`[golem-reflection] 服务暴露失败：${messageOf(error)}`)
  }



  const cognition = () => (webServer ? webServer.getOrigin() + '/golem-cognition/api' : null)
  const memoryService = () => {
    try { return ctx.get('golem.memory') ?? null } catch { return null }
  }
  const jsonHeaders = { 'content-type': 'application/json' }

  async function cogGet(path) {
    const base = cognition()
    if (!base) throw new Error('认知接口未就绪')
    const res = await fetch(base + path, { signal: AbortSignal.timeout(8000) })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.ok === false) throw new Error(data?.error || `认知 HTTP ${res.status}`)
    return data
  }
  async function cogPost(path, body) {
    const base = cognition()
    if (!base) throw new Error('认知接口未就绪')
    const res = await fetch(base + path, {
      method: 'POST', headers: jsonHeaders, body: JSON.stringify(body ?? {}),
      signal: AbortSignal.timeout(10000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.ok === false) throw new Error(data?.error || `认知 HTTP ${res.status}`)
    return data
  }

  const load = async () => {
    if (loaded) return
    loaded = true
    await mkdir(DATA_DIR, { recursive: true })
    try {
      const parsed = JSON.parse(await readFile(CONFIG_PATH, 'utf8'))
      config = { ...DEFAULT_CONFIG, ...(parsed && typeof parsed === 'object' ? parsed : {}) }
    } catch { /* 默认 */ }
    for (const [path, target] of [[OUTCOMES_PATH, outcomes], [PENDING_PATH, pending]]) {
      try {
        const parsed = JSON.parse(await readFile(path, 'utf8'))
        if (Array.isArray(parsed)) target.push(...parsed.slice(-300))
      } catch { /* 空 */ }
    }
    for (const row of outcomes) if (row.turnId) evaluatedTurns.add(row.turnId)
  }

  const saveConfig = async (patch) => {
    await load()
    const allowed = new Set(Object.keys(DEFAULT_CONFIG))
    for (const [key, value] of Object.entries(patch ?? {})) {
      if (allowed.has(key) && value !== undefined) config[key] = value
    }
    await writeFile(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8')
    return config
  }

  const save = async () => {
    await mkdir(DATA_DIR, { recursive: true })
    await writeFile(OUTCOMES_PATH, JSON.stringify(outcomes.slice(-300), null, 0), 'utf8')
    await writeFile(PENDING_PATH, JSON.stringify(pending.slice(-100), null, 0), 'utf8')
  }

  function clearTimer() {
    if (timer) { clearTimeout(timer); timer = null }
  }

  function armWindow() {
    clearTimer()
    const span = Math.max(3000, Number(config.windowMs) || 20000)
    timer = setTimeout(() => { void finalize(null).catch((error) => warn(`[golem-reflection] 定时判定失败：${messageOf(error)}`)) }, span)
    if (typeof timer.unref === 'function') timer.unref()
  }

  function startTurn(event) {
    if (current) void finalize(null, 'replaced').catch((error) => warn(`[golem-reflection] 替换判定失败：${messageOf(error)}`))
    current = {
      turnId: event?.turnId ?? null,
      reply: String(event?.text ?? ''),
      userText: String(event?.userText ?? ''),
      sayAt: Date.now(),
      spokenAt: null,
      interrupted: false,
      spokenReason: null,
      durationMs: null,
      actionFailed: false,
      actionError: null,
      evidence: [],
      recall: { memoryIds: [], experienceIds: [] },
      finalized: false,
      timerArmed: Date.now(),
    }
    if (lastObservation && Date.now() - lastObservation.receivedAt < 5000) {
      current.evidence.push({
        at: lastObservation.receivedAt,
        ok: lastObservation.ok !== false,
        error: lastObservation.error || null,
        tool: lastObservation.tool || lastObservation?.payload?.tool || null,
      })
      if (lastObservation.ok === false) {
        current.actionFailed = true
        current.actionError = lastObservation.error || '行动失败'
      }
      lastObservation = null
    }
    current.recall = {
      memoryIds: (lastRecall.memoryIds || []).slice(),
      experienceIds: (lastRecall.experienceIds || []).slice(),
    }
    lastRecall = { memoryIds: [], experienceIds: [] }
    armWindow()
  }

  function onSpoken(event) {
    if (!current) return
    if (event?.turnId && current.turnId && event.turnId !== current.turnId) return
    current.spokenAt = Date.now()
    current.interrupted = !!event?.interrupted
    current.spokenReason = event?.reason ?? 'done'
    current.durationMs = Number(event?.ms) || null
    armWindow()
  }

  async function reflectExternal(event) {
    if (event?.ok === true) return false
    const rule = {
      outcome: 'external_failed',
      shouldReflect: true,
      scope: 'external_chat',
      cause: String(event?.error || '对外聊天失败'),
      lesson: '对外聊天失败：先检查平台适配器、登录状态和调试端口，再开始',
      confidence: 0.75,
      evidence: [{ platform: event?.platform || '', error: event?.error || '' }],
    }
    const turn = { userText: '对外聊天', reply: '', actionFailed: true, actionError: rule.cause, evidence: rule.evidence }
    const written = await writeExperience(turn, rule, '')
    await adjustState(rule)
    const record = { id: `o${Date.now().toString(36)}`, at: Date.now(), turnId: null, outcome: rule.outcome, shouldReflect: true, cause: rule.cause, scope: rule.scope, evidence: rule.evidence, lesson: rule.lesson, confidence: rule.confidence, written }
    outcomes.push(record)
    await save()
    metrics.evaluated += 1
    return true
  }

  function onObservation(event) {
    if (!event) return
    if (event.kind === 'external_chat') {
      void reflectExternal(event).catch((error) => warn(`[golem-reflection] 对外反思失败：${messageOf(error)}`))
      return
    }
    lastObservation = { ...event, receivedAt: Date.now() }
    if (!current) return
    current.evidence.push({
      at: Date.now(),
      ok: event.ok !== false,
      error: event.error || null,
      tool: event.tool || event?.payload?.tool || null,
    })
    if (current.evidence.length > 8) current.evidence.shift()
    if (event.ok === false) {
      current.actionFailed = true
      current.actionError = event.error || '行动失败'
    }
  }

  function onThought(event) {
    if (!event || event.kind !== 'retrieval') return
    lastRecall = {
      memoryIds: Array.isArray(event.memoryIds) ? event.memoryIds.slice(0, 20) : [],
      experienceIds: Array.isArray(event.experienceIds) ? event.experienceIds.slice(0, 10) : [],
    }
  }

  function classify(turn, nextText, gapMs) {
    if (turn.actionFailed) {
      return {
        outcome: 'action_failed', shouldReflect: true, scope: 'action',
        cause: turn.actionError || '行动失败',
        lesson: '行动没成功：先检查参数和权限，再回报结果', confidence: 0.8,
        evidence: turn.evidence || [],
      }
    }
    if (!nextText) {
      if (turn.interrupted) {
        return { outcome: 'interrupted', shouldReflect: true, scope: 'conversation', cause: '回答被打断', lesson: '回答被打断：先给结论，再决定要不要展开', confidence: 0.62, evidence: [] }
      }
      if (turn.spokenReason === 'error') return { outcome: 'failed', shouldReflect: false, lesson: null }
      return { outcome: 'unknown', shouldReflect: false, lesson: null }
    }
    if (/谢谢|谢啦|好的|可以|不错|很好|真棒|对的/.test(nextText)) return { outcome: 'answered', shouldReflect: false, lesson: null }
    if (/不对|不是|错了|搞错|我说的是|你听错/.test(nextText)) {
      return { outcome: 'corrected', shouldReflect: true, scope: 'conversation', cause: '用户纠正', lesson: '用户纠正过：先确认关键信息，再给答案', confidence: 0.82, evidence: [nextText] }
    }
    if (turn.userText && overlap(tokens(nextText), tokens(turn.userText)) > 0.6) {
      return { outcome: 'repeated', shouldReflect: true, scope: 'conversation', cause: '用户重复提问', lesson: '用户重复提问：上一轮没答到点上，先澄清再答', confidence: 0.76, evidence: [nextText] }
    }
    if (turn.interrupted) {
      return { outcome: 'interrupted', shouldReflect: true, scope: 'conversation', cause: '回答被打断', lesson: '回答被打断：先给结论，再决定要不要展开', confidence: 0.62, evidence: [] }
    }
    return { outcome: 'continued', shouldReflect: false, lesson: null }
  }

  async function writeExperience(turn, rule, nextText) {
    if (!rule.lesson || (Number(rule.confidence) || 0) < Number(config.minConfidence)) return false
    if (config.autoWriteStyle !== true) return false
    const today = outcomes.filter((row) => row.at > Date.now() - 86400000 && row.written).length
    if (today >= (Number(config.maxWritesPerDay) || 20)) return false
    try {
      const mem = memoryService()
      if (mem && typeof mem.experienceList === 'function') {
        const list = await mem.experienceList()
        const similar = (list || []).find((item) => overlap(tokens(item.lesson), tokens(rule.lesson)) > 0.55)
        if (similar) await mem.experienceReinforce(similar.id, rule.confidence)
        else {
          await mem.experienceAdd({
            situation: turn.userText || '',
            action: turn.reply || '',
            outcome: rule.outcome,
            lesson: rule.lesson,
            confidence: rule.confidence,
            evidence: JSON.stringify(rule.evidence || []).slice(0, 2000),
            cause: rule.cause || '',
            scope: rule.scope || 'general',
            source: 'reflection',
          })
        }
        metrics.written += 1
        return true
      }
      const list = await cogGet('/experience')
      const similar = (list.items || []).find((item) => overlap(tokens(item.lesson), tokens(rule.lesson)) > 0.55)
      if (similar) {
        await cogPost(`/experience/${encodeURIComponent(similar.id)}/reinforce`, { confidence: rule.confidence })
        metrics.written += 1
        return true
      }
      await cogPost('/experience', {
        situation: turn.userText || '',
        action: turn.reply || '',
        outcome: rule.outcome,
        lesson: rule.lesson,
        confidence: rule.confidence,
        evidence: JSON.stringify(rule.evidence || []).slice(0, 2000),
        cause: rule.cause || '',
        scope: rule.scope || 'general',
        source: 'reflection',
      })
      metrics.written += 1
      return true
    } catch (error) {
      warn(`[golem-reflection] 写经验失败：${messageOf(error)}`)
      return false
    }
  }

  async function adjustState(rule) {
    if (config.stateAdjust !== true) return
    try {
      const mem = memoryService()
      const state = mem && typeof mem.stateGet === 'function'
        ? ((await mem.stateGet()) || {})
        : ((await cogGet('/state')).state || {})
      const next = { ...state }
      if (rule.outcome === 'interrupted') next.focus = clamp((next.focus ?? 0.6) - 0.05)
      if (rule.outcome === 'corrected' || rule.outcome === 'repeated') next.mood = clamp((next.mood ?? 0) - 0.03)
      if (rule.outcome === 'answered') next.mood = clamp((next.mood ?? 0) + 0.05)

      const emotion = next.emotion && typeof next.emotion === 'object'
        ? next.emotion
        : { label: '平静', intensity: 0.3, valence: 0, arousal: 0.3, cause: '', updatedAt: 0 }
      const nudge = (label, delta, valence, arousal, cause) => {
        if (emotion.label === label && emotion.cause === cause && Date.now() - (Number(emotion.updatedAt) || 0) < 5 * 60 * 1000) return
        next.emotion = {
          label,
          intensity: Math.min(0.9, clamp((Number(emotion.intensity) || 0.3) + delta)),
          valence,
          arousal,
          cause,
          updatedAt: Date.now(),
        }
      }
      if (rule.outcome === 'corrected' || rule.outcome === 'repeated') nudge('焦虑', 0.15, -0.5, 0.8, '刚才被纠正了')
      else if (rule.outcome === 'interrupted') nudge('焦虑', 0.1, -0.4, 0.7, '话没说完被打断')
      else if (rule.outcome === 'action_failed') nudge('焦虑', 0.15, -0.5, 0.8, '事情没做成')
      else if (rule.outcome === 'answered') nudge('开心', 0.15, 1, 0.7, '你回应得不错')

      if (mem && typeof mem.stateSet === 'function') await mem.stateSet(next)
      else await cogPost('/state', next)
    } catch (error) {
      warn(`[golem-reflection] 更新状态失败：${messageOf(error)}`)
    }
  }

  async function queueFact(turn, nextText) {
    if (config.pendingFacts !== true || !nextText) return
    if (!/(记住|我不|我是|我的|别用|不要|喜欢|讨厌|对.+过敏)/.test(nextText)) return
    const mem = memoryService()
    if (mem && typeof mem.add === 'function') {
      try {
        await mem.add({ kind: 'fact', text: String(nextText).trim().slice(0, 240), confidence: 0.55, source: 'reflection', tier: 'temporary', tags: ['反思'] })
        return
      } catch (error) {
        warn(`[golem-reflection] 自动写记忆失败：${error instanceof Error ? error.message : String(error)}`)
      }
    }
    if (pending.some((row) => row.fact === nextText)) return
    pending.push({
      id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`,
      at: Date.now(),
      turnId: turn?.turnId ?? null,
      fact: nextText,
      reason: '用户纠正/补充里的事实',
    })
    await save()
    info(`[golem-reflection] 新事实待确认：${nextText.slice(0, 30)}`)
  }

  async function judgeWithLLM(turn, nextText, gapMs) {
    const payload = {
      userText: turn.userText || '',
      reply: turn.reply || '',
      nextText: nextText || '',
      interrupted: !!turn.interrupted,
      spokenReason: turn.spokenReason || '',
      actionFailed: !!turn.actionFailed,
      actionError: turn.actionError || '',
      evidence: turn.evidence || [],
      gapMs,
    }
    const out = await cogPost('/reflect', payload)
    const raw = out && out.rule && typeof out.rule === 'object' ? out.rule : out
    if (!raw || typeof raw !== 'object') throw new Error('LLM 反思结果为空')
    const shouldReflect = raw.shouldReflect === true
    const lesson = String(raw.lesson || '').trim().slice(0, 300)
    if (shouldReflect && !lesson) throw new Error('LLM 反思没有给出经验')
    return {
      outcome: String(raw.outcome || 'continued'),
      shouldReflect,
      cause: String(raw.cause || '').slice(0, 200),
      scope: String(raw.scope || 'general').slice(0, 40),
      lesson: shouldReflect ? lesson : null,
      confidence: Math.max(0.3, Math.min(0.95, Number(raw.confidence) || 0.65)),
      evidence: turn.evidence || [],
    }
  }

  async function applyRecallFeedback(turn, rule) {
    const positive = rule.positive === true
    const negative = ['corrected', 'repeated', 'action_failed'].includes(rule.outcome)
    if (!positive && !negative) return { memory: 0, experience: 0 }
    const mem = memoryService()
    let memory = 0
    let experience = 0
    const memoryIds = (turn.recall?.memoryIds || []).slice(0, 10)
    const experienceIds = (turn.recall?.experienceIds || []).slice(0, 6)
    for (const id of memoryIds) {
      try {
        if (positive) {
          if (mem && typeof mem.reward === 'function') { await mem.reward(id, 0.02); memory += 1 }
        } else if (mem && typeof mem.penalize === 'function') { await mem.penalize(id, 0.08); memory += 1 }
        else if (negative) await cogPost(`/memory/${encodeURIComponent(id)}/penalize`, { amount: 0.08 }).catch(() => {})
      } catch { /* ignore */ }
    }
    for (const id of experienceIds) {
      try {
        if (positive) {
          if (mem && typeof mem.experienceReward === 'function') { await mem.experienceReward(id, 0.04); experience += 1 }
        } else if (mem && typeof mem.experiencePenalize === 'function') { await mem.experiencePenalize(id, 0.15); experience += 1 }
        else if (negative) await cogPost(`/experience/${encodeURIComponent(id)}/penalize`, { amount: 0.15 }).catch(() => {})
      } catch { /* ignore */ }
    }
    return { memory, experience, positive }
  }

  async function finalize(nextText, forcedReason = null) {
    if (!current || current.finalized) return
    current.finalized = true
    clearTimer()
    const turn = current
    current = null
    if (turn.turnId && evaluatedTurns.has(turn.turnId)) return
    if (turn.turnId) evaluatedTurns.add(turn.turnId)
    try {
      const gapMs = nextText ? Date.now() - (turn.spokenAt || turn.sayAt) : null
      let rule
      if (forcedReason === 'replaced') {
        rule = { outcome: 'replaced', shouldReflect: false, lesson: null }
      } else {
        const base = classify(turn, nextText, gapMs)
        if (config.llmJudge === true && (base.shouldReflect === true || turn.actionFailed || turn.interrupted)) {
          try { rule = await judgeWithLLM(turn, nextText, gapMs) } catch (error) {
            warn(`[golem-reflection] LLM 判定失败，回退规则：${messageOf(error)}`)
            rule = base
          }
        } else {
          rule = base
        }
      }
      const recallFeedback = await applyRecallFeedback(turn, { ...rule, positive: rule.outcome === 'answered' && /谢谢|谢啦|真棒|很好|不错|对的/.test(nextText || '') })
      const record = {
        id: `o${Date.now().toString(36)}`,
        turnId: turn.turnId,
        at: Date.now(),
        userText: turn.userText,
        reply: turn.reply,
        interrupted: turn.interrupted,
        spokenReason: turn.spokenReason,
        gapMs,
        nextText: nextText || '',
        outcome: rule.outcome,
        shouldReflect: rule.shouldReflect === true,
        cause: rule.cause || '',
        scope: rule.scope || 'general',
        evidence: rule.evidence || [],
        recallFeedback,
        lesson: rule.lesson || '',
        confidence: rule.confidence || 0,
        written: false,
      }
      if (rule.shouldReflect === true && rule.lesson) {
        record.written = await writeExperience(turn, rule, nextText)
      }
      if (rule.shouldReflect === true && rule.outcome !== 'replaced') await adjustState(rule)
      outcomes.push(record)
      if (outcomes.length > 300) outcomes.splice(0, outcomes.length - 300)
      metrics.evaluated += 1
      metrics.lastAt = record.at
      await save()
      ctx.emit('golem/feedback', { organ: 'reflection', kind: 'outcome', status: 'ok', payload: record, at: Date.now() })
      info(`[golem-reflection] ${rule.outcome}${record.lesson ? ` · ${record.lesson}` : ''}`)
    } catch (error) {
      warn(`[golem-reflection] 判定失败：${messageOf(error)}`)
    }
  }

  ctx.effect(() => ctx.on('golem/power', (event) => {
    if (event?.enabled === false) current = null
  }))

  ctx.effect(() => ctx.on('golem/say', (event) => {
    if (!powerOn()) return
    startTurn(event)
  }))
  ctx.effect(() => ctx.on('golem/spoken', (event) => {
    if (!powerOn()) return
    onSpoken(event)
  }))
  ctx.effect(() => ctx.on('golem/thought', (event) => {
    if (!powerOn()) return
    onThought(event)
  }))
  ctx.effect(() => ctx.on('golem/observation', (event) => {
    if (!powerOn()) return
    onObservation(event)
  }))
  ctx.effect(() => ctx.on('golem/percept', (event) => {
    if (!powerOn()) return
    if (!event || event.final === false) return
    if (event.source === 'system') return
    const text = String(event.text ?? '').trim()
    if (!text || !current) return
    void finalize(text).catch((error) => warn(`[golem-reflection] 判定失败：${messageOf(error)}`))
  }))

  ctx.effect(() => () => {
    clearTimer()
    if (current && !current.finalized) void finalize(null).catch(() => {})
  })

  const readBody = (req, limit = 256 * 1024) => new Promise((resolve, reject) => {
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
    const rest = url.pathname.replace(/^\/golem-reflection\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const parts = rest.split('/')
    const method = (req.method ?? 'GET').toUpperCase()
    try {
      await load()

      if (rest === 'state' && method === 'GET') {
        return json(res, 200, {
          ok: true,
          config,
          pending,
          outcomes: outcomes.slice(-30),
          brain: {
            memory: memoryService()?.interfaceVersion ?? null,
            degraded: !memoryService(),
          },
          metrics: { ...metrics, pending: pending.length },
        })
      }

      if (rest === 'config') {
        if (method === 'GET') return json(res, 200, { ok: true, config })
        const body = await readBody(req)
        return json(res, 200, { ok: true, config: await saveConfig(body) })
      }

      if (rest === 'outcomes' && method === 'GET') {
        return json(res, 200, { ok: true, outcomes: outcomes.slice(-50) })
      }

      if (rest === 'outcomes' && method === 'DELETE' && url.searchParams.get('all') === '1') {
        outcomes.length = 0
        await save()
        return json(res, 200, { ok: true })
      }

      if (rest === 'pending' && method === 'DELETE' && url.searchParams.get('all') === '1') {
        pending.length = 0
        await save()
        return json(res, 200, { ok: true })
      }

      if (parts[0] === 'pending' && parts.length === 3 && method === 'POST') {
        const row = pending.find((item) => item.id === parts[1])
        if (!row) return json(res, 404, { ok: false, error: '待确认项不存在' })
        const drop = () => {
          pending.splice(0, pending.length, ...pending.filter((item) => item.id !== row.id && item.fact !== row.fact))
        }
        if (parts[2] === 'reject') {
          drop()
          metrics.pendingRejected += 1
          await save()
          return json(res, 200, { ok: true })
        }
        if (parts[2] === 'confirm') {
          const mem = memoryService()
          if (mem && typeof mem.add === 'function') {
            await mem.add({ kind: 'preference', text: row.fact, tier: 'fixed', source: 'reflection' })
          } else {
            await cogPost('/memory', { kind: 'preference', text: row.fact, tier: 'fixed', source: 'reflection' })
          }
          drop()
          metrics.pendingConfirmed += 1
          await save()
          return json(res, 200, { ok: true })
        }
      }

      return json(res, 404, { ok: false, error: `未知接口 /golem-reflection/api/${rest}` })
    } catch (error) {
      return json(res, 500, { ok: false, error: messageOf(error) })
    }
  }

  ctx.inject(['webServer'], (child) => {
    webServer = child.webServer
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem-reflection/api', handler: handle }))
    info(`[golem-reflection] 接口就绪：${child.webServer.getOrigin()}/golem-reflection/api`)
  })

  info('[golem-reflection] 已加载：观测结果 → 归因 → 写经验/状态/待确认')
}
