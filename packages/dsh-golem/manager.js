// 戈莱姆 · 主体入口（package.json 的 main 指向这里；cordis.patch.yml 唯一 entry 加载本文件）
//
// 插槽模式：
//   - host 半边（本文件）：合并六个体内模块的 Config，作为 Golems 命名空间的 schema 与默认值；
//     并通过 settings.configure({ auto: false }) 关闭 DSH 自动生成的原生设置页，避免与
//     client 半边注入的自定义 Golems 页面重复。
//   - client 半边（./client.js）：在 settings.section 插槽注册一个 id=Golems 的自定义页面，
//     纵向渲染模块区域，并声明 golem.module 子插槽供后续装入的外部模块注入。
//
// 运行时（本阶段新增）：
//   - bus.js    ：golem/* 事件总线（器官之间只靠事件相连，替换器官不影响别的器官）
//   - loop.js   ：驱动器，管理一次「轮次」的开始 / 收尾 / 超时 / 再感知
//   - pets.js   ：显示器层，扫描桌宠并投喂（气泡 / 动画 / 朗读），不改桌宠插件
//   - api.js    ：/golem/api/*，给设置页与后续器官使用的 HTTP 面
//
// 命名空间：cordis.patch.yml 的 entry id = "Golems"，client 通过 ctx.remote.settings 读写该命名空间。

import Schema from '@deepseek-ai/schemastery'
import { Config as VisionConfig } from './vision.js'
import { Config as HearingConfig } from './hearing.js'
import { Config as CognitionConfig } from './cognition.js'
import { Config as LanguageConfig } from './language.js'
import { Config as ActionConfig } from './action.js'
import { Config as ReflectionConfig } from './reflection.js'
import { createBus } from './bus.js'
import { createLoop } from './loop.js'
import { createPets } from './pets.js'
import { createApi } from './api.js'
import { createOrgans } from './organs.js'

export const name = 'Golems'

// 闭环总控参数（顶层），六个模块的参数以嵌套对象挂在下方；显示器参数同样在顶层。
export const Config = Schema.object({
  loopEnabled: Schema.boolean().default(true).description('启用感知 → 思考 → 行动 → 再感知 → 反思 完整闭环').volatile(),
  turnTimeoutMs: Schema.number().default(30000).description('单轮闭环超时（毫秒）').volatile(),
  maxTurns: Schema.number().default(0).description('最大连续轮数，0 = 不限').volatile(),
  reobserveOnMismatch: Schema.boolean().default(true).description('预期与实际不符时自动触发再感知').volatile(),
  logLevel: Schema.union(['debug', 'info', 'warn', 'error']).default('info').description('日志级别').volatile(),

  // 显示器（桌宠）参数：桌宠只是脸和嘴，不参与思考。
  displayPet: Schema.string().default('dsh-pet').description('选中的桌宠适配器 id（扫描结果里选择）').volatile(),
  displayPetId: Schema.string().default('main').description('桌宠实例 id（多开时选择具体那只）').volatile(),
  displaySpeak: Schema.boolean().default(true).description('投喂时让桌宠念出来（关掉则只弹气泡）').volatile(),
  displaySurface: Schema.union(['auto', 'web', 'desktop']).default('auto')
    .description('朗读从哪一端出：auto = 跟随桌宠的 display 配置').volatile(),

  vision: VisionConfig,
  hearing: HearingConfig,
  cognition: CognitionConfig,
  language: LanguageConfig,
  action: ActionConfig,
  reflection: ReflectionConfig,
})

