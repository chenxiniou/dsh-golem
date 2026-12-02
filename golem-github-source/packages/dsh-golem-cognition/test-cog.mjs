// 离线验证 dsh-golem-cognition：假 llm.stream + 假 ctx，验证 percept→say、记忆、取消。
import http from 'node:http'

process.env.DSH_HOME = 'D:\\DeepSeekHarness\\golem-cognition\\.test-home'

const { apply } = await import('./index.js')

const events = []
const handlers = {}
const routes = {}
const systems = []

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const llm = {
  async *stream(options) {
    systems.push(options.system)
    const userText = options.messages?.[0]?.content?.[0]?.text ?? ''
    if (userText.includes('慢慢想')) {
      for (let i = 0; i < 40; i++) {
        if (options.signal?.aborted) {
          const error = new Error('aborted')
          error.name = 'AbortError'
          throw error
        }
        await sleep(20)
      }
    }
    await sleep(20)
    yield { type: 'text-delta', index: 0, text: '你好，我是' }
    yield { type: 'text-delta', index: 0, text: '戈莱姆。' }
    yield { type: 'finish', reason: { kind: 'stop' } }
  },
}

const fakeCtx = {
  logger: { info: (m) => console.log('[info]', m), warn: (m) => console.log('[warn]', m), error: (m) => console.log('[error]', m) },
  get: (name) => {
    if (name === 'llm') return llm
    if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'stub', model: 'fake-model' }) }
    return undefined
  },
  on: (name, fn) => { handlers[name] = fn; return () => { delete handlers[name] } },
  effect: (fn) => fn(),
  emit: (name, payload) => events.push({ name, payload }),
  inject: (deps, cb) => cb({
    effect: (fn) => fn(),
    webServer: { getOrigin: () => 'http://127.0.0.1:53367', register: (route) => { routes[route.path] = route.handler; return () => {} } },
  }),
}

apply(fakeCtx)

const server = http.createServer((req, res) => routes['/golem-cognition/api'](req, res))
server.listen(0, '127.0.0.1', async () => {
  try {
    await sleep(50)
    console.log('percept handler:', typeof handlers['golem/percept'])

    handlers['golem/percept']({ text: '你好', final: true })
    await sleep(150)
    console.log('events after first:', JSON.stringify(events.map((e) => e.name), null, 0))
    console.log('say:', JSON.stringify(events.filter((e) => e.name === 'golem/say').map((e) => e.payload.text)))

    handlers['golem/percept']({ text: '我叫小蓝', final: true })
    await sleep(150)
    console.log('system contains memory:', systems.at(-1).includes('最近对话'), '|', systems.at(-1).split('\n').filter((l) => l.includes('：')).slice(-4).join(' / '))

    // 取消：慢慢想 → 随后新感知
    handlers['golem/percept']({ text: '慢慢想一下', final: true })
    await sleep(60)
    handlers['golem/percept']({ text: '换一句', final: true })
    await sleep(200)
    const says = events.filter((e) => e.name === 'golem/say').map((e) => e.payload.text)
    console.log('says after abort:', JSON.stringify(says))

    const base = `http://127.0.0.1:${server.address().port}/golem-cognition/api`
    const state = await fetch(base + '/state').then((r) => r.json())
    console.log('state.status:', JSON.stringify(state.status))
    console.log('state.memory.len:', state.memory.length, '| candidates:', JSON.stringify(state.candidates))

    const test = await fetch(base + '/test', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: '测试一句' }),
    }).then((r) => r.json())
    console.log('test:', JSON.stringify(test))

    const cleared = await fetch(base + '/memory', { method: 'DELETE' }).then((r) => r.json())
    console.log('clear:', JSON.stringify(cleared))
  } catch (error) {
    console.error('FAIL', error)
  } finally {
    server.close()
  }
})
