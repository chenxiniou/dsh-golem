# 戈莱姆 Golem · 类人闭环智能体框架

戈莱姆是 DeepSeek Harness (DSH) 的一个插件包（bundle）。它把“感知 → 思考 → 行动 → 再感知 → 反思”的类人闭环拆成**六个可独立替换的模块**，统一装在戈莱姆这个“身体/框架”里管理。

## 设置页形态（插槽模式）

安装后，DSH 设置页左侧**只出现一个 `Golems` 标签**。页面顶部是「闭环总控」（总开关/运行参数，不可替换），其下模块区域**全部由 `golem.module` 子插槽渲染**——内置六模块是该插槽的默认贡献者，外部模块装入同 role 即**自动替换**对应内置模块（卸载外部模块则内置自动恢复）。区域纵向排列、以分隔线区隔、每个可折叠：

| 区域 | role | 作用 |
|---|---|---|
| 闭环总控 | —（顶层，不走插槽） | 闭环总开关、运行参数 |
| 显示器（桌宠） | —（顶层，不走插槽） | 扫描 / 选择桌宠；测试气泡、动作、朗读；驱动器状态 |
| 视觉感知 | `vision` | 画面采集 → 场景描述 |
| 听觉感知 | `hearing` | 麦克风 → VAD → 语音转写 |
| 认知策略 | `cognition` | 感知 + 记忆 → 推理 → 决策（接入宿主 LLM） |
| 语言表达 | `language` | 文本 → 语音合成播放 |
| 行动执行 | `action` | 决策 → 注册/调用工具（接入宿主 tools） |
| 反思策略 | `reflection` | 评估结果、沉淀经验（行动后按需再感知） |

外部模块有两种用法：**追加**（用新的唯一 id，与内置并存）或**替换**（用与内置相同的 role 作 id + 更低 priority，取代内置）。详见下文插槽契约。

### 实现要点

- `cordis.patch.yml` 只插入**一个** entry：`id: Golems` → 加载包入口 `manager.js`。entry id 即 settings 命名空间键。
- **host 半边**（`manager.js`）：合并六个模块的 `Config` 为一个嵌套 schema，作为 `Golems` 命名空间的默认值与校验；并调用 `ctx.settings.configure({ auto: false })` 关闭 DSH 自动生成的原生（拍平）设置页，避免与自定义页面重复。
- **client 半边**（`client.js`，由 `package.json` 的 `dsh.client` 声明发现）：向 `settings.section` 插槽注册一个 `id=golems` 的自定义页面，顶部渲染「闭环总控」（顶层字段，不可替换），其下渲染 `renderSlot("golem.module")`；同时**声明 `golem.module` 子插槽**，并把内置六模块作为该插槽的默认贡献者注册（各占 role 作 id，priority = `BUILTIN_PRIORITY`）。外部模块用同 id + 更低 priority 注入即替换内置。
- 读写配置：client 通过 `ctx.remote.settings` 读写 `Golems` 命名空间（`describe()` 读合并值，`update()` 合并写入 user section）。内置模块各自读写 `Golems.<role>` 子对象。

## 运行时：总线 / 驱动器 / 显示器

从 0.3.0 起，Golems 除了设置页，还有三个运行时部件。它们都不依赖任何具体器官。

### 总线（`bus.js`）

器官之间只靠事件相连，不互相 import：任何插件都可以

```js
ctx.emit("golem/say", { text: "我看见了" });
ctx.on("golem/percept", (event) => { /* ... */ });
```

| 事件 | 方向 | 载荷 |
|---|---|---|
| `golem/turn` | 驱动器发出 | `{ phase: "start" \| "end", turnId, trigger?, reason? }` |
| `golem/percept` | 器官发出 | `{ kind: "vision" \| "hearing", source?, text?, data? }` |
| `golem/thought` | 器官发出 | `{ text, plan? }` |
| `golem/action` | 器官发出 | `{ tool, args?, ok?, result? }` |
| `golem/observation` | 器官发出 | `{ text, mismatch? }` |
| `golem/reobserve` | 驱动器发出 | `{ why, text? }` |
| `golem/reflection` | 器官发出 | `{ lesson }` |
| `golem/say` | 器官发出 | `{ text, speak?, anim?, duration? }`（语言器官发声，显示器呈现） |
| `golem/status` | 驱动器/显示器 | `{ state, detail? }` |

