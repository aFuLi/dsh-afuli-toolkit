# DSH NEXT 最新版安装 / 更新提示词（dsh-afuli-toolkit 0.4.10）

> 使用方法：把下面整段提示词交给目标电脑上的 DSH 助手。让它按“先检查、备份、判断新旧电脑、只补缺和更新”的步骤执行。

你是 DSH 助手。请把这台电脑上的 DSH NEXT 安装或更新成我的常用桌面环境。先判断它是新电脑还是旧电脑：新电脑按需安装；旧电脑先核对版本、保留已有配置，只补缺和更新，不要推倒重来。只改 DSH 的插件和配置，不要改密码、登录态、会话、工作区数据；不要发布任何内容。先检查当前 DSH 版本、profile 目录和已安装插件，备份 profile 的 package.json、pnpm-lock.yaml、cordis.patch.yml，再开始。遇到无法完成或版本不兼容的步骤，停下来告诉我，不要猜测。

目标环境：Windows 版 DSH NEXT，desktop profile。当前以 DSH 2.0.29-next / 核心 0.3.0-rc.3 为兼容基准。

一、要安装/启用的组件

1. 官方可选 Bundle：
   - 必须启用：@deepseek-ai/dsh-experimental-voice-input-bundle（提供 remote.speech 与 sherpa-onnx-node；本配置优先使用本地 Qwen3-ASR 0.6B，缺模型时回退本地 SenseVoice，不走云端）
   - 推荐启用：dshmarket（插件市场）
   - 可选：@deepseek-ai/dsh-experimental-inspector-profile
   - 可选：@agents-anywhere/dsh-bridge-next（只有使用 Agents Anywhere 远程访问时才需要；不用就不用）
2. 社区插件，尽量用插件市场/插件管理器安装：
   - dsh-client-ui-quote@0.14.5
   - @ryuu-64/dsh-find-all@0.1.26
   - dsh-quick-prompt@0.1.0
   - dsh-quick-toc@0.10.15
   - 注意：`@ryuu-64/dsh-find-all@0.1.26` 的版本声明只覆盖到 DSH 0.3.0-rc.2；如果当前机器是 0.3.0-rc.3，它会被拒绝。豁免只是跳过版本检查，不保证完全兼容，最坏可能导致插件报错或崩溃；用户已在当前机器接受这一风险。可以先检查上游有没有支持 rc.3 的新版本；若同是 0.3.0-rc.3 且没有更新，可设置 `@ryuu-64/dsh-find-all@0.1.26` 对 `0.3.0-rc.3` 的版本豁免并确认已加载。
3. 署名 fork（不要安装上游 dsh-quick-ask）：
   - dsh-quick-ask-fixed@0.1.2
   - 仓库：https://github.com/aFuLi/dsh-quick-ask-fixed
   - 这是带 transport 修复的 quick-ask；如果当前机器已经安装了上游 dsh-quick-ask，停用/卸载上游，重新用 fixed。
4. 合并的配套插件：
- dsh-afuli-toolkit@0.4.10
   - 仓库：https://github.com/aFuLi/dsh-afuli-toolkit
   - 包含：连续语音输入（首选的本地 Qwen3-ASR 0.6B provider、本地术语纠正、在当前光标位置插入、录音中 Esc 取消、再次 Alt+M 正常停止转写；输入框内短按 Space 输入空格、长按 300 毫秒开始录音、双击 Space 以 70–350 毫秒间隔发送且不预留空格；口述“斜杠/正斜杠”直接输出 `/`；语音修订模式默认关闭，可在设置中开启）、Alt+E/S/O/T/M/V/P/A 快捷键、Ctrl+W 关闭当前侧边页面、Ctrl+Alt+Shift+W 关闭所有页面、右侧栏 Markdown 预览目录（可折叠可拖宽）、中键外部文字链接用系统默认浏览器、中键本地文件链接和交付文件卡片用系统默认软件、可配置的对话完成提示音、回复完成后定位阅读起点（含后台完成回复，普通切换保留 DSH 原生位置）、提示词增强后置顶；并关闭 quote 默认逐条回应。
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

