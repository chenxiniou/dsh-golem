# Golems 应用手册

> 一个身体，六个可替换器官：视觉、听觉、认知、语言、行动、反思。  
> 这份文档分两部分：**怎么用**，以及**怎么给 Golems 做器官插件**。

---

## 1. Golems 是什么

Golems 不是“一个更聪明的聊天框”，而是一个有身体结构的智能体框架。

- **核心 `dsh-golem`** 只负责：事件总线、回合驱动、器官注册表、显示器、设置页壳子。
- **六个器官** 各自负责一种能力，通过 `golem/*` 事件和少数 Service 互相协作。
- **认知器官持有记忆、经验、情绪、热词**。换掉认知 = 换一个人；旧脑的数据留在旧目录。
- 器官可以单独替换、停用、升级，不需要改核心。

设计原则：

1. **脑即人**：记忆跟着认知走，不跟着核心走。
2. **器官只执行 + 如实反馈**；要不要重试、怎么理解，由认知决定。
3. **失败必须说出来**，不能假装成功。
4. **原始输入保留**：耳朵的原始转写、行动的原始参数都要可追溯。

---

## 2. 快速开始

### 2.1 前置条件

- DeepSeek Harness Desktop **0.2.x**
- 一个 profile（本文以 `desktop` 为例）
- 核心插件：`dsh-golem`
- 至少装上你想用的器官：
  - `dsh-golem-vision`
  - `dsh-golem-ear`
  - `dsh-golem-cognition`
  - `dsh-golem-language`
  - `dsh-golem-action`
  - `dsh-golem-reflection`
- 可选：`dsh-pet` 作为显示器

### 2.2 安装

本地目录安装：

```bash
dsh plugin --profile desktop add C:\path\to\dsh-golem
dsh plugin --profile desktop add C:\path\to\dsh-golem-vision
dsh plugin --profile desktop add C:\path\to\dsh-golem-ear
dsh plugin --profile desktop add C:\path\to\dsh-golem-cognition
dsh plugin --profile desktop add C:\path\to\dsh-golem-language
dsh plugin --profile desktop add C:\path\to\dsh-golem-action
dsh plugin --profile desktop add C:\path\to\dsh-golem-reflection
```

从 npm / GitHub 安装时换成包名或 `github:用户/仓库` 即可。

安装后重启 DSH，或在设置 → 插件里逐个启用。

### 2.3 打开 Golems

设置里会多出一个 **Golems** 页面。

从上到下通常是：

```
身体构成
视觉感知
听觉感知
认知策略
语言表达
行动执行
反思
```

每个区域都能折叠。区域标题右边的徽标表示在线/待机/缺器官。

### 2.4 第一次说话

1. 确认听觉器官在线。
2. 如果使用本地识别，确认「自动加载本地识别引擎」打开。
3. 对麦克风说一句短话，例如：

> 七七，在吗？

4. 认知会决定：
   - 回一句话；
   - 或调用行动器官；
   - 或先追问；
   - 或沉默。

---

## 3. 日常使用

### 3.1 身体构成

「身体构成」显示六个槽位：

| 槽 | 作用 |
|---|---|
| 视觉 | 看前台窗口、截图、屏幕信息 |
| 听觉 | 麦克风/系统声音、转写、声纹 |
| 认知 | 理解、决策、记忆、经验、情绪、热词 |
| 语言 | 把回复说出来 |
| 行动 | 打开网页/应用、发消息、控制音乐、截图 |
| 反思 | 观察回合结果，写经验，调整状态 |

每个槽显示：

- 在线器官 id
- 版本
- 能力
- 协商结果（缺什么、是否降级）

如果显示「已安装 · 未启用」，去设置 → 插件里启用对应 bundle。

### 3.2 听觉

听觉负责“听到文字”，不负责“理解”。

关键设置：

- **引擎**：自动 / 本地 speechToText / 桌宠
- **唤醒词**：留空表示听到就发
- **VAD 门槛**：环境噪声大时调高
- **句尾静音**：说慢了就调大，默认 700ms 左右
- **自动加载本地识别引擎**：开启后启动自动准备
- **声纹**：注册后只认你的声音

注意：

- 热词/别名已经**不在听觉里**，统一在「认知策略 → 热词」。
- 耳朵只上报原始转写、引擎、置信度；理解由认知完成。
- 本地模型第一次使用需要准备/下载；之后每次启动会自动加载。

