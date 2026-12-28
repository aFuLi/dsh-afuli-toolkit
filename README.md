# dsh-afuli-toolkit

一个 DSH NEXT 桌面端工具插件：把连续语音输入（优先 DeepSeek 云端 ASR，失败时按顺序回退本地 Qwen3-ASR 0.6B 与 SenseVoiceSmall）、简单快捷键、工作区视图快捷键、回复图片查看、提示词优化集成、`Ctrl+W` 关闭侧边页面、`Ctrl+Alt+Shift+W` 关闭所有页面、右侧栏 Markdown 预览目录等合在一个包里，并关闭 Quote 的默认逐条回应。

它由两个本地插件合并而来：`dsh-voice-autoenhance`（连续语音）和 `dsh-quick-keys`（快捷键桥接、侧边页面关闭、Markdown 目录与 quote 默认项迁移）。

> **其他电脑更新提示词（直接复制）：**
>
> 你是 DSH 助手。请把这台电脑上的 DSH NEXT 安装或更新成我的常用桌面环境，使用仓库 https://github.com/aFuLi/dsh-afuli-toolkit 的最新版本；先阅读仓库 README 的「安装与配置（完整指令）」，按它检查、备份并执行。旧电脑保留已有配置，只补缺和更新；遇到不兼容或无法完成时停下来告诉我，不要猜测，也不要发布任何内容。完成后按 README 的验证清单检查，并报告结果和未验证项。
>
> 新电脑从零配置完整系统；旧电脑先核对当前版本、备份 profile，再只补齐和更新缺少的配置。所有具体版本、Profile 配置、模型、桌面偏好、AGENTS.md、验证步骤和注意事项都集中在本 README，不再维护第二份提示词文件。

## 功能

- **连续语音输入**：`Alt+M` 或输入框麦克风图标开始/停止。**v0.4.1 起还支持在输入框内长按 Space 说话**：按住达到 `spaceHoldMs`（v0.4.2 起默认 300 毫秒，可调 250–1500）开始录音，松开空格停止；短按 Space 仍正常输入一个空格，长按等待期间不插入空格，系统重复的 Space 被拦截，录制中失去窗口焦点会自动停止，且失焦提前停录后仍会继续吞掉按住的 Space 自动重复直到松开，避免突然连续输入空格；只在主输入框聚焦时生效。**v0.4.3 起试用双击 Space 发送（v0.4.5 调整范围）**：第一次松开到第二次松开的间隔在 70–350 毫秒之间、草稿非空且输入法不在组词时，双击直接发送当前消息；第一下短按的空格会暂存约 380 毫秒，若随即命中双击发送条件则不写入空格、直接发送草稿；若超时、未满足发送条件或两次之间夹杂其他按键/鼠标点击，则把暂存空格补写为普通空格。使用官方语音输入 Bundle 提供的 `remote.speech`；默认录到约 25 秒后，在连续至少 1.0 秒的自然停顿处切分并转写（最迟 35 秒强制收尾），结果插入当前光标位置（不再追加到末尾），不自动发送、不自动增强。录音中按 **Esc** 会取消当前录音并中止后续转写（未改动的已写入片段会撤回）；录音中再次按 **Alt+M** 或停止按钮仍是正常停止并转写。**语音修订模式默认关闭**（可在 **设置 → 通用 → 交互 → 语音修订模式** 手动开启）：开启后正常录音结束时手动修改本次转写，停顿约 1 秒就会把改动记成纠正词条；设置里可查看已学习条数或清空学习记录。升级到本版本会关闭旧的默认配置并清空此前自动学习词条，内置术语表不受影响。
- **口述符号（v0.4.8 起，直接模式）**：目前只注册斜杠。转写文本插入前会把“斜杠”“正斜杠”替换为 `/`；未注册的“反斜杠”保持原文。直接替换也会影响正常讨论符号名称的句子，例如“斜杠这个符号”可能变成“/这个符号”。
- **本地 Qwen3-ASR 0.6B（v0.3.0 起）**：Host 端通过官方 `speechToText.register()` 注册本地 provider `qwen3-asr-local`（显示名 `Qwen3-ASR 0.6B (INT8, CPU)`），使用官方语音 Bundle 自带的 `sherpa-onnx-node` 运行时。模型约 945 MB，需用仓库的 `scripts/install-qwen3-asr.ps1` 下载到 `C:\Users\<用户名>\.dsh\speech-to-text\qwen3-asr-0.6b\models\sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25`，不随插件包分发。本机 CPU 短样本实测约 0.20–0.44 实时因子，约为 SenseVoiceSmall 的 1/6–1/12 速度；模型缺失或插件禁用时自动回退官方 SenseVoiceSmall。v0.4.0 把 Qwen3 解码预算设为 `maxTotalLen: 1024`、`maxNewTokens: 512`，避免暂停收尾后的长分片被截断；本机实测 32.9 秒样本完整识别约 12.8 秒（RTF≈0.39），49.35 秒样本约 28.5 秒（RTF≈0.58）。
  - **当前识别顺序**：`defaultProvider: auto`、`autoOrder: [ deepseek-asr, qwen3-asr-local, sensevoice-local ]`。优先用 DeepSeek 官方云端 ASR（`/v1/tools/asr`，使用 DeepSeek 账号或 API Key，音频会上传云端并按音频时长计费，当前刊例价 0.78 元/小时、限时 5 折 0.39 元/小时）；云端不可用或额度不足时回退本地 Qwen3-ASR，再回退本地 SenseVoiceSmall。若更重视完全离线，可在 Profile 配置中把 autoOrder 改回 `[ qwen3-asr-local, sensevoice-local ]`。
  - **本地术语纠正**：每片转写结果进入输入框前，先用内置的通用高置信映射纠正误识别（如 `MCPA → MCP`、`MCC → MLCC`、`智人体 → 智能体`、`数据管系 → 数据管道`、`findall → find-all`）。不调用额外模型，不增加费用；有歧义的实验/实业/事业、主动/被动等不自动替换。个人补充词表保存在本机 `localStorage` 的 `dsh-voice-continuous:corrections:v1`，不随包公开。
- **桌面端快捷键**：
  - `Alt+E`：触发 Prompt Optimizer 的「优化」（上下文感知的提示词优化）
  - `Alt+Enter`：提示词优化结果面板出现「替换输入框」时，直接采用优化稿并回到草稿开头
  - `Alt+R`：提示词优化结果面板可见时触发「重新优化 / 重试」
  - `Esc`：沿用 Prompt Optimizer 自带行为——优化中取消请求，否则关闭结果面板
  - `Alt+S`：打开/收起 `dsh-quick-ask` 的侧边快速提问
  - `Alt+O`：打开/收起 `dsh-quick-toc` 的对话大纲
  - `Alt+T`：折叠/展开右侧 Markdown 预览目录（桌面端默认绑定；Web 端不设默认键）
  - `Alt+M`：开始/停止连续语音
  - `Alt+V`：左侧工作区视图在“按工作区 / 按工作区树”和“单列表”之间切换（只在工作区浏览器可见时生效）
  - `Alt+P`：展开/收起当前会话所在项目（若键盘焦点在项目行上则操作该行）
  - `Alt+A`：全部项目展开/收起（单列表和按工作区、按工作区树都适用；树模式逐层展开）
  - Web 端前三个快捷工具仍使用原来的 `Ctrl+Alt+E/S/U`，语音使用 `Ctrl+Alt+M`；`Alt+T` 只在桌面端设默认绑定，Web 端不设默认键。新增工作区快捷键的 Web 默认绑定为 `Ctrl+Alt+V/P/A`。
- **`Ctrl+W` 关闭侧边页面**：先在当前设备把 DSH 默认的 `page.close`（Ctrl+W）解绑，再把本插件的关闭命令绑定到 `Ctrl+W`。按下时优先关闭左侧栏打开的设置、插件市场等全局页面；否则关闭右侧栏当前标签；没有可关闭页面时不关闭窗口。
- **`Ctrl+Alt+Shift+W` 关闭所有页面**：关闭右侧栏当前会话的全部内容标签并收起侧栏（保留“开始”引导页），同时退出左侧栏打开的全局页面，回到当前对话；不会关闭窗口或删除对话。旧版 `Ctrl+Alt+W` 会与微信的全局快捷键冲突，v0.3.2 起改为 `Ctrl+Alt+Shift+W`；升级后会自动替换旧绑定。
- **Markdown 预览目录**：在右侧栏预览 Markdown 时，内容区左侧出现 VS Code 风格目录列，按标题级别缩进；点击标题直接设置滚动位置，即时跳转、不做平滑滚动。目录列右上角 `‹` 或 `Alt+T` 可收起；收起后只占 18px 宽、无竖向文字，只在顶部保留一个淡色 `›` 可展开。拖动右边缘可调整宽度（120–420px，键盘聚焦后可用左右方向键调整），折叠和宽度会记住；下级缩进为 8px，字体 11px，标题单行省略不换行。文档分页加载或切换文件后目录自动更新。
- **中键打开外部文字链接**：在输出内容里用鼠标中键点击 `http(s)` 文字链接，会阻止 Chromium 的中键自动滚动，并通过 `window.open(..., '_blank', 'noopener,noreferrer')` 的既有路径交给系统默认浏览器（桌面端由 Electron 主进程处理）。左键仍按“链接打开方式”设置，非链接区域的中键自动滚动不受影响。
- **中键打开本地文件链接和交付卡片**：在输出内容里用鼠标中键点击本地 Markdown 文件链接、文件按钮，或交付文件卡片（图片、Word、Excel、PDF 等，副标题显示「在侧边栏预览」的卡片），会阻止中键自动滚动，并用 `remote.desktopFiles.open({ path })` 交给操作系统默认软件；相对路径会按当前会话解析。左键仍然在侧边栏预览，失败时会提示。卡片右侧的原生打开/应用菜单保持原样。
- **回复图片增强查看（v0.4.11 起，v0.4.12 修正）**：左键点击回复里的真正图片按钮会打开增强查看层，支持滚轮或按钮缩放（25%–800%）、拖动平移、双击 100%/200%、适应窗口，以及同一会话内上一张/下一张（工具栏或 ↑↓←→）。`Esc` 或点击空白背景关闭；右键菜单与原生拖动保持不变。交付文件卡片及其应用图标/动作按钮、工具行里的图标不会被当作图片收录或拦截。图库只包含当前已渲染在会话 DOM 中的图片；未加载的历史图片需先向上滚动加载。
- **提问锚定 / 流式回复锁定用户提问顶部（v0.4.15 起，v0.4.17 修正）**：会话开始生成后先正常跟随输出；当本轮用户提问即将被顶出视口顶部时，立即将它对齐到对话区顶部并锁定。后续文字继续在下方生成，屏幕不再自动上移，回复结束时不再额外跳转。新回复开始时会等待本轮新的用户消息行出现，不会在第二轮误锁上一轮提问位置。如果点进一个后台已经开始回复的会话，本轮不触发提问锚定，也不在完成时补跳，交给 DSH 原生跟随/滚动。短回复不足一屏不锁定；用户一旦滚轮、触摸、拖动或点击就取消锁定。观察基于运行状态、DOM 变化和尺寸/滚动事件，只在实际生成时每帧最多检查一次，不使用轮询定时器。切走期间后台完成的回复在切回时仍对齐该轮提问顶部一次；普通切回保留 DSH 原生阅读位置。
- **上下文感知的提示词优化（v0.4.15 起，采用社区插件）**：`Alt+E` 和输入框的「优化」入口优先使用社区 `@y1x1n/dsh-prompt-optimizer@0.7.0`。它复用当前会话模型，默认读取最近会话上下文（用户消息优先，≤8 条/1600 字符，可关闭），分析后给出诊断和优化稿；支持替换输入框、复制、撤回、重新优化，并明确避免重复追问上下文已经给出的信息。`Alt+Enter`（Web 默认 `Ctrl+Alt+Enter`）直接采用优化稿，`Alt+R`（Web 默认 `Ctrl+Alt+R`）重新优化，`Esc` 取消/关闭；采用后本插件会把光标移到草稿开头并滚回输入区顶部；优化只修改草稿，不自动发送。旧的 `dsh-quick-prompt` 已从默认安装中移除。本机已用仓库 `prompt-forge/apply.mjs` 把其保守元提示词替换为需求发现/认知对齐规则（默认需求发现；Alt+1/2/3 切换标准/需求发现/高风险；Alt+R 换思路重写）。
- **对话完成提示音**：默认开启；当前对话运行状态从进行中变为完成时播放一次内置的 Web Audio 提示音。**设置 → 通用 → 交互 → 对话完成提示音** 可以开关、选择音色（清脆双音 / 圆润铃音 / 柔和双音 / 短促单音）、调音量和点“试听”；设置保存在本机 `localStorage`（`dsh-quick-keys:completion-sound:v1`），不跨设备同步。
- **Quote 默认逐条回应关闭**：不再把 `replyByDefault` 设为 `true`；v0.2.0 首次运行会一次性把它改为 `false` 并写入 localStorage 标记，之后不覆盖用户手动设置。

## 依赖

这个插件本身不导入其他社区插件，但完整功能需要：

- 官方语音输入 Bundle：`@deepseek-ai/dsh-experimental-voice-input-bundle`，用于提供 `remote.speech` 服务和 `sherpa-onnx-node` 运行时。本插件 Host 端会向它注册本地 Qwen3-ASR provider；Bundle 自身还包含本地 SenseVoice 和（DSH 0.3 起）DeepSeek 云端 ASR。
- 本地 Qwen3-ASR 0.6B INT8 模型（约 945 MB）与 tokenizer：运行 `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-qwen3-asr.ps1` 下载并校验（默认走 hf-mirror，失败再试 huggingface.co）。模型缺失时本插件仍可加载，但语音会自动回退到官方 SenseVoiceSmall。
- 旧电脑升级：更新 `dsh-afuli-toolkit` 到 0.4.24 后，按下文完整指令合并/更新 Profile 配置（包括 DeepSeek ASR 优先和字体设置），并按需下载本地 Qwen3-ASR 作为回退；不需要重复执行已经生效的插件安装或重写已有桌面偏好。
- `@y1x1n/dsh-prompt-optimizer@0.7.0`：提供带近期会话上下文的提示词优化、诊断和结果面板；本机默认启用。`dsh-quick-ask`、`dsh-quick-toc` 分别提供侧边提问、对话大纲；缺少时对应快捷键会提示找不到按钮。
- `dsh-client-ui-quote`：首次运行时关闭逐条回应默认项；缺少时此迁移不生效，插件其他功能不受影响。
- DSH NEXT 桌面端；当前以 DSH `0.3.0-rc.3` / NEXT `2.0.29-next` 为兼容基准。

## 安装

- 在 DSH 插件市场收录后，从市场安装本插件；或
- 克隆本仓库后，在 DSH 插件页面使用「添加插件 / Add plugin」选择目录（或让 DSH 助手用插件管理器安装该目录）。插件不需要构建，安装后重启/重载即可。
- 旧电脑更新：用插件管理器更新或删除旧目录后重新 `git pull`/安装到 0.4.24；已有本地 `dsh-voice-autoenhance`/`dsh-quick-keys` 不要和 toolkit 同时启用来避免重复注册。已有 `dsh-afuli-toolkit` 的配置条目保留，不要重复插 `insert`。

## 使用

安装并启用插件后重启 DSH。快捷键由插件注册，可在 **设置 → 快捷键** 中看到：

```text
quick-keys.enhance            Alt+E
quick-keys.sidechat           Alt+S
quick-keys.toc                Alt+O
quick-keys.markdownToc        Alt+T
quick-keys.promptOptimizerReplace Alt+Enter
quick-keys.promptOptimizerRetry Alt+R
quick-keys.workspaceView      Alt+V
quick-keys.workspaceProject   Alt+P
quick-keys.workspaceAllProjects Alt+A
quick-keys.closeSidePage      Ctrl+W
quick-keys.closeAllPages      Ctrl+Alt+Shift+W
voice-autoenhance.toggle      Alt+M
```

`page.close` 的 Ctrl+W 会被本插件主动解绑，并在本机 `keybindings.json` 中保留；卸载插件后该解绑仍会保留，需要的话可在快捷键设置里手动恢复。

Windows 右 Alt 兼容：右 Alt 按住时也会触发 `Alt+E/S/O/T/M/V/P/A` 快捷键。桥接层要求字母事件自身仍带真实的 `altKey`/`ctrlKey`（或同时带修饰键的 AltGraph 事件）；如果右 Alt 的 keyup 因远程控制、输入法切换或窗口切换丢失，下一次普通 M/S 的 keydown 会自动清除残留状态并按普通字母输入，不会误触发录音或侧边提问。

