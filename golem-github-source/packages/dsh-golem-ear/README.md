# 戈莱姆耳朵（dsh-golem-ear）

戈莱姆的听觉器官。它只做三件事：**采音 → 识别 → 发事件**；不回答、不播报、不持有记忆。

```
麦克风（浏览器） → VAD → 16kHz WAV → 识别引擎 → golem/percept { kind: "hearing", text, final: true }
```

回答归认知器官，播报归显示器（桌宠）。卸载本插件后，Golems 页的听觉区域自动回落到内置版本。

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem-ear
```

装完**重启 DSH**（本插件是新的 bundle，第一次要重启才会进组合），刷新页面后 Golems 页的「听觉感知」区域会变成 Golem Ear 的面板。

引擎 A 需要官方 `@deepseek-ai/dsh-experimental-voice-input-bundle`（本地 SenseVoice）；它同样是新装的包，也要重启才生效，首次识别前在面板点「准备本地模型」下载。没准备好之前，`auto` 会回落到桌宠引擎，不会卡住。

## 引擎

| 引擎 | 说明 | 依赖 |
|---|---|---|
| `speechToText` | 本地 SenseVoice（官方「语音输入」包提供） | 安装并启用 `@deepseek-ai/dsh-experimental-voice-input-bundle`，首次要下载模型 |
| `pet` | 借桌宠的 `/voice/hear`（DeepSeek ASR） | 桌宠在跑；不需要官方语音包 |
| `auto` | 本地可用用本地，否则回落桌宠 | — |

面板里可以切换引擎、点「准备本地模型」触发下载。引擎不可用时面板会显示原因，不会静默失败。

## 边说边发（分块识别）

说话时每 ~900ms 切一段音频去识别，段间保留 250ms 重叠，客户端用「最长公共前后缀」去重后拼接；说完只补最后一段，再走 `/commit` 发 `golem/percept`。

- 分块失败或整段为空时自动回退成整段识别，不丢话；
- 每块都是一次识别请求（云端按次计费），本地模型没有额外成本；
- 面板会实时显示拼接中的半句（只显示，不触发回答）。

## 常听开关

面板里的「常听」写入配置 `alwaysListen`：

- 打开后，采集引擎属于**模块级**，离开设置页不会停（原来的实现会随面板卸载而关麦）；
- 页面刷新后，如果浏览器已经授权过麦克风，会自动恢复监听；没授权则等你点「开始听」；
- 关掉开关即停麦并写回 `alwaysListen: false`。

## 本地识别是否免费

- `speechToText` 引擎用的是本地 SenseVoiceSmall（INT8 模型约 239MB，另有 VAD 与运行时，官方估算磁盘约 1GB），从 HuggingFace / hf-mirror 下载一次；
- 下载完成后识别全部在本机完成，**按次不收费**，只占 CPU/内存；
- `pet` 引擎走桌宠的云端 ASR 服务商，是否计费取决于那家服务商。

本地 provider 对 WAV 校验较严：必须是干净的 16kHz 单声道 PCM16 WAV。浏览器端生成的就是这种，不受影响；外部用别的工具生成 WAV 测试时注意别带额外块。

## 声纹（只认你的声音）

- 面板点「录声纹（3 句）」，每句说完会提示 `已收录 1/3（与已有模板 0.83）`；3 条后生效；
- 判定：每句先算 192 维 CAM++ 嵌入，与模板取最高余弦相似度，`≥ 0.55`（`vpThreshold`）才算你；
- 不是你的声音：只显示在面板，不触发认知（`commit` 返回 `reason: "speaker"`）；
- 「再录一句」可补模板（最多 5 条），「清除声纹」清空。

声纹服务是一个本地 Python sidecar（`voiceprint_server.py`，sherpa-onnx + soundcard + numpy，模型 CAM++ 约 28MB），首次使用会自动创建 `%DSH_HOME%\golem-ear\.venv` 并下载模型（几分钟）。

## 系统声音（默认关）

- 采集的是默认扬声器（耳机/音箱）正在播放的声音（WASAPI 回环）；
- **默认不采**；面板开关或 `POST /api/ambient {enabled:true, minutes:5}`（以后由认知器官调用）才会开始；
- 开启期间：系统声音 → 本地 ASR → `golem/percept { source: "system" }`，会触发回答；关掉后完全不采；
- 她说话后 2.5 秒内忽略系统声音（`echoSuppressMs`），避免她听到自己；
- 注意：系统声音里分不清朋友、视频、音乐，开启期间它们都会被当作可对话内容。

## 配置

存 `$DSH_HOME/golem-ear/config.json`（不占 settings 命名空间，所以左侧不会多出标签）：

```json
{
  "engine": "auto",
  "language": "zh",
  "wakeWord": "",
  "vadThreshold": 0.02,
  "silenceMs": 700,
  "minMs": 300,
  "maxMs": 30000,
  "petProvider": "deepseek",
  "alwaysListen": true
}
```

- `wakeWord` 留空 = 听到就发；填了则只在识别文本包含它时发（并在发之前去掉唤醒词）。
- `vadThreshold` 是 RMS 门槛，环境吵就调高；`silenceMs` 是句尾静音判定。
- `petProvider` 只在 `pet` 引擎下使用，取值见桌宠 `GET /dsh-pet-7340/voice/hear-providers`。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem-ear/api/state` | 配置、引擎可用性、提供者与准备状态、历史 |
| GET/POST | `/golem-ear/api/config` | 读 / 合并写配置 |
| POST | `/golem-ear/api/chunk` | 分块识别（只返回文本，不发事件、不写历史） |
| POST | `/golem-ear/api/commit?text=...&source=mic` | 提交整句（body 为 WAV 用于声纹）：先校验说话人，再唤醒词过滤 + 写历史 + 发 `golem/percept` |
| POST | `/golem-ear/api/transcribe` | 整段识别（16kHz 单声道 PCM16 WAV，也接受 `{ audio: base64 }`），校验声纹后发事件 |
| POST | `/golem-ear/api/prepare` | 触发本地识别模型准备（下载/校验/加载） |
| GET | `/golem-ear/api/voiceprint` | 声纹状态（模板数、阈值、上次判定、sidecar 状态） |
| POST | `/golem-ear/api/voiceprint/setup` | 启动/安装声纹 sidecar |
| POST | `/golem-ear/api/voiceprint/enroll` | 收录一条声纹（body 为 WAV） |
| POST | `/golem-ear/api/voiceprint/test` | 用一段 WAV 试判定 |
| DELETE | `/golem-ear/api/voiceprint` | 清除声纹 |
| GET/POST | `/golem-ear/api/ambient` | 读 / 开关系统声音 `{ enabled, minutes }` |

## 已知边界

- 麦克风在浏览器端，**页面关掉就听不见**；后台标签页可能被浏览器节流。
- 声纹需要本地 Python（sherpa-onnx），首次安装几分钟；不装则退化为“听到就触发”。
- 系统声音只能拿到**默认扬声器**的混音；分不清朋友/视频/音乐。
- 还没做：打断（barge-in）、部分结果、多说话人区分。
- 覆盖的是 `golem.module` 的 `hearing` 区域；Golems 的 `Golems.hearing.*` 旧字段不参与本插件配置。
