// 豆包桌面客户端的 CDP 控制：定位聊天页、写入输入框、回车发送、读取回复。
// 前提：豆包用 --remote-debugging-port=<port> 启动。

import WebSocket from 'ws'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function listTargets(port) {
  const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(4000) })
  if (!res.ok) throw new Error(`CDP HTTP ${res.status}`)
  return res.json()
}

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
      ws.on('error', () => { /* 连接中途断开不能变成未捕获异常 */ })
      resolve({
        send(method, params = {}) {
          return new Promise((res, rej) => {
            const id = ++seq
            const timer = setTimeout(() => { pending.delete(id); rej(new Error(`CDP 超时：${method}`)) }, 8000)
            pending.set(id, (msg) => { clearTimeout(timer); res(msg) })
            ws.send(JSON.stringify({ id, method, params }))
          })
        },
        close() { try { ws.close() } catch { /* ignore */ } },
      })
    })
    ws.once('error', reject)
  })
}

function pickTarget(list) {
  return list.find((item) => String(item.url || '').includes('doubao-launcher/chat/')) ||
    list.find((item) => String(item.url || '').includes('doubao-launcher/chat')) ||
    list.find((item) => String(item.url || '').includes('doubao-chat/chat')) ||
    list.find((item) => String(item.title || '').includes('豆包'))
}

function extractReply(body, text) {
  const index = body.lastIndexOf(text)
  if (index < 0) return ''
  const tail = body.slice(index + text.length)
  const junk = /^(今天|昨天|前天|\d{1,2}:\d{2}|免费|AI 生成.*|对话|项目|图片生成|视频生成|录音转写|更多技能|快速|新对话|工作台)$/
  const lines = tail.split('\n').map((line) => line.trim()).filter(Boolean)
  return lines
    .filter((line) => !junk.test(line) && !/^(今天|昨天|前天)\s+\d{1,2}:\d{2}$/.test(line))
    .slice(0, 8)
    .join('\n')
    .slice(0, 1200)
}

export async function doubaoSend({ port = 9333, text, timeoutMs = 20000 } = {}) {
  const value = String(text || '').trim()
  if (!value) throw new Error('发送内容为空')
  const list = await listTargets(port)
  const target = pickTarget(list)
  if (!target) throw new Error('没找到豆包聊天页（可能没有用调试端口启动）')
  const client = await connect(target.webSocketDebuggerUrl)
  try {
    await client.send('Runtime.enable')
    const script = `(() => {
      const el = document.querySelector('div.ProseMirror[contenteditable="true"]');
      if (!el) return { ok: false, error: 'no-input' };
      el.focus();
      document.execCommand('insertText', false, ${JSON.stringify(value)});
      return { ok: true, text: el.innerText };
    })()`
    const inserted = await client.send('Runtime.evaluate', { expression: script, returnByValue: true })
    const result = inserted.result?.result?.value
    if (!result?.ok) throw new Error('找不到豆包输入框')

    await sleep(250)
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })

    let verified = false
    let reply = ''
    let lastReply = ''
    let stable = 0
    const started = Date.now()
    while (Date.now() - started < timeoutMs) {
      await sleep(500)
      const probe = await client.send('Runtime.evaluate', {
        expression: `(() => { const el=document.querySelector('div.ProseMirror[contenteditable="true"]'); return JSON.stringify({ input: el ? el.innerText : '', body: document.body.innerText }); })()`,
        returnByValue: true,
      })
      const raw = probe.result?.result?.value
      if (!raw) continue
      const state = JSON.parse(raw)
      if (!verified && state.body.includes(value) && !state.input.includes(value)) verified = true
      if (!verified && !String(state.input || '').trim() && String(state.body || '').length > 0) verified = true
      if (verified) {
        const next = extractReply(state.body, value)
        if (next.length > lastReply.length) {
          lastReply = next
          stable = 0
        } else if (next) {
          stable += 1
        }
        if (lastReply && stable >= 3) {
          reply = lastReply
          break
        }
      }
    }
    if (!reply && lastReply) reply = lastReply
    return {
      ok: verified,
      verified,
      reply,
      title: target.title,
      url: target.url,
      port,
      error: verified ? null : '回车后没有在聊天里看到这条消息',
    }
  } finally {
    client.close()
  }
}

export async function doubaoSubmit({ port = 9333, text, timeoutMs = 6000 } = {}) {
  const value = String(text || '').trim()
  if (!value) throw new Error('发送内容为空')
  const list = await listTargets(port)
  const target = pickTarget(list)
  if (!target) throw new Error('没找到豆包聊天页（可能没有用调试端口启动）')
  const client = await connect(target.webSocketDebuggerUrl)
  try {
    await client.send('Runtime.enable')
    const script = `(() => {
      const el = document.querySelector('div.ProseMirror[contenteditable="true"]');
      if (!el) return { ok: false, error: 'no-input' };
      el.focus();
      document.execCommand('insertText', false, ${JSON.stringify(value)});
      return { ok: true, text: el.innerText };
    })()`
    const inserted = await client.send('Runtime.evaluate', { expression: script, returnByValue: true })
    const result = inserted.result?.result?.value
    if (!result?.ok) throw new Error('找不到豆包输入框')
    await sleep(250)
    await client.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
    await client.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 })
    let verified = false
    let lastError = null
    const started = Date.now()
    while (Date.now() - started < timeoutMs) {
      await sleep(300)
      const probe = await client.send('Runtime.evaluate', {
        expression: `(() => { const el=document.querySelector('div.ProseMirror[contenteditable="true"]'); return JSON.stringify({ input: el ? el.innerText : '', body: document.body.innerText }); })()`,
        returnByValue: true,
      })
      const raw = probe.result?.result?.value
      if (!raw) continue
      const state = JSON.parse(raw)
      if (state.body.includes(value) && !state.input.includes(value)) { verified = true; break }
      if (!String(state.input || '').trim() && String(state.body || '').length > 0) { verified = true; break }
      lastError = '回车后没有在聊天里看到这条消息'
    }
    return { ok: true, sent: true, verified, sentAt: Date.now(), text: value, title: target.title, url: target.url, port, error: verified ? null : '已发送，但页面暂未确认到消息文本' }
  } finally {
    client.close()
  }
}