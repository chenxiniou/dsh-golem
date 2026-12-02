# 戈莱姆反思策略（dsh-golem-reflection）

反思只做三件事：**观测结果 → 判定归因 → 写入经验 / 记忆 / 瞬时状态**。不回答、不改人格。

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem-reflection
```

需要先安装核心 `dsh-golem` 和认知 `dsh-golem-cognition`。

## 观测什么

| 信号 | 来源 | 用途 |
|---|---|---|
| 这一轮说了什么 | `golem/say`（含 turnId、userText） | 建立待评估轮次 |
| 播完 / 被打断 | `golem/spoken`（语言器官发出） | 判断太长、被抢话、播放失败 |
| 下一句 | `golem/percept`（麦克风） | 致谢=成功、纠正=没答对、重复=没答到 |
| 超时无回应 | 观察窗口 | 只记 `unknown`，不当失败 |

## 判定规则

| 情况 | outcome | 动作 |
|---|---|---|
| 被打断 | `interrupted` | 写经验“先给结论再展开”，专注度略降 |
| 下一句是“谢谢/好的/对” | `answered` | 心情略升，不写经验 |
| 下一句是“不对/我说的是” | `corrected` | 写经验“先确认关键信息”，事实进待确认 |
| 下一句与上一问相似 | `repeated` | 写经验“先澄清再答”，事实进待确认 |
| 播放失败 | `failed` | 不写经验 |
| 没有下一句 | `unknown` | 不动 |

## 写入哪里

- **经验**：写进认知器官（`POST /golem-cognition/api/experience`）；相似经验不新增，调用 `reinforce` 提升置信度并续命；
- **记忆**：事实先进“待确认”，在面板确认后才以 `fixed` 层写入认知记忆；
- **瞬时状态**：通过 `POST /golem-cognition/api/state` 小幅调整（精力/专注/心情），只影响语气和长度。

认知与反思共享同一份记忆、经验和状态；认知只读经验，反思只写经验。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem-reflection/api/state` | 配置、待确认、最近判定、计数 |
| GET/POST | `/golem-reflection/api/config` | 读 / 合并写配置 |
| GET | `/golem-reflection/api/outcomes` | 最近判定 |
| POST | `/golem-reflection/api/pending/:id/confirm` | 确认事实并写入记忆（fixed 层） |
| POST | `/golem-reflection/api/pending/:id/reject` | 忽略 |

## 配置

```json
{
  "windowMs": 20000,
  "minConfidence": 0.7,
  "autoWriteStyle": true,
  "stateAdjust": true,
  "pendingFacts": true,
  "llmJudge": false,
  "maxWritesPerDay": 20
}
```

`llmJudge` 暂时只保留开关，实际判定为规则优先。

## 边界

- 沉默不等于失败：无回应记 `unknown`；
- 单次模糊信号不写经验；低于置信门槛不写；
- 每天写经验次数有上限；
- 人格永远不自动改。
