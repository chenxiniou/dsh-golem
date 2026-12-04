# Golems

> 一个身体，六个可替换器官：视觉、听觉、认知、语言、行动、反思。

Golems 是 DeepSeek Harness 的类人闭环智能体插件套件。核心只负责事件总线、回合驱动、器官注册表和设置页；能力由六个可替换器官提供。

## 包

| 包 | 作用 |
|---|---|
| [`dsh-golem`](packages/dsh-golem) | 核心：身体构成、事件总线、器官协商、设置页 |
| [`dsh-golem-eye`](packages/dsh-golem-eye) | 视觉：窗口观察、截图、验收 |
| [`dsh-golem-ear`](packages/dsh-golem-ear) | 听觉：麦克风、VAD、本地/桌宠识别、声纹 |
| [`dsh-golem-cognition`](packages/dsh-golem-cognition) | 认知：记忆、经验、情绪、热词、行动规划、豆包对话 |
| [`dsh-golem-language`](packages/dsh-golem-language) | 语言：把回复合成语音并排队播放 |
| [`dsh-golem-hand`](packages/dsh-golem-hand) | 行动：原子工具、音乐、OS 桌面任务 |
| [`dsh-golem-reflection`](packages/dsh-golem-reflection) | 反思：观察结果，写经验、调整状态 |
| [`dsh-golem-vision`](packages/dsh-golem-vision) | 旧视觉（保留回退） |
| [`dsh-golem-action`](packages/dsh-golem-action) | 旧行动（保留回退） |

## 安装

先安装核心，再安装需要的器官：

```powershell
dsh plugin --profile desktop add dsh-golem@0.4.0
dsh plugin --profile desktop add dsh-golem-eye@0.4.0
dsh plugin --profile desktop add dsh-golem-ear@0.4.0
dsh plugin --profile desktop add dsh-golem-cognition@0.4.0
dsh plugin --profile desktop add dsh-golem-language@0.4.0
dsh plugin --profile desktop add dsh-golem-hand@0.4.0
dsh plugin --profile desktop add dsh-golem-reflection@0.4.0
```

也可以从本地目录安装：

```powershell
dsh plugin --profile desktop add .\packages\dsh-golem
dsh plugin --profile desktop add .\packages\dsh-golem-cognition
```

安装后重启 DSH，在设置里打开 **Golems**。

## 快速使用

1. 确认六个器官都在线。
2. 打开听觉，允许麦克风。
3. 对七七说一句短话，例如“在吗”。
4. 需要行动时说“打开 B 站”“放首歌，周杰伦的晴天”。

## 文档

- [应用与器官开发手册](APPLICATION.md)
- [器官契约](packages/dsh-golem/ORGANS.md)
- [发布说明](PUBLISHING.md)

## 设计原则

- **脑即人**：记忆、经验、热词属于认知；换脑 = 换人。
- **器官只执行 + 反馈**：要不要重试、怎么理解，由认知决定。
- **失败必须说出来**：不谎报成功。
- **原始输入保留**：耳朵的原始转写、行动的原始参数都可追溯。

## 开发

```powershell
git clone https://github.com/chenxiniou/dsh-golem.git
cd dsh-golem
```

每个包都在 `packages/` 下，独立 `package.json` 和 `cordis.patch.yml`。  
新增器官请参考 [APPLICATION.md](APPLICATION.md) 第 5 节。

## License

MIT