### 3.3 视觉

视觉通常做两件事：

- 定时采集前台窗口标题/进程，发 `golem/percept`
- 按需截图，返回图片路径

它不是“持续录屏”，只在窗口变化或你要求截图时工作。

### 3.4 认知

认知面板通常有这些标签：

| 标签 | 用途 |
|---|---|
| 策略 | 人设、路由、模型、预算、表达风格 |
| 记忆 | 长期事实、偏好、别名之外的稳定信息 |
| 经验 | 反思写回的“什么情况下怎么做” |
| 热词 | 专有名词词库，参与理解和行动规划 |
| 状态 | 精力、专注、心情、情绪 |
| 想法 | 自发想法 |
| 调试 | 最近回合、路由、耗时 |

#### 热词

热词是**认知的独立词库**，不是记忆条目。

每条热词有：

- 文本
- 类型：人名 / 歌名 / 应用 / 地名 / 品牌 / 普通词
- 权重：0.1 ~ 3
- 来源：手动 / 导入 / 记忆提取
- 启用状态

可以用三种方式加入：

1. 手动添加
2. 文本导入：一行一个，或逗号分隔
3. 文件导入：`.txt` / `.json`
4. 「从记忆提取」：让模型从记忆里抽取专有名词

热词会进入：

- 快答/深答提示
- 行动规划提示
- 音乐纠错提示

它不会直接改 ASR 解码，只影响“听到之后怎么理解”。

### 3.5 语言与桌宠

- **语言**：把 `golem/say` 变成声音；支持不同 TTS 引擎。
- **桌宠**：显示器，负责气泡、动画、可选朗读。
- 关掉语言也能用文字；关掉桌宠不影响认知和行动。

### 3.6 行动

行动面板现在按“能力卡片”展示，而不是一堆写死按钮。

常见能力：

- 打开网页
- 打开应用
- 切换窗口
- 输入文字
- 给豆包发消息
- 截图
- 记笔记
- 定时提醒
- 放歌 / 播放控制 / 下一首 / 上一首

每张卡有：

- 说明
- 示例参数
- 是否可用
- 「试跑」

下面还有调试台：

- 选工具
- 改 JSON 参数
- 执行
- 看最近一次的 args / result / 耗时

### 3.7 音乐

音乐依赖 `lx-music-for-dsh` 和音源脚本。

- 行动器官代理 `music_*` 工具；
- 没有音源时只能搜索，不能出声；
- 音源在 lx-music 侧边栏卡片 → 设置 → 音源管理导入；
- 认知可以在“没搜到”时尝试纠正歌手/歌名后重搜。

### 3.8 反思

反思观察：

- 用户说了什么
- 七七回了什么
- 有没有被打断
- 下一句是继续、纠正、重复还是结束
- 行动成功还是失败

它会把结论写成经验、调整情绪/状态，或把待确认事实交给认知。

### 3.9 换脑

换认知的步骤：

1. 停用旧认知 bundle
2. 启用新认知 bundle
3. 打开 `/golem/api/organs`，确认 `cognition` 槽的 id 和接口版本
4. 旧脑数据仍在原来的目录
5. 想保留记忆，先在旧脑面板导出，再在新脑导入

---

## 4. 运行时架构

### 4.1 核心与器官

```
dsh-golem（核心）
├─ bus        事件总线
├─ loop       回合驱动
├─ organs     器官注册表/能力协商
├─ pets       桌宠适配器
├─ api        /golem/api
└─ client     Golems 设置页

器官（独立插件）
├─ vision
├─ hearing
├─ cognition
├─ language
├─ action
└─ reflection
```

核心不持有记忆，不替器官思考。

### 4.2 槽位与接口版本

| 槽 | 接口 | 必需能力 | 可选能力 |
|---|---|---|---|
| `vision` | `golem.vision/1` | 无 | 无 |
| `hearing` | `golem.hearing/1` | `asr` | `voiceprint`、`ambient`、`wakeWord` |
| `cognition` | `golem.cognition/1` | `memory`、`routes` | `experience`、`state`、`muse`、`tools`、`streaming` |
| `language` | `golem.language/1` | `tts` | `streaming` |
| `action` | `golem.action/1` | 无 | `tools` |
| `reflection` | `golem.reflection/1` | `experience` | `state`、`pendingFacts` |