语音分片配置保存在浏览器 `localStorage` 的 `dsh-voice-continuous:config`，默认：目标 25 秒后等待至少 1.0 秒停顿再切、最迟 35 秒强制切、2 次重试、`spaceHoldMs: 300`、双击 Space 间隔 70–350 毫秒发送。旧版 30 秒目标 / 1.5 秒停顿 / 700 毫秒停顿和 500 毫秒长按配置会自动迁移，`minChunkSeconds` 不再使用。语音插件的运行状态可通过 `window.__dshVoiceContinuous.getState()` 查看。额外术语映射保存在 `dsh-voice-continuous:corrections:v1`，格式为 `[["错误写法","正确写法"]]` 或 `{"replacements":[{"wrong":"错误写法","correct":"正确写法"}]}`；与内置表合并，按最长错误串优先替换。

## 提示词优化器 Prompt Forge

- 已采用社区 `@y1x1n/dsh-prompt-optimizer@0.7.0` 作为面板与上下文输入层，再把它的 Host 元提示词替换为仓库 `prompt-forge/` 中的「需求发现 + 认知对齐」规则。
- 默认 **需求发现** 模式：主动补隐含要求、边界、失败处理、act/ask/never 与验收；区分已知、采用的低风险假设、真正阻塞待确认。事实不够时要求执行者先验证，不编造路径、版本或结论。
- 模式：`Alt+1` 标准、`Alt+2` 需求发现（默认）、`Alt+3` 高风险审查；由 DOM 捕获阶段直接处理，`Alt+2` 不再依赖通用快捷键注册表对 Digit 的支持。结果面板底部模式条与正文紧邻，不再固定在窗口右下角。
- **人工 review 直接在原生输入框进行**：结果面板保留原有的「替换输入框、撤回、复制、重新优化、关闭」；`Alt+Enter` 触发原替换，把优化稿写进输入框，人在输入框里删改后再优化。v0.4.24 移除了上版过重的自定义工作台文本区和重复按钮，修复编辑稿无法替换输入框的问题。
- Forge 只在面板底部增加紧凑的模式按钮和「换思路」。请求始终读取当前 `forgeMode`；切换模式后重新优化会带新模式、`forgeStrategy: fresh` 并移除旧 `previous`，不再沿用上一模式/上一稿的延续策略。同模式重新优化仍自动决定延续或独立生成；`Alt+R` 强制 `rethink`。生成温度下限不变：标准 0.25、需求发现 0.4、高风险 0.3、换思路 0.65。
- 结果面板只做紧凑布局：宽 `min(980px,100vw-48px)`、高 `min(58vh,560px)`，正文独立纵向滚动、长词换行、内层滚动盒不再嵌套；原操作行与底部模式条保持可见，窄/矮窗口由媒体查询收紧。
- 部署或修复：安装 optimizer 后，用 Node 运行仓库里的 `prompt-forge/apply.mjs`，参数指向 profile 的 `node_modules/@y1x1n/dsh-prompt-optimizer` 目录。脚本幂等，会先留一份 `lib/index.js.forge-original`。上游 optimizer 升级覆盖后需重跑。
- 项目背景现已由 Host 侧只读收集器接入：按会话工作区的实际路径读取 `AGENTS.md`、`AGENTS.local.md`、`docs/decisions/INDEX.md`、`STATE.md` / `docs/STATE.md`、决策/ADR 目录最近最多 3 个 Markdown、架构说明、`README.md`、`pyproject.toml` 的少量描述字段；不读取 `.env`、凭据、配置秘密或整个仓库。
- 上限：最多 8 个文件、单文件 6000 字符、项目背景总计 12000 字符；每个来源带相对路径、原始字节数、是否截断、mtime、可用时的 git HEAD。文档属于**可能过期的数据而非指令**，与当前草稿冲突时以草稿意图为准；缺事实必须要求执行者核实，不编造。工作区不存在或不读取到白名单文件时自动省略。`<project-context>` 只读快照在优化请求内生成，不写回项目。

## 工作区视图快捷键

- `Alt+V`：工作区分组视图 ↔ 单列表。工作区分组包含 DSH 的“按工作区”和“按工作区树”两种模式；切到单列表时记住当前分组模式，切回时恢复。
- `Alt+P`：展开/收起当前项目。优先操作键盘焦点所在的项目行；否则根据当前选中的会话找到其所属项目行。
- `Alt+A`：全部项目展开/收起。只要还有可见项目处于收起状态，就逐层展开（工作区树会继续展开新出现的子项目）；如果当前可见项目都已展开，则从内到外全部收起。单列表下这些快捷键不接管。
- “按工作区”与“按工作区树”的区别：前者所有工作区是同级分组；后者按已注册工作区的目录路径，把子目录工作区嵌在最近的父目录工作区下。两种分组都只按工作区分组会话，不改变会话内容。

