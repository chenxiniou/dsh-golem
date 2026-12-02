// 戈莱姆体内模块 2/6 · 听觉感知
import Schema from '@deepseek-ai/schemastery'

export const name = '听觉感知'

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).description('启用听觉感知模块').volatile(),
  model: Schema.string().default('whisper').description('语音识别模型（Whisper / FunASR 等）').volatile(),
  apiKey: Schema.string().default('').description('ASR 服务 API Key，留空则沿用宿主凭据').volatile(),
  language: Schema.string().default('zh').description('识别语言（zh / en / auto）').volatile(),
  vadSensitivity: Schema.number().default(3).description('语音活动检测灵敏度（0~5，越高越易触发）').volatile(),
  wakeWord: Schema.string().default('').description('唤醒词，留空 = 持续监听（建议配合 VAD）').volatile(),
  reobserveAfterAction: Schema.boolean().default(true).description('行动后自动重新听环境反馈').volatile(),
})
