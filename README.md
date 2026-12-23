# dsh-afuli-toolkit

一个 DSH NEXT 桌面端工具插件：把连续语音输入、简单快捷键、`Ctrl+W` 关闭侧边页面、`Ctrl+Alt+W` 关闭所有页面、右侧栏 Markdown 预览目录合在一个包里，并关闭 Quote 的默认逐条回应。

它由两个本地插件合并而来：`dsh-voice-autoenhance`（连续语音）和 `dsh-quick-keys`（快捷键桥接、侧边页面关闭、Markdown 目录与 quote 默认项迁移）。

> **配置新电脑：** 直接把本仓库地址交给 DSH 助手，并让它阅读下方「新电脑安装与配置（完整指令）」按步骤执行即可。该节包含要安装的插件、完整 Profile 配置、桌面偏好、AGENTS.md、验证清单和注意事项。

## 功能

- **连续语音输入**：`Alt+M` 或输入框麦克风图标开始/停止。使用官方语音输入 Bundle 提供的 `remote.speech`；每段默认 30 秒（满足静音条件可提前）转写，结果插入当前光标位置（不再追加到末尾），不自动发送、不自动增强。录音中按 **Esc** 会取消当前录音并中止后续转写（未改动的已写入片段会撤回）；录音中再次按 **Alt+M** 或停止按钮仍是正常停止并转写。**语音修订模式默认关闭**（可在 **设置 → 通用 → 交互 → 语音修订模式** 手动开启）：开启后正常录音结束时手动修改本次转写，停顿约 1 秒就会把改动记成纠正词条；设置里可查看已学习条数或清空学习记录。升级到本版本会关闭旧的默认配置并清空此前自动学习词条，内置术语表不受影响。
  - **注意 DSH 0.3 的默认识别器变化**：官方语音输入 Bundle 的默认值从本地 SenseVoice 改为 `auto`；有 DeepSeek 账号或 API Key 时会走云端并计费。要继续使用本地 SenseVoice，请在 profile 的 `speech-to-text` 配置中设置 `defaultProvider: sensevoice-local`（本 README 的「新电脑安装与配置（完整指令）」已包含）。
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


---

## 新电脑安装与配置（完整指令）

下面这段是完整的操作说明，可直接交给 DSH 助手逐项执行。

你是 DSH 助手。请把这台新电脑上的 DSH NEXT 配置成我的常用桌面环境。只改 DSH 的插件和配置，不要改密码、登录态、会话、工作区数据；不要发布任何内容。先检查当前 DSH 版本、profile 目录和已安装插件，备份 profile 的 package.json、pnpm-lock.yaml、cordis.patch.yml，再开始。遇到无法完成或版本不兼容的步骤，停下来告诉我，不要猜测。

目标环境：Windows 版 DSH NEXT，desktop profile。当前以 DSH 2.0.29-next / 核心 0.3.0-rc.3 为兼容基准。

一、要安装/启用的组件

1. 官方可选 Bundle：
   - 必须启用：@deepseek-ai/dsh-experimental-voice-input-bundle（提供语音识别服务；DSH 0.3 起默认 auto 会走云端，本配置会固定成本地 SenseVoice）
   - 推荐启用：dshmarket（插件市场）
   - 可选：@deepseek-ai/dsh-experimental-inspector-profile
   - 可选：@agents-anywhere/dsh-bridge-next（只有使用 Agents Anywhere 远程访问时才需要；不用就不用）
2. 社区插件，尽量用插件市场/插件管理器安装：
   - dsh-client-ui-quote@0.14.5
   - @ryuu-64/dsh-find-all@0.1.26
   - dsh-quick-prompt@0.1.0
   - dsh-quick-toc@0.10.15
   - 注意：`@ryuu-64/dsh-find-all@0.1.26` 的版本声明只覆盖到 DSH 0.3.0-rc.2；如果新设备是 0.3.0-rc.3，它会被拒绝。豁免只是跳过版本检查，不保证完全兼容，最坏可能导致插件报错或崩溃；用户已在当前机器接受这一风险。可以先检查上游有没有支持 rc.3 的新版本；若同是 0.3.0-rc.3 且没有更新，可设置 `@ryuu-64/dsh-find-all@0.1.26` 对 `0.3.0-rc.3` 的版本豁免并确认已加载。
