# 戈莱姆行动器官（dsh-golem-action）

简单版“手”，只做白名单里的安全动作：

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem-action
```

需要先安装核心 `dsh-golem`。行动器官默认只带系统应用；本机软件路径在 Golems → 行动执行 → 配置里补。

| 工具 | 说明 |
|---|---|
| `open_url` | 只允许 http/https |
| `open_app` | 只允许 `allowedApps` 白名单 |
| `write_note` | 追加到 `%DSH_HOME%/golem-notes.md` |
| `reminder` | 定时提醒，最长 24 小时 |
| `screenshot` | 调视觉器官截图 |

每次执行：

```
golem/action       { tool, args }
golem/observation  { tool, ok, result | error, ms }
```

认知会解析“打开… / 记一下… / 提醒我… / 截图”，失败时如实回报；反思会观测失败并写经验。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem-action/api/state` | 配置、最近执行、提醒数 |
| GET/POST | `/golem-action/api/config` | 读/写配置 |
| POST | `/golem-action/api/run` | `{ tool, args }` 执行 |

## 配置

```json
{
  "enabled": true,
  "allowedApps": ["notepad", "calc", "mspaint", "explorer", "msedge"],
  "maxHistory": 50,
  "reminderMaxHours": 24
}
```

## 边界

- 不做任意 shell、不删文件、不转账；
- 打开应用只在白名单内；
- 失败会回传错误，不假装成功。

## 音乐控制（lx-music-for-dsh）

行动器官已代理 `lx-music-for-dsh` 的音乐工具：

- `music_play` / `music_search` / `music_control` / `music_next` / `music_prev` / `music_playlist` / `music_play_song` / `music_profile` / `music_taste`
- 用 `ctx.get('tools').get('music_xxx').execute(args)` 调用，不需要走 HTTP；
- 语音示例：“放首歌，周杰伦的晴天”“暂停”“下一首”“声音小一点”“随机播放”。

### 一次性配置

`lx-music-for-dsh` 不自带音源脚本，需要在侧边栏音乐卡片 → 设置（齿轮）→ 音源管理里导入一个可信的 `.js` 音源，否则会报“未找到支持 xx 平台的已启用音源脚本”。

导入后即可正常点歌。