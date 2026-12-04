// 戈莱姆体内模块 1/6 · 视觉感知
// 设置页标签「视觉感知」，右侧参数由下方 Config 的 volatile() 字段自动生成。
import Schema from '@deepseek-ai/schemastery'

export const name = '视觉感知'

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).description('启用视觉感知模块').volatile(),
  model: Schema.string().default('Qwen-VL').description('视觉模型（多模态大模型 / ViT / CLIP）').volatile(),
  apiKey: Schema.string().default('').description('视觉模型 API Key，留空则沿用宿主凭据').volatile(),
  frameIntervalMs: Schema.number().default(1000).description('画面采样间隔（毫秒），0 = 仅画面变化时触发').volatile(),
  reobserveAfterAction: Schema.boolean().default(true).description('行动后自动重新观察画面').volatile(),
  confidenceThreshold: Schema.number().default(0.5).description('目标识别置信度阈值（0~1）').volatile(),
})