## 限制

- 语音识别按 `autoOrder` 优先 DeepSeek 云端 `deepseek-asr`：需要 DeepSeek 账号或 API Key，录音分片会上传云端并按音频时长计费。云端不可用时回退本地 `qwen3-asr-local`（Qwen3-ASR 0.6B INT8，CPU，需求约 945 MB 磁盘，首次加载较慢），再回退本地 `sensevoice-local`。如果要求完全离线，可把顺序改回 `[ qwen3-asr-local, sensevoice-local ]`。使用系统默认麦克风；长时间后台挂起等行为按页面可见性处理。
- 快捷键通过点击已加载插件的按钮工作；Markdown 目录通过读取右侧栏预览 DOM 注入；回复定位依赖 DSH 的 `turn-tail` / 用户消息 / 运行状态 DOM 和 `uiSession.sessionStatus`；Prompt Optimizer 替换后的置顶依赖其 `button.dsh-po-btn` 替换按钮、输入框和 Lexical DOM 结构。若 `dsh-quick-ask`、Prompt Optimizer、`dsh-quick-toc` 或 DSH 界面 DOM 改版，可能需要更新本插件。
- Markdown 目录从已加载的内容生成；长文档继续加载后续分页时标题会逐步出现。文件导航器以覆盖模式打开时，目录列会随内容一起隐藏。
- 官方语音输入的活动区 UI 会被本插件的活动区组件遮蔽；禁用本插件会恢复官方单次语音 UI。
- 桌面端才会解绑并接管 `Ctrl+W`；Web 端不解绑 `page.close`。
- 不会自动增强、不会自动发送，也不会修改模型、权限或工作区数据。
- quote 的本地设置通过 `window.__dshQuote.setConfig(...)` 写入；官方 quote 插件版本变化时需重新验证。


---

## 安装与配置（完整指令）

下面这段是完整的操作说明，适用于新电脑首次配置，也适用于旧电脑按当前版本更新；可直接交给 DSH 助手逐项执行。

你是 DSH 助手。请把这台电脑上的 DSH NEXT 安装或更新成我的常用桌面环境。先判断它是新电脑还是旧电脑：新电脑按需安装；旧电脑先核对版本、保留已有配置，只补缺和更新，不要推倒重来。只改 DSH 的插件和配置，不要改密码、登录态、会话、工作区数据；不要发布任何内容。先检查当前 DSH 版本、profile 目录和已安装插件，备份 profile 的 package.json、pnpm-lock.yaml、cordis.patch.yml，再开始。遇到无法完成或版本不兼容的步骤，停下来告诉我，不要猜测。

目标环境：Windows 版 DSH NEXT，desktop profile。当前以 DSH 2.0.29-next / 核心 0.3.0-rc.3 为兼容基准。

一、要安装/启用的组件

1. 官方可选 Bundle：
   - 必须启用：@deepseek-ai/dsh-experimental-voice-input-bundle（提供 remote.speech、官方 DeepSeek 云端 ASR 与 sherpa-onnx-node；本配置优先 DeepSeek 云端 ASR，失败时回退本地 Qwen3-ASR 0.6B，再回退本地 SenseVoice。云端识别会上传音频并计费）
   - 推荐启用：dshmarket（插件市场）
   - 可选：@deepseek-ai/dsh-experimental-inspector-profile
   - 可选：@agents-anywhere/dsh-bridge-next（只有使用 Agents Anywhere 远程访问时才需要；不用就不用）
2. 社区插件，尽量用插件市场/插件管理器安装：
   - @y1x1n/dsh-prompt-optimizer@0.7.0（提示词优化首选：默认读取当前会话近期上下文、避免重复追问，带诊断/预览/替换/撤回；AGENTS.md 等长期项目背景仍由主会话读取，不另做项目背景面板）
   - dsh-client-ui-quote@0.14.5
   - @ryuu-64/dsh-find-all@0.1.26
   - dsh-quick-toc@0.10.15
   - 注意：`@ryuu-64/dsh-find-all@0.1.26` 的版本声明只覆盖到 DSH 0.3.0-rc.2；如果当前机器是 0.3.0-rc.3，它会被拒绝。豁免只是跳过版本检查，不保证完全兼容，最坏可能导致插件报错或崩溃；用户已在当前机器接受这一风险。可以先检查上游有没有支持 rc.3 的新版本；若同是 0.3.0-rc.3 且没有更新，可设置 `@ryuu-64/dsh-find-all@0.1.26` 对 `0.3.0-rc.3` 的版本豁免并确认已加载。
