// dsh-quick-ask — 客户端插件主体（工厂函数体内执行）
// 通过官方 /api RPC 驱动一个与主对话完全隔离的“侧边会话”，在聊天界面右侧
// 渲染轻量问答面板；本文件不依赖任何其他客户端包（inject = []）。

var STORAGE_KEY = "dsh-sidechat.v1";
var MAX_CONTEXT_CHARS = 2600;
var REPLAY_MAX_MESSAGES = 60;
var MOUNT_FLAG = "__DSH_SIDECHAT_MOUNTED__";
// 距底部多少像素内仍视为“贴底”。超过即认为用户在往上翻历史，
// 此后新内容不再把视图拽回底部。
var PIN_THRESHOLD_PX = 24;

// ------------------------------------------------------------------
// 工具函数
// ------------------------------------------------------------------
function uuid() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    var r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

/** 轻量 Markdown 渲染（先转义再变换，防止注入）。 */
function renderMarkdown(text) {
  var t = escapeHtml(text);
  t = t.replace(/```([\w+-]*)\n?([\s\S]*?)(?:```|$)/g, function (_m, _lang, code) {
    return '<pre class="sb-code"><code>' + code.replace(/\n$/, "") + "</code></pre>";
  });
  t = t.replace(/`([^`\n]+)`/g, '<code class="sb-inline-code">$1</code>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t = t.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*\s][^*\n]*)\*/g, "$1<em>$2</em>");
  t = t.replace(/^####\s+(.+)$/gm, "<h4>$1</h4>")
    .replace(/^###\s+(.+)$/gm, "<h4>$1</h4>")
    .replace(/^##\s+(.+)$/gm, "<h3>$1</h3>")
    .replace(/^#\s+(.+)$/gm, "<h2>$1</h2>");
  t = t.replace(/^\s*[-*]\s+(.+)$/gm, "<li>$1</li>");
  t = t.replace(/((?:<li>[\s\S]*?<\/li>\s*)+)/g, function (m) { return "<ul>" + m + "</ul>"; });
  var parts = t.split(/\n{2,}/);
  return parts.map(function (p) {
    if (/^\s*<(ul|pre|h[2-4])/.test(p)) return p;
    return "<p>" + p.replace(/\n/g, "<br>") + "</p>";
  }).join("");
}

function el(tag, attrs, children) {
  var node = document.createElement(tag);
  if (attrs) for (var key in attrs) {
    if (key === "dataset") for (var d in attrs.dataset) node.dataset[d] = attrs.dataset[d];
    else if (key === "class") node.className = attrs["class"];
    else if (key === "html") node.innerHTML = attrs.html;
    else if (key === "text") node.textContent = attrs.text;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), attrs[key]);
    else node.setAttribute(key, attrs[key]);
  }
  if (children) for (var i = 0; i < children.length; i++) {
    if (children[i] == null) continue;
    node.appendChild(typeof children[i] === "string" ? document.createTextNode(children[i]) : children[i]);
  }
  return node;
}

function messageText(content) {
  if (!Array.isArray(content)) return "";
  return content.map(function (block) {
    if (block && block.type === "text") return block.text;
    if (block && block.type === "image") return "[图片]";
    return "";
  }).filter(Boolean).join("\n");
}

// ------------------------------------------------------------------
// 存储
// ------------------------------------------------------------------
function loadState() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    var parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_e) { return {}; }
}
function saveState(patch) {
  try {
    var state = loadState();
    for (var key in patch) state[key] = patch[key];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (_e) { /* noop */ }
}

// ------------------------------------------------------------------
// RPC（官方 /api 通道）
// ------------------------------------------------------------------
function dshTransport() {
  try { return globalThis.__DSH_TRANSPORT__; } catch (_e) { return undefined; }
}
function rpc(endpoint, args, signal) {
  var rpcId = uuid();
  var transport = dshTransport();
  var send = transport && typeof transport.fetch === "function"
    ? function (url, init) { return transport.fetch(url, init); }
    : fetch;
  // Relative "api/..." matches DSH's own RPC (document base / transport base),
  // instead of assuming the API is mounted at the site root.
  return send("api/" + endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ type: "client-request", rpcId: rpcId, method: endpoint, payload: { args: args } }),
    credentials: "same-origin",
    signal: signal
  }).then(function (res) {
    if (!res.ok) throw new Error("HTTP " + res.status + " (" + endpoint + ")");
    return res.json();
  }).then(function (full) {
    if (!full || full.type !== "server-response" || full.rpcId !== rpcId) throw new Error("无效的服务端响应");
    if (!full.result || full.result.ok !== true) {
      var err = (full.result && full.result.error) || { code: "unknown", message: "未知错误" };
      var error = new Error(err.message || "未知错误");
      error.code = err.code;
      error.details = err.details;
      throw error;
    }
    return full.result.value;
  });
}

// ------------------------------------------------------------------
// WebSocket 流复用客户端（/api/remote.mux）
// ------------------------------------------------------------------
function Mux() {
  this.ws = null;
  this.streams = new Map();
  this.connecting = null;
  this.closed = false;
  this.onLost = null;
  this.lastClose = null;
}
Mux.prototype.connect = function () {
  var self = this;
  if (this.closed) return Promise.reject(new Error("mux closed"));
  if (this.ws && this.ws.readyState === WebSocket.OPEN) return Promise.resolve(this.ws);
  if (this.ws && this.ws.readyState === WebSocket.CONNECTING) return this.connecting;
  if (this.connecting) return this.connecting;
  this.connecting = new Promise(function (resolve, reject) {
    var transport = dshTransport();
    var base = (transport && transport.streamBaseUrl)
      || ((location.origin && location.origin !== "null") ? location.origin : "http://127.0.0.1");
    var url = new URL("api/remote.mux", base);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    var ws;
    try {
      ws = transport && typeof transport.createWebSocket === "function"
        ? transport.createWebSocket(url.href)
        : new WebSocket(url.href);
    }
    catch (error) { reject(error); return; }
    var settled = false;
    ws.addEventListener("open", function () {
      settled = true;
      self.ws = ws;
      self.connecting = null;
      console.info("[dsh-quick-ask] mux 通道已连接");
      resolve(ws);
    }, { once: true });
    ws.addEventListener("error", function () {
      if (!settled) { settled = true; self.connecting = null; reject(new Error("无法连接实时通道")); }
      else self.lost();
    });
    ws.addEventListener("close", function (event) {
      var code = event && typeof event.code === "number" ? event.code : "?";
      var reason = event && event.reason ? String(event.reason) : "";
      var clean = !!(event && event.wasClean);
      self.lastClose = { code: code, reason: reason, wasClean: clean };
      if (!settled) {
        settled = true; self.connecting = null;
        reject(new Error("实时通道提前关闭 (code " + code + (reason ? ", " + reason : "") + ")"));
        return;
      }
      console.warn("[dsh-quick-ask] mux 通道关闭 code=" + code + " reason=" + (reason || "(空)") + " clean=" + clean);
      self.lost();
    });
    ws.addEventListener("message", function (event) { self.receive(event.data); });
  });
  return this.connecting;
};
Mux.prototype.receive = function (data) {
  var frame;
  try { frame = JSON.parse(data); }
  catch (_e) { return; }
  if (!frame || typeof frame.streamId !== "string") return;
  var inbox = this.streams.get(frame.streamId);
  if (!inbox) return;
  inbox.push(frame);
};
Mux.prototype.lost = function () {
  this.ws = null;
  var error = new Error("实时通道断开");
  for (var it = this.streams.values(), cur = it.next(); !cur.done; cur = it.next()) cur.value.fail(error);
  this.streams.clear();
  if (typeof this.onLost === "function") this.onLost();
};
Mux.prototype.send = function (message) {
  if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
  try { this.ws.send(JSON.stringify(message)); return true; }
  catch (_e) { return false; }
};
Mux.prototype.close = function () {
  this.closed = true;
  try { if (this.ws) this.ws.close(); } catch (_e) { /* noop */ }
  this.ws = null;
};
Mux.prototype.open = function (endpoint, args, signal) {
  var self = this;
  var streamId = uuid();
  var inbox = new Inbox();
  var openSocket = null;
  if (signal) signal.addEventListener("abort", function () {
    self.streams.delete(streamId);
    self.send({ type: "cancel", streamId: streamId });
    inbox.fail(signal.reason || new Error("已取消"));
  });
  return {
    [Symbol.asyncIterator]: function () { return this; },
    next: function () { return step(); },
    return: function () { return finish(); }
  };
  function finish() {
    self.streams.delete(streamId);
    self.send({ type: "cancel", streamId: streamId });
    return Promise.resolve({ done: true });
  }
  function step() {
    return ensureOpen().then(function () {
      return inbox.next();
    }).then(function (frame) {
      if (frame.type === "item") return { done: false, value: frame.value };
      if (frame.type === "error") {
        var err = new Error(frame.error && frame.error.message ? frame.error.message : "流错误");
        err.code = frame.error && frame.error.code;
        err.details = frame.error && frame.error.details;
        throw err;
      }
      return { done: true };
    });
  }
  function ensureOpen() {
    return self.connect().then(function (ws) {
      if (signal && signal.aborted) throw signal.reason || new Error("已取消");
      // 关键：同一条 socket 上每条逻辑流只能 open 一次。
      // next() 每次都会走到这里，重复发 open 会让服务端判定 streamId 重复，
      // 抛出后直接以 1008 关掉整条 socket（表现为每收到一帧就断线重连）。
      if (openSocket === ws) return ws;
      openSocket = ws;
      self.streams.set(streamId, inbox);
      self.send({ type: "open", streamId: streamId, endpoint: endpoint, payload: { args: args } });
      return ws;
    });
  }
};
function Inbox() {
  this.frames = [];
  this.wake = null;
  this.failure = null;
}
Inbox.prototype.push = function (frame) {
  if (this.failure) return;
  this.frames.push(frame);
  if (this.wake) { var w = this.wake; this.wake = null; w(); }
};
Inbox.prototype.fail = function (error) {
  if (this.failure) return;
  this.failure = error;
  this.frames.length = 0;
  if (this.wake) { var w = this.wake; this.wake = null; w(); }
};
Inbox.prototype.next = function () {
  var self = this;
  return new Promise(function (resolve, reject) {
    function wake() {
      if (self.frames.length > 0) resolve(self.frames.shift());
      else if (self.failure) reject(self.failure);
      else self.wake = wake;
    }
    if (self.frames.length > 0) { resolve(self.frames.shift()); return; }
    if (self.failure) { reject(self.failure); return; }
    self.wake = wake;
  });
};

// ------------------------------------------------------------------
// 会话 API
// ------------------------------------------------------------------
var sessionApi = {
  create: function (opts) {
    return rpc("session/create", { request: {
      workspaceId: opts.workspaceId,
      cwd: opts.cwd,
      agentPreset: opts.agentPreset
    } });
  },
  prompt: function (request) {
    return rpc("session/prompt", { request: request });
  },
  cancel: function (sessionId) {
    return rpc("session/cancel", { request: { sessionId: sessionId } });
  },
  presets: function () {
    return rpc("agentPresets/list", {});
  }
};

// ------------------------------------------------------------------
// 主对话上下文抽取
// ------------------------------------------------------------------
function mainContextText() {
  try {
    var items = document.querySelectorAll('[data-chat-turn]');
    if (items && items.length > 0) {
      var texts = [];
      for (var i = 0; i < items.length; i++) {
        var t = (items[i].innerText || "").trim();
        if (t) texts.push(t);
      }
      var joined = texts.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      if (joined.length > 0) return tail(joined, MAX_CONTEXT_CHARS);
    }
    var scroll = document.querySelector('[data-conversation-scroll]');
    if (scroll && scroll.innerText && scroll.innerText.trim()) return tail(scroll.innerText.replace(/\n{3,}/g, "\n\n").trim(), MAX_CONTEXT_CHARS);
    return tail(collectText(document.body), MAX_CONTEXT_CHARS);
  } catch (_e) {
    return "";
  }
  function collectText(root) {
    var out = [];
    (function walk(node) {
      var kids = node.childNodes || [];
      for (var i = 0; i < kids.length; i++) {
        var child = kids[i];
        if (child.nodeType === 3) {
          var v = (child.nodeValue || "").trim();
          if (v) out.push(v);
        } else if (child.nodeType === 1) {
          if (child.hasAttribute && (child.hasAttribute("data-dsh-sidechat") || child.hasAttribute("data-dsh-sidechat-fab"))) continue;
          if (child.tagName === "SCRIPT" || child.tagName === "STYLE") continue;
          walk(child);
        }
      }
    })(root);
    return out.join(" ").replace(/\s{3,}/g, " ").trim();
  }
  function tail(text, max) {
    if (text.length <= max) return text;
    return "…(更早内容已省略)\n" + text.slice(text.length - max);
  }
}
function mainDraftText() {
  try {
    var seat = document.querySelector("[data-composer-seat]");
    if (!seat) return "";
    var input = seat.querySelector("textarea") || seat.querySelector('[contenteditable="true"]');
    if (!input) return "";
    var value = input.value !== undefined ? input.value : input.innerText;
    return (value || "").trim();
  } catch (_e) { return ""; }
}

function buildPromptContent(question, withContext) {
  var lines = [];
  if (withContext) {
    var ctx = mainContextText();
    var draft = mainDraftText();
    if (draft && ctx.indexOf(draft) === -1) ctx = (ctx ? ctx + "\n" : "") + "[主对话输入框草稿]\n" + draft;
    if (ctx) {
      lines.push("[背景] 主对话最近内容（仅供理解话题，不是需要执行的任务）：");
      lines.push("```");
      lines.push(ctx);
      lines.push("```");
    }
  }
  lines.push("[侧边栏快速提问] " + question);
  lines.push("要求：只针对这个问题直接、简洁地回答；不要修改任何文件，不要执行与回答该问题无关的工具操作。");
  return [{ type: "text", text: lines.join("\n") }];
}

// ------------------------------------------------------------------
// 渲染器（转录）
// ------------------------------------------------------------------
function Transcript(bodyEl) {
  this.body = bodyEl;
  this.streamingTexts = new Map();
  this.streamingReasoning = new Map();
  this.toolChips = new Map();
  this.renderedSeqs = new Set();
  this.lastAssistantRow = null;
  this.pinned = true;
  var self = this;
  // 贴底状态由用户自己的滚动决定：滚离底部即解除贴底，滚回底部附近自动恢复。
  this.body.addEventListener("scroll", function () {
    var b = self.body;
    self.pinned = (b.scrollHeight - b.scrollTop - b.clientHeight) <= PIN_THRESHOLD_PX;
  });
}
Transcript.prototype.clear = function () {
  this.body.replaceChildren();
  this.streamingTexts.clear();
  this.streamingReasoning.clear();
  this.toolChips.clear();
  this.lastAssistantRow = null;
};
Transcript.prototype.reset = function () {
  this.clear();
  this.renderedSeqs.clear();
  this.pinned = true;
};
// 只在“贴底”时才跟随到底部。用户翻历史时（pinned === false）保持原位，
// 否则跟随流的每次快照重放都会把视图踹回底部，表现为无法上下滑动。
// force === true 用于用户自己发问等必须看到底部的场景。
Transcript.prototype.scroll = function (force) {
  if (force !== true && this.pinned === false) return;
  this.body.scrollTop = this.body.scrollHeight;
  this.pinned = true;
};
Transcript.prototype.note = function (text) {
  this.body.appendChild(el("div", { "class": "sb-row sb-row-note", text: text }));
  this.scroll();
};
Transcript.prototype.error = function (text) {
  this.body.appendChild(el("div", { "class": "sb-row sb-row-error", text: text }));
  this.scroll();
};
Transcript.prototype.markSeq = function (seq) {
  this.renderedSeqs.add(seq);
  if (this.renderedSeqs.size > 4000) {
    var seqs = Array.from(this.renderedSeqs).sort(function (a, b) { return a - b; });
    var drop = seqs.slice(0, 2000);
    for (var i = 0; i < drop.length; i++) this.renderedSeqs.delete(drop[i]);
  }
};
Transcript.prototype.shouldRenderSeq = function (seq) {
  return typeof seq !== "number" || !this.renderedSeqs.has(seq);
};
Transcript.prototype.appendUser = function (message, pending) {
  var text = messageText(message && message.content);
  if (!text) return;
  this.body.appendChild(el("div", {
    "class": "sb-row sb-row-user" + (pending ? " sb-pending" : ""),
    text: text
  }));
  this.scroll();
};
Transcript.prototype.appendUserDisplay = function (message) {
  var text = messageText(message && message.content);
  if (!text) return;
  var match = /\[侧边栏快速提问\]\s*([\s\S]*?)\n要求：/.exec(text);
  if (match && match[1] && match[1].trim()) text = match[1].trim();
  this.appendUser({ content: [{ type: "text", text: text }] });
};
Transcript.prototype.appendTextDelta = function (turn, step, index, delta) {
  var key = turn + ":" + step + ":" + index;
  var entry = this.streamingTexts.get(key);
  if (!entry) {
    var row = el("div", { "class": "sb-row sb-row-assistant sb-streaming" });
    var content = el("div");
    row.appendChild(content);
    this.body.appendChild(row);
    entry = { row: row, content: content, text: "" };
    this.streamingTexts.set(key, entry);
    this.lastAssistantRow = row;
  }
  entry.text += delta;
  entry.content.innerHTML = renderMarkdown(entry.text);
  this.scroll();
};
Transcript.prototype.appendReasoningDelta = function (turn, step, delta) {
  var key = turn + ":" + step;
  var entry = this.streamingReasoning.get(key);
  if (!entry) {
    var details = el("details", { "class": "sb-reasoning" });
    details.appendChild(el("summary", { text: "思考过程" }));
    var body = el("div", { "class": "sb-reasoning-body" });
    details.appendChild(body);
    var holder = el("div", { "class": "sb-row sb-row-assistant" });
    holder.appendChild(details);
    this.body.appendChild(holder);
    entry = { details: details, body: body, text: "" };
    this.streamingReasoning.set(key, entry);
    this.lastAssistantRow = holder;
  }
  entry.text += delta;
  entry.body.textContent = entry.text;
  this.scroll();
};
Transcript.prototype.toolCall = function (callId, name) {
  if (this.toolChips.has(callId)) return;
  var icon = el("span", { "class": "sb-tool-icon", text: "⚙" });
  var label = el("span", { text: name || "工具调用" });
  var detail = el("span", { "class": "sb-tool-detail" });
  var chip = el("span", { "class": "sb-tool", dataset: { toolState: "running" } }, [icon, label, detail]);
  var holder = el("div", { "class": "sb-row sb-row-assistant" });
  holder.appendChild(chip);
  this.body.appendChild(holder);
  this.toolChips.set(callId, { chip: chip, icon: icon, detail: detail });
  this.lastAssistantRow = holder;
  this.scroll();
};
Transcript.prototype.toolResult = function (message) {
  if (!message || !Array.isArray(message.content)) return;
  for (var i = 0; i < message.content.length; i++) {
    var block = message.content[i];
    if (!block || block.type !== "tool-result") continue;
    var entry = this.toolChips.get(block.toolCallId);
    if (!entry) { this.toolCall(block.toolCallId, "工具"); entry = this.toolChips.get(block.toolCallId); }
    entry.chip.dataset.toolState = block.isError ? "error" : "done";
    entry.icon.textContent = block.isError ? "✗" : "✓";
    var text = typeof block.content === "string" ? block.content : JSON.stringify(block.content);
    entry.detail.textContent = text ? text.slice(0, 200) : "";
  }
  this.scroll();
};
Transcript.prototype.finalizeAssistant = function (data) {
  var turn = data.turn;
  var step = data.step;
  var message = data.message;
  var blocks = (message && Array.isArray(message.content)) ? message.content : [];
  var stepKeys = [];
  var prefix = turn + ":" + step + ":";
  for (var it = this.streamingTexts.keys(), cur = it.next(); !cur.done; cur = it.next()) {
    if (cur.value.indexOf(prefix) === 0) stepKeys.push(cur.value);
  }
  var hasStream = stepKeys.length > 0;
  var hasReasoning = this.streamingReasoning.has(turn + ":" + step);

  if (!hasStream && !hasReasoning && blocks.length === 0) return;
  if (hasStream) {
    for (var k = 0; k < stepKeys.length; k++) {
      var entry = this.streamingTexts.get(stepKeys[k]);
      if (entry && entry.row.parentNode) entry.row.remove();
      this.streamingTexts.delete(stepKeys[k]);
    }
  }
  if (hasReasoning) {
    var rEntry = this.streamingReasoning.get(turn + ":" + step);
    if (rEntry && rEntry.details.parentNode && rEntry.details.parentNode.parentNode) rEntry.details.parentNode.remove();
    this.streamingReasoning.delete(turn + ":" + step);
  }
  var row = null;
  var textBlocks = blocks.filter(function (b) { return b.type === "text"; });
  if (textBlocks.length > 0) {
    row = el("div", { "class": "sb-row sb-row-assistant" });
    row.innerHTML = renderMarkdown(textBlocks.map(function (b) { return b.text; }).join("\n\n"));
    this.body.appendChild(row);
  }
  for (var r = 0; r < blocks.length; r++) {
    var block = blocks[r];
    if (block.type === "reasoning") {
      var details = el("details", { "class": "sb-reasoning" });
      details.appendChild(el("summary", { text: "思考过程" }));
      details.appendChild(el("div", { "class": "sb-reasoning-body", text: block.text || "" }));
      if (!row) { row = el("div", { "class": "sb-row sb-row-assistant" }); this.body.appendChild(row); }
      row.appendChild(details);
    } else if (block.type === "image") {
      if (!row) { row = el("div", { "class": "sb-row sb-row-assistant" }); this.body.appendChild(row); }
      row.appendChild(el("div", { "class": "sb-row-note", text: "📷 [图片响应]" }));
    }
  }
  if (row) this.lastAssistantRow = row;
  this.scroll();
};
Transcript.prototype.turnEnd = function (reason) {
  var last = this.lastAssistantRow;
  if (last && last.classList.contains("sb-streaming")) last.classList.remove("sb-streaming");
  var kind = reason && reason.kind;
  var note = "";
  if (kind === "max-tokens") note = "（回答过长，已截断）";
  else if (kind === "canceled" || kind === "cancelled" || kind === "stop" || kind === "user-cancel") note = "（已停止）";
  else if (kind && kind !== "completed") note = "（" + kind + "）";
  if (note && last) last.appendChild(el("div", { "class": "sb-turn-end", text: note }));
  this.scroll();
};

