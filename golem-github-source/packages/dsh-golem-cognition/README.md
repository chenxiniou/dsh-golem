# 戈莱姆认知策略（dsh-golem-cognition）

认知策略只做「想」：解析信息、快评估、决定答不答/怎么答，必要时转深度规划。它不采集、不发声、不执行工具；播报归语言器官，执行归行动器官。

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem-cognition
```

需要先安装核心 `dsh-golem`。

## 流水线

```
golem/percept
  → 注意力/解析（来源、去重、系统声音标记）
  → 快评估（规则打分 + 理由）
  → 路由
      ├─ context：系统声音，只记背景，不回应
      ├─ silence：重复/空，不回应
      ├─ quick：带少量记忆检索，直接答
      ├─ clarify：指代不清，先问一句
      └─ deep：目标拆解 / 方案 / 一步反事实 / 代价收益 / 冲突取舍
  → golem/say
  → 轮次记录（给反思用）
```

- **快答不达标**：先给快的，再追加一句“要我再深入规划一下吗？”；你回“好/要/深入”才走深度；
- **深度预算**：默认 20 秒、最多 3 个方案、只推演一步后果；超时/失败回退快答；
- **深度输出**：`{goal, steps:[{kind,text}], reply, need_action}`。`kind` 预留了 `action/verify`；行动器官就绪后可直接消费，现在 `need_action` 恒为 false，只记录计划。

## 记忆 / 经验 / 状态

| 存储 | 内容 | 寿命 |
|---|---|---|
| `working.json` | 最近对话、系统声音背景 | 滚动保留 40 条 |
| `memory.json` | 事实 / 偏好 / 情景 / 任务，带标签、置信度、使用次数、pin | 默认 90 天（情景 30 天）；用两次或 pin 不过期 |
| `experience.json` | 情境 / 行动 / 结果 / 教训 / 置信度 / 证据 | 默认 180 天；被再次使用会续命 |
| `state.json` | 精力 / 专注 / 心情，会衰减 | 实时 |
| `turns.jsonl` | 每轮解析、路由、检索、回复、计划 | 最近 200 条 |

- **检索**：字符 bigram + 英文词，按相关度、时间衰减、pin、使用次数打分，TopK 默认 4；
- **遗忘**：不是直接删，先归档到 `archive.jsonl`；固定记忆与高使用次数的不参与过期；
- **经验写入**：反思器官（未来）或面板手动；认知只读。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem-cognition/api/state` | 配置、状态、计数、指标、最近轮次 |
| GET/POST | `/golem-cognition/api/config` | 读 / 合并写配置 |
| GET/POST | `/golem-cognition/api/memory` | 列表（`?query=` 检索）/ 添加 |
| DELETE | `/golem-cognition/api/memory/:id` | 删除 |
| POST | `/golem-cognition/api/memory/:id/pin` | `{pinned}` |
| POST | `/golem-cognition/api/forget` | 执行一次遗忘 |
| GET/POST | `/golem-cognition/api/experience` | 列表 / 添加（反思或手动） |
| DELETE | `/golem-cognition/api/experience/:id` | 删除 |
| GET | `/golem-cognition/api/turns` | 最近轮次 |
| POST | `/golem-cognition/api/state` | 更新瞬时状态 |
| POST | `/golem-cognition/api/test` | `{text}` 跑一轮（会发 say） |
| POST | `/golem-cognition/api/deep` | `{text}` 直接走深度规划 |

## 面板

刷新页面后，认知策略区域有四个页签：

- **策略**：人格（文本框）、服务商/模型、四个开关（朗读回答 / 深度策略 / 快答后追问深入 / 回应系统声音）、六个滑杆（温度 0–2、快答门槛 30%–95%、深度预算 5–60s、检索 TopK 1–8、最近对话轮数 2–20、记忆保留 1–90 天、经验保留 30–365 天）；改动自动保存（450ms 防抖），显示“保存中 / 已保存”。
- **记忆**：添加 / 固定 / 删除 / 按关键词检索；保留天数改滑杆会同步到现有条目。
- **经验**：手动添加 / 删除（反思器官接入后会自动写入）。
- **调试**：最近路由、打分、原因、轮次与平均延迟。

## 智能换模型

- 服务商、模型都是下拉选择，数据来自 DSH 的实时模型目录（`listProviders` + `listModels`）；
- **自动模式**（默认）：快答/澄清优先用「快答模型」，深度规划用「深度模型」；快答里遇到长文/分析/代码这类硬问题，也会借用深度模型；
- **固定模式**：只用“兜底服务商/兜底模型”，留空则跟随当前对话；
- 任何候选失败都会按 **快答 → 当前对话 → 深度 → 固定** 的顺序回落，不会因为配错模型哑掉；
- **API Key**：按服务商写入 DSH 凭据库（环境变量名可改），保存后无需重启，下一次调用即生效；面板只显示掩码，不回显明文。

## 偶发想法（思绪）

- **触发**：对话结束后或长时间空闲；冷却结束后按概率触发，不是到点必说；
- **可调**：每天 1–10 条、冷却 30–90 分钟、最短空闲 5–60 分钟、触发概率 5%–50%、是否出声、夜间免打扰（23–8）；
- **内容**：结合最近对话、记忆、经验、瞬时状态，允许表达情绪和需要；必须落在具体的人/事/时间上，不编造经历、不施压；
- **被忽略**：连续被忽略会把概率倍率降到最低 0.4；被回应后恢复 1.0；
- **投放**：`golem/say` 带 `muse:true` 与 `thoughtId`，桌宠冒泡、语言器官按配置出声，反思策略照常观测回应；
- **面板**：「想法」页签可看历史、手动触发一次、清空记录。

## 配置

```json
{
  "routeThreshold": 0.7,
  "deepEnabled": true,
  "deepBudgetMs": 20000,
  "offerDeep": true,
  "respondToSystem": false,
  "retrievalTopK": 4,
  "memoryTtlDays": 90,
  "experienceTtlDays": 180,
  "modelMode": "auto",
  "quickProvider": "",
  "quickModel": "",
  "deepProvider": "",
  "deepModel": "",
  "smartSwitch": true
}
```

## 边界

- 认知**不写经验**：反思器官（未做）或面板手动写入，认知只读；
- 行动器官未就绪：深度计划只记录、不执行；
- 系统声音默认只做背景，不触发回答（`respondToSystem` 可改）；
- 路由是规则优先，误判会记录在 `turns.jsonl` 与面板“调试”里，方便调阈值。
