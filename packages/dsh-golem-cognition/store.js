// 认知策略的存储层：工作记忆 / 记忆库 / 经验库 / 瞬时状态 / 轮次记录。
// 全部落盘在 $DSH_HOME/golem-cognition/ 下；认知只读经验，经验由反思（或面板手动）写入。

import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const DAY = 24 * 60 * 60 * 1000

const empty = () => ({
  working: { recent: [], ambient: [], vision: [], task: null },
  memory: { items: [] },
  experience: { items: [] },
  hotwords: { version: '', source: 'manual', updatedAt: 0, words: [] },
  state: {
    energy: 0.7,
    mood: 0,
    focus: 0.6,
    emotion: { label: '平静', intensity: 0.3, valence: 0, arousal: 0.3, cause: '', updatedAt: 0 },
    updatedAt: 0,
  },
  turns: [],
})

const id = () => `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

function tokens(text) {
  const value = String(text || '').toLowerCase()
  const out = new Set()
  for (const word of value.match(/[a-z0-9_]{2,}/g) || []) out.add(word)
  for (const run of value.match(/[\u4e00-\u9fff]+/g) || []) {
    for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2))
  }
  return out
}

function overlap(a, b) {
  if (a.size === 0 || b.size === 0) return 0
  let hit = 0
  for (const token of a) if (b.has(token)) hit++
  return hit / Math.sqrt(a.size * b.size)
}

function recency(at, now, days = 30) {
  if (!at) return 0
  const age = Math.max(0, now - at) / DAY
  return Math.exp(-age / days)
}

function normalizeMemory(raw) {
  // 兼容旧版：memory.json 曾经是 [{role,text,at}] 的数组
  if (Array.isArray(raw)) {
    return {
      working: { recent: raw.slice(-40).map((m) => ({ role: m.role === 'golem' ? 'golem' : 'user', text: String(m.text || ''), at: m.at || Date.now() })), ambient: [], vision: [], task: null },
      memory: { items: [] },
      experience: { items: [] },
      state: { energy: 0.7, mood: 0, focus: 0.6, emotion: { label: '平静', intensity: 0.3, valence: 0, arousal: 0.3, cause: '', updatedAt: 0 }, updatedAt: 0 },
      turns: [],
    }
  }
  return raw
}

export function createStore(dir, logger) {
  const paths = {
    working: join(dir, 'working.json'),
    memory: join(dir, 'memory.json'),
    experience: join(dir, 'experience.json'),
    hotwords: join(dir, 'hotwords.json'),
    state: join(dir, 'state.json'),
    turns: join(dir, 'turns.jsonl'),
    archive: join(dir, 'archive.jsonl'),
  }
  let data = empty()
  let loaded = false
  let writing = null

  const readJson = async (path) => {
    try { return JSON.parse(await readFile(path, 'utf8')) } catch { return null }
  }

  async function load() {
    if (loaded) return data
    loaded = true
    await mkdir(dir, { recursive: true })
    const memoryRaw = await readJson(paths.memory)
    if (Array.isArray(memoryRaw)) {
      // 旧版格式：[{role,text,at}] → 迁进工作记忆
      data.working = normalizeMemory(memoryRaw).working
    } else if (memoryRaw && Array.isArray(memoryRaw.items)) {
      data.memory = { items: memoryRaw.items }
    }
    const working = await readJson(paths.working)
    if (working && Array.isArray(working.recent)) data.working = { ...data.working, ...working }
    const experience = await readJson(paths.experience)
    if (experience && Array.isArray(experience.items)) data.experience = experience
    const hotwords = await readJson(paths.hotwords)
    if (hotwords && typeof hotwords === 'object') {
      data.hotwords = {
        version: String(hotwords.version || ''),
        source: String(hotwords.source || 'manual'),
        updatedAt: Number(hotwords.updatedAt) || 0,
        words: Array.isArray(hotwords.words) ? hotwords.words.filter((w) => w && w.text) : [],
      }
    }
    const state = await readJson(paths.state)
    if (state && typeof state === 'object') data.state = { ...data.state, ...state }
    try {
      const lines = (await readFile(paths.turns, 'utf8')).trim().split('\n').filter(Boolean)
      data.turns = lines.slice(-200).map((line) => { try { return JSON.parse(line) } catch { return null } }).filter(Boolean)
    } catch { /* 没有轮次记录 */ }
    return data
  }

  const save = () => {
    if (writing) return writing
    writing = (async () => {
      await mkdir(dir, { recursive: true })
      await writeFile(paths.memory, JSON.stringify({ items: data.memory.items }, null, 0))
      await writeFile(paths.working, JSON.stringify(data.working, null, 0))
      await writeFile(paths.experience, JSON.stringify({ items: data.experience.items }, null, 0))
      await writeFile(paths.hotwords, JSON.stringify(data.hotwords, null, 0))
      await writeFile(paths.state, JSON.stringify(data.state, null, 0))
    })().catch((error) => logger?.warn?.(`[golem-cognition] 落盘失败：${error.message}`)).finally(() => { writing = null })
    return writing
  }

  async function archive(items, kind) {
    if (!items.length) return
    const lines = items.map((item) => JSON.stringify({ kind, at: Date.now(), ...item })).join('\n') + '\n'
    try { await appendFile(paths.archive, lines) } catch { /* ignore */ }
  }

  function sweep(now = Date.now()) {
    const keepMemory = []
    const outMemory = []
    for (const item of data.memory.items) {
      const tier = item.tier || (item.pinned ? 'fixed' : (item.useCount || 0) >= 2 ? 'consolidated' : 'temporary')
      const ttl = Number(item.ttlDays) || 90
      const base = tier === 'consolidated' ? (item.lastUsedAt || item.createdAt || now) : (item.createdAt || now)
      const expired = tier !== 'fixed' && !item.pinned && (item.useCount || 0) < 2 && now - base > ttl * DAY
      if (expired) outMemory.push({ ...item, tier })
      else keepMemory.push(item)
    }
    data.memory.items = keepMemory
    const keepExp = []
    const outExp = []
    for (const item of data.experience.items) {
      const ttl = Number(item.ttlDays) || 180
      const expired = !item.pinned && (item.uses || 0) < 2 && now - (item.lastReinforcedAt || item.createdAt || now) > ttl * DAY
      if (expired) outExp.push(item)
      else keepExp.push(item)
    }
    data.experience.items = keepExp
    if (outMemory.length || outExp.length) {
      void archive(outMemory, 'memory')
      void archive(outExp, 'experience')
      logger?.info?.(`[golem-cognition] 遗忘：记忆 ${outMemory.length} 条，经验 ${outExp.length} 条`)
    }
    return { memory: outMemory.length, experience: outExp.length }
  }

  function tierOfMemory(item) {
    if (item.tier === 'fixed' || item.tier === 'consolidated' || item.tier === 'temporary') return item.tier
    if (item.pinned) return 'fixed'
    return (item.useCount || 0) >= 2 ? 'consolidated' : 'temporary'
  }

  function retrieve(text, { topK = 4, kindFilter = null } = {}) {
    const now = Date.now()
    const query = tokens(text)
    const scored = []
    for (const item of data.memory.items) {
      if (item.expired) continue
      if (item.invalidAt) continue
      if (kindFilter && item.kind !== kindFilter) continue
      const kindWeight = item.kind === 'preference' ? 1.2 : item.kind === 'fact' ? 1.1 : item.kind === 'task' ? 0.9 : 0.75
      const tier = tierOfMemory(item)
      const tierWeight = tier === 'fixed' ? 1.3 : tier === 'consolidated' ? 1.1 : 0.85
      const score = overlap(query, tokens(item.text + ' ' + (item.tags || []).join(' '))) * 2 +
        recency(item.lastUsedAt || item.createdAt, now, 30) * 0.3 +
        (item.pinned ? 0.5 : 0) + Math.min(item.useCount || 0, 3) * 0.05
      if (score > 0.05) scored.push({ item, score: score * kindWeight * tierWeight })
    }
    scored.sort((a, b) => b.score - a.score)
    const picked = scored.slice(0, topK)
    for (const { item } of picked) {
      item.useCount = (item.useCount || 0) + 1
      item.lastUsedAt = now
    }
    if (picked.length) void save()
    return picked.map(({ item, score }) => ({ ...item, score: Number(score.toFixed(3)) }))
  }

  function retrieveExperience(text, topK = 3) {
    const now = Date.now()
    const query = tokens(text)
    const scored = []
    for (const item of data.experience.items) {
      const score = overlap(query, tokens(`${item.situation} ${item.lesson} ${item.outcome || ''}`)) * 2 +
        recency(item.lastReinforcedAt || item.createdAt, now, 60) * 0.3 +
        (item.pinned ? 0.4 : 0) + Math.min(item.uses || 0, 3) * 0.05
      if (score > 0.05) scored.push({ item, score })
    }
    scored.sort((a, b) => b.score - a.score)
    const picked = scored.slice(0, topK)
    for (const { item } of picked) {
      item.uses = (item.uses || 0) + 1
      item.lastReinforcedAt = now
    }
    if (picked.length) void save()
    return picked.map(({ item, score }) => ({ ...item, score: Number(score.toFixed(3)) }))
  }

  function addMemory({ kind = 'fact', text, tags = [], pinned = false, ttlDays, confidence = 0.8, source = 'manual', tier = 'temporary', key = '', subject = 'user' }) {
    if (!text || !String(text).trim()) throw new Error('text 为空')
    const clean = String(text).trim()
    const normalizedSubject = ['user', 'golem', 'shared'].includes(subject) ? subject : 'user'
    const normalizedKey = String(key || '').trim()
    const existing = data.memory.items.find((item) => item.text === clean) ||
      (normalizedKey ? data.memory.items.find((item) => item.key === normalizedKey && (item.subject || 'user') === normalizedSubject && !item.invalidAt) : null)
    if (existing && existing.text === clean) {
      existing.invalidAt = null
      existing.invalidReason = null
      existing.confidence = Math.max(Number(existing.confidence) || 0, Number(confidence) || 0)
      if (tier === 'fixed') { existing.tier = 'fixed'; existing.pinned = true }
      if (normalizedKey) existing.key = normalizedKey
      existing.useCount = (existing.useCount || 0) + 1
      existing.lastUsedAt = Date.now()
      void save()
      return existing
    }
    if (existing) {
      // 同一 key 的新事实到来：旧事实失效但不删除，便于追溯。
      existing.invalidAt = Date.now()
      existing.invalidReason = 'superseded'
    }
    const normalizedTier = ['fixed', 'consolidated', 'temporary'].includes(tier) ? tier : 'temporary'
    const item = {
      id: id(), kind, text: clean, tags, key: normalizedKey,
      subject: normalizedSubject,
      confidence, source, tier: normalizedTier,
      createdAt: Date.now(), lastUsedAt: 0, useCount: 0,
      pinned: !!pinned || normalizedTier === 'fixed',
      ttlDays: Number(ttlDays) || (kind === 'episode' ? 30 : 90),
    }
    data.memory.items.push(item)
    void save()
    return item
  }

  function addExperience({ situation, action, outcome, lesson, confidence = 0.7, evidence = '', pinned = false, ttlDays = 180, source = 'manual', cause = '', scope = 'general' }) {
    if (!lesson || !String(lesson).trim()) throw new Error('lesson 为空')
    const item = {
      id: id(), situation: String(situation || '').trim(), action: String(action || '').trim(),
      outcome: String(outcome || '').trim(), lesson: String(lesson).trim(),
      confidence, evidence: String(evidence || ''), cause: String(cause || ''), scope: String(scope || 'general'),
      source, createdAt: Date.now(), lastReinforcedAt: Date.now(), uses: 0,
      pinned: !!pinned, ttlDays: Number(ttlDays) || 180,
    }
    data.experience.items.push(item)
    void save()
    return item
  }

  function addTurn(record) {
    data.turns.push(record)
    if (data.turns.length > 200) data.turns = data.turns.slice(-200)
    void appendFile(paths.turns, JSON.stringify(record) + '\n').catch(() => {})
  }

  function pushRecent(role, text, at = Date.now()) {
    data.working.recent.push({ role, text, at })
    const limit = 40
    if (data.working.recent.length > limit) data.working.recent = data.working.recent.slice(-limit)
  }

  function pushAmbient(text) {
    data.working.ambient.push({ text, at: Date.now() })
    if (data.working.ambient.length > 5) data.working.ambient = data.working.ambient.slice(-5)
  }

  function pushVision(text) {
    if (!data.working.vision) data.working.vision = []
    const value = String(text || '').trim()
    if (!value) return
    const last = data.working.vision[data.working.vision.length - 1]
    if (last && last.text === value) return
    data.working.vision.push({ text: value, at: Date.now() })
    if (data.working.vision.length > 5) data.working.vision = data.working.vision.slice(-5)
    void save()
  }

  const hotwordId = () => `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

  function normalizeWord(item) {
    return {
      id: item.id || hotwordId(),
      text: String(item.text || '').trim(),
      kind: String(item.kind || 'term'),
      weight: Math.max(0.1, Math.min(3, Number(item.weight) || 1)),
      source: String(item.source || 'manual'),
      enabled: item.enabled !== false,
      meaning: String(item.meaning || '').slice(0, 300),
      aliases: Array.isArray(item.aliases) ? item.aliases.map((x) => String(x).slice(0, 40)).slice(0, 6) : [],
      category: String(item.category || '').slice(0, 40),
      heat: Math.max(0, Math.min(1, Number(item.heat) || 0)),
      firstSeen: String(item.firstSeen || '').slice(0, 20),
      lastSeen: String(item.lastSeen || '').slice(0, 20),
      confidence: Math.max(0, Math.min(1, Number(item.confidence) || 0.6)),
      createdAt: Number(item.createdAt) || Date.now(),
      lastUsedAt: Number(item.lastUsedAt) || 0,
      useCount: Number(item.useCount) || 0,
    }
  }

  function listHotwords() {
    return data.hotwords.words.slice()
  }

  function expireHotwords(days = 30, now = Date.now()) {
    const limit = Math.max(1, Number(days) || 15) * 86400000
    let expired = 0
    for (const word of data.hotwords.words) {
      if (word.source !== 'auto' || word.enabled === false) continue
      const seen = Date.parse(word.lastSeen || '') || Number(word.createdAt) || 0
      if (seen && now - seen > limit) { word.enabled = false; expired += 1 }
    }
    if (expired) { data.hotwords.updatedAt = now; void save() }
    return expired
  }

  function cleanupHotwords() {
    const before = data.hotwords.words.length
    const seen = new Set()
    data.hotwords.words = data.hotwords.words.filter((word) => {
      const text = String(word.text || '').trim()
      if (!text || text.length > 40) return false
      if (/^[•·*\-–—\s]+/.test(text)) return false
      if ((text.match(/[）)]/g) || []).length > (text.match(/[（(]/g) || []).length) return false
      const key = text.toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    const removed = before - data.hotwords.words.length
    if (removed) { data.hotwords.updatedAt = Date.now(); void save() }
    return { removed, total: data.hotwords.words.length }
  }

  function addHotword(item) {
    const word = normalizeWord(item)
    if (!word.text) return null
    const existing = data.hotwords.words.find((w) => w.text === word.text)
    if (existing) {
      Object.assign(existing, {
        kind: word.kind || existing.kind,
        weight: word.weight,
        enabled: word.enabled,
        source: word.source || existing.source,
        meaning: word.meaning || existing.meaning || '',
        aliases: word.aliases.length ? word.aliases : (existing.aliases || []),
        category: word.category || existing.category || '',
        heat: word.heat || existing.heat || 0,
        firstSeen: existing.firstSeen || word.firstSeen || '',
        lastSeen: word.lastSeen || existing.lastSeen || '',
        confidence: Math.max(Number(existing.confidence) || 0, word.confidence || 0),
      })
      void save()
      return existing
    }
    data.hotwords.words.push(word)
    if (data.hotwords.words.length > 1000) data.hotwords.words = data.hotwords.words.slice(-1000)
    data.hotwords.updatedAt = Date.now()
    void save()
    return word
  }

  function importHotwords(words, source = 'import', version = '') {
    let added = 0
    for (const raw of Array.isArray(words) ? words : []) {
      const text = typeof raw === 'string' ? raw : raw?.text
      if (!text) continue
      const before = data.hotwords.words.length
      addHotword({ ...(typeof raw === 'object' ? raw : {}), text, source })
      if (data.hotwords.words.length > before) added += 1
    }
    if (version) data.hotwords.version = String(version)
    data.hotwords.source = source
    data.hotwords.updatedAt = Date.now()
    void save()
    return { added, total: data.hotwords.words.length }
  }

  function removeHotword(target) {
    const before = data.hotwords.words.length
    data.hotwords.words = data.hotwords.words.filter((w) => w.id !== target && w.text !== target)
    void save()
    return before !== data.hotwords.words.length
  }

  function updateHotword(target, patch) {
    const word = data.hotwords.words.find((w) => w.id === target || w.text === target)
    if (!word) return null
    if (patch.text !== undefined) word.text = String(patch.text).trim()
    if (patch.kind !== undefined) word.kind = String(patch.kind)
    if (patch.weight !== undefined) word.weight = Math.max(0.1, Math.min(3, Number(patch.weight) || 1))
    if (patch.enabled !== undefined) word.enabled = !!patch.enabled
    if (patch.source !== undefined) word.source = String(patch.source)
    data.hotwords.updatedAt = Date.now()
    void save()
    return word
  }

  function editDistance(a, b) {
    const s = String(a), t = String(b)
    if (s === t) return 0
    const dp = Array.from({ length: t.length + 1 }, (_, i) => i)
    for (let i = 1; i <= s.length; i++) {
      let prev = dp[0]
      dp[0] = i
      for (let j = 1; j <= t.length; j++) {
        const tmp = dp[j]
        dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (s[i - 1] === t[j - 1] ? 0 : 1))
        prev = tmp
      }
    }
    return dp[t.length]
  }

  function matchHotwords(text, limit = 6) {
    const value = String(text || '').toLowerCase()
    if (!value) return []
    const hits = []
    for (const word of data.hotwords.words) {
      if (word.enabled === false) continue
      const target = String(word.text || '').toLowerCase()
      if (!target) continue
      let score = 0
      if (value.includes(target)) score = 1
      else if (target.length >= 2) {
        const tokenScore = overlap(tokens(value), tokens(target))
        let best = 0
        for (let i = 0; i + target.length <= value.length; i++) {
          const piece = value.slice(i, i + target.length)
          const distance = editDistance(piece, target)
          best = Math.max(best, 1 - distance / Math.max(piece.length, target.length))
        }
        score = Math.max(tokenScore * 0.85, best * 0.9)
        if (target.length <= 4 && best >= 0.5) score = Math.max(score, 0.72)
      }
      if (score >= 0.55) hits.push({ ...word, score: Math.min(1, score * (0.5 + word.weight * 0.5)) })
    }
    hits.sort((a, b) => b.score - a.score)
    return hits.slice(0, limit)
  }

  return {
    get data() { return data },
    load,
    save,
    sweep,
    retrieve,
    retrieveExperience,
    addMemory,
    upsertMemory: addMemory,
    reinforceMemory: (target, confidence) => {
      const item = data.memory.items.find((row) => row.id === target)
      if (!item) return null
      item.useCount = (item.useCount || 0) + 1
      item.lastUsedAt = Date.now()
      if (confidence) item.confidence = Math.min(1, Math.max(Number(item.confidence) || 0, Number(confidence)))
      void save()
      return item
    },
    penalizeMemory: (target, amount = 0.1) => {
      const item = data.memory.items.find((row) => row.id === target)
      if (!item) return null
      item.confidence = Math.max(0.05, (Number(item.confidence) || 0.6) - Math.max(0, Number(amount) || 0.1))
      item.badRecall = (item.badRecall || 0) + 1
      if (item.confidence < 0.25) { item.invalidAt = Date.now(); item.invalidReason = 'bad-feedback' }
      void save()
      return item
    },
    rewardMemory: (target, amount = 0.03) => {
      const item = data.memory.items.find((row) => row.id === target)
      if (!item) return null
      item.confidence = Math.min(1, (Number(item.confidence) || 0.6) + Math.max(0, Number(amount) || 0.03))
      item.goodRecall = (item.goodRecall || 0) + 1
      void save()
      return item
    },
    invalidateMemory: (target, reason = 'corrected') => {
      const item = data.memory.items.find((row) => row.id === target)
      if (!item) return null
      item.invalidAt = Date.now()
      item.invalidReason = reason
      void save()
      return item
    },
    addExperience,
    addTurn,
    pushRecent,
    pushAmbient,
    pushVision,
    listHotwords,
    expireHotwords,
    cleanupHotwords,
    addHotword,
    importHotwords,
    removeHotword,
    updateHotword,
    matchHotwords,
    removeMemory: (target) => {
      const before = data.memory.items.length
      data.memory.items = data.memory.items.filter((item) => item.id !== target)
      void save()
      return before !== data.memory.items.length
    },
    removeExperience: (target) => {
      const before = data.experience.items.length
      data.experience.items = data.experience.items.filter((item) => item.id !== target)
      void save()
      return before !== data.experience.items.length
    },
    pinMemory: (target, pinned) => {
      const item = data.memory.items.find((row) => row.id === target)
      if (item) { item.pinned = !!pinned; void save() }
      return !!item
    },
    setMemoryTier: (target, tier) => {
      const next = ['fixed', 'consolidated', 'temporary'].includes(tier) ? tier : null
      if (!next) return null
      const item = data.memory.items.find((row) => row.id === target)
      if (!item) return null
      item.tier = next
      item.pinned = next === 'fixed'
      if (next !== 'temporary') item.invalidAt = null
      void save()
      return item
    },
    pinExperience: (target, pinned) => {
      const item = data.experience.items.find((row) => row.id === target)
      if (item) { item.pinned = !!pinned; void save() }
      return !!item
    },
    reinforceExperience: (target, confidence) => {
      const item = data.experience.items.find((row) => row.id === target)
      if (!item) return null
      item.uses = (item.uses || 0) + 1
      item.lastReinforcedAt = Date.now()
      if (confidence) item.confidence = Math.min(1, Math.max(Number(item.confidence) || 0, Number(confidence)))
      void save()
      return item
    },
    penalizeExperience: (target, amount = 0.1) => {
      const item = data.experience.items.find((row) => row.id === target)
      if (!item) return null
      item.confidence = Math.max(0.05, (Number(item.confidence) || 0.6) - Math.max(0, Number(amount) || 0.1))
      item.badReinforce = (item.badReinforce || 0) + 1
      item.lastReinforcedAt = Date.now()
      void save()
      return item
    },
    rewardExperience: (target, amount = 0.05) => {
      const item = data.experience.items.find((row) => row.id === target)
      if (!item) return null
      item.confidence = Math.min(1, (Number(item.confidence) || 0.6) + Math.max(0, Number(amount) || 0.05))
      item.goodReinforce = (item.goodReinforce || 0) + 1
      item.lastReinforcedAt = Date.now()
      void save()
      return item
    },
    setState: (patch) => {
      data.state = { ...data.state, ...patch, updatedAt: Date.now() }
      void save()
      return data.state
    },
  }
}