先安装 toolkit 0.4.10 推荐的本地 Qwen3-ASR 0.6B INT8 模型。从仓库根目录运行（Windows PowerShell 5.1 或 PowerShell 7）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-qwen3-asr.ps1
```

如果当前目录不是 clone 下来的仓库，可把 [scripts/install-qwen3-asr.ps1](https://raw.githubusercontent.com/aFuLi/dsh-afuli-toolkit/main/scripts/install-qwen3-asr.ps1) 保存到本机再运行；脚本会从 hf-mirror 下载、失败时回退 huggingface.co，并校验文件大小和 SHA-256。目标目录：

C:\Users\<用户名>\.dsh\speech-to-text\qwen3-asr-0.6b\models\sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25

脚本成功后，目录中应有 `conv_frontend.onnx`、`encoder.int8.onnx`、`decoder.int8.onnx`、`tokenizer\vocab.json`、`tokenizer\merges.txt`、`tokenizer\tokenizer_config.json`（总计约 945 MB）。下载失败或哈希不匹配时不要伪造文件，停下来告诉我，或从旧电脑复制上述整个模型目录到相同位置。

还需要启用官方语音 Bundle，并让官方流程准备 SenseVoice/Silero 作为回退；即使 SenseVoice 没有下载，Qwen3-ASR 模型就绪时语音可以正常工作；如果 Qwen3-ASR 模型缺失，才需要回退模型。

三、Profile 配置

把下面的配置合并进 profile 的 cordis.patch.yml，保留本机已有的其他配置，不要整份覆盖：

```yaml
- id: ui-chat
  name: "@deepseek-ai/dsh-client-ui-chat"
  config:
    transcriptView: standard
    performanceUsage: detailed

- id: ui-theme
  name: "@deepseek-ai/dsh-client-ui-theme"
  config:
    fontSize: 16
    codeFontSize: 12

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

- id: agent-default-model
  name: "@deepseek-ai/dsh-agent-default-model"
  config:
    provider: deepseek-official
    model: deepseek-flash
    reasoningEffort: max

# 优先本地 Qwen3-ASR 0.6B；缺模型时回退本地 SenseVoice（不放云端 deepseek-asr）
- id: speech-to-text
  name: "@deepseek-ai/dsh-experimental-speech-to-text"
  config:
    defaultProvider: auto
    autoOrder: [qwen3-asr-local, sensevoice-local]
