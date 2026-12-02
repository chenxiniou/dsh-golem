// 戈莱姆体内模块 5/6 · 行动执行
// 优雅注入宿主 tools 服务，用于注册 / 调用工具。
import Schema from '@deepseek-ai/schemastery'

export const name = '行动执行'

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).description('启用行动执行模块').volatile(),
  allowedTools: Schema.string().default('weather_tool,look_around').description('允许调用的工具，逗号分隔（留空 = 全部）').volatile(),
  needObserveByDefault: Schema.boolean().default(true).description('未知工具默认行动后需要重新感知确认').volatile(),
  confirmDangerous: Schema.boolean().default(true).description('危险操作（删除/转账等）执行前二次确认').volatile(),
  actionTimeoutMs: Schema.number().default(15000).description('单个工具调用超时（毫秒）').volatile(),
})
