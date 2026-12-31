# dsh-afuli-toolkit

一个 DSH NEXT 桌面端工具插件：把连续语音输入（优先 DeepSeek 云端 ASR，失败时按顺序回退本地 Qwen3-ASR 0.6B 与 SenseVoiceSmall）、简单快捷键、工作区视图快捷键、回复图片查看、提示词优化集成、`Ctrl+W` 关闭侧边页面、`Ctrl+Alt+Shift+W` 关闭所有页面、右侧栏 Markdown 预览目录、侧边快速提问（Quick Ask）等合在一个包里，并关闭 Quote 的默认逐条回应。

它由两个本地插件 `dsh-voice-autoenhance`（连续语音）和 `dsh-quick-keys`（快捷键桥接、侧边页面关闭、Markdown 目录与 quote 默认项迁移）合并而来；v0.4.34 起，原独立仓库/独立包 `dsh-quick-ask-fixed` 的 Quick Ask 也并入本工具包。**本仓库是这些功能唯一的维护入口，不再分多仓库维护，也不需要另行安装 Quick Ask。**


## 合并后的安装与旧版本清理（v0.4.34 起）

- **唯一维护仓库是 `aFuLi/dsh-afuli-toolkit`。** `dsh-quick-ask-fixed` 已归档，不再是并行的维护仓库；它的 Quick Ask 源码、样式和许可证已迁入本仓库的 `quick-ask/`，并由根目录 `build.mjs` 内嵌到工具包单一的 `client.js`。旧仓库的 `v0.1.2` release 只作历史保留，不应再安装或继续更新。
- **新电脑**：只安装 `dsh-afuli-toolkit@0.4.37`（另按「依赖」安装官方语音 Bundle、`@y1x1n/dsh-prompt-optimizer@0.7.0` 等仍属外部的组件）。**不要安装**独立的 `dsh-quick-ask-fixed`、`dsh-quick-ask`、`dsh-quick-keys` 或 `dsh-voice-autoenhance`；Quick Ask、连续语音、快捷键和回复图片查看都已在 toolkit 内。
- **已装旧版本的电脑，先清理再升级**：
  1. 先按完整指令备份 profile 的 `package.json`、`pnpm-lock.yaml`、`cordis.patch.yml`。
  2. 在 DSH 的插件管理器 /「插件」界面中，停用并移除下面这些已被合并的独立旧包（任意旧版本都适用；当前仓库对应的最后独立版本分别是 Quick Ask 0.1.2 / 0.1.1、quick-keys 0.32.4、voice-autoenhance 0.4.10）：
     - `dsh-quick-ask-fixed`
     - `dsh-quick-ask`（上游 0.1.1；即使曾手工覆盖成 transport 修复版，也属于应移除的独立旧包）
     - `dsh-quick-keys`（此前单独安装的本地插件）
     - `dsh-voice-autoenhance`（此前单独安装的本地插件）
     - 若列表里还有更早的 `dsh-quick-prompt`，也一并停用/移除（旧的优化入口，已由 Prompt Optimizer + 仓库 Prompt Forge 补丁取代）
  3. 再安装或**原地更新** `dsh-afuli-toolkit` 到 `0.4.37`。同名的旧 toolkit 应升级/替换，不要同时保留两个目录来源；也不要再额外装一遍 quick-ask。若曾手工把上述旧包写入 `cordis.patch.yml` 的 `insert` 行，移除对应的旧行，只保留一份 toolkit；通过插件管理器安装时不要自行再插 toolkit 的重复行。
  4. **不要移除 `@y1x1n/dsh-prompt-optimizer@0.7.0`。** 它不是已并入 toolkit 的旧优化插件，仍是 Prompt Forge 必需的基础插件；如果版本较旧，更新到 `0.7.0` 后按 Prompt Forge 节重新运行 `prompt-forge/apply.mjs`。`dsh-client-ui-quote`、`@ryuu-64/dsh-find-all`、`dsh-quick-toc` 也仍是外部社区插件，不属于本次合并。
  5. 重载/重启 DSH，在「插件」中确认只剩一份 `dsh-afuli-toolkit`，且独立的 quick-ask、quick-keys、voice-autoenhance 旧项不再启用；再按「六、验证并报告」检查 `Alt+S`、`Alt+M`、图片查看和 Prompt Forge。
- **为什么必须清理**：toolkit 现在自带 Quick Ask 客户端，快捷键、语音和图片查看也都与独立 quick-keys / voice-autoenhance 使用同一套 DOM、事件和监听器；继续保留独立包会造成重复注册、快捷键争抢或界面重复。Quick Ask 内置有挂载保护，但不能把它当作保留旧独立包的替代方案。

### 旧配置覆盖与升级迁移（不会自动清掉）

1. 升级前把当前 README 的原说明、profile 的 `package.json` / `pnpm-lock.yaml` / `cordis.patch.yml` / `compatibility.json`、`keybindings.json`、桌面偏好文件和 optimizer 的 `lib/index.js` / `lib/client.js` 放入上方备份目录；旧独立插件目录也先复制备份。上面的 `node .\prompt-forge\apply.mjs` 备份规则同样适用。
2. 旧版 `localStorage` 是“有值就覆盖代码默认”，不会因升级插件或更换 toolkit 自动回到默认。要让旧电脑与本机完全一致：
   - `dsh-quick-keys:completion-sound:v1`：设为本机值 `{"enabled":true,"sound":"chime","volume":100}`；只装新版不改设置会得到代码默认音量60。
   - `dsh-quick-keys:markdown-toc:prefs:v1`：设为 `{"width":171,"collapsed":true}`，或在 Markdown 预览中拖到171px并折叠；默认200px/展开。
   - `quick-keys.promptForge.mode`：设为 `discovery`，或在浮窗模式条点「需求发现」（`Alt+2` 若被系统热键占用，鼠标点击同样有效）；旧的 `standard`/`audit`/`rethink` 会继续保持。`quick-keys.workspace.lastGroupedView: workspace-tree` 只是“切回分组视图”的记忆，愿意的话也写回。
   - `dsh-voice-continuous:config`：逐字段对照上面列出的本机完整 JSON；旧值不会被统一重写（仅代码明确支持的旧版本字段会自动迁移）。`dsh-voice-continuous:corrections:v1`：用下面收录的42条实际词表替换/合并并先备份；只装新版本不会自动获得这42条。
   - `dsh-client-ui-quote:v1:config`：逐项对齐上面列出的8个值；若旧机是不同设置，在当前 Quote 设置中恢复回默认（`minChars:1 / maxQuoteChars:4000 / replyByDefault:false / attribution:true / highlight:true / keepHighlight:false / sideChatBackend:native / language:auto`），或备份后移除该键让其回到默认。
   - `dsh-quick-toc.dock.v2` 设 `left`，`dsh-quick-toc.panelY.v1` 若要复现本机位置可设 `2.6666717529296875`；其它 `dsh-quick-toc.*` 覆盖项如存在且不想保留，需在插件设置界面恢复默认或在备份后清除对应键。`dsh-quick-toc.readPos.v1` 是个人阅读记忆，不要求复制。
   - DSH Desktop 的 `keybindings.json` 用户覆盖会保留：确保 `settings.open` 为 `Ctrl+Alt+Shift+S`，并让 `page.close` 保持 toolkit 自动解绑后的 `null`；不要把旧覆盖或整份 keybindings 盲目复制回来。
3. `.dsh\desktop-preferences.json` 按字段合并；`.dsh\desktop-preferences-extra.json` 与本机对齐为 `{"appIcon":"classic","hostStartupTimeout":120,"topbarRestart":true,"experienceProgram":false}`；`desktop-theme.json` 写 `{"desktop":"system"}`；`desktop-locale.json` 保持 `{"desktop":"zh"}`。不要复制 `desktop-window-state.json` 或两个 `desktop-next.*.patch.json`。
4. `@ryuu-64/dsh-find-all@0.1.26` 的豁免只保留当前必需的 `"@ryuu-64/dsh-find-all@0.1.26": ["0.3.0-rc.3"]`；旧的 `compatibility.json` 条目不要整份复制。
5. 浏览器中的账号、市场同步、WebDAV、会话、草稿、阅读历史和会话 ID 等数据不属于可移植配置，**不复制、不清空、不纳入本 README 的迁移范围**；账号/API 凭据也不要写入 README 或从另一台机器复制，应该在本机重新登录。

### Prompt Forge 补丁应用步骤（optimizer 先保持禁用）

