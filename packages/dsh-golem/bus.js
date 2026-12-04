// 戈莱姆总线（host 半边）：把「感知 → 思考 → 行动 → 再感知 → 反思」拆成 golem/* 事件。
//
// 为什么是事件而不是 Service：任何插件（器官）都可以直接
//   ctx.emit('golem/say', { text: '...' })
// 发布，订阅方用
//   ctx.on('golem/say', (e) => ...)
// 收听。器官之间不需要互相 import，也不需要 golem 提供方法表；
// 换掉一个器官不会影响其余器官，和插槽「可替换」是同一个思路。
//
// 事件契约（所有事件都带 at: 毫秒时间戳）：
//   golem/turn        { phase: 'start'|'end', turnId, trigger?, reason? }
//   golem/percept     { kind: 'vision'|'hearing', text?, data? }       感觉输入
//   golem/thought     { text, plan? }                                   认知输出
//   golem/action      { tool, args?, ok?, result? }                     行动
//   golem/observation { text, mismatch? }                               行动后的再感知
//   golem/reobserve   { why }                                          要求再感知（总控发出）
//   golem/reflection  { lesson }                                        反思经验
//   golem/say         { text, speak?, anim?, duration? }                说出来（显示器负责呈现）
//   golem/status      { state, detail? }                                总控状态广播
//   golem/power       { enabled }                                       Golems 总开关
//   golem/organ-state { slot, enabled, effective }                      单个器官开关

export const GOLEM_EVENTS = Object.freeze([
  'turn', 'percept', 'thought', 'action', 'observation', 'reobserve', 'reflection', 'say', 'status', 'power', 'organ-state',
])

export const GOLEM_EVENT_PREFIX = 'golem/'

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{ keep?: number }} [options]
 */
export function createBus(ctx, options = {}) {
  const keep = options.keep ?? 40
  const recent = []
  const counts = Object.fromEntries(GOLEM_EVENTS.map((name) => [name, 0]))
  let total = 0

  // 统一记录：不管事件是 bus.emit 发的还是器官直接 ctx.emit 发的，都过这一层。
  for (const name of GOLEM_EVENTS) {
    ctx.effect(() => ctx.on(GOLEM_EVENT_PREFIX + name, (payload) => {
      const event = payload && typeof payload === 'object' ? payload : { value: payload }
      counts[name] += 1
      total += 1
      recent.push({ name, ...event, at: event.at ?? Date.now() })
      while (recent.length > keep) recent.shift()
    }))
  }

  const emit = (name, payload = {}) => {
    if (!GOLEM_EVENTS.includes(name)) throw new Error(`golem bus: unknown event "${name}"`)
    const event = { ...payload, at: Date.now() }
    ctx.emit(GOLEM_EVENT_PREFIX + name, event)
    return event
  }

  const on = (name, handler) => {
    if (!GOLEM_EVENTS.includes(name)) throw new Error(`golem bus: unknown event "${name}"`)
    return ctx.on(GOLEM_EVENT_PREFIX + name, handler)
  }

  return {
    emit,
    on,
    counts,
    total: () => total,
    recent: (n = 10) => recent.slice(-n),
    snapshot: () => ({ counts: { ...counts }, total, recent: recent.slice(-12) }),
  }
}
