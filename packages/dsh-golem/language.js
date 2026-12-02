// 戈莱姆体内模块 4/6 · 语言表达
import Schema from '@deepseek-ai/schemastery'

export const name = '语言表达'

export const Config = Schema.object({
  enabled: Schema.boolean().default(true).description('启用语言表达模块').volatile(),
  ttsEngine: Schema.string().default('edge-tts').description('语音合成引擎（edge-tts / CosyVoice / 云端 TTS）').volatile(),
  ttsVoice: Schema.string().default('default').description('发音人 / 音色').volatile(),
  streamingSpeech: Schema.boolean().default(true).description('流式输出（边生成边说）').volatile(),
  interruptOnUserSpeech: Schema.boolean().default(true).description('用户开口时立即打断播报').volatile(),
})
