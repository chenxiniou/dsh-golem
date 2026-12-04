// 器官注册表：换脑 = 停旧器官 + 起新器官。
//
// 职责：
//   1. 槽位/版本/能力协商（必需能力缺失拒绝；可选能力缺失接受但标记降级）
//   2. 服务依赖协商（例如反思依赖 golem.memory/1；缺失可降级）
//   3. 安装清单（读 profile 依赖里的 dsh.golem 元数据），区分「已安装未启用」和「未安装」
//   4. 把协商结果暴露给 /golem/api/organs 和面板
//
// 记忆按「脑即人」由认知器官提供，核心不持有。

import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const SLOT_SPECS = {
  vision: { name: '视觉', version: 'golem.vision/1', required: [], optional: [] },
  hearing: { name: '听觉', version: 'golem.hearing/1', required: ['asr'], optional: ['voiceprint', 'ambient', 'wakeWord'] },
  cognition: { name: '认知', version: 'golem.cognition/1', required: ['memory', 'routes'], optional: ['experience', 'state', 'muse', 'tools', 'streaming'] },
  language: { name: '语言', version: 'golem.language/1', required: ['tts'], optional: ['streaming'] },
  action: { name: '行动', version: 'golem.action/1', required: [], optional: ['tools'] },
  reflection: { name: '反思', version: 'golem.reflection/1', required: ['experience'], optional: ['state', 'pendingFacts'] },
}

const SLOT_ORDER = ['vision', 'hearing', 'cognition', 'language', 'action', 'reflection']
const messageOf = (error) => (error instanceof Error ? error.message : String(error))

function parseVersion(version) {
  const value = String(version ?? '')
  const match = /^([^/]+)\/(\d+)(?:\.(\d+))?$/.exec(value)
  if (!match) return null
  return { base: match[1], major: Number(match[2]), minor: Number(match[3] || 0) }
}

function profileDir() {
  if (process.env.DSH_PROFILE_DIR) return process.env.DSH_PROFILE_DIR
  const home = process.env.DSH_HOME || join(homedir(), '.dsh')
  return join(home, 'profiles', process.env.DSH_PROFILE || 'desktop')
}