1. 在插件管理器中安装 `@y1x1n/dsh-prompt-optimizer@0.7.0`，但**先保持禁用**；确认版本和实际目录，不要在准备补丁时重装 optimizer 覆盖 `lib`。`prompt-forge/apply.mjs` 只修改该包的文件，不会替用户改变插件启用状态。
2. **先做备份目录。** 建议每次执行单独建立 `C:\Users\<用户名>\.dsh\backups\dsh-afuli-toolkit\<YYYYMMDD-HHmmss>\`，并把 profile 的 `package.json`、`pnpm-lock.yaml`、`cordis.patch.yml`，以及 optimizer 的 `lib\index.js`、`lib\client.js` 复制进去（更稳妥可保存整个 optimizer 目录）。这就是下文回滚时使用的「备份目录」。`apply.mjs` 自身还会在当前 optimizer 的 `lib` 下保留 `index.js.forge-original`、`client.js.forge-original` 两个兜底副本（首次需要时生成，之后不覆盖），它们不能替代备份目录里的 profile 文件和整个目录备份。
3. 用 Node 运行仓库里的补丁脚本，参数是**已安装 optimizer 的包目录**，不是 toolkit 目录：
   ```powershell
   node <toolkit仓库>\prompt-forge\apply.mjs <profile目录>\node_modules\@y1x1n\dsh-prompt-optimizer
   ```
   例如 profile 目录应类似 `C:\Users\<用户名>\.dsh\profiles\desktop`，请以实际 profile 为准。成功时退出码应为 0，输出依次包含 `Prompt Forge core applied`、`Prompt Forge project-context applied`、`Prompt Forge ready in ...`，以及客户端各阶段 `... client applied` / `... UI applied` 等并最终 `Prompt Forge idea-selected result Replace button restored`。
4. 成功后也不要自动启用。先向用户报告脚本结果、改动文件、备份目录和优化器仍禁用的状态，**得到用户明确确认后再在插件管理器启用 optimizer 并重载/重启**；随后验证 `Alt+E` 能打开 Prompt Forge、四模式可用。`0.4.35` 起脚本在新装的未打补丁 optimizer 0.7.0 上已完整跑通。

### 已知失败情形与处理

- **失败输出**：旧脚本会先打印 `Prompt Forge core applied`，随后以退出码 1 报：
  `Patch target not found: import { buildForgeSystemPrompt, normalizeForgeRequest, forgeTemperature } from "./forge-prompt.js"; ...`。
- **原因（0.4.35 已修复）**：core 阶段把原始导入改成了包含 `buildForgeReviewSystemPrompt` 的四函数导入；旧版 project-context 阶段却仍查找未包含审核函数的三函数导入串，所以在未打补丁的 optimizer 上必然匹配失败。`0.4.35` 只把 project-context 的匹配串同步为四函数导入；没有改补丁语义或无关模块。
- **失败后的残留状态**：`lib/forge-prompt.js`、`lib/forge-project-context.js` 已从 toolkit 复制到 optimizer；`lib/index.js.forge-original` 已生成；`lib/index.js` 尚未写回，仍与备份/`.forge-original` 哈希一致；`lib/client.js` 完全未打补丁（此时通常还没有 `client.js.forge-original`）；脚本不修改插件管理器状态，因此先前禁用的 optimizer 仍保持禁用，toolkit 自身的启用状态也不应因补丁失败而自动改变。
- **保持禁用，勿急着启用**：看到上述错误时不要启用 optimizer，也不要手工删改一半的 patch 来试图“先跑起来”；保留备份目录与 `.forge-original`。
- **可重跑**：升级 toolkit 到 `0.4.35` 或取得修复后的 `apply.mjs` 后，用相同命令重跑即可。不需要删除已复制的 `forge-*.js`、已有的 `index.js.forge-original` 或已生成的备份；修复后的脚本会从仍等于原版的 `lib/index.js` 重新应用，随后才写回 Host 并继续给 `lib/client.js` 打补丁。脚本对已成功打过补丁的目录再次执行也保持幂等。若再次出现 `Patch target not found` 或其他 client 错误，立即停止，保持 optimizer 禁用并按下述回滚，不要把“退出码 0”以外的状态报告为成功。
- **回滚方式（备份目录）**：先确认 optimizer 保持禁用。把备份目录中原始的 optimizer `lib/index.js`、`lib/client.js` 复制回原目录（也可以用脚本生成的对应 `.forge-original` 兜底）；若原本没有这两个新文件，删除本次添加的 `lib/forge-prompt.js`、`lib/forge-project-context.js`；再从备份目录恢复 profile 的 `package.json`、`pnpm-lock.yaml`、`cordis.patch.yml`（若曾改动）。更稳妥时直接用备份目录里的整个 optimizer 副本替换。重载/重启后 optimizer 应仍禁用；**只有在用户再次确认后**才重新启用或尝试下一次修复。若脚本是在成功写完 Host 后、client 阶段才异常，目录会处于“Host 已改、客户端未完整”的中间态，必须按此备份回滚后再重试，不能直接启用。

> **其他电脑更新提示词（直接复制）：**
>
> 你是 DSH 助手。请把这台电脑上的 DSH NEXT 安装或更新成我的常用桌面环境，使用仓库 https://github.com/aFuLi/dsh-afuli-toolkit 的最新版本；先阅读仓库 README 的「安装与配置（完整指令）」，按它检查、备份并执行。旧电脑保留用户数据与已有偏好，只补缺和更新；但必须先按 README 停用/移除已被合并的独立旧包（Quick Ask、quick-keys、voice-autoenhance 等），再安装或更新 toolkit，避免冲突或重复安装；遇到不兼容或无法完成时停下来告诉我，不要猜测，也不要发布任何内容。完成后按 README 的验证清单检查，并报告结果和未验证项。
>
> 新电脑从零配置完整系统；旧电脑先核对当前版本、备份 profile，清理已被 toolkit 合并的独立旧包，再只补齐和更新缺少的配置。所有具体版本、Profile 配置、模型、桌面偏好、AGENTS.md、验证步骤和注意事项都集中在本 README，不再维护第二份提示词文件。

## 功能

- **连续语音输入**：`Alt+M` 或输入框麦克风图标开始/停止。**v0.4.1 起还支持在输入框内长按 Space 说话**：按住达到 `spaceHoldMs`（v0.4.2 起默认 300 毫秒，可调 250–1500）开始录音，松开空格停止；短按 Space 仍正常输入一个空格，长按等待期间不插入空格，系统重复的 Space 被拦截，录制中失去窗口焦点会自动停止，且失焦提前停录后仍会继续吞掉按住的 Space 自动重复直到松开，避免突然连续输入空格；只在主输入框聚焦时生效。**v0.4.3 起试用双击 Space 发送（v0.4.5 调整范围）**：第一次松开到第二次松开的间隔在 70–350 毫秒之间、草稿非空且输入法不在组词时，双击直接发送当前消息；第一下短按的空格会暂存约 380 毫秒，若随即命中双击发送条件则不写入空格、直接发送草稿；若超时、未满足发送条件或两次之间夹杂其他按键/鼠标点击，则把暂存空格补写为普通空格。使用官方语音输入 Bundle 提供的 `remote.speech`；默认录到约 25 秒后，在连续至少 1.0 秒的自然停顿处切分并转写（最迟 35 秒强制收尾），结果插入当前光标位置（不再追加到末尾），不自动发送、不自动增强。录音中按 **Esc** 会取消当前录音并中止后续转写（未改动的已写入片段会撤回）；录音中再次按 **Alt+M** 或停止按钮仍是正常停止并转写。**语音修订模式默认关闭**（可在 **设置 → 通用 → 交互 → 语音修订模式** 手动开启）：开启后正常录音结束时手动修改本次转写，停顿约 1 秒就会把改动记成纠正词条；设置里可查看已学习条数或清空学习记录。升级到本版本会关闭旧的默认配置并清空此前自动学习词条，内置术语表不受影响。v0.4.10 起，语音转写写入后还会校正残留的非折叠 DOM 选区，避免人工修改刚输入文本时首次输入出现覆盖式替换。**v0.4.37 修复麦克风按钮（开始与停止）在 mousedown 时抢走编辑器焦点的问题：与 DSH 自带工具栏按钮一致地保留 composer/Lexical 焦点，避免点击按钮录入时 DSH 跳过 DOM 选区更新，导致之后双击英文词纠正拼写时连后面的标点和文字一起被覆盖。** **v0.4.11（toolkit 0.4.36）起，用户问题弹窗的自定义回答文本框也提供麦克风入口**：仅匹配 DSH `data-question-key` 问题卡片内的 `textarea`，复用同一套录音、分片队列、`remote.speech.transcribe` 和术语纠正；不写入主输入框、不自动提交，也不替换已有文字或有选区时的选中文本（插入到选区末端）。识别中、成功、失败、权限被拒绝、未找到设备、语音服务未就绪与浏览器不支持都会在该回答框旁显示状态；失败后按钮可再次点击重试。依赖浏览器提供 `navigator.mediaDevices.getUserMedia` 和 Web Audio（`AudioContext`），以及官方语音 Bundle 的 `remote.speech`；不支持时按钮禁用并提示改用文字输入。
- **口述符号（v0.4.8 起，直接模式）**：目前只注册斜杠。转写文本插入前会把“斜杠”“正斜杠”替换为 `/`；未注册的“反斜杠”保持原文。直接替换也会影响正常讨论符号名称的句子，例如“斜杠这个符号”可能变成“/这个符号”。
- **本地 Qwen3-ASR 0.6B（v0.3.0 起）**：Host 端通过官方 `speechToText.register()` 注册本地 provider `qwen3-asr-local`（显示名 `Qwen3-ASR 0.6B (INT8, CPU)`），使用官方语音 Bundle 自带的 `sherpa-onnx-node` 运行时。模型约 945 MB，需用仓库的 `scripts/install-qwen3-asr.ps1` 下载到 `C:\Users\<用户名>\.dsh\speech-to-text\qwen3-asr-0.6b\models\sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25`，不随插件包分发。本机 CPU 短样本实测约 0.20–0.44 实时因子，约为 SenseVoiceSmall 的 1/6–1/12 速度；模型缺失或插件禁用时自动回退官方 SenseVoiceSmall。v0.4.0 把 Qwen3 解码预算设为 `maxTotalLen: 1024`、`maxNewTokens: 512`，避免暂停收尾后的长分片被截断；本机实测 32.9 秒样本完整识别约 12.8 秒（RTF≈0.39），49.35 秒样本约 28.5 秒（RTF≈0.58）。
  - **当前识别顺序**：`defaultProvider: auto`、`autoOrder: [ deepseek-asr, qwen3-asr-local, sensevoice-local ]`。优先用 DeepSeek 官方云端 ASR（`/v1/tools/asr`，使用 DeepSeek 账号或 API Key，音频会上传云端并按音频时长计费，当前刊例价 0.78 元/小时、限时 5 折 0.39 元/小时）；云端不可用或额度不足时回退本地 Qwen3-ASR，再回退本地 SenseVoiceSmall。若更重视完全离线，可在 Profile 配置中把 autoOrder 改回 `[ qwen3-asr-local, sensevoice-local ]`。
  - **本地术语纠正**：每片转写结果进入输入框前，先用内置的通用高置信映射纠正误识别（如 `MCPA → MCP`、`MCC → MLCC`、`智人体 → 智能体`、`数据管系 → 数据管道`、`findall → find-all`）。不调用额外模型，不增加费用；有歧义的实验/实业/事业、主动/被动等不自动替换。个人补充词表保存在本机 `localStorage` 的 `dsh-voice-continuous:corrections:v1`，不随包公开。
- **桌面端快捷键**：
  - `Alt+E`：唯一执行入口；按当前所选 Prompt Forge 模式处理输入框当前草稿并打开结果浮窗（输入框原来的「优化」按钮等价）
  - 连按两下左 `Alt`（40–400ms）：v0.4.32 起取代原来的 `Alt+Enter`；把浮窗里当前可编辑的优化稿（包含人工修改）替换进输入框，并聚焦输入框、光标落在文本末尾。只识别左 Alt 的两次干净按键，中间用 Alt 做组合键或鼠标点击会取消；右 Alt 不触发。
  - `Alt+1/2/3/4`：切换 标准优化 / 需求发现 / 风险控制 / 换思路；已有结果时切换模式会自动按原文重新优化一次
  - `Esc`：沿用 Prompt Optimizer 自带行为——优化中取消请求，否则关闭结果面板；`Alt+R` 已取消，不再执行重新优化；`Alt+Enter` 也已取消。
  - `Alt+S`：打开/收起 Quick Ask 的侧边快速提问（v0.4.34 起客户端已内嵌在 toolkit；不再需要独立 `dsh-quick-ask` / `dsh-quick-ask-fixed`）
  - `Alt+O`：打开/收起 `dsh-quick-toc` 的对话大纲；目录展开时，用鼠标点击目录面板外的对话区会自动收起
  - `Alt+T`：折叠/展开右侧 Markdown 预览目录（桌面端默认绑定；Web 端不设默认键）
  - `Alt+M`：开始/停止连续语音
  - `Alt+V`：左侧工作区视图在“按工作区 / 按工作区树”和“单列表”之间切换（只在工作区浏览器可见时生效）
  - `Alt+P`：展开/收起当前会话所在项目（若键盘焦点在项目行上则操作该行）
  - `Alt+A`：全部项目展开/收起（单列表和按工作区、按工作区树都适用；树模式逐层展开）
  - Web 端前三个快捷工具仍使用原来的 `Ctrl+Alt+E/S/U`，语音使用 `Ctrl+Alt+M`；`Alt+T` 只在桌面端设默认绑定，Web 端不设默认键。三个工作区快捷键 `Alt+V/P/A` 目前也只有桌面端默认绑定，Web 端没有默认绑定，需要时请在快捷键设置中自行指定。
- **`Ctrl+W` 关闭侧边页面**：先在当前设备把 DSH 默认的 `page.close`（Ctrl+W）解绑，再把本插件的关闭命令绑定到 `Ctrl+W`。按下时优先关闭左侧栏打开的设置、插件市场等全局页面；否则关闭右侧栏当前标签；没有可关闭页面时不关闭窗口。
- **`Ctrl+Alt+Shift+W` 关闭所有页面**：关闭右侧栏当前会话的全部内容标签并收起侧栏（保留“开始”引导页），同时退出左侧栏打开的全局页面，回到当前对话；不会关闭窗口或删除对话。旧版 `Ctrl+Alt+W` 会与微信的全局快捷键冲突，v0.3.2 起改为 `Ctrl+Alt+Shift+W`；升级后会自动替换旧绑定。
- **Markdown 预览目录**：在右侧栏预览 Markdown 时，内容区左侧出现 VS Code 风格目录列，按标题级别缩进；点击标题直接设置滚动位置，即时跳转、不做平滑滚动。目录列右上角 `‹` 或 `Alt+T` 可收起；收起后只占 18px 宽、无竖向文字，只在顶部保留一个淡色 `›` 可展开。拖动右边缘可调整宽度（120–420px，键盘聚焦后可用左右方向键调整），折叠和宽度会记住；下级缩进为 8px，字体 11px，标题单行省略不换行。文档分页加载或切换文件后目录自动更新。**本机当前持久化值为 `dsh-quick-keys:markdown-toc:prefs:v1 = {"width":171,"collapsed":true}`；代码默认是宽度200、展开。** 全新安装后请实际把目录拖到171px并折叠，旧电脑若已有不同值需在界面调整或重置该键；它只是可选的界面偏好，不改变 Markdown 目录功能。
- **中键打开外部文字链接**：在输出内容里用鼠标中键点击 `http(s)` 文字链接，会阻止 Chromium 的中键自动滚动，并通过 `window.open(..., '_blank', 'noopener,noreferrer')` 的既有路径交给系统默认浏览器（桌面端由 Electron 主进程处理）。左键仍按“链接打开方式”设置，非链接区域的中键自动滚动不受影响。
- **中键打开本地文件链接和交付卡片**：在输出内容里用鼠标中键点击本地 Markdown 文件链接、文件按钮，或交付文件卡片（图片、Word、Excel、PDF 等，副标题显示「在侧边栏预览」的卡片），会阻止中键自动滚动，并用 `remote.desktopFiles.open({ path })` 交给操作系统默认软件；相对路径会按当前会话解析。左键仍然在侧边栏预览，失败时会提示。卡片右侧的原生打开/应用菜单保持原样。
- **对话大纲自动收起（v0.4.32 起）**：`dsh-quick-toc` 的对话大纲展开后，鼠标点击面板外的对话区其他位置会自动收起；点击目录内部、目录菜单/悬浮卡片或幕布握持处不会误收起。停靠面板与全宽幕布都支持。**本机记住的 dsh-quick-toc 偏好**：`dsh-quick-toc.dock.v2 = left`（默认），`dsh-quick-toc.panelY.v1 = 2.6666717529296875`（拖拽后的位置，非默认）；其它 `panelW/panelH/levels/density/accent/glass/glassStrength/sheetHeight/zoom/sheetZoom/handle/fuzzy/hover/lang/remember/autoLoad/debug` 未在 localStorage 存覆盖值，采用插件默认。`dsh-quick-toc.readPos.v1` 是逐会话阅读位置，不属于需要复制的功能配置。
- **回复图片增强查看（v0.4.11 起，v0.4.12 修正；已包含在仓库工具包 v0.4.11 以后所有版本）**：左键点击回复里的真正图片按钮会打开增强查看层，支持滚轮或按钮缩放（25%–800%）、拖动平移、双击 100%/200%、适应窗口，以及同一会话内上一张/下一张（工具栏或 ↑↓←→）。`Esc` 或点击空白背景关闭；右键菜单与原生拖动保持不变。交付文件卡片及其应用图标/动作按钮、工具行里的图标不会被当作图片收录或拦截。图库只包含当前已渲染在会话 DOM 中的图片；未加载的历史图片需先向上滚动加载。
- **提问锚定 / 流式回复锁定用户提问顶部（v0.4.15 起，v0.4.17 修正）**：会话开始生成后先正常跟随输出；当本轮用户提问即将被顶出视口顶部时，立即将它对齐到对话区顶部并锁定。后续文字继续在下方生成，屏幕不再自动上移，回复结束时不再额外跳转。新回复开始时会等待本轮新的用户消息行出现，不会在第二轮误锁上一轮提问位置。如果点进一个后台已经开始回复的会话，本轮不触发提问锚定，也不在完成时补跳，交给 DSH 原生跟随/滚动。短回复不足一屏不锁定；用户一旦滚轮、触摸、拖动或点击就取消锁定。观察基于运行状态、DOM 变化和尺寸/滚动事件，只在实际生成时每帧最多检查一次，不使用轮询定时器。切走期间后台完成的回复在切回时仍对齐该轮提问顶部一次；普通切回保留 DSH 原生阅读位置。**v0.4.29 修复**：插件在回复过程中热重载/页面初始化时不再把当前会话误标为 native-only；即使错过流式监听，完成时仍走原有稳定等待与兜底对齐，回复完成后回到本轮提问顶部。主动从其他会话点进一个已在回复的会话仍按 native-only 处理。
- **上下文感知的提示词优化（v0.4.15 起，采用社区插件）**：使用 `@y1x1n/dsh-prompt-optimizer@0.7.0` 的结果面板/最近会话上下文输入层，再由仓库 `prompt-forge/` 扩展为四模式、可编辑优化稿、浮窗、原文备份与按需审核。默认读取最近会话（用户消息优先，≤8 条/1600 字符，可关闭），并结合只读项目背景；旧的 `dsh-quick-prompt` 已移除。`Alt+E` / 输入框「优化」只在点击时调用模型；连按两下左 Alt 替换编辑后的优化稿，`Alt+R` 与 `Alt+Enter` 均已取消，`Esc` 取消/关闭。优化不会自动发送；详细交互见下方「提示词优化器 Prompt Forge」。
- **对话完成提示音**：默认开启；当前对话运行状态从进行中变为完成时播放一次内置的 Web Audio 提示音。**设置 → 通用 → 交互 → 对话完成提示音** 可以开关、选择音色（清脆双音 / 圆润铃音 / 柔和双音 / 短促单音）、调音量和点“试听”；设置保存在本机 `localStorage`（`dsh-quick-keys:completion-sound:v1`），不跨设备同步。 **本机实际保存值为 `{"enabled":true,"sound":"chime","volume":100}`（开启、清脆双音、音量100）；代码默认音量是60，所以全新安装后必须把音量调到100，旧电脑若以前改过音量也要核对。**
- **Quote 默认逐条回应关闭与其它参数**：不再把 `replyByDefault` 设为 `true`；v0.2.0 首次运行会一次性把它改为 `false` 并写入 localStorage 标记，之后不覆盖用户手动设置。本机实际持久化的 `dsh-client-ui-quote:v1:config` 为 `minChars:1`、`maxQuoteChars:4000`、`replyByDefault:false`、`attribution:true`、`highlight:true`、`keepHighlight:false`、`sideChatBackend:"native"`、`language:"auto"`，均等于当前版本默认值。全新安装默认即可一致；旧机若改过这些值，升级不会自动重置，应在 Quote 设置中逐项恢复或在备份后清理该配置键。

## 依赖

这个插件本身不导入其他社区插件，但完整功能需要：

- 官方语音输入 Bundle：`@deepseek-ai/dsh-experimental-voice-input-bundle`，用于提供 `remote.speech` 服务和 `sherpa-onnx-node` 运行时。本插件 Host 端会向它注册本地 Qwen3-ASR provider；Bundle 自身还包含本地 SenseVoice 和（DSH 0.3 起）DeepSeek 云端 ASR。
- 本地 Qwen3-ASR 0.6B INT8 模型（约 945 MB）与 tokenizer：运行 `powershell -NoProfile -ExecutionPolicy Bypass -File scripts\install-qwen3-asr.ps1` 下载并校验（默认走 hf-mirror，失败再试 huggingface.co）。模型缺失时本插件仍可加载，但语音会自动回退到官方 SenseVoiceSmall。
- 旧电脑升级：按上方「合并后的安装与旧版本清理」先移除被合并的独立旧包，再更新 `dsh-afuli-toolkit` 到 0.4.37，并按下文完整指令合并/更新 Profile 配置（包括 DeepSeek ASR 优先和字体设置），按需下载本地 Qwen3-ASR 作为回退；不需要重写已有桌面偏好。
- `@y1x1n/dsh-prompt-optimizer@0.7.0`：仍是独立且必需的基础插件，提供结果面板与近期会话上下文输入层；安装后按下方 Prompt Forge 节运行 `prompt-forge/apply.mjs` 启用四模式、可编辑优化稿、浮窗、原文备份和按需审核。**不要因为合并而卸载它。** `dsh-quick-toc` 仍是外部对话大纲插件；Quick Ask、连续语音、快捷键和图片查看已内置在 toolkit，不再单独依赖 `dsh-quick-ask`。 `dsh-schedule-secretary` 是本机单独安装的可选个人工具，不属于 toolkit，也不影响其余功能；本机通过本地 `link:` 接入个人维护目录，本 README 不记录个人绝对路径，新电脑请自行取得该工具或跳过。
- `dsh-client-ui-quote`：首次运行时关闭逐条回应默认项；缺少时此迁移不生效，插件其他功能不受影响。
- **`@ryuu-64/dsh-find-all@0.1.26` 的兼容豁免**：本机在 DSH 0.3.0-rc.3 上实际带着 `compatibility.json` 条目 `"@ryuu-64/dsh-find-all@0.1.26": ["0.3.0-rc.3"]`；旧版本条目不需复制。新电脑若安装时因版本声明被拒绝，在插件管理器提供兼容性豁免的界面添加这一条并重载（或先备份原文件，只合并这一条）；否则 `Ctrl+F` / 全局查找插件不会加载。
- DSH NEXT 桌面端；当前以 DSH `0.3.0-rc.3` / NEXT `2.0.29-next` 为兼容基准。

## 安装

- 在 DSH 插件市场收录后，从市场安装本插件；或
- 克隆本仓库后，在 DSH 插件页面使用「添加插件 / Add plugin」选择目录（或让 DSH 助手用插件管理器安装该目录）。插件不需要构建，安装后重启/重载即可。
- 旧电脑更新：先在插件管理器中停用/移除独立的 `dsh-quick-ask-fixed`、`dsh-quick-ask`、`dsh-voice-autoenhance`、`dsh-quick-keys` 旧包，再升级或重新 `git pull`/安装 `dsh-afuli-toolkit` 到 0.4.37；不要和 toolkit 同时启用这些旧包，否则会重复注册。已有的单个 `dsh-afuli-toolkit` 配置条目保留，不要重复插 `insert`。

## 使用

安装并启用插件后重启 DSH。快捷键由插件注册，可在 **设置 → 快捷键** 中看到（替换输入框的“连按两下左 Alt”是插件手势，不是 DSH 单条快捷键，因此不在下表）：

```text
quick-keys.enhance            Alt+E
quick-keys.sidechat           Alt+S
quick-keys.toc                Alt+O
quick-keys.markdownToc        Alt+T
quick-keys.forgeModeStandard   Alt+1
quick-keys.forgeModeDiscovery  Alt+2
quick-keys.forgeModeAudit      Alt+3
quick-keys.forgeModeRethink    Alt+4
quick-keys.workspaceView      Alt+V
quick-keys.workspaceProject   Alt+P
quick-keys.workspaceAllProjects Alt+A
quick-keys.closeSidePage      Ctrl+W
quick-keys.closeAllPages      Ctrl+Alt+Shift+W
voice-autoenhance.toggle      Alt+M
```

`page.close` 的 Ctrl+W 会被本插件主动解绑，并在本机 `keybindings.json` 中保留；卸载插件后该解绑仍会保留，需要的话可在快捷键设置里手动恢复。设置页里 `quick-keys.enhance` 的显示名是「增强当前提示词」，它实际指向当前的 Prompt Forge 优化入口。

**本机另有一项手工改键**：把 DSH 的 `settings.open` 设为 `Ctrl+Alt+Shift+S`（`KeyS` + `control,alt,shift`），避免占用本插件使用的 `Alt+S`。它不在 toolkit 的自动注册代码里；全新安装须在「设置 → 快捷键 → 打开设置」重新指定，升级已有 profile 时保留这项用户改键，不能只恢复默认。`keybindings.json` 还记录 `page.close:null`、`quick-keys.closeSidePage`（`KeyW` + `primary`）和 `quick-keys.closeAllPages`（`KeyW` + `primary,alt,shift`）；Windows 的 `primary` 即 Ctrl。

Windows 右 Alt 兼容：右 Alt 按住时也会触发 `Alt+E/S/O/T/M/V/P/A` 快捷键。桥接层要求字母事件自身仍带真实的 `altKey`/`ctrlKey`（或同时带修饰键的 AltGraph 事件）；如果右 Alt 的 keyup 因远程控制、输入法切换或窗口切换丢失，下一次普通 M/S 的 keydown 会自动清除残留状态并按普通字母输入，不会误触发录音或侧边提问。

语音分片配置保存在浏览器 `localStorage` 的 `dsh-voice-continuous:config`。本机实际完整值为 `{"chunkSeconds":25,"maxChunkSeconds":35,"silenceMs":1000,"silenceThreshold":0.01,"maxRetries":2,"language":"auto","revisionMode":false,"spaceHoldMs":300,"spaceHoldVersion":2,"chunkCapVersion":2,"segmentationVersion":3}`；即目标 25 秒后等待至少 1.0 秒停顿再切、静音阈值 `0.01`、最迟 35 秒强制切、2 次重试、录音语言 `auto`、修订模式关闭、长按 300ms、双击 Space 间隔 70–350 毫秒发送（后三个版本字段是迁移标记，不是用户参数）。旧机已有不同配置时安装不会清掉，须在设置/调试接口改为这些值或备份后清理配置键；旧版每块秒数等值会按代码迁移规则迁移。旧版 30 秒目标 / 1.5 秒停顿 / 700 毫秒停顿和 500 毫秒长按配置会自动迁移，`minChunkSeconds` 不再使用。

**本机自定义语音纠正词表（42 条，按用户明确授权明文收录）**：以下就是浏览器 `localStorage` 键 `dsh-voice-continuous:corrections:v1` 的实际值。它独立于内置术语表，也不会因重装/升级被清空或覆盖。新电脑要获得相同纠正行为，需在目标 profile 的 DSH origin 下写入这个键（先备份原值）；旧电脑应先导出原词表再合并/替换。此清单包含个人/公司专名，仅因你明确确认才写入本仓库 README，请勿另发到公开场合。

```json
[
  {"wrong": "胡海佳", "correct": "胡凯佳"},
  {"wrong": "A一通", "correct": "叶益聪"},
  {"wrong": "振华星云", "correct": "振华新云"},
  {"wrong": "工益新材", "correct": "国银新材"},
  {"wrong": "工音信台", "correct": "国银新材"},
  {"wrong": "mate pilot", "correct": "MatPilot"},
  {"wrong": "Mate pilot", "correct": "MatPilot"},
  {"wrong": "MCPA", "correct": "MCP"},
  {"wrong": "MCC", "correct": "MLCC"},
  {"wrong": "储能电机质陶瓷", "correct": "储能介质陶瓷"},
  {"wrong": "不能电介质陶瓷", "correct": "储能介质陶瓷"},
  {"wrong": "微波级陶瓷", "correct": "微波介质陶瓷"},
  {"wrong": "MCC 精细粉体", "correct": "MLCC 精细粉体"},
  {"wrong": "宽金带半导体", "correct": "宽禁带半导体"},
  {"wrong": "宽进来半导体", "correct": "宽禁带半导体"},
  {"wrong": "界灭热管理", "correct": "界面热管理"},
  {"wrong": "辐射智能涂料", "correct": "辐射制冷涂料"},
  {"wrong": "物能仓储", "correct": "物流仓储"},
  {"wrong": "自主事业平台", "correct": "自主实验平台"},
  {"wrong": "自实平台", "correct": "自主实验平台"},
  {"wrong": "智人体", "correct": "智能体"},
  {"wrong": "多智人体系统", "correct": "多智能体系统"},
  {"wrong": "多智人体框架", "correct": "多智能体框架"},
  {"wrong": "数据管系", "correct": "数据管道"},
  {"wrong": "狩猎句化", "correct": "收敛规划"},
  {"wrong": "可验任性", "correct": "技术可验证性"},
  {"wrong": "持续付会", "correct": "持续付费"},
  {"wrong": "DC哈尼斯", "correct": "DSH"},
  {"wrong": "dhoney", "correct": "DSH"},
  {"wrong": "特别栏", "correct": "侧边栏"},
  {"wrong": "MG文档", "correct": "Markdown 文档"},
  {"wrong": "快捷界", "correct": "快捷键"},
  {"wrong": "findall", "correct": "find-all"},
  {"wrong": "烦盗尔", "correct": "find-all"},
  {"wrong": "pick talk", "correct": "quick-toc"},
  {"wrong": "two kit", "correct": "toolkit"},
  {"wrong": "geit", "correct": "GitHub"},
  {"wrong": "fo号壳", "correct": "fork"},
  {"wrong": "fok", "correct": "fork"},
  {"wrong": "contrl", "correct": "Ctrl"},
  {"wrong": "conttrol", "correct": "Ctrl"},
  {"wrong": "cttrol", "correct": "Ctrl"}
]
```
语音插件的运行状态可通过 `window.__dshVoiceContinuous.getState()` 查看。额外术语映射保存在 `dsh-voice-continuous:corrections:v1`，格式为 `[["错误写法","正确写法"]]` 或 `{"replacements":[{"wrong":"错误写法","correct":"正确写法"}]}`；与内置表合并，按最长错误串优先替换。

## 提示词优化器 Prompt Forge

- 在社区 `@y1x1n/dsh-prompt-optimizer@0.7.0` 之上，用仓库 `prompt-forge/` 替换 Host 元提示词，并给客户端补上可编辑优化稿、浮窗布局、模式条、原文备份和按需审核。元提示词可编辑修改，修改后重跑 `apply.mjs` 即可。
- **唯一执行入口**是 `Alt+E` 或输入框原来的「优化」按钮，读取当前输入框草稿和当前所选模式。结果面板原来的「重新优化」入口已隐藏，旧的 `Alt+R` 快捷键及重试命令已取消。
- **四种模式**由 `Alt+1/2/3/4` 或浮窗底部模式条切换：`Alt+1` 标准优化（简洁整理）；`Alt+2` 需求发现（补充优化，只挑最多 3 个关键缺口）；`Alt+3` 风险控制（最多 3 项主要风险和红线）；`Alt+4` 换思路（只给 2–3 条方向）。快捷键在 DOM 捕获阶段处理，数字键同时兼容 `code`、`key` 和 `keyCode`。 **默认模式是 `discovery`（需求发现）**，在本次核对基线上本机保存值也是 `discovery`；该值会随用户切换，保存在 `quick-keys.promptForge.mode`。旧机或本次排查后若保存了其它模式，不会自动改回，需在浮窗模式条点击「需求发现」（若 `Alt+2` 被系统热键占用也可用鼠标切换）。`quick-keys.workspace.lastGroupedView = workspace-tree` 是 Alt+V 切回分组视图时使用的上次选择，属交互记忆状态。
- **所有模式共享最终长度纪律**：总输出目标 ≤ 原稿约 1.15 倍，原稿极短时总量 ≤ 约 400 字符；非标准模式的差异是关注点、结构和取舍，不是写得更长。删除重复原意、背景复述、示例、长报告和空模板小节，但不得删除用户明确要求、关键约束或验收。生成温度下限：标准 0.25、需求发现 0.4、风险控制 0.3、换思路 0.65（用户更高配置优先）。
- **四个模式的优化稿都渲染 Markdown（v0.4.32 起）**：标准优化、需求发现、风险控制的结果默认通过 DSH 的 Markdown 渲染显示（标题、粗体、列表、表格、行内代码等），换思路卡片和按需审核摘要也使用同一 Markdown 渲染。浮窗里的「编辑 Markdown 原文」可切换到受控文本框修改，改完点「完成编辑并预览」回到渲染视图；`复制`、`替换输入框` 和连按两下左 `Alt` 都使用当前编辑后的文本。替换后聚焦真实输入框、光标位于文本最末并滚动到底部，首次继续输入应正常插入（v0.4.30 修正了手动 DOM Range 与 Lexical 选区不同步造成的类似覆盖模式问题）。
- **原文备份与恢复**：替换时保存最初输入框草稿；重新优化、切换模式自动重跑及再次替换都会保留最早 backup（如果输入框仍是上次替换的优化稿）。点击「撤回」恢复原文；未点击替换时输入框始终保持原文。备份在面板打开期间持续有效。v0.4.34 修复：旧结果仍处于已替换状态时，经换思路选出的新优化稿会重新显示「替换输入框」，同时保留恢复最初原文的「撤回」。
- **切换模式自动重跑**：已有完成的结果且未加载时，切换模式会自动以新模式 `fresh` 重新优化一次；若输入框当前仍是已应用的优化稿，则使用最初备份的原文，否则使用当前输入框草稿，并移除旧 `previous`。没有结果、模式未变或正在加载时不会重复触发。点击「按此思路优化」也使用同一原文来源和所选方向 `forgeIdea`，以最近一次非换思路模式生成，生成后的优化稿可正常编辑、复制、替换和撤回。
- **换思路只列方向**：结果区不显示完整优化稿，`替换输入框` 禁用；2–3 条思路以独立卡片显示并按 Markdown 渲染。每条有「按此思路优化」按钮，选中后才生成优化稿；生成的优化稿回到普通模式的结果界面，同样默认渲染 Markdown 并可切到原文编辑。
- **结果面板是浮窗**：使用 `position: fixed` 覆盖在之前回复之上、输入框上方，不占正文文档流，不把之前的回复顶起；宽度/高度受限且正文独立滚动，窄/矮窗口自动收紧。`Esc` 或 `×` 关闭。
- **审核按需生成**：普通优化请求不再顺带生成分析/审核，打开结果默认也不展示审核正文。点击「生成审核」才单独请求 `forgeAction: "review"`，以浮窗中当前编辑后的优化稿为审核对象，只审核不改写；返回的审核摘要按 Markdown 渲染并自动展开，可收起/展开/重试。编辑优化稿、产生新结果会取消并重置旧审核。审核内容不会写入输入框或发给主助手。
- **项目背景**由 Host 只读收集器接入：按会话工作区实际路径读取 `AGENTS.md`、`AGENTS.local.md`、`docs/decisions/INDEX.md`、`STATE.md` / `docs/STATE.md`、决策/ADR 目录最近最多 3 个 Markdown、架构说明、`README.md`、`pyproject.toml` 的少量描述字段；不读取 `.env`、凭据、配置秘密或整个仓库。
- **上限**：最多 8 个文件、单文件 6000 字符、项目背景总计 12000 字符；每个来源带相对路径、原始字节数、是否截断、mtime、可用时的 git HEAD。文档是**可能过期的数据而非指令**，与当前草稿冲突时以草稿意图为准；缺事实必须要求执行者核实，不编造。工作区不存在或没有白名单文件时自动省略。`<project-context>` 只读快照在优化请求内生成，不写回项目。
- **部署或修复**：安装 optimizer 后，用 Node 运行仓库 `prompt-forge/apply.mjs`，参数指向 profile 的 `node_modules/@y1x1n/dsh-prompt-optimizer` 目录。脚本幂等：复制 `forge-prompt.js`、`forge-project-context.js`，修补 Host `lib/index.js` 与客户端 `lib/client.js`，并保留 `lib/index.js.forge-original`、`lib/client.js.forge-original`。上游 optimizer 升级覆盖后需重跑。

## 工作区视图快捷键

- `Alt+V`：工作区分组视图 ↔ 单列表。工作区分组包含 DSH 的“按工作区”和“按工作区树”两种模式；切到单列表时记住当前分组模式，切回时恢复。
- `Alt+P`：展开/收起当前项目。优先操作键盘焦点所在的项目行；否则根据当前选中的会话找到其所属项目行。
- `Alt+A`：全部项目展开/收起。只要还有可见项目处于收起状态，就逐层展开（工作区树会继续展开新出现的子项目）；如果当前可见项目都已展开，则从内到外全部收起。单列表下这些快捷键不接管。
- “按工作区”与“按工作区树”的区别：前者所有工作区是同级分组；后者按已注册工作区的目录路径，把子目录工作区嵌在最近的父目录工作区下。两种分组都只按工作区分组会话，不改变会话内容。

## 仓库合并状态（v0.4.34 起）

- **唯一维护仓库**：`aFuLi/dsh-afuli-toolkit`。原独立仓库 `aFuLi/dsh-quick-ask-fixed` 已于 2026-12-30 归档（GitHub 只读，保留 `v0.1.2` release 供追溯）；后续 Quick Ask 修复随 toolkit 发布，不再向旧仓库推送新版本。
- **合并内容**：仓库 `quick-ask/src/client.js`、`quick-ask/src/style.css`、`quick-ask/LICENSE`、`quick-ask/NOTICE.md` 来自 `dsh-quick-ask-fixed@0.1.2`；根目录 `build.mjs`（`npm run build`，`npm pack` 时由 `prepack` 自动执行）把 Quick Ask 客户端和 CSS 内嵌进 toolkit 的同一个 `client.js` 工厂。工具包仍在 `apply(ctx)` 中一并装载连续语音、快捷键和 Quick Ask，只有一次 `__ModuleLoader__.load`，不需要独立 Quick Ask 插件行或包。当前 `0.4.37` 的 `client.js` 已加入用户问题弹窗的语音入口，大小为 275012 字节（SHA-256 `26991446561684812799EB0EDDA60A33C8D6EF0EB6EC96AD7849BE456D955FAF`）；Quick Ask 仍由 `quick-ask/src` 内嵌并由 `build.mjs` 刷新。
- **图片查看等原有功能**：`setupImageViewer` 自 `v0.4.11` 起就在 toolkit，当前 0.4.37 构建仍注册 `ctx.effect(() => setupImageViewer(), 'quick-keys: reply image viewer')`；连续语音 0.4.11（含问题弹窗语音入口）、quick-keys 0.32.4、Prompt Forge 补丁和图片查看均保留，不因合并改变。
- **Quick Ask 上游未采纳 fork**：2026-12-30 核对，上游 `Volta-ln/dsh-quick-ask` 的 `main` 仍为 2026-09-13 的 `fd0bbe4671574d875d42af6f7dacbedd66ce45b8`，`package.json` 仍是 `dsh-quick-ask@0.1.1`，`src/client.js` 仍用 `fetch("/api/..."` 与 `location.origin`，不含 `__DSH_TRANSPORT__`、`streamBaseUrl` 或 `createWebSocket`；没有 tag、release、PR 或 issue，npm 最新仍为 0.1.1。因此 transport 修复随 toolkit 内置保留，不需要也不应再单独安装上游或 fork。
- **旧安装处理**：旧电脑可能仍装着独立 `dsh-quick-ask-fixed`、上游 `dsh-quick-ask`（部分机器曾手工覆盖 `lib/client.js`）、`dsh-quick-keys` 或 `dsh-voice-autoenhance`。请按上方「合并后的安装与旧版本清理」在插件管理器中移除/停用它们后再升级 toolkit；不要只做原地覆盖而留下两个插件入口。`@y1x1n/dsh-prompt-optimizer@0.7.0`、`dsh-quick-toc`、`dsh-client-ui-quote`、`@ryuu-64/dsh-find-all` 仍为外部依赖，不能按旧包清理。

## 限制

- 语音识别按 `autoOrder` 优先 DeepSeek 云端 `deepseek-asr`：需要 DeepSeek 账号或 API Key，录音分片会上传云端并按音频时长计费。云端不可用时回退本地 `qwen3-asr-local`（Qwen3-ASR 0.6B INT8，CPU，需求约 945 MB 磁盘，首次加载较慢），再回退本地 `sensevoice-local`。如果要求完全离线，可把顺序改回 `[ qwen3-asr-local, sensevoice-local ]`。使用系统默认麦克风；长时间后台挂起等行为按页面可见性处理。
- 快捷键通过点击已加载插件的按钮工作；Markdown 目录通过读取右侧栏预览 DOM 注入；回复定位依赖 DSH 的 `turn-tail` / 用户消息 / 运行状态 DOM 和 `uiSession.sessionStatus`；Prompt Optimizer 替换后的聚焦、末尾光标与原文备份依赖其 `button.dsh-po-btn`、输入框 `inputActions.setDraft` 和 Lexical DOM 结构；Prompt Forge 的补丁绑定 optimizer 0.7.x，DSH 或上游 optimizer 升级后需重跑补丁并验证。Quick Ask 侧栏 DOM 已属于 toolkit 自身的 `quick-ask/src/`，其 RPC/WebSocket 仍依赖 DSH 的 `__DSH_TRANSPORT__`、`/api` 与 session API；若 Prompt Optimizer、`dsh-quick-toc` 或 DSH 界面 DOM/transport API 改版，可能需要更新本插件。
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
   - @y1x1n/dsh-prompt-optimizer@0.7.0（基础插件，提供结果面板和近期会话上下文；安装后按 Prompt Forge 节运行 `prompt-forge/apply.mjs`，启用四模式、浮窗、可编辑、原文备份、按需审核与只读项目背景）
   - dsh-client-ui-quote@0.14.5
   - @ryuu-64/dsh-find-all@0.1.26
   - dsh-quick-toc@0.10.15
   - 注意：`@ryuu-64/dsh-find-all@0.1.26` 的版本声明只覆盖到 DSH 0.3.0-rc.2；如果当前机器是 0.3.0-rc.3，它会被拒绝。豁免只是跳过版本检查，不保证完全兼容，最坏可能导致插件报错或崩溃；用户已在当前机器接受这一风险。可以先检查上游有没有支持 rc.3 的新版本；若同是 0.3.0-rc.3 且没有更新，可设置 `@ryuu-64/dsh-find-all@0.1.26` 对 `0.3.0-rc.3` 的版本豁免并确认已加载。
3. 合并后的唯一工具包（Quick Ask 已内嵌，不再另装 fork）：
   - dsh-afuli-toolkit@0.4.37
   - 仓库：https://github.com/aFuLi/dsh-afuli-toolkit
   - 包含：连续语音输入（优先 DeepSeek 云端 ASR；本地 Qwen3-ASR 0.6B 与 SenseVoice 依次回退；本地术语纠正、在当前光标位置插入、录音中 Esc 取消、再次 Alt+M 正常停止转写；输入框内短按 Space 输入空格、长按约 300 毫秒开始录音、失焦提前停录后锁存 Space 抑制直到松开、双击 Space 以 70–350 毫秒间隔发送且不预留空格；口述“斜杠/正斜杠”直接输出 `/`；语音修订模式默认关闭；语音插入后同步折叠残留 DOM 选区避免首次输入覆盖）、Alt+E/S/O/T/M/V/P/A 快捷键、Prompt Forge 四模式（Alt+1/2/3/4）浮窗优化、可编辑优化稿、原文备份与撤回、切换模式自动基于原文重跑、换思路仅列方向并可选用生成、审核按钮按需生成 Markdown 审核、只读项目背景、Ctrl+W 关闭当前侧边页面、Ctrl+Alt+Shift+W 关闭所有页面、右侧栏 Markdown 预览目录、中键外部/本地文件链接与交付文件卡片打开、可配置的对话完成提示音、提问锚定（流式锁定与完成兜底，主动切入运行中会话走原生）、回复图片增强查看、**内嵌 Quick Ask 侧边快速提问（原 dsh-quick-ask-fixed）**；并关闭 quote 默认逐条回应。
4. **旧电脑先移除被合并的独立旧包**：在插件管理器 /「插件」界面停用并移除 `dsh-quick-ask-fixed`（0.1.2 及旧版）、`dsh-quick-ask`（上游 0.1.1 或手工覆盖版）、`dsh-quick-keys`、`dsh-voice-autoenhance`；如仍有 `dsh-quick-prompt` 也移除。不要移除 `@y1x1n/dsh-prompt-optimizer@0.7.0`（仍是必需的外部基础插件）。新电脑不要安装这些旧包。
5. 不要安装：dsh-session-delete、dsh-pet、dsh-quick-prompt；也不要再安装独立 `dsh-quick-ask-fixed` 或 `dsh-quick-ask`（Quick Ask 已内嵌）。提示词优化统一由 Prompt Optimizer + 仓库 Prompt Forge 补丁承担。

安装本工具包时，优先用插件管理器直接安装仓库/本地目录；如果插件管理器不支持 GitHub 地址，就克隆或下载后作为本地插件安装（只克隆 toolkit 一个仓库）：

```powershell
git clone https://github.com/aFuLi/dsh-afuli-toolkit.git
```

没有 git 时下载：
https://github.com/aFuLi/dsh-afuli-toolkit/archive/refs/heads/main.zip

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

- id: computer-use-cua-driver-native
  disabled: false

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

# 右侧栏文档预览：保持不使用“新文件预览”
- id: ui-sidebar-documentpreview
  name: "@deepseek-ai/dsh-client-ui-sidebar-documentpreview"
  config:
    newFilePreview: false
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
{
  "appIcon": "classic",
  "hostStartupTimeout": 120,
  "topbarRestart": true,
  "experienceProgram": false
}

C:\Users\<用户名>\.dsh\desktop-theme.json
{ "desktop": "system" }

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
- 常用插件：`dsh-client-ui-quote`、`@ryuu-64/dsh-find-all`、`dsh-quick-toc`、`@y1x1n/dsh-prompt-optimizer`、`dsh-afuli-toolkit`。Quick Ask、连续语音、快捷键和图片查看已内嵌在 `dsh-afuli-toolkit`，不要再安装 `dsh-quick-ask-fixed`、`dsh-quick-ask`、`dsh-quick-keys` 或 `dsh-voice-autoenhance` 独立旧包。`@y1x1n/dsh-prompt-optimizer` 仍是 Prompt Forge 必需的基础插件，不能移除。
- 已停用，不要主动重装：`dsh-session-delete`、`dsh-pet`。
- 引用和评论默认不勾选「让模型逐条回应」。
- 快捷键：`Alt+Q/C/B/L` 引用相关；`Ctrl+F` 当前对话查找；`Ctrl+Shift+,` 跨对话搜索；`Alt+M` 连续语音；`Alt+E` 是唯一优化执行入口（按当前模式处理当前草稿）；连按两下左 `Alt` 把编辑后的优化稿替换进输入框（原 `Alt+Enter` 已取消）；`Alt+1/2/3/4` 切换标准/需求发现/风险控制/换思路，已有结果时会自动按原文重跑；`Esc` 取消/关闭提示词优化；`Alt+R` 已取消；`Alt+S` 侧边快速提问；`Alt+O` 对话大纲；`Alt+T` 折叠/展开 Markdown 预览目录（桌面端默认绑定，Web 端不设默认键）；`Alt+V` 在工作区分组与单列表之间切换；`Alt+P` 展开/收起当前项目；`Alt+A` 展开/收起全部项目；`Ctrl+W` 关闭当前侧边页面（左侧栏全局页面或右侧栏标签，不关闭窗口）；`Ctrl+Alt+Shift+W` 关闭所有页面（右侧栏当前会话全部标签和左侧栏全局页面）。
- 右侧栏预览 Markdown 时，左侧目录列由 toolkit 提供，可折叠成 18px 的淡色小箭头，拖动右边缘可调整宽度；点击标题直接跳转。
- 新建会话默认使用「完全权限」；默认模型为 `deepseek-flash`，`reasoningEffort` 为 `max`。
- 改 DSH 配置或插件前，先检查实际安装版本和当前 profile，必要时先备份；改完报告改了什么、验证结果和未验证项。
- 除非用户明确要求，不要为了本机已能使用的功能另做插件，也不要把本机配置或插件发布到社区。
- 不要复制、输出或发布 `.credentials.yaml`、登录态、会话、工作区数据或语音模型缓存。
```

六、验证并报告

- 检查插件版本和启用状态：`dsh-afuli-toolkit@0.4.37` 已启用；不要安装 dsh-session-delete / dsh-pet；独立 `dsh-quick-ask-fixed`、`dsh-quick-ask`、`dsh-quick-keys`、`dsh-voice-autoenhance` 都应已停用/移除，不能与合并后的 toolkit 同时启用。`@y1x1n/dsh-prompt-optimizer@0.7.0` 应保留并已应用 `prompt-forge/apply.mjs`。
- 在「设置 → 快捷键」确认：
  - Alt+M 连续语音
  - Alt+E Prompt Forge 优化（唯一执行入口）
  - Alt+1 / Alt+2 / Alt+3 / Alt+4 Prompt Forge 模式：标准优化 / 需求发现 / 风险控制 / 换思路；连按两下左 Alt 是插件手势，不出现在 DSH 快捷键列表中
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
- 用 `Alt+O` 打开对话大纲（目录）后，点击对话消息区、输入框或浮窗等其他区域，大纲应自动收起，且被点击的对话区域仍正常响应；点击目录内部条目或搜索框不应触发自动收起。全宽幕布也应同样在点击外部时收起。
- 在只启用 `dsh-afuli-toolkit@0.4.37`（不再安装独立 Quick Ask）的 profile 中刷新/重载，按 `Alt+S` 或点击右缘快速提问按钮，应能打开内嵌的 Quick Ask 面板；发送小问题应能通过 DSH runtime transport 连接并返回，关闭/再开正常。
- 在输出里用鼠标中键点一个 HTTP(S) 文字链接，确认用系统默认浏览器打开且不出现中键自动滚动；普通非链接区域的中键滚动仍应正常。
- 在输出里用鼠标中键点一个本地文件链接，或点一个交付文件卡片（图片/Word/Excel/PDF 等，如 .png/.docx/.xlsx，副标题显示「在侧边栏预览」），确认用系统默认软件打开；普通左键仍应在侧边栏预览，交付卡片右侧的应用按钮/菜单仍可正常打开。
- 让助手回复多张图片（或一条 Markdown 中连续放多张图片），左键点击其中一张打开增强查看层：滚轮或 + / − 应能缩放，放大后拖动可平移，双击在 100%/200% 间切换，0 恢复适应窗口；用 ↑/↓ 或 ←/→（或工具栏上一张/下一张）能切换同一会话中的图片，Esc 或点击背景关闭。右键菜单和拖动图片的原有行为不应被破坏；回复中带交付文件卡片时，卡片里的文件图标和右侧应用图标不应出现在上一张/下一张列表里，也不应被查看层拦截。只显示当前已加载的回复图片，未加载的旧历史图片需先在会话中向上滚动加载后才进入列表。
- 让助手回复一个明显超过一屏的长回复：开始时跟随输出；当本轮用户提问到达视口顶部后，屏幕应固定在那里，后续文字继续在下方生成而不再上移；回复结束时不再发生第二次跳转。短回复不应锁定或跳动；输出中一旦滚轮/触摸/拖动/点击，应立即停止接管。若插件在该回复进行中重载过，完成稳定后仍应能跳回本轮提问位置。
- 在一个会话正在生成回复时切到别的会话，等它完成后切回：应自动对齐到那一轮用户指令顶部。随后在该回复中看到一半再切走、切回（没有新的回复完成）：应保留你离开前的位置，不应又强制跳到顶部。
- 在已有对话之后输入草稿并按 Alt+E / 点「优化」：应打开 Prompt Forge 浮窗，正文不被顶起；默认不显示审核正文，也不额外发审核请求。点击「生成审核」后应展开并按 Markdown 渲染审核摘要；应默认显示渲染后的 Markdown，点「编辑 Markdown 原文」可修改并切回预览；编辑后应能通过「替换输入框」/ 连按两下左 Alt 真正替换进输入框，且输入框聚焦、光标在文本末尾。`Alt+Enter` 不应再触发替换。按 `Alt+R` 不应再有重新优化动作；`Esc` 取消/关闭。
- 确认 profile 的 `ui-theme` 配置中 `fontSize: 16`（正文字号 16px）已生效。
- 在语音输入中说“打开目录斜杠文件”，确认插入结果是“打开目录/文件”；说“反斜杠”应保持文字不变。
- 在输入框内短按 Space 确认正常输入一个空格；长按约 0.3 秒确认开始录音，松开空格后停止；再试双击 Space（两次松开的间隔 70–350 毫秒）发送非空草稿，发送内容不额外带空格，过快或过慢都不应发送；快捷键只在主输入框生效。语音转写写完后点击转写文本中部继续输入第一个字符时应正常插入而不是替换后面的字；优化替换后同理。
- 打开一个带自由文本框的 DSH 用户问题弹窗（含选项时是自定义答案行，无选项时是正文输入框），确认只在该弹窗文本框旁出现麦克风按钮，主输入框和其它界面无新增按钮。先保留已有文字并把光标放在中间，点麦克风并授权录音，说一句后停止：文字应插入光标处，原有文字和选区内容不被覆盖，弹窗不自动提交；录音中按钮应显示停止/状态，完成后显示成功且可再次录音。拒绝麦克风权限或模拟无设备时应显示具体错误且按钮可重试；不支持 `getUserMedia`/Web Audio 的浏览器应禁用按钮并提示改用文字输入。
- 测试提示词优化：在浮窗编辑优化稿再替换，输入框内容应与编辑稿一致；替换后编辑再撤回应恢复最初原文；重新优化或切换模式后备份仍可撤回。通过 `Alt+1/2/3/4` 或模式条切换模式时，已有结果应自动按原文重跑一次，模式条高亮和输出重点同步变化。换思路卡片应渲染 Markdown 标题/粗体而不是显示 `###`/`**`，且只给方向不显示可替换优化稿；点击「按此思路优化」后才生成优化稿；若之前的结果已经替换进输入框，选中思路生成新稿后仍应出现「替换输入框」，新稿能插入，且「撤回」仍恢复最初原文。
- 结果面板出现替换按钮后，连按两下左 Alt（间隔约 40–400ms）应替换；连按两下右 Alt 不应触发；按 Alt+E/Alt+1 等组合键或两次左 Alt 中间点击鼠标不应误触发。
- 打开「设置 → 通用 → 交互」，确认「对话完成提示音」有开启开关、音色选择、音量滑块和“试听”按钮；试听应有声音。完成一轮对话后应播放一次提示音；关闭开关后不应再响。
- 确认语音识别配置为 `defaultProvider: auto`、`autoOrder: [ deepseek-asr, qwen3-asr-local, sensevoice-local ]`，当前解析到的 provider 为 `deepseek-asr` 且状态 ready；录一句短语音确认能返回文字，并提醒我云端识别会上传音频、消耗账号/API 配额。若需要完全离线，明确告诉我可改回本地优先顺序。
- 确认 Alt+M 可开始连续语音；先在输入框已有文字中间放好光标，确认转写结果插在光标处而不是追加到末尾；如果模型不存在，明确告诉我。
- 录音中按 Esc：确认立即退出录音状态、麦克风停止、没有新增转写文字；再次 Alt+M 开始说话后再按 Alt+M，确认仍按原流程停止并等待转写。
- 打开「设置 → 通用 → 交互」，确认有「语音修订模式」开关、已学习条数和“清空学习记录”按钮，并确认**默认关闭**、已学习条数为 0。手动开启后录一小段，手动把某个误识别词改成正确词并停顿约 1 秒，确认出现“已记录修订”，之后再次录到同词应自动纠正；关闭开关后手动修改不应再新增学习条目。
- 确认新会话默认完全权限，默认模型 deepseek-flash / max。
- 告诉我必须手动完成的步骤（例如完全退出 DSH 再启动），以及哪些验证没有完成。不要自行重启 DSH 或替换当前会话。


## 本机配置一致性验收（2026-12-31）

升级或新装完成后，按以下清单逐项验证；不要求复制会话、登录态或个人记忆数据。

- **插件与依赖**：本机实际只保留 `dsh-afuli-toolkit@0.4.37` 作为承载语音/快捷键/图片查看/Quick Ask 的合包；独立的 `dsh-quick-ask@0.1.1`（含其手工修补 `lib/client.js`）、`dsh-quick-keys@0.32.4`、`dsh-voice-autoenhance@0.4.11` 应已迁移到 toolkit 并从 profile 依赖/`cordis.patch.yml` 清理；`@y1x1n/dsh-prompt-optimizer@0.7.0`（已打 Prompt Forge 补丁）、`dsh-client-ui-quote@0.14.5`、`@ryuu-64/dsh-find-all@0.1.26`、`dsh-quick-toc@0.10.15` 保留；`@ryuu-64/dsh-find-all` 的 `compatibility.json` 豁免有效。
- **DSH 配置**：`ui-chat`、`ui-theme`、`ui-settings`、`ui-settings-account`、`permission`、`agent-default-model`、`speech-to-text`、`computer-use-cua-driver-native`、`ui-sidebar-documentpreview` 与 README 列值相同；旧 `dsh-quick-keys` / `dsh-voice-autoenhance` insert 已移除。
- **快捷键**：设置 → 快捷键搜索 `Alt+2` 只显示 `quick-keys.forgeModeDiscovery`（需求发现）；Alt+1/3/4/E/S/O/T/M/V/P/A 与 Ctrl+W、Ctrl+Alt+Shift+W 同样存在。Windows 系统或其他软件若也注册了全局 `Alt+2`，操作系统会优先吞掉该键，应先在冲突软件中解除或把本命令改绑到别的组合；这不是配置文件被改。
- **插件参数**：打开设置确认提示音为开启/清脆双音/音量100，Prompt Forge 默认模式为需求发现；在浏览器开发者工具（先备份）核对 `dsh-quick-keys:completion-sound:v1`、`dsh-quick-keys:markdown-toc:prefs:v1`、`quick-keys.promptForge.mode`、`dsh-voice-continuous:config` 为本机值。语音修订模式关闭且已学习条数0；额外纠正词表与上文42条一致。
- **桌面偏好与文件**：逐字段核对上方桌面 JSON 与 `desktop-preferences.json`、`desktop-preferences-extra.json`、`desktop-theme.json`、`desktop-locale.json`；`settings.open` 的实际绑定为 `Ctrl+Alt+Shift+S`。
- **功能抽检**：Alt+M 可连续语音；主输入框语音与问题弹窗内语音可识别并写入；Alt+S 打开内嵌 Quick Ask、Alt+O 打开大纲、Alt+T 折叠目录、图片查看器和 Prompt Forge 四模式可用（`Alt+2`若被系统热键占用就用模式条点击）。不要求为验证复制账号、会话或云端设置。

## 许可

MIT。图标为本项目原创 SVG。