协商规则：

1. 接口 base 必须匹配；
2. major 必须匹配；
3. 缺必需能力 → 拒绝注册；
4. 缺可选能力 → 接受，只记录；
5. `requires` 中 `optional: false` 的服务缺失 → 拒绝；
6. `requires` 中 `optional: true` 的服务缺失 → 接受，`degraded: true`。

### 4.3 服务

| 服务 | 提供者 | 用途 |
|---|---|---|
| `golem.organs` | 核心 | 器官注册表 |
| `golem.pets` | 核心 | 桌宠适配器注册 |
| `golem.memory` | 认知 | 记忆/经验/状态/导出导入 |
| `golem.cognition` | 认知 | 认知能力/状态 |
| `golem.language` | 语言 | TTS |
| `golem.hearing` | 听觉 | ASR/声纹/环境声 |
| `golem.reflection` | 反思 | 经验/状态/待确认 |
| `golem.action` | 行动 | 工具执行入口 |

器官之间不直接 import，优先走事件或 Service。

### 4.4 事件

| 事件 | 方向 | 说明 |
|---|---|---|
| `golem/percept` | 感觉 → 认知 | 视觉/听觉输入 |
| `golem/thought` | 认知 → 外部 | 思考/计划 |
| `golem/action` | 认知/核心 → 行动 | 要执行动作 |
| `golem/observation` | 行动 → 反思/认知 | 动作结果 |
| `golem/say` | 认知 → 语言/桌宠 | 要说话 |
| `golem/spoken` | 语言 → 反思/认知 | 说完/被打断 |
| `golem/feedback` | 所有器官 → 认知 | 统一反馈 |
| `golem/status` | 任意 → 面板 | 状态广播 |
| `golem/organs/ready` | 核心 | 器官注册表就绪 |
| `golem/organ/attached` | 核心 | 器官接入 |
| `golem/organ/detached` | 核心 | 器官断开 |
| `golem/organ/negotiated` | 核心 | 协商结果变化 |

所有事件都带 `at` 毫秒时间戳。

### 4.5 统一反馈协议

新器官应尽量发：

```js
ctx.emit('golem/feedback', {
  organ: 'action',          // 器官名
  kind: 'action_result',    // 事件类型
  status: 'failed',         // ok | failed | interrupted
  code: 'NOT_FOUND',        // 可选错误码
  payload: { ... },         // 原始结果
  at: Date.now(),
})
```

推荐错误码：

- `NOT_FOUND`
- `NO_SOURCE`
- `PLAYBACK_FAILED`
- `TIMEOUT`
- `UNKNOWN_TOOL`
- `ACTION_FAILED`

认知会保留最近反馈，并用它决定下一步；器官不要自己偷偷重试。

### 4.6 数据目录

默认 `%DSH_HOME%`（通常是 `C:\Users\<你>\.dsh`）：

```
~/.dsh/
├─ golem-cognition/
│  ├─ memory.json
│  ├─ experience.json
│  ├─ hotwords.json
│  ├─ state.json
│  ├─ working.json
│  └─ turns.jsonl
├─ golem-ear/
│  ├─ config.json
│  └─ voiceprint.json
├─ golem-action/
│  └─ config.json
├─ golem-vision/
│  ├─ config.json
│  └─ shots/
├─ golem-language/
└─ golem-reflection/
```

换认知时，数据留在旧认知目录，不自动迁移。  
认知面板的「记忆」页提供「导出记忆 / 导入记忆」，导出内容包括记忆、经验、状态和热词。

---

## 5. 制作一个器官插件

下面用一个 **控制台语言器官** 作为完整例子：

- 槽：`language`
- 能力：`tts`
- 行为：收到 `golem/say` 时打印到控制台，并发 `golem/spoken` 和 `golem/feedback`
- 带一个简单面板

这个例子故意不接真实 TTS，方便你替换成自己的引擎。

### 5.1 目录结构

```
dsh-golem-language-console/
├─ package.json
├─ index.js
├─ client.js
├─ cordis.patch.yml
└─ README.md
```

### 5.2 package.json

