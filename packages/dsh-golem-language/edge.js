// Edge TTS：走微软 Edge 朗读的 WebSocket 协议，不需要 API key。
// 只负责“文字 → mp3 字节”，不做缓存、队列与播放。

import { createHash, randomUUID } from 'node:crypto'
import WebSocket from 'ws'

const TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4'
const VERSION = '1-155.0.4283.45'
const ENDPOINT = 'wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1'
const TIMEOUT_MS = 30_000

/** Sec-MS-GEC：Windows file time 按 5 分钟取整后与 token 拼接做 SHA-256。 */
function secMsGec(now = Date.now()) {
  const ticks = Math.floor(now / 1000) + 11644473600
  const rounded = ticks - (ticks % 300)
  return createHash('sha256').update(`${rounded * 10_000_000}${TOKEN}`).digest('hex').toUpperCase()
}

function escapeXml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * @param {{ text: string, voice: string, rate?: string, signal?: AbortSignal }} input
 * @returns {Promise<Buffer>} mp3 字节
 */
export function edgeTts({ text, voice, rate = '+0%', signal }) {
  const voiceName = String(voice || '').startsWith('edge/') ? String(voice).slice(5) : String(voice)
  if (!voiceName) throw new Error('Edge 音色为空')
  if (!text || !String(text).trim()) throw new Error('text 为空')

  const connectionId = randomUUID()
  const requestId = randomUUID().replace(/-/g, '')
  const query = new URLSearchParams({
    'Ocp-Apim-Subscription-Key': TOKEN,
    'Sec-MS-GEC': secMsGec(),
    'Sec-MS-GEC-Version': VERSION,
    ConnectionId: connectionId,
  })

  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${ENDPOINT}?${query.toString()}`, {
      headers: {
        Pragma: 'no-cache',
        'Cache-Control': 'no-cache',
        Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36 Edg/155.0.0.0',
      },
    })
    ws.binaryType = 'arraybuffer'
    const chunks = []
    let settled = false
    let timer = null

    const cleanup = () => {
      if (timer) clearTimeout(timer)
      try { ws.terminate() } catch { /* ignore */ }
    }
    const fail = (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }
    const finish = () => {
      if (settled) return
      settled = true
      cleanup()
      if (chunks.length === 0) reject(new Error('Edge TTS 没有返回音频'))
      else resolve(Buffer.concat(chunks))
    }

    if (signal) {
      signal.addEventListener('abort', () => fail(new Error('Edge TTS 已取消')), { once: true })
    }

    ws.on('open', () => {
      const timestamp = new Date().toUTCString()
      const config = {
        context: {
          synthesis: {
            audio: {
              metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
              outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
            },
          },
        },
      }
      ws.send(`X-Timestamp:${timestamp}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n${JSON.stringify(config)}`)
      const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-CN">` +
        `<voice name="${voiceName}"><prosody pitch="+0Hz" rate="${rate}" volume="+0%">${escapeXml(text)}</prosody></voice></speak>`
      ws.send(`X-RequestId:${requestId}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${timestamp}\r\nPath:ssml\r\n\r\n${ssml}`)
    })

    ws.on('message', (data, isBinary) => {
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data)
      if (!isBinary) {
        if (buffer.toString('utf8').includes('Path:turn.end')) finish()
        return
      }
      if (buffer.length < 2) return
      const headerLength = buffer.readUInt16BE(0)
      const header = buffer.subarray(2, 2 + headerLength).toString('utf8')
      if (!header.includes('Path:audio')) return
      const audio = buffer.subarray(2 + headerLength)
      if (audio.length > 0) chunks.push(audio)
    })

    ws.on('error', (error) => fail(new Error(`Edge TTS 连接失败：${error.message}`)))
    ws.on('close', () => {
      if (!settled) fail(new Error('Edge TTS 连接提前关闭'))
    })

    timer = setTimeout(() => fail(new Error('Edge TTS 超时')), TIMEOUT_MS)
    if (typeof timer.unref === 'function') timer.unref()
  })
}
