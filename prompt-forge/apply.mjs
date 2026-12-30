// Apply the Prompt Forge host patch to an installed @y1x1n/dsh-prompt-optimizer 0.7.x.
// Usage: node apply.mjs <path-to-profile>/node_modules/@y1x1n/dsh-prompt-optimizer
// Idempotent. Keeps a one-time lib/index.js.forge-original backup.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const pkg = process.argv[2];
if (!pkg) {
  console.error('Usage: node apply.mjs <path-to-installed-package>');
  process.exit(2);
}
const lib = path.join(pkg, 'lib');
const index = path.join(lib, 'index.js');
if (!fs.existsSync(index)) {
  console.error('lib/index.js not found under', pkg);
  process.exit(2);
}
for (const name of ['forge-prompt.js', 'forge-project-context.js']) {
  fs.copyFileSync(path.join(here, name), path.join(lib, name));
}
let src = fs.readFileSync(index, 'utf8');
const marker = 'prompt-forge/forge-prompt.js';
const backup = index + '.forge-original';
if (!fs.existsSync(backup)) fs.copyFileSync(index, backup);
const fail = (msg) => { console.error('Patch target not found:', msg); process.exit(1); };
const replaceOnce = (oldText, newText) => {
  const at = src.indexOf(oldText);
  if (at < 0 || src.indexOf(oldText, at + 1) >= 0) fail(oldText.slice(0, 100));
  src = src.slice(0, at) + newText + src.slice(at + oldText.length);
};
if (!src.includes(marker)) {
  replaceOnce('import Schema from "@deepseek-ai/schemastery";', 'import Schema from "@deepseek-ai/schemastery";\nimport { buildForgeSystemPrompt, buildForgeReviewSystemPrompt, normalizeForgeRequest, forgeTemperature } from "./forge-prompt.js"; // prompt-forge/forge-prompt.js');
  replaceOnce('      const mode = cfg.mode === "fast" ? "fast" : "full";\n      const route = await resolveRoute', '      const mode = cfg.mode === "fast" ? "fast" : "full";\n      const forgeReq = normalizeForgeRequest(body, "discovery");\n      const forgeMode = forgeReq.forgeMode;\n      const forgeStrategy = forgeReq.strategy === "auto" ? (body.previous ? "continue" : "fresh") : forgeReq.strategy;\n      const forgeIdeaRaw = asOptionalString(body.forgeIdea);\n      const forgeIdea = forgeIdeaRaw ? forgeIdeaRaw.slice(0, 4000) : undefined;\n      const forgeReviewOnly = body.forgeAction === "review";\n      const route = await resolveRoute');
  replaceOnce('      const maxTokens = cfg.autoMaxTokens === false ? cfg.maxTokens : Math.min(32768, Math.max(cfg.maxTokens, Math.ceil(estimateTokens(text) * (mode === "fast" ? 1.5 : 2))));', '      const maxTokens = cfg.autoMaxTokens === false ? cfg.maxTokens : Math.min(32768, Math.max(cfg.maxTokens, Math.ceil(estimateTokens(text) * (forgeMode === "standard" ? 1.8 : forgeStrategy === "rethink" ? 3.4 : 3.0))));');
  replaceOnce('      const system = buildSystemPrompt(language, mode, context?.length ? "intent" : "template");', '      const system = forgeReviewOnly ? buildForgeReviewSystemPrompt(language) : buildForgeSystemPrompt(language, forgeMode, forgeStrategy, Boolean(previous), forgeIdea, false);');
  replaceOnce('              temperature: cfg.temperature ?? 0.2,', '              temperature: forgeTemperature(forgeMode, forgeStrategy, cfg.temperature),');
  console.log('Prompt Forge core applied');
}
const projectMarker = 'forge-project-context.js';
if (!src.includes(projectMarker)) {
  const importLine = 'import { buildForgeSystemPrompt, buildForgeReviewSystemPrompt, normalizeForgeRequest, forgeTemperature } from "./forge-prompt.js"; // prompt-forge/forge-prompt.js';
  replaceOnce(importLine, importLine + '\nimport { collectForgeProjectContext, formatForgeProjectContext } from "./forge-project-context.js"; // forge-project-context.js');
  const messageAnchor = '      const message = {\n        id: `prompt-optimizer-${crypto.randomUUID()}`,';
  const projectCode = `      const forgeProject = body.forgeProjectContext === false ? undefined : await collectForgeProjectContext(ctx, sessionId).catch(() => undefined);
      const forgeProjectSection = formatForgeProjectContext(forgeProject, language);
      if (forgeProject?.sources?.length) console.log("[prompt-forge] project context sources:", forgeProject.sources.map((s) => s.path).join(", "), "totalChars:", forgeProjectSection.length);
      const forgeUserText = forgeProjectSection ? forgeProjectSection + "\\n\\n" + buildUserPayload(text, language, context, previous) : buildUserPayload(text, language, context, previous);
`;
  replaceOnce(messageAnchor, projectCode + messageAnchor);
  replaceOnce('        content: [{ type: "text", text: buildUserPayload(text, language, context, previous) }],', '        content: [{ type: "text", text: forgeUserText }],');
  console.log('Prompt Forge project-context applied');
}
if (!src.includes('body.forgeIdea')) {
  replaceOnce('      const forgeStrategy = forgeReq.strategy === "auto" ? (body.previous ? "continue" : "fresh") : forgeReq.strategy;', '      const forgeStrategy = forgeReq.strategy === "auto" ? (body.previous ? "continue" : "fresh") : forgeReq.strategy;\n      const forgeIdeaRaw = asOptionalString(body.forgeIdea);\n      const forgeIdea = forgeIdeaRaw ? forgeIdeaRaw.slice(0, 4000) : undefined;');
  replaceOnce('buildForgeSystemPrompt(language, forgeMode, forgeStrategy, Boolean(previous))', 'buildForgeSystemPrompt(language, forgeMode, forgeStrategy, Boolean(previous), forgeIdea)');
  console.log('Prompt Forge selected-idea host input applied');
}
if (!src.includes('body.forgeAction')) {
  replaceOnce('import { buildForgeSystemPrompt, normalizeForgeRequest, forgeTemperature } from "./forge-prompt.js"; // prompt-forge/forge-prompt.js', 'import { buildForgeSystemPrompt, buildForgeReviewSystemPrompt, normalizeForgeRequest, forgeTemperature } from "./forge-prompt.js"; // prompt-forge/forge-prompt.js');
  replaceOnce('      const forgeIdea = forgeIdeaRaw ? forgeIdeaRaw.slice(0, 4000) : undefined;', '      const forgeIdea = forgeIdeaRaw ? forgeIdeaRaw.slice(0, 4000) : undefined;\n      const forgeReviewOnly = body.forgeAction === "review";');
  replaceOnce('      const system = buildForgeSystemPrompt(language, forgeMode, forgeStrategy, Boolean(previous), forgeIdea);', '      const system = forgeReviewOnly ? buildForgeReviewSystemPrompt(language) : buildForgeSystemPrompt(language, forgeMode, forgeStrategy, Boolean(previous), forgeIdea, false);');
  replaceOnce('          const parsed = parseOptimizerOutput(raw.text, mode);\n          send({', '          const parsed = parseOptimizerOutput(raw.text, mode);\n          if (forgeReviewOnly) {\n            const reviewText = parsed.analysis || stripMarkers(raw.text).trim();\n            parsed.analysis = reviewText;\n            parsed.optimized = "";\n            parsed.wellFormed = Boolean(reviewText);\n          } else {\n            // Normal optimization intentionally generates no analysis (review is on demand).\n            parsed.analysis = \"\";\n            parsed.wellFormed = Boolean(parsed.optimized);\n          }\n          send({');
  console.log('Prompt Forge on-demand review host applied');
}
fs.writeFileSync(index, src, 'utf8');
console.log('Prompt Forge ready in', pkg);

// ---- Editable result patch (client half) ----
// The textarea is a controlled React input. Replace/Copy read the edited value;
// markApplied records the edited text so Undo/auto-clear keep the original state machine.
const clientPath = path.join(lib, 'client.js');
if (fs.existsSync(clientPath)) {
  let client = fs.readFileSync(clientPath, 'utf8');
  const clientBackup = clientPath + '.forge-original';
  const replaceClient = (oldText, newText) => {
    const at = client.indexOf(oldText);
    if (at < 0 || client.indexOf(oldText, at + 1) >= 0) {
      console.error('Client patch target not found:', oldText.slice(0, 100));
      process.exit(1);
    }
    client = client.slice(0, at) + newText + client.slice(at + oldText.length);
  };
  if (!client.includes('data-forge-result-editor')) {
    if (!fs.existsSync(clientBackup)) fs.copyFileSync(clientPath, clientBackup);
    replaceClient(
      'const [undoneFlash, setUndoneFlash] = (0, import_react3.useState)(false);',
      'const [undoneFlash, setUndoneFlash] = (0, import_react3.useState)(false);\n      const [editedOptimized, setEditedOptimized] = (0, import_react3.useState)(null);'
    );
    replaceClient(
      '    const onLiveScroll = () => {\n',
      '    const forgeResultSource = state.result?.optimized ?? "";\n    (0, import_react3.useEffect)(() => {\n      if (state.status === "done" && state.result) setEditedOptimized(state.result.optimized);\n      else if (state.status === "loading") setEditedOptimized(null);\n    }, [state.status, forgeResultSource]);\n    const onLiveScroll = () => {\n'
    );
    replaceClient(
      '    const { result } = state;\n    const stage =',
      '    const { result } = state;\n    const currentOptimized = editedOptimized ?? result?.optimized ?? "";\n    const stage ='
    );
    replaceClient(
      '    const onCopy = async () => {\n      if (!result) return;\n      setCopied(await copyText(result.optimized));\n      setTimeout(() => setCopied(false), 1500);\n    };\n    const onReplace = () => {\n      if (!result) return;\n      const nextDraft = state.last?.prefix ? `${state.last.prefix} ${result.optimized}` : result.optimized;\n      controller.markApplied({ backup: input.draft ?? "", text: nextDraft });\n      inputActions?.setDraft(nextDraft);\n    };',
      '    const onCopy = async () => {\n      if (!result) return;\n      setCopied(await copyText(currentOptimized));\n      setTimeout(() => setCopied(false), 1500);\n    };\n    const onReplace = () => {\n      if (!result) return;\n      const nextDraft = state.last?.prefix ? `${state.last.prefix} ${currentOptimized}` : currentOptimized;\n      controller.markApplied({ backup: input.draft ?? "", text: nextDraft });\n      inputActions?.setDraft(nextDraft);\n    };'
    );
    replaceClient(
      '(0, import_jsx_runtime3.jsx)("div", { style: styles.optimizedBox, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("pre", { style: styles.pre, children: result.optimized }) }),',
      '(0, import_jsx_runtime3.jsx)("div", { style: styles.optimizedBox, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "dsh-po-edit", "data-forge-result-editor": "1", "aria-label": "可编辑的优化稿", spellCheck: false, value: currentOptimized, onChange: (event) => setEditedOptimized(event.target.value), style: { ...styles.pre, display: "block", width: "100%", height: "22vh", maxHeight: "28vh", minHeight: "120px", overflowY: "auto", overflowX: "hidden", resize: "vertical", border: "none", outline: "none", background: "transparent", padding: 0, color: "inherit", fontSize: "inherit", lineHeight: 1.5, fontFamily: "inherit", boxSizing: "border-box" } }) }),'
    );
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge editable result client applied');
  }
  if (!client.includes('data-forge-analysis-markdown')) {
    if (!fs.existsSync(clientBackup)) fs.copyFileSync(clientPath, clientBackup);
    replaceClient(
      'var import_react2 = require("react");',
      'var forgeMarkdownPrimitives = (() => { try { return require("@deepseek-ai/dsh-client-ui-primitives/client"); } catch (error) { console.warn("[Prompt Forge] Markdown renderer unavailable, falling back to plain text:", error); return null; } })();\nvar import_react2 = require("react");'
    );
    const analysisHelpers = [
      'var FORGE_MARKDOWN_LABELS = {',
      '  code: { copyLabel: "复制", copiedLabel: "已复制", toolbarLabels: { codeLabel: "代码", wrapLabel: "自动换行", unwrapLabel: "取消换行" } },',
      '  footnotes: "脚注"',
      '};',
      'function forgeAnalysisMarkdown(source) {',
      '  const lines = String(source ?? "").split(/\\r?\\n/);',
      '  const out = [];',
      '  let rows = [];',
      '  const flush = () => {',
      '    if (!rows.length) return;',
      '    out.push("| " + rows[0].join(" | ") + " |");',
      '    out.push("| --- | --- | --- |");',
      '    for (const row of rows.slice(1)) out.push("| " + row.join(" | ") + " |");',
      '    rows = [];',
      '  };',
      '  for (const line of lines) {',
      '    const trimmed = line.trim();',
      '    const parts = trimmed ? trimmed.split("|").map((cell) => cell.trim()) : [];',
      '    // Display-only conversion: Prompt Forge summaries use three pipe-separated cells.',
      '    // Real Markdown tables (leading/trailing pipes) and other Markdown pass through unchanged.',
      '    if (parts.length === 3 && parts.every((cell) => cell.length > 0) && !trimmed.startsWith("|") && !trimmed.startsWith("`")) {',
      '      rows.push(parts);',
      '    } else {',
      '      flush();',
      '      out.push(line);',
      '    }',
      '  }',
      '  flush();',
      '  return out.join("\\n");',
      '}',
      'function ForgeAnalysisMarkdown({ text }) {',
      '  const raw = String(text ?? "");',
      '  const MarkdownText = forgeMarkdownPrimitives && forgeMarkdownPrimitives.MarkdownText;',
      '  if (MarkdownText) return (0, import_jsx_runtime3.jsx)(MarkdownText, { text: forgeAnalysisMarkdown(raw), labels: FORGE_MARKDOWN_LABELS, variant: "compact", omitHtml: true });',
      '  return (0, import_jsx_runtime3.jsx)("pre", { style: styles.pre, children: raw });',
      '}',
      ''
    ].join('\n');
    replaceClient('function createResultDock(controller) {', analysisHelpers + 'function createResultDock(controller) {');
    replaceClient(
      'const [analysisOpen, setAnalysisOpen] = (0, import_react3.useState)(true);',
      'const [analysisOpen, setAnalysisOpen] = (0, import_react3.useState)(false);'
    );
    replaceClient(
      'analysisOpen && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: styles.analysisBody, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("pre", { style: styles.pre, children: result.analysis }) })',
      'analysisOpen && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: styles.analysisBody, "data-forge-analysis-markdown": "1", children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ForgeAnalysisMarkdown, { text: result.analysis }) }),'
    );
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge analysis Markdown rendering applied');
  }
  if (!client.includes('data-forge-ideas')) {
    const ideasHelpers = [
      'function forgeParseIdeas(source) {',
      '  const raw = String(source ?? "").trim();',
      '  if (!raw) return [];',
      '  const lines = raw.split(/\\r?\\n/);',
      '  const ideas = [];',
      '  let current = null;',
      '  const heading = (line) => {',
      '    const trimmed = line.trim();',
      '    const match = /^(?:#{1,4}\\s*|\\*\\*\\s*)(?:思路|方向|方案)\\s*[0-9一二三四五六七八九十]+\\s*[：:、.\\-]?\\s*(.*?)(?:\\*\\*)?\\s*$/.exec(trimmed);',
      '    return match ? (match[1].trim() || "换思路方向") : null;',
      '  };',
      '  for (const line of lines) {',
      '    const title = heading(line);',
      '    if (title !== null) {',
      '      if (current) ideas.push(current);',
      '      current = { title, body: line };',
      '    } else if (current) {',
      '      current.body += "\\n" + line;',
      '    }',
      '  }',
      '  if (current) ideas.push(current);',
      '  if (ideas.length === 0) ideas.push({ title: "换思路建议", body: raw });',
      '  return ideas;',
      '}',
      'function ForgeIdeas({ text }) {',
      '  const ideas = forgeParseIdeas(text);',
      '  const children = [',
      '    (0, import_jsx_runtime3.jsx)("div", { style: { ...styles.sectionTitle, cursor: "default", marginBottom: 6 }, children: "选择一条思路，再点击生成优化稿；这里只提供方向，不是可直接替换的优化稿。" }, "hint")',
      '  ];',
      '  ideas.forEach((idea, index) => {',
      '    children.push((0, import_jsx_runtime3.jsxs)("div", { "data-forge-idea": String(index), style: { border: "1px solid var(--dsw-alias-border-l3, rgba(128,128,128,.28))", borderRadius: 8, padding: "8px 10px", marginTop: 7, background: "var(--dsw-alias-bg-layer-3, transparent)" }, children: [',
      '      (0, import_jsx_runtime3.jsx)("pre", { style: { ...styles.pre, whiteSpace: "pre-wrap", fontFamily: "inherit", margin: 0 }, children: idea.body }),',
      '      (0, import_jsx_runtime3.jsx)("button", { className: "dsh-po-btn", type: "button", "data-forge-choose-idea": String(index), style: { ...styles.actionBtn, ...styles.primaryBtn, marginTop: 7 }, onClick: () => window.dispatchEvent(new CustomEvent("dsh-forge-choose-idea", { detail: { text: idea.body, title: idea.title } })), children: "按此思路优化" })',
      '    ] }, String(index)));',
      '  });',
      '  return (0, import_jsx_runtime3.jsx)("div", { "data-forge-ideas": "1", children });',
      '}',
      ''
    ].join('\n');
    replaceClient('function createResultDock(controller) {', ideasHelpers + 'function createResultDock(controller) {');
    replaceClient(
      'const [editedOptimized, setEditedOptimized] = (0, import_react3.useState)(null);',
      'const [editedOptimized, setEditedOptimized] = (0, import_react3.useState)(null);\n    const [forgeResultMode, setForgeResultMode] = (0, import_react3.useState)("discovery");'
    );
    replaceClient(
      '      if (state.status === "done" && state.result) setEditedOptimized(state.result.optimized);\n      else if (state.status === "loading") setEditedOptimized(null);',
      '      if (state.status === "done" && state.result) { setEditedOptimized(state.result.optimized); setForgeResultMode(window.__dshForgeLastRequestMode || "discovery"); }\n      else if (state.status === "loading") setEditedOptimized(null);'
    );
    replaceClient(
      '    const onReplace = () => {\n      if (!result) return;\n      const nextDraft = state.last?.prefix ? `${state.last.prefix} ${currentOptimized}` : currentOptimized;',
      '    const onReplace = () => {\n      if (!result || forgeResultMode === "rethink") return;\n      const nextDraft = state.last?.prefix ? `${state.last.prefix} ${currentOptimized}` : currentOptimized;'
    );
    replaceClient(
      'onClick: onReplace, children: t("panel.replace")',
      'disabled: forgeResultMode === "rethink", onClick: onReplace, children: t("panel.replace")'
    );
    replaceClient(
      'style: { ...styles.sectionTitle, cursor: "default" }, children: t("panel.optimized")',
      'style: { ...styles.sectionTitle, cursor: "default" }, children: forgeResultMode === "rethink" ? "换思路 · 选择方向" : t("panel.optimized")'
    );
    replaceClient(
      '/* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: styles.optimizedBox, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "dsh-po-edit"',
      'forgeResultMode === "rethink" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ForgeIdeas, { text: currentOptimized }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: styles.optimizedBox, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "dsh-po-edit"'
    );
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge rethink ideas UI applied');
  }
  if (!client.includes('data-forge-review-button')) {
    const reviewHelpers = [
      'function ForgeReview({ text, mode, sessionId }) {',
      '  const [reviewStatus, setReviewStatus] = (0, import_react3.useState)("idle");',
      '  const [reviewContent, setReviewContent] = (0, import_react3.useState)("");',
      '  const [reviewOpen, setReviewOpen] = (0, import_react3.useState)(false);',
      '  const [reviewError, setReviewError] = (0, import_react3.useState)("");',
      '  const reviewAbortRef = (0, import_react3.useRef)(null);',
      '  (0, import_react3.useEffect)(() => () => { if (reviewAbortRef.current) reviewAbortRef.current.abort(); }, []);',
      '  (0, import_react3.useEffect)(() => {',
      '    if (reviewAbortRef.current) reviewAbortRef.current.abort();',
      '    reviewAbortRef.current = null;',
      '    setReviewStatus("idle"); setReviewContent(""); setReviewError(""); setReviewOpen(false);',
      '  }, [text, mode, sessionId]);',
      '  const startReview = async () => {',
      '    if (reviewStatus === "done" && reviewContent) { setReviewOpen((value) => !value); return; }',
      '    if (reviewStatus === "loading" || !String(text ?? "").trim()) return;',
      '    const controller = new AbortController();',
      '    reviewAbortRef.current = controller;',
      '    setReviewStatus("loading"); setReviewContent(""); setReviewError(""); setReviewOpen(true);',
      '    try {',
      '      const response = await window.fetch("dsh-prompt-optimizer/optimize", {',
      '        method: "POST",',
      '        headers: { "content-type": "application/json" },',
      '        body: JSON.stringify({ text, sessionId, forgeAction: "review", forgeMode: mode }),',
      '        signal: controller.signal',
      '      });',
      '      if (!response.ok || !(response.headers.get("content-type") || "").includes("text/event-stream")) {',
      '        let detail = "";',
      '        try { const data = await response.json(); detail = data && data.error ? String(data.error) : ""; } catch { /* non-JSON error */ }',
      '        throw new Error(detail || ("HTTP " + response.status));',
      '      }',
      '      const reader = response.body && response.body.getReader ? response.body.getReader() : null;',
      '      if (!reader) throw new Error("当前环境不支持流式响应");',
      '      const decoder = new TextDecoder();',
      '      let buffer = ""; let raw = ""; let finalAnalysis = null;',
      '      for (;;) {',
      '        const chunk = await reader.read();',
      '        if (chunk.done) break;',
      '        buffer += decoder.decode(chunk.value, { stream: true });',
      '        let sep;',
      '        while ((sep = buffer.indexOf("\\n\\n")) !== -1) {',
      '          const frame = buffer.slice(0, sep); buffer = buffer.slice(sep + 2);',
      '          const line = frame.split("\\n").find((item) => item.startsWith("data:"));',
      '          if (!line) continue;',
      '          let event;',
      '          try { event = JSON.parse(line.slice(5).trim()); } catch { continue; }',
      '          if (event.type === "delta") raw += String(event.text ?? "");',
      '          else if (event.type === "done") finalAnalysis = String(event.analysis ?? "");',
      '          else if (event.type === "error") throw new Error(String(event.error ?? "审核生成失败"));',
      '        }',
      '      }',
      '      if (controller.signal.aborted) return;',
      '      if (finalAnalysis === null) {',
      '        const match = /<<<ANALYSIS>>>([\\s\\S]*?)(?:<<<END>>>|$)/.exec(raw);',
      '        finalAnalysis = match ? match[1].trim() : raw.trim();',
      '      }',
      '      if (!finalAnalysis) throw new Error("审核结果为空");',
      '      setReviewContent(finalAnalysis); setReviewStatus("done"); setReviewOpen(true);',
      '    } catch (error) {',
      '      if (controller.signal.aborted) return;',
      '      setReviewStatus("error"); setReviewError(error && error.message ? error.message : String(error)); setReviewOpen(true);',
      '    }',
      '  };',
      '  const busy = reviewStatus === "loading";',
      '  let label = "生成审核";',
      '  if (busy) label = "正在生成审核…";',
      '  else if (reviewStatus === "error") label = "重试审核";',
      '  else if (reviewStatus === "done") label = reviewOpen ? "收起审核" : "展开审核";',
      '  const children = [',
      '    (0, import_jsx_runtime3.jsx)("button", { className: "dsh-po-btn", "data-forge-review-button": "1", type: "button", disabled: busy, style: { ...styles.sectionTitle, border: "1px solid var(--dsw-alias-border-l3, rgba(128,128,128,.3))", borderRadius: 6, padding: "3px 8px", margin: "4px 0" }, onClick: () => { void startReview(); }, children: label }, "review-button")',
      '  ];',
      '  if (busy) children.push((0, import_jsx_runtime3.jsx)("div", { style: { ...styles.sectionTitle, cursor: "default" }, "data-forge-review-loading": "1", children: "正在生成审核意见（不会修改优化稿）…" }, "loading"));',
      '  else if (reviewStatus === "error" && reviewOpen) children.push((0, import_jsx_runtime3.jsx)("div", { style: { ...styles.sectionTitle, cursor: "default" }, "data-forge-review-error": "1", children: "审核生成失败：" + reviewError }, "error"));',
      '  else if (reviewStatus === "done" && reviewOpen && reviewContent) children.push((0, import_jsx_runtime3.jsx)("div", { style: styles.analysisBody, "data-forge-analysis-markdown": "1", children: (0, import_jsx_runtime3.jsx)(ForgeAnalysisMarkdown, { text: reviewContent }) }, "content"));',
      '  return (0, import_jsx_runtime3.jsx)("div", { "data-forge-review": "1", "data-forge-review-status": reviewStatus, children });',
      '}',
      ''
    ].join('\n');
    replaceClient('function createResultDock(controller) {', reviewHelpers + 'function createResultDock(controller) {');
    const blockStartMarker = '            result.analysis && /* @__PURE__ */';
    const blockEndAnchor = '            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: { ...styles.sectionTitle, cursor: "default" }, children: forgeResultMode === "rethink"';
    const blockStart = client.indexOf(blockStartMarker);
    const blockEnd = client.indexOf(blockEndAnchor, blockStart);
    if (blockStart < 0 || blockEnd < 0) {
      console.error('Client review UI target not found');
      process.exit(1);
    }
    const reviewSlot = '            forgeResultMode !== "rethink" && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ForgeReview, { text: currentOptimized, mode: forgeResultMode, sessionId: p.sessionId }),\n';
    client = client.slice(0, blockStart) + reviewSlot + client.slice(blockEnd);
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge on-demand review client applied');
  }
  if (!client.includes('data-forge-idea-markdown')) {
    replaceClient(
      '(0, import_jsx_runtime3.jsx)("pre", { style: { ...styles.pre, whiteSpace: "pre-wrap", fontFamily: "inherit", margin: 0 }, children: idea.body }),',
      '(0, import_jsx_runtime3.jsx)("div", { "data-forge-idea-markdown": "1", "data-forge-analysis-markdown": "1", children: (0, import_jsx_runtime3.jsx)(ForgeAnalysisMarkdown, { text: idea.body }) }),'
    );
    // Human-selected/different mode reruns should use the original draft while a
    // previous optimized result is applied, not the applied optimized copy.
    replaceClient(
      '    const onLiveScroll = () => {\n',
      '    const forgeSourceDraft = applied && (input.draft ?? "") === applied.text ? applied.backup : (input.draft ?? "");\n    (0, import_react3.useEffect)(() => {\n      const onForgeRegenerate = () => {\n        if (!owns || state.status === "loading" || !String(forgeSourceDraft ?? "").trim()) return;\n        void controller.optimize(forgeSourceDraft, p.sessionId);\n      };\n      window.addEventListener("dsh-forge-regenerate", onForgeRegenerate);\n      return () => window.removeEventListener("dsh-forge-regenerate", onForgeRegenerate);\n    }, [owns, state.status, state.applied, input.draft, p.sessionId, forgeSourceDraft]);\n    const onLiveScroll = () => {\n'
    );
    // Keep the applied backup across re-optimization/mode switch so Undo can
    // still restore the true original draft after a newer result is rejected.
    replaceClient(
      'last: { text: draft, sessionId, prefix }, applied: null });',
      'last: { text: draft, sessionId, prefix }, applied: state.applied });'
    );
    replaceClient(
      '      const nextDraft = state.last?.prefix ? `${state.last.prefix} ${currentOptimized}` : currentOptimized;\n      controller.markApplied({ backup: input.draft ?? "", text: nextDraft });',
      '      const nextDraft = state.last?.prefix ? `${state.last.prefix} ${currentOptimized}` : currentOptimized;\n      const currentDraft = input.draft ?? "";\n      const backup = applied && currentDraft === applied.text ? applied.backup : currentDraft;\n      controller.markApplied({ backup, text: nextDraft });'
    );
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge idea Markdown and original-draft preservation applied');
  }
  if (!client.includes('data-forge-optimized-preview')) {
    const optimizedHelpers = [
      'function ForgeOptimizedDraft({ text, onChange }) {',
      '  const [showSource, setShowSource] = (0, import_react3.useState)(false);',
      '  const editorStyle = { ...styles.pre, display: "block", width: "100%", height: "22vh", maxHeight: "28vh", minHeight: "120px", overflowY: "auto", overflowX: "hidden", resize: "vertical", border: "1px solid var(--dsw-alias-border-l3, rgba(128,128,128,.28))", borderRadius: 7, outline: "none", background: "var(--dsw-alias-bg-layer-3, transparent)", padding: "6px 8px", color: "inherit", fontSize: "inherit", lineHeight: 1.55, fontFamily: "inherit", boxSizing: "border-box" };',
      '  return (0, import_jsx_runtime3.jsxs)("div", { style: styles.optimizedBox, "data-forge-optimized-preview-box": "1", children: [',
      '    !showSource ? (0, import_jsx_runtime3.jsx)("div", { "data-forge-optimized-preview": "1", "data-forge-analysis-markdown": "1", children: (0, import_jsx_runtime3.jsx)(ForgeAnalysisMarkdown, { text }) }, "preview") : null,',
      '    showSource ? (0, import_jsx_runtime3.jsx)("textarea", { className: "dsh-po-edit", "data-forge-result-editor": "1", "aria-label": "可编辑的优化稿（Markdown 原文）", spellCheck: false, value: text, onChange: (event) => onChange(event.target.value), style: editorStyle }, "editor") : null,',
      '    (0, import_jsx_runtime3.jsx)("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: 6 }, children: (0, import_jsx_runtime3.jsx)("button", { className: "dsh-po-btn", type: "button", "data-forge-toggle-source": "1", style: styles.actionBtn, onClick: () => setShowSource((value) => !value), children: showSource ? "完成编辑并预览" : "编辑 Markdown 原文" }) }, "toggle")',
      '  ] });',
      '}',
      ''
    ].join('\n');
    replaceClient('function createResultDock(controller) {', optimizedHelpers + 'function createResultDock(controller) {');
    const startMarker = 'forgeResultMode === "rethink" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ForgeIdeas, { text: currentOptimized }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { style: styles.optimizedBox, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { className: "dsh-po-edit"';
    const endMarker = '}) }),';
    const startAt = client.indexOf(startMarker);
    const endAt = client.indexOf(endMarker, startAt);
    if (startAt < 0 || endAt < 0) {
      console.error('Client optimized Markdown preview target not found');
      process.exit(1);
    }
    const replacement = 'forgeResultMode === "rethink" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ForgeIdeas, { text: currentOptimized }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(ForgeOptimizedDraft, { text: currentOptimized, onChange: setEditedOptimized }),';
    client = client.slice(0, startAt) + replacement + client.slice(endAt + endMarker.length);
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge all-mode Markdown preview applied');
  }
  if (!client.includes('applied && applied.text === currentOptimized')) {
    // While a previous result is applied, re-optimization preserves its backup
    // (state.applied) for Undo. A newly generated result is NOT that applied text:
    // show Replace again so the new result can be inserted; keep Undo available
    // in the non-applied branch to abandon it and restore the original draft.
    replaceClient(
      'children: applied ? /* @__PURE__ */',
      'children: applied && applied.text === currentOptimized ? /* @__PURE__ */'
    );
    replaceClient(
      '            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "dsh-po-btn", type: "button", style: { ...styles.actionBtn, ...styles.primaryBtn }, disabled: forgeResultMode === "rethink", onClick: onReplace, children: t("panel.replace") }),',
      '            applied && applied.text !== currentOptimized ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "dsh-po-btn", type: "button", style: styles.actionBtn, onClick: onUndo, children: t("panel.undo") }) : null,\n            /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("button", { className: "dsh-po-btn", type: "button", style: { ...styles.actionBtn, ...styles.primaryBtn }, disabled: forgeResultMode === "rethink", onClick: onReplace, children: t("panel.replace") }),'
    );
    fs.writeFileSync(clientPath, client, 'utf8');
    console.log('Prompt Forge idea-selected result Replace button restored');
  }
}
