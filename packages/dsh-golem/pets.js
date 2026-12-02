// 戈莱姆的「显示器」层：桌宠扫描 + 投喂。
//
// 设计约束：
//   · 不修改任何桌宠插件（dsh-pet 保持原样），只走它公开的 HTTP 口；
//   · 桌宠 = 显示器：负责气泡、动画、朗读；不负责思考、不持有记忆；
//   · 每个宠物一个适配器（adapter），扫描 = 逐个探活；以后换桌宠只加适配器，
//     或在设置页选中另一个已探测到的宠物。
//
// dsh-pet 用到的接口（0.4.9）：
//   GET  /dsh-pet-7340/state           运行态（pets 下按 id 分桶：say / anim / sleep …）
//   GET  /dsh-pet-7340/config          配置（main.pets[] 提供 id / name / display）
//   POST /dsh-pet-7340/broadcast?pet=  第三方投喂：{ text, duration?, anim?, speak? }
//                                      + surface=web|desktop 决定由哪一端念
//   POST /dsh-pet-7340/bubble/clear?pet=

import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const PET_ROUTE = '/dsh-pet-7340'
const PROBE_TIMEOUT_MS = 1500

async function getJson(url, timeout = PROBE_TIMEOUT_MS) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeout) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

/** dsh-pet 适配器。 */
const dshPetAdapter = {
  id: 'dsh-pet',
  label: 'dsh-pet（桌宠）',
  packageName: 'dsh-pet',
  route: PET_ROUTE,

  async probe(origin) {
    const info = { id: this.id, label: this.label, installed: true, online: false, provisional: false, pets: [], error: null }
    try {
      const [state, config] = await Promise.all([
        getJson(origin + PET_ROUTE + '/state'),
        getJson(origin + PET_ROUTE + '/config').catch(() => null),
      ])
      const rows = config?.main?.pets ?? []
      const byId = new Map(rows.map((p) => [String(p.id), p]))
      let ids = Object.keys(state?.pets ?? {})
      if (ids.length === 0 && rows.length > 0) {
        // 桌宠实例（尤其 desktop helper）可能晚于 host 注册；短暂重试一次。
        await new Promise((resolve) => setTimeout(resolve, 250))
        try {
          const again = await getJson(origin + PET_ROUTE + '/state')
          ids = Object.keys(again?.pets ?? {})
        } catch { /* 保持空 */ }
      }
      info.pets = ids.map((id) => ({
        id,
        name: byId.get(id)?.name ?? id,
        display: byId.get(id)?.display ?? 'both',
      }))
      if (info.pets.length === 0) {
        // 配置里有实例但 /state 还没注册：按配置先认为可用，首次投喂会激活它
        info.pets = rows.map((p) => ({ id: String(p.id), name: p.name ?? String(p.id), display: p.display ?? 'both' }))
        if (info.pets.length > 0) {
          info.online = true
          info.provisional = true
          info.error = '宠物实例尚未注册，首次投喂会激活'
        }
      } else {
        info.online = true
      }
    } catch (error) {
      info.error = String(error?.message ?? error)
    }
    return info
  },

  async say(origin, { petId, text, speak, anim, duration, surface }) {
    const query = new URLSearchParams({ pet: petId })
    if (surface) query.set('surface', surface)
    const payload = { text }
    if (duration !== undefined && duration !== null) payload.duration = duration
    if (anim !== undefined && anim !== null) payload.anim = !!anim
    if (speak) payload.speak = true
    const res = await fetch(`${origin}${PET_ROUTE}/broadcast?${query.toString()}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || data?.ok === false) {
      const code = data?.error?.code ?? data?.code ?? `HTTP ${res.status}`
      const message = data?.error?.message ?? data?.message ?? ''
      throw new Error(`${code}${message ? `：${message}` : ''}`)
    }
    return { ok: true }
  },

  async clear(origin, petId) {
    const res = await fetch(`${origin}${PET_ROUTE}/bubble/clear?pet=${encodeURIComponent(petId)}`, { method: 'POST' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return { ok: true }
  },
}

export const PET_ADAPTERS = [dshPetAdapter]

/** 读 profile 的 package.json，判断某个宠物包是否真的装在这个 profile 里。 */
async function installedPackages() {
  const home = process.env.DSH_HOME || join(process.env.USERPROFILE || process.env.HOME || '.', '.dsh')
  const dir = process.env.DSH_PROFILE_DIR || join(home, 'profiles', process.env.DSH_PROFILE || 'desktop')
  try {
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    return new Set([
      ...Object.keys(pkg.dependencies ?? {}),
      ...Object.keys(pkg.devDependencies ?? {}),
      ...(pkg.dsh?.profile?.bundles ?? []),
    ])
  } catch {
    return new Set()
  }
}

export function createPets(ctx, { readConfig, log, getOrigin }) {
  let cache = null
  const CACHE_MS = 4000
  const adapters = [...PET_ADAPTERS]

  /** 其他桌宠插件可以注册自己的适配器：{ id, label, installed?, probe(origin), say(origin,args), clear(origin,petId) }。 */
  function registerAdapter(adapter) {
    if (!adapter || typeof adapter.id !== 'string' || typeof adapter.probe !== 'function' || typeof adapter.say !== 'function') {
      throw new Error('pet adapter 需要 id / probe() / say()')
    }
    const index = adapters.findIndex((item) => item.id === adapter.id)
    if (index >= 0) adapters[index] = adapter
    else adapters.push(adapter)
    cache = null
    log?.(`[golem/pets] 适配器已接入：${adapter.id}`)
    return adapter
  }

  const listAdapters = () => adapters.slice()

  const originOf = () => {
    const value = getOrigin?.()
    return typeof value === 'string' && value ? value.replace(/\/+$/, '') : null
  }

  async function scan({ force = false } = {}) {
    const origin = originOf()
    if (!origin) {
      const error = 'webServer 尚未就绪，拿不到本机地址'
      return {
        at: Date.now(),
        pets: adapters.map((a) => ({ id: a.id, label: a.label, installed: null, online: false, pets: [], error })),
      }
    }
    if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache
    const installed = await installedPackages()
    const pets = []
    for (const adapter of adapters) {
      const info = await adapter.probe(origin)
      const known = installed.has(adapter.packageName)
      info.installed = known || info.online || info.pets.length > 0
      if (!info.installed) info.error = info.error ?? '未安装或未启动'
      else if (!info.online) info.error = info.error ?? '已安装，但没有运行中的宠物实例'
      pets.push(info)
    }
    cache = { at: Date.now(), pets }
    return cache
  }

  function pick(result) {
    const wanted = readConfig().displayPet || 'dsh-pet'
    const wantedPet = readConfig().displayPetId || 'main'
    const candidates = (result?.pets ?? []).filter((p) => p.online)
    const info = candidates.find((p) => p.id === wanted) ?? candidates[0]
    if (!info) return null
    const adapter = adapters.find((a) => a.id === info.id)
    if (!adapter) return null
    const pet = info.pets.find((p) => p.id === wantedPet) ?? info.pets[0]
    if (!pet) return null
    return { adapter, info, pet }
  }

  function chooseSurface(pet) {
    const configured = readConfig().displaySurface || 'auto'
    if (configured !== 'auto') return configured
    if (pet.display === 'web' || pet.display === 'desktop') return pet.display
    if (pet.display === 'both') return 'desktop'
    return null
  }

  async function say({ text, speak, anim, duration }) {
    if (typeof text !== 'string' || text.trim() === '') throw new Error('text 不能为空')
    const origin = originOf()
    if (!origin) throw new Error('webServer 尚未就绪')
    const result = await scan()
    const target = pick(result)
    if (!target) {
      const adapter = (result.pets ?? [])[0]
      throw new Error(adapter?.error ? `桌宠不可用：${adapter.error}` : '没有在线的桌宠')
    }
    if (target.pet.display === 'none') throw new Error(`桌宠 ${target.pet.id} 配置为不显示（display=none）`)
    await target.adapter.say(origin, {
      petId: target.pet.id,
      text: text.trim(),
      speak: speak ?? readConfig().displaySpeak !== false,
      anim: anim ?? true,
      duration,
      surface: chooseSurface(target.pet),
    })
    log?.(`[golem/pets] ${target.adapter.id}/${target.pet.id} ← ${text.trim().slice(0, 40)}`)
    return { ok: true, adapter: target.adapter.id, petId: target.pet.id, name: target.pet.name }
  }

  async function clear() {
    const origin = originOf()
    if (!origin) throw new Error('webServer 尚未就绪')
    const result = await scan()
    const target = pick(result)
    if (!target) throw new Error('没有在线的桌宠')
    await target.adapter.clear(origin, target.pet.id)
    return { ok: true }
  }

  return { scan, say, clear, pick: () => pick(cache), originOf, registerAdapter, listAdapters }
}