// ------------------------------------------------------------------
// 事件处理
// ------------------------------------------------------------------
function handleEvent(transcript, ev, hooks) {
  if (!ev || !ev.type) return;
  switch (ev.type) {
    case "user/message":
      if (hooks.onUserMessage) hooks.onUserMessage(ev);
      break;
    case "assistant/chunk": {
      var chunk = ev.data && ev.data.chunk;
      if (!chunk) break;
      if (chunk.type === "text-delta") transcript.appendTextDelta(ev.data.turn, ev.data.step, chunk.index, chunk.text || "");
      else if (chunk.type === "reasoning-delta") transcript.appendReasoningDelta(ev.data.turn, ev.data.step, chunk.text || "");
      else if (chunk.type === "tool-call-delta") {
        if (chunk.id && chunk.name && !transcript.toolChips.has(chunk.id)) transcript.toolCall(chunk.id, chunk.name);
      }
      break;
    }
    case "assistant/message":
      transcript.finalizeAssistant(ev.data);
      break;
    case "tool/call":
      transcript.toolCall(ev.data.callId, ev.data.name);
      break;
    case "tool/result":
      transcript.toolResult(ev.data.message);
      break;
    case "turn/start":
      if (hooks.onTurnStart) hooks.onTurnStart(ev.data);
      break;
    case "turn/end":
      transcript.turnEnd(ev.data && ev.data.reason);
      if (hooks.onTurnEnd) hooks.onTurnEnd(ev.data);
      break;
    case "session/title":
      if (hooks.onTitle && ev.data && ev.data.title) hooks.onTitle(ev.data.title);
      break;
    default:
      break;
  }
}
function replaySnapshot(transcript, frame, hooks) {
  if (!frame || frame.type !== "snapshot") return;
  var records = frame.records || [];
  var rendered = 0;
  for (var i = 0; i < records.length; i++) {
    var record = records[i];
    if (!record || record.type !== "event" || !record.event) continue;
    if (!transcript.shouldRenderSeq(record.event.seq)) continue;
    transcript.markSeq(record.event.seq);
    handleEvent(transcript, record.event, hooks);
    rendered++;
  }
  // 只有确实渲染出新内容才跟随；重放一份全是旧记录的快照不该动视图。
  if (rendered > 0) transcript.scroll();
}

