import WebSocket from 'ws'

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url)
    const pending = new Map()
    let seq = 0
    ws.on('message', (raw) => {
      let msg
      try { msg = JSON.parse(raw.toString()) } catch { return }
      if (msg.id && pending.has(msg.id)) {
        pending.get(msg.id)(msg)
        pending.delete(msg.id)
      }
    })
    ws.once('open', () => {
      ws.on('error', () => {})
      resolve({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const id = ++seq
            const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP 超时：${method}`)) }, 8000)
            pending.set(id, (msg) => { clearTimeout(timer); res(msg) })
            ws.send(JSON.stringify({ id, method, params }))
          })
        },
        close() { try { ws.close() } catch {} },
      })
    })
    ws.once('error', reject)
  })
}

export async function domSnapshot({ port = 9333, maxChars = 12000 } = {}) {  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(4000) })
  if (!res.ok) throw new Error(`CDP HTTP ${res.status}`)
  const list = await res.json()
  const target = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl)
  if (!target) throw new Error('没有可用的页面目标')
  const client = await connect(target.webSocketDebuggerUrl)
  try {
    await client.send('Runtime.enable')
    const expression = `(() => {
      const text = (document.body && document.body.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, ${Math.max(500, Number(maxChars) || 12000)});
      const buttons = [...document.querySelectorAll('button,[role="button"]')].slice(0, 80).map((el) => ({ text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 120), tag: el.tagName }));
      const inputs = [...document.querySelectorAll('input,textarea,[contenteditable="true"]')].slice(0, 40).map((el) => ({ tag: el.tagName, type: el.getAttribute('type') || '', placeholder: el.getAttribute('placeholder') || '', text: (el.innerText || el.value || '').trim().slice(0, 200) }));
      return { title: document.title, url: location.href, text, buttons, inputs };
    })()`
    const reply = await client.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (reply.error) throw new Error(reply.error.message || 'CDP evaluate failed')
    const value = reply.result?.result?.value
    if (!value) throw new Error('DOM 结果为空')
    return value
  } finally {
    client.close()
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function listPages(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(4000) })
  if (!res.ok) throw new Error(`CDP HTTP ${res.status}`)
  const list = await res.json()
  return list.filter((item) => item.type === 'page' && item.webSocketDebuggerUrl)
}

const CHAT_EXPR = `(() => {
  const nodes = [...document.querySelectorAll('[class*="sendMessage-"], [class*="receiveMessage-"]')];
  const seen = new Set();
  const out = [];
  for (const el of nodes) {
    const cls = String(el.className || '');
    const raw = String(el.innerText || '').trim();
    if (!raw) continue;
    const lines = raw.split('\\n').map((line) => line.trim()).filter(Boolean);
    const timeAt = lines.findIndex((line) => /^(?:(?:今天|昨天|前天)\\s+)?\\d{1,2}:\\d{2}/.test(line));
    const text = (timeAt >= 0 ? lines.slice(0, timeAt) : lines).join(' ').replace(/\\s+/g, ' ').trim();
    if (!text || text.length > 4000 || seen.has(text)) continue;
    const role = /receiveMessage/i.test(cls) ? 'assistant' : /sendMessage/i.test(cls) ? 'user' : 'unknown';
    seen.add(text);
    out.push({ id: el.getAttribute('data-message-id') || String(out.length), role, text, index: out.length });
  }
  return out;
})()`

export async function readChat({ port = 9333, cursor = 0, timeoutMs = 12000, intervalMs = 500, baseline = false, previous = '', stableMs = 2500, stableChecks = 2 } = {}) {
  const started = Date.now()
  let last = { messages: [], cursor: Number(cursor) || 0, source: 'dom', confidence: 0, title: '', url: '' }
  let candidate = ''
  let candidateAt = 0
  let stableCount = 0
  while (Date.now() - started < Math.max(1000, Number(timeoutMs) || 12000)) {
    const pages = await listPages(port)
    const target = pages.find((item) => /doubao-launcher\/chat\/[A-Za-z0-9_-]+/i.test(String(item.url || ''))) ||
      pages.find((item) => /doubao-launcher\/chat/i.test(String(item.url || ''))) ||
      pages.find((item) => /doubao-chat\/chat/i.test(String(item.url || ''))) ||
      pages.find((item) => /doubao|chat/i.test(String(item.url || '') + ' ' + String(item.title || '')) && !/launcher|background|cross-site/i.test(String(item.url || ''))) ||
      pages[0]
    if (!target) throw new Error('没有可用的聊天页面目标（需要调试端口）')
    const client = await connect(target.webSocketDebuggerUrl)
    try {
      await client.send('Runtime.enable')
      const reply = await client.send('Runtime.evaluate', { expression: CHAT_EXPR, returnByValue: true, awaitPromise: true })
      if (reply.error) throw new Error(reply.error.message || 'CDP evaluate failed')
      const all = Array.isArray(reply.result?.result?.value) ? reply.result.result.value : []
      const lastAssistant = [...all].reverse().find((row) => row.role === 'assistant' || row.role === 'unknown')
      if (baseline) return { messages: [], cursor: all.length, total: all.length, lastReply: lastAssistant?.text || '', source: 'dom', confidence: 1, title: target.title || '', url: target.url || '' }
      if (previous && lastAssistant && lastAssistant.text === previous) {
        candidate = ''
        candidateAt = 0
        stableCount = 0
        await sleep(Math.max(250, Number(intervalMs) || 500))
        continue
      }
      if (lastAssistant?.text) {
        if (lastAssistant.text !== candidate) {
          candidate = lastAssistant.text
          candidateAt = Date.now()
          stableCount = 0
          await sleep(Math.max(250, Number(intervalMs) || 500))
          continue
        }
        if (Date.now() - candidateAt < Math.max(300, Number(stableMs) || 2500)) {
          await sleep(Math.max(250, Number(intervalMs) || 500))
          continue
        }
        stableCount += 1
        if (stableCount < Math.max(1, Number(stableChecks) || 2)) {
          await sleep(Math.max(250, Number(intervalMs) || 500))
          continue
        }
      }
      const messages = previous ? all : all.slice(Number(cursor) || 0)
      last = { messages, cursor: all.length, total: all.length, source: 'dom', confidence: messages.length ? 0.85 : 0, title: target.title || '', url: target.url || '' }
      const hasAssistant = messages.some((m) => m.role === 'assistant' || m.role === 'unknown')
      if (hasAssistant) return last
    } finally {
      client.close()
    }
    await sleep(Math.max(250, Number(intervalMs) || 500))
  }
  return last
}