# 发布说明

## 版本

```
dsh-golem              0.4.0
dsh-golem-action       0.4.0
dsh-golem-cognition    0.4.0
dsh-golem-ear          0.4.0
dsh-golem-eye          0.4.0
dsh-golem-hand         0.4.0
dsh-golem-language     0.4.0
dsh-golem-reflection   0.4.0
dsh-golem-vision       0.4.0
```

## 发布到 npm

每个包都必须单独发布。建议先登录：

```powershell
npm login
npm whoami
```

然后按顺序：

```powershell
cd packages\dsh-golem
npm publish --access public

cd ..\dsh-golem-eye
npm publish --access public

cd ..\dsh-golem-ear
npm publish --access public

cd ..\dsh-golem-cognition
npm publish --access public

cd ..\dsh-golem-language
npm publish --access public

cd ..\dsh-golem-hand
npm publish --access public

cd ..\dsh-golem-reflection
npm publish --access public

cd ..\dsh-golem-action
npm publish --access public

cd ..\dsh-golem-vision
npm publish --access public
```

### npm 2FA / token 注意

npm 现在要求发布时提供 2FA，或者使用带 Bypass 2FA 的 Granular Access Token。

Granular token 的权限要选：

```
Read and write (publish and stage)
```

不要选：

```
Read and write (stage only)
```

stage-only token 只能 `npm stage publish`，之后还需要人工审批，不能直接发布。

## GitHub

仓库：

```
https://github.com/chenxiniou/dsh-golem
```

需要：

1. 仓库 About 添加 topic：

```
dsh-plugin
```

2. README 写安装命令
3. 打 tag：

```powershell
git tag v0.3.3
git push origin v0.3.3
```

4. 创建 Release

## 提交市场

npm 和 GitHub 就绪后：

1. 等市场按 `dsh-plugin` topic 同步；
2. 向 Open Plugin Market / awesome-dsh-plugin 提交收录；
3. 准备一句话简介、分类、截图和安装命令。

## 本地打包检查

```powershell
cd packages\dsh-golem
npm pack --dry-run
```

确认不会把以下内容打进去：

```
node_modules/
.venv/
models/
*.log
用户配置
```

## 注意事项

- `dsh-golem-ear` 的 Python sidecar 运行时依赖在 `%DSH_HOME%/golem-ear/.venv`，不随 npm 包发布。
- 本地语音模型不随包发布，首次由 DSH 语音输入包准备。
- 行动器官不再写死本机浏览器/豆包路径；用户按自己的机器配置。
