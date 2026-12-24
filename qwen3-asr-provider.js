import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';

const PROVIDER_ID = 'qwen3-asr-local';
const MODEL_DIRECTORY = path.join(
  os.homedir(),
  '.dsh',
  'speech-to-text',
  'qwen3-asr-0.6b',
  'models',
  'sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25',
);
const MODEL_FILES = ['conv_frontend.onnx', 'encoder.int8.onnx', 'decoder.int8.onnx'];
const QWEN3_LANGUAGES = [
  'auto', 'zh', 'en', 'yue', 'ja', 'ko', 'fr', 'de', 'es', 'pt', 'it', 'ru', 'th', 'vi',
  'ar', 'id', 'ms', 'hi', 'tr', 'nl', 'sv', 'da', 'fi', 'pl', 'cs', 'fil', 'fa', 'el', 'hu', 'mk', 'ro',
];

function findSherpaModule() {
  const candidates = [
    process.resourcesPath
      ? path.join(process.resourcesPath, 'app.asar.unpacked', 'node_modules', 'sherpa-onnx-node', 'sherpa-onnx.js')
      : null,
    path.join(path.dirname(process.execPath), 'resources', 'app.asar.unpacked', 'node_modules', 'sherpa-onnx-node', 'sherpa-onnx.js'),
  ].filter((candidate) => typeof candidate === 'string');
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function aborted(signal) {
  return signal !== undefined && signal !== null && signal.aborted === true;
}

function abortError(signal) {
  return signal && signal.reason instanceof Error ? signal.reason : new Error('Speech transcription aborted');
}

export function hasQwen3Model() {
  return MODEL_FILES.every((file) => fs.existsSync(path.join(MODEL_DIRECTORY, file)))
    && fs.existsSync(path.join(MODEL_DIRECTORY, 'tokenizer', 'vocab.json'))
    && fs.existsSync(path.join(MODEL_DIRECTORY, 'tokenizer', 'merges.txt'));
}

/**
 * Register the local Qwen3-ASR 0.6B INT8 recognizer through DSH's public
 * speech-provider registry. The official speech models remain available as a
 * fallback when the profile's auto order includes them.
 *
 * @param {object} ctx A Cordis context with `speechToText` and `effect`.
 */
export function registerQwen3Provider(ctx) {
  if (!hasQwen3Model()) {
    console.warn('[voice-autoenhance] Qwen3-ASR model files are missing; keeping the previous speech provider');
    return;
  }
  const sherpaPath = findSherpaModule();
  if (sherpaPath === null) {
    console.warn('[voice-autoenhance] sherpa-onnx-node is unavailable; keeping the previous speech provider');
    return;
  }

  const require = createRequire(import.meta.url);
  let sherpa = null;
  let recognizer = null;
  let recognizerPromise = null;
  let disposed = false;

  async function getRecognizer() {
    if (disposed) throw new Error('Qwen3-ASR provider is disposed');
    if (recognizer !== null) return recognizer;
    if (recognizerPromise === null) {
      recognizerPromise = (async () => {
        if (sherpa === null) sherpa = require(sherpaPath);
        const created = await sherpa.OfflineRecognizer.createAsync({
          featConfig: { sampleRate: 16000, featureDim: 80 },
          modelConfig: {
            qwen3Asr: {
              convFrontend: path.join(MODEL_DIRECTORY, 'conv_frontend.onnx'),
              encoder: path.join(MODEL_DIRECTORY, 'encoder.int8.onnx'),
              decoder: path.join(MODEL_DIRECTORY, 'decoder.int8.onnx'),
              tokenizer: path.join(MODEL_DIRECTORY, 'tokenizer'),
              hotwords: '',
              // Pause-targeted chunks can run longer than 30 seconds.
              // Audio and output share the KV budget; the old defaults
              // (512/128) truncated ~33 seconds of speech. 1024/512 was
              // verified on this machine with a 49-second sample.
              maxTotalLen: 1024,
              maxNewTokens: 512,
            },
            tokens: '',
            numThreads: 6,
            provider: 'cpu',
            debug: 0,
          },
        });
        if (disposed) throw new Error('Qwen3-ASR provider is disposed');
        recognizer = created;
        return created;
      })().catch((error) => {
        recognizerPromise = null;
        throw error;
      });
    }
    return recognizerPromise;
  }

  const provider = {
    info: {
      id: PROVIDER_ID,
      name: 'Qwen3-ASR 0.6B (INT8, CPU)',
      location: 'host-local',
      languages: QWEN3_LANGUAGES,
      setupEstimate: {
        recommendedDiskBytes: 1_000_000_000,
        expectedMemoryBytes: 2_500_000_000,
        minimumMinutes: 1,
        maximumMinutes: 10,
      },
    },
    async transcribe(input, signal) {
      const audioKind = input && input.audio
        ? `${Object.prototype.toString.call(input.audio)} len=${input.audio.byteLength || input.audio.length} buffer=${input.audio.buffer && input.audio.buffer.constructor ? input.audio.buffer.constructor.name : 'none'}`
        : 'none';
      try {
      if (aborted(signal)) throw abortError(signal);
      const engine = await getRecognizer();
      if (sherpa === null) throw new Error('sherpa-onnx-node is unavailable');
      if (aborted(signal)) throw abortError(signal);

      const tempDir = await mkdtemp(path.join(os.tmpdir(), 'dsh-qwen3-asr-'));
      const wavPath = path.join(tempDir, 'audio.wav');
      try {
        // Remote calls deliver the WAV through an externalized typed array.
        // Copy it into ordinary Node-owned memory before handing it to fs.
        const audioBytes = input.audio instanceof Uint8Array ? input.audio : new Uint8Array(input.audio);
        const wavBuffer = Buffer.alloc(audioBytes.byteLength);
        wavBuffer.set(audioBytes);
        await writeFile(wavPath, wavBuffer);
        // DSH's Host process does not allow N-API external ArrayBuffers.
        // Read into ordinary external-buffer-free memory instead.
        const wave = sherpa.readWave(wavPath, false);
        if (aborted(signal)) throw abortError(signal);
        const startedAt = Date.now();
        const stream = engine.createStream();
        stream.acceptWaveform({ sampleRate: wave.sampleRate, samples: wave.samples });
        if (aborted(signal)) throw abortError(signal);
        const result = await engine.decodeAsync(stream);
        if (aborted(signal)) throw abortError(signal);
        const text = result && typeof result.text === 'string' ? result.text.trim() : '';
        return {
          text,
          audioSeconds: wave.samples.length / wave.sampleRate,
          inferenceSeconds: (Date.now() - startedAt) / 1000,
        };
      } finally {
        await rm(tempDir, { recursive: true, force: true }).catch(() => {});
      }
      } catch (error) {
        console.warn('[voice-autoenhance] Qwen3-ASR transcription failed:', error && error.stack ? error.stack : error, audioKind);
        throw error;
      }
    },
    dispose() {
      disposed = true;
      recognizer = null;
      recognizerPromise = null;
    },
  };

  ctx.effect(() => {
    const unregister = ctx.speechToText.register(provider);
    return async () => {
      await unregister();
      provider.dispose();
    };
  }, 'voice-autoenhance: Qwen3-ASR local provider');
}

export { PROVIDER_ID as QWEN3_PROVIDER_ID, MODEL_DIRECTORY as QWEN3_MODEL_DIRECTORY };