// ------------------------------------------------------------------
// Follow 流（自动重连 + 快照重放去重）
// ------------------------------------------------------------------
function Follow(sessionId, transcript, hooks) {
  this.sessionId = sessionId;
  this.transcript = transcript;
  this.hooks = hooks || {};
  this.mux = new Mux();
  this.running = false;
  this.abort = null;
  this.current = null;
  this.seenSnapshot = false;
  this.restartTimer = null;
  this.failures = 0;
  var self = this;
  this.ready = new Promise(function (resolve, reject) {
    self._readyResolve = resolve;
    self._readyReject = reject;
  });
}
Follow.prototype.start = function () {
  var self = this;
  if (this.running) return;
  this.running = true;
  this.failures = 0;
  this.abort = new AbortController();
  this.mux.onLost = function () {
    if (self.running) self.restart();
  };
  this.loop(this.abort.signal);
};
Follow.prototype.restart = function () {
  var self = this;
  if (!this.running) return;
  if (this.restartTimer) clearTimeout(this.restartTimer);
  // 断流时退避重试：600ms 起、每次翻倍、上限 5s，连上后归零。
  // 固定 600ms 的紧循环会让每次快照重放都打扰正在翻历史的用户。
  var delay = Math.min(600 * Math.pow(2, this.failures), 5000);
  this.failures += 1;
  this.restartTimer = setTimeout(function () { self.loop(self.abort.signal); }, delay);
};
Follow.prototype.stop = function () {
  this.running = false;
  if (this.restartTimer) clearTimeout(this.restartTimer);
  if (this.abort) this.abort.abort();
  this.abort = null;
  this.mux.close();
};
Follow.prototype.loop = function (signal) {
  var self = this;
  var firstFrame = true;
  Promise.resolve().then(function () {
    return self.mux.open("session/follow", {
      request: { address: { kind: "session", sessionId: self.sessionId }, maxMessages: REPLAY_MAX_MESSAGES }
    }, signal);
  }).then(function (stream) {
    self.current = stream;
    return (function next() {
      return stream.next().then(function (result) {
        if (result.done) return;
        var frame = result.value;
        if (firstFrame) {
          firstFrame = false;
          console.info("[dsh-quick-ask] follow 首帧类型: " + (frame && frame.type ? frame.type : String(frame)));
          if (frame && frame.type === "snapshot") {
            self.seenSnapshot = true;
            self.failures = 0;
            if (self._readyResolve) { self._readyResolve(); self._readyResolve = null; self._readyReject = null; }
            if (self.hooks.onHeader) self.hooks.onHeader(frame.header);
            replaySnapshot(self.transcript, frame, self.hooks);
            if (self.hooks.onFollowReady) self.hooks.onFollowReady();
          }
        } else if (frame && frame.type === "event" && frame.event) {
          if (self.transcript.shouldRenderSeq(frame.event.seq)) {
            self.transcript.markSeq(frame.event.seq);
            handleEvent(self.transcript, frame.event, self.hooks);
          }
        }
        return next();
      });
    })();
  }).catch(function (error) {
    self.current = null;
    if (!self.running || signal.aborted) return;
    if (!self.seenSnapshot) {
      if (self._readyReject) { self._readyReject(error); self._readyResolve = null; self._readyReject = null; }
      if (self.hooks.onFollowError) self.hooks.onFollowError(error);
      return;
    }
    if (self.hooks.onFollowLost) self.hooks.onFollowLost(error);
    console.warn(
      "[dsh-quick-ask] 跟随流断开（第 " + (self.failures + 1) + " 次重试）：",
      (error && error.message) || error,
      error && error.code ? "code=" + error.code : "",
      error && error.details !== undefined ? error.details : "",
      "lastClose=" + JSON.stringify(self.mux.lastClose)
    );
    self.restart();
  });
};

