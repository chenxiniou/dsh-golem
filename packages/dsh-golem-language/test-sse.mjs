// 验证 dsh-golem-language：SSE 推送「切句后的 say 事件」与 stop。
import http from 'node:http'

const base = process.argv[2] || 'http://127.0.0.1:57037'
const events = []

const req = http.get(base + '/golem-language/api/events', (res) => {
  console.log('sse status', res.statusCode, res.headers['content-type'])
  res.setEncoding('utf8')
  let buffer = ''
  res.on('data', (chunk) => {
    buffer += chunk
    let index
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, index)
      buffer = buffer.slice(index + 2)
      const lines = block.split('\n')
      const event = lines.find((l) => l.startsWith('event: '))?.slice(7)
      const data = lines.find((l) => l.startsWith('data: '))?.slice(6)
      if (!event) continue
      const payload = data ? JSON.parse(data) : null
      events.push({ event, payload })
      console.log('event:', event, JSON.stringify(payload))
      if (event === 'say') {
        setTimeout(() => {
          fetch(base + '/golem-language/api/stop', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
            .then((r) => r.json())
            .then((d) => console.log('stop api:', JSON.stringify(d)))
        }, 300)
      }
      if (event === 'stop') {
        req.destroy()
        console.log('done')
        process.exit(0)
      }
    }
  })
})

req.on('error', (e) => { console.error('sse error', e); process.exit(1) })

setTimeout(async () => {
  const res = await fetch(base + '/golem-language/api/say', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: '第一句先播。第二句边播边合成！第三句收尾？' }),
  })
  console.log('say api:', JSON.stringify(await res.json()))
}, 500)

setTimeout(() => { console.error('timeout'); process.exit(2) }, 10000)
