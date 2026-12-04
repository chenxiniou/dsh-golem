# 身体构成：器官插槽与换脑契约

## 名称

面板里这一段叫 **「身体构成」**（原「器官槽」）。备选：器官位、接入器官、身体器官。选它是因为它回答的是“这个身体由哪些器官组成、谁在线”，而不是机械的槽位编号。

## 原则

**脑即人**：认知器官持有记忆、经验、情绪状态；换认知 = 换人，记忆跟着旧脑留在旧目录，不自动迁移。想保留记忆用导出/导入。

核心不持有记忆，只持有事件总线、回合驱动、显示器、器官注册表。

## 服务

| 服务 | 提供者 | 说明 |
|---|---|---|
| `golem.organs/1` | `dsh-golem` | 注册表：`register` / `unregister` / `list` / `installed` |
| `golem.cognition/1` | 认知插件 | `capabilities()` / `status()` |
| `golem.memory/1` | 认知插件 | 记忆/经验/状态/导出导入 |
| `golem.language/1` | 语言插件 | TTS |
| `golem.hearing/1` | 听觉插件 | ASR / 声纹 / 环境声 |
| `golem.reflection/1` | 反思插件 | 经验/状态/待确认；依赖 `golem.memory/1` |

## 能力协商

注册时核心检查：

1. **接口版本**：`golem.cognition/1`；major 必须匹配，minor 只记录；
2. **必需能力**：缺一个就拒绝；
3. **可选能力**：缺失只记录，不降级；
4. **服务依赖**：`requires` 缺了且 `optional: false` 拒绝；`optional: true` 接受但 `degraded: true`。

| 槽 | 必需 | 可选 |
|---|---|---|
| cognition | `memory`、`routes`（非空） | `experience`、`state`、`muse`、`tools`、`streaming` |
| hearing | `asr` | `voiceprint`、`ambient`、`wakeWord` |
| language | `tts` | `streaming` |
| reflection | `experience` | `state`、`pendingFacts` |

协商结果在 `/golem/api/organs` 的 `negotiation` 字段里：`missingRequired`、`missingOptional`、`missingServices`、`degraded`。

## 在线 / 已安装 / 未安装

`GET /golem/api/organs` 返回两组数据：

- `organs`：运行时槽位，`filled` 表示在线；
- `installed`：从 profile 依赖的包元数据 `dsh.golem` 读出的安装清单。

面板据此显示：

| 情况 | 显示 |
|---|---|
| 在线 | `认知 · dsh-golem-cognition` + 版本 + 能力 |
| 已安装未启用 | `认知 · 已安装 · dsh-golem-cognition / dsh-golem-cognition-mini` |
| 未安装 | `认知 · 空 · 未安装` |
| 槽被占用 | 新器官会拒绝注册，面板显示在线那一个；换脑要停旧的再起新的 |

## 换脑流程

1. 停用旧认知（`GolemCognition`）；
2. 启用新认知（`GolemCognitionMini`）；
3. `GET /golem/api/organs` 确认 `cognition` 槽的 `id` 和 `interfaceVersion`；
4. 耳朵、语言、桌宠、反思继续用同一条总线和 `golem.memory` 服务；
5. 旧脑数据仍在 `%DSH_HOME%/golem-cognition/`，新脑用自己的目录。

## 降级

新脑不提供 `golem.memory/1` 时：

- 反思仍在观测，但不写经验/状态/待确认；
- `/golem-reflection/api/state` 的 `brain.degraded = true`；
- 语言、桌宠、耳朵不受影响。

## 导出/导入

- `GET /golem-cognition/api/memory/export` → `{ version, memory, experience, state }`
- `POST /golem-cognition/api/memory/import` → `{ data: {...} }`

## 测试用最小脑

`dsh-golem-cognition-mini` 实现同一套契约，规则回复、独立记忆。默认安装后若主脑在运行会保持休眠；按换脑流程启用。

## 桌宠适配器

核心暴露 `golem.pets/1`：

```js
ctx.get('golem.pets').register({
  id: 'my-pet',
  label: '我的桌宠',
  packageName: 'my-pet-plugin',   // 可选：用于判断是否安装
  probe(origin) { /* 返回 { online, pets:[{id,name,display}], error } */ },
  say(origin, { petId, text, speak, anim, surface }) { /* 投喂 */ },
  clear(origin, petId) { /* 收起气泡 */ },
})
```

- `dsh-pet` 自己就是内置适配器；
- 注册后扫描会把它列进「显示器」，可选中、可投喂；
- `dsh-pet` 配置里的多个 `main.pets[]` 也会全部出现在列表里，可切换；
- 桌宠实例晚注册时，扫描会短暂重试；如果配置里有实例但 `/state.pets` 还没注册，先按“待激活”算在线，首次投喂会激活。

## 当前槽位

| 槽 | 器官 |
|---|---|
| vision | `dsh-golem-vision`（前台窗口 + 按需截图） |
| hearing | `dsh-golem-ear` |
| cognition | `dsh-golem-cognition`，可换 `dsh-golem-cognition-mini` |
| language | `dsh-golem-language` |
| action | `dsh-golem-action`（打开网页/应用、记笔记、提醒、截图） |
| reflection | `dsh-golem-reflection` |
