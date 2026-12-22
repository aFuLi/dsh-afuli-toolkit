# dsh-afuli-toolkit

一个 DSH NEXT 桌面端工具插件：把连续语音输入、简单快捷键、`Ctrl+W` 关闭侧边页面、`Ctrl+Alt+W` 关闭所有页面、右侧栏 Markdown 预览目录合在一个包里，并关闭 Quote 的默认逐条回应。

它由两个本地插件合并而来：`dsh-voice-autoenhance`（连续语音）和 `dsh-quick-keys`（快捷键桥接、侧边页面关闭、Markdown 目录与 quote 默认项迁移）。

## 功能

- **连续语音输入**：`Alt+M` 或输入框麦克风图标开始/停止。使用官方语音输入 Bundle 提供的 `remote.speech`；每段默认 30 秒（满足静音条件可提前）转写，结果插入当前光标位置（不再追加到末尾），不自动发送、不自动增强。录音中按 **Esc** 会取消当前录音并中止后续转写（未改动的已写入片段会撤回）；录音中再次按 **Alt+M** 或停止按钮仍是正常停止并转写。**语音修订模式默认关闭**（可在 **设置 → 通用 → 交互 → 语音修订模式** 手动开启）：开启后正常录音结束时手动修改本次转写，停顿约 1 秒就会把改动记成纠正词条；设置里可查看已学习条数或清空学习记录。升级到本版本会关闭旧的默认配置并清空此前自动学习词条，内置术语表不受影响。
  - **注意 DSH 0.3 的默认识别器变化**：官方语音输入 Bundle 的默认值从本地 SenseVoice 改为 `auto`；有 DeepSeek 账号或 API Key 时会走云端并计费。要继续使用本地 SenseVoice，请在 profile 的 `speech-to-text` 配置中设置 `defaultProvider: sensevoice-local`（新设备提示词已包含）。
  - **本地术语纠正**：每片转写结果进入输入框前，先用内置的通用高置信映射纠正误识别（如 `MCPA → MCP`、`MCC → MLCC`、`智人体 → 智能体`、`数据管系 → 数据管道`、`findall → find-all`）。不调用额外模型，不增加费用；有歧义的实验/实业/事业、主动/被动等不自动替换。个人补充词表保存在本机 `localStorage` 的 `dsh-voice-continuous:corrections:v1`，不随包公开。
- **桌面端快捷键**：
  - `Alt+E`：触发 `dsh-quick-prompt` 的「增强」
  - `Alt+S`：打开/收起 `dsh-quick-ask` 的侧边快速提问
  - `Alt+O`：打开/收起 `dsh-quick-toc` 的对话大纲
  - `Alt+T`：折叠/展开右侧 Markdown 预览目录（桌面端默认绑定；Web 端不设默认键）
  - `Alt+M`：开始/停止连续语音
  - Web 端前三个快捷工具仍使用原来的 `Ctrl+Alt+E/S/U`，语音使用 `Ctrl+Alt+M`；`Alt+T` 只在桌面端设默认绑定，Web 端不设默认键。
- **`Ctrl+W` 关闭侧边页面**：先在当前设备把 DSH 默认的 `page.close`（Ctrl+W）解绑，再把本插件的关闭命令绑定到 `Ctrl+W`。按下时优先关闭左侧栏打开的设置、插件市场等全局页面；否则关闭右侧栏当前标签；没有可关闭页面时不关闭窗口。
- **`Ctrl+Alt+W` 关闭所有页面**：关闭右侧栏当前会话的全部内容标签并收起侧栏（保留“开始”引导页），同时退出左侧栏打开的全局页面，回到当前对话；不会关闭窗口或删除对话。
- **Markdown 预览目录**：在右侧栏预览 Markdown 时，内容区左侧出现 VS Code 风格目录列，按标题级别缩进；点击标题直接设置滚动位置，即时跳转、不做平滑滚动。目录列右上角 `‹` 或 `Alt+T` 可收起；收起后只占 18px 宽、无竖向文字，只在顶部保留一个淡色 `›` 可展开。拖动右边缘可调整宽度（120–420px，键盘聚焦后可用左右方向键调整），折叠和宽度会记住；下级缩进为 8px，字体 11px，标题单行省略不换行。文档分页加载或切换文件后目录自动更新。
- **中键打开外部文字链接**：在输出内容里用鼠标中键点击 `http(s)` 文字链接，会阻止 Chromium 的中键自动滚动，并通过 `window.open(..., '_blank', 'noopener,noreferrer')` 的既有路径交给系统默认浏览器（桌面端由 Electron 主进程处理）。左键仍按“链接打开方式”设置，非链接区域的中键自动滚动不受影响。
- **中键打开本地文件链接**：在输出内容里用鼠标中键点击本地 Markdown 文件链接或文件按钮，会阻止中键自动滚动，并用 `remote.desktopFiles.open({ path })` 交给操作系统默认软件；相对路径会按当前会话解析。左键仍然在侧边栏预览，失败时会提示。
- **对话完成提示音**：默认开启；当前对话运行状态从进行中变为完成时播放一次内置的 Web Audio 提示音。**设置 → 通用 → 交互 → 对话完成提示音** 可以开关、选择音色（清脆双音 / 圆润铃音 / 柔和双音 / 短促单音）、调音量和点“试听”；设置保存在本机 `localStorage`（`dsh-quick-keys:completion-sound:v1`），不跨设备同步。
- **Quote 默认逐条回应关闭**：不再把 `replyByDefault` 设为 `true`；v0.2.0 首次运行会一次性把它改为 `false` 并写入 localStorage 标记，之后不覆盖用户手动设置。

