window.__ModuleLoader__.load({
  id: 'dsh-afuli-toolkit',
  factory: (require) => {
    'use strict';
    const voicePlugin = (() => {
    'use strict';

    const react = require('react');
    const HUD_ID = 'dsh-voice-autoenhance-hud';
    const CONFIG_KEY = 'dsh-voice-continuous:config';
    const CONFIG_DEFAULTS = {
      chunkSeconds: 25,
      maxChunkSeconds: 35,
      silenceMs: 1000,
      silenceThreshold: 0.01,
      maxRetries: 2,
      language: 'auto',
      revisionMode: false,
      spaceHoldMs: 300,
      spaceHoldVersion: 2,
      chunkCapVersion: 2,
      segmentationVersion: 3,
    };

    function clamp(value, min, max, fallback) {
      return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    }

    const VOICE_CORRECTIONS_KEY = 'dsh-voice-continuous:corrections:v1';
    const VOICE_LEARNED_KEY = 'dsh-voice-continuous:learned-corrections:v1';
    const REVISION_EVENT = 'dsh-voice-continuous:revisions-changed';
    const REVISION_CONTEXT_LENGTH = 4;
    const REVISION_OFF_MIGRATION_KEY = 'dsh-voice-continuous:revision-mode-off-v1';
    // Generic, unambiguous field-term fixes. Personal names/companies live only in localStorage.
    const VOICE_CORRECTIONS = [
      ["MCPA", "MCP"],
      ["MCC", "MLCC"],
      ["储能电机质陶瓷", "储能介质陶瓷"],
      ["不能电介质陶瓷", "储能介质陶瓷"],
      ["微波级陶瓷", "微波介质陶瓷"],
      ["MCC 精细粉体", "MLCC 精细粉体"],
      ["宽金带半导体", "宽禁带半导体"],
      ["宽进来半导体", "宽禁带半导体"],
      ["界灭热管理", "界面热管理"],
      ["辐射智能涂料", "辐射制冷涂料"],
      ["物能仓储", "物流仓储"],
      ["自主事业平台", "自主实验平台"],
      ["自实平台", "自主实验平台"],
      ["智人体", "智能体"],
      ["多智人体系统", "多智能体系统"],
      ["多智人体框架", "多智能体框架"],
      ["数据管系", "数据管道"],
      ["狩猎句化", "收敛规划"],
      ["可验任性", "技术可验证性"],
      ["持续付会", "持续付费"],
      ["DC哈尼斯", "DSH"],
      ["dhoney", "DSH"],
      ["特别栏", "侧边栏"],
      ["MG文档", "Markdown 文档"],
      ["快捷界", "快捷键"],
      ["findall", "find-all"],
      ["烦盗尔", "find-all"],
      ["pick talk", "quick-toc"],
      ["two kit", "toolkit"],
      ["geit", "GitHub"],
      ["fo号壳", "fork"],
      ["fok", "fork"],
      ["contrl", "Ctrl"],
      ["conttrol", "Ctrl"],
      ["cttrol", "Ctrl"],
    ];

    function loadVoiceCorrections() {
      const corrections = new Map(VOICE_CORRECTIONS);
      for (const entry of loadLearnedCorrections()) {
        corrections.set(entry.wrong, entry.correct);
      }
      try {
        const raw = localStorage.getItem(VOICE_CORRECTIONS_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          const extra = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.replacements) ? parsed.replacements : [];
          for (const entry of extra) {
            if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') {
              corrections.set(entry[0], entry[1]);
            } else if (entry && typeof entry.wrong === 'string' && typeof entry.correct === 'string') {
              corrections.set(entry.wrong, entry.correct);
            }
          }
        }
      } catch {
        /* Ignore a broken local correction table and keep the built-in one. */
      }
      return Array.from(corrections.entries())
        .filter(([wrong, correct]) => wrong.length > 0 && correct.length > 0 && wrong !== correct)
        .sort((left, right) => right[0].length - left[0].length);
    }

    function loadLearnedCorrections() {
      try {
        const raw = localStorage.getItem(VOICE_LEARNED_KEY);
        if (raw === null) return [];
        const parsed = JSON.parse(raw);
        const entries = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.replacements) ? parsed.replacements : [];
        const byWrong = new Map();
        for (const entry of entries) {
          const wrong = Array.isArray(entry) ? entry[0] : entry && entry.wrong;
          const correct = Array.isArray(entry) ? entry[1] : entry && entry.correct;
          if (typeof wrong !== 'string' || typeof correct !== 'string') continue;
          const cleanWrong = wrong.trim();
          const cleanCorrect = correct.trim();
          if (cleanWrong === '' || cleanCorrect === '' || cleanWrong === cleanCorrect) continue;
          byWrong.set(cleanWrong, {
            wrong: cleanWrong,
            correct: cleanCorrect,
            at: entry && Number.isFinite(entry.at) ? entry.at : 0,
          });
        }
        return Array.from(byWrong.values());
      } catch {
        return [];
      }
    }

    function saveLearnedCorrections(entries) {
      try {
        localStorage.setItem(VOICE_LEARNED_KEY, JSON.stringify(entries));
        return true;
      } catch {
        return false;
      }
    }

    function notifyRevisionsChanged() {
      try {
        window.dispatchEvent(new Event(REVISION_EVENT));
      } catch {
        /* 界面订阅失败不影响词条保存 */
      }
    }

    function learnRevisionPair(wrong, correct) {
      const from = String(wrong || '').trim();
      const to = String(correct || '').trim();
      if (from.length < 2 || to.length === 0 || from === to) return false;
      if (from.length > 200 || to.length > 200) return false;
      if (!/[\p{L}\p{N}]/u.test(from) || !/[\p{L}\p{N}]/u.test(to)) return false;
      if (loadVoiceCorrections().some(([knownWrong, knownCorrect]) => knownWrong === from && knownCorrect === to)) {
        return false;
      }
      let entries = loadLearnedCorrections().filter((entry) => (
        entry.wrong !== from && !(entry.wrong === to && entry.correct === from)
      ));
      entries.push({ wrong: from, correct: to, at: Date.now() });
      if (entries.length > 300) entries = entries.slice(-300);
      const saved = saveLearnedCorrections(entries);
      if (saved) notifyRevisionsChanged();
      return saved;
    }

    function clearLearnedCorrections() {
      try {
        localStorage.removeItem(VOICE_LEARNED_KEY);
      } catch {
        /* ignore */
      }
      notifyRevisionsChanged();
      return true;
    }

    function escapeVoiceCorrection(text) {
      return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // Short Chinese error strings that are prefixes of ordinary words must not fire mid-word.
    const VOICE_CORRECTION_BLOCK_AFTER = new Map([
      ['特别栏', '目'],
      ['快捷界', '面'],
      ['数据管系', '统'],
    ]);

    function applyVoiceCorrections(text) {
      let corrected = typeof text === 'string' ? text : '';
      for (const [wrong, correct] of loadVoiceCorrections()) {
        const blockedSuffix = VOICE_CORRECTION_BLOCK_AFTER.get(wrong);
        const suffix = blockedSuffix ? `|${escapeVoiceCorrection(blockedSuffix)}` : '';
        // Latin acronyms/words only replace as whole tokens; Chinese terms still work next to Han text.
        const pattern = new RegExp(`(?<![A-Za-z0-9_])${escapeVoiceCorrection(wrong)}(?![A-Za-z0-9_]${suffix})`, 'g');
        corrected = corrected.replace(pattern, () => correct);
      }
      return corrected;
    }

    // Spoken symbols (direct mode). Only slash is registered for now.
    // Keep "反斜杠" literal because it is a different symbol and is not registered.
    function applySpokenSymbols(text) {
      if (typeof text !== 'string') return '';
      return text.replace(/正斜杠|(?<!反)斜杠/g, '/');
    }

    function loadConfig() {
      const config = { ...CONFIG_DEFAULTS };
      let migrated = false;
      try {
        const raw = localStorage.getItem(CONFIG_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            config.chunkSeconds = clamp(parsed.chunkSeconds, 5, 120, config.chunkSeconds);
            config.maxChunkSeconds = clamp(parsed.maxChunkSeconds, config.chunkSeconds, 120, config.maxChunkSeconds);
            config.silenceMs = clamp(parsed.silenceMs, 200, 5000, config.silenceMs);
            config.silenceThreshold = clamp(parsed.silenceThreshold, 0.001, 0.2, config.silenceThreshold);
            config.maxRetries = clamp(parsed.maxRetries, 0, 5, config.maxRetries);
            if (typeof parsed.language === 'string' && parsed.language.trim() !== '') {
              config.language = parsed.language.trim();
            }
            if (typeof parsed.revisionMode === 'boolean') {
              config.revisionMode = parsed.revisionMode;
            }
            config.spaceHoldMs = clamp(parsed.spaceHoldMs, 250, 1500, config.spaceHoldMs);
            if (parsed.spaceHoldVersion !== 2) {
              if (parsed.spaceHoldMs === undefined || parsed.spaceHoldMs === 500) {
                config.spaceHoldMs = 300;
              }
              config.spaceHoldVersion = 2;
              migrated = true;
            }
            if (parsed.segmentationVersion !== 3) {
              // v2 -> v3 tuning: only migrate values that were still the old
              // defaults (30 s target / 1500 ms pause). Keep deliberate custom values.
              migrated = true;
              if (parsed.segmentationVersion === 2) {
                if (parsed.chunkSeconds === undefined || parsed.chunkSeconds === 30) {
                  config.chunkSeconds = CONFIG_DEFAULTS.chunkSeconds;
                }
                if (parsed.silenceMs === undefined || parsed.silenceMs === 1500) {
                  config.silenceMs = CONFIG_DEFAULTS.silenceMs;
                }
              } else {
                // Legacy configs treated chunkSeconds as a hard cap and cut
                // after 700 ms of silence; move them to the pause-targeted scheme.
                if (parsed.chunkSeconds === undefined || parsed.chunkSeconds === 30) {
                  config.chunkSeconds = CONFIG_DEFAULTS.chunkSeconds;
                }
                if (parsed.silenceMs === undefined || parsed.silenceMs === 700 || parsed.silenceMs === 1500) {
                  config.silenceMs = CONFIG_DEFAULTS.silenceMs;
                }
              }
              config.maxChunkSeconds = Math.max(CONFIG_DEFAULTS.maxChunkSeconds, config.chunkSeconds);
              config.segmentationVersion = 3;
            }
            if (parsed.chunkCapVersion !== 2) {
              if (parsed.maxChunkSeconds === undefined || parsed.maxChunkSeconds === 45) {
                config.maxChunkSeconds = 35;
              }
              config.chunkCapVersion = 2;
              migrated = true;
            }
          }
        }
      } catch {
        /* 配置损坏则用默认值 */
      }
      if (config.maxChunkSeconds < config.chunkSeconds) config.maxChunkSeconds = config.chunkSeconds;
      if (migrated) {
        try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch { /* ignore */ }
      }
      return config;
    }

    const config = loadConfig();

    // ------------------------------------------------------------------
    // 输入框桥：拿到 DSH 官方的 inputActions / 当前草稿
    // ------------------------------------------------------------------
    let inputActions = null;
    let latestDraft = '';
    let pendingRevisionBaseline = null;
    let revisionSession = null;
    let revisionPendingText = null;
    let revisionTimer = null;
    let activityMessage = '';
    const uiListeners = new Set();
    const STYLE_ID = 'dsh-voice-continuous-style';

    function VoiceBridge(props) {
      let observedDraft = null;
      try {
        if (props) {
          if (props.inputActions) inputActions = props.inputActions;
          if (typeof props.useInput === 'function') {
            const draft = props.useInput((state) => (state && typeof state.draft === 'string' ? state.draft : ''));
            if (typeof draft === 'string') {
              latestDraft = draft;
              observedDraft = draft;
            }
          }
        }
      } catch {
        /* 桥接失败时退回 DOM 写入 */
      }
      react.useEffect(() => {
        if (typeof observedDraft === 'string') {
          latestDraft = observedDraft;
          observeRevisionDraft(observedDraft);
        }
      }, [observedDraft]);
      return null;
    }

    function notifyUi() {
      for (const listener of Array.from(uiListeners)) {
        try {
          listener();
        } catch {
          /* 单个订阅者失败不影响其他 UI */
        }
      }
    }

    function clearRevisionTimer() {
      if (revisionTimer !== null) {
        clearTimeout(revisionTimer);
        revisionTimer = null;
      }
    }

    function inferRevisionPairs(oldText, newText) {
      if (typeof oldText !== 'string' || typeof newText !== 'string' || oldText === newText) return [];
      let prefix = 0;
      while (prefix < oldText.length && prefix < newText.length && oldText[prefix] === newText[prefix]) prefix++;
      let suffix = 0;
      while (
        suffix < oldText.length - prefix && suffix < newText.length - prefix
        && oldText[oldText.length - 1 - suffix] === newText[newText.length - 1 - suffix]
      ) suffix++;
      const oldLength = oldText.length - prefix - suffix;
      const newLength = newText.length - prefix - suffix;
      const oldMiddle = oldText.slice(prefix, oldText.length - suffix);
      const newMiddle = newText.slice(prefix, newText.length - suffix);
      let hunks = [];
      if (oldLength === 0) {
        hunks = [{ oldStart: prefix, oldEnd: prefix, newStart: prefix, newEnd: prefix + newLength }];
      } else if (newLength === 0) {
        hunks = [{ oldStart: prefix, oldEnd: prefix + oldLength, newStart: prefix, newEnd: prefix }];
      } else if (oldMiddle.length * newMiddle.length > 400000) {
        hunks = [{
          oldStart: prefix, oldEnd: oldText.length - suffix,
          newStart: prefix, newEnd: newText.length - suffix,
        }];
      } else {
        const oldCount = oldMiddle.length;
        const newCount = newMiddle.length;
        const dp = Array.from({ length: oldCount + 1 }, () => new Uint32Array(newCount + 1));
        for (let i = oldCount - 1; i >= 0; i--) {
          const row = dp[i];
          const next = dp[i + 1];
          for (let j = newCount - 1; j >= 0; j--) {
            row[j] = oldMiddle[i] === newMiddle[j]
              ? next[j + 1] + 1
              : Math.max(next[j], row[j + 1]);
          }
        }
        let i = 0;
        let j = 0;
        let oldRunStart = 0;
        let newRunStart = 0;
        while (i < oldCount && j < newCount) {
          if (oldMiddle[i] === newMiddle[j]) {
            if (i > oldRunStart || j > newRunStart) {
              hunks.push({
                oldStart: prefix + oldRunStart, oldEnd: prefix + i,
                newStart: prefix + newRunStart, newEnd: prefix + j,
              });
            }
            i++;
            j++;
            oldRunStart = i;
            newRunStart = j;
          } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
          else j++;
        }
        if (oldCount > oldRunStart || newCount > newRunStart) {
          hunks.push({
            oldStart: prefix + oldRunStart, oldEnd: prefix + oldCount,
            newStart: prefix + newRunStart, newEnd: prefix + newCount,
          });
        }
      }
      const merged = [];
      for (const hunk of hunks) {
        const previous = merged[merged.length - 1];
        if (
          previous
          && hunk.oldStart - previous.oldEnd < REVISION_CONTEXT_LENGTH * 2
          && hunk.newStart - previous.newEnd < REVISION_CONTEXT_LENGTH * 2
        ) {
          previous.oldEnd = hunk.oldEnd;
          previous.newEnd = hunk.newEnd;
        } else {
          merged.push({ ...hunk });
        }
      }
      const pairs = [];
      const seen = new Set();
      for (const hunk of merged) {
        const left = Math.min(REVISION_CONTEXT_LENGTH, hunk.oldStart, hunk.newStart);
        const right = Math.min(
          REVISION_CONTEXT_LENGTH,
          oldText.length - hunk.oldEnd,
          newText.length - hunk.newEnd,
        );
        const wrong = oldText.slice(hunk.oldStart - left, hunk.oldEnd + right).trim();
        const correct = newText.slice(hunk.newStart - left, hunk.newEnd + right).trim();
        if (wrong.length < 2 || correct.length === 0 || wrong === correct) continue;
        if (wrong.length > 200 || correct.length > 200) continue;
        if (!/[\p{L}\p{N}]/u.test(wrong) || !/[\p{L}\p{N}]/u.test(correct)) continue;
        const key = wrong + '\u0000' + correct;
        if (seen.has(key)) continue;
        seen.add(key);
        pairs.push({ wrong, correct });
        if (pairs.length >= 8) break;
      }
      return pairs;
    }

    function shortenRevisionText(text) {
      return text.replace(/\s+/g, ' ').length > 30 ? text.replace(/\s+/g, ' ').slice(0, 29) + '…' : text.replace(/\s+/g, ' ');
    }

    function processRevisionChange(target) {
      const session = revisionSession;
      if (session === null || typeof target !== 'string' || target === session.text) return;
      if (!config.revisionMode) return;
      const pairs = inferRevisionPairs(session.text, target);
      if (pairs.length === 0) return;
      let learned = 0;
      let first = null;
      for (const pair of pairs) {
        if (learnRevisionPair(pair.wrong, pair.correct)) {
          learned++;
          if (first === null) first = pair;
        }
      }
      session.text = target;
      if (learned > 0 && first !== null) {
        let summary = '已记录修订：' + shortenRevisionText(first.wrong) + ' → ' + shortenRevisionText(first.correct);
        if (learned > 1) summary += '（共 ' + learned + ' 条）';
        setHud(summary, 3200);
      }
    }

    function flushRevisionPending() {
      clearRevisionTimer();
      if (revisionSession !== null && revisionPendingText !== null) {
        processRevisionChange(revisionPendingText);
      }
      revisionPendingText = null;
    }

    function stopRevisionTracking(flush) {
      if (flush) flushRevisionPending();
      else {
        clearRevisionTimer();
        revisionPendingText = null;
      }
      revisionSession = null;
      pendingRevisionBaseline = null;
    }

    function observeRevisionDraft(draft) {
      if (typeof draft !== 'string') return;
      latestDraft = draft;
      if (!config.revisionMode) return;
      if (pendingRevisionBaseline !== null) {
        const baseline = pendingRevisionBaseline;
        if (draft.length < baseline.end || draft.slice(baseline.start, baseline.end) !== baseline.text) return;
        pendingRevisionBaseline = null;
        revisionSession = {
          prefix: draft.slice(0, baseline.start),
          suffix: draft.slice(baseline.end),
          text: baseline.text,
        };
      }
      const session = revisionSession;
      if (session === null) return;
      if (draft === '') {
        flushRevisionPending();
        revisionSession = null;
        return;
      }
      if (
        draft.length < session.prefix.length + session.suffix.length
        || !draft.startsWith(session.prefix)
        || !draft.endsWith(session.suffix)
      ) {
        flushRevisionPending();
        revisionSession = null;
        return;
      }
      const region = draft.slice(session.prefix.length, draft.length - session.suffix.length);
      if (region === session.text) {
        clearRevisionTimer();
        revisionPendingText = null;
        return;
      }
      revisionPendingText = region;
      clearRevisionTimer();
      revisionTimer = window.setTimeout(() => {
        revisionTimer = null;
        const target = revisionPendingText;
        revisionPendingText = null;
        if (target !== null) processRevisionChange(target);
      }, 1000);
    }

    function queueRevisionTracking(insertions, text) {
      clearRevisionTimer();
      revisionSession = null;
      revisionPendingText = null;
      pendingRevisionBaseline = null;
      if (
        !config.revisionMode
        || !insertions || insertions.valid !== true
        || typeof text !== 'string' || text.length === 0
      ) return;
      pendingRevisionBaseline = { start: insertions.start, end: insertions.end, text };
      observeRevisionDraft(latestDraft);
    }

    function registerBridge(ctx) {
      try {
        const slots = typeof ctx.get === 'function' ? ctx.get('slots') : undefined;
        const registry = slots !== undefined ? slots : ctx.slots;
        if (registry === undefined || registry === null || typeof registry.inject !== 'function') return;
        registry.inject('conversation.input.right', () => registry.register(
          {
            name: 'conversation.input.right',
            id: 'voice-continuous-bridge',
            order: 20,
          },
          VoiceBridge,
        ));
        registry.inject('conversation.input.activity', () => registry.register(
          {
            name: 'conversation.input.activity',
            id: 'voice-continuous-activity',
            order: 20,
            priority: -10,
          },
          VoiceActivity,
        ));
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[voice-continuous] input bridge unavailable', error);
        }
      }
    }

    function ensureStyle() {
      let style = document.getElementById(STYLE_ID);
      if (style === null) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        document.head.appendChild(style);
      }
      style.textContent = [
        '.dsh-vc-trigger{flex:none;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#8a8f98);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}',
        '.dsh-vc-trigger:hover{background:var(--dsw-alias-interactive-bg-hover-solid,rgba(127,127,127,.12));}',
        '.dsh-vc-row{display:flex;align-items:center;gap:12px;width:100%;min-width:0;min-height:34px;}',
        '.dsh-vc-wave{width:0;min-width:24px;height:24px;flex:1;display:block;color:var(--dsw-alias-label-secondary,#8a8f98);}',
        '.dsh-vc-msg{min-width:0;flex:1;color:var(--dsw-alias-label-secondary,#8a8f98);font-size:12px;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
        '.dsh-vc-stop{flex:none;width:32px;height:32px;padding:0;border:0;border-radius:50%;background:var(--dsw-specific-selector,rgba(127,127,127,.14));color:var(--dsw-alias-label-secondary,#8a8f98);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}',
        '.dsh-vc-stop:hover{background:var(--dsw-alias-interactive-bg-hover-solid,rgba(127,127,127,.22));}',
        '.dsh-vc-q-ui{display:flex;align-items:center;gap:4px;flex:none;min-width:0;font-size:12px;line-height:1.45;color:var(--dsw-alias-label-secondary,#8a8f98);}',
        '.dsh-vc-q-ui[data-layout="inline"]{align-self:center;margin-left:4px;}',
        '.dsh-vc-q-ui[data-layout="block"]{margin:4px 12px 0;justify-content:flex-end;flex-wrap:wrap;}',
        '.dsh-vc-q-btn{flex:none;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#8a8f98);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;}',
        '.dsh-vc-q-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
        '.dsh-vc-q-btn:disabled{opacity:.45;cursor:default;}',
        '.dsh-vc-q-ui[data-mode="recording"] .dsh-vc-q-btn{background:var(--dsw-specific-selector,rgba(127,127,127,.14));}',
        '.dsh-vc-q-status{min-width:0;max-width:260px;white-space:normal;overflow-wrap:anywhere;text-align:right;}',
        '.dsh-vc-q-status[hidden]{display:none;}',
        '.dsh-vc-q-ui[data-tone="error"] .dsh-vc-q-status{color:var(--dsw-alias-state-danger-primary,#d93026);}',
        '.dsh-vc-q-ui[data-tone="success"] .dsh-vc-q-status{color:var(--dsw-alias-state-success-primary,#1f9d55);}',
        '.dsh-vc-revision-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2);}',
        '.dsh-vc-revision-copy{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:4px;}',
        '.dsh-vc-revision-title{font-size:14px;font-weight:400;line-height:22px;color:var(--dsw-alias-label-primary);}',
        '.dsh-vc-revision-desc{font-size:12px;font-weight:400;line-height:18px;color:var(--dsw-alias-label-tertiary);}',
        '.dsh-vc-revision-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px 10px;}',
        '.dsh-vc-revision-check{display:inline-flex;align-items:center;gap:6px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);white-space:nowrap;}',
        '.dsh-vc-revision-count{font-size:12px;line-height:20px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;}',
        '.dsh-vc-revision-clear{height:32px;box-sizing:border-box;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;}',
        '.dsh-vc-revision-clear:disabled{opacity:.45;cursor:default;}',
        '.dsh-vc-revision-clear:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover);}',
      ].join('');
    }

    function setRevisionModeEnabled(enabled) {
      const next = enabled === true;
      config.revisionMode = next;
      try {
        localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
      } catch {
        /* 无法持久化时仍应用本次设置 */
      }
      if (!next) stopRevisionTracking(false);
      notifyRevisionsChanged();
      return next;
    }

    function migrateRevisionModeOff() {
      try {
        if (localStorage.getItem(REVISION_OFF_MIGRATION_KEY) === '1') return;
      } catch {
        return;
      }
      try {
        if (config.revisionMode) setRevisionModeEnabled(false);
        clearLearnedCorrections();
        if (loadConfig().revisionMode === false) {
          localStorage.setItem(REVISION_OFF_MIGRATION_KEY, '1');
        }
      } catch {
        /* 迁移失败不阻塞语音输入 */
      }
    }

    function VoiceRevisionSettingRow() {
      const [snapshot, setSnapshot] = react.useState(() => ({
        enabled: config.revisionMode === true,
        count: loadLearnedCorrections().length,
      }));
      react.useEffect(() => {
        const refresh = () => setSnapshot({
          enabled: config.revisionMode === true,
          count: loadLearnedCorrections().length,
        });
        window.addEventListener(REVISION_EVENT, refresh);
        window.addEventListener('storage', refresh);
        refresh();
        return () => {
          window.removeEventListener(REVISION_EVENT, refresh);
          window.removeEventListener('storage', refresh);
        };
      }, []);
      const toggle = (event) => {
        const enabled = setRevisionModeEnabled(event.target.checked);
        setSnapshot({ enabled, count: loadLearnedCorrections().length });
      };
      const clear = () => {
        clearLearnedCorrections();
        setSnapshot({ enabled: config.revisionMode === true, count: loadLearnedCorrections().length });
      };
      return react.createElement(
        'div',
        { className: 'dsh-vc-revision-row' },
        react.createElement(
          'div',
          { key: 'copy', className: 'dsh-vc-revision-copy' },
          react.createElement('div', { className: 'dsh-vc-revision-title' }, '语音修订模式'),
          react.createElement(
            'div',
            { className: 'dsh-vc-revision-desc' },
            '录音转写写入后，直接修改输入框里的本次转写文字并停顿约 1 秒，改动会自动记成「错误 → 修正」，用于之后的转写。词条只保存在本机。',
          ),
        ),
        react.createElement(
          'div',
          { key: 'controls', className: 'dsh-vc-revision-controls' },
          react.createElement(
            'label',
            { className: 'dsh-vc-revision-check' },
            react.createElement('input', { type: 'checkbox', checked: snapshot.enabled, onChange: toggle }),
            '开启',
          ),
          react.createElement('span', { className: 'dsh-vc-revision-count' }, '已学习 ' + snapshot.count + ' 条'),
          react.createElement('button', {
            type: 'button',
            className: 'dsh-vc-revision-clear',
            disabled: snapshot.count === 0,
            onClick: clear,
          }, '清空学习记录'),
        ),
      );
    }

    function setupVoiceRevisionSettings(ctx) {
      try {
        const slots = typeof ctx.get === 'function' ? ctx.get('slots') : undefined;
        if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') return;
        slots.inject('settings.general.group.interaction.item', () => slots.register({
          name: 'settings.general.group.interaction.item',
          id: 'voice-autoenhance-revision-mode',
          order: 50,
        }, VoiceRevisionSettingRow));
      } catch (error) {
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[voice-continuous] revision settings unavailable', error);
        }
      }
    }

    const MIC_SVG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0"/><path d="M12 18v3"/><path d="M8 21h8"/></svg>';
    const STOP_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4" y="4" width="8" height="8" rx="1.5" fill="currentColor"/></svg>';

    function ContinuousWaveform({ active }) {
      const ref = react.useRef(null);
      react.useEffect(() => {
        const svg = ref.current;
        if (svg === null) return undefined;
        const bars = Array.from(svg.querySelectorAll('line')).reverse().map((element) => ({ element, level: 0 }));
        let frame;
        let previous = -Infinity;
        const draw = (now) => {
          if (now - previous >= 50) {
            previous = now;
            let next = active ? readAmplitude() : 0;
            for (const bar of bars) {
              const previousLevel = bar.level;
              bar.level = next;
              next = previousLevel;
              const height = 1 + Math.min(1, bar.level * 5) * 17;
              bar.element.setAttribute('y1', String(20 - height));
              bar.element.setAttribute('y2', String(20 + height));
            }
          }
          frame = requestAnimationFrame(draw);
        };
        frame = requestAnimationFrame(draw);
        return () => cancelAnimationFrame(frame);
      }, [active]);
      return react.createElement(
        'svg',
        {
          ref,
          className: 'dsh-vc-wave',
          viewBox: '0 0 640 40',
          preserveAspectRatio: 'none',
          role: 'img',
          'aria-label': '录音波形',
        },
        Array.from({ length: 80 }, (_, index) => react.createElement('line', {
          key: index,
          x1: index * 8 + 4,
          x2: index * 8 + 4,
          y1: 19,
          y2: 21,
          stroke: 'currentColor',
          strokeWidth: 3,
          strokeLinecap: 'round',
          opacity: 0.25 + index / 120,
        })),
      );
    }

    function VoiceActivity(props) {
      const [, setTick] = react.useState(0);
      const onActiveChange = props && typeof props.onActiveChange === 'function' ? props.onActiveChange : null;
      const expanded = phase !== 'idle';
      react.useLayoutEffect(() => {
        if (onActiveChange !== null) onActiveChange(expanded);
        return () => {
          if (onActiveChange !== null) onActiveChange(false);
        };
      }, [expanded, onActiveChange]);
      react.useEffect(() => {
        const listener = () => setTick((value) => value + 1);
        uiListeners.add(listener);
        return () => {
          uiListeners.delete(listener);
        };
      }, []);

      // Like DSH's native composer toolbar buttons, keep focus (and therefore
      // Lexical's caret) in the editor when the voice button is pressed with
      // the pointer. Otherwise the async transcription is inserted while the
      // editor is blurred and DSH skips the DOM selection update.
      const keepComposerFocus = (event) => {
        if (event.button === undefined || event.button === 0) event.preventDefault();
      };

      if (phase === 'idle') {
        return react.createElement(
          'button',
          {
            type: 'button',
            className: 'dsh-vc-trigger',
            'aria-label': '开始连续语音输入',
            title: '开始连续语音输入（Alt+M）',
            onMouseDown: keepComposerFocus,
            onClick: (event) => {
              event.preventDefault();
              toggle();
            },
          },
          react.createElement('span', { 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: MIC_SVG } }),
        );
      }

      const recording = phase === 'recording';
      return react.createElement(
        'div',
        { className: 'dsh-vc-row' },
        react.createElement(ContinuousWaveform, { active: recording }),
        react.createElement('span', { className: 'dsh-vc-msg', role: 'status', 'aria-live': 'polite' }, activityMessage),
        recording
          ? react.createElement(
            'button',
            {
              type: 'button',
              className: 'dsh-vc-stop',
              'aria-label': '停止连续语音输入',
              title: '停止连续语音输入',
              onMouseDown: keepComposerFocus,
              onClick: (event) => {
                event.preventDefault();
                stopRecording();
              },
            },
            react.createElement('span', { 'aria-hidden': 'true', dangerouslySetInnerHTML: { __html: STOP_SVG } }),
          )
          : null,
      );
    }

    // ------------------------------------------------------------------
    // 状态提示：始终由实际队列/写入结果驱动，不靠旧 UI 的固定等待时间
    // ------------------------------------------------------------------
    let hud = null;
    let hudTimer = null;

    function setHud(text, ms = 0) {
      try {
        if (hud === null || !hud.isConnected) {
          hud = document.createElement('div');
          hud.id = HUD_ID;
          hud.setAttribute('data-dsh-voice-continuous', '');
          hud.style.cssText = [
            'position:fixed',
            'right:18px',
            'bottom:96px',
            'z-index:100000',
            'max-width:min(420px,calc(100vw - 36px))',
            'padding:8px 12px',
            'border-radius:999px',
            'background:rgba(15,17,21,.94)',
            'color:#fff',
            'font:12px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',
            'box-shadow:0 6px 22px rgba(0,0,0,.28)',
            'pointer-events:none',
            'white-space:nowrap',
            'overflow:hidden',
            'text-overflow:ellipsis',
          ].join(';');
          document.body.appendChild(hud);
        }
        hud.textContent = text;
        if (hudTimer !== null) {
          clearTimeout(hudTimer);
          hudTimer = null;
        }
        if (ms > 0) {
          hudTimer = setTimeout(() => {
            hudTimer = null;
            if (hud !== null) {
              hud.remove();
              hud = null;
            }
          }, ms);
        }
      } catch {
        /* 提示失败不影响转录 */
      }
    }

    function questionVoiceSupportIssue() {
      try {
        const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (!media || typeof media.getUserMedia !== 'function' || typeof AudioCtor !== 'function') {
          return '当前浏览器不支持麦克风录音，请改用文字输入。';
        }
        if (speechRemote === null || typeof speechRemote.transcribe !== 'function') {
          return '语音识别服务未就绪：请启用官方「语音输入」插件后重试。';
        }
      } catch {
        return '当前浏览器不支持麦克风录音，请改用文字输入。';
      }
      return '';
    }

    function setQuestionVoiceFeedback(target, kind, text) {
      if (target === null || target === undefined) return;
      questionVoiceFeedback = { target, kind, text };
      if (typeof refreshQuestionVoiceUI === 'function') refreshQuestionVoiceUI();
    }

    function voiceStartErrorMessage(error) {
      const name = String(error && error.name ? error.name : '');
      const raw = error && error.message ? String(error.message) : String(error || '未知错误');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
        return '无法使用麦克风：权限被拒绝。请允许麦克风权限后重试。';
      }
      if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        return '未找到可用的麦克风设备，请连接麦克风后重试。';
      }
      if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
        return '麦克风无法启动，可能被其他应用占用，请关闭占用后重试。';
      }
      if (raw.includes('不支持')) return raw + '，请改用文字输入。';
      return '麦克风启动失败：' + raw + '。请重试。';
    }

    // ------------------------------------------------------------------
    // 输入框读写
    // ------------------------------------------------------------------
    function composerInput() {
      try {
        const active = document.activeElement;
        if (
          active !== null &&
          (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT' || active.isContentEditable === true)
        ) {
          return active;
        }
        const areas = Array.from(document.querySelectorAll('textarea'));
        const visible = areas.filter((area) => area.getClientRects().length > 0 && !area.disabled && !area.readOnly);
        visible.sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight);
        return visible[0] || areas[0] || null;
      } catch {
        return null;
      }
    }

    function readValue(element) {
      if (element === null || element === undefined) return '';
      try {
        if (!element.isConnected) return '';
        if (typeof element.value === 'string') return element.value;
        return element.innerText || '';
      } catch {
        return '';
      }
    }

    function setNativeValue(element, value) {
      const proto = element.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
      if (descriptor && typeof descriptor.set === 'function') descriptor.set.call(element, value);
      else element.value = value;
      element.dispatchEvent(new Event('input', { bubbles: true }));
      try {
        element.selectionStart = element.selectionEnd = value.length;
      } catch {
        /* selection 不可用时忽略 */
      }
    }

    function joinText(previous, next) {
      if (!previous) return next;
      if (/\s$/.test(previous) || /^\s/.test(next)) return previous + next;
      if (/^[，。！？；：、,.!?;:)\]）】》]/.test(next)) return previous + next;
      if (/[\u3000-\u9fff\uf900-\ufaff]$/.test(previous) || /^[\u3000-\u9fff\uf900-\ufaff]/.test(next)) {
        return previous + next;
      }
      return previous + ' ' + next;
    }

    function insertAtCursor(text) {
      const clean = String(text || '').trim();
      if (clean === '') return true;

      if (recordingTextarea !== null) {
        const target = recordingTextarea;
        if (!target.isConnected || target.disabled) return false;
        try {
          const value = readValue(target);
          // Never replace a selected range in the question answer: collapse to
          // its end so user-typed text is preserved. Normal users have a caret.
          let at = value.length;
          try {
            if (typeof target.selectionEnd === 'number') at = target.selectionEnd;
            else if (typeof target.selectionStart === 'number') at = target.selectionStart;
          } catch { /* fall back to the end */ }
          at = Math.max(0, Math.min(value.length, at));
          setNativeValue(target, value.slice(0, at) + clean + value.slice(at));
          const caret = at + clean.length;
          try { target.setSelectionRange(caret, caret); } catch { /* selection best effort */ }
          return true;
        } catch {
          return false;
        }
      }

      if (
        inputActions &&
        typeof inputActions.captureInsertion === 'function' &&
        typeof inputActions.insertText === 'function'
      ) {
        try {
          const span = inputActions.captureInsertion();
          return inputActions.insertText(clean, span) === true;
        } catch {
          return false;
        }
      }

      const element = composerInput();
      if (element === null) return false;
      try {
        if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') {
          const value = readValue(element);
          const start = typeof element.selectionStart === 'number' ? element.selectionStart : value.length;
          const end = typeof element.selectionEnd === 'number' ? element.selectionEnd : start;
          const next = value.slice(0, start) + clean + value.slice(end);
          setNativeValue(element, next);
          try {
            element.setSelectionRange(start + clean.length, start + clean.length);
          } catch {
            /* 光标定位失败时忽略 */
          }
          return true;
        }
        if (element.isContentEditable === true) {
          element.focus();
          if (typeof document.execCommand === 'function') {
            return document.execCommand('insertText', false, clean) === true;
          }
          return false;
        }
      } catch {
        return false;
      }
      return false;
    }

    // ------------------------------------------------------------------
    // 录音：持续采集，不因分片而停止
    // ------------------------------------------------------------------
    let phase = 'idle'; // idle | starting | recording | stopping
    let audioContext = null;
    let mediaStream = null;
    let mediaSource = null;
    let processor = null;
    let muteGain = null;
    let analyser = null;
    let amplitudeSamples = null;
    let chunkParts = [];
    let chunkSampleCount = 0;
    let silenceSeconds = 0;
    let chunkSequence = 0;
    let writtenChunks = 0;
    let failedChunks = 0;
    let queue = [];
    let inFlight = null;
    let pumpRunning = false;
    let recordingGeneration = 0;
    let recordingAbort = null;
    let recordingInsertions = null;
    let recordingInsertedText = '';
    let speechRemote = null;
    let disposed = false;
    let spaceReleasePending = false;
    let domCaretSyncFrame = null;
    let recordingTextarea = null;
    let questionVoiceFeedback = null;
    let refreshQuestionVoiceUI = null;

    function scheduleDomCaretCollapse() {
      try {
        if (domCaretSyncFrame !== null) window.cancelAnimationFrame(domCaretSyncFrame);
        domCaretSyncFrame = window.requestAnimationFrame(() => {
          domCaretSyncFrame = null;
          try {
            const input = composerInput();
            if (!input || document.activeElement !== input) return;
            const selection = window.getSelection();
            if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
            const anchor = selection.anchorNode;
            const focus = selection.focusNode;
            if (!anchor || !focus || !input.contains(anchor) || !input.contains(focus)) return;
            // inputActions.insertText already leaves Lexical's selection collapsed
            // at the insertion end (verified by noteRecordingInsertion). If the
            // browser DOM still holds a non-collapsed range, the first next key
            // would replace that selected text (looks like overwrite mode).
            // Collapse only the stale DOM range to the same focus endpoint.
            const range = document.createRange();
            range.setStart(focus, selection.focusOffset);
            range.collapse(true);
            selection.removeAllRanges();
            selection.addRange(range);
          } catch { /* selection reconciliation is best effort */ }
        });
      } catch { /* requestAnimationFrame unavailable */ }
    }

    function noteRecordingInsertion(before, text, after) {
      try {
        if (!before || !after || typeof after.draftRev !== 'number') {
          recordingInsertions = { valid: false };
          recordingInsertedText = '';
          return;
        }
        if (recordingInsertions !== null && recordingInsertions.valid !== true) return;
        if (before.start !== before.end) {
          recordingInsertions = { valid: false };
          recordingInsertedText = '';
          return;
        }
        const end = before.start + text.length;
        if (after.start !== end || after.end !== end) {
          recordingInsertions = { valid: false };
          recordingInsertedText = '';
          return;
        }
        if (recordingInsertions === null) {
          recordingInsertions = { valid: true, start: before.start, end, rev: after.draftRev };
          recordingInsertedText = text;
        } else if (recordingInsertions.end === before.start && recordingInsertions.rev === before.draftRev) {
          recordingInsertions.end = end;
          recordingInsertions.rev = after.draftRev;
          recordingInsertedText += text;
        } else {
          recordingInsertions = { valid: false };
          recordingInsertedText = '';
        }
        // Only reached when projection confirms the insertion caret is collapsed
        // at the insertion end; sync a stale DOM range to that same endpoint.
        if (recordingInsertions !== null && recordingInsertions.valid === true) scheduleDomCaretCollapse();
      } catch {
        recordingInsertions = { valid: false };
        recordingInsertedText = '';
      }
    }

    function rollbackRecordingInsertions() {
      if (recordingInsertions === null || recordingInsertions.valid !== true) return false;
      if (!inputActions || typeof inputActions.captureInsertion !== 'function' || typeof inputActions.insertText !== 'function') {
        return false;
      }
      try {
        const current = inputActions.captureInsertion();
        if (!current || current.draftRev !== recordingInsertions.rev) return false;
        return inputActions.insertText('', {
          start: recordingInsertions.start,
          end: recordingInsertions.end,
          draftRev: current.draftRev,
        }) === true;
      } catch {
        return false;
      }
    }

    function concatParts(parts, total) {
      const out = new Float32Array(total);
      let offset = 0;
      for (const part of parts) {
        out.set(part, offset);
        offset += part.length;
      }
      return out;
    }

    function encodeWave16k(samples, sourceRate) {
      const targetRate = 16000;
      const ratio = sourceRate / targetRate;
      const outLength = Math.max(1, Math.floor(samples.length / ratio));
      const down = new Float32Array(outLength);
      for (let i = 0; i < outLength; i++) {
        const position = i * ratio;
        const index = Math.floor(position);
        const fraction = position - index;
        const low = samples[index] || 0;
        const high = index + 1 < samples.length ? samples[index + 1] : low;
        down[i] = low + (high - low) * fraction;
      }

      const buffer = new ArrayBuffer(44 + outLength * 2);
      const view = new DataView(buffer);
      const writeAscii = (offset, text) => {
        for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
      };
      writeAscii(0, 'RIFF');
      view.setUint32(4, 36 + outLength * 2, true);
      writeAscii(8, 'WAVE');
      writeAscii(12, 'fmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, targetRate, true);
      view.setUint32(28, targetRate * 2, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      writeAscii(36, 'data');
      view.setUint32(40, outLength * 2, true);
      for (let i = 0; i < outLength; i++) {
        const value = Math.max(-1, Math.min(1, down[i]));
        view.setInt16(44 + i * 2, value < 0 ? value * 0x8000 : value * 0x7fff, true);
      }
      return new Uint8Array(buffer);
    }

    function bytesToBase64(bytes) {
      let binary = '';
      const step = 0x8000;
      for (let offset = 0; offset < bytes.length; offset += step) {
        binary += String.fromCharCode.apply(null, bytes.subarray(offset, offset + step));
      }
      return btoa(binary);
    }

    function sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function readAmplitude() {
      if (analyser === null || amplitudeSamples === null) return 0;
      try {
        analyser.getFloatTimeDomainData(amplitudeSamples);
        let sum = 0;
        for (let i = 0; i < amplitudeSamples.length; i++) sum += amplitudeSamples[i] * amplitudeSamples[i];
        return Math.sqrt(sum / amplitudeSamples.length);
      } catch {
        return 0;
      }
    }

    function setPhase(next) {
      phase = next;
      renderStatus();
    }

    function renderStatus() {
      if (phase === 'starting') {
        activityMessage = '正在打开麦克风…';
      } else if (phase === 'recording') {
        const pending = queue.length + (inFlight === null ? 0 : 1);
        let text = '录音中… 已写入 ' + writtenChunks + ' 段';
        if (pending > 0) text += ' · 转写中 ' + pending + ' 段';
        if (failedChunks > 0) text += ' · 失败 ' + failedChunks + ' 段';
        activityMessage = text;
      } else if (phase === 'stopping') {
        const pending = queue.length + (inFlight === null ? 0 : 1);
        activityMessage = '收尾转写中… 剩余 ' + pending + ' 段';
      } else {
        activityMessage = '';
      }
      notifyUi();
    }

    function flushChunk() {
      if (chunkParts.length === 0 || chunkSampleCount === 0) return;
      const nativeRate = audioContext !== null ? audioContext.sampleRate : 48000;
      const samples = concatParts(chunkParts, chunkSampleCount);
      chunkParts = [];
      chunkSampleCount = 0;
      silenceSeconds = 0;
      const wav = encodeWave16k(samples, nativeRate);
      queue.push({ index: ++chunkSequence, wav, generation: recordingGeneration, abort: recordingAbort });
      renderStatus();
      void pump();
    }

    function onAudioProcess(event) {
      if (phase !== 'recording') return;
      try {
        const input = event.inputBuffer.getChannelData(0);
        if (input.length === 0) return;
        const copy = new Float32Array(input.length);
        copy.set(input);
        chunkParts.push(copy);
        chunkSampleCount += copy.length;

        let sum = 0;
        for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
        const rms = Math.sqrt(sum / copy.length);
        const seconds = copy.length / (audioContext !== null ? audioContext.sampleRate : 48000);
        if (rms < config.silenceThreshold) silenceSeconds += seconds;
        else silenceSeconds = 0;

        const chunkSeconds = chunkSampleCount / (audioContext !== null ? audioContext.sampleRate : 48000);
        if (
          chunkSeconds >= config.maxChunkSeconds ||
          (chunkSeconds >= config.chunkSeconds && silenceSeconds >= config.silenceMs / 1000)
        ) {
          flushChunk();
        }
      } catch {
        /* 单帧失败不应中断录音 */
      }
    }

    async function startRecording(targetTextarea = null) {
      if (phase !== 'idle') {
        if (phase === 'recording') stopRecording();
        else setHud(phase === 'starting' ? '正在打开麦克风，稍等…' : '正在收尾，稍等…', 1500);
        return;
      }
      const nextTarget = targetTextarea !== null && targetTextarea !== undefined
        && targetTextarea.tagName === 'TEXTAREA'
        && typeof targetTextarea.closest === 'function'
        && targetTextarea.closest('[data-question-key]') !== null
        ? targetTextarea : null;
      if (speechRemote === null) {
        const message = '语音识别服务未就绪：请先启用官方「语音输入」插件后重试';
        if (nextTarget !== null) setQuestionVoiceFeedback(nextTarget, 'error', message);
        setHud(message, 4200);
        return;
      }

      stopRevisionTracking(true);
      recordingTextarea = nextTarget;
      questionVoiceFeedback = null;
      setPhase('starting');
      chunkSequence = 0;
      writtenChunks = 0;
      failedChunks = 0;
      queue = [];
      inFlight = null;
      chunkParts = [];
      chunkSampleCount = 0;
      silenceSeconds = 0;
      recordingGeneration += 1;
      const generation = recordingGeneration;
      recordingAbort = new AbortController();
      recordingInsertions = null;
      recordingInsertedText = '';
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          throw new Error('当前浏览器不支持麦克风');
        }
        if (typeof AudioCtor !== 'function') throw new Error('当前环境不支持 Web Audio');

        // 在用户手势中先创建 AudioContext，避免权限弹窗后 resume 被拦。
        audioContext = new AudioCtor();
        void audioContext.resume().catch(() => {});
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (generation !== recordingGeneration) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }
        mediaStream = stream;
        try { await audioContext.resume(); } catch { /* 运行环境可能已自动恢复 */ }
        if (generation !== recordingGeneration) return;
        mediaSource = audioContext.createMediaStreamSource(mediaStream);
        analyser = audioContext.createAnalyser();
        analyser.fftSize = 256;
        amplitudeSamples = new Float32Array(analyser.fftSize);
        mediaSource.connect(analyser);
        processor = audioContext.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = onAudioProcess;
        muteGain = audioContext.createGain();
        muteGain.gain.value = 0;
        mediaSource.connect(processor);
        processor.connect(muteGain);
        muteGain.connect(audioContext.destination);

        setPhase('recording');
        if (spaceReleasePending) {
          spaceReleasePending = false;
          stopRecording();
          return;
        }
      } catch (error) {
        if (generation !== recordingGeneration) return;
        spaceReleasePending = false;
        setPhase('idle');
        cleanupAudio();
        recordingAbort = null;
        const message = voiceStartErrorMessage(error);
        if (recordingTextarea !== null) setQuestionVoiceFeedback(recordingTextarea, 'error', message);
        setHud(message, 4200);
      }
    }

    function cleanupAudio() {
      try {
        if (processor !== null) {
          processor.onaudioprocess = null;
          processor.disconnect();
        }
      } catch { /* ignore */ }
      processor = null;
      try { if (mediaSource !== null) mediaSource.disconnect(); } catch { /* ignore */ }
      mediaSource = null;
      try { if (analyser !== null) analyser.disconnect(); } catch { /* ignore */ }
      analyser = null;
      amplitudeSamples = null;
      try { if (muteGain !== null) muteGain.disconnect(); } catch { /* ignore */ }
      muteGain = null;
      try {
        if (mediaStream !== null) {
          for (const track of mediaStream.getTracks()) track.stop();
        }
      } catch { /* ignore */ }
      mediaStream = null;
      try { if (audioContext !== null) void audioContext.close().catch(() => {}); } catch { /* ignore */ }
      audioContext = null;
    }

    function stopRecording() {
      if (phase !== 'recording') return;
      setPhase('stopping');
      try {
        flushChunk();
      } catch {
        /* 收尾失败继续结束 */
      }
      cleanupAudio();
      renderStatus();
      if (!pumpRunning && queue.length === 0) finishStopping();
      else void pump();
    }

    function cancelRecording() {
      if (phase !== 'recording' && phase !== 'starting' && phase !== 'stopping') return false;
      spaceReleasePending = false;
      const cancelledTarget = recordingTextarea;
      const rolledBack = rollbackRecordingInsertions();
      recordingGeneration += 1;
      const abort = recordingAbort;
      recordingAbort = null;
      recordingInsertions = null;
      recordingInsertedText = '';
      pendingRevisionBaseline = null;
      try {
        if (abort !== null) abort.abort();
      } catch {
        /* ignore */
      }
      cleanupAudio();
      queue = [];
      inFlight = null;
      chunkParts = [];
      chunkSampleCount = 0;
      silenceSeconds = 0;
      writtenChunks = 0;
      failedChunks = 0;
      setPhase('idle');
      setHud(rolledBack ? '已取消录音，已撤回本次写入的文字' : '已取消录音', 2500);
      if (cancelledTarget !== null) {
        setQuestionVoiceFeedback(cancelledTarget, 'info', rolledBack ? '已取消语音识别，已撤回本次写入的文字。' : '已取消语音识别。');
      }
      return true;
    }

    function setupEscapeCancel() {
      const onKeyDown = (event) => {
        if (event.key !== 'Escape' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        if (phase !== 'recording' && phase !== 'starting' && phase !== 'stopping') return;
        event.preventDefault();
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
        cancelRecording();
      };
      window.addEventListener('keydown', onKeyDown, true);
      return () => window.removeEventListener('keydown', onKeyDown, true);
    }

    function setupHoldSpaceVoice() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
      let held = null;
      let heldTimer = null;
      let pendingSpace = null;
      let spaceDecisionTimer = null;
      // Latched when a hold becomes a recording. It survives window blur while
      // the physical Space key is still down, so OS auto-repeat cannot insert spaces
      // after blur/focus loss has stopped the recording.
      let suppressSpaceUntilKeyUp = false;
      const DOUBLE_SPACE_MIN_GAP_MS = 70;
      const DOUBLE_SPACE_MAX_GAP_MS = 350;
      const SPACE_DECISION_DELAY_MS = DOUBLE_SPACE_MAX_GAP_MS + 30;

      const clearHeldTimer = () => {
        if (heldTimer !== null) {
          window.clearTimeout(heldTimer);
          heldTimer = null;
        }
      };
      const clearSpaceDecisionTimer = () => {
        if (spaceDecisionTimer !== null) {
          window.clearTimeout(spaceDecisionTimer);
          spaceDecisionTimer = null;
        }
      };
      const composerForSpace = (event) => {
        if (event.code !== 'Space' || event.ctrlKey || event.altKey || event.metaKey) return null;
        if (event.isComposing || event.keyCode === 229) return null;
        const target = event.target;
        if (!(target instanceof Element)) return null;
        const input = target.closest('[data-composer-input]');
        if (!input || !input.isContentEditable) return null;
        if (input.getAttribute('aria-disabled') === 'true') return null;
        return input;
      };
      const insertPendingSpace = (pending) => {
        if (!pending) return false;
        let inserted = false;
        try {
          if (inputActions && typeof inputActions.insertText === 'function') {
            inserted = inputActions.insertText(' ', pending.span) === true;
          }
        } catch {
          inserted = false;
        }
        if (inserted) return true;
        try {
          const active = document.activeElement;
          if (
            active && typeof active.closest === 'function'
            && pending.composer && pending.composer.isConnected
            && pending.composer.contains(active)
            && typeof document.execCommand === 'function'
          ) {
            return document.execCommand('insertText', false, ' ') !== false;
          }
        } catch {
          /* A stale insertion span is already reported by insertText returning false. */
        }
        return false;
      };
      // A short Space is held back briefly so a second tap can send without ever
      // inserting the first space. Any other key/click or the timeout commits it.
      const flushPendingSpace = () => {
        clearSpaceDecisionTimer();
        const pending = pendingSpace;
        pendingSpace = null;
        if (pending) insertPendingSpace(pending);
      };
      const queueSingleSpace = (current, now) => {
        clearSpaceDecisionTimer();
        pendingSpace = { at: now, composer: current.composer, span: current.span };
        spaceDecisionTimer = window.setTimeout(() => {
          spaceDecisionTimer = null;
          const pending = pendingSpace;
          pendingSpace = null;
          if (pending) insertPendingSpace(pending);
        }, SPACE_DECISION_DELAY_MS);
      };
      const finishSpaceHold = (allowShortSpace) => {
        if (held === null) return;
        const current = held;
        held = null;
        clearHeldTimer();
        if (current.triggered) {
          flushPendingSpace();
          if (phase === 'recording') stopRecording();
          else if (phase === 'starting') spaceReleasePending = true;
          return;
        }
        if (!allowShortSpace) {
          flushPendingSpace();
          return;
        }
        const now = Date.now();
        const previous = pendingSpace;
        if (
          previous !== null
          && previous.composer === current.composer
          && current.composer.isConnected
        ) {
          const gap = now - previous.at;
          if (gap >= DOUBLE_SPACE_MIN_GAP_MS && gap <= DOUBLE_SPACE_MAX_GAP_MS) {
            const phaseName = current.composer.getAttribute('data-phase');
            const hasDraft = latestDraft.trim() !== ''
              || String(current.composer.textContent || '').trim() !== '';
            if (
              hasDraft
              && (phaseName === null || phaseName === 'plain')
              && inputActions
              && typeof inputActions.submit === 'function'
            ) {
              try {
                clearSpaceDecisionTimer();
                pendingSpace = null;
                inputActions.submit();
                return;
              } catch {
                pendingSpace = previous;
                /* Fall through to commit both ordinary spaces if submit refused. */
              }
            }
          }
        }
        // Not a sendable double-tap: commit the previous short space first, then
        // hold this tap for its own possible partner.
        flushPendingSpace();
        queueSingleSpace(current, now);
      };
      const swallowSpaceEvent = (event) => {
        event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
      };
      const onKeyDown = (event) => {
        if (held === null || event.code !== 'Space') return;
        // Auto-repeat belongs to the same held Space; never gate this on the
        // composer still having focus (blur/render may have moved the target).
        swallowSpaceEvent(event);
      };
      const onCaptureKeyDown = (event) => {
        if (suppressSpaceUntilKeyUp) {
          if (event.code === 'Space') {
            if (event.repeat) {
              // Still the same physical key held down after recording was stopped
              // by blur/focus loss: keep swallowing repeats until its keyup arrives.
              swallowSpaceEvent(event);
              return;
            }
            // A fresh non-repeat Space press means the old keyup was lost; re-arm.
            suppressSpaceUntilKeyUp = false;
          } else {
            suppressSpaceUntilKeyUp = false;
          }
        }
        if (held !== null) {
          onKeyDown(event);
          return;
        }
        const input = composerForSpace(event);
        // Only two consecutive Space taps with no other key/pointer action
        // between them can form a double-tap send. Any intervening key commits
        // a pending single space before that key is handled by the editor.
        if (!input) {
          flushPendingSpace();
          return;
        }
        if (event.repeat) return;
        if (phase !== 'idle') return;
        if (
          !inputActions
          || typeof inputActions.captureInsertion !== 'function'
          || typeof inputActions.insertText !== 'function'
        ) return;
        let span = null;
        try { span = inputActions.captureInsertion(); } catch { span = null; }
        if (!span) return;
        event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        held = { span, triggered: false, composer: input };
        heldTimer = window.setTimeout(() => {
          heldTimer = null;
          if (held === null) return;
          if (phase !== 'idle') return;
          held.triggered = true;
          suppressSpaceUntilKeyUp = true;
          flushPendingSpace();
          spaceReleasePending = false;
          void startRecording();
        }, config.spaceHoldMs);
      };
      const onKeyUp = (event) => {
        if (event.code !== 'Space') return;
        if (suppressSpaceUntilKeyUp) {
          suppressSpaceUntilKeyUp = false;
          swallowSpaceEvent(event);
          if (held !== null) finishSpaceHold(true);
          return;
        }
        if (held === null) return;
        swallowSpaceEvent(event);
        finishSpaceHold(true);
      };
      const onBlur = () => {
        flushPendingSpace();
        finishSpaceHold(false);
      };
      const onPointerDown = () => { flushPendingSpace(); };
      const onVisibility = () => {
        if (document.hidden) {
          flushPendingSpace();
          finishSpaceHold(false);
        }
      };
      window.addEventListener('keydown', onCaptureKeyDown, true);
      window.addEventListener('keyup', onKeyUp, true);
      window.addEventListener('blur', onBlur);
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('visibilitychange', onVisibility);
      return () => {
        clearHeldTimer();
        clearSpaceDecisionTimer();
        held = null;
        pendingSpace = null;
        suppressSpaceUntilKeyUp = false;
        window.removeEventListener('keydown', onCaptureKeyDown, true);
        window.removeEventListener('keyup', onKeyUp, true);
        window.removeEventListener('blur', onBlur);
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('visibilitychange', onVisibility);
      };
    }

    async function transcribeWithRetry(item, signal) {
      if (speechRemote === null || typeof speechRemote.transcribe !== 'function') {
        throw new Error('语音识别服务未就绪');
      }
      const audioBase64 = bytesToBase64(item.wav);
      const request = { audioBase64 };
      if (config.language && config.language !== 'auto') request.language = config.language;
      let lastError = null;
      for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
        if (signal && signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('录音已取消');
        try {
          const result = await speechRemote.transcribe(request, signal);
          if (signal && signal.aborted) throw signal.reason instanceof Error ? signal.reason : new Error('录音已取消');
          if (!result || result.ok !== true) {
            const message = result && result.error && result.error.message ? result.error.message : '识别失败';
            throw new Error(message);
          }
          const transcribed = result.value && typeof result.value.text === 'string' ? result.value.text : '';
          return applySpokenSymbols(applyVoiceCorrections(transcribed));
        } catch (error) {
          if (signal && signal.aborted) throw error;
          lastError = error;
          if (attempt < config.maxRetries) {
            await sleep(600 * (attempt + 1));
            if (signal && signal.aborted) throw error;
          }
        }
      }
      throw lastError === null ? new Error('识别失败') : lastError;
    }

    function captureVoiceInsertion() {
      if (!inputActions || typeof inputActions.captureInsertion !== 'function') return null;
      try {
        return inputActions.captureInsertion();
      } catch {
        return null;
      }
    }

    async function pump() {
      if (pumpRunning) return;
      pumpRunning = true;
      try {
        while (queue.length > 0) {
          const item = queue.shift();
          if (item.generation !== recordingGeneration) continue;
          inFlight = item;
          renderStatus();
          try {
            const text = await transcribeWithRetry(item, item.abort ? item.abort.signal : undefined);
            if (item.generation !== recordingGeneration) continue;
            if (!disposed && typeof text === 'string' && text.trim() !== '') {
              const clean = text.trim();
              const forQuestion = recordingTextarea !== null;
              const before = forQuestion ? null : captureVoiceInsertion();
              if (insertAtCursor(clean)) {
                writtenChunks++;
                if (!forQuestion && item.generation === recordingGeneration) {
                  noteRecordingInsertion(before, clean, captureVoiceInsertion());
                }
              } else {
                failedChunks++;
              }
            }
          } catch {
            if (item.generation === recordingGeneration && (phase === 'recording' || phase === 'stopping')) {
              failedChunks++;
            }
          } finally {
            if (inFlight === item) inFlight = null;
            renderStatus();
          }
        }
      } finally {
        pumpRunning = false;
        if (phase === 'stopping' && queue.length === 0) finishStopping();
        else if (phase === 'recording') renderStatus();
      }
    }

    function finishStopping() {
      if (phase !== 'stopping') return;
      const completedInsertions = recordingInsertions;
      const completedText = recordingInsertedText;
      const completedTarget = recordingTextarea;
      const parts = [];
      if (writtenChunks > 0) parts.push('已写入 ' + writtenChunks + ' 段');
      if (failedChunks > 0) parts.push(failedChunks + ' 段失败');
      if (completedTarget !== null) {
        if (failedChunks > 0) {
          questionVoiceFeedback = {
            target: completedTarget,
            kind: 'error',
            text: '语音识别未完成：' + parts.join('，') + '。请点击麦克风重试。',
          };
        } else if (writtenChunks > 0) {
          questionVoiceFeedback = {
            target: completedTarget,
            kind: 'success',
            text: '语音识别完成：已写入 ' + writtenChunks + ' 段。',
          };
        } else {
          questionVoiceFeedback = {
            target: completedTarget,
            kind: 'error',
            text: '未识别到文字，请点击麦克风重试。',
          };
        }
      }
      setPhase('idle');
      recordingAbort = null;
      recordingInsertions = null;
      recordingInsertedText = '';
      try {
        queueRevisionTracking(completedInsertions, completedText);
      } catch {
        /* 修订学习失败不影响已经写入的转写 */
      }
      setHud(parts.length > 0 ? '✓ ' + parts.join('，') : '未识别到文字', 2800);
    }

    function toggle() {
      if (phase === 'recording') {
        stopRecording();
        return;
      }
      if (phase === 'idle') {
        void startRecording();
        return;
      }
      setHud(phase === 'starting' ? '正在打开麦克风，稍等…' : '正在收尾，稍等…', 1500);
    }

    // Only the custom-answer textareas inside DSH's active user-question cards
    // get this control. It shares the same recorder, queue, correction and
    // speechRemote pipeline as the composer mic, but writes through React's
    // textarea input path instead of inputActions (those belong to the composer).
    function setupQuestionVoice() {
      if (typeof window === 'undefined' || typeof document === 'undefined' || typeof MutationObserver !== 'function') {
        return () => {};
      }
      const records = new Map();
      let scheduled = false;

      const updateButton = (record) => {
        const target = record.textarea;
        const button = record.button;
        const status = record.status;
        let text = '';
        let kind = 'info';
        let disabled = false;
        let stop = false;
        let mine = false;
        if (phase !== 'idle') {
          if (recordingTextarea === target) {
            mine = true;
            text = activityMessage || (phase === 'starting' ? '正在打开麦克风…' : phase === 'stopping' ? '正在收尾转写…' : '正在录音…');
            if (phase === 'recording') stop = true;
            else disabled = true;
          } else {
            disabled = true;
          }
        } else if (questionVoiceFeedback !== null && questionVoiceFeedback.target === target) {
          text = questionVoiceFeedback.text;
          kind = questionVoiceFeedback.kind;
        } else {
          const issue = questionVoiceSupportIssue();
          if (issue !== '') { text = issue; kind = 'error'; disabled = true; }
        }
        if (target.disabled) {
          disabled = true;
          if (phase === 'idle' && text === '') {
            text = '当前回答输入框不可编辑，暂时不能使用语音输入。';
            kind = 'error';
          }
        }
        if (button.disabled !== disabled) button.disabled = disabled;
        const aria = stop ? '停止语音识别' : mine ? '正在语音识别' : '开始语音识别';
        if (button.getAttribute('aria-label') !== aria) button.setAttribute('aria-label', aria);
        const title = stop ? '停止语音识别并转写'
          : mine ? text
            : disabled ? (text || '当前无法开始语音识别')
              : '开始语音识别（仅当前回答输入框）';
        if (button.title !== title) button.title = title;
        const icon = stop ? STOP_SVG : MIC_SVG;
        if (record.icon !== icon) { button.innerHTML = icon; record.icon = icon; }
        const mode = mine ? phase : 'idle';
        if (record.wrapper.getAttribute('data-mode') !== mode) record.wrapper.setAttribute('data-mode', mode);
        const tone = stop ? 'recording' : kind;
        if (record.wrapper.getAttribute('data-tone') !== tone) record.wrapper.setAttribute('data-tone', tone);
        if (status.textContent !== text) status.textContent = text;
        if (status.hidden !== (text === '')) status.hidden = text === '';
      };

      const refresh = () => {
        for (const record of records.values()) {
          if (!record.textarea.isConnected || !record.wrapper.isConnected) continue;
          updateButton(record);
        }
      };
      refreshQuestionVoiceUI = refresh;

      const onButtonClick = (target) => (event) => {
        event.preventDefault();
        event.stopPropagation();
        try {
          if (!target.isConnected || target.disabled) {
            setQuestionVoiceFeedback(target, 'error', '当前回答输入框不可编辑，暂时不能使用语音输入。');
            return;
          }
          if (phase === 'idle') {
            const issue = questionVoiceSupportIssue();
            if (issue !== '') { setQuestionVoiceFeedback(target, 'error', issue); return; }
            void startRecording(target);
            return;
          }
          if (recordingTextarea === target) {
            if (phase === 'recording') { stopRecording(); return; }
            if (phase === 'starting') { setQuestionVoiceFeedback(target, 'info', '正在打开麦克风，请稍候…'); return; }
            if (phase === 'stopping') { setQuestionVoiceFeedback(target, 'info', '正在收尾转写，请稍候…'); return; }
          }
          setQuestionVoiceFeedback(target, 'info', '另一处语音识别正在进行，请先停止当前录音后重试。');
        } catch (error) {
          setQuestionVoiceFeedback(target, 'error', voiceStartErrorMessage(error));
        }
      };

      const sync = () => {
        for (const [textarea, record] of records) {
          if (!textarea.isConnected || !record.wrapper.isConnected) {
            record.wrapper.remove();
            records.delete(textarea);
          }
        }
        const textareas = document.querySelectorAll('[data-question-key] textarea');
        for (const textarea of textareas) {
          if (records.has(textarea)) continue;
          const field = textarea.parentElement;
          if (field === null || field.parentElement === null) continue;
          const wrapper = document.createElement('div');
          wrapper.className = 'dsh-vc-q-ui';
          wrapper.setAttribute('data-dsh-question-voice', '1');
          wrapper.setAttribute('data-layout', field.parentElement.getAttribute('role') !== null ? 'block' : 'inline');
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'dsh-vc-q-btn';
          button.addEventListener('click', onButtonClick(textarea));
          const status = document.createElement('span');
          status.className = 'dsh-vc-q-status';
          status.setAttribute('role', 'status');
          status.setAttribute('aria-live', 'polite');
          status.hidden = true;
          wrapper.append(button, status);
          field.insertAdjacentElement('afterend', wrapper);
          const record = { textarea, wrapper, button, status, icon: '' };
          records.set(textarea, record);
          updateButton(record);
        }
        refresh();
      };

      const schedule = () => {
        if (scheduled) return;
        scheduled = true;
        try {
          window.requestAnimationFrame(() => { scheduled = false; sync(); });
        } catch {
          scheduled = false;
          sync();
        }
      };
      const observer = new MutationObserver(schedule);
      observer.observe(document.body, {
        childList: true, subtree: true, attributes: true,
        attributeFilter: ['disabled', 'hidden', 'aria-disabled'],
      });
      uiListeners.add(refresh);
      sync();
      return () => {
        observer.disconnect();
        uiListeners.delete(refresh);
        if (refreshQuestionVoiceUI === refresh) refreshQuestionVoiceUI = null;
        for (const record of records.values()) record.wrapper.remove();
        records.clear();
      };
    }

    // ------------------------------------------------------------------
    // 快捷键
    // ------------------------------------------------------------------
    function registerShortcut(ctx) {
      const shortcuts = typeof ctx.get === 'function' ? ctx.get('shortcuts') : undefined;
      if (shortcuts === undefined || shortcuts === null || typeof shortcuts.register !== 'function') {
        setHud('快捷键服务尚未就绪', 3200);
        return () => {};
      }

      const candidates = [
        { code: 'KeyM', modifiers: ['alt'] },
        { code: 'KeyV', modifiers: ['alt'] },
        { code: 'F9', modifiers: [] },
      ];
      for (const candidate of candidates) {
        const defaults = {
          'desktop:windows': { code: candidate.code, modifiers: candidate.modifiers.slice() },
          'desktop:macos': { code: candidate.code, modifiers: candidate.modifiers.slice() },
          'desktop:linux': { code: candidate.code, modifiers: candidate.modifiers.slice() },
          'web:windows': { code: candidate.code, modifiers: ['control', 'alt'] },
          'web:macos': { code: candidate.code, modifiers: ['meta', 'alt'] },
        };
        try {
          const registration = shortcuts.register({
            id: 'voice-autoenhance.toggle',
            label: () => '连续语音输入：开始/停止',
            aliases: ['voice-continuous'],
            defaults,
            regions: ['page', 'editable'],
            modals: [],
            resolve: () => ({ status: 'handled', run: toggle }),
          });
          return registration;
        } catch (error) {
          if (typeof console !== 'undefined' && typeof console.warn === 'function') {
            console.warn('[voice-continuous] shortcut candidate rejected', candidate, error);
          }
        }
      }
      setHud('快捷键注册失败：Alt+M / Alt+V / F9 都被占用', 4200);
      return () => {};
    }

    function apply(ctx) {
      disposed = false;
      ensureStyle();
      migrateRevisionModeOff();
      setupVoiceRevisionSettings(ctx);
      registerBridge(ctx);
      const registration = registerShortcut(ctx);
      ctx.effect(() => [registration], 'voice-continuous: shortcut');
      ctx.effect(() => setupEscapeCancel(), 'voice-continuous: escape cancel');
      ctx.effect(() => setupHoldSpaceVoice(), 'voice-continuous: hold-space voice');
      ctx.effect(() => setupQuestionVoice(), 'voice-continuous: question prompt voice');

      ctx.effect(() => () => {
        disposed = true;
        spaceReleasePending = false;
        stopRevisionTracking(false);
        const abort = recordingAbort;
        recordingGeneration += 1;
        recordingAbort = null;
        recordingTextarea = null;
        questionVoiceFeedback = null;
        recordingInsertions = null;
        recordingInsertedText = '';
        try {
          if (abort !== null) abort.abort();
        } catch {
          /* ignore */
        }
        try { cleanupAudio(); } catch { /* ignore */ }
        phase = 'idle';
        queue = [];
        inFlight = null;
        activityMessage = '';
        notifyUi();
        uiListeners.clear();
        try {
          const style = document.getElementById(STYLE_ID);
          if (style !== null) style.remove();
        } catch { /* ignore */ }
        try {
          const element = document.getElementById(HUD_ID);
          if (element !== null) element.remove();
        } catch { /* ignore */ }
        hud = null;
        if (hudTimer !== null) {
          clearTimeout(hudTimer);
          hudTimer = null;
        }
        try { delete window.__dshVoiceContinuous; } catch { /* ignore */ }
      }, 'voice-continuous: dispose');

      if (typeof ctx.inject === 'function') {
        const pending = ctx.inject(['remote.speech'], (inner) => {
          speechRemote = inner.remote && inner.remote.speech ? inner.remote.speech : null;
          if (speechRemote === null && typeof inner.get === 'function') speechRemote = inner.get('remote.speech');
          notifyUi();
          if (typeof inner.effect === 'function') {
            inner.effect(() => () => {
              speechRemote = null;
              notifyUi();
            }, 'voice-continuous: speech remote');
          }
        });
        if (pending && typeof pending.catch === 'function') {
          pending.catch((error) => {
            if (typeof console !== 'undefined' && typeof console.warn === 'function') {
              console.warn('[voice-continuous] speech remote unavailable', error);
            }
          });
        }
      }

      window.__dshVoiceContinuous = {
        start: () => startRecording(),
        stop: () => stopRecording(),
        cancel: () => cancelRecording(),
        toggle,
        getState: () => ({
          phase,
          writtenChunks,
          failedChunks,
          queued: queue.length,
          inFlight: inFlight !== null,
          speechReady: speechRemote !== null,
          revisionMode: config.revisionMode === true,
          revisionCount: loadLearnedCorrections().length,
          revisionSession: revisionSession !== null,
        }),
        getConfig: () => ({ ...config }),
        setConfig: (patch) => {
          if (patch && typeof patch === 'object') {
            if (patch.chunkSeconds !== undefined) {
              config.chunkSeconds = clamp(patch.chunkSeconds, 5, 120, config.chunkSeconds);
              if (config.maxChunkSeconds < config.chunkSeconds) config.maxChunkSeconds = config.chunkSeconds;
            }
            if (patch.maxChunkSeconds !== undefined) config.maxChunkSeconds = clamp(patch.maxChunkSeconds, config.chunkSeconds, 120, config.maxChunkSeconds);
            if (patch.silenceMs !== undefined) config.silenceMs = clamp(patch.silenceMs, 200, 5000, config.silenceMs);
            if (patch.silenceThreshold !== undefined) config.silenceThreshold = clamp(patch.silenceThreshold, 0.001, 0.2, config.silenceThreshold);
            if (patch.maxRetries !== undefined) config.maxRetries = clamp(patch.maxRetries, 0, 5, config.maxRetries);
            if (typeof patch.language === 'string' && patch.language.trim() !== '') config.language = patch.language.trim();
            if (typeof patch.revisionMode === 'boolean') setRevisionModeEnabled(patch.revisionMode);
            if (patch.spaceHoldMs !== undefined) config.spaceHoldMs = clamp(patch.spaceHoldMs, 250, 1500, config.spaceHoldMs);
            try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch { /* ignore */ }
          }
          return { ...config };
        },
        getLearnedCorrections: () => loadLearnedCorrections(),
        clearLearnedCorrections: () => clearLearnedCorrections(),
      };
    }

    const inject = ['remote', 'slots', 'shortcuts'];
    return { name: 'dsh-voice-autoenhance', inject, apply };
    })();
    const quickKeysPlugin = (() => {
    'use strict';

    const react = require('react');

    // Markdown TOC: collapse, resize, shortcut, small collapsed rail.
    const QUOTE_DEFAULT_OFF_MIGRATION_KEY = 'dsh-quick-keys:quote-default-off:v1';
    const MD_TOC_ATTR = 'data-dsh-md-toc';
    const MD_TOC_STYLE_ID = 'dsh-md-toc-style';
    const MD_TOC_PREFS_KEY = 'dsh-quick-keys:markdown-toc:prefs:v1';
    const MD_TOC_DEFAULT_WIDTH = 200;
    const MD_TOC_MIN_WIDTH = 120;
    const MD_TOC_MAX_WIDTH = 420;
    const COMPLETION_SOUND_PREFS_KEY = 'dsh-quick-keys:completion-sound:v1';
    const COMPLETION_SOUND_STYLE_ID = 'dsh-quick-keys-completion-sound-style';
    const COMPLETION_SOUND_CHOICES = [
      { id: 'chime', label: '清脆双音' },
      { id: 'bell', label: '圆润铃音' },
      { id: 'soft', label: '柔和双音' },
      { id: 'beep', label: '短促单音' },
    ];
    const COMPLETION_SOUND_IDS = new Set(COMPLETION_SOUND_CHOICES.map((choice) => choice.id));
    const COMPLETION_SOUND_DEFAULTS = Object.freeze({ enabled: true, sound: 'chime', volume: 60 });
    let completionAudioContext = null;
    let mdTocPrefs = null;
    let toastElement = null;
    let toastTimer = null;

    function toast(text) {
      try {
        if (toastElement === null || !toastElement.isConnected) {
          toastElement = document.createElement('div');
          toastElement.style.cssText = [
            'position:fixed',
            'left:50%',
            'bottom:96px',
            'transform:translateX(-50%)',
            'z-index:100001',
            'max-width:min(420px,calc(100vw - 36px))',
            'padding:8px 12px',
            'border-radius:999px',
            'background:rgba(15,17,21,.94)',
            'color:#fff',
            'font:12px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif',
            'box-shadow:0 6px 22px rgba(0,0,0,.28)',
            'pointer-events:none',
            'white-space:nowrap',
            'overflow:hidden',
            'text-overflow:ellipsis',
          ].join(';');
          document.body.appendChild(toastElement);
        }
        toastElement.textContent = text;
        if (toastTimer !== null) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          toastTimer = null;
          if (toastElement !== null) {
            toastElement.remove();
            toastElement = null;
          }
        }, 2600);
      } catch {
        /* 提示失败忽略 */
      }
    }

    function runQuickPrompt() {
      // Community replacement first: @y1x1n/dsh-prompt-optimizer adds a
      // context-aware Optimize button and result dock. Fall back to the
      // original dsh-quick-prompt one-click button when it is not installed.
      const optimizer = document.querySelector('button.dsh-po-opt');
      if (optimizer !== null) {
        if (optimizer.disabled) {
          toast(optimizer.title || '提示词优化暂不可用');
          return;
        }
        optimizer.click();
        return;
      }
      const button = document.querySelector('button[data-dsh-part="enhance"]');
      if (button === null) {
        toast('找不到「增强」或「优化」按钮（Quick Prompt / Prompt Optimizer 未加载？）');
        return;
      }
      if (button.disabled) {
        toast('增强正在进行中…');
        return;
      }
      button.click();
    }

    const FORGE_MODE_KEY = 'quick-keys.promptForge.mode';
    const FORGE_MODE_LABELS = { standard: '标准优化', discovery: '需求发现', audit: '风险控制', rethink: '换思路' };
    let forgeOneShotStrategy = null;
    let forgeOneShotIdea = null;
    let lastGeneratingForgeMode = 'discovery';
    let refreshForgeModeBar = () => {};
    let openForgePanel = null;
    let triggerForgeAutoRegenerate = () => false;
    function currentForgeMode() {
      try {
        const value = window.localStorage.getItem(FORGE_MODE_KEY);
        if (value === 'standard' || value === 'discovery' || value === 'audit' || value === 'rethink') return value;
      } catch { /* localStorage may be unavailable */ }
      return 'discovery';
    }
    (() => { const initial = currentForgeMode(); if (initial !== 'rethink') lastGeneratingForgeMode = initial; })();
    function setForgeMode(mode, announce = true) {
      if (!(mode in FORGE_MODE_LABELS)) return;
      const previousMode = currentForgeMode();
      if (mode !== 'rethink') lastGeneratingForgeMode = mode;
      try { window.localStorage.setItem(FORGE_MODE_KEY, mode); } catch { /* session-only */ }
      refreshForgeModeBar();
      let rerun = false;
      // Switching mode while a completed optimization result is visible should
      // automatically run once again on the original/current source draft.
      // announce=false is used by explicit flows (idea adoption) that trigger
      // their own regeneration with extra one-shot inputs.
      if (announce && mode !== previousMode) rerun = triggerForgeAutoRegenerate();
      if (announce) toast('提示词优化模式：' + FORGE_MODE_LABELS[mode] + (rerun ? '；正在基于原文重新优化' : ''));
    }
    function setupPromptForgeUI() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
      const originalFetch = typeof window.fetch === 'function' ? window.fetch : null;
      let lastForgeModeUsed = null;
      const forgeFetch = function(input, init) {
        try {
          const url = typeof input === 'string' ? input : (input && typeof input.url === 'string' ? input.url : '');
          if (originalFetch && url.includes('dsh-prompt-optimizer/optimize') && init && typeof init.body === 'string') {
            const payload = JSON.parse(init.body);
            // Review requests are read-only审核 and must not consume mode/idea one-shots or be rewritten.
            if (payload && typeof payload === 'object' && payload.forgeAction !== 'review') {
              const mode = currentForgeMode();
              payload.forgeMode = mode;
              window.__dshForgeLastRequestMode = mode;
              if (forgeOneShotIdea) {
                // A human-selected rethink direction: generate a full prompt in the
                // last real generating mode, with the chosen idea as an explicit input.
                payload.forgeIdea = forgeOneShotIdea;
                payload.forgeStrategy = 'fresh';
                delete payload.previous;
                forgeOneShotIdea = null;
                forgeOneShotStrategy = null;
              } else {
                // Switching mode starts a fresh interpretation of the current composer text.
                if (lastForgeModeUsed !== null && mode !== lastForgeModeUsed) {
                  payload.forgeStrategy = 'fresh';
                  delete payload.previous;
                }
                if (forgeOneShotStrategy) {
                  payload.forgeStrategy = forgeOneShotStrategy;
                  forgeOneShotStrategy = null;
                }
              }
              lastForgeModeUsed = mode;
              init = { ...init, body: JSON.stringify(payload) };
            }
          }
        } catch { /* let the original request proceed unchanged */ }
        return originalFetch ? originalFetch.call(window, input, init) : Promise.reject(new Error('fetch unavailable'));
      };
      if (originalFetch) window.fetch = forgeFetch;
      const STYLE_ID = 'dsh-forge-layout-style';
      let style = document.getElementById(STYLE_ID);
      if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        style.textContent = `
[data-forge-panel="1"]{position:fixed!important;left:50%!important;bottom:var(--forge-overlay-bottom,150px)!important;transform:translateX(-50%)!important;z-index:2147483000!important;display:flex!important;flex-direction:column!important;width:min(980px,calc(100vw - 48px),var(--forge-overlay-width,980px))!important;max-width:100%!important;max-height:min(58vh,560px,calc(100vh - var(--forge-overlay-bottom,150px) - 20px))!important;margin:0!important;padding:10px 12px!important;box-sizing:border-box!important;overflow:hidden!important;box-shadow:0 12px 36px rgba(0,0,0,.22),0 2px 8px rgba(0,0,0,.12)!important}
[data-forge-panel="1"]>*{flex:0 0 auto;min-width:0;max-width:100%}
[data-forge-panel="1"]>[data-forge-body="1"]{flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important;overflow-x:hidden!important;padding-right:4px!important;scrollbar-gutter:stable}
[data-forge-body="1"] *{max-width:none!important;box-sizing:border-box!important}
[data-forge-body="1"]>div[style*="max-height"]{max-height:none!important;overflow:visible!important}
[data-forge-body="1"] pre,[data-forge-body="1"] code{white-space:pre-wrap!important;overflow-wrap:anywhere!important;word-break:break-word!important}
[data-forge-body="1"] pre{max-height:none!important;overflow:visible!important}
[data-forge-analysis-markdown="1"]{overflow-x:auto!important;max-width:100%!important;overflow-wrap:anywhere!important}
[data-forge-analysis-markdown="1"] table{width:100%!important;border-collapse:collapse!important;table-layout:auto!important;margin:4px 0!important}
[data-forge-analysis-markdown="1"] th,[data-forge-analysis-markdown="1"] td{border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.28))!important;padding:3px 7px!important;text-align:left!important;vertical-align:top!important;white-space:normal!important;overflow-wrap:anywhere!important;word-break:break-word!important}
[data-forge-analysis-markdown="1"] th{font-weight:600!important}
[data-forge-analysis-markdown="1"] h1,[data-forge-analysis-markdown="1"] h2,[data-forge-analysis-markdown="1"] h3,[data-forge-analysis-markdown="1"] h4{margin:6px 0 3px!important;font-size:1em!important;line-height:1.45!important}
[data-forge-analysis-markdown="1"] ul,[data-forge-analysis-markdown="1"] ol{margin:3px 0!important;padding-left:1.45em!important}
[data-forge-analysis-markdown="1"] p{margin:3px 0!important}
[data-forge-body="1"] textarea.dsh-po-edit{display:block!important;width:100%!important;box-sizing:border-box!important;min-height:120px!important;height:22vh!important;max-height:min(28vh,calc(100vh - var(--forge-overlay-bottom,150px) - 170px))!important;overflow-y:auto!important;overflow-x:hidden!important;resize:vertical!important;border:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.28))!important;border-radius:7px!important;background:var(--dsw-alias-bg-layer-3,transparent)!important;color:inherit!important;padding:6px 8px!important;margin:2px 0 0!important;font:inherit!important;line-height:1.55!important;outline:none!important;white-space:pre-wrap!important;overflow-wrap:anywhere!important}
[data-forge-body="1"] textarea.dsh-po-edit:focus{border-color:var(--dsw-alias-state-info-primary,rgba(70,130,255,.75))!important;box-shadow:0 0 0 2px rgba(70,130,255,.12)!important}
[data-forge-removed="1"]{display:none!important}
[data-dsh-forge-modebar="1"]{position:static!important;display:flex!important;flex-wrap:wrap!important;align-items:center!important;gap:6px!important;align-self:stretch!important;margin-top:6px!important;padding:6px 0 0!important;border:0!important;border-top:1px solid var(--dsw-alias-border-l3,rgba(128,128,128,.22))!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;max-width:100%!important}
[data-dsh-forge-modebar="1"] button{max-width:100%;white-space:nowrap!important}
@media(max-width:760px){[data-forge-panel="1"]{width:min(calc(100vw - 24px),var(--forge-overlay-width,980px))!important;padding:8px!important}[data-dsh-forge-modebar="1"]{gap:4px!important}}
`;
        document.head.appendChild(style);
      }
      let bar = null;
      const swallowKey = (event) => {
        event.preventDefault();
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
      };
      const makeButton = (label, title, onClick) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.title = title;
        button.style.cssText = 'border:1px solid rgba(127,127,127,.35);border-radius:6px;padding:3px 8px;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:12px;line-height:1.45;';
        button.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); onClick(); });
        return button;
      };
      const updateBar = () => {
        if (!bar || !bar.isConnected) return;
        const active = currentForgeMode();
        for (const button of bar.querySelectorAll('button[data-forge-mode]')) {
          const on = button.getAttribute('data-forge-mode') === active;
          button.style.fontWeight = on ? '700' : '400';
          button.style.borderColor = on ? 'currentColor' : 'rgba(127,127,127,.35)';
          button.style.opacity = on ? '1' : '.72';
        }
      };
      refreshForgeModeBar = updateBar;
      triggerForgeAutoRegenerate = () => {
        const optimize = document.querySelector('button.dsh-po-opt');
        if (!openForgePanel || !openForgePanel.isConnected || !optimize || optimize.disabled) return false;
        window.dispatchEvent(new CustomEvent('dsh-forge-regenerate'));
        return true;
      };
      const positionPanel = (panel) => {
        if (!panel || !panel.isConnected) return;
        try {
          const seat = document.querySelector('[data-composer-seat]');
          const rect = seat ? seat.getBoundingClientRect() : null;
          const viewportH = window.innerHeight || document.documentElement.clientHeight || 0;
          const bottom = rect && rect.top > 80 && viewportH > 0 ? Math.max(12, viewportH - rect.top + 8) : 150;
          const availableWidth = rect && rect.width > 260 ? rect.width : 980;
          panel.style.setProperty('--forge-overlay-bottom', Math.round(bottom) + 'px');
          panel.style.setProperty('--forge-overlay-width', Math.round(Math.max(300, availableWidth)) + 'px');
        } catch { /* CSS fallback coordinates still apply */ }
      };
      const ensureBar = () => {
        const optimize = document.querySelector('button.dsh-po-opt');
        const panel = document.querySelector('[role="region"][aria-label="提示词优化"], [role="region"][aria-label="Prompt Optimizer"], [role="region"][aria-label="Prompt optimizer"]');
        if (!optimize || !panel) {
          if (bar) { bar.remove(); bar = null; openForgePanel = null; updateBar(); refreshForgeModeBar = () => {}; }
          return;
        }
        openForgePanel = panel;
        panel.setAttribute('data-forge-panel', '1');
        positionPanel(panel);
        // Single execution entry: Alt+E / composer Optimize. Remove the panel's
        // duplicate retry (it used the stale last-submitted snapshot).
        for (const button of panel.querySelectorAll('button.dsh-po-btn')) {
          const text = (button.textContent || '').trim();
          const title = (button.getAttribute('title') || '').trim();
          if (text === '重新优化' || text === 'Re-optimize' || text === '重试' || text === 'Retry'
            || title.startsWith('重新运行优化') || title.startsWith('Re-runs optimization')) {
            button.setAttribute('data-forge-removed', '1');
            button.style.display = 'none';
            button.tabIndex = -1;
          }
        }
        for (const child of panel.children) {
          if (child === bar) continue;
          if (child.querySelector && child.querySelector('pre')) child.setAttribute('data-forge-body', '1');
          else if (child.querySelector && child.querySelectorAll(':scope > button.dsh-po-btn').length > 0) child.setAttribute('data-forge-actions', '1');
        }
        if (!bar || !bar.isConnected || bar.parentNode !== panel) {
          if (!bar) {
            bar = document.createElement('div');
            bar.setAttribute('data-dsh-forge-modebar', '1');
            bar.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:6px;font-size:12px;';
            const title = document.createElement('span');
            title.textContent = 'Forge 模式';
            title.style.cssText = 'opacity:.7;margin-right:2px;';
            bar.appendChild(title);
            for (const [mode, label] of Object.entries(FORGE_MODE_LABELS)) {
              const button = makeButton(label, '提示词优化模式：' + label, () => setForgeMode(mode));
              button.setAttribute('data-forge-mode', mode);
              bar.appendChild(button);
            }
          }
          panel.appendChild(bar);
        }
        updateBar();
      };
      const observer = typeof MutationObserver === 'function' ? new MutationObserver(ensureBar) : null;
      if (observer) observer.observe(document.body, { subtree: true, childList: true, characterData: true });
      const onForgeKeyDown = (event) => {
        if (!document.querySelector('button.dsh-po-opt')) return;
        const alt = event.altKey || (typeof event.getModifierState === 'function' && event.getModifierState('Alt'));
        if (!alt || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
        const code = String(event.code || '');
        const match = /^(?:Digit|Numpad)([1-4])$/.exec(code);
        let digit = match ? match[1] : '';
        if (!digit && /^[1-4]$/.test(String(event.key || ''))) digit = String(event.key);
        if (!digit) {
          const keyCode = Number(event.keyCode || event.which || 0);
          if (keyCode >= 49 && keyCode <= 52) digit = String(keyCode - 48);
        }
        const modeByDigit = { '1': 'standard', '2': 'discovery', '3': 'audit', '4': 'rethink' };
        if (digit && modeByDigit[digit]) {
          swallowKey(event);
          setForgeMode(modeByDigit[digit]);
          return;
        }
      };
      // Replace-input shortcut: double-tap LEFT Alt only (no Alt+Enter).
      // First tap is recorded on a clean left-Alt release; using Alt as a modifier
      // or clicking in between cancels the gesture.
      let leftAltDown = false;
      let leftAltUsedAsModifier = false;
      let lastLeftAltTapAt = 0;
      const ALT_DOUBLE_MIN_MS = 40;
      const ALT_DOUBLE_MAX_MS = 400;
      const isLeftAltEvent = (event) => event.key === 'Alt' && (event.code === 'AltLeft' || event.location === 1);
      const onLeftAltKeyDown = (event) => {
        if (!isLeftAltEvent(event)) {
          if (leftAltDown) leftAltUsedAsModifier = true;
          return;
        }
        if (event.repeat) return;
        leftAltDown = true;
        leftAltUsedAsModifier = false;
        // If the result panel has a usable Replace button, keep this Alt tap from
        // opening a menu; ordinary Alt shortcuts are still handled on later keys.
        if (optimizerPanelAction('replace')) event.preventDefault();
      };
      const onLeftAltKeyUp = (event) => {
        if (!isLeftAltEvent(event)) return;
        if (!leftAltDown) return;
        const cleanTap = !leftAltUsedAsModifier;
        leftAltDown = false;
        leftAltUsedAsModifier = false;
        if (!cleanTap) { lastLeftAltTapAt = 0; return; }
        const now = Date.now();
        const gap = now - lastLeftAltTapAt;
        if (lastLeftAltTapAt > 0 && gap >= ALT_DOUBLE_MIN_MS && gap <= ALT_DOUBLE_MAX_MS) {
          lastLeftAltTapAt = 0;
          if (optimizerPanelAction('replace')) {
            event.preventDefault();
            runOptimizerReplace();
          }
          return;
        }
        lastLeftAltTapAt = now;
      };
      const onLeftAltPointerDown = () => {
        if (leftAltDown) leftAltUsedAsModifier = true;
        lastLeftAltTapAt = 0;
      };
      const onLeftAltBlur = () => {
        leftAltDown = false;
        leftAltUsedAsModifier = false;
        lastLeftAltTapAt = 0;
      };
      window.addEventListener('keydown', onLeftAltKeyDown, true);
      window.addEventListener('keyup', onLeftAltKeyUp, true);
      window.addEventListener('pointerdown', onLeftAltPointerDown, true);
      window.addEventListener('blur', onLeftAltBlur);
      const onForgeChooseIdea = (event) => {
        const detail = event && event.detail;
        const idea = String(detail && typeof detail === 'object' ? detail.text : detail || '').trim();
        if (!idea) return;
        const target = lastGeneratingForgeMode in FORGE_MODE_LABELS && lastGeneratingForgeMode !== 'rethink' ? lastGeneratingForgeMode : 'discovery';
        setForgeMode(target, false);
        forgeOneShotIdea = idea.slice(0, 4000);
        forgeOneShotStrategy = 'fresh';
        const optimize = document.querySelector('button.dsh-po-opt');
        if (!optimize || optimize.disabled) {
          forgeOneShotIdea = null;
          forgeOneShotStrategy = null;
          toast('当前无法按此思路优化，请确认输入框有草稿且未在优化中');
          return;
        }
        if (!triggerForgeAutoRegenerate()) {
          forgeOneShotIdea = null;
          forgeOneShotStrategy = null;
          toast('当前无法按此思路优化，请确认输入框有草稿且未在优化中');
          return;
        }
        toast('按所选思路，用「' + FORGE_MODE_LABELS[target] + '」生成优化稿');
      };
      window.addEventListener('dsh-forge-choose-idea', onForgeChooseIdea);
      window.addEventListener('keydown', onForgeKeyDown, true);
      const onForgeResize = () => { if (openForgePanel && openForgePanel.isConnected) positionPanel(openForgePanel); };
      window.addEventListener('resize', onForgeResize);
      try { ensureBar(); } catch (error) { console.warn('[dsh-quick-keys] prompt forge UI failed:', error); }
      return () => {
        if (observer) observer.disconnect();
        if (bar) bar.remove();
        const styleNode = document.getElementById(STYLE_ID);
        if (styleNode) styleNode.remove();
        window.removeEventListener('keydown', onForgeKeyDown, true);
        window.removeEventListener('keydown', onLeftAltKeyDown, true);
        window.removeEventListener('keyup', onLeftAltKeyUp, true);
        window.removeEventListener('pointerdown', onLeftAltPointerDown, true);
        window.removeEventListener('blur', onLeftAltBlur);
        window.removeEventListener('dsh-forge-choose-idea', onForgeChooseIdea);
        forgeOneShotIdea = null;
        window.removeEventListener('resize', onForgeResize);
        openForgePanel = null;
        if (refreshForgeModeBar === updateBar) refreshForgeModeBar = () => {};
        triggerForgeAutoRegenerate = () => false;
        if (originalFetch && window.fetch === forgeFetch) window.fetch = originalFetch;
        forgeOneShotStrategy = null;
        lastForgeModeUsed = null;
      };
    }

    function optimizerPanelAction(kind) {
      const panels = Array.from(document.querySelectorAll('[role="region"][aria-label="提示词优化"], [role="region"][aria-label="Prompt Optimizer"], [role="region"][aria-label="Prompt optimizer"]'));
      const panel = panels.find((node) => { try { return node.getClientRects().length > 0; } catch { return false; } });
      if (!panel) return null;
      const buttons = Array.from(panel.querySelectorAll('button.dsh-po-btn')).filter((button) => button instanceof Element && button.isConnected);
      const label = (button) => (button.textContent || '').trim();
      if (kind === 'replace') {
        return buttons.find((button) => {
          const text = label(button);
          return text === '替换输入框' || text === 'Replace Input';
        }) || null;
      }
      return buttons.find((button) => {
        const text = label(button);
        const title = (button.getAttribute('title') || '').trim();
        return text === '重新优化' || text === 'Re-optimize' || text === '重试' || text === 'Retry'
          || title.startsWith('重新运行优化') || title.startsWith('Re-runs optimization');
      }) || null;
    }
    function runOptimizerReplace() {
      const button = optimizerPanelAction('replace');
      if (!button || button.disabled) {
        toast('当前没有可替换的提示词优化结果');
        return;
      }
      button.click();
    }
    function runQuickAsk() {
      const panel = document.querySelector('[data-dsh-sidechat]');
      if (panel !== null && panel.getAttribute('data-open') === 'true') {
        const collapse = panel.querySelector('button[title="收起面板"]')
          || panel.querySelector('button[title="Collapse panel"]')
          || Array.from(panel.querySelectorAll('.sb-header .sb-btn-icon')).pop();
        if (collapse) {
          collapse.click();
          return;
        }
        toast('找不到侧边快速提问的收起按钮');
        return;
      }
      const fab = document.querySelector('[data-dsh-sidechat-fab]');
      if (fab === null) {
        toast('找不到侧边快速提问按钮（dsh-quick-ask 未加载？）');
        return;
      }
      fab.click();
    }

    function runQuickToc() {
      const panel = document.querySelector('[data-dqt-panel]');
      const handle = document.querySelector('[title="展开大纲"], [title="Expand the outline"]');
      let handleInteractive = false;
      if (handle !== null) {
        try {
          const style = getComputedStyle(handle);
          handleInteractive = style.pointerEvents !== 'none' && style.visibility !== 'hidden' && Number.parseFloat(style.opacity || '1') > 0.05;
        } catch {
          handleInteractive = false;
        }
      }
      if (handleInteractive) {
        handle.click();
        return;
      }
      if (panel !== null) {
        const close = panel.querySelector('button[title="收起"], button[title="Collapse"]');
        if (close !== null) {
          close.click();
          return;
        }
        // 幕布/特殊布局没有折叠按钮时交给组件的 Esc 处理。
        document.dispatchEvent(new KeyboardEvent('keydown', {
          key: 'Escape',
          code: 'Escape',
          bubbles: true,
          cancelable: true,
        }));
        return;
      }
      if (handle !== null) {
        handle.click();
        return;
      }
      toast('找不到对话大纲按钮（dsh-quick-toc 未加载，或当前不在对话页）');
    }

    function sleep(ms) {
      return new Promise((resolve) => setTimeout(resolve, ms));
    }

    function sameBinding(left, right) {
      if (!left || !right || left.code !== right.code) return false;
      if ((left.secondCode || null) !== (right.secondCode || null)) return false;
      const modifiers = (binding) => Array.from(binding.modifiers || []).sort().join('+');
      return modifiers(left) === modifiers(right);
    }

    function closeSidePage(ctx) {
      const layout = typeof ctx.get === 'function' ? ctx.get('layout') : undefined;
      const sidebarRight = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined;
      try {
        const activePanel = layout && layout.panelInfo && typeof layout.panelInfo.getSnapshot === 'function'
          ? layout.panelInfo.getSnapshot().activePanelId
          : null;
        if (activePanel !== null && activePanel !== undefined) {
          layout.selectPanel(null);
          return;
        }
      } catch {
        /* 关闭全局页面失败时继续尝试右侧栏 */
      }
      try {
        if (sidebarRight && typeof sidebarRight.isExpanded === 'function' && sidebarRight.isExpanded()) {
          const tab = typeof sidebarRight.active === 'function' ? sidebarRight.active() : undefined;
          if (tab && typeof sidebarRight.close === 'function') {
            sidebarRight.close(tab.id);
            const remaining = typeof sidebarRight.active === 'function' ? sidebarRight.active() : undefined;
            if (remaining && remaining.id === tab.id && typeof sidebarRight.hide === 'function' && sidebarRight.isExpanded()) {
              sidebarRight.hide(tab.id);
            }
          }
        }
      } catch {
        /* 右侧栏关闭失败保持现状 */
      }
    }

    function closeAllSidePages(ctx) {
      const layout = typeof ctx.get === 'function' ? ctx.get('layout') : undefined;
      const sidebarRight = typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined;
      try {
        const activePanel = layout && layout.panelInfo && typeof layout.panelInfo.getSnapshot === 'function'
          ? layout.panelInfo.getSnapshot().activePanelId
          : null;
        if (activePanel !== null && activePanel !== undefined) layout.selectPanel(null);
      } catch {
        /* continue to close the right sidebar even if the global page fails */
      }
      try {
        if (sidebarRight) {
          const mounted = sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === 'function'
            ? sidebarRight.mounted.getSnapshot()
            : undefined;
          const sessionId = mounted || currentSessionId(ctx);
          let tabs = [];
          if (sessionId && typeof sidebarRight.tabsIn === 'function') {
            try { tabs = Array.from(sidebarRight.tabsIn(sessionId) || []); } catch { /* use active fallback */ }
          }
          // The guide is the panel's empty/default page, not a content page.
          // Close all content tabs first; the guide survives as the sole docked tab.
          tabs.filter((tab) => tab && tab.id !== undefined)
            .sort((left, right) => (left.kind === 'guide' ? 1 : 0) - (right.kind === 'guide' ? 1 : 0))
            .forEach((tab) => {
              try {
                if (sessionId && typeof sidebarRight.closeIn === 'function') sidebarRight.closeIn(sessionId, tab.id);
                else sidebarRight.close(tab.id);
              } catch { /* keep closing the remaining tabs */ }
            });
          // Fallback for older builds without tabsIn(), and to hide/collapse a
          // protected sole guide after all content tabs are gone.
          for (let attempt = 0; attempt < 64; attempt++) {
            const active = typeof sidebarRight.active === 'function' ? sidebarRight.active() : undefined;
            if (!active) break;
            try { sidebarRight.close(active.id); } catch { /* ignore */ }
            const remaining = typeof sidebarRight.active === 'function' ? sidebarRight.active() : undefined;
            if (!remaining) break;
            if (remaining.id === active.id) {
              try { if (typeof sidebarRight.hide === 'function') sidebarRight.hide(active.id); } catch { /* ignore */ }
              break;
            }
          }
          if (typeof sidebarRight.isExpanded === 'function' && sidebarRight.isExpanded()) {
            const remaining = typeof sidebarRight.active === 'function' ? sidebarRight.active() : undefined;
            if (remaining && typeof sidebarRight.hide === 'function') sidebarRight.hide(remaining.id);
            if (sidebarRight.isExpanded() && typeof sidebarRight.toggleExpanded === 'function') sidebarRight.toggleExpanded();
          }
        }
      } catch {
        /* ignore */
      }
    }

    function setupCloseAllShortcut(ctx) {
      const shortcuts = typeof ctx.get === 'function' ? ctx.get('shortcuts') : undefined;
      if (!shortcuts || typeof shortcuts.register !== 'function' || shortcuts.runtime !== 'desktop') {
        return () => {};
      }
      let disposed = false;
      let disposeCommand = null;
      const target = { code: 'KeyW', modifiers: ['primary', 'alt', 'shift'] };
      const prepared = shortcuts.describeBinding(target);
      if (prepared.binding === null) return () => {};
      if (prepared.conflicts.length > 0) {
        console.warn('[quick-keys] Ctrl+Alt+Shift+W is occupied:', prepared.conflicts.join(', '));
        return () => {};
      }
      const prepare = async () => {
        for (let i = 0; i < 20 && !disposed; i++) {
          const current = shortcuts.config.getSnapshot();
          if (current.status === 'ready') break;
          await sleep(200);
        }
        if (disposed) return;
        if (shortcuts.config.getSnapshot().status !== 'ready') {
          console.warn('[quick-keys] shortcut config is not ready; Ctrl+Alt+Shift+W close-all is unavailable');
          return;
        }
        try {
          disposeCommand = shortcuts.register({
            id: 'quick-keys.closeAllPages',
            label: () => '关闭所有页面',
            aliases: ['close all pages', 'close all sidebar pages'],
            defaults: {},
            regions: ['page', 'editable', 'terminal'],
            modals: [],
            resolve: () => ({
              status: 'handled',
              run: () => closeAllSidePages(ctx),
            }),
          });
        } catch (error) {
          console.warn('[quick-keys] Ctrl+Alt+Shift+W close-all registration failed', error);
          return;
        }
        if (disposed || typeof disposeCommand !== 'function') return;
        let bound = false;
        for (let attempt = 0; attempt < 6; attempt++) {
          if (disposed) return;
          const row = shortcuts.catalog.getSnapshot().find((entry) => entry.id === 'quick-keys.closeAllPages');
          if (!row) return;
          if (row.binding !== null && row.binding !== undefined && sameBinding(row.binding, prepared.binding)) {
            bound = true;
            break;
          }
          const latest = shortcuts.config.getSnapshot();
          if (latest.status !== 'ready') {
            await sleep(200);
            continue;
          }
          const result = await shortcuts.edit(
            { type: 'set', id: 'quick-keys.closeAllPages', binding: target },
            latest.revision,
          );
          if (disposed) return;
          if (result.status === 'saved') {
            bound = true;
            break;
          }
          if (result.status !== 'stale' && result.status !== 'not-ready') {
            console.warn('[quick-keys] could not bind close-all command:', result.status);
            return;
          }
          await sleep(150);
        }
        if (!bound) console.warn('[quick-keys] could not bind close-all command after retries');
      };
      void prepare().catch((error) => {
        console.warn('[quick-keys] Ctrl+Alt+Shift+W close-all setup failed', error);
      });
      return () => {
        disposed = true;
        if (typeof disposeCommand === 'function') disposeCommand();
        disposeCommand = null;
      };
    }

    function setupCloseShortcut(ctx) {
      const shortcuts = typeof ctx.get === 'function' ? ctx.get('shortcuts') : undefined;
      if (!shortcuts || typeof shortcuts.register !== 'function' || shortcuts.runtime !== 'desktop') {
        return () => {};
      }
      let disposed = false;
      let disposeCommand = null;
      const target = { code: 'KeyW', modifiers: ['primary'] };
      const prepared = shortcuts.describeBinding(target);
      if (prepared.binding === null) return () => {};
      if (prepared.conflicts.some((id) => id !== 'page.close')) {
        console.warn('[quick-keys] Ctrl+W is occupied:', prepared.conflicts.join(', '));
        return () => {};
      }

      const prepare = async () => {
        for (let i = 0; i < 20 && !disposed; i++) {
          const current = shortcuts.config.getSnapshot();
          if (current.status === 'ready') break;
          await sleep(200);
        }
        if (disposed) return;
        const current = shortcuts.config.getSnapshot();
        if (current.status !== 'ready') {
          console.warn('[quick-keys] shortcut config is not ready; Ctrl+W close is unavailable');
          return;
        }
        let page = shortcuts.catalog.getSnapshot().find((entry) => entry.id === 'page.close');
        if (!page) {
          // Right Sidebar contributes page.close; wait briefly for startup ordering.
          for (let i = 0; i < 20 && !disposed && !page; i++) {
            await sleep(100);
            page = shortcuts.catalog.getSnapshot().find((entry) => entry.id === 'page.close');
          }
        }
        if (disposed || !page) return;
        let unbound = false;
        for (let attempt = 0; attempt < 6; attempt++) {
          if (disposed) return;
          const currentPage = shortcuts.catalog.getSnapshot().find((entry) => entry.id === 'page.close');
          if (!currentPage) return;
          if (currentPage.binding === null || currentPage.binding === undefined || !sameBinding(currentPage.binding, prepared.binding)) {
            unbound = true;
            break;
          }
          const latest = shortcuts.config.getSnapshot();
          if (latest.status !== 'ready') {
            await sleep(200);
            continue;
          }
          const result = await shortcuts.edit(
            { type: 'set', id: 'page.close', binding: null },
            latest.revision,
          );
          if (disposed) return;
          if (result.status === 'saved') {
            unbound = true;
            break;
          }
          if (result.status !== 'stale' && result.status !== 'not-ready') {
            console.warn('[quick-keys] could not unregister page.close:', result.status);
            return;
          }
          await sleep(150);
        }
        if (!unbound) {
          console.warn('[quick-keys] could not unregister page.close after retries');
          return;
        }
        if (disposed) return;
        const remaining = shortcuts.describeBinding(target);
        if (remaining.conflicts.length > 0) {
          console.warn('[quick-keys] Ctrl+W still conflicts:', remaining.conflicts.join(', '));
          return;
        }
        try {
          disposeCommand = shortcuts.register({
            id: 'quick-keys.closeSidePage',
            label: () => '关闭侧边页面',
            aliases: ['close sidebar page', 'close page'],
            defaults: {},
            regions: ['page', 'editable', 'terminal'],
            modals: [],
            resolve: () => ({
              status: 'handled',
              run: () => closeSidePage(ctx),
            }),
          });
        } catch (error) {
          console.warn('[quick-keys] Ctrl+W close registration failed', error);
          return;
        }
        if (disposed || typeof disposeCommand !== 'function') return;
        let bound = false;
        for (let attempt = 0; attempt < 6; attempt++) {
          if (disposed) return;
          const row = shortcuts.catalog.getSnapshot().find((entry) => entry.id === 'quick-keys.closeSidePage');
          if (!row) return;
          if (row.binding !== null && row.binding !== undefined && sameBinding(row.binding, prepared.binding)) {
            bound = true;
            break;
          }
          const latest = shortcuts.config.getSnapshot();
          if (latest.status !== 'ready') {
            await sleep(200);
            continue;
          }
          const result = await shortcuts.edit(
            { type: 'set', id: 'quick-keys.closeSidePage', binding: target },
            latest.revision,
          );
          if (disposed) return;
          if (result.status === 'saved') {
            bound = true;
            break;
          }
          if (result.status !== 'stale' && result.status !== 'not-ready') {
            console.warn('[quick-keys] could not bind close command:', result.status);
            return;
          }
          await sleep(150);
        }
        if (!bound) console.warn('[quick-keys] could not bind close command after retries');
      };

      void prepare().catch((error) => {
        console.warn('[quick-keys] Ctrl+W close setup failed', error);
      });
      return () => {
        disposed = true;
        if (typeof disposeCommand === 'function') disposeCommand();
        disposeCommand = null;
      };
    }

    function ensureMdTocStyle() {
      if (document.getElementById(MD_TOC_STYLE_ID) !== null) return;
      const style = document.createElement('style');
      style.id = MD_TOC_STYLE_ID;
      style.textContent = [
        '[data-dsh-md-toc]{order:-1;position:relative;flex:0 0 var(--dsh-md-toc-width,200px);width:var(--dsh-md-toc-width,200px);min-width:0;height:100%;display:flex;flex-direction:column;box-sizing:border-box;overflow:hidden;border-right:.5px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:var(--dsh-content-font-family,inherit);font-size:11px;line-height:1.4;}',
        '[data-dsh-md-toc] .dsh-md-toc-header{flex:none;display:flex;align-items:center;justify-content:space-between;gap:4px;padding:6px 12px 4px 10px;}',
        '[data-dsh-md-toc] .dsh-md-toc-title{flex:1 1 auto;min-width:0;padding:0;font-weight:600;color:var(--dsw-alias-label-secondary);letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
        '[data-dsh-md-toc] .dsh-md-toc-toggle{flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:15px;line-height:1;cursor:pointer;}',
        '[data-dsh-md-toc] .dsh-md-toc-toggle:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
        '[data-dsh-md-toc] .dsh-md-toc-toggle:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px;}',
        '[data-dsh-md-toc] .dsh-md-toc-rail{display:none;}',
        '[data-dsh-md-toc] .dsh-md-toc-list{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 6px 12px;}',
        '[data-dsh-md-toc] .dsh-md-toc-item{display:block;box-sizing:border-box;width:100%;margin:0;padding:3px 6px 3px calc(6px + var(--dsh-md-toc-depth,0) * 8px);border:0;border-radius:5px;background:transparent;color:inherit;font:inherit;line-height:1.4;text-align:left;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;}',
        '[data-dsh-md-toc] .dsh-md-toc-item:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.12));}',
        '[data-dsh-md-toc] .dsh-md-toc-item:focus-visible{outline:2px solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:-2px;}',
        '[data-dsh-md-toc] .dsh-md-toc-resizer{position:absolute;top:0;right:0;bottom:0;width:5px;cursor:col-resize;touch-action:none;z-index:2;}',
        '[data-dsh-md-toc] .dsh-md-toc-resizer::after{content:"";position:absolute;top:0;bottom:0;right:1px;width:1px;background:transparent;}',
        '[data-dsh-md-toc] .dsh-md-toc-resizer:hover::after,[data-dsh-md-toc][data-resizing] .dsh-md-toc-resizer::after{background:var(--dsw-alias-border-l1,var(--dsw-alias-border-l2));}',
        '[data-dsh-md-toc][data-collapsed]{flex:0 0 18px;width:18px;border-right-color:transparent;background:transparent;}',
        '[data-dsh-md-toc][data-collapsed] .dsh-md-toc-header{justify-content:center;padding:3px 0 0;}',
        '[data-dsh-md-toc][data-collapsed] .dsh-md-toc-title{display:none;}',
        '[data-dsh-md-toc][data-collapsed] .dsh-md-toc-toggle{width:18px;height:26px;font-size:13px;opacity:.65;}',
        '[data-dsh-md-toc][data-collapsed] .dsh-md-toc-toggle:hover{opacity:1;}',
        '[data-dsh-md-toc][data-collapsed] .dsh-md-toc-list{display:none;}',
        '[data-dsh-md-toc][data-collapsed] .dsh-md-toc-resizer{display:none;}',
      ].join('');
      document.head.appendChild(style);
    }

    function clampMdTocWidth(width) {
      const numeric = Number(width);
      if (!Number.isFinite(numeric)) return MD_TOC_DEFAULT_WIDTH;
      return Math.min(MD_TOC_MAX_WIDTH, Math.max(MD_TOC_MIN_WIDTH, Math.round(numeric)));
    }

    function loadMdTocPrefs() {
      let width = MD_TOC_DEFAULT_WIDTH;
      let collapsed = false;
      try {
        const raw = localStorage.getItem(MD_TOC_PREFS_KEY);
        if (raw !== null) {
          const data = JSON.parse(raw);
          if (data && data.width !== undefined) width = clampMdTocWidth(data.width);
          if (data && data.collapsed === true) collapsed = true;
        }
      } catch {
        /* 偏好损坏时用默认值 */
      }
      return { width, collapsed };
    }

    function saveMdTocPrefs() {
      try {
        if (mdTocPrefs !== null) localStorage.setItem(MD_TOC_PREFS_KEY, JSON.stringify(mdTocPrefs));
      } catch {
        /* 无法保存时仍保留本次会话中的尺寸 */
      }
    }

    function getMdTocPrefs() {
      if (mdTocPrefs === null) mdTocPrefs = loadMdTocPrefs();
      return mdTocPrefs;
    }

    function applyMdTocPrefs(toc) {
      const prefs = getMdTocPrefs();
      toc.style.setProperty('--dsh-md-toc-width', `${prefs.width}px`);
      toc.toggleAttribute('data-collapsed', prefs.collapsed);
      const toggle = toc.querySelector('.dsh-md-toc-toggle');
      if (toggle !== null) {
        toggle.textContent = prefs.collapsed ? '›' : '‹';
        const label = prefs.collapsed ? '展开目录（Alt+T）' : '收起目录（Alt+T）';
        toggle.title = label;
        toggle.setAttribute('aria-label', label);
        toggle.setAttribute('aria-expanded', String(!prefs.collapsed));
      }
      const resizer = toc.querySelector('.dsh-md-toc-resizer');
      if (resizer !== null) resizer.setAttribute('aria-valuenow', String(prefs.width));
    }

    function applyAllMdTocPrefs() {
      for (const toc of Array.from(document.querySelectorAll(`[${MD_TOC_ATTR}]`))) applyMdTocPrefs(toc);
    }

    function setMdTocCollapsed(collapsed) {
      mdTocPrefs = { ...getMdTocPrefs(), collapsed: Boolean(collapsed) };
      saveMdTocPrefs();
      applyAllMdTocPrefs();
    }

    function headingText(heading) {
      try {
        return String(heading.textContent || '').replace(/\s+/g, ' ').trim();
      } catch {
        return '';
      }
    }

    function collectMdHeadings(markdown) {
      return Array.from(markdown.querySelectorAll('h1,h2,h3,h4,h5,h6')).filter((heading) => (
        heading.closest('[data-footnotes]') === null && headingText(heading) !== ''
      ));
    }

    function jumpToMarkdownHeading(preview, heading) {
      try {
        const scroller = preview.querySelector('[data-textpreview-body]');
        if (scroller) {
          const bodyRect = scroller.getBoundingClientRect();
          const headingRect = heading.getBoundingClientRect();
          const target = scroller.scrollTop + (headingRect.top - bodyRect.top) - 4;
          scroller.scrollTop = Math.max(0, target);
          return;
        }
        heading.scrollIntoView({ block: 'start', behavior: 'instant' });
      } catch {
        /* 跳转失败不影响目录 */
      }
    }

    function updateMdToc(preview) {
      const content = preview.querySelector('[data-textpreview-content]');
      const markdown = preview.querySelector('[data-document-markdown]');
      if (!content || !markdown) return;
      const headings = collectMdHeadings(markdown);
      let toc = Array.from(content.children).find((child) => child.hasAttribute(MD_TOC_ATTR)) || null;
      if (headings.length === 0) {
        if (toc !== null) toc.remove();
        return;
      }
      if (toc === null) {
        toc = document.createElement('nav');
        toc.setAttribute(MD_TOC_ATTR, '');
        toc.setAttribute('aria-label', 'Markdown 目录');
        const header = document.createElement('div');
        header.className = 'dsh-md-toc-header';
        const title = document.createElement('div');
        title.className = 'dsh-md-toc-title';
        title.textContent = '目录';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'dsh-md-toc-toggle';
        toggle.addEventListener('click', () => setMdTocCollapsed(!getMdTocPrefs().collapsed));
        header.appendChild(title);
        header.appendChild(toggle);
        const rail = document.createElement('button');
        rail.type = 'button';
        rail.className = 'dsh-md-toc-rail';
        rail.textContent = '目录';
        rail.title = '展开目录';
        rail.setAttribute('aria-label', '展开目录');
        rail.addEventListener('click', () => setMdTocCollapsed(false));
        const list = document.createElement('div');
        list.className = 'dsh-md-toc-list';
        const resizer = document.createElement('div');
        resizer.className = 'dsh-md-toc-resizer';
        resizer.setAttribute('role', 'separator');
        resizer.setAttribute('aria-orientation', 'vertical');
        resizer.setAttribute('aria-label', '调整目录宽度');
        resizer.setAttribute('aria-valuemin', String(MD_TOC_MIN_WIDTH));
        resizer.setAttribute('aria-valuemax', String(MD_TOC_MAX_WIDTH));
        resizer.setAttribute('tabindex', '0');
        resizer.title = '拖动调整目录宽度';
        resizer.addEventListener('pointerdown', (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          const pointerId = event.pointerId;
          const startX = event.clientX;
          const startWidth = toc.getBoundingClientRect().width;
          try {
            resizer.setPointerCapture(pointerId);
          } catch {
            /* 某些环境不支持 pointer capture，window 监听仍可工作 */
          }
          toc.setAttribute('data-resizing', '');
          const move = (moveEvent) => {
            if (moveEvent.pointerId !== pointerId) return;
            const width = clampMdTocWidth(startWidth + moveEvent.clientX - startX);
            if (width === getMdTocPrefs().width) return;
            mdTocPrefs = { ...getMdTocPrefs(), width };
            applyAllMdTocPrefs();
          };
          const finish = (finishEvent) => {
            if (finishEvent && finishEvent.pointerId !== pointerId) return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', finish);
            window.removeEventListener('pointercancel', finish);
            try {
              resizer.releasePointerCapture(pointerId);
            } catch {
              /* 忽略释放失败 */
            }
            toc.removeAttribute('data-resizing');
            saveMdTocPrefs();
          };
          window.addEventListener('pointermove', move);
          window.addEventListener('pointerup', finish);
          window.addEventListener('pointercancel', finish);
        });
        resizer.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          const delta = event.key === 'ArrowRight' ? 12 : -12;
          mdTocPrefs = { ...getMdTocPrefs(), width: clampMdTocWidth(getMdTocPrefs().width + delta) };
          saveMdTocPrefs();
          applyAllMdTocPrefs();
        });
        toc.appendChild(header);
        toc.appendChild(rail);
        toc.appendChild(list);
        toc.appendChild(resizer);
        content.appendChild(toc);
      }
      const signature = headings.map((heading) => `${heading.tagName}:${headingText(heading)}`).join('\n');
      const previousHeadings = toc.__dshMdTocHeadings || [];
      const sameNodes = previousHeadings.length === headings.length && previousHeadings.every((heading, index) => heading === headings[index]);
      if (sameNodes && toc.getAttribute('data-signature') === signature) return;
      toc.setAttribute('data-signature', signature);
      toc.__dshMdTocHeadings = headings;
      const list = toc.querySelector('.dsh-md-toc-list');
      if (list === null) return;
      list.replaceChildren();
      for (const heading of headings) {
        const text = headingText(heading);
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'dsh-md-toc-item';
        item.textContent = text;
        item.title = text;
        item.dataset.level = String(heading.tagName.slice(1));
        item.style.setProperty('--dsh-md-toc-depth', String(Math.max(0, Number(heading.tagName.slice(1)) - 1)));
        item.addEventListener('click', () => jumpToMarkdownHeading(preview, heading));
        list.appendChild(item);
      }
      applyMdTocPrefs(toc);
    }

    function setupQuickTocAutoCollapse() {
      if (typeof document === 'undefined') return () => {};
      const collapse = (panel) => {
        const selectors = [
          'button[title="收起"]', 'button[title="Collapse"]',
          'button[title="收起幕布"]', 'button[title="Close the sheet"]',
        ];
        for (const selector of selectors) {
          const button = panel.querySelector(selector);
          if (button && !button.disabled) { button.click(); return true; }
        }
        try {
          panel.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Escape', code: 'Escape', bubbles: true, cancelable: true,
          }));
          return true;
        } catch { return false; }
      };
      const onPointerDown = (event) => {
        const panel = document.querySelector('[data-dqt-panel]');
        if (!panel || !panel.isConnected) return;
        const target = event.target;
        if (!(target instanceof Node) || panel.contains(target)) return;
        // Menus, pinned hover cards and the sheet grip belong to the outline UI.
        if (target instanceof Element && target.closest('[data-dqt-menu], [data-dqt-sheet-grip], [data-dqt-pinned]')) return;
        collapse(panel);
      };
      document.addEventListener('pointerdown', onPointerDown, true);
      return () => document.removeEventListener('pointerdown', onPointerDown, true);
    }

    function setupMarkdownToc() {
      ensureMdTocStyle();
      mdTocPrefs = loadMdTocPrefs();
      let frame = 0;
      let disposed = false;
      let observer = null;

      const refresh = () => {
        frame = 0;
        if (disposed) return;
        const previews = Array.from(document.querySelectorAll('[data-textpreview-state="text"]'));
        const active = new Set();
        for (const preview of previews) {
          if (preview.querySelector('[data-document-markdown]') === null) continue;
          active.add(preview);
          updateMdToc(preview);
        }
        for (const toc of Array.from(document.querySelectorAll(`[${MD_TOC_ATTR}]`))) {
          const preview = toc.closest('[data-textpreview-state="text"]');
          if (preview === null || !active.has(preview)) toc.remove();
        }
      };

      const schedule = () => {
        if (disposed || frame !== 0) return;
        frame = window.requestAnimationFrame(refresh);
      };

      const relevant = (record) => {
        const target = record.target;
        const element = target && target.nodeType === 1 ? target : target && target.parentElement;
        if (element && element.closest && element.closest(`[${MD_TOC_ATTR}]`)) return false;
        if (element && element.closest && element.closest('[data-sidebar-right-session]')) return true;
        if (record.type === 'childList') {
          for (const node of record.addedNodes) {
            if (node.nodeType !== 1) continue;
            if (node.matches && node.matches('[data-document-markdown],[data-textpreview-state],[data-sidebar-right-session]')) return true;
            if (node.querySelector && node.querySelector('[data-document-markdown],[data-textpreview-state],[data-sidebar-right-session]')) return true;
          }
        }
        return false;
      };

      observer = new MutationObserver((records) => {
        if (records.some(relevant)) schedule();
      });
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
      refresh();

      return () => {
        disposed = true;
        if (frame !== 0) window.cancelAnimationFrame(frame);
        if (observer !== null) observer.disconnect();
        for (const toc of Array.from(document.querySelectorAll(`[${MD_TOC_ATTR}]`))) toc.remove();
        const style = document.getElementById(MD_TOC_STYLE_ID);
        if (style !== null) style.remove();
        mdTocPrefs = null;
      };
    }

    function migrateQuoteDefaultOff() {
      let attempts = 0;
      const timer = setInterval(() => {
        attempts++;
        try {
          if (localStorage.getItem(QUOTE_DEFAULT_OFF_MIGRATION_KEY) !== null) {
            clearInterval(timer);
            return;
          }
          const handle = window.__dshQuote;
          if (handle !== undefined && handle !== null && typeof handle.setConfig === 'function') {
            handle.setConfig({ replyByDefault: false });
            localStorage.setItem(QUOTE_DEFAULT_OFF_MIGRATION_KEY, '1');
            clearInterval(timer);
            return;
          }
        } catch {
          /* localStorage/handle 尚未可用 */
        }
        if (attempts >= 30) clearInterval(timer);
      }, 500);
      return () => clearInterval(timer);
    }

    function toggleMarkdownToc() {
      if (document.querySelector(`[${MD_TOC_ATTR}]`) === null) {
        toast('当前没有可折叠的 Markdown 目录');
        return;
      }
      setMdTocCollapsed(!getMdTocPrefs().collapsed);
    }

    function shortcutDefaults(desktopCode, webCode) {
      const defaults = {
        'desktop:windows': { code: desktopCode, modifiers: ['alt'] },
        'desktop:linux': { code: desktopCode, modifiers: ['alt'] },
        'desktop:macos': { code: desktopCode, modifiers: ['alt'] },
      };
      if (webCode) {
        defaults['web:windows'] = { code: webCode, modifiers: ['control', 'alt'] };
        defaults['web:macos'] = { code: webCode, modifiers: ['meta', 'alt'] };
      }
      return defaults;
    }

    // ------------------------------------------------------------------
    // 工作区视图快捷键：工作区 / 单列表切换、当前项目展开收起、全部项目展开收起。
    // 通过点击 DSH 自己的视图选项与项目行完成，复用其持久化 store，不直接改内部状态。
    // ------------------------------------------------------------------
    const WORKSPACE_VIEW_STATE_KEY = 'dsh.workspace.view.v5';
    const WORKSPACE_LAST_GROUPED_KEY = 'quick-keys.workspace.lastGroupedView';
    const WORKSPACE_GROUP_LABELS = {
      workspace: ['按工作区', 'WorkSpace', 'Workspace'],
      'workspace-tree': ['按工作区树', 'Workspace Tree'],
      flat: ['单列表', 'In one list'],
    };
    const WORKSPACE_VIEW_OPTION_LABELS = ['视图选项', 'View options', '表示', 'Agrupar por', 'Regrouper par', 'Gruppieren nach', 'Группировать по'];
    let lastGroupedWorkspaceView = 'workspace';
    let workspaceViewGuardAt = 0;
    let workspaceProjectGuardAt = 0;
    let workspaceAllProjectsGuardAt = 0;
    let workspaceAllProjectsBusy = false;
    try {
      const savedWorkspaceView = localStorage.getItem(WORKSPACE_LAST_GROUPED_KEY);
      if (savedWorkspaceView === 'workspace' || savedWorkspaceView === 'workspace-tree') {
        lastGroupedWorkspaceView = savedWorkspaceView;
      }
    } catch { /* localStorage unavailable */ }

    function workspaceVisibleElement(element) {
      if (!(element instanceof Element) || !element.isConnected) return false;
      try { return element.getClientRects().length > 0; } catch { return false; }
    }
    function workspaceBrowserHeader() {
      const headers = document.querySelectorAll('[data-sidebar-workspace-header]');
      for (const header of headers) if (workspaceVisibleElement(header)) return header;
      return null;
    }
    function workspaceBrowserVisible() {
      return workspaceBrowserHeader() !== null;
    }
    function workspaceProjectRows() {
      return [...document.querySelectorAll('[role="treeitem"][data-row-key^="workspace:"]')]
        .filter(workspaceVisibleElement);
    }
    function currentWorkspaceGroupBy() {
      try {
        const raw = localStorage.getItem(WORKSPACE_VIEW_STATE_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (parsed && (parsed.groupBy === 'workspace' || parsed.groupBy === 'workspace-tree' || parsed.groupBy === 'flat')) {
            return parsed.groupBy;
          }
        }
      } catch { /* fall through to DOM */ }
      if (workspaceProjectRows().length > 0) return 'workspace';
      if ([...document.querySelectorAll('[role="treeitem"][data-row-key^="session:"]')].some(workspaceVisibleElement)) return 'flat';
      return null;
    }
    function workspaceViewOptionsButton(header) {
      const buttons = [...header.querySelectorAll('button')].filter(workspaceVisibleElement);
      const labelled = buttons.find((button) => {
        const label = (button.getAttribute('aria-label') || '').trim();
        return WORKSPACE_VIEW_OPTION_LABELS.includes(label);
      });
      if (labelled) return labelled;
      return buttons.find((button) => button.getAttribute('aria-haspopup') === 'menu') || null;
    }
    async function selectWorkspaceGroupOption(mode) {
      const header = workspaceBrowserHeader();
      if (!header) return false;
      const anchor = workspaceViewOptionsButton(header);
      if (!anchor) return false;
      anchor.click();
      const labels = WORKSPACE_GROUP_LABELS[mode] || [];
      for (let attempt = 0; attempt < 8; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, attempt === 0 ? 0 : 25));
        const items = [...document.querySelectorAll('button[role="menuitem"]')].filter(workspaceVisibleElement);
        const item = items.find((button) => labels.includes((button.textContent || '').trim()));
        if (item) {
          item.click();
          return true;
        }
      }
      return false;
    }
    async function toggleWorkspaceFlatView() {
      const now = Date.now();
      if (!workspaceBrowserVisible() || now < workspaceViewGuardAt) return;
      workspaceViewGuardAt = now + 350;
      const current = currentWorkspaceGroupBy();
      let target;
      if (current === 'flat') {
        target = lastGroupedWorkspaceView;
      } else {
        if (current === 'workspace' || current === 'workspace-tree') {
          lastGroupedWorkspaceView = current;
          try { localStorage.setItem(WORKSPACE_LAST_GROUPED_KEY, lastGroupedWorkspaceView); } catch { /* ignore */ }
        }
        target = 'flat';
      }
      const changed = await selectWorkspaceGroupOption(target);
      if (!changed) toast('切换工作区/单列表视图失败：找不到视图选项');
    }
    function owningProjectRowForSession(sessionRow) {
      let container = sessionRow.parentElement;
      while (container !== null) {
        for (const child of container.children) {
          if (child instanceof Element && child.matches('[role="treeitem"][data-row-key^="workspace:"]') && workspaceVisibleElement(child)) {
            return child;
          }
        }
        container = container.parentElement;
      }
      return null;
    }
    function currentWorkspaceProjectRow() {
      const active = document.activeElement;
      if (active && typeof active.closest === 'function') {
        const focused = active.closest('[role="treeitem"][data-row-key^="workspace:"]');
        if (workspaceVisibleElement(focused)) return focused;
      }
      const selected = [...document.querySelectorAll('[role="treeitem"][data-row-key^="session:"][aria-selected="true"]')]
        .find(workspaceVisibleElement);
      return selected ? owningProjectRowForSession(selected) : null;
    }
    function toggleCurrentWorkspaceProject() {
      const now = Date.now();
      if (!workspaceBrowserVisible() || now < workspaceProjectGuardAt) return;
      workspaceProjectGuardAt = now + 250;
      const row = currentWorkspaceProjectRow();
      if (!row) {
        toast('没有找到当前会话所在的项目');
        return;
      }
      row.click();
    }
    async function toggleAllWorkspaceProjects() {
      if (!workspaceBrowserVisible() || workspaceAllProjectsBusy || Date.now() < workspaceAllProjectsGuardAt) return;
      workspaceAllProjectsBusy = true;
      try {
        const initialRows = workspaceProjectRows();
        if (initialRows.length === 0) return;
        const initiallyCollapsed = initialRows.some((row) => row.getAttribute('aria-expanded') !== 'true');
        if (!initiallyCollapsed) {
          // All visible projects are open: collapse inner-first so nested rows
          // persist their own collapsed state before an outer row removes them.
          for (const row of [...initialRows].reverse()) row.click();
          return;
        }
        // Expand mode: in workspace-tree mode expanding a parent reveals more
        // project rows. Keep expanding only the still-collapsed visible rows
        // until none remain, then stop (never run the collapse branch here).
        for (let pass = 0; pass < 16; pass += 1) {
          const collapsed = workspaceProjectRows().filter((row) => row.getAttribute('aria-expanded') !== 'true');
          if (collapsed.length === 0) return;
          for (const row of collapsed) row.click();
          await new Promise((resolve) => window.setTimeout(resolve, 40));
        }
      } finally {
        workspaceAllProjectsBusy = false;
        workspaceAllProjectsGuardAt = Date.now() + 300;
      }
    }

    function registerShortcuts(ctx) {
      const shortcuts = typeof ctx.get === 'function' ? ctx.get('shortcuts') : undefined;
      if (shortcuts === undefined || shortcuts === null || typeof shortcuts.register !== 'function') {
        toast('快捷键服务尚未就绪');
        return [];
      }
      const definitions = [
        {
          id: 'quick-keys.enhance',
          label: '增强当前提示词',
          aliases: ['quick-keys', 'enhance'],
          code: 'KeyE',
          webCode: 'KeyE',
          run: runQuickPrompt,
        },
        {
          id: 'quick-keys.sidechat',
          label: '侧边快速提问：打开 / 收起',
          aliases: ['quick-keys', 'sidechat'],
          code: 'KeyS',
          webCode: 'KeyS',
          run: runQuickAsk,
        },
        {
          id: 'quick-keys.toc',
          label: '对话大纲：打开 / 收起',
          aliases: ['quick-keys', 'toc'],
          code: 'KeyO',
          webCode: 'KeyU',
          run: runQuickToc,
        },
        {
          id: 'quick-keys.markdownToc',
          label: 'Markdown 预览目录：折叠 / 展开',
          aliases: ['quick-keys', 'markdown toc', 'markdown outline'],
          code: 'KeyT',
          run: toggleMarkdownToc,
        },
        {
          id: 'quick-keys.forgeModeStandard',
          label: '提示词优化模式：标准优化',
          aliases: ['quick-keys', 'prompt forge', 'standard'],
          code: 'Digit1',
          run: () => setForgeMode('standard'),
          available: () => document.querySelector('button.dsh-po-opt') !== null,
        },
        {
          id: 'quick-keys.forgeModeDiscovery',
          label: '提示词优化模式：需求发现',
          aliases: ['quick-keys', 'prompt forge', 'discovery'],
          code: 'Digit2',
          run: () => setForgeMode('discovery'),
          available: () => document.querySelector('button.dsh-po-opt') !== null,
        },
        {
          id: 'quick-keys.forgeModeAudit',
          label: '提示词优化模式：风险控制',
          aliases: ['quick-keys', 'prompt forge', 'audit', 'risk control'],
          code: 'Digit3',
          run: () => setForgeMode('audit'),
          available: () => document.querySelector('button.dsh-po-opt') !== null,
        },
        {
          id: 'quick-keys.forgeModeRethink',
          label: '提示词优化模式：换思路',
          aliases: ['quick-keys', 'prompt forge', 'rethink', 'ideas'],
          code: 'Digit4',
          run: () => setForgeMode('rethink'),
          available: () => document.querySelector('button.dsh-po-opt') !== null,
        },
        {
          id: 'quick-keys.workspaceView',
          label: '工作区视图：工作区 / 单列表切换',
          aliases: ['quick-keys', 'workspace view', 'flat list'],
          code: 'KeyV',
          run: toggleWorkspaceFlatView,
          available: workspaceBrowserVisible,
        },
        {
          id: 'quick-keys.workspaceProject',
          label: '工作区视图：当前项目展开 / 收起',
          aliases: ['quick-keys', 'workspace project', 'toggle project'],
          code: 'KeyP',
          run: toggleCurrentWorkspaceProject,
          available: workspaceBrowserVisible,
        },
        {
          id: 'quick-keys.workspaceAllProjects',
          label: '工作区视图：全部项目展开 / 收起',
          aliases: ['quick-keys', 'workspace projects', 'expand collapse all projects'],
          code: 'KeyA',
          run: toggleAllWorkspaceProjects,
          available: workspaceBrowserVisible,
        },
      ];
      const disposers = [];
      for (const definition of definitions) {
        try {
          disposers.push(shortcuts.register({
            id: definition.id,
            label: () => definition.label,
            aliases: definition.aliases,
            defaults: shortcutDefaults(definition.code, definition.webCode),
            regions: ['page', 'editable'],
            modals: [],
            resolve: () => definition.available !== undefined && !definition.available()
              ? { status: 'pass' }
              : {
                status: 'handled',
                run: definition.run,
              },
          }));
        } catch (error) {
          console.warn('[dsh-quick-keys] shortcut registration failed:', definition.id, error);
          toast('快捷键注册失败：' + definition.label);
        }
      }
      return disposers;
    }

    function middleClickExternalHref(event) {
      if (event.button !== 1) return null;
      const target = event.target;
      if (!(target instanceof Element)) return null;
      const anchor = target.closest('a[href]');
      if (anchor === null || anchor.target !== '_blank' || anchor.hasAttribute('download')) return null;
      const rawHref = anchor.getAttribute('href');
      if (typeof rawHref !== 'string' || !/^https?:\/\//i.test(rawHref.trim())) return null;
      try {
        const url = new URL(rawHref.trim(), document.baseURI);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
        return url.href;
      } catch {
        return null;
      }
    }

    function setupMiddleClickExternalLinks() {
      const onMouseDown = (event) => {
        // Chromium starts middle-click auto-scroll on mousedown; stop it only over external links.
        if (middleClickExternalHref(event) !== null) event.preventDefault();
      };
      const onAuxClick = (event) => {
        const href = middleClickExternalHref(event);
        if (href === null) return;
        event.preventDefault();
        // Use the same window.open path as the built-in "open in new tab" preference:
        // Electron routes it to the system default browser.
        try {
          window.open(href, '_blank', 'noopener,noreferrer');
        } catch {
          /* 链接打开失败不影响其他输入 */
        }
      };
      document.addEventListener('mousedown', onMouseDown, true);
      document.addEventListener('auxclick', onAuxClick, true);
      return () => {
        document.removeEventListener('mousedown', onMouseDown, true);
        document.removeEventListener('auxclick', onAuxClick, true);
      };
    }

    function middleClickFileButton(event) {
      if (event.button !== 1) return null;
      const target = event.target;
      if (!(target instanceof Element)) return null;
      const button = target.closest('button');
      if (button === null || button.disabled || button.hasAttribute('download')) return null;
      const classNames = typeof button.className === 'string' ? button.className.split(/\s+/u) : [];
      const isFileButton = classNames.some((name) => (
        name === 'fileLink' || name.endsWith('_fileLink')
        || name === 'fileTargetLink' || name.endsWith('_fileTargetLink')
        // Deliverable cards (images, Word, Excel, PDF, etc.) render a
        // full-card preview button; middle-clicking the card should hand the
        // original file to the OS default application.
        || name === 'cardPreview' || name.endsWith('_cardPreview')
      ));
      if (!isFileButton) return null;
      const title = button.getAttribute('title');
      let path = typeof title === 'string' && title.trim() !== '' ? title.trim() : null;
      if (path === null) {
        // Tool-row file links keep the path in their text/closure instead of a title.
        // Use the readable label only when it is already an unambiguous path-like token.
        const label = (button.textContent || '').trim();
        if (
          label.length > 0 && label.length <= 500
          && !/\s/u.test(label)
          && (label.includes('/') || label.includes('\\') || /\.[A-Za-z0-9]{1,12}$/u.test(label))
        ) {
          path = label;
        }
      }
      if (path === null) return null;
      return { button, path };
    }

    function currentSessionId(ctx) {
      try {
        const current = ctx.get('uiSession')?.adapter?.current?.getSnapshot?.();
        return current && typeof current.key === 'string' ? current.key : null;
      } catch {
        return null;
      }
    }

    function isAbsoluteHostPath(path) {
      return /^[a-z]:[\\/]/i.test(path) || path.startsWith('\\\\') || path.startsWith('/');
    }

    async function openFileInDefaultApp(ctx, path) {
      const remote = typeof ctx.get === 'function' ? ctx.get('remote') : undefined;
      const desktopFiles = remote && remote.desktopFiles;
      if (!desktopFiles || typeof desktopFiles.open !== 'function') {
        toast('默认应用打开服务尚未就绪');
        return;
      }
      let absolute = path;
      if (!isAbsoluteHostPath(absolute)) {
        const sessionId = currentSessionId(ctx);
        if (sessionId === null || !remote.workspaceFiles || typeof remote.workspaceFiles.stat !== 'function') {
          toast('无法解析这个文件链接的路径');
          return;
        }
        try {
          const result = await remote.workspaceFiles.stat(sessionId, absolute, new AbortController().signal);
          if (result && result.ok === true && result.value && typeof result.value.absolutePath === 'string') {
            absolute = result.value.absolutePath;
          } else {
            toast('无法解析这个文件链接的路径');
            return;
          }
        } catch {
          toast('无法解析这个文件链接的路径');
          return;
        }
      }
      try {
        const result = await desktopFiles.open({ path: absolute });
        if (result && result.ok === true) return;
        const message = result && result.error && typeof result.error.message === 'string' ? result.error.message : '';
        toast(message ? '打开文件失败：' + message : '打开文件失败');
      } catch (error) {
        toast('打开文件失败：' + String(error && error.message ? error.message : error));
      }
    }

    function setupMiddleClickFileLinks(ctx) {
      const onMouseDown = (event) => {
        if (middleClickFileButton(event) !== null) event.preventDefault();
      };
      const onAuxClick = (event) => {
        const file = middleClickFileButton(event);
        if (file === null) return;
        event.preventDefault();
        void openFileInDefaultApp(ctx, file.path);
      };
      document.addEventListener('mousedown', onMouseDown, true);
      document.addEventListener('auxclick', onAuxClick, true);
      return () => {
        document.removeEventListener('mousedown', onMouseDown, true);
        document.removeEventListener('auxclick', onAuxClick, true);
      };
    }

    // ------------------------------------------------------------------
    // 回复图片增强查看：点击回复里的图片按钮打开本地查看层，支持滚轮/按钮缩放、拖动平移和上下切换。
    // 不修改 DSH 自带图片组件，只在捕获阶段拦截左键点击。
    // ------------------------------------------------------------------
    function setupImageViewer() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
      let overlay = null;
      let stage = null;
      let picture = null;
      let zoomText = null;
      let previousButton = null;
      let nextButton = null;
      let images = [];
      let currentIndex = 0;
      let scale = 1;
      let panX = 0;
      let panY = 0;
      let dragging = false;
      let dragStartX = 0;
      let dragStartY = 0;
      let dragOriginX = 0;
      let dragOriginY = 0;
      let opener = null;

      const MIN_SCALE = 0.25;
      const MAX_SCALE = 8;
      const ZOOM_STEP = 1.25;

      const updateTransform = () => {
        if (!picture) return;
        picture.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
        if (zoomText) zoomText.textContent = `${Math.round(scale * 100)}%`;
      };
      const clampPan = () => {
        if (!picture || !stage) return;
        const maxX = Math.max(0, (picture.offsetWidth * scale - stage.clientWidth) / 2 + 48);
        const maxY = Math.max(0, (picture.offsetHeight * scale - stage.clientHeight) / 2 + 48);
        panX = Math.max(-maxX, Math.min(maxX, panX));
        panY = Math.max(-maxY, Math.min(maxY, panY));
      };
      const setScale = (next) => {
        scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, next));
        clampPan();
        updateTransform();
      };
      const setPicture = (index) => {
        if (images.length === 0) return;
        currentIndex = (index + images.length) % images.length;
        const item = images[currentIndex];
        scale = 1;
        panX = 0;
        panY = 0;
        if (picture) {
          picture.src = item.src;
          picture.alt = item.alt || '';
          picture.style.transform = '';
        }
        if (zoomText) zoomText.textContent = '100%';
        if (previousButton) {
          previousButton.disabled = images.length < 2;
          previousButton.style.opacity = images.length < 2 ? '0.35' : '1';
        }
        if (nextButton) {
          nextButton.disabled = images.length < 2;
          nextButton.style.opacity = images.length < 2 ? '0.35' : '1';
        }
      };
      const zoomBy = (factor) => setScale(scale * factor);
      const resetZoom = () => {
        panX = 0;
        panY = 0;
        setScale(1);
      };
      const makeButton = (text, title, onClick) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        button.title = title;
        button.style.cssText = [
          'min-width:36px', 'height:36px', 'padding:0 12px', 'border:1px solid rgba(255,255,255,.16)',
          'border-radius:8px', 'background:rgba(38,39,45,.92)', 'color:#f5f5f5', 'font:600 15px/1 system-ui,sans-serif',
          'cursor:pointer', 'display:inline-flex', 'align-items:center', 'justify-content:center', 'gap:4px',
        ].join(';');
        button.addEventListener('click', (event) => { event.stopPropagation(); onClick(); });
        return button;
      };
      const closeViewer = () => {
        if (!overlay) return;
        window.removeEventListener('keydown', onViewerKey, true);
        window.removeEventListener('mousemove', onViewerMouseMove, true);
        window.removeEventListener('mouseup', onViewerMouseUp, true);
        overlay.remove();
        overlay = null;
        stage = null;
        picture = null;
        zoomText = null;
        previousButton = null;
        nextButton = null;
        images = [];
        dragging = false;
        try { if (opener && opener.isConnected) opener.focus(); } catch { /* ignore */ }
        opener = null;
      };
      function onViewerKey(event) {
        if (!overlay) return;
        const key = event.key;
        let handled = true;
        if (key === 'Escape') closeViewer();
        else if (key === '+' || key === '=') zoomBy(ZOOM_STEP);
        else if (key === '-' || key === '_') zoomBy(1 / ZOOM_STEP);
        else if (key === '0') resetZoom();
        else if (key === 'ArrowUp' || key === 'ArrowLeft') setPicture(currentIndex - 1);
        else if (key === 'ArrowDown' || key === 'ArrowRight') setPicture(currentIndex + 1);
        else handled = false;
        if (handled) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
      function onViewerWheel(event) {
        if (!overlay) return;
        event.preventDefault();
        event.stopPropagation();
        zoomBy(event.deltaY < 0 ? 1.15 : 1 / 1.15);
      }
      function onViewerMouseMove(event) {
        if (!dragging || !picture) return;
        panX = dragOriginX + (event.clientX - dragStartX);
        panY = dragOriginY + (event.clientY - dragStartY);
        clampPan();
        updateTransform();
      }
      function onViewerMouseUp() {
        if (!dragging) return;
        dragging = false;
        if (picture) picture.style.cursor = 'grab';
      }
      const isReplyImageButton = (button, image) => {
        if (!button || !image || image.parentElement !== button) return false;
        // File-card action icons and other tool widgets can also contain <img>;
        // only DSH's message-image buttons (data-variant) or Markdown image buttons
        // (empty text, labelled button, direct img child) belong in the gallery.
        if (button.closest('[data-presented-file], [data-presented-files-row], [data-changed-files], [data-tool]')) return false;
        const variant = button.getAttribute('data-variant');
        if (variant !== null) return variant === 'single' || variant === 'tile';
        return button.hasAttribute('aria-label') && (button.textContent || '').trim() === '';
      };
      const openViewer = (clickedImage, scroller) => {
        closeViewer();
        const seen = new Set();
        images = [];
        for (const image of scroller.querySelectorAll('img')) {
          if (!isReplyImageButton(image.closest('button'), image)) continue;
          const src = image.currentSrc || image.src;
          if (!src || seen.has(src)) continue;
          const alt = image.getAttribute('alt') || '';
          if (/^\s*(icon|avatar|logo)\b/i.test(alt)) continue;
          seen.add(src);
          images.push({ src, alt });
        }
        const clickedSrc = clickedImage.currentSrc || clickedImage.src;
        let startIndex = images.findIndex((item) => item.src === clickedSrc);
        if (startIndex < 0) {
          images.unshift({ src: clickedSrc, alt: clickedImage.getAttribute('alt') || '' });
          startIndex = 0;
        }
        opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

        overlay = document.createElement('div');
        overlay.dataset.dshImageViewer = '1';
        overlay.setAttribute('role', 'dialog');
        overlay.setAttribute('aria-modal', 'true');
        overlay.setAttribute('aria-label', '图片查看器');
        overlay.tabIndex = -1;
        overlay.style.cssText = [
          'position:fixed', 'inset:0', 'z-index:100000', 'background:rgba(8,9,12,.88)',
          'backdrop-filter:blur(4px)', 'outline:none', 'user-select:none',
        ].join(';');

        stage = document.createElement('div');
        stage.style.cssText = [
          'position:absolute', 'inset:0', 'box-sizing:border-box', 'padding:66px 72px 58px',
          'display:flex', 'align-items:center', 'justify-content:center', 'overflow:hidden', 'cursor:zoom-out',
        ].join(';');
        stage.addEventListener('click', (event) => { if (event.target === stage) closeViewer(); });

        picture = document.createElement('img');
        picture.alt = '';
        picture.draggable = false;
        picture.style.cssText = [
          'position:relative', 'max-width:100%', 'max-height:100%', 'width:auto', 'height:auto',
          'object-fit:contain', 'border-radius:8px', 'background:#111', 'cursor:grab',
          'box-shadow:0 12px 48px rgba(0,0,0,.55)', 'transform-origin:center center',
          'transition:transform .06s linear', 'user-select:none', '-webkit-user-drag:none',
        ].join(';');
        picture.addEventListener('mousedown', (event) => {
          if (event.button !== 0) return;
          event.preventDefault();
          dragging = true;
          dragStartX = event.clientX;
          dragStartY = event.clientY;
          dragOriginX = panX;
          dragOriginY = panY;
          picture.style.cursor = 'grabbing';
        });
        picture.addEventListener('dblclick', (event) => {
          event.preventDefault();
          if (scale > 1.01) resetZoom();
          else setScale(2);
        });
        stage.appendChild(picture);
        overlay.appendChild(stage);

        const toolbar = document.createElement('div');
        toolbar.style.cssText = [
          'position:absolute', 'top:16px', 'left:50%', 'transform:translateX(-50%)', 'z-index:2',
          'display:flex', 'align-items:center', 'gap:8px', 'padding:6px 10px', 'border-radius:12px',
          'background:rgba(24,25,30,.82)', 'border:1px solid rgba(255,255,255,.12)',
        ].join(';');
        previousButton = makeButton('↑ 上一张', '上一张（↑ / ←）', () => setPicture(currentIndex - 1));
        nextButton = makeButton('↓ 下一张', '下一张（↓ / →）', () => setPicture(currentIndex + 1));
        const zoomOut = makeButton('−', '缩小（-）', () => zoomBy(1 / ZOOM_STEP));
        zoomText = document.createElement('span');
        zoomText.textContent = '100%';
        zoomText.style.cssText = 'min-width:52px;text-align:center;color:#eee;font:13px/1 system-ui,sans-serif;';
        const zoomIn = makeButton('+', '放大（+）', () => zoomBy(ZOOM_STEP));
        const fitButton = makeButton('适应窗口', '恢复适应窗口（0）', resetZoom);
        toolbar.append(previousButton, nextButton, zoomOut, zoomText, zoomIn, fitButton);
        overlay.appendChild(toolbar);

        const closeButton = makeButton('×', '关闭（Esc）', closeViewer);
        closeButton.style.cssText += ';position:absolute;top:16px;right:18px;z-index:2;width:38px;height:38px;padding:0;font-size:22px;border-radius:999px;';
        overlay.appendChild(closeButton);

        const hint = document.createElement('div');
        hint.textContent = '滚轮缩放 · 拖动平移 · 双击切换 100%/200% · ↑↓ / ←→ 切换图片 · Esc 关闭';
        hint.style.cssText = [
          'position:absolute', 'left:50%', 'bottom:14px', 'transform:translateX(-50%)', 'z-index:2',
          'max-width:calc(100vw - 32px)', 'padding:6px 12px', 'border-radius:999px',
          'background:rgba(24,25,30,.72)', 'color:rgba(255,255,255,.72)',
          'font:12px/1.4 system-ui,sans-serif', 'white-space:nowrap', 'overflow:hidden', 'text-overflow:ellipsis', 'pointer-events:none',
        ].join(';');
        overlay.appendChild(hint);

        document.body.appendChild(overlay);
        overlay.addEventListener('wheel', onViewerWheel, { passive: false });
        window.addEventListener('keydown', onViewerKey, true);
        window.addEventListener('mousemove', onViewerMouseMove, true);
        window.addEventListener('mouseup', onViewerMouseUp, true);
        setPicture(startIndex);
        clampPan();
        updateTransform();
        try { overlay.focus({ preventScroll: true }); } catch { /* ignore */ }
      };

      const onReplyImageClick = (event) => {
        if (event.button !== 0 || event.defaultPrevented) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        const scroller = target.closest('[data-conversation-scroll]');
        if (!scroller) return;
        const button = target.closest('button');
        if (!button || !scroller.contains(button)) return;
        const image = button.querySelector('img');
        if (!image || !isReplyImageButton(button, image)) return;
        const src = image.currentSrc || image.src;
        if (!src) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
        openViewer(image, scroller);
      };

      window.addEventListener('click', onReplyImageClick, true);
      return () => {
        window.removeEventListener('click', onReplyImageClick, true);
        closeViewer();
      };
    }
    // ------------------------------------------------------------------
    // 回复落点：当前会话回复完成后从本轮指令开始显示；后台完成的未读回复在切回时同样跳到指令顶部。
    // 普通跨会话切换不接管位置，由 DSH 原生阅读记忆保留上次位置。
    // ------------------------------------------------------------------
    function setupReplyReadingPosition(ctx) {
      if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
      const PUMP_DELAY_MS = 60;
      const FALLBACK_POLL_MS = 250;
      const START_DELAY_MS = 300;
      const SETTLE_MS = 350;
      const ALIGN_TIMES_MS = [0, 60, 140, 240, 380, 540, 720, 900, 1100];
      const uiSession = typeof ctx?.get === 'function' ? ctx.get('uiSession') : undefined;
      const status = (uiSession && uiSession.sessionStatus)
        || (typeof ctx?.get === 'function' ? ctx.get('uiSession.sessionStatus') : undefined);
      const statusReadable = Boolean(status && typeof status.getSnapshot === 'function' && typeof status.subscribe === 'function');
      let lastScroller = null;
      let lastSession = currentSessionId(ctx);
      let lastSeenTail = 0;
      let baselineReady = false;
      let pending = null;
      let stableSignature = '';
      let stableSince = 0;
      let holdToken = 0;
      let holdTimer = null;
      let pumpTimer = null;
      let streamWatch = null;
      let lastSettledPromptKey = null;
      // Runs already in progress when a session is opened are left to DSH native
      // follow/scroll. Suppress both streaming anchoring and post-completion jumps for them.
      const nativeRunningSessions = new Set();
      const promptRowIds = new WeakMap();
      let promptRowSequence = 0;
      const promptRowKey = (row) => {
        if (!row) return null;
        let id = promptRowIds.get(row);
        if (id === undefined) {
          id = ++promptRowSequence;
          promptRowIds.set(row, id);
        }
        return `${row.getAttribute('data-chat-turn') || ''}#${id}`;
      };
      // Sessions whose reply finished while they were not the active visible session.
      // The entry is consumed once the user returns and lands at that turn's prompt.
      const unseenCompletions = new Set();

      const latestTail = (scroller) => {
        let latest = 0;
        for (const row of scroller.querySelectorAll('[data-chat-flow-kind="turn-tail"][data-chat-turn]')) {
          const turn = Number(row.getAttribute('data-chat-turn'));
          if (Number.isFinite(turn) && turn > latest) latest = turn;
        }
        return latest;
      };
      const isRunning = () => document.querySelector('[data-chat-running]') !== null;
      const statusSaysRunning = (sessionId) => {
        if (!statusReadable || sessionId === null || sessionId === undefined) return false;
        try {
          const state = status.getSnapshot().get(sessionId);
          return Boolean(state && state.running);
        } catch {
          return false;
        }
      };
      const lastUserRow = (scroller) => {
        const rows = scroller.querySelectorAll('[data-chat-flow-kind="user"], [data-chat-flow-kind="steering"]');
        return rows[rows.length - 1] || null;
      };
      const cancelHold = () => {
        holdToken += 1;
        if (holdTimer !== null) {
          window.clearTimeout(holdTimer);
          holdTimer = null;
        }
      };
      const schedulePending = (reason, sessionId, force) => {
        cancelHold();
        pending = { reason, sessionId, force, detectedAt: Date.now() };
        stableSignature = '';
        stableSince = 0;
        wakeAlign();
      };
      const clearPendingFor = (sessionId) => {
        pending = null;
        stableSignature = '';
        stableSince = 0;
        unseenCompletions.delete(sessionId);
      };
      // Keep correcting the user-row position across DSH's ~500 ms reader-movement sampling
      // window. Without this, DSH may still own "follow tail" and snap back to the bottom
      // when a late render changes the content.
      const alignToUserRow = (scroller, userRow) => {
        cancelHold();
        const token = holdToken;
        const startedAt = Date.now();
        let index = 0;
        const apply = () => {
          holdTimer = null;
          if (token !== holdToken || !scroller.isConnected) return;
          const row = userRow.isConnected ? userRow : lastUserRow(scroller);
          if (row) {
            const scrollerRect = scroller.getBoundingClientRect();
            const rowRect = row.getBoundingClientRect();
            const delta = rowRect.top - scrollerRect.top;
            if (Math.abs(delta) > 0.5) {
              const before = scroller.scrollTop;
              scroller.scrollTop = Math.max(0, before + delta);
              if (Math.abs(scroller.scrollTop - before) < 0.5) return;
            }
          }
          index += 1;
          if (index < ALIGN_TIMES_MS.length) {
            const delay = Math.max(0, startedAt + ALIGN_TIMES_MS[index] - Date.now());
            holdTimer = window.setTimeout(apply, delay);
          }
        };
        apply();
      };


      // During an active reply, follow normally until the current user prompt
      // would be pushed above the viewport. Then anchor that prompt at the top
      // and keep it there until generation ends. Fully event-driven: status
      // events start/finish the watch, DOM growth/resizes/scrolls schedule a
      // single rAF geometry pass, and a user gesture cancels the lock.
      const nearConversationBottom = (scroller) => {
        const floor = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        return floor - scroller.scrollTop <= 24;
      };
      const stopStreamObservers = (watch) => {
        if (!watch) return;
        if (watch.observer) watch.observer.disconnect();
        if (watch.scroller && watch.onScroll) watch.scroller.removeEventListener('scroll', watch.onScroll);
        window.removeEventListener('resize', watch.onResize || (() => {}));
        if (watch.frame !== null) window.cancelAnimationFrame(watch.frame);
        if (watch.retryTimer !== null) window.clearTimeout(watch.retryTimer);
        watch.observer = null;
        watch.frame = null;
        watch.retryTimer = null;
      };
      const detachStreamWatch = () => {
        if (streamWatch === null) return;
        stopStreamObservers(streamWatch);
        streamWatch = null;
      };
      const applyStreamGeometry = (watch) => {
        if (!watch || streamWatch !== watch) return;
        if (watch.state !== 'watching' && watch.state !== 'locked') return;
        const scroller = watch.scroller;
        if (!scroller || !scroller.isConnected) return;
        // Always re-resolve: the running status can arrive just before the
        // new user-message row is committed, and the old row may still be connected.
        const row = lastUserRow(scroller);
        if (!row) return;
        if (watch.waitingForNewPrompt) {
          // The running status can arrive before React commits the new user
          // message. Never lock onto the previous turn's prompt in that window.
          if (promptRowKey(row) === watch.baselinePromptKey) return;
          watch.waitingForNewPrompt = false;
        }
        watch.userRow = row;
        const scrollerRect = scroller.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        const delta = rowRect.top - scrollerRect.top;
        if (watch.state === 'watching') {
          // Only lock when native follow is at the latest content and this
          // prompt has reached the top (reply now exceeds the remaining view).
          if (nearConversationBottom(scroller) && delta <= 1) {
            scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
            watch.state = 'locked';
          }
        } else if (Math.abs(delta) > 0.5) {
          // DSH's follow-tail sampling or a late reflow may move scrollTop;
          // put the user's prompt back at the top immediately.
          scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
        }
      };
      const scheduleStreamCheck = (watch) => {
        if (!watch || streamWatch !== watch || watch.frame !== null) return;
        watch.frame = window.requestAnimationFrame(() => {
          watch.frame = null;
          if (streamWatch !== watch) return;
          applyStreamGeometry(watch);
        });
      };
      function startStreamWatch(sessionId) {
        if (sessionId === null || sessionId === undefined) return;
        if (streamWatch !== null && streamWatch.sessionId === sessionId
          && streamWatch.state !== 'cancelled' && streamWatch.state !== 'paused') return;
        detachStreamWatch();
        const watch = {
          sessionId, state: 'watching', scroller: null, userRow: null,
          baselinePromptKey: lastSettledPromptKey, waitingForNewPrompt: true,
          observer: null, frame: null, retryTimer: null, onScroll: null, onResize: null,
        };
        streamWatch = watch;
        const attach = () => {
          watch.retryTimer = null;
          if (streamWatch !== watch) return;
          if (!(statusSaysRunning(sessionId) || isRunning())) return;
          const scroller = document.querySelector('[data-conversation-scroll]');
          if (!scroller) {
            watch.retryTimer = window.setTimeout(attach, 60);
            return;
          }
          watch.scroller = scroller;
          watch.userRow = lastUserRow(scroller);
          // If the reader is already up in older history, do not take over.
          if (!watch.userRow || !nearConversationBottom(scroller)) {
            watch.state = 'paused';
            return;
          }
          watch.onScroll = () => {
            if (streamWatch !== watch) return;
            if (watch.state === 'locked') applyStreamGeometry(watch);
            else scheduleStreamCheck(watch);
          };
          watch.onResize = () => scheduleStreamCheck(watch);
          scroller.addEventListener('scroll', watch.onScroll, { passive: true });
          window.addEventListener('resize', watch.onResize);
          watch.observer = new MutationObserver(() => scheduleStreamCheck(watch));
          watch.observer.observe(scroller, { subtree: true, childList: true, characterData: true });
          scheduleStreamCheck(watch);
        };
        attach();
      }
      const cancelStreamForUser = () => {
        if (!streamWatch) return;
        if (streamWatch.state === 'watching' || streamWatch.state === 'locked') {
          stopStreamObservers(streamWatch);
          streamWatch.state = 'cancelled';
        }
      };
      const finishStreamFor = (sessionId) => {
        const watch = streamWatch;
        if (!watch || watch.sessionId !== sessionId) return false;
        const scroller = watch.scroller;
        const row = scroller ? lastUserRow(scroller) : watch.userRow;
        if (row) lastSettledPromptKey = promptRowKey(row);
        let holdAfterFinish = watch.state === 'locked' && !watch.waitingForNewPrompt;
        if (!holdAfterFinish && (watch.state === 'watching' || watch.state === 'paused') && !watch.waitingForNewPrompt && scroller && row) {
          const scrollerRect = scroller.getBoundingClientRect();
          const rowRect = row.getBoundingClientRect();
          if (nearConversationBottom(scroller) && rowRect.top < scrollerRect.top - 1) holdAfterFinish = true;
        }
        stopStreamObservers(watch);
        streamWatch = null;
        if (holdAfterFinish && scroller && scroller.isConnected && row) {
          alignToUserRow(scroller, row);
        }
        // Even a paused/cancelled/short run returns true: this run already followed
        // the streaming rule, so the old "jump only after completion" path must not run.
        return true;
      };

      let unsubscribeStatus = () => {};
      if (statusReadable) {
        let previous = new Map();
        for (const [id, state] of status.getSnapshot()) previous.set(id, Boolean(state && state.running));
        unsubscribeStatus = status.subscribe(() => {
          const next = new Map();
          for (const [id, state] of status.getSnapshot()) next.set(id, Boolean(state && state.running));
          const sid = currentSessionId(ctx);
          for (const [id, wasRunning] of previous) {
            const nowRunning = next.get(id) === true;
            if (!wasRunning && nowRunning) {
              if (id === sid && lastSession !== null && sid === lastSession
                && !nativeRunningSessions.has(id)) startStreamWatch(id);
              continue;
            }
            if (!wasRunning || next.get(id) !== false) continue;
            if (id === sid && lastSession !== null && sid === lastSession) {
              if (nativeRunningSessions.delete(id)) {
                // Opened mid-run: native DSH owned this reply until it completed.
                // Do not add an unseen jump or schedule the old completion anchor.
                const activeScroller = lastScroller && lastScroller.isConnected
                  ? lastScroller : document.querySelector('[data-conversation-scroll]');
                lastSettledPromptKey = promptRowKey(activeScroller ? lastUserRow(activeScroller) : null);
                continue;
              }
              if (finishStreamFor(id)) continue;
            }
            unseenCompletions.add(id);
            if (id !== sid || lastSession === null || sid !== lastSession) continue;
            if (pending && pending.sessionId === sid && pending.force) {
              pending.detectedAt = Date.now();
              stableSignature = '';
              stableSince = 0;
              wakeAlign();
            } else if (pending === null) {
              schedulePending('completed', sid, false);
            }
          }
          previous = next;
        });
      }

      const tick = () => {
        const scroller = document.querySelector('[data-conversation-scroll]');
        const now = Date.now();
        const sid = currentSessionId(ctx);
        if (scroller === null) {
          lastScroller = null;
          pending = null;
          stableSignature = '';
          stableSince = 0;
          cancelHold();
          return;
        }
        if (sid !== null && sid !== lastSession) {
          const hadPrevious = lastSession !== null;
          if (lastSession !== null) nativeRunningSessions.delete(lastSession);
          lastSession = sid;
          cancelHold();
          pending = null;
          stableSignature = '';
          stableSince = 0;
          lastScroller = scroller;
          lastSeenTail = latestTail(scroller);
          baselineReady = hadPrevious;
          detachStreamWatch();
          lastSettledPromptKey = promptRowKey(lastUserRow(scroller));
          if (statusSaysRunning(sid)) {
            // The reply was already running before this session was opened:
            // keep DSH native follow/scroll and do not anchor this run.
            unseenCompletions.delete(sid);
            nativeRunningSessions.add(sid);
            lastSettledPromptKey = promptRowKey(lastUserRow(scroller));
          } else if (unseenCompletions.has(sid)) {
            schedulePending('session', sid, true);
          }
          return;
        }
        lastScroller = scroller;
        if (baselineReady) {
          const tail = latestTail(scroller);
          if (!statusReadable && pending === null && sid !== null
            && tail > lastSeenTail && !isRunning() && !statusSaysRunning(sid)) {
            unseenCompletions.add(sid);
            schedulePending('completed', sid, false);
          }
          lastSeenTail = tail;
        } else {
          lastSeenTail = latestTail(scroller);
          baselineReady = true;
        }
        if (pending === null || pending.sessionId !== sid) return;
        const running = isRunning() || statusSaysRunning(sid);
        if (running) {
          // A new run started before the old completion was settled.
          clearPendingFor(pending.sessionId);
          return;
        }
        if (pending.force) {
          // Completion happened in the background (or the user switched away during settle).
          // Land only this unseen completion at the latest prompt; normal switches never reach here.
          const userRowNow = lastUserRow(scroller);
          if (userRowNow === null) {
            if (now - pending.detectedAt > 2000) clearPendingFor(pending.sessionId);
            return;
          }
          const targetSession = pending.sessionId;
          unseenCompletions.delete(targetSession);
          pending = null;
          stableSignature = '';
          stableSince = 0;
          alignToUserRow(scroller, userRowNow);
          return;
        }
        if (now - pending.detectedAt < START_DELAY_MS) return;
        const signature = `${scroller.scrollTop}|${scroller.scrollHeight}|${scroller.clientHeight}`;
        if (signature !== stableSignature) {
          stableSignature = signature;
          stableSince = now;
          return;
        }
        if (now - stableSince < SETTLE_MS) return;
        const userRow = lastUserRow(scroller);
        if (userRow === null) {
          if (now - pending.detectedAt > 2000) clearPendingFor(pending.sessionId);
          return;
        }
        const scrollerRect = scroller.getBoundingClientRect();
        const userRect = userRow.getBoundingClientRect();
        const floor = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        if (floor - scroller.scrollTop > 2) {
          // The reader scrolled away during the reply. Never fight a manual reading position.
          clearPendingFor(pending.sessionId);
          return;
        }
        if (userRect.top >= scrollerRect.top - 1) {
          // Short reply: the user's own message is still visible in the bottom view.
          clearPendingFor(pending.sessionId);
          return;
        }
        const targetSession = pending.sessionId;
        unseenCompletions.delete(targetSession);
        pending = null;
        stableSignature = '';
        stableSince = 0;
        alignToUserRow(scroller, userRow);
      };

      // Idle cost is zero polling: completion comes from uiSession.sessionStatus and
      // session changes from uiSession.adapter.current. A short pump runs only while
      // a reply/switch alignment is pending; older DSH builds without those observables
      // fall back to a low-frequency poll.
      function wakeAlign() {
        if (pumpTimer !== null) return;
        pumpTimer = window.setTimeout(runPump, 0);
      }
      function runPump() {
        pumpTimer = null;
        tick();
        if (pending !== null && pumpTimer === null) {
          pumpTimer = window.setTimeout(runPump, PUMP_DELAY_MS);
        }
      }
      let unsubscribeCurrent = () => {};
      const currentObservable = uiSession && uiSession.adapter && uiSession.adapter.current;
      const currentReadable = Boolean(
        currentObservable
        && typeof currentObservable.getSnapshot === 'function'
        && typeof currentObservable.subscribe === 'function',
      );
      if (currentReadable) {
        unsubscribeCurrent = currentObservable.subscribe(() => {
          if (currentSessionId(ctx) !== lastSession) wakeAlign();
        });
      }
      let fallbackTimer = null;
      if (!statusReadable || !currentReadable) {
        fallbackTimer = window.setInterval(tick, FALLBACK_POLL_MS);
      }
      tick();
      if (statusReadable && lastSession !== null && statusSaysRunning(lastSession)) {
        // Plugin loaded/reloaded while this same session was already generating.
        // We missed the stream start, but must still perform the ordinary completion
        // fallback: after settling, jump to the current turn's prompt if it is above
        // the viewport. Do NOT mark this as an intentionally-entered native-only run.
        lastSettledPromptKey = promptRowKey(lastScroller ? lastUserRow(lastScroller) : null);
      } else if (lastSettledPromptKey === null) {
        // Remember the prompt from the already-rendered previous turn so the
        // next running event waits for its own new prompt row before locking.
        const initialScroller = document.querySelector('[data-conversation-scroll]');
        lastSettledPromptKey = promptRowKey(initialScroller ? lastUserRow(initialScroller) : null);
      }
      const cancelOnGesture = () => {
        cancelHold();
        cancelStreamForUser();
      };
      const gestures = ['wheel', 'pointerdown', 'touchstart'];
      for (const type of gestures) document.addEventListener(type, cancelOnGesture, true);
      return () => {
        if (pumpTimer !== null) {
          window.clearTimeout(pumpTimer);
          pumpTimer = null;
        }
        if (fallbackTimer !== null) window.clearInterval(fallbackTimer);
        unsubscribeStatus();
        unsubscribeCurrent();
        cancelHold();
        detachStreamWatch();
        nativeRunningSessions.clear();
        for (const type of gestures) document.removeEventListener(type, cancelOnGesture, true);
      };
    }
    // ------------------------------------------------------------------
    // 提示词增强：让长草稿显示前端，并把光标放到开头
    // ------------------------------------------------------------------
    function setupEnhancedDraftStart() {
      if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
      const states = new WeakMap();
      let frame = null;

      const placeCaretAtDraftStart = (seat) => {
        const scroller = seat.querySelector('[data-input-scroll]');
        const input = seat.querySelector('[data-composer-input]');
        if (!scroller || !input) return null;
        const doc = input.ownerDocument;
        const active = doc.activeElement;
        if (active === input || (active && typeof input.contains === 'function' && input.contains(active))) {
          try {
            const selection = doc.defaultView ? doc.defaultView.getSelection() : null;
            if (selection) {
              const range = doc.createRange();
              const walker = doc.createTreeWalker(input, 4);
              let first = walker.nextNode();
              while (first && !(first.nodeValue && first.nodeValue.length > 0)) first = walker.nextNode();
              if (first) range.setStart(first, 0);
              else range.setStart(input, 0);
              range.collapse(true);
              selection.removeAllRanges();
              selection.addRange(range);
            }
          } catch {
            /* Selection APIs may be unavailable while the input is locked. */
          }
        }
        scroller.scrollTop = 0;
        return scroller;
      };

      const docSafeSelection = (input) => input.ownerDocument.defaultView ? input.ownerDocument.defaultView.getSelection() : null;
      const collapseToFocus = (selection, input) => {
        try {
          if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return;
          const anchor = selection.anchorNode;
          const focus = selection.focusNode;
          if (!anchor || !focus || !input.contains(anchor) || !input.contains(focus)) return;
          const range = input.ownerDocument.createRange();
          range.setStart(focus, selection.focusOffset);
          range.collapse(true);
          selection.removeAllRanges();
          selection.addRange(range);
        } catch { /* stale DOM selection: leave it for Lexical to reconcile */ }
      };
      const placeCaretAtDraftEnd = (seat) => {
        const scroller = seat.querySelector('[data-input-scroll]');
        const input = seat.querySelector('[data-composer-input]');
        if (!scroller || !input) return null;
        try {
          // Focus the real composer so Space double-tap / typing immediately targets it.
          try { input.focus({ preventScroll: true }); } catch { input.focus(); }
          // DSH's inputActions.setDraft already calls Lexical root.selectEnd(),
          // producing a collapsed Lexical selection at the end. Do NOT build a
          // parallel DOM Range here: it bypasses Lexical reconciliation and can
          // conflict with the stored selection on the first next keystroke.
          // Only repair a stale non-collapsed DOM range left by the browser.
          if (document.activeElement === input) {
            const selection = docSafeSelection(input);
            if (selection) collapseToFocus(selection, input);
          }
        } catch { /* Focus/selection best effort: still scroll to the bottom. */ }
        scroller.scrollTop = scroller.scrollHeight;
        return scroller;
      };


      const ENHANCE_BUTTON_SELECTOR = '[data-dsh-plugin="quick-prompt"][data-dsh-part="enhance"]';
      const tick = () => {
        for (const button of document.querySelectorAll(ENHANCE_BUTTON_SELECTOR)) {
          const busy = button.getAttribute('data-busy') === '1';
          const previous = states.get(button);
          if (previous && previous.busy && !busy) {
            const root = button.closest('.dsh-pb-root') || button.parentElement;
            const succeeded = Boolean(root && root.querySelector('.dsh-pb-revert') !== null);
            if (succeeded) {
              const seat = button.closest('[data-composer-seat]') || document;
              const scroller = placeCaretAtDraftStart(seat);
              if (scroller !== null) {
                if (frame !== null) window.cancelAnimationFrame(frame);
                frame = window.requestAnimationFrame(() => {
                  frame = null;
                  if (scroller.isConnected) scroller.scrollTop = 0;
                });
              }
            }
          }
          states.set(button, { busy });
        }
      };
      // Event-driven: react only when a quick-prompt Enhance button is added or
      // its data-busy attribute changes. No idle polling timer is kept.
      const containsEnhanceButton = (node) => node instanceof Element
        && (node.matches(ENHANCE_BUTTON_SELECTOR) || node.querySelector(ENHANCE_BUTTON_SELECTOR) !== null || node.closest(ENHANCE_BUTTON_SELECTOR) !== null);
      // @y1x1n/dsh-prompt-optimizer writes the result only when its dock's
      // primary Replace button is clicked. Move to the draft start on that
      // explicit action; Copy/Close/Re-optimize are ignored.
      const onOptimizerReplace = (event) => {
        if (!(event.target instanceof Element)) return;
        const clicked = event.target.closest('button.dsh-po-btn');
        if (!clicked) return;
        const label = (clicked.textContent || '').trim();
        if (label !== '替换输入框' && label !== 'Replace Input') return;
        const seat = clicked.closest('[data-composer-seat]') || document;
        window.requestAnimationFrame(() => {
          placeCaretAtDraftEnd(seat);
          // Lexical may reconcile the replaced draft on the next frame; re-focus and
          // put the caret at the end again so double-Space/send targets the new content.
          window.requestAnimationFrame(() => { if (clicked.isConnected || seat.isConnected) placeCaretAtDraftEnd(seat); });
        });
      };
      document.addEventListener('click', onOptimizerReplace, true);
      tick();
      if (typeof MutationObserver !== 'function') {
        return () => {
          document.removeEventListener('click', onOptimizerReplace, true);
          if (frame !== null) window.cancelAnimationFrame(frame);
        };
      }
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (record.type === 'attributes') {
            if (record.target instanceof Element && record.target.matches(ENHANCE_BUTTON_SELECTOR)) {
              tick();
              return;
            }
            continue;
          }
          for (const node of record.addedNodes) {
            if (containsEnhanceButton(node)) {
              tick();
              return;
            }
          }
        }
      });
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['data-busy'],
      });
      return () => {
        observer.disconnect();
        document.removeEventListener('click', onOptimizerReplace, true);
        if (frame !== null) window.cancelAnimationFrame(frame);
      };
    }

    function normalizeCompletionSoundPrefs(input) {
      const source = input && typeof input === 'object' ? input : {};
      const volume = Number(source.volume);
      return {
        enabled: typeof source.enabled === 'boolean' ? source.enabled : COMPLETION_SOUND_DEFAULTS.enabled,
        sound: typeof source.sound === 'string' && COMPLETION_SOUND_IDS.has(source.sound) ? source.sound : COMPLETION_SOUND_DEFAULTS.sound,
        volume: Number.isFinite(volume)
          ? Math.min(100, Math.max(0, Math.round(volume)))
          : COMPLETION_SOUND_DEFAULTS.volume,
      };
    }

    function loadCompletionSoundPrefs() {
      try {
        const raw = localStorage.getItem(COMPLETION_SOUND_PREFS_KEY);
        if (raw !== null) return normalizeCompletionSoundPrefs(JSON.parse(raw));
      } catch {
        /* 设置损坏时使用默认值 */
      }
      return { ...COMPLETION_SOUND_DEFAULTS };
    }

    function saveCompletionSoundPrefs(input) {
      const prefs = normalizeCompletionSoundPrefs(input);
      try {
        localStorage.setItem(COMPLETION_SOUND_PREFS_KEY, JSON.stringify(prefs));
      } catch {
        /* 无法持久化时仍应用本次设置 */
      }
      return prefs;
    }

    function ensureCompletionAudioContext() {
      try {
        if (completionAudioContext === null) {
          const AudioCtor = window.AudioContext || window.webkitAudioContext;
          if (typeof AudioCtor !== 'function') return null;
          completionAudioContext = new AudioCtor();
        }
        if (completionAudioContext.state === 'suspended') {
          void completionAudioContext.resume().catch(() => {});
        }
        return completionAudioContext;
      } catch {
        return null;
      }
    }

    function closeCompletionAudioContext() {
      const context = completionAudioContext;
      completionAudioContext = null;
      try {
        if (context !== null && typeof context.close === 'function') void context.close().catch(() => {});
      } catch {
        /* ignore */
      }
    }

    function scheduleCompletionTone(context, start, frequency, duration, peak, type) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = type || 'sine';
      oscillator.frequency.setValueAtTime(frequency, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.onended = () => {
        try {
          oscillator.disconnect();
          gain.disconnect();
        } catch {
          /* ignore */
        }
      };
      oscillator.start(start);
      oscillator.stop(start + duration + 0.03);
    }

    function playCompletionSound(sound, volume) {
      const prefs = normalizeCompletionSoundPrefs({ sound, volume, enabled: true });
      if (prefs.volume <= 0) return;
      const context = ensureCompletionAudioContext();
      if (context === null) return;
      const factor = prefs.volume / 100;
      const start = context.currentTime + 0.04;
      const tone = (offset, frequency, duration, peak, type) => {
        scheduleCompletionTone(context, start + offset, frequency, duration, peak * factor, type);
      };
      if (prefs.sound === 'bell') {
        tone(0, 659.25, 0.55, 0.17, 'sine');
        tone(0, 1318.51, 0.28, 0.055, 'sine');
      } else if (prefs.sound === 'soft') {
        tone(0, 523.25, 0.28, 0.15, 'sine');
        tone(0.18, 392, 0.42, 0.16, 'sine');
      } else if (prefs.sound === 'beep') {
        tone(0, 880, 0.2, 0.16, 'sine');
      } else {
        tone(0, 783.99, 0.2, 0.18, 'sine');
        tone(0.14, 1046.5, 0.34, 0.2, 'sine');
      }
    }

    function setupCompletionSound(ctx) {
      const uiSession = typeof ctx.get === 'function' ? ctx.get('uiSession') : undefined;
      const status = (uiSession && uiSession.sessionStatus) || (typeof ctx.get === 'function' ? ctx.get('uiSession.sessionStatus') : undefined);
      if (!status || typeof status.getSnapshot !== 'function' || typeof status.subscribe !== 'function') {
        return () => {};
      }
      const previous = new Map();
      for (const [id, state] of status.getSnapshot()) previous.set(id, !!(state && state.running));
      const onChange = () => {
        const next = new Map();
        for (const [id, state] of status.getSnapshot()) next.set(id, !!(state && state.running));
        for (const [id, wasRunning] of previous) {
          if (!wasRunning || next.get(id) !== false) continue;
          if (currentSessionId(ctx) !== id) continue;
          const prefs = loadCompletionSoundPrefs();
          if (prefs.enabled) playCompletionSound(prefs.sound, prefs.volume);
        }
        previous.clear();
        for (const [id, running] of next) previous.set(id, running);
      };
      const unsubscribe = status.subscribe(onChange);
      const unlock = () => {
        if (loadCompletionSoundPrefs().enabled) ensureCompletionAudioContext();
      };
      document.addEventListener('pointerdown', unlock, true);
      document.addEventListener('keydown', unlock, true);
      return () => {
        unsubscribe();
        document.removeEventListener('pointerdown', unlock, true);
        document.removeEventListener('keydown', unlock, true);
        closeCompletionAudioContext();
      };
    }

    function ensureCompletionSoundStyle() {
      if (document.getElementById(COMPLETION_SOUND_STYLE_ID) !== null) return;
      const style = document.createElement('style');
      style.id = COMPLETION_SOUND_STYLE_ID;
      style.textContent = [
        '.dsh-quick-keys-sound-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:16px 0;border-bottom:.5px solid var(--dsw-alias-border-l2);}',
        '.dsh-quick-keys-sound-copy{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:4px;}',
        '.dsh-quick-keys-sound-title{font-size:14px;font-weight:400;line-height:22px;color:var(--dsw-alias-label-primary);}',
        '.dsh-quick-keys-sound-desc{font-size:12px;font-weight:400;line-height:18px;color:var(--dsw-alias-label-tertiary);}',
        '.dsh-quick-keys-sound-controls{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:8px 10px;}',
        '.dsh-quick-keys-sound-check,.dsh-quick-keys-sound-volume{display:inline-flex;align-items:center;gap:6px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);white-space:nowrap;}',
        '.dsh-quick-keys-sound-select,.dsh-quick-keys-sound-preview{height:32px;box-sizing:border-box;padding:0 10px;border:1px solid var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:20px;}',
        '.dsh-quick-keys-sound-preview{cursor:pointer;}',
        '.dsh-quick-keys-sound-preview:hover{background:var(--dsw-alias-interactive-bg-hover);}',
        '.dsh-quick-keys-sound-range{width:84px;accent-color:var(--dsw-alias-state-business-primary);}',
      ].join('');
      document.head.appendChild(style);
    }

    function CompletionSoundSettingRow() {
      const [prefs, setPrefs] = react.useState(() => loadCompletionSoundPrefs());
      const update = (patch, preview = false) => {
        const next = saveCompletionSoundPrefs({ ...prefs, ...patch });
        setPrefs(next);
        if (preview) playCompletionSound(next.sound, next.volume);
      };
      const children = [
        react.createElement('div', { key: 'copy', className: 'dsh-quick-keys-sound-copy' },
          react.createElement('div', { className: 'dsh-quick-keys-sound-title' }, '对话完成提示音'),
          react.createElement('div', { className: 'dsh-quick-keys-sound-desc' }, '当前对话的回复结束时播放一次提示音；只保存在本机浏览器。'),
        ),
        react.createElement('div', { key: 'controls', className: 'dsh-quick-keys-sound-controls' },
          react.createElement('label', { className: 'dsh-quick-keys-sound-check' },
            react.createElement('input', {
              type: 'checkbox',
              checked: prefs.enabled,
              onChange: (event) => update({ enabled: event.target.checked }, event.target.checked),
            }),
            '开启',
          ),
          react.createElement('select', {
            className: 'dsh-quick-keys-sound-select',
            'aria-label': '提示音音色',
            value: prefs.sound,
            onChange: (event) => update({ sound: event.target.value }, true),
          }, ...COMPLETION_SOUND_CHOICES.map((choice) => react.createElement('option', { key: choice.id, value: choice.id }, choice.label))),
          react.createElement('label', { className: 'dsh-quick-keys-sound-volume' },
            '音量',
            react.createElement('input', {
              className: 'dsh-quick-keys-sound-range',
              type: 'range',
              min: 0,
              max: 100,
              step: 5,
              value: prefs.volume,
              'aria-label': '提示音音量',
              onChange: (event) => update({ volume: Number(event.target.value) }),
            }),
          ),
          react.createElement('button', {
            type: 'button',
            className: 'dsh-quick-keys-sound-preview',
            onClick: () => playCompletionSound(prefs.sound, prefs.volume),
          }, '试听'),
        ),
      ];
      return react.createElement('div', { className: 'dsh-quick-keys-sound-row' }, ...children);
    }

    function setupCompletionSoundSettings(ctx) {
      const slots = ctx.get('slots');
      if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') return;
      ensureCompletionSoundStyle();
      slots.inject('settings.general.group.interaction.item', () => slots.register({
        name: 'settings.general.group.interaction.item',
        id: 'quick-keys-completion-sound',
        order: 45,
      }, CompletionSoundSettingRow));
    }

    function setupRightAltBridge(ctx) {
      const shortcuts = typeof ctx.get === 'function' ? ctx.get('shortcuts') : undefined;
      if (!shortcuts || shortcuts.runtime !== 'desktop' || shortcuts.platform !== 'windows') return () => {};
      const registry = shortcuts.registry;
      if (!registry || typeof registry.dispatch !== 'function') return () => {};
      let rightAltDown = false;
      const modalSelector = '[role="dialog"][aria-modal="true"], [data-menu-popup], [role="menu"]';
      const down = (event) => {
        if (event.code === 'AltRight') {
          rightAltDown = true;
          return;
        }
        if (event.defaultPrevented || event.repeat) return;
        const altGraphState = typeof event.getModifierState === 'function'
          && event.getModifierState('AltGraph');
        // A missed AltRight keyup (common with remote input / IME language
        // switches) must not turn every later plain M/S into Alt+M/Alt+S.
        // Require real chord modifiers on the letter event itself; right Alt
        // on Windows reports Ctrl+Alt, while an AltGraph-only event still
        // needs both flags. Any non-chord keydown self-heals the stale state.
        const rightAltChord = rightAltDown && (event.altKey || event.ctrlKey);
        const altGraphChord = altGraphState && event.altKey && event.ctrlKey;
        if (!rightAltChord && !altGraphChord) {
          rightAltDown = false;
          return;
        }
        if (event.isComposing) return;
        const target = event.composedPath
          ? event.composedPath().find((value) => value instanceof Element)
          : event.target;
        const element = target instanceof Element ? target : document.activeElement;
        const region = element && element.closest && element.closest('.xterm') ? 'terminal'
          : element && element.matches
            && element.matches('input, textarea, select, [contenteditable="true"], [contenteditable=""]')
            ? 'editable' : 'page';
        const top = [...document.querySelectorAll(modalSelector)].at(-1);
        const context = { target: element, region, modal: top ? (top.dataset.shortcutModal ?? 'other') : null };
        const gesture = {
          code: event.code,
          control: false,
          alt: true,
          shift: event.shiftKey,
          meta: event.metaKey,
          repeat: event.repeat,
          composing: false,
          defaultPrevented: false,
        };
        registry.dispatch(gesture, context, () => { event.preventDefault(); });
      };
      const up = (event) => {
        if (event.code === 'AltRight') rightAltDown = false;
      };
      const reset = () => { rightAltDown = false; };
      window.addEventListener('keydown', down, true);
      window.addEventListener('keyup', up, true);
      window.addEventListener('blur', reset);
      return () => {
        window.removeEventListener('keydown', down, true);
        window.removeEventListener('keyup', up, true);
        window.removeEventListener('blur', reset);
      };
    }

    function apply(ctx) {
      const shortcuts = registerShortcuts(ctx);
      ctx.effect(() => shortcuts, 'quick-keys: shortcuts');
      ctx.effect(() => setupRightAltBridge(ctx), 'quick-keys: right alt bridge');
      ctx.effect(() => setupCloseShortcut(ctx), 'quick-keys: ctrl-w close');
      ctx.effect(() => setupCloseAllShortcut(ctx), 'quick-keys: ctrl-alt-w close all');
  ctx.effect(() => setupReplyReadingPosition(ctx), 'quick-keys: reply reading position');
  ctx.effect(() => setupImageViewer(), 'quick-keys: reply image viewer');
      ctx.effect(() => setupMarkdownToc(), 'quick-keys: markdown toc');
      ctx.effect(() => setupQuickTocAutoCollapse(), 'quick-keys: quick toc auto collapse on outside click');
      ctx.effect(() => setupMiddleClickExternalLinks(), 'quick-keys: middle-click external links');
      ctx.effect(() => setupMiddleClickFileLinks(ctx), 'quick-keys: middle-click file links');
      ctx.effect(() => setupCompletionSound(ctx), 'quick-keys: completion sound');
      try {
        setupCompletionSoundSettings(ctx);
      } catch (error) {
        console.warn('[dsh-quick-keys] completion sound settings failed:', error);
      }
      ctx.effect(() => migrateQuoteDefaultOff(), 'quick-keys: quote default off');
          ctx.effect(() => setupEnhancedDraftStart(), 'quick-keys: enhanced draft starts at top');
      ctx.effect(() => setupPromptForgeUI(), 'quick-keys: prompt forge mode bar and request metadata');
    }

    const inject = ['shortcuts', 'layout', 'sidebarRight', 'slots', 'remote', 'remote.desktopFiles', 'remote.workspaceFiles', 'uiSession', 'uiSession.sessionStatus'];
    return { name: 'dsh-quick-keys', inject, apply };
    })();
    // >>> BEGIN dsh-quick-ask-fixed embedded (generated from quick-ask/src; do not edit this block) >>>

    const quickAskPlugin = (() => {
      var module = { exports: {} };
      var exports = module.exports;
      Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
      "use strict";
      var SIDECHAT_CSS = "/*\n * DSH 侧边快速提问面板（Side Chat）\n * 独立轻量会话：同一个对话窗内就当前话题提问，不影响主对话。\n * 主题跟随 DSH Web GUI（body[data-ds-dark-theme] / prefers-color-scheme）。\n */\n\n[data-dsh-sidechat] {\n  --sb-bg: #ffffff;\n  --sb-surface: #f6f7f9;\n  --sb-surface-2: #eef0f3;\n  --sb-text: #151517;\n  --sb-text-2: #6b7280;\n  --sb-border: rgba(15, 17, 21, 0.08);\n  --sb-user-bubble: #0f1115;\n  --sb-user-text: #ffffff;\n  --sb-assistant-bubble: #f3f4f6;\n  --sb-assistant-text: #151517;\n  --sb-accent: #5b8def;\n  --sb-accent-text: #ffffff;\n  --sb-danger: #d93026;\n  --sb-ok: #1f9d55;\n  --sb-shadow: 0 8px 28px rgba(15, 17, 21, 0.16), 0 0 0 1px rgba(15, 17, 21, 0.06);\n  --sb-radius: 12px;\n  --sb-font: -apple-system, BlinkMacSystemFont, \"Segoe UI\", \"PingFang SC\", \"Hiragino Sans GB\", \"Microsoft YaHei\", sans-serif;\n\n  position: fixed;\n  top: 68px;\n  right: 12px;\n  bottom: 96px;\n  z-index: 10000;\n  display: flex;\n  flex-direction: column;\n  width: 430px;\n  max-width: calc(100vw - 24px);\n  overflow: hidden;\n  border-radius: var(--sb-radius);\n  background: var(--sb-bg);\n  color: var(--sb-text);\n  border: 1px solid var(--sb-border);\n  box-shadow: var(--sb-shadow);\n  font-family: var(--sb-font);\n  font-size: 13.5px;\n  line-height: 1.55;\n  transform: translateX(calc(100% + 28px));\n  opacity: 0;\n  pointer-events: none;\n  transition: transform 0.22s ease, opacity 0.22s ease;\n}\n[data-dsh-sidechat][data-open=\"true\"] {\n  transform: translateX(0);\n  opacity: 1;\n  pointer-events: auto;\n}\n\nbody[data-ds-dark-theme] [data-dsh-sidechat] {\n  --sb-bg: #151517;\n  --sb-surface: #1e1f22;\n  --sb-surface-2: #26282c;\n  --sb-text: #e7e8ea;\n  --sb-text-2: #9aa0a8;\n  --sb-border: rgba(255, 255, 255, 0.08);\n  --sb-user-bubble: #f9fafb;\n  --sb-user-text: #151517;\n  --sb-assistant-bubble: #26282c;\n  --sb-assistant-text: #e7e8ea;\n  --sb-accent: #5b8def;\n  --sb-accent-text: #ffffff;\n  --sb-danger: #f87171;\n  --sb-ok: #4ade80;\n  --sb-shadow: 0 8px 28px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.06);\n}\n/* 主题切换由宿主通过 body[data-ds-dark-theme] 实时驱动（light 为默认，无需媒体查询）。 */\n\n/* ---------- 头部 ---------- */\n[data-dsh-sidechat] .sb-header {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 10px 12px;\n  border-bottom: 1px solid var(--sb-border);\n  background: var(--sb-surface);\n  flex: none;\n}\n[data-dsh-sidechat] .sb-title {\n  font-weight: 600;\n  font-size: 13.5px;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n[data-dsh-sidechat] .sb-status {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  font-size: 11.5px;\n  color: var(--sb-text-2);\n  padding: 1px 8px;\n  border-radius: 999px;\n  background: var(--sb-surface-2);\n  flex: none;\n}\n[data-dsh-sidechat] .sb-status-dot {\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n  background: var(--sb-text-2);\n  flex: none;\n}\n[data-dsh-sidechat] .sb-status[data-state=\"busy\"] .sb-status-dot {\n  background: var(--sb-accent);\n  animation: sb-pulse 1.1s ease-in-out infinite;\n}\n[data-dsh-sidechat] .sb-status[data-state=\"offline\"] .sb-status-dot {\n  background: var(--sb-danger);\n}\n[data-dsh-sidechat] .sb-status[data-state=\"ok\"] .sb-status-dot {\n  background: var(--sb-ok);\n}\n@keyframes sb-pulse {\n  0%, 100% { opacity: 1; }\n  50% { opacity: 0.35; }\n}\n[data-dsh-sidechat] .sb-header-spacer { flex: 1 1 auto; }\n[data-dsh-sidechat] .sb-btn {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  border: 1px solid var(--sb-border);\n  background: var(--sb-bg);\n  color: var(--sb-text);\n  border-radius: 8px;\n  padding: 4px 9px;\n  font-size: 12px;\n  font-family: var(--sb-font);\n  cursor: pointer;\n  line-height: 1.4;\n  flex: none;\n}\n[data-dsh-sidechat] .sb-btn:hover { background: var(--sb-surface-2); }\n[data-dsh-sidechat] .sb-btn:disabled { opacity: 0.5; cursor: default; }\n[data-dsh-sidechat] .sb-btn-icon {\n  border: none;\n  background: transparent;\n  color: var(--sb-text-2);\n  cursor: pointer;\n  border-radius: 8px;\n  padding: 4px 6px;\n  font-size: 12px;\n  flex: none;\n}\n[data-dsh-sidechat] .sb-btn-icon:hover { background: var(--sb-surface-2); color: var(--sb-text); }\n\n/* ---------- 选项行 ---------- */\n[data-dsh-sidechat] .sb-opts {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  padding: 6px 12px;\n  border-bottom: 1px solid var(--sb-border);\n  font-size: 12px;\n  color: var(--sb-text-2);\n  flex: none;\n  flex-wrap: wrap;\n}\n[data-dsh-sidechat] .sb-opts select {\n  border: 1px solid var(--sb-border);\n  background: var(--sb-bg);\n  color: var(--sb-text);\n  border-radius: 8px;\n  font-size: 12px;\n  font-family: var(--sb-font);\n  padding: 2px 6px;\n  max-width: 180px;\n}\n[data-dsh-sidechat] .sb-opts label {\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  cursor: pointer;\n  user-select: none;\n}\n\n/* ---------- 消息区 ---------- */\n[data-dsh-sidechat] .sb-body {\n  flex: 1 1 auto;\n  min-height: 0;              /* 关键：列布局里必须能收缩，否则内容被裁掉且无法滚动 */\n  overflow-y: auto;\n  overscroll-behavior: contain;\n  padding: 12px 12px 10px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  scrollbar-width: thin;\n}\n[data-dsh-sidechat] .sb-body::-webkit-scrollbar { width: 8px; }\n[data-dsh-sidechat] .sb-body::-webkit-scrollbar-thumb {\n  background: var(--sb-border);\n  border-radius: 4px;\n}\n[data-dsh-sidechat] .sb-row {\n  max-width: 92%;\n  padding: 9px 12px;\n  border-radius: 10px;\n  font-size: 13.5px;\n  line-height: 1.6;\n  overflow-wrap: break-word;\n  word-break: break-word;\n}\n[data-dsh-sidechat] .sb-row-user {\n  align-self: flex-end;\n  background: var(--sb-user-bubble);\n  color: var(--sb-user-text);\n  white-space: pre-wrap;\n  border-bottom-right-radius: 4px;\n}\n[data-dsh-sidechat] .sb-row-user.sb-pending { opacity: 0.55; }\n[data-dsh-sidechat] .sb-row-assistant {\n  align-self: flex-start;\n  background: var(--sb-assistant-bubble);\n  color: var(--sb-assistant-text);\n  border-bottom-left-radius: 4px;\n}\n[data-dsh-sidechat] .sb-row-error {\n  align-self: stretch;\n  background: transparent;\n  border: 1px dashed var(--sb-danger);\n  color: var(--sb-danger);\n  font-size: 12px;\n}\n[data-dsh-sidechat] .sb-row-note {\n  align-self: center;\n  background: transparent;\n  color: var(--sb-text-2);\n  font-size: 12px;\n  text-align: center;\n  max-width: 100%;\n}\n[data-dsh-sidechat] .sb-streaming::after {\n  content: \"\";\n  display: inline-block;\n  width: 7px;\n  height: 13px;\n  margin-left: 2px;\n  vertical-align: -2px;\n  background: var(--sb-accent);\n  animation: sb-pulse 1.1s ease-in-out infinite;\n}\n[data-dsh-sidechat] .sb-turn-end {\n  color: var(--sb-text-2);\n  font-size: 11px;\n  margin-top: 4px;\n}\n[data-dsh-sidechat] .sb-row p { margin: 0 0 6px; }\n[data-dsh-sidechat] .sb-row p:last-child { margin-bottom: 0; }\n[data-dsh-sidechat] .sb-row ul { margin: 2px 0 6px; padding-left: 18px; }\n[data-dsh-sidechat] .sb-row h2, [data-dsh-sidechat] .sb-row h3, [data-dsh-sidechat] .sb-row h4 {\n  margin: 6px 0 4px;\n  font-weight: 600;\n}\n[data-dsh-sidechat] .sb-row h2 { font-size: 15px; }\n[data-dsh-sidechat] .sb-row h3 { font-size: 14px; }\n[data-dsh-sidechat] .sb-row h4 { font-size: 13px; }\n[data-dsh-sidechat] .sb-row a { color: var(--sb-accent); }\n[data-dsh-sidechat] .sb-row pre.sb-code {\n  background: var(--sb-surface-2);\n  border: 1px solid var(--sb-border);\n  border-radius: 8px;\n  padding: 8px 10px;\n  overflow-x: auto;\n  margin: 6px 0;\n  font-size: 12px;\n  font-family: ui-monospace, \"Cascadia Code\", Consolas, \"Courier New\", monospace;\n}\n[data-dsh-sidechat] .sb-row code.sb-inline-code {\n  background: var(--sb-surface-2);\n  border-radius: 4px;\n  padding: 0 4px;\n  font-family: ui-monospace, \"Cascadia Code\", Consolas, monospace;\n  font-size: 12px;\n}\n[data-dsh-sidechat] .sb-row-user pre.sb-code,\n[data-dsh-sidechat] .sb-row-user code.sb-inline-code {\n  background: rgba(255, 255, 255, 0.16);\n  border-color: transparent;\n}\nbody[data-ds-dark-theme] [data-dsh-sidechat] .sb-row-user pre.sb-code,\nbody[data-ds-dark-theme] [data-dsh-sidechat] .sb-row-user code.sb-inline-code {\n  background: rgba(0, 0, 0, 0.22);\n}\n\n/* 思考过程 */\n[data-dsh-sidechat] .sb-reasoning {\n  margin: 2px 0 6px;\n  border: 1px solid var(--sb-border);\n  border-radius: 8px;\n  background: var(--sb-surface);\n  overflow: hidden;\n}\n[data-dsh-sidechat] .sb-reasoning summary {\n  cursor: pointer;\n  padding: 5px 10px;\n  color: var(--sb-text-2);\n  font-size: 12px;\n  user-select: none;\n}\n[data-dsh-sidechat] .sb-reasoning .sb-reasoning-body {\n  padding: 4px 10px 8px;\n  color: var(--sb-text-2);\n  font-size: 12px;\n  white-space: pre-wrap;\n  border-top: 1px solid var(--sb-border);\n}\n\n/* 工具调用 chips */\n[data-dsh-sidechat] .sb-tool {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  margin: 2px 2px 2px 0;\n  padding: 3px 9px;\n  border: 1px solid var(--sb-border);\n  border-radius: 999px;\n  background: var(--sb-surface);\n  font-size: 11.5px;\n  color: var(--sb-text-2);\n}\n[data-dsh-sidechat] .sb-tool[data-tool-state=\"running\"] .sb-tool-icon { color: var(--sb-accent); animation: sb-pulse 1.1s ease-in-out infinite; }\n[data-dsh-sidechat] .sb-tool[data-tool-state=\"done\"] .sb-tool-icon { color: var(--sb-ok); }\n[data-dsh-sidechat] .sb-tool[data-tool-state=\"error\"] .sb-tool-icon { color: var(--sb-danger); }\n[data-dsh-sidechat] .sb-tool-detail {\n  display: block;\n  max-width: 320px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n\n/* ---------- 输入区 ---------- */\n[data-dsh-sidechat] .sb-composer {\n  flex: none;\n  border-top: 1px solid var(--sb-border);\n  padding: 10px 12px 12px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  background: var(--sb-bg);\n}\n[data-dsh-sidechat] .sb-input-wrap {\n  display: flex;\n  align-items: flex-end;\n  gap: 8px;\n}\n[data-dsh-sidechat] .sb-input {\n  flex: 1 1 auto;\n  min-width: 0;\n  resize: none;\n  border: 1px solid var(--sb-border);\n  border-radius: 12px;\n  background: var(--sb-surface);\n  color: var(--sb-text);\n  padding: 10px 12px;\n  font-size: 13.5px;\n  font-family: var(--sb-font);\n  line-height: 1.6;\n  min-height: 42px;\n  max-height: 150px;\n  overflow-y: auto;\n  transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;\n}\n[data-dsh-sidechat] .sb-input::placeholder { color: var(--sb-text-2); opacity: 1; }\n[data-dsh-sidechat] .sb-input:hover { border-color: var(--sb-text-2); }\n[data-dsh-sidechat] .sb-input:focus {\n  outline: none;\n  border-color: var(--sb-accent);\n  box-shadow: 0 0 0 3px rgba(91, 141, 239, 0.18);\n  background: var(--sb-bg);\n}\n[data-dsh-sidechat] .sb-send {\n  flex: none;\n  min-width: 64px;\n  height: 42px;\n  border: none;\n  border-radius: 12px;\n  background: var(--sb-accent);\n  color: var(--sb-accent-text);\n  padding: 0 14px;\n  font-size: 13.5px;\n  font-family: var(--sb-font);\n  font-weight: 600;\n  letter-spacing: 0.02em;\n  cursor: pointer;\n  white-space: nowrap;\n  transition: filter 0.15s ease, opacity 0.15s ease;\n}\n[data-dsh-sidechat] .sb-send:hover:not(:disabled) { filter: brightness(1.08); }\n[data-dsh-sidechat] .sb-send:active:not(:disabled) { filter: brightness(0.96); }\n[data-dsh-sidechat] .sb-send:disabled { opacity: 0.5; cursor: default; }\n[data-dsh-sidechat] .sb-send[data-mode=\"stop\"] { background: var(--sb-surface-2); color: var(--sb-danger); }\n[data-dsh-sidechat] .sb-foot {\n  font-size: 11px;\n  line-height: 1.5;\n  color: var(--sb-text-2);\n  text-align: center;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n\n/* ---------- 悬浮开关按钮 ---------- */\n[data-dsh-sidechat-fab] {\n  position: fixed;\n  right: 14px;\n  bottom: 220px;\n  z-index: 9999;\n  width: 44px;\n  height: 44px;\n  border-radius: 50%;\n  border: 1px solid var(--sb-border, rgba(15, 17, 21, 0.08));\n  background: var(--sb-user-bubble, #0f1115);\n  color: var(--sb-user-text, #ffffff);\n  box-shadow: 0 4px 14px rgba(15, 17, 21, 0.22);\n  cursor: pointer;\n  display: flex;\n  align-items: center;\n  justify-content: center;\n  transition: transform 0.15s ease;\n}\n[data-dsh-sidechat-fab]:hover { transform: scale(1.06); }\n[data-dsh-sidechat-fab][data-open=\"true\"] { opacity: 0; pointer-events: none; }\n\n/* 窄屏 */\n@media (max-width: 560px) {\n  [data-dsh-sidechat] { right: 0; width: 100vw; max-width: 100vw; top: 56px; bottom: 0; border-radius: 0; }\n}\n\n/* 矮窗口：尽量把高度让给消息区，避免输入区被挤出可视范围 */\n@media (max-height: 640px) {\n  [data-dsh-sidechat] { top: 10px; bottom: 10px; }\n  [data-dsh-sidechat] .sb-title { display: none; }\n}\n";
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
      return module.exports;
    })();
    // <<< END dsh-quick-ask-fixed embedded <<<
    function apply(ctx) {
      voicePlugin.apply(ctx);
      quickKeysPlugin.apply(ctx);
      // The former standalone Quick Ask bundle is now part of this plugin.
      return quickAskPlugin.apply(ctx);
    }

    const inject = ['shortcuts', 'layout', 'sidebarRight', 'slots', 'remote', 'remote.desktopFiles', 'remote.workspaceFiles', 'uiSession', 'uiSession.sessionStatus'];
    return { name: 'dsh-afuli-toolkit', inject, apply };
  },
});
