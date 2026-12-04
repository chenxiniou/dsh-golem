// 戈莱姆的 host HTTP 面：给设置页（和以后的器官）一个稳定的入口。
//
// 为什么不走 Remote：Remote 需要 typert 生成的定义，外部模块不好共用；
// 这里挂一条普通前缀路由 /golem/api/*，与 dsh-pet 的做法一致，浏览器同源直接 fetch。

export function createApi(ctx, { bus, loop, pets, organs, power, organState, readConfig, settings, log }) {
  const send = (res, status, body) => {
    const data = JSON.stringify(body)
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(data)
  }

  const readBody = (req) => new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > 256 * 1024) {
        reject(new Error('body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8')
      if (!raw) return resolve(null)
      try { resolve(JSON.parse(raw)) } catch { reject(new Error('JSON 解析失败')) }
    })
    req.on('error', reject)
  })

  return async function handle(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost')
    const rest = url.pathname.replace(/^\/golem\/api\/?/, '').replace(/\/+$/, '') || 'state'
    const method = (req.method ?? 'GET').toUpperCase()

    try {
      if (rest === 'state' && method === 'GET') {
        const scan = await pets.scan()
        return send(res, 200, {
          ok: true,
          power: power?.isOn?.() !== false,
          organsEnabled: organState?.states?.() ?? {},
          loop: loop.status(),
          bus: bus.snapshot(),
          display: {
            pet: readConfig().displayPet ?? 'dsh-pet',
            petId: readConfig().displayPetId ?? 'main',
            speak: readConfig().displaySpeak !== false,
            surface: readConfig().displaySurface ?? 'auto',
          },
          pets: scan.pets,
          organs: organs?.list?.() ?? [],
          scannedAt: scan.at,
        })
      }

      if (rest === 'power' && method === 'GET') {
        return send(res, 200, { ok: true, enabled: power?.isOn?.() !== false })
      }
      if (rest === 'power' && method === 'POST') {
        const body = await readBody(req)
        const enabled = body.enabled !== false
        power?.set?.(enabled)
        if (settings && typeof settings.update === 'function') await settings.update('Golems', { enabled })
        return send(res, 200, { ok: true, enabled })
      }

      if (rest === 'organ-state' && method === 'GET') {
        return send(res, 200, { ok: true, states: organState?.states?.() ?? {} })
      }
      if (rest === 'organ-state' && method === 'POST') {
        const body = await readBody(req)
        const slot = String(body.slot || '')
        const enabled = body.enabled !== false
        const result = organState?.set?.(slot, enabled)
        if (result === null) return send(res, 400, { ok: false, error: '未知器官槽：' + slot })
        if (settings && typeof settings.update === 'function') await settings.update('Golems', { organsEnabled: organState.states() })
        return send(res, 200, { ok: true, slot, enabled: result, states: organState.states() })
      }

      if (rest === 'organs' && method === 'GET') {
        const installed = organs && typeof organs.installed === 'function' ? await organs.installed() : []
        return send(res, 200, { ok: true, organs: organs?.list?.() ?? [], installed, states: organState?.states?.() ?? {} })
      }

      if (rest === 'pets' && method === 'GET') {
        const scan = await pets.scan({ force: url.searchParams.get('refresh') === '1' })
        return send(res, 200, { ok: true, ...scan })
      }

      if (rest === 'scan' && method === 'POST') {
        const scan = await pets.scan({ force: true })
        return send(res, 200, { ok: true, ...scan })
      }

      if (rest === 'select' && method === 'POST') {
        const body = await readBody(req)
        const pet = String(body?.pet ?? '').trim()
        const petId = String(body?.petId ?? '').trim()
        if (!pet) return send(res, 400, { ok: false, error: 'pet 不能为空' })
        await settings.update('Golems', {
          displayPet: pet,
          ...(petId ? { displayPetId: petId } : {}),
        })
        log?.(`[golem/api] 显示器切换为 ${pet}/${petId || '（默认）'}`)
        return send(res, 200, { ok: true })
      }

      if (rest === 'say' && method === 'POST') {
        const body = await readBody(req)
        const text = String(body?.text ?? '').trim()
        if (!text) return send(res, 400, { ok: false, error: 'text 不能为空' })
        const scan = await pets.scan()
        const target = pets.pick() ?? null
        if (!target || !target.adapter) {
          const adapter = (scan.pets ?? [])[0]
          return send(res, 409, {
            ok: false,
            error: adapter?.error ? `桌宠不可用：${adapter.error}` : '没有在线的桌宠',
          })
        }
        bus.emit('say', { text, speak: body?.speak !== false, anim: body?.anim !== false, duration: body?.duration })
        return send(res, 200, { ok: true, queued: true, target: { adapter: target.adapter.id, petId: target.pet.id } })
      }

      if (rest === 'emit' && method === 'POST') {
        const body = await readBody(req)
        const name = String(body?.name ?? '').trim()
        if (!name) return send(res, 400, { ok: false, error: 'name 不能为空' })
        bus.emit(name, body?.payload && typeof body.payload === 'object' ? body.payload : {})
        return send(res, 200, { ok: true, loop: loop.status() })
      }

      if (rest === 'loop' && method === 'POST') {
        const body = await readBody(req)
        const action = String(body?.action ?? '').trim()
        if (action === 'start') return send(res, 200, { ok: true, ...loop.start('manual'), status: loop.status() })
        if (action === 'stop') return send(res, 200, { ok: true, ...loop.stop(), status: loop.status() })
        if (action === 'reset') return send(res, 200, { ok: true, status: loop.reset() })
        return send(res, 400, { ok: false, error: 'action 必须是 start / stop / reset' })
      }

      if (rest === 'clear' && method === 'POST') {
        await pets.clear()
        return send(res, 200, { ok: true })
      }

      if (rest === 'events' && method === 'GET') {
        return send(res, 200, { ok: true, ...bus.snapshot() })
      }

      return send(res, 404, { ok: false, error: `未知接口 /golem/api/${rest}` })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      log?.(`[golem/api] ${method} /${rest} 失败：${message}`)
      return send(res, 500, { ok: false, error: message })
    }
  }
}
