// 离线验证：speechToText 引擎路径 + 唤醒词过滤 + 配置接口。
import http from 'node:http'
import { readFile } from 'node:fs/promises'

process.env.DSH_HOME = 'D:\\DeepSeekHarness\\golem-ear\\.test-home-stt'

const { apply } = await import('./index.js')

const events = []
const routes = {}
const stub = {
  listProviders: () => [{ id: 'stub', name: 'Stub', languages: ['zh'] }],
  snapshot: () => ({ providers: [{ id: 'stub', name: 'Stub', preparation: { phase: 'ready' } }], selection: { providerId: 'stub', language: 'zh' } }),
  resolve: (request) => ({ audio: request.audio, language: request.language, provider: { info: { id: 'stub' } } }),
  transcribe: async () => ({ text: '本地识别：小蓝，该喝水了', audioSeconds: 1, inferenceSeconds: 0.1 }),
  prepare: () => {},
}

const fakeCtx = {
  logger: { info: (m) => console.log('[info]', m), warn: (m) => console.log('[warn]', m), error: (m) => console.log('[error]', m) },
  get: (name) => (name === 'speechToText' ? stub : undefined),
  effect: (fn) => fn(),
  inject: (deps, cb) => cb({
    effect: (fn) => fn(),
    webServer: { getOrigin: () => 'http://127.0.0.1:50358', register: (route) => { routes[route.path] = route.handler; return () => {} } },
  }),
  emit: (name, payload) => events.push({ name, payload }),
}

apply(fakeCtx)
const server = http.createServer((req, res) => routes['/golem-ear/api'](req, res))

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port
  const base = `http://127.0.0.1:${port}/golem-ear/api`
  try {
    const wav = await readFile('D:\\DeepSeekHarness\\golem-ear\\test-hear.wav')
    const post = (path, body, type = 'application/json') => fetch(base + path, {
      method: 'POST', headers: { 'content-type': type }, body,
    }).then(async (r) => ({ status: r.status, body: await r.json() }))

    console.log('config wakeWord:', JSON.stringify((await post('/config', JSON.stringify({ wakeWord: '小爱', engine: 'speechToText' }))).body))

    const miss = await post('/transcribe', wav, 'audio/wav')
    console.log('no-wake:', miss.status, JSON.stringify(miss.body))

    await post('/config', JSON.stringify({ wakeWord: '小蓝', engine: 'speechToText' }))
    const hit = await post('/transcribe', wav, 'audio/wav')
    console.log('again:', hit.status, JSON.stringify(hit.body))

    // 去掉唤醒词限制再测一次
    await post('/config', JSON.stringify({ wakeWord: '', engine: 'speechToText' }))
    const open = await post('/transcribe', wav, 'audio/wav')
    console.log('open:', open.status, JSON.stringify(open.body))

    const state = await fetch(base + '/state').then((r) => r.json())
    console.log('state:', JSON.stringify({ engines: state.engines, count: state.status.count, last: state.status.lastText, providers: state.providers.map((p) => p.id) }))
    console.log('events:', JSON.stringify(events, null, 2))
  } catch (error) {
    console.error('FAIL', error)
  } finally {
    server.close()
  }
})
