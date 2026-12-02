# 戈莱姆语言表达（dsh-golem-language）

嘴。只负责把 `golem/say` 变成声音：

```
golem/say → 清洗 → 按标点切句 → SSE 推给浏览器播放器
                              → 逐句合成（Edge / DeepSeek / 本地 VITS）→ 排队播放
```

- 第一句合成完先播，后面的**边播边合成**（客户端预取下一句）；
- **合成内置**：Edge TTS、DeepSeek TTS、本地 VITS 三个引擎，不依赖桌宠；
- 桌宠只弹气泡/做动作（Golems 的显示器已把 `speak` 关掉，避免双声）；
- 新 say 会顶掉旧的；用户说话（`golem/percept`）会停；面板也能停；
- 播放器在模块级，离开设置页也继续播；面板挂在 `golem.module` 的 `language` 插槽。

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem-language
```

刷新页面后，Golems 页的「语言表达」区域会变成播放器面板。

## 配置

存 `%DSH_HOME%\golem-language\config.json`：

```json
{
  "enabled": true,
  "voice": "edge/zh-CN-XiaoyiNeural",
  "rate": "+0%",
  "volume": 1,
  "interrupt": true,
  "maxChars": 120
}
```

- `voice`：取值见 `/golem-language/api/voices`（Edge 晓晓/晓伊/云希/云健，DeepSeek 海星/暗潮，本地 VITS）；
- `rate`：`+0%` / `-10%` / `+20%` 之类，范围 -50%..+100%；VITS 会换算成 0.5~2.0 的语速；
- `interrupt`：用户说话时是否停播（默认开）；
- `maxChars`：单句上限，超长按逗号再切。

## 合成引擎

| 引擎 | 音色 | 说明 |
|---|---|---|
| Edge TTS | 晓晓 / 晓伊 / 云希 / 云健 | 微软 Edge 在线朗读协议，不需要 key；协议随微软变动 |
| DeepSeek TTS | 海星 / 暗潮 | 需要 `DEEPSEEK_API_KEY`（优先 DSH 凭据，其次环境变量） |
| 本地 VITS | 本地女声 | sherpa-onnx 中文 VITS，完全离线；冷启动约 5 秒，热身后每句约 2 秒 |

本地 VITS 复用机器上已有的 Python 环境（优先语言器官自己的 venv，其次耳朵的 venv），模型在 `%DSH_HOME%\golem-language\models\vits`（首次会自动从耳朵的模型目录复制）。Edge 协议用到的 `ws` 已随插件放在 `node_modules/ws`。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem-language/api/events` | SSE：`say` / `stop` |
| GET | `/golem-language/api/state` | 配置、状态、在线播放器数 |
| GET | `/golem-language/api/voices` | 内置音色目录 |
| POST | `/golem-language/api/tts` | `{ text, voice, rate }` → 音频字节（mp3/wav） |
| GET/POST | `/golem-language/api/config` | 读 / 合并写配置 |
| POST | `/golem-language/api/say` | `{ text }` 试播（也会走切句） |
| POST | `/golem-language/api/stop` | 停止当前播放 |
| POST | `/golem-language/api/done` | 播放器回报一句播完 |

## 已知边界

- 音频由浏览器播放，受自动播放策略约束：没有用户交互时可能被拦，面板会提示点一下；
- 首句 TTS 冷启动约 1–2 秒（同句缓存命中约 20ms）；没有垫场音（按你的要求）；
- 语音合成已内置：Edge 依赖微软在线服务，DeepSeek 需要 key，本地 VITS 需要 Python+sherpa（这台机器已备好）；
- 她自己的声音会进麦克风：如果声纹未注册，可能被当成用户说话而触发循环；建议先用耳朵录声纹；
- 打断是“识别完成后”才发生（约 0.5–1 秒），不是开口即断。
