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
      chunkSeconds: 30,
      minChunkSeconds: 20,
      silenceMs: 700,
      silenceThreshold: 0.01,
      maxRetries: 2,
      language: 'auto',
    };

    function clamp(value, min, max, fallback) {
      return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
    }

    function loadConfig() {
      const config = { ...CONFIG_DEFAULTS };
      try {
        const raw = localStorage.getItem(CONFIG_KEY);
        if (raw !== null) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            config.chunkSeconds = clamp(parsed.chunkSeconds, 5, 120, config.chunkSeconds);
            config.minChunkSeconds = clamp(parsed.minChunkSeconds, 1, config.chunkSeconds, config.minChunkSeconds);
            config.silenceMs = clamp(parsed.silenceMs, 200, 5000, config.silenceMs);
            config.silenceThreshold = clamp(parsed.silenceThreshold, 0.001, 0.2, config.silenceThreshold);
            config.maxRetries = clamp(parsed.maxRetries, 0, 5, config.maxRetries);
            if (typeof parsed.language === 'string' && parsed.language.trim() !== '') {
              config.language = parsed.language.trim();
            }
          }
        }
      } catch {
        /* 配置损坏则用默认值 */
      }
      if (config.minChunkSeconds > config.chunkSeconds) config.minChunkSeconds = config.chunkSeconds;
      return config;
    }

    const config = loadConfig();

    // ------------------------------------------------------------------
    // 输入框桥：拿到 DSH 官方的 inputActions / 当前草稿
    // ------------------------------------------------------------------
    let inputActions = null;
    let latestDraft = '';
    let activityMessage = '';
    const uiListeners = new Set();
    const STYLE_ID = 'dsh-voice-continuous-style';

    function VoiceBridge(props) {
      try {
        if (props) {
          if (props.inputActions) inputActions = props.inputActions;
          if (typeof props.useInput === 'function') {
            const draft = props.useInput((state) => (state && typeof state.draft === 'string' ? state.draft : ''));
            if (typeof draft === 'string') latestDraft = draft;
          }
        }
      } catch {
        /* 桥接失败时退回 DOM 写入 */
      }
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
      ].join('');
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

      if (phase === 'idle') {
        return react.createElement(
          'button',
          {
            type: 'button',
            className: 'dsh-vc-trigger',
            'aria-label': '开始连续语音输入',
            title: '开始连续语音输入（Ctrl+Alt+M）',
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

    function appendText(text) {
      const clean = String(text || '').trim();
      if (clean === '') return true;

      if (inputActions && typeof inputActions.setDraft === 'function') {
        try {
          const next = joinText(typeof latestDraft === 'string' ? latestDraft : '', clean);
          inputActions.setDraft(next);
          latestDraft = next;
          return true;
        } catch {
          /* 桥接失败时走 DOM */
        }
      }

      const element = composerInput();
      if (element === null) return false;
      try {
        if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') {
          const next = joinText(readValue(element), clean);
          setNativeValue(element, next);
          return true;
        }
        if (element.isContentEditable === true) {
          const next = joinText(readValue(element), clean);
          element.textContent = next;
          element.dispatchEvent(new Event('input', { bubbles: true }));
          return true;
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
    let speechRemote = null;
    let disposed = false;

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
      queue.push({ index: ++chunkSequence, wav });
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
          chunkSeconds >= config.chunkSeconds ||
          (chunkSeconds >= config.minChunkSeconds && silenceSeconds >= config.silenceMs / 1000)
        ) {
          flushChunk();
        }
      } catch {
        /* 单帧失败不应中断录音 */
      }
    }

    async function startRecording() {
      if (phase !== 'idle') {
        if (phase === 'recording') stopRecording();
        else setHud('正在收尾，稍等…', 1500);
        return;
      }
      if (speechRemote === null) {
        setHud('语音识别服务未就绪：请先启用官方「语音输入」插件', 4200);
        return;
      }

      setPhase('starting');
      chunkSequence = 0;
      writtenChunks = 0;
      failedChunks = 0;
      queue = [];
      inFlight = null;
      chunkParts = [];
      chunkSampleCount = 0;
      silenceSeconds = 0;
      try {
        const AudioCtor = window.AudioContext || window.webkitAudioContext;
        if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
          throw new Error('当前浏览器不支持麦克风');
        }
        if (typeof AudioCtor !== 'function') throw new Error('当前环境不支持 Web Audio');

        // 在用户手势中先创建 AudioContext，避免权限弹窗后 resume 被拦。
        audioContext = new AudioCtor();
        void audioContext.resume().catch(() => {});
        mediaStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        try { await audioContext.resume(); } catch { /* 运行环境可能已自动恢复 */ }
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
      } catch (error) {
        setPhase('idle');
        cleanupAudio();
        setHud('麦克风启动失败：' + String(error && error.message ? error.message : error), 4200);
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

    async function transcribeWithRetry(item) {
      if (speechRemote === null || typeof speechRemote.transcribe !== 'function') {
        throw new Error('语音识别服务未就绪');
      }
      const audioBase64 = bytesToBase64(item.wav);
      const request = { audioBase64 };
      if (config.language && config.language !== 'auto') request.language = config.language;
      let lastError = null;
      for (let attempt = 0; attempt <= config.maxRetries; attempt++) {
        try {
          const result = await speechRemote.transcribe(request);
          if (!result || result.ok !== true) {
            const message = result && result.error && result.error.message ? result.error.message : '识别失败';
            throw new Error(message);
          }
          return result.value && typeof result.value.text === 'string' ? result.value.text : '';
        } catch (error) {
          lastError = error;
          if (attempt < config.maxRetries) await sleep(600 * (attempt + 1));
        }
      }
      throw lastError === null ? new Error('识别失败') : lastError;
    }

    async function pump() {
      if (pumpRunning) return;
      pumpRunning = true;
      try {
        while (queue.length > 0) {
          const item = queue.shift();
          inFlight = item;
          renderStatus();
          try {
            const text = await transcribeWithRetry(item);
            if (!disposed && typeof text === 'string' && text.trim() !== '') {
              if (appendText(text.trim())) writtenChunks++;
              else failedChunks++;
            }
          } catch {
            failedChunks++;
          } finally {
            inFlight = null;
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
      setPhase('idle');
      const parts = [];
      if (writtenChunks > 0) parts.push('已写入 ' + writtenChunks + ' 段');
      if (failedChunks > 0) parts.push(failedChunks + ' 段失败');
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
        { code: 'KeyM', modifiers: ['control', 'alt'] },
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
      setHud('快捷键注册失败：Ctrl+Alt+M / Alt+V / F9 都被占用', 4200);
      return () => {};
    }

    function apply(ctx) {
      disposed = false;
      ensureStyle();
      registerBridge(ctx);
      const registration = registerShortcut(ctx);
      ctx.effect(() => [registration], 'voice-continuous: shortcut');

      ctx.effect(() => () => {
        disposed = true;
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
          if (typeof inner.effect === 'function') {
            inner.effect(() => () => {
              speechRemote = null;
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
        toggle,
        getState: () => ({
          phase,
          writtenChunks,
          failedChunks,
          queued: queue.length,
          inFlight: inFlight !== null,
          speechReady: speechRemote !== null,
        }),
        getConfig: () => ({ ...config }),
        setConfig: (patch) => {
          if (patch && typeof patch === 'object') {
            if (patch.chunkSeconds !== undefined) config.chunkSeconds = clamp(patch.chunkSeconds, 5, 120, config.chunkSeconds);
            if (patch.minChunkSeconds !== undefined) config.minChunkSeconds = clamp(patch.minChunkSeconds, 1, config.chunkSeconds, config.minChunkSeconds);
            if (patch.silenceMs !== undefined) config.silenceMs = clamp(patch.silenceMs, 200, 5000, config.silenceMs);
            if (patch.silenceThreshold !== undefined) config.silenceThreshold = clamp(patch.silenceThreshold, 0.001, 0.2, config.silenceThreshold);
            if (patch.maxRetries !== undefined) config.maxRetries = clamp(patch.maxRetries, 0, 5, config.maxRetries);
            if (typeof patch.language === 'string' && patch.language.trim() !== '') config.language = patch.language.trim();
            if (config.minChunkSeconds > config.chunkSeconds) config.minChunkSeconds = config.chunkSeconds;
            try { localStorage.setItem(CONFIG_KEY, JSON.stringify(config)); } catch { /* ignore */ }
          }
          return { ...config };
        },
      };
    }

    const inject = ['remote', 'slots', 'shortcuts'];
    return { name: 'dsh-voice-autoenhance', inject, apply };
    })();
    const quickKeysPlugin = (() => {
    'use strict';

    const QUOTE_CONFIG_KEY = 'dsh-client-ui-quote:v1:config';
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
      const button = document.querySelector('button[data-dsh-part="enhance"]');
      if (button === null) {
        toast('找不到「增强」按钮（dsh-quick-prompt 未加载？）');
        return;
      }
      if (button.disabled) {
        toast('增强正在进行中…');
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

    function shortcutDefaults(code, extraShift) {
      const windows = extraShift ? ['control', 'alt', 'shift'] : ['control', 'alt'];
      const mac = extraShift ? ['meta', 'alt', 'shift'] : ['meta', 'alt'];
      return {
        'desktop:windows': { code, modifiers: windows },
        'desktop:linux': { code, modifiers: windows },
        'desktop:macos': { code, modifiers: mac },
        'web:windows': { code, modifiers: windows },
        'web:macos': { code, modifiers: mac },
      };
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
          run: runQuickPrompt,
        },
        {
          id: 'quick-keys.sidechat',
          label: '侧边快速提问：打开 / 收起',
          aliases: ['quick-keys', 'sidechat'],
          code: 'KeyS',
          run: runQuickAsk,
        },
        {
          id: 'quick-keys.toc',
          label: '对话大纲：打开 / 收起',
          aliases: ['quick-keys', 'toc'],
          code: 'KeyU',
          extraShift: false,
          run: runQuickToc,
        },
      ];
      const disposers = [];
      for (const definition of definitions) {
        try {
          disposers.push(shortcuts.register({
            id: definition.id,
            label: () => definition.label,
            aliases: definition.aliases,
            defaults: shortcutDefaults(definition.code, definition.extraShift),
            regions: ['page', 'editable'],
            modals: [],
            resolve: () => ({
              status: 'handled',
              run: definition.run,
            }),
          }));
        } catch (error) {
          console.warn('[dsh-quick-keys] shortcut registration failed:', definition.id, error);
          toast('快捷键注册失败：' + definition.label);
        }
      }
      return disposers;
    }

    function ensureQuoteReplyDefault() {
      let attempts = 0;
      const timer = setInterval(() => {
        attempts++;
        try {
          if (localStorage.getItem(QUOTE_CONFIG_KEY) !== null) {
            clearInterval(timer);
            return;
          }
          const handle = window.__dshQuote;
          if (handle !== undefined && handle !== null && typeof handle.setConfig === 'function') {
            handle.setConfig({ replyByDefault: true });
            clearInterval(timer);
            return;
          }
        } catch {
          /* localStorage/handle 尚未可用 */
        }
        if (attempts >= 30) {
          clearInterval(timer);
        }
      }, 500);
      return () => clearInterval(timer);
    }

    function apply(ctx) {
      const shortcuts = registerShortcuts(ctx);
      ctx.effect(() => shortcuts, 'quick-keys: shortcuts');
      ctx.effect(() => ensureQuoteReplyDefault(), 'quick-keys: quote default');
    }

    const inject = ['shortcuts'];
    return { name: 'dsh-quick-keys', inject, apply };
    })();
    function apply(ctx) {
      voicePlugin.apply(ctx);
      quickKeysPlugin.apply(ctx);
    }
    const inject = ['remote', 'slots', 'shortcuts'];
    return { name: 'dsh-afuli-toolkit', inject, apply };
  },
});
