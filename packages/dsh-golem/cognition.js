// 戈莱姆体内模块 3/6 · 认知策略（核心）
// 优雅注入宿主 llm 服务：服务存在时接入，不存在时模块仍加载、设置标签仍在。
import Schema from '@deepseek-ai/schemastery'

export const name = '认知策略'

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).description('启用认知策略模块').volatile(),
  model: Schema.string().default('gpt-4o-mini').description('推理用大模型').volatile(),
  apiKey: Schema.string().default('').description('大模型 API Key，留空则沿用宿主凭据').volatile(),
  systemPrompt: Schema.string().default('你是一个感知-行动闭环智能体。').description('系统提示词 / 人格').volatile(),
  enableChainOfThought: Schema.boolean().default(true).description('启用链式推理（CoT）').volatile(),
  memoryTopK: Schema.number().default(5).description('长期记忆检索条数（RAG）').volatile(),
  useLongTermMemory: Schema.boolean().default(true).description('读写长期记忆').volatile(),
})