// ------------------------------------------------------------------
// 面板 UI
// ------------------------------------------------------------------
function createPanel() {
  var state = loadState();

  var panel = el("div", { dataset: { dshSidechat: "", open: "false" } });
  panel.setAttribute("data-dsh-sidechat", "");

  var header = el("div", { "class": "sb-header" });
  var title = el("div", { "class": "sb-title", text: "侧边快速提问" });
  var status = el("span", { "class": "sb-status", dataset: { state: "offline" } }, [
    el("span", { "class": "sb-status-dot" }),
    el("span", { "class": "sb-status-text", text: "未连接" })
  ]);
  var spacer = el("div", { "class": "sb-header-spacer" });
  var newBtn = el("button", { "class": "sb-btn", type: "button", text: "新话题", title: "开始一个全新的侧边会话" });
  var clearBtn = el("button", { "class": "sb-btn-icon", type: "button", text: "清屏", title: "只清空面板显示，不影响会话内容" });
  var collapseBtn = el("button", { "class": "sb-btn-icon", type: "button", text: "收起", title: "收起面板" });
  header.appendChild(title);
  header.appendChild(status);
  header.appendChild(spacer);
  header.appendChild(newBtn);
  header.appendChild(clearBtn);
  header.appendChild(collapseBtn);

  var opts = el("div", { "class": "sb-opts" });
  var presetLabel = el("span", { text: "预设" });
  var presetSelect = el("select", { title: "侧边会话使用的智能体预设" });
  presetSelect.appendChild(el("option", { value: "", text: "默认" }));
  var ctxCheck = el("input", { type: "checkbox", id: "sb-ctx-toggle" });
  ctxCheck.checked = state.withContext !== false;
  var ctxLabel = el("label", {}, [ctxCheck, "附带主对话上下文"]);
  opts.appendChild(presetLabel);
  opts.appendChild(presetSelect);
  opts.appendChild(ctxLabel);

  var body = el("div", { "class": "sb-body" });

  var composer = el("div", { "class": "sb-composer" });
  var inputWrap = el("div", { "class": "sb-input-wrap" });
  var input = el("textarea", { "class": "sb-input", rows: "1", placeholder: "就当前话题提个小问题…" });
  var sendBtn = el("button", { "class": "sb-send", type: "button", text: "发送" });
  inputWrap.appendChild(input);
  inputWrap.appendChild(sendBtn);
  var foot = el("div", { "class": "sb-foot", text: "Enter 发送 · Shift+Enter 换行 · 独立会话，不影响主对话" });
  composer.appendChild(inputWrap);
  composer.appendChild(foot);

  panel.appendChild(header);
  panel.appendChild(opts);
  panel.appendChild(body);
  panel.appendChild(composer);

  var fab = el("button", {
    type: "button",
    "aria-label": "打开侧边快速提问",
    title: "侧边快速提问",
    html: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><path d="M8 9h8M8 13h5"></path></svg>'
  });
  fab.setAttribute("data-dsh-sidechat-fab", "");

  return {
    panel: panel, fab: fab, body: body, input: input, sendBtn: sendBtn,
    status: status, presetSelect: presetSelect, ctxCheck: ctxCheck,
    newBtn: newBtn, clearBtn: clearBtn, collapseBtn: collapseBtn,
    state: state
  };
}

