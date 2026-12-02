// 戈莱姆体内模块 6/6 · 反思策略 / 更新记忆（闭环关键）
// 只负责“这一轮做得怎么样、下次怎么改”，不直接参与回答；经验写回共享记忆。
import Schema from '@deepseek-ai/schemastery'

export const name = '反思策略'

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).description('启用反思策略模块（评估结果、沉淀经验）').volatile(),
  enableReobserve: Schema.boolean().default(true).description('行动需要观察时，触发视觉+听觉重新感知').volatile(),
  reflectionModel: Schema.string().default('').description('反思专用模型，留空 = 沿用认知模型').volatile(),
  writeToLongTermMemory: Schema.boolean().default(true).description('把反思经验写入长期记忆').volatile(),
  compareExpectedVsActual: Schema.boolean().default(true).description('对比「预期 plan」与「实际观察」生成经验').volatile(),
  cooldownTurns: Schema.number().default(0).description('同一反思冷却轮数（避免重复写入）').volatile(),
})
