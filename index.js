import { registerQwen3Provider } from './qwen3-asr-provider.js';

export const name = 'dsh-afuli-toolkit';
export const inject = [];

/**
 * Register the optional local Qwen3-ASR 0.6B provider when the official
 * speech service is present. Missing speech service, model files, or runtime
 * must not prevent the client-side toolkit (shortcuts/UI) from loading.
 */
export function apply(ctx) {
  try {
    if (typeof ctx.inject !== 'function') return;
    ctx.inject(['speechToText'], (scope) => {
      try {
        registerQwen3Provider(scope);
      } catch (error) {
        console.warn('[dsh-afuli-toolkit] Qwen3-ASR provider registration failed:', error);
      }
    });
  } catch (error) {
    console.warn('[dsh-afuli-toolkit] unable to observe speechToText:', error);
  }
}