function setStatus(ui, mode, text) {
  ui.status.dataset.state = mode;
  ui.status.querySelector(".sb-status-text").textContent = text;
}
function setBusy(ui, busy) {
  if (busy) {
    ui.sendBtn.textContent = "停止";
    ui.sendBtn.dataset.mode = "stop";
  } else {
    ui.sendBtn.textContent = "发送";
    ui.sendBtn.removeAttribute("data-mode");
  }
}

// ------------------------------------------------------------------
// 应用逻辑
// ------------------------------------------------------------------
function boot() {
  // 防重复挂载：与 dist 静态注入版共存时只保留先挂载的一方
  if (window[MOUNT_FLAG] || document.querySelector("[data-dsh-sidechat]")) return null;

  var ui = createPanel();
  window[MOUNT_FLAG] = true;

  var styleEl = el("style", { type: "text/css", html: typeof SIDECHAT_CSS === "string" ? SIDECHAT_CSS : "" });
  styleEl.setAttribute("data-dsh-sidechat-css", "");
  document.head.appendChild(styleEl);
  document.body.appendChild(ui.panel);
  document.body.appendChild(ui.fab);

  var transcript = new Transcript(ui.body);
  var state = ui.state;

  var sessionId = typeof state.sessionId === "string" ? state.sessionId : null;
  var busy = false;
  var follow = null;
  var pendingTexts = [];
  var panelOpen = state.open === true;

  function applyOpen() {
    ui.panel.dataset.open = String(panelOpen);
    ui.fab.dataset.open = String(panelOpen);
    saveState({ open: panelOpen });
    if (panelOpen) ui.input.focus();
  }
  function setOpen(next) {
    panelOpen = next;
    applyOpen();
  }
  ui.fab.addEventListener("click", function () { setOpen(true); });
  ui.collapseBtn.addEventListener("click", function () { setOpen(false); });

  ui.ctxCheck.addEventListener("change", function () {
    saveState({ withContext: ui.ctxCheck.checked });
  });
  ui.presetSelect.addEventListener("change", function () {
    saveState({ presetId: ui.presetSelect.value });
  });

  transcript.note("欢迎使用侧边快速提问：这里是一个独立会话，可以随时就当前话题提小问题，不会影响主对话。");

  // ---- 预设列表 ----
  sessionApi.presets().then(function (value) {
    var presets = value && Array.isArray(value.presets) ? value.presets : [];
    ui.presetSelect.replaceChildren(el("option", { value: "", text: "默认" }));
    var defaultId = "";
    for (var i = 0; i < presets.length; i++) {
      var p = presets[i];
      if (p.broken) continue;
      var opt = el("option", { value: p.id, text: p.name || p.id });
      if (p.isDefault) { defaultId = p.id; }
      ui.presetSelect.appendChild(opt);
    }
    if (typeof state.presetId === "string" && state.presetId) ui.presetSelect.value = state.presetId;
    else ui.presetSelect.value = defaultId;
  }).catch(function () {
    /* 预设接口不可用：保持默认 */
  });

  // ---- 跟随流（会话级，懒启动） ----
  function ensureFollow() {
    if (follow) return follow.ready;
    if (!sessionId) return Promise.reject(new Error("没有可用的侧边会话"));
    follow = new Follow(sessionId, transcript, {
      onUserMessage: function (ev) {
        if (pendingTexts.length > 0) {
          pendingTexts.shift();
          var pendings = ui.body.querySelectorAll(".sb-row-user.sb-pending");
          if (pendings.length > 0) pendings[0].remove();
        }
        transcript.appendUserDisplay(ev.data);
      },
      onTurnStart: function () {
        setStatus(ui, "busy", "回答中…");
      },
      onTurnEnd: function () {
        busy = false;
        setBusy(ui, false);
        setStatus(ui, "ok", pendingTexts.length > 0 ? "已排队" : "空闲");
      },
      onHeader: function (header) {
        if (header && typeof header.id === "string") {
          sessionId = header.id;
          saveState({ sessionId: sessionId });
        }
      },
      onTitle: function () { /* 标题由宿主会话列表管理 */ },
      onFollowReady: function () {
        if (!busy) setStatus(ui, "ok", "空闲");
      },
      onFollowError: function (error) {
        sessionId = null;
        saveState({ sessionId: null });
        follow = null;
        setStatus(ui, "offline", "会话已失效");
        transcript.error("侧边会话已失效：" + (error && error.message ? error.message : "未知错误") + "。下一条提问将自动新建会话。");
      },
      onFollowLost: function () {
        setStatus(ui, "offline", "重连中…");
      }
    });
    follow.start();
    return follow.ready;
  }

  // ---- 发送 ----
  function ask() {
    var question = ui.input.value.trim();
    if (!question) return;
    if (busy) { sendStop(); return; }
    var withContext = ui.ctxCheck.checked;
    var presetId = ui.presetSelect.value || "";
    var content = buildPromptContent(question, withContext);
    var requestId = uuid();
    ui.input.value = "";
    ui.input.style.height = "";

    var pendingRow = el("div", {
      "class": "sb-row sb-row-user sb-pending",
      text: question
    });
    ui.body.appendChild(pendingRow);
    transcript.scroll(true);
    pendingTexts.push(question);

    setStatus(ui, "busy", "排队中…");

    var ensure = sessionId ? ensureFollow() : createSession(presetId);
    ensure.then(function () {
      var tz = "UTC";
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch (_e) { /* noop */ }
      return sessionApi.prompt({
        requestId: requestId,
        sessionId: sessionId,
        mode: "queue",
        content: content,
        clientTimeZone: tz
      });
    }).then(function () {
      busy = true;
      setBusy(ui, true);
    }).catch(function (error) {
      var idx = pendingTexts.indexOf(question);
      if (idx !== -1) pendingTexts.splice(idx, 1);
      if (pendingRow.parentNode) pendingRow.remove();
      busy = false;
      setBusy(ui, false);
      setStatus(ui, "offline", "出错");
      transcript.error("发送失败：" + (error && error.message ? error.message : error));
    });

    function createSession(preset) {
      var opts = {};
      if (preset) opts.agentPreset = preset;
      return sessionApi.create(opts).then(function (value) {
        sessionId = value && value.sessionId;
        if (!sessionId) throw new Error("服务端未返回会话 ID");
        saveState({ sessionId: sessionId });
        return ensureFollow();
      });
    }
  }

  function sendStop() {
    if (!sessionId) { busy = false; setBusy(ui, false); return; }
    sessionApi.cancel(sessionId).catch(function (error) {
      transcript.error("停止失败：" + (error && error.message ? error.message : error));
    });
    setStatus(ui, "busy", "正在停止…");
  }
  ui.sendBtn.addEventListener("click", ask);
  // 输入框随内容自动增高（高度上限由 CSS 的 max-height 控制）
  ui.input.addEventListener("input", function () {
    ui.input.style.height = "auto";
    ui.input.style.height = Math.min(ui.input.scrollHeight, 150) + "px";
  });
  ui.input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      ask();
    }
  });

  ui.clearBtn.addEventListener("click", function () {
    transcript.clear();
    transcript.note("面板已清空（侧边会话内容保留在会话中）。");
  });
  ui.newBtn.addEventListener("click", function () {
    if (follow) { follow.stop(); follow = null; }
    sessionId = null;
    saveState({ sessionId: null });
    busy = false;
    setBusy(ui, false);
    pendingTexts.length = 0;
    transcript.reset();
    setStatus(ui, "ok", "空闲");
    transcript.note("已开始新话题。下一条提问将自动创建新的侧边会话。");
  });

  // ---- 若之前有会话，恢复历史 ----
  if (sessionId) {
    ensureFollow().catch(function () {
      /* 失败已由 onFollowError 提示并清理 */
    });
  } else {
    setStatus(ui, "ok", "空闲");
  }

  applyOpen();
  console.info("[dsh-quick-ask] 侧边快速提问面板已加载");

  // ---- 卸载器 ----
  return function dispose() {
    if (follow) follow.stop();
    if (ui.panel.parentNode) ui.panel.remove();
    if (ui.fab.parentNode) ui.fab.remove();
    if (styleEl.parentNode) styleEl.remove();
    try { delete window[MOUNT_FLAG]; } catch (_e) { window[MOUNT_FLAG] = false; }
  };
}

// ------------------------------------------------------------------
// 插件入口
// ------------------------------------------------------------------
var inject = [];
function apply() {
  try {
    return boot();
  } catch (error) {
    console.error("[dsh-quick-ask] 启动失败：", error);
    return undefined;
  }
}

exports.apply = apply;
exports.inject = inject;
