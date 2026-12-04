# Golems 0.4.0

发布日期：2026-12-05

## 重点

- 统一器官服务契约：`golem.vision`、`golem.action`、`golem.language`、`golem.reflection`
- 行动、视觉、语言加入任务信封：`startNerve` / issue / decision / cancel / result
- 认知优先走器官服务，HTTP 保留回退
- 行动工具目录动态发现，不再依赖手写工具清单
- 高风险动作先进入 `awaiting`，确认后继续；取消会终止底层 PowerShell 进程
- 反思支持由认知主动发起 `action_result`
- 视觉和语言支持失败后 `retry / cancel`
- 记忆支持 `user / golem / shared` 三类主体与批量抽取
- 热词支持自动/手动更新、15/30/45 天窗口和旧数据清理
- 新增 CI：语法检查 + 服务契约检查

## 安装

```powershell
dsh plugin --profile desktop add dsh-golem@0.4.0
dsh plugin --profile desktop add dsh-golem-eye@0.4.0
dsh plugin --profile desktop add dsh-golem-ear@0.4.0
dsh plugin --profile desktop add dsh-golem-cognition@0.4.0
dsh plugin --profile desktop add dsh-golem-language@0.4.0
dsh plugin --profile desktop add dsh-golem-hand@0.4.0
dsh plugin --profile desktop add dsh-golem-reflection@0.4.0
```

## 已知限制

- 听觉仍依赖 DSH 语音输入包和本机麦克风权限
- 视觉理解依赖 OCR / UIA / DOM，图像语义仍需外部视觉模型
- QQ 依赖 SnowLuma 在线
- 豆包 CDP 依赖豆包以 `--remote-debugging-port=9333` 启动
- GitHub Actions 需要推送仓库后才会实际运行

## 验证

```text
CI OK：检查 43 个 JS 文件，服务契约通过。
```
