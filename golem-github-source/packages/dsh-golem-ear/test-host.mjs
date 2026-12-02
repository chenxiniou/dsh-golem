// 离线验证 dsh-golem-ear 的 host 逻辑：假 ctx + 真桌宠 /voice/hear + 本地 WAV。
import http from 'node:http'
import { readFile } from 'node:fs/promises'

process.env.DSH_HOME = 'D:\\DeepSeekHarness\\golem-ear\\.test-home'

const { apply } = await import('./index.js')

const events = []
const routes = {}
const fakeCtx = {
  logger: { info: (m) => console.log('[info]', m), warn: (m) => console.log('[warn]', m), error: (m) => console.log('[error]', m) },
  get: () => undefined,
  effect: (fn) => fn(),
  inject: (deps, cb) => cb({
    effect: (fn) => fn(),
    webServer: {
      getOrigin: () => 'http://127.0.0.1:50358',
      register: (route) => { routes[route.path] = route.handler; return () => {} },
    },
  }),
  emit: (name, payload) => events.push({ name, payload }),
}

apply(fakeCtx)
console.log('routes:', Object.keys(routes))

const server = http.createServer((req, res) => routes['/golem-ear/api'](req, res))
server.listen(0, '127.0.0.1', async () => {
  try {
    const port = server.address().port
    const wav = await readFile('D:\\DeepSeekHarness\\golem-ear\\test-hear.wav')
    const res = await fetch(`http://127.0.0.1:${port}/golem-ear/api/transcribe`, {
      method: 'POST',
      headers: { 'content-type': 'audio/wav' },
      body: wav,
    })
    console.log('HTTP', res.status)
    console.log(await res.text())
    console.log('events:', JSON.stringify(events, null, 2))
  } catch (error) {
    console.error('FAIL', error)
  } finally {
    server.close()
  }
})