3. 署名 fork（不要安装上游 dsh-quick-ask）：
   - dsh-quick-ask-fixed@0.1.2
   - 仓库：https://github.com/aFuLi/dsh-quick-ask-fixed
   - 这是带 transport 修复的 quick-ask；如果新设备已经安装了上游 dsh-quick-ask，停用/卸载上游，重新用 fixed。
4. 合并的配套插件：
   - dsh-afuli-toolkit@0.2.10
   - 仓库：https://github.com/aFuLi/dsh-afuli-toolkit
   - 包含：带本地术语纠正并在当前光标位置插入的连续语音（录音中 Esc 取消、再次 Alt+M 正常停止转写、语音修订模式默认关闭，可在设置中开启以从手动修改转写学习纠正词条）、Alt+E/S/O/T/M 快捷键、Ctrl+W 关闭当前侧边页面、Ctrl+Alt+W 关闭所有页面、可折叠可拖宽的右侧栏 Markdown 预览目录、中键外部文字链接用系统默认浏览器打开、中键本地文件链接用系统默认软件打开、可配置的对话完成提示音；并关闭 quote 默认逐条回应。
5. 不要安装：dsh-session-delete、dsh-pet。

安装这两个 GitHub 插件时，优先用插件管理器直接安装仓库/本地目录；如果插件管理器不支持 GitHub 地址，就克隆或下载后作为本地插件安装：

```powershell
git clone https://github.com/aFuLi/dsh-afuli-toolkit.git
git clone https://github.com/aFuLi/dsh-quick-ask-fixed.git
```

没有 git 时下载：
https://github.com/aFuLi/dsh-afuli-toolkit/archive/refs/heads/main.zip
https://github.com/aFuLi/dsh-quick-ask-fixed/archive/refs/heads/main.zip

安装后注意：本地插件通过插件管理器安装时不要再手动加 cordis.patch.yml 的 insert 行，避免重复。

二、语音模型

启用 @deepseek-ai/dsh-experimental-voice-input-bundle 后，让官方语音流程下载 SenseVoice/Silero 模型。如果下载失败或网络不可用，不要伪造文件；告诉我需要从旧电脑复制目录：

C:\Users\<用户名>\.dsh\speech-to-text\

到新电脑相同位置。

三、Profile 配置

把下面的配置合并进 profile 的 cordis.patch.yml，保留新设备已有的其他配置，不要整份覆盖：

```yaml
- id: ui-chat
  name: "@deepseek-ai/dsh-client-ui-chat"
  config:
    transcriptView: standard
    performanceUsage: detailed

- id: ui-settings
  name: "@deepseek-ai/dsh-client-ui-settings"
  config:
    enabled: true

# 仅在当前 DSH 已完成登录和引导时合并这一项；否则跳过并告诉我。
- id: ui-settings-account
  name: "@deepseek-ai/dsh-client-ui-settings-account"
  config:
    version: 1
    step: done
    usage: detailed
    developerTools: true
    purpose: null
    process: standard
    completion: api-key

# 新建会话默认完全权限（只影响新会话）
- id: permission
  name: "@deepseek-ai/dsh-permission-presets"
  config:
    defaultPreset: danger-full-access

- id: computer-use-cua-driver-native
  disabled: false

- id: agent-default-model
  name: "@deepseek-ai/dsh-agent-default-model"
  config:
    provider: deepseek-official
    model: deepseek-flash
    reasoningEffort: max

# 固定本地语音识别（DSH 0.3 起默认 auto 会走云端）
- id: speech-to-text
  name: "@deepseek-ai/dsh-experimental-speech-to-text"
  config:
    defaultProvider: sensevoice-local
```

四、桌面偏好

完全退出 DSH 后，把下面的值写入这些文件；保留新设备已有但未列出的其他字段：