export function createOrgans(ctx, log) {
  const slots = new Map()
  let installedCache = { at: 0, items: [] }

  const emit = (name, payload) => {
    try { ctx.emit(name, payload) } catch { /* 无监听者 */ }
  }

  const safeValue = (organ, key) => {
    try { return typeof organ[key] === 'function' ? organ[key]() : organ[key] } catch { return undefined }
  }

  function capabilityValue(caps, key) {
    if (key === 'routes') return Array.isArray(caps.routes) && caps.routes.length > 0
    return !!caps[key]
  }

  function negotiate(organ) {
    const slot = String(organ?.slot ?? '')
    const spec = SLOT_SPECS[slot]
    if (!spec) return { ok: false, error: `未知器官槽：${slot || '（空）'}` }

    const parsed = parseVersion(organ?.interfaceVersion)
    if (!parsed) return { ok: false, error: `接口版本无法解析：${organ?.interfaceVersion || '（空）'}` }
    const expected = parseVersion(spec.version)
    if (parsed.base !== expected.base) {
      return { ok: false, error: `接口不匹配：${slot} 需要 ${spec.version}，收到 ${organ.interfaceVersion}` }
    }
    if (parsed.major !== expected.major) {
      return { ok: false, error: `主版本不兼容：${slot} 需要 /${expected.major}，收到 /${parsed.major}` }
    }

    const caps = safeValue(organ, 'capabilities') || {}
    if (typeof caps !== 'object' || Array.isArray(caps)) {
      return { ok: false, error: `${slot} 的 capabilities() 必须返回对象` }
    }

    const missingRequired = spec.required.filter((key) => !capabilityValue(caps, key))
    const missingOptional = spec.optional.filter((key) => !capabilityValue(caps, key))
    if (missingRequired.length) {
      return { ok: false, error: `${slot} 缺少必需能力：${missingRequired.join(', ')}` }
    }

    const requires = Array.isArray(organ.requires) ? organ.requires : []
    const missingServices = []
    const missingRequiredServices = []
    for (const need of requires) {
      const service = String(need?.service ?? '').trim()
      if (!service) continue
      const available = (() => { try { return !!ctx.get(service) } catch { return false } })()
      if (!available) {
        missingServices.push(service)
        if (need.optional === false) missingRequiredServices.push(service)
      }
    }
    if (missingRequiredServices.length) {
      return { ok: false, error: `${slot} 缺少必需服务：${missingRequiredServices.join(', ')}` }
    }

    return {
      ok: true,
      negotiation: {
        slot,
        interfaceVersion: organ.interfaceVersion,
        major: parsed.major,
        minor: parsed.minor,
        required: spec.required.slice(),
        optional: spec.optional.slice(),
        missingRequired: [],
        missingOptional,
        missingServices,
        // 可选能力缺失不算降级（很多器官本来就不做工具/唤醒词）；只有依赖服务缺失才降级。
        degraded: missingServices.length > 0,
      },
    }
  }

  function refreshNegotiations() {
    for (const entry of slots.values()) {
      const result = negotiate(entry.organ)
      if (!result.ok) continue
      const before = JSON.stringify(entry.negotiation)
      entry.negotiation = result.negotiation
      if (JSON.stringify(entry.negotiation) !== before) {
        emit('golem/organ/negotiated', { slot: entry.slot, id: entry.id, ...entry.negotiation, at: Date.now() })
      }
    }
  }

  function register(organ) {
    const slot = String(organ?.slot ?? '')
    const result = negotiate(organ)
    if (!result.ok) return result
    const existing = slots.get(slot)
    if (existing) {
      if (existing.id === organ.id) return { ok: true, entry: existing, existing: true }
      return { ok: false, error: `槽 ${slot} 已被 ${existing.id} 占用` }
    }
    const entry = {
      slot,
      id: String(organ.id ?? 'unknown'),
      interfaceVersion: result.negotiation.interfaceVersion,
      negotiation: result.negotiation,
      get status() { return safeValue(organ, 'status') || { ok: true } },
      attachedAt: Date.now(),
      organ,
    }
    slots.set(slot, entry)
    emit('golem/organ/attached', {
      slot, id: entry.id, interfaceVersion: entry.interfaceVersion,
      capabilities: safeValue(organ, 'capabilities') || {},
      negotiation: entry.negotiation,
      at: Date.now(),
    })
    log?.(`[golem/organs] ${SLOT_SPECS[slot].name} 已接入：${entry.id}（${entry.interfaceVersion}）` +
      (entry.negotiation.degraded ? ` · 降级：缺 ${[...entry.negotiation.missingOptional, ...entry.negotiation.missingServices].join(', ')}` : ''))
    refreshNegotiations()
    return { ok: true, entry }
  }

  function unregister(slot, id) {
    const entry = slots.get(slot)
    if (!entry) return false
    if (id && entry.id !== id) return false
    slots.delete(slot)
    emit('golem/organ/detached', { slot, id: entry.id, interfaceVersion: entry.interfaceVersion, at: Date.now() })
    log?.(`[golem/organs] ${SLOT_SPECS[slot]?.name || slot} 已断开：${entry.id}`)
    refreshNegotiations()
    return true
  }

  function list() {
    return SLOT_ORDER.map((slot) => {
      const spec = SLOT_SPECS[slot]
      const entry = slots.get(slot)
      if (!entry) {
        return { slot, name: spec.name, filled: false, interfaceVersion: null, capabilities: null, status: null, negotiation: null }
      }
      return {
        slot,
        name: spec.name,
        filled: true,
        id: entry.id,
        interfaceVersion: entry.interfaceVersion,
        capabilities: safeValue(entry.organ, 'capabilities') || {},
        status: safeValue(entry.organ, 'status') || { ok: true },
        negotiation: entry.negotiation,
        attachedAt: entry.attachedAt,
      }
    })
  }

  async function installed() {
    const now = Date.now()
    if (now - installedCache.at < 30_000) return installedCache.items
    const dir = profileDir()
    const pkgPath = join(dir, 'package.json')
    if (!existsSync(pkgPath)) return installedCache.items
    try {
      const profile = JSON.parse(await readFile(pkgPath, 'utf8'))
      const names = Object.keys(profile.dependencies || {}).filter((name) => name.startsWith('dsh-golem'))
      const items = []
      for (const name of names) {
        const manifestPath = join(dir, 'node_modules', name, 'package.json')
        if (!existsSync(manifestPath)) continue
        try {
          const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
          const meta = manifest?.dsh?.golem
          if (!meta || !meta.slot) continue
          items.push({
            id: name,
            version: manifest.version || '',
            slot: meta.slot,
            interfaceVersion: meta.interfaceVersion || '',
            capabilities: Array.isArray(meta.capabilities) ? meta.capabilities : [],
          })
        } catch { /* 跳过损坏包 */ }
      }
      installedCache = { at: now, items }
      return items
    } catch {
      return installedCache.items
    }
  }

  const service = {
    interfaceVersion: 'golem.organs/1',
    slots: SLOT_ORDER,
    specs: SLOT_SPECS,
    register,
    unregister,
    list,
    installed,
    get: (slot) => slots.get(slot) ?? null,
  }

  try {
    if (typeof ctx.provide === 'function') ctx.provide('golem.organs', service)
    else log?.('[golem/organs] 当前 Cordis 不支持 provide，跳过服务暴露')
  } catch (error) {
    log?.(`[golem/organs] 服务注册失败：${messageOf(error)}`)
  }

  // 通知早于核心加载的器官：现在可以登记了。
  setTimeout(() => emit('golem/organs/ready', { at: Date.now() }), 0)
  return service
}