export function apply(ctx, config) {
  const info = (m) => { try { ctx.logger.info(m) } catch { console.log(m) } }
  const warn = (m) => { try { ctx.logger.warn(m) } catch { console.warn(m) } }

  // 关闭 DSH 为 Golems 命名空间自动生成的原生（拍平）设置页 —— 自定义页面由 client 半边提供，
  // 否则左侧导航会出现两个 Golems 条目。参考：@deepseek-ai/dsh-agent-preset-registry。
  ctx.inject(['settings'], (child) => {
    child.effect(() => child.settings.configure({ auto: false }, ctx.fiber))
  })

  // 配置是 volatile 的：改设置不会重载插件，所以这里留一份「当前值」给驱动器和显示器读。
  // 注意：Cordis 会把 volatile 字段包装成可读对象，必须 unwrap 之后才是字符串/数字。
  const unwrap = (value) => {
    if (value && typeof value === 'object' && !Array.isArray(value) && typeof value.get === 'function') {
      try { return value.get() } catch { return value }
    }
    return value
  }
  let live = Object.fromEntries(Object.entries(config ?? {}).map(([key, value]) => [key, unwrap(value)]))
  const refresh = (settings) => {
    try {
      if (!settings) settings = ctx.settings
      if (!settings || typeof settings.describe !== 'function') return
      const view = settings.describe().find((row) => row.ns === 'Golems')
      if (view && view.value && typeof view.value === 'object') live = { ...live, ...view.value }
    } catch {
      /* settings 未就绪或命名空间还没注册：保留上一份 */
    }
  }

  let webServer = null
  const bus = createBus(ctx)
  const organs = createOrgans(ctx, info)
  const loop = createLoop(ctx, { bus, readConfig: () => live, log: info })
  const pets = createPets(ctx, {
    readConfig: () => live,
    log: info,
    getOrigin: () => (webServer ? webServer.getOrigin() : null),
  })
  try {
    ctx.provide('golem.pets', {
      interfaceVersion: 'golem.pets/1',
      register: (adapter) => pets.registerAdapter(adapter),
      list: () => pets.listAdapters(),
      scan: (options) => pets.scan(options),
    })
  } catch (error) {
    warn(`[golem/pets] 服务暴露失败：${error instanceof Error ? error.message : String(error)}`)
  }

  // 所有「说出来」都走总线：语言器官 / 测试接口 / 以后的行动反馈都发 golem/say，
  // 显示器统一负责把它变成气泡、动画和朗读。换桌宠只换显示器，不影响上面任何一环。
  ctx.effect(() => bus.on('say', (event) => {
    pets.say({
      text: String(event?.text ?? ''),
      // 声音交给语言器官（dsh-golem-language）播放；显示器只弹气泡、做动作，
      // 否则会和语言器官同时出声。
      speak: false,
      anim: event?.anim,
      duration: event?.duration,
    }).catch((error) => {
      const message = error instanceof Error ? error.message : String(error)
      warn(`[golem/pets] 投喂失败：${message}`)
      bus.emit('status', { state: 'error', detail: { where: 'display', message } })
    })
  }))

  ctx.inject(['webServer', 'settings'], (child) => {
    webServer = child.webServer
    refresh(child.settings)
    // 设置页首次读到的值可能早于命名空间注册，稍后再校准一次。
    const calibration = setTimeout(() => refresh(child.settings), 300)
    if (typeof calibration.unref === 'function') calibration.unref()
    child.effect(() => () => clearTimeout(calibration))
    child.on('settings/document-updated', (ns) => {
      if (ns === 'Golems') refresh(child.settings)
    })
    const handler = createApi(child, {
      bus,
      loop,
      pets,
      organs,
      readConfig: () => live,
      settings: child.settings,
      log: info,
    })
    child.effect(() => child.webServer.register({ kind: 'prefix', path: '/golem/api', handler }))
    info(`[golem] 运行时接口就绪：${child.webServer.getOrigin()}/golem/api`)
  })

  info(`[golem] 闭环总开关=${live.loopEnabled}  maxTurns=${live.maxTurns}  显示器=${live.displayPet}/${live.displayPetId}  视觉=${unwrap(config.vision?.enabled)}  听觉=${unwrap(config.hearing?.enabled)}  认知策略=${unwrap(config.cognition?.enabled)}  语言=${unwrap(config.language?.enabled)}  行动=${unwrap(config.action?.enabled)}  反思策略=${unwrap(config.reflection?.enabled)}`)
  ctx.effect(() => {
    // 后续阶段：内置六模块会作为真正的子插件挂载到这里（当前只提供插槽与配置位）。
    return () => {}
  })
}