```json
C:\Users\<用户名>\.dsh\desktop-preferences.json
{
  "closeToTray": true,
  "macosMaterial": "transparent",
  "windowsMaterial": "off",
  "linuxMaterial": "off",
  "browserAccess": true,
  "networkExposure": "loopback",
  "port": 0,
  "lanPort": 0,
  "logLevel": "info",
  "developerLogging": false,
  "sidebarFooterCompat": true,
  "sidebarFooterBalanced": true,
  "notifications": true,
  "turnCompleted": true,
  "turnFailed": true,
  "jobCompleted": false,
  "jobFailed": false,
  "scheduleCompleted": true,
  "scheduleFailed": true
}

C:\Users\<用户名>\.dsh\desktop-preferences-extra.json
{ "appIcon": "classic" }

C:\Users\<用户名>\.dsh\desktop-locale.json
{ "desktop": "zh" }
```

不要复制 desktop-next.cordis.patch.json、desktop-next.runtime.patch.json、desktop-window-state.json、.credentials.yaml、sessions、工作区数据、旧 compatibility.json。

五、AGENTS.md

把下面内容写入 `C:\Users\<用户名>\.dsh\AGENTS.md`；如果新设备已有内容，保留并在末尾合并，不要丢失已有内容：

```markdown
# AGENTS.md

## 交流与语音输入

- 用户经常使用语音输入，文字中可能出现同音/近音错字。遇到明显谐音错误时，按上下文和已有原始资料（合同、技术要求、响应文件、验收报告等）自动改成正确术语，不要照抄，也不要把这些错字当成正式术语或待确认事项。
- 示例：时阶 → 时间；周动尺寸 → 抽屉洞尺寸；气状/漆状 → 漆装；伏马轮 → 福马轮。仅为示例，实际以原始资料为准。
- 引用合同或技术文件条款时，仍须逐字使用原文件用字；原始文件本身的错字也保留，不用纠正后的读法改写原文。
- 仅在上下文和原始资料都无法判断原词时，才向用户确认。
- 常用 AI+材料、商业活动和 DSH 插件语境；下面是高频语音误识别的会话兜底，只用于理解，不改写引用原文，不确定时保留原文或询问：
  - 高频技术：实验 ← 实业/事业；被动降温 ← 主动降温；大气红外窗口 ← 大气户外窗口；智能体 ← 智人体；多智能体 ← 多智人体；数据管道 ← 数据管系；收敛规划 ← 狩猎句化；技术可验证性 ← 可验任性；持续付费 ← 持续付会；自主实验平台 ← 自主事业平台。
  - 专名和缩写：振华新云 ← 振华星云；国银新材 ← 工益新材/工音信台；叶益聪 ← A一通；胡凯佳 ← 胡海佳；MatPilot ← mate pilot；MCP ← MCPA；MLCC ← MCC。
  - DSH：会话 ← 绘画/会画（仅界面语境）；侧边栏 ← 特别栏；版本豁免 ← 版本后面；find-all ← findall/烦盗尔；quick-toc ← pick talk；toolkit ← two kit；GitHub ← geit；fork ← fo号壳/fok；Ctrl ← contrl/conttrol/cttrol。
- 默认使用中文回复；先给结论，再给关键步骤和验证结果。

## DSH 使用习惯

- 本机使用 Windows 版 DSH NEXT，desktop profile。
- 常用插件：`dsh-client-ui-quote`、`@ryuu-64/dsh-find-all`、`dsh-quick-ask-fixed`、`dsh-quick-prompt`、`dsh-quick-toc`、`dsh-afuli-toolkit`。
- 已停用，不要主动重装：`dsh-session-delete`、`dsh-pet`。
- 引用和评论默认不勾选「让模型逐条回应」。
- 快捷键：`Alt+Q/C/B/L` 引用相关；`Ctrl+F` 当前对话查找；`Ctrl+Shift+,` 跨对话搜索；`Alt+M` 连续语音；`Alt+E` 增强当前提示词；`Alt+S` 侧边快速提问；`Alt+O` 对话大纲；`Alt+T` 折叠/展开 Markdown 预览目录（桌面端默认绑定，Web 端不设默认键）；`Ctrl+W` 关闭当前侧边页面（左侧栏全局页面或右侧栏标签，不关闭窗口）；`Ctrl+Alt+W` 关闭所有页面（右侧栏当前会话全部标签和左侧栏全局页面）。
- 右侧栏预览 Markdown 时，左侧目录列由 toolkit 提供，可折叠成 18px 的淡色小箭头，拖动右边缘可调整宽度；点击标题直接跳转。
- 新建会话默认使用「完全权限」；默认模型为 `deepseek-flash`，`reasoningEffort` 为 `max`。
- 改 DSH 配置或插件前，先检查实际安装版本和当前 profile，必要时先备份；改完报告改了什么、验证结果和未验证项。
- 除非用户明确要求，不要为了本机已能使用的功能另做插件，也不要把本机配置或插件发布到社区。
- 不要复制、输出或发布 `.credentials.yaml`、登录态、会话、工作区数据或语音模型缓存。
```