```

四、桌面偏好

完全退出 DSH 后，把下面的值写入这些文件；保留本机已有但未列出的其他字段：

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

把下面内容写入 `C:\Users\<用户名>\.dsh\AGENTS.md`；如果本机已有内容，保留并在末尾合并，不要丢失已有内容：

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
- 快捷键：`Alt+Q/C/B/L` 引用相关；`Ctrl+F` 当前对话查找；`Ctrl+Shift+,` 跨对话搜索；`Alt+M` 连续语音；`Alt+E` 增强当前提示词；`Alt+S` 侧边快速提问；`Alt+O` 对话大纲；`Alt+T` 折叠/展开 Markdown 预览目录（桌面端默认绑定，Web 端不设默认键）；`Alt+V` 在工作区分组与单列表之间切换；`Alt+P` 展开/收起当前项目；`Alt+A` 展开/收起全部项目；`Ctrl+W` 关闭当前侧边页面（左侧栏全局页面或右侧栏标签，不关闭窗口）；`Ctrl+Alt+Shift+W` 关闭所有页面（右侧栏当前会话全部标签和左侧栏全局页面）。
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
  - Alt+V 工作区视图：工作区 / 单列表切换
  - Alt+P 工作区视图：当前项目展开 / 收起
  - Alt+A 工作区视图：全部项目展开 / 收起
  - Ctrl+W 关闭侧边页面（原 page.close 的 Ctrl+W 已被 toolkit 解绑）
  - Ctrl+Alt+Shift+W 关闭所有页面
- 选中文字试 Alt+Q / Alt+C；另外确认 Alt+B、Alt+L、Ctrl+F、Ctrl+Shift+,。
- 打开左侧工作区视图，确认 DSH 的视图选项有“按工作区”“按工作区树”“单列表”三种分组方式。按 `Alt+V` 应在工作区分组与单列表之间切换；切到单列表后再按一次，应回到切换前的“按工作区”或“按工作区树”，而不是固定回到默认模式。
- 在工作区分组（按工作区或按工作区树）中把全部项目收起，按 `Alt+A`：应逐层全部展开并保持展开，不能展开后又自动收起；此时再按一次 `Alt+A` 应全部收起。切到单列表时这三个工作区快捷键不抢占。
- 将焦点放到某个项目行上按 `Alt+P`，应只展开/收起该项目；焦点在输入框时按 `Alt+P`，应展开/收起当前会话所在的项目。
- 确认引用评论框「让模型逐条回应」默认不勾选。
- 打开设置、插件市场等左侧栏页面，按 Ctrl+W 确认能回到当前对话；打开右侧栏标签，确认 Ctrl+W 关闭当前标签。
- 打开多个右侧栏标签和/或左侧栏全局页面，按 Ctrl+Alt+Shift+W，确认右侧栏全部内容标签关闭并收起、左侧栏全局页面也回到当前对话；Ctrl+W 的当前页关闭行为不受影响。
- 打开一个 Markdown 文件预览，确认左侧有目录列，点击目录标题能直接跳转；点右上角的收起按钮或按 Alt+T 可折叠成小箭头，再按 Alt+T 可展开，拖动目录右边缘可调宽度。
- 在输出里用鼠标中键点一个 HTTP(S) 文字链接，确认用系统默认浏览器打开且不出现中键自动滚动；普通非链接区域的中键滚动仍应正常。
- 在输出里用鼠标中键点一个本地文件链接，或点一个交付文件卡片（图片/Word/Excel/PDF 等，如 .png/.docx/.xlsx，副标题显示「在侧边栏预览」），确认用系统默认软件打开；普通左键仍应在侧边栏预览，交付卡片右侧的应用按钮/菜单仍可正常打开。
- 让助手回复一个明显超过一屏的长回复，确认回复结束后自动跳到本轮用户指令顶部；如果主动上滑翻阅，回复结束时不应被拉回。
- 在一个会话正在生成回复时切到别的会话，等它完成后切回：应自动跳到那一轮用户指令顶部。随后在该回复中看到一半再切走、切回（没有新的回复完成）：应保留你离开前的位置，不应又强制跳到顶部。
- 在输入框放长草稿并触发增强，确认增强成功后输入框回到草稿开头、光标在文本前端。
- 确认 profile 的 `ui-theme` 配置中 `fontSize: 16`（正文字号 16px）已生效。
- 在语音输入中说“打开目录斜杠文件”，确认插入结果是“打开目录/文件”；说“反斜杠”应保持文字不变。
- 在输入框内短按 Space 确认正常输入一个空格；长按约 0.3 秒确认开始录音，松开空格后停止；再试双击 Space（两次松开的间隔 70–350 毫秒）发送非空草稿，发送内容不额外带空格，过快或过慢都不应发送；快捷键只在主输入框生效。
- 在输入框放一段较长草稿，按 Alt+E 或点击「增强」；增强成功后确认输入框显示文本前端、光标在开头。再测试增强失败（例如断网）或点击「恢复原文」时不会把光标/滚动位置改乱。
- 打开「设置 → 通用 → 交互」，确认「对话完成提示音」有开启开关、音色选择、音量滑块和“试听”按钮；试听应有声音。完成一轮对话后应播放一次提示音；关闭开关后不应再响。
- 确认语音识别服务为本地 Qwen3-ASR 0.6B（`providerId = qwen3-asr-local`、显示名 `Qwen3-ASR 0.6B (INT8, CPU)`）；配置为 `defaultProvider: auto`、`autoOrder: [qwen3-asr-local, sensevoice-local]`。如果模型缺失或插件被禁用，确认会回退到本地 SenseVoiceSmall，而不是 DeepSeek 云端。
- 确认 Alt+M 可开始连续语音；先在输入框已有文字中间放好光标，确认转写结果插在光标处而不是追加到末尾；如果模型不存在，明确告诉我。
- 录音中按 Esc：确认立即退出录音状态、麦克风停止、没有新增转写文字；再次 Alt+M 开始说话后再按 Alt+M，确认仍按原流程停止并等待转写。
- 打开「设置 → 通用 → 交互」，确认有「语音修订模式」开关、已学习条数和“清空学习记录”按钮，并确认**默认关闭**、已学习条数为 0。手动开启后录一小段，手动把某个误识别词改成正确词并停顿约 1 秒，确认出现“已记录修订”，之后再次录到同词应自动纠正；关闭开关后手动修改不应再新增学习条目。
- 确认新会话默认完全权限，默认模型 deepseek-flash / max。
- 告诉我必须手动完成的步骤（例如完全退出 DSH 再启动），以及哪些验证没有完成。不要自行重启 DSH 或替换当前会话。