### 驱动器（`loop.js`）

事件驱动的轮次，不是写死的六段流水线：

- 收到 `golem/percept` 且 `loopEnabled` → 开一轮，发 `golem/turn start`；
- 轮内任何器官发 `golem/say` → 本轮收尾（`reason: "said"`）；
- 单轮超过 `turnTimeoutMs` → 收尾（`reason: "timeout"`）；
- `golem/observation` 带 `mismatch: true` 且 `reobserveOnMismatch` → 发 `golem/reobserve` 并延长窗口；
- `maxTurns > 0` 时达到上限自动暂停。

所以「只有听觉 + 语言」也能跑：听觉发 percept，语言发 say，一轮就闭环。

### 显示器（`pets.js`）

桌宠 = 脸和嘴（只负责呈现），不参与思考。Golems 不改桌宠插件，只走它公开的 HTTP 口：

- 扫描：`GET /dsh-pet-7340/state` + `/config` 探活，列出宠物 id / 名字 / display；同时读 profile 的 `package.json` 区分「没装」和「没开」；
- 投喂：`POST /dsh-pet-7340/broadcast?pet=&surface=`，支持 `text / duration / anim / speak`；Golems 自身只传 `speak:false`（只弹气泡），声音交给语言器官 `dsh-golem-language`；
- 选择：设置页「显示器（桌宠）」区域列出扫描结果，点一下即写入 `Golems.displayPet / displayPetId`。

以后换桌宠 = 加一个适配器（`pets.js` 里的 `PET_ADAPTERS`），或在已探测到的宠物里切换。

### HTTP 接口（`api.js`）

