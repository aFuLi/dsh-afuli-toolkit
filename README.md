# dsh-afuli-toolkit

一个 DSH NEXT 桌面端工具插件：把连续本地语音输入、常用快捷工具的键盘快捷键，以及引用评论的默认逐条回应设置合在一个包里。

它由两个本地插件合并而来：`dsh-voice-autoenhance`（连续语音）和 `dsh-quick-keys`（快捷键桥接与 quote 默认设置）。未发布过这两个本地包；这个包是它们的首个公开版本。

## 功能

- **连续语音输入**：`Ctrl+Alt+M` 或输入框麦克风图标开始/停止。使用官方语音输入 Bundle 提供的 `remote.speech`；每段默认 30 秒（满足静音条件可提前）转写，结果只追加到输入框，不自动发送、不自动增强。
- **快捷对话框快捷键**：
  - `Ctrl+Alt+E`：触发 `dsh-quick-prompt` 的「增强」
  - `Ctrl+Alt+S`：打开/收起 `dsh-quick-ask` 的侧边快速提问
  - `Ctrl+Alt+U`：打开/收起 `dsh-quick-toc` 的对话大纲
- **引用默认回复**：检测到 `dsh-client-ui-quote` 的配置尚未保存时，把 `replyByDefault` 设为 `true`；如果已经保存过设置（包括手动取消），不会覆盖。

## 依赖

这个插件本身不导入其他社区插件，但完整功能需要：

- 官方语音输入 Bundle：`@deepseek-ai/dsh-experimental-voice-input-bundle`，用于提供本地 `remote.speech` 服务；语音模型首次使用需启用 Bundle 并下载。
- `dsh-quick-prompt`、`dsh-quick-ask`、`dsh-quick-toc`：分别提供增强、侧边提问、对话大纲；缺少时对应快捷键会提示找不到按钮。
- `dsh-client-ui-quote`：默认逐条回应设置；缺少时此功能不生效。
- DSH NEXT 桌面端；当前以 DSH `0.2.2-rc.5` / NEXT `2.0.24-next` 为测试基准。

## 安装

- 在 DSH 插件市场收录后，从市场安装本插件；或
- 克隆本仓库后，在 DSH 插件页面使用「添加插件 / Add plugin」选择目录（或让 DSH 助手用插件管理器安装该目录）。插件不需要构建，安装后重启/重载即可。

## 使用

安装并启用插件后重启 DSH。快捷键由插件注册，可在 **设置 → 快捷键** 中看到：

```text
voice-autoenhance.toggle      Ctrl+Alt+M
quick-keys.enhance            Ctrl+Alt+E
quick-keys.sidechat           Ctrl+Alt+S
quick-keys.toc                Ctrl+Alt+U
```

语音分片配置保存在浏览器 `localStorage` 的 `dsh-voice-continuous:config`，默认 30 秒 / 20 秒最短片段 / 700 毫秒静音 / 2 次重试。语音插件的运行状态可通过 `window.__dshVoiceContinuous.getState()` 查看。

## 限制

- 语音识别在本地 DSH 进程内完成；使用系统默认麦克风，模型来自官方语音输入 Bundle。长时间后台挂起等行为按页面可见性处理。
- 快捷键通过点击已加载插件的按钮工作；`dsh-quick-ask`、`dsh-quick-prompt`、`dsh-quick-toc` 改版后如果按钮的标题或 DOM 结构变化，可能需要更新本插件。
- 官方语音输入的活动区 UI 会被本插件的活动区组件遮蔽；禁用本插件会恢复官方单次语音 UI。
- 不会自动增强、不会自动发送，也不会修改模型、权限或工作区数据。
- quote 的本地设置通过 `window.__dshQuote.setConfig(...)` 写入；官方 quote 插件版本变化时需重新验证。

## 许可

MIT。图标为本项目原创 SVG。
