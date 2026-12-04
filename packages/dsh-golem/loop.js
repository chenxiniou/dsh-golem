// 戈莱姆驱动器（host 半边）：一次「轮次」的生命周期管理。
//
// 它不是写死的六段流水线，而是事件驱动的轮次：
//   · 收到 perceiving 事件（golem/percept）且总开关打开 → 开一轮
//   · 器官在轮内发 golem/thought / action / observation / say
//   · 发出 golem/say 后本轮收尾；单轮超时也收尾
//   · 观察与预期不符（observation.mismatch）→ 自动发 golem/reobserve，并延长窗口
//
// 这样「只有听觉 + 语言」也能跑：听觉发 percept，语言发 say，一轮就闭环了；
// 之后补认知/行动/反思，驱动器不用改。

export function createLoop(ctx, { bus, readConfig, log }) {
  let active = null
  let turns = 0
  let timer = null
  let lastReason = null
  let lastAt = 0
  let stopped = false

  const status = () => ({
    running: active !== null,
    paused: stopped,
    turnId: active?.id ?? null,
    turns,
    startedAt: active?.startedAt ?? null,
    trigger: active?.trigger ?? null,
    lastReason,
    lastAt: lastAt || null,
  })

  const broadcast = () => bus.emit('status', { state: active ? 'in-turn' : (stopped ? 'paused' : 'idle'), detail: status() })

  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const end = (reason) => {
    if (!active) return null
    clear()
    const turn = active
    active = null
    lastReason = reason
    lastAt = Date.now()
    bus.emit('turn', { phase: 'end', turnId: turn.id, reason, turns })
    const max = Number(readConfig().maxTurns) || 0
    if (max > 0 && turns >= max) {
      stopped = true
      log?.(`[golem/loop] 已达最大轮数 ${max}，暂停`)
    }
    broadcast()
    return turn
  }

  const schedule = () => {
    const timeout = Math.max(1000, Number(readConfig().turnTimeoutMs) || 30000)
    clear()
    timer = setTimeout(() => end('timeout'), timeout)
    if (typeof timer.unref === 'function') timer.unref()
  }

  const start = (trigger = 'manual') => {
    if (active) return { started: false, reason: 'busy', status: status() }
    stopped = false
    const id = `turn-${Date.now().toString(36)}-${turns + 1}`
    active = { id, startedAt: Date.now(), trigger }
    turns += 1
    lastAt = Date.now()
    bus.emit('turn', { phase: 'start', turnId: id, trigger, turns })
    broadcast()
    schedule()
    log?.(`[golem/loop] 第 ${turns} 轮开始（${trigger}）`)
    return { started: true, turnId: id, status: status() }
  }

  const stop = () => {
    stopped = true
    const turn = end('stopped')
    return { stopped: true, turn: turn?.id ?? null, status: status() }
  }

  const reset = () => {
    stop()
    stopped = false
    turns = 0
    lastReason = null
    lastAt = 0
    broadcast()
    return status()
  }

  // ── 接线：轮内事件 ────────────────────────────────────────────────────
  ctx.effect(() => bus.on('percept', () => {
    if (active || stopped) return
    if (readConfig().enabled === false) return
    if (readConfig().loopEnabled === false) return
    start('percept')
  }))

  ctx.effect(() => bus.on('say', () => {
    if (!active) return
    // 让同拍订阅者（显示器/语言器官）先收到 say，再收尾本轮。
    setTimeout(() => { if (active?.id) end('said') }, 80).unref?.()
  }))

  ctx.effect(() => bus.on('observation', (event) => {
    if (!active) return
    if (!event?.mismatch) return
    if (readConfig().reobserveOnMismatch === false) return
    bus.emit('reobserve', { why: 'mismatch', text: event.text ?? '' })
    schedule()
  }))

  ctx.effect(() => bus.on('turn', (event) => {
    // 器官也可以主动结束本轮（例如认知判定无需行动）：只接受 end，且只认自己的 turnId。
    if (event?.phase === 'end' && active && event.turnId === active.id) end('module')
  }))

  ctx.effect(() => () => clear())

  return { start, stop, reset, status, end }
}