挂在 `/golem/api/*`，浏览器同源直接调：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem/api/state` | 驱动器状态 + 总线统计 + 显示器选择 + 扫描结果 |
| GET | `/golem/api/pets?refresh=1` | 扫描桌宠 |
| POST | `/golem/api/scan` | 强制重新扫描 |
| POST | `/golem/api/select` | `{ pet, petId }` 选择显示器 |
| POST | `/golem/api/say` | `{ text, speak?, anim?, duration? }` 发一条 `golem/say` |
| POST | `/golem/api/emit` | `{ name, payload }` 手动发任意 `golem/*` 事件（调试器官用） |
| POST | `/golem/api/loop` | `{ action: "start" \| "stop" \| "reset" }` |
| POST | `/golem/api/clear` | 收起桌宠气泡 |
| GET | `/golem/api/events` | 最近事件与计数 |

已知边界：桌宠睡着、被别的插件持锁、或 `display: "none"` 时会拒绝投喂；错误会以 `golem/status { state: "error" }` 广播并在设置页显示。

## 插槽契约：追加或替换模块

Golems 页面声明了一个 list 类型、root 作用域的子插槽 `golem.module`。内置六模块（role = `vision` / `hearing` / `cognition` / `language` / `action` / `reflection`）以 `priority = BUILTIN_PRIORITY` 注册为该插槽的默认贡献者。后续装入的外部模块在自己的 **client 半边**向该插槽注入，有两种用法：

### 用法 A：追加（与内置并存）

用一个**新的唯一 id**，order 取大于内置的 0~60（如 70+）即可排到内置之后：

```js
// 外部插件的 client.js 中
function apply(ctx) {
  ctx.slots.inject("golem.module", () =>
    ctx.slots.register(
      {
        name: "golem.module",
        id: "my-ranging-module",   // 新的唯一 id，不与内置 role 冲突
        order: 100,                // 排序（内置用 10~60）
        label: () => "测距模块",    // 区域标题
      },
      () => createElement(MyModulePanel, { settings: ctx.remote.settings })
    )
  );
}
```

### 用法 B：替换内置模块（本插件的核心能力）

用与内置**相同的 role 作 id**，并设置**更低的 priority**（内置为 100，取 0 即可），order 取与内置相同的值以保持原位：

```js
const { GOLEM_MODULE_SLOT, GOLEM_NS, BUILTIN_PRIORITY, ROLE_ORDERS } = require("dsh-golem/client");
// （或直接用字面量：GOLEM_MODULE_SLOT="golem.module", BUILTIN_PRIORITY=100, ROLE_ORDERS={hearing:20,...}）

function apply(ctx) {
  ctx.slots.inject(GOLEM_MODULE_SLOT, () =>
    ctx.slots.register(
      {
        name: GOLEM_MODULE_SLOT,
        id: "hearing",                 // 与内置听觉同 role → 竞争同 id
        priority: 0,                   // 低于内置 100 → 胜出，替换内置
        order: ROLE_ORDERS.hearing,    // 与内置一致 → 留在听觉原位
        label: () => "听觉感知（增强 Pro）",
      },
      () => createElement(HearingProPanel, { settings: ctx.remote.settings })
    )
  );
}
```

规则（来自 DSH 插槽实现）：list 插槽同 id 按 priority 升序取最低者为胜者；卸载外部模块时其注册被释放，内置（仍注册）自动成为胜者 → **无需改代码即恢复内置**。建议替换模块与内置**共用配置位** `Golems.<role>`（通过 `settings.update(GOLEM_NS, { [role]: patch })` 读写），这样旧配置（model / apiKey 等）自动沿用，新字段追加保存。

### 通用约定
- 注入的组件自行渲染区域外观（建议复用 Golems 的 `.dsh-golem-region` 系列 class 以保持一致风格：在组件里加一个 `<section class="dsh-golem-region">`，内含可点击折叠的标题与字段体）。
- 追加模块若有自己的 settings 命名空间（在它自己的 `cordis.patch.yml` entry id 下），通过 `ctx.remote.settings` 读写该命名空间即可，与 Golems 互不干扰。**替换模块建议不导出 Config**，以免在左侧导航多出标签。
- `dsh-golem/client` 导出的常量：`GOLEM_MODULE_SLOT`、`GOLEM_NS = "Golems"`、`GOLEM_SECTION_ID = "golems"`、`BUILTIN_PRIORITY = 100`、`ROLE_ORDERS = { vision:10, hearing:20, cognition:30, language:40, action:50, reflection:60 }`。
- 完整替换示例见仓库 `dsh-golem-hearing-extra`（替换内置听觉，增加噪声抑制 / 回声消除等增强字段，旧配置自动沿用）。

## 安装

```powershell
dsh plugin --profile desktop remove dsh-golem   # 若之前装过旧版，先移除
dsh plugin --profile desktop add dsh-golem
```

安装后重启 DSH，打开设置页即可看到左侧单个 `Golems` 标签。

> 注意：本目录下的 `node_modules`（含 `@deepseek-ai/schemastery`）是插件运行的必要部分，DSH 本地链接安装时不会替它装依赖，请勿删除。移动目录后请重新执行 `npm install`。

## 完整文档

- [APPLICATION.md](./APPLICATION.md)：面向使用者和器官开发者的完整手册，包含快速开始、六个器官的使用、事件/服务契约、完整器官插件示例和排错清单。
- [ORGANS.md](./ORGANS.md)：器官插槽、能力协商、换脑和桌宠适配器的技术契约。

## 验证

```powershell
dsh --profile web --dump-config   # 应看到 1 条 id: Golems 的 entry
curl http://127.0.0.1:<port>/golem/api/state   # 运行时接口
```

> 运行时闭环逻辑目前由 `bus.js` / `loop.js` / `pets.js` 提供；六个内置模块的 `apply()` 仍是占位，真正干活的是外部的器官插件（`dsh-golem-ear` / `dsh-golem-cognition` / `dsh-golem-language`）。