## 依赖

这个插件本身不导入其他社区插件，但完整功能需要：

- 官方语音输入 Bundle：`@deepseek-ai/dsh-experimental-voice-input-bundle`，用于提供 `remote.speech` 服务；其中包含本地 SenseVoice 和（DSH 0.3 起）DeepSeek 云端 ASR。语音模型首次使用需启用 Bundle 并下载。
- `dsh-quick-prompt`、`dsh-quick-ask`、`dsh-quick-toc`：分别提供增强、侧边提问、对话大纲；缺少时对应快捷键会提示找不到按钮。
- `dsh-client-ui-quote`：首次运行时关闭逐条回应默认项；缺少时此迁移不生效，插件其他功能不受影响。
- DSH NEXT 桌面端；当前以 DSH `0.3.0-rc.3` / NEXT `2.0.29-next` 为兼容基准。

## 安装

- 在 DSH 插件市场收录后，从市场安装本插件；或
- 克隆本仓库后，在 DSH 插件页面使用「添加插件 / Add plugin」选择目录（或让 DSH 助手用插件管理器安装该目录）。插件不需要构建，安装后重启/重载即可。

## 使用

安装并启用插件后重启 DSH。快捷键由插件注册，可在 **设置 → 快捷键** 中看到：

```text
quick-keys.enhance            Alt+E
quick-keys.sidechat           Alt+S
quick-keys.toc                Alt+O
quick-keys.markdownToc        Alt+T
quick-keys.closeSidePage      Ctrl+W
quick-keys.closeAllPages      Ctrl+Alt+W
voice-autoenhance.toggle      Alt+M
```

`page.close` 的 Ctrl+W 会被本插件主动解绑，并在本机 `keybindings.json` 中保留；卸载插件后该解绑仍会保留，需要的话可在快捷键设置里手动恢复。

语音分片配置保存在浏览器 `localStorage` 的 `dsh-voice-continuous:config`，默认 30 秒 / 20 秒最短片段 / 700 毫秒静音 / 2 次重试。语音插件的运行状态可通过 `window.__dshVoiceContinuous.getState()` 查看。额外术语映射保存在 `dsh-voice-continuous:corrections:v1`，格式为 `[["错误写法","正确写法"]]` 或 `{"replacements":[{"wrong":"错误写法","correct":"正确写法"}]}`；与内置表合并，按最长错误串优先替换。

## 限制

- 语音识别是否在本地完成取决于官方语音 Bundle 的识别器设置；本插件自身不强制 provider，请按上面的 `sensevoice-local` 配置固定为本地。使用系统默认麦克风，模型来自官方语音输入 Bundle。长时间后台挂起等行为按页面可见性处理。
- 快捷键通过点击已加载插件的按钮工作；Markdown 目录通过读取右侧栏预览 DOM 注入。若 `dsh-quick-ask`、`dsh-quick-prompt`、`dsh-quick-toc` 或 DSH 预览 DOM 改版，可能需要更新本插件。
- Markdown 目录从已加载的内容生成；长文档继续加载后续分页时标题会逐步出现。文件导航器以覆盖模式打开时，目录列会随内容一起隐藏。
- 官方语音输入的活动区 UI 会被本插件的活动区组件遮蔽；禁用本插件会恢复官方单次语音 UI。
- 桌面端才会解绑并接管 `Ctrl+W`；Web 端不解绑 `page.close`。
- 不会自动增强、不会自动发送，也不会修改模型、权限或工作区数据。
- quote 的本地设置通过 `window.__dshQuote.setConfig(...)` 写入；官方 quote 插件版本变化时需重新验证。

## 许可

MIT。图标为本项目原创 SVG。