六、验证并报告

- 检查插件版本和启用状态；不要安装 dsh-session-delete / dsh-pet；上游 dsh-quick-ask 不应与 fixed 同时启用。
- 在「设置 → 快捷键」确认：
  - Alt+M 连续语音
  - Alt+E 增强
  - Alt+S 侧边快速提问
  - Alt+O 对话大纲
  - Alt+T 折叠/展开 Markdown 预览目录
  - Ctrl+W 关闭侧边页面（原 page.close 的 Ctrl+W 已被 toolkit 解绑）
  - Ctrl+Alt+W 关闭所有页面
- 选中文字试 Alt+Q / Alt+C；另外确认 Alt+B、Alt+L、Ctrl+F、Ctrl+Shift+,。
- 确认引用评论框「让模型逐条回应」默认不勾选。
- 打开设置、插件市场等左侧栏页面，按 Ctrl+W 确认能回到当前对话；打开右侧栏标签，确认 Ctrl+W 关闭当前标签。
- 打开多个右侧栏标签和/或左侧栏全局页面，按 Ctrl+Alt+W，确认右侧栏全部内容标签关闭并收起、左侧栏全局页面也回到当前对话；Ctrl+W 的当前页关闭行为不受影响。
- 打开一个 Markdown 文件预览，确认左侧有目录列，点击目录标题能直接跳转；点右上角的收起按钮或按 Alt+T 可折叠成小箭头，再按 Alt+T 可展开，拖动目录右边缘可调宽度。
- 在输出里用鼠标中键点一个 HTTP(S) 文字链接，确认用系统默认浏览器打开且不出现中键自动滚动；普通非链接区域的中键滚动仍应正常。
- 在输出里用鼠标中键点一个本地文件链接（如 .md/.pdf/.xlsx），确认用系统默认软件打开；普通左键仍应在侧边栏预览。
- 打开「设置 → 通用 → 交互」，确认「对话完成提示音」有开启开关、音色选择、音量滑块和“试听”按钮；试听应有声音。完成一轮对话后应播放一次提示音；关闭开关后不应再响。
- 确认语音识别服务为 SenseVoiceSmall（INT8）本地识别（`selection.mode = explicit`、`providerId = sensevoice-local`），不是自动/云端。
- 确认 Alt+M 可开始连续语音；先在输入框已有文字中间放好光标，确认转写结果插在光标处而不是追加到末尾；如果模型不存在，明确告诉我。
- 录音中按 Esc：确认立即退出录音状态、麦克风停止、没有新增转写文字；再次 Alt+M 开始说话后再按 Alt+M，确认仍按原流程停止并等待转写。
- 打开「设置 → 通用 → 交互」，确认有「语音修订模式」开关、已学习条数和“清空学习记录”按钮，并确认**默认关闭**、已学习条数为 0。手动开启后录一小段，手动把某个误识别词改成正确词并停顿约 1 秒，确认出现“已记录修订”，之后再次录到同词应自动纠正；关闭开关后手动修改不应再新增学习条目。
- 确认新会话默认完全权限，默认模型 deepseek-flash / max。
- 告诉我必须手动完成的步骤（例如完全退出 DSH 再启动），以及哪些验证没有完成。不要自行重启 DSH 或替换当前会话。

## 许可

MIT。图标为本项目原创 SVG。
