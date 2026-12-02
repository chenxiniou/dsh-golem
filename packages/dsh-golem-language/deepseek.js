// DeepSeek 官方 TTS：POST https://api.deepseek.com/v1/tools/tts。
// 需要 DEEPSEEK_API_KEY（优先 DSH 凭据，其次环境变量）。

const ENDPOINT = 'https://api.deepseek.com/v1/tools/tts'
const TIMEOUT_MS = 60_000

/**
 * @param {{ text: string, voice: string, key: string, signal?: AbortSignal }} input
 * @returns {Promise<{ audio: Buffer, contentType: string }>}
 */
export async function deepseekTts({ text, voice, key, signal }) {
  if (!key) throw new Error('DeepSeek TTS 缺少 DEEPSEEK_API_KEY')
  const voiceId = String(voice || '').startsWith('deepseek/') ? String(voice).slice(9) : String(voice)
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
    body: JSON.stringify({ text: String(text), voice_id: voiceId, format: 'wav' }),
    signal: signal ?? AbortSignal.timeout(TIMEOUT_MS),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`DeepSeek TTS HTTP ${res.status}${detail ? `：${detail.slice(0, 200)}` : ''}`)
  }
  return { audio: Buffer.from(await res.arrayBuffer()), contentType: 'audio/wav' }
}