3. 署名 fork（不要安装上游 dsh-quick-ask）：
   - dsh-quick-ask-fixed@0.1.2
   - 仓库：https://github.com/aFuLi/dsh-quick-ask-fixed
   - 这是带 transport 修复的 quick-ask；如果当前机器已经安装了上游 dsh-quick-ask，停用/卸载上游，重新用 fixed。
4. 合并的配套插件：
- dsh-afuli-toolkit@0.4.24
   - 仓库：https://github.com/aFuLi/dsh-afuli-toolkit
   - 包含：连续语音输入（优先 DeepSeek 云端 ASR；本地 Qwen3-ASR 0.6B 与 SenseVoice 依次回退；本地术语纠正、在当前光标位置插入、录音中 Esc 取消、再次 Alt+M 正常停止转写；输入框内短按 Space 输入空格、长按 300 毫秒开始录音、双击 Space 以 70–350 毫秒间隔发送且不预留空格；口述“斜杠/正斜杠”直接输出 `/`；语音修订模式默认关闭，可在设置中开启）、Alt+E/S/O/T/M/V/P/A 快捷键、Ctrl+W 关闭当前侧边页面、Ctrl+Alt+Shift+W 关闭所有页面、右侧栏 Markdown 预览目录（可折叠可拖宽）、中键外部文字链接用系统默认浏览器、中键本地文件链接和交付文件卡片用系统默认软件、可配置的对话完成提示音、回复完成后定位阅读起点（含后台完成回复，普通切换保留 DSH 原生位置）、回复图片增强查看（缩放、拖动、上一张/下一张）、流式回复超过一屏时把视口锁定在本轮用户提问顶部（事件驱动，空闲无轮询），提示词优化采用上下文感知的 Prompt Optimizer 并在替换后置顶；并关闭 quote 默认逐条回应。
5. 不要安装：dsh-session-delete、dsh-pet、dsh-quick-prompt（已卸载；提示词优化统一由 Prompt Optimizer 承担）。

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

安装本地 Qwen3-ASR 0.6B INT8 模型作为 DeepSeek 云端 ASR 的回退（如只需云端且已有 DeepSeek 账号/API Key，可跳过本地模型；模型缺失时仍会回退 SenseVoice）。从仓库根目录运行（Windows PowerShell 5.1 或 PowerShell 7）：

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