```json
{
  "name": "dsh-golem-language-console",
  "version": "0.1.0",
  "description": "Golems 语言器官示例：把 golem/say 打印到控制台",
  "type": "module",
  "main": "index.js",
  "files": [
    "index.js",
    "client.js",
    "cordis.patch.yml",
    "README.md"
  ],
  "exports": {
    ".": "./index.js",
    "./client": "./client.js",
    "./cordis.patch.yml": "./cordis.patch.yml",
    "./package.json": "./package.json"
  },
  "dsh": {
    "golem": {
      "slot": "language",
      "interfaceVersion": "golem.language/1",
      "capabilities": ["tts"]
    },
    "bundle": {
      "patch": "./cordis.patch.yml"
    },
    "client": {
      "inject": [
        "@deepseek-ai/dsh-api-remotes",
        "@deepseek-ai/dsh-client-ui-settings"
      ],
      "platform": "web"
    }
  },
  "engines": {
    "node": ">=22",
    "dsh": ">=0.2.0 <0.3.0"
  },
  "peerDependencies": {
    "@deepseek-ai/cordis": "~4.1.0",
    "@deepseek-ai/dsh-api-remotes": ">=0.2.0-rc.1 <0.3.0",
    "@deepseek-ai/dsh-client-ui-settings": ">=0.2.0-rc.1 <0.3.0",
    "react": "^18.2.0"
  },
  "license": "MIT"
}
```

要点：

- `dsh.golem.slot` 决定接入哪个槽；
- `dsh.golem.interfaceVersion` 必须和槽的版本一致；
- `dsh.golem.capabilities` 是安装清单用；运行时还要实现 `capabilities()`；
- `dsh.bundle.patch` 让 `dsh plugin add` 自动激活；
- `dsh.client` 声明浏览器半边。

### 5.3 index.js

```js
export const name = 'dsh-golem-language-console'

export function apply(ctx) {
  const info = (message) => {
    try { ctx.logger.info(message) } catch { console.log(message) }
  }

  let registered = false
  const registry = () => {
    try { return ctx.get('golem.organs') } catch { return null }
  }

  const tryRegister = () => {
    if (registered) return
    const organs = registry()
    if (!organs) return
    const result = organs.register({
      slot: 'language',
      id: 'dsh-golem-language-console',
      interfaceVersion: 'golem.language/1',
      capabilities: () => ({ tts: true }),
      status: () => ({ ok: true, engine: 'console' }),
    })
    if (!result.ok) {
      info('[console-language] 未接入语言槽：' + result.error)
      return
    }
    registered = true
    info('[console-language] 已接入语言槽')
  }

  tryRegister()
  ctx.effect(() => ctx.on('golem/organs/ready', () => tryRegister(true)))

  ctx.effect(() => {
    const off = ctx.on('golem/say', (event) => {
      const text = String(event?.text ?? '').trim()
      if (!text) return

      // 真实器官这里应该调用 TTS；示例只打印。
      console.log('[console-language]', text)

      const at = Date.now()
      ctx.emit('golem/spoken', {
        sayId: event.sayId ?? null,
        turnId: event.turnId ?? null,
        interrupted: false,
        reason: 'console',
        ms: 0,
        text,
        at,
      })
      ctx.emit('golem/feedback', {
        organ: 'language',
        kind: 'spoken',
        status: 'ok',
        payload: { text, engine: 'console' },
        at,
      })
    })
    return () => { try { off() } catch { /* ignore */ } }
  })

  // 可选：暴露服务，方便别的插件直接调用。
  try {
    ctx.provide('golem.language', {
      interfaceVersion: 'golem.language/1',
      speak: (text) => ctx.emit('golem/say', { text: String(text ?? ''), at: Date.now() }),
    })
  } catch (error) {
    info('[console-language] 服务暴露失败：' + String(error))
  }

  ctx.effect(() => () => {
    if (!registered) return
    try { registry()?.unregister('language', 'dsh-golem-language-console') } catch { /* ignore */ }
    registered = false
  })
}
```

要点：

- `ctx.effect(() => ...)` 的返回值是清理函数；
- 注册失败要打印原因，不要静默；
- 说话结束后发 `golem/spoken`，让反思知道“有没有真的说完”；
- 同时发 `golem/feedback`，让认知拿到统一反馈；
- 如果器官有服务，用 `ctx.provide(name, value)`。

### 5.4 client.js

