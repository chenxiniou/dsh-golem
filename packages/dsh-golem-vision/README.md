# 戈莱姆视觉器官（dsh-golem-vision）

简单版“眼睛”：

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem-vision
```

需要先安装核心 `dsh-golem`。目前只支持 Windows 的窗口/截图脚本。

- **前台窗口**：定时读取当前前台进程名 + 标题，变化时发 `golem/percept {kind:'vision'}`；
- **截图**：按需截主屏，保存到 `%DSH_HOME%/golem-vision/shots/`，面板可看；
- 视觉输入作为**背景信息**进入认知工作记忆，不触发回答；
- 默认不自动上传截图，只在本机保存。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/golem-vision/api/state` | 配置、当前窗口、最近截图 |
| GET/POST | `/golem-vision/api/config` | 读/写配置 |
| POST | `/golem-vision/api/sample` | 立即采一次窗口 |
| POST | `/golem-vision/api/capture` | 截主屏 |
| GET | `/golem-vision/api/shot?file=shot-*.png` | 取截图 |
| GET | `/golem-vision/api/shots` | 截图列表 |

## 配置

```json
{ "enabled": true, "intervalMs": 15000, "screenshot": true, "maxShots": 20, "blacklist": [] }
```

## 边界

- 只读窗口标题，不做画面理解；要看懂画面需要下一步接多模态模型；
- `blacklist` 里的进程名不采集；
- 截图只本地保存，不上传。