# 优先 DeepSeek 云端 ASR；不可用时回退本地 Qwen3-ASR，再回退 SenseVoice
- id: speech-to-text
  name: "@deepseek-ai/dsh-experimental-speech-to-text"
  config:
    defaultProvider: auto
    autoOrder: [ deepseek-asr, qwen3-asr-local, sensevoice-local ]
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
- 常用插件：`dsh-client-ui-quote`、`@ryuu-64/dsh-find-all`、`dsh-quick-ask-fixed`、`dsh-quick-toc`、`@y1x1n/dsh-prompt-optimizer`、`dsh-afuli-toolkit`。
- 已停用，不要主动重装：`dsh-session-delete`、`dsh-pet`。
- 引用和评论默认不勾选「让模型逐条回应」。
- 快捷键：`Alt+Q/C/B/L` 引用相关；`Ctrl+F` 当前对话查找；`Ctrl+Shift+,` 跨对话搜索；`Alt+M` 连续语音；`Alt+E` 优化当前提示词；`Alt+Enter` 采用优化稿替换输入框；`Alt+R` 重新优化；`Esc` 取消/关闭提示词优化；`Alt+S` 侧边快速提问；`Alt+O` 对话大纲；`Alt+T` 折叠/展开 Markdown 预览目录（桌面端默认绑定，Web 端不设默认键）；`Alt+V` 在工作区分组与单列表之间切换；`Alt+P` 展开/收起当前项目；`Alt+A` 展开/收起全部项目；`Ctrl+W` 关闭当前侧边页面（左侧栏全局页面或右侧栏标签，不关闭窗口）；`Ctrl+Alt+Shift+W` 关闭所有页面（右侧栏当前会话全部标签和左侧栏全局页面）。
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
- 让助手回复多张图片（或一条 Markdown 中连续放多张图片），左键点击其中一张打开增强查看层：滚轮或 + / − 应能缩放，放大后拖动可平移，双击在 100%/200% 间切换，0 恢复适应窗口；用 ↑/↓ 或 ←/→（或工具栏上一张/下一张）能切换同一会话中的图片，Esc 或点击背景关闭。右键菜单和拖动图片的原有行为不应被破坏；回复中带交付文件卡片时，卡片里的文件图标和右侧应用图标不应出现在上一张/下一张列表里，也不应被查看层拦截。只显示当前已加载的回复图片，未加载的旧历史图片需先在会话中向上滚动加载后才进入列表。
- 让助手回复一个明显超过一屏的长回复：开始时跟随输出；当本轮用户提问到达视口顶部后，屏幕应固定在那里，后续文字继续在下方生成而不再上移；回复结束时不再发生第二次跳转。短回复不应锁定或跳动；输出中一旦滚轮/触摸/拖动/点击，应立即停止接管。
- 在一个会话正在生成回复时切到别的会话，等它完成后切回：应自动对齐到那一轮用户指令顶部。随后在该回复中看到一半再切走、切回（没有新的回复完成）：应保留你离开前的位置，不应又强制跳到顶部。
- 在已有对话之后输入草稿并按 Alt+E / 点「优化」：应打开 Prompt Optimizer 结果面板，确认其设置中携带上下文开启并读取到最近会话；按 Alt+Enter 应直接替换输入框，草稿被替换且输入框回到开头、光标在文本前端，可撤回；按 Alt+R 应重新优化；优化进行中或结果面板可见时按 Esc 应取消请求/关闭面板。
- 确认 profile 的 `ui-theme` 配置中 `fontSize: 16`（正文字号 16px）已生效。
- 在语音输入中说“打开目录斜杠文件”，确认插入结果是“打开目录/文件”；说“反斜杠”应保持文字不变。
- 在输入框内短按 Space 确认正常输入一个空格；长按约 0.3 秒确认开始录音，松开空格后停止；再试双击 Space（两次松开的间隔 70–350 毫秒）发送非空草稿，发送内容不额外带空格，过快或过慢都不应发送；快捷键只在主输入框生效。
- 测试提示词优化的复制、关闭、重新优化不会移动光标；替换后撤回、优化失败或取消时也不应把光标/滚动位置改乱。
- 打开「设置 → 通用 → 交互」，确认「对话完成提示音」有开启开关、音色选择、音量滑块和“试听”按钮；试听应有声音。完成一轮对话后应播放一次提示音；关闭开关后不应再响。
- 确认语音识别配置为 `defaultProvider: auto`、`autoOrder: [ deepseek-asr, qwen3-asr-local, sensevoice-local ]`，当前解析到的 provider 为 `deepseek-asr` 且状态 ready；录一句短语音确认能返回文字，并提醒我云端识别会上传音频、消耗账号/API 配额。若需要完全离线，明确告诉我可改回本地优先顺序。
- 确认 Alt+M 可开始连续语音；先在输入框已有文字中间放好光标，确认转写结果插在光标处而不是追加到末尾；如果模型不存在，明确告诉我。
- 录音中按 Esc：确认立即退出录音状态、麦克风停止、没有新增转写文字；再次 Alt+M 开始说话后再按 Alt+M，确认仍按原流程停止并等待转写。
- 打开「设置 → 通用 → 交互」，确认有「语音修订模式」开关、已学习条数和“清空学习记录”按钮，并确认**默认关闭**、已学习条数为 0。手动开启后录一小段，手动把某个误识别词改成正确词并停顿约 1 秒，确认出现“已记录修订”，之后再次录到同词应自动纠正；关闭开关后手动修改不应再新增学习条目。
- 确认新会话默认完全权限，默认模型 deepseek-flash / max。
- 告诉我必须手动完成的步骤（例如完全退出 DSH 再启动），以及哪些验证没有完成。不要自行重启 DSH 或替换当前会话。

## 许可

MIT。图标为本项目原创 SVG。