```js
window.__ModuleLoader__.load({
  id: 'dsh-golem-language-console',
  factory: (require) => {
    const react = require('react')
    const h = react.createElement

    function Panel() {
      return h('section', { className: 'dsh-golem-region' },
        h('div', { className: 'dsh-golem-region__body' },
          h('div', { className: 'dsh-golem-hint' }, '控制台语言器官已接入。'),
          h('div', { className: 'dsh-golem-hint' }, '说话内容会打印到宿主控制台。')
        )
      )
    }

    function apply(ctx) {
      ctx.slots.inject('golem.module', () => ctx.slots.register({
        name: 'golem.module',
        id: 'language-console',
        priority: 0,
        order: 40,
        label: () => '语言（控制台）',
      }, () => h(Panel, {})))
    }

    return { inject: ['slots'], apply }
  },
})
```

要点：

- `client.js` 不是普通 ESM，使用 DSH 的模块加载器格式；
- `golem.module` 是 Golems 页面里的模块插槽；
- 同 id 要替换内置区域时，priority 要比内置低；
- 不写 client 也可以，只是没有面板。

### 5.5 cordis.patch.yml

```yaml
- insert:
    - id: GolemLanguageConsole
      name: 'dsh-golem-language-console'
```

安装后，DSH 组合层会插入这个插件条目。

### 5.6 安装与验证

```bash
dsh plugin --profile desktop add C:\path\to\dsh-golem-language-console
```

然后：

1. 停用原来的 `dsh-golem-language`（否则语言槽被占用）；
2. 启用示例器官；
3. 打开 `/golem/api/organs` 确认：

```json
{
  "slot": "language",
  "filled": true,
  "id": "dsh-golem-language-console",
  "interfaceVersion": "golem.language/1"
}
```

4. 对着 Golems 说话，或调用：

```bash
curl -X POST http://127.0.0.1:<port>/golem/api/say \
  -H "content-type: application/json" \
  -d "{\"text\":\"测试语言器官\"}"
```

控制台应出现：

```
[console-language] 测试语言器官
```

### 5.7 常见注册失败

| 错误 | 原因 |
|---|---|
| `未知器官槽` | `slot` 拼错 |
| `接口版本无法解析` | 没写 `golem.xxx/1` |
| `主版本不兼容` | `/1` 写成了 `/2` |
| `缺少必需能力` | `capabilities()` 没返回必需项 |
| `槽已被占用` | 旧器官还在运行 |
| `缺少必需服务` | `requires` 里声明了不存在的服务 |

### 5.8 调试清单

- `/golem/api/organs` 里有没有你的器官？
- 协商结果有没有 `degraded`？
- 事件有没有发出去？
- 失败时有没有发 `golem/feedback`？
- 有没有把原始输入和结果都保留？
- 有没有在成功前就谎报成功？

---

## 6. 常见扩展

### 6.1 给行动器官加一个工具

1. 在行动插件的 `TOOL_CATALOG` 加描述和示例；
2. 在 `execute()` 加分支；
3. 错误分类成明确 code；
4. 面板会自动按 `/golem-action/api/tools` 渲染卡片；
5. 认知规划器需要知道这个工具，更新规划提示词。

### 6.2 做一个新感官

- 槽：`vision` 或 `hearing`
- 发 `golem/percept`
- 同时发 `golem/feedback`
- 原始数据保留在 payload
- 不要自己决定“这个感知意味着什么”，交给认知

### 6.3 做一个新认知

至少提供：

- `golem.cognition/1` 能力：`memory`、`routes`
- `golem.memory/1` 服务
- 订阅 `golem/percept`
- 发 `golem/say`
- 最好也订阅 `golem/feedback` 和 `golem/observation`

参考 `dsh-golem-cognition-mini`。

### 6.4 做一个新桌宠

核心提供 `golem.pets`：

```js
ctx.get('golem.pets').register({
  id: 'my-pet',
  label: '我的桌宠',
  packageName: 'my-pet-plugin',
  async probe(origin) {
    return { online: true, pets: [{ id: 'main', name: '小桌宠' }] }
  },
  async say(origin, { petId, text, speak, anim, surface }) {
    // POST 到你桌宠的公开接口
  },
  async clear(origin, petId) {},
})
```

---

## 7. 故障排查

### 器官不在线

- 看 `/golem/api/organs` 的 `negotiation`
- 看设置 → 插件里 bundle 是否启用
- 看 profile 的依赖是否指向正确目录
- 看宿主日志里的 import 错误

### 本地识别不自动加载

- 听觉面板是否打开「自动加载本地识别引擎」
- 看 `/golem-ear/api/state` 的 `engines.speechToText`
- 看 `providers[0].preparation.phase`
- 第一次需要准备模型；之后启动会自动准备
- 看 `local.error`

### 热词不生效

- 热词是否启用
- 权重是否太低
- 文本是否和识别结果差太远
- 热词只影响理解，不会改变 ASR 解码

### 行动假成功

- 检查器官有没有返回 `verified`
- 没有验证就不要说“已完成”
- 失败要发 `golem/feedback` 的 `status: failed` 和错误码

### 换脑后记忆没了

这是预期行为。记忆跟着认知器官走。  
先导出旧脑，再导入新脑。

---

## 8. 设计规则

1. **所有器官都要反馈**：成功、失败、被中断都要发。
2. **认知决定下一步**：器官不要偷偷重试或改目标。
3. **原始输入不可篡改**：可以在理解层纠错，但保留 raw。
4. **失败要可见**：错误码 + 人话。
5. **不要阻塞主线程**：耗时工作放异步任务/子进程。
6. **不要默认共享记忆**：换脑用导出/导入。
7. **面板是调试入口**：能看见状态、参数、结果，比多几个按钮有用。

---

## 9. API 速查

### 核心

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/golem/api/state` | 总状态、桌宠、总线 |
| GET | `/golem/api/organs` | 槽位、安装清单、协商 |
| GET | `/golem/api/pets` | 桌宠扫描 |
| POST | `/golem/api/select` | 选择显示器 |
| POST | `/golem/api/say` | 注入一句话 |
| POST | `/golem/api/emit` | 注入事件 |
| POST | `/golem/api/loop` | 启停闭环 |
| GET | `/golem/api/events` | 最近事件 |

### 认知

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/golem-cognition/api/state` | 状态/计数 |
| GET/POST | `/golem-cognition/api/config` | 配置 |
| GET/POST | `/golem-cognition/api/memory` | 记忆 |
| GET/POST | `/golem-cognition/api/experience` | 经验 |
| GET/POST/DELETE | `/golem-cognition/api/hotwords` | 热词 |
| POST | `/golem-cognition/api/hotwords/extract` | 从记忆提取热词 |
| GET | `/golem-cognition/api/hotwords/match` | 匹配热词 |
| GET | `/golem-cognition/api/turns` | 最近回合 |
| GET | `/golem-cognition/api/feedback` | 器官反馈 |
| POST | `/golem-cognition/api/test` | 直接测一句话 |
| GET | `/golem-cognition/api/memory/export` | 导出记忆 |
| POST | `/golem-cognition/api/memory/import` | 导入记忆 |

### 听觉

| 方法 | 路径 | 用途 |
|---|---|---|
| GET/POST | `/golem-ear/api/state` / `config` | 状态/配置 |
| POST | `/golem-ear/api/prepare` | 准备本地识别 |
| POST | `/golem-ear/api/commit` | 提交整句 |
| POST | `/golem-ear/api/transcribe` | 提交音频 |
| GET | `/golem-ear/api/voiceprint` | 声纹状态 |
| GET/POST | `/golem-ear/api/ambient` | 系统声音 |

### 行动

| 方法 | 路径 | 用途 |
|---|---|---|
| GET | `/golem-action/api/state` | 配置/历史 |
| GET | `/golem-action/api/tools` | 工具卡片 |
| POST | `/golem-action/api/run` | 执行工具 |
| GET | `/golem-action/api/apps` | 本机应用清单 |
| POST | `/golem-action/api/confirm` | 高风险确认 |

### 其他

| 方法 | 路径 | 用途 |
|---|---|---|
| GET/POST | `/golem-language/api/state` / `config` | 语言状态 |
| GET/POST | `/golem-vision/api/state` / `config` | 视觉状态 |
| POST | `/golem-vision/api/capture` | 截图 |
| GET/POST | `/golem-reflection/api/state` / `config` | 反思状态 |

---

## 10. 参考

- 技术契约：`ORGANS.md`
- 核心源码：`dsh-human-loop/`
- 示例认知：`dsh-golem-cognition-mini`
- 器官模板：本文第 5 节

---

**一句话：**

> 核心给身体，器官给能力，认知做决定。  
> 做器官时，先想清楚“它提供什么能力、失败怎么反馈、认知怎么用它”，再写代码。
