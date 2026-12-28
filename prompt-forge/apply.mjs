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
fs.copyFileSync(path.join(here, 'forge-prompt.js'), path.join(lib, 'forge-prompt.js'));
let src = fs.readFileSync(index, 'utf8');
const marker = 'prompt-forge/forge-prompt.js';
if (src.includes(marker)) {
  console.log('Prompt Forge already applied to', pkg);
  process.exit(0);
}
const backup = index + '.forge-original';
if (!fs.existsSync(backup)) fs.copyFileSync(index, backup);
const fail = (msg) => { console.error('Patch target not found:', msg); process.exit(1); };
const replaceOnce = (oldText, newText) => {
  const at = src.indexOf(oldText);
  if (at < 0 || src.indexOf(oldText, at + 1) >= 0) fail(oldText.slice(0, 100));
  src = src.slice(0, at) + newText + src.slice(at + oldText.length);
};
replaceOnce('import Schema from "@deepseek-ai/schemastery";', 'import Schema from "@deepseek-ai/schemastery";\nimport { buildForgeSystemPrompt, normalizeForgeRequest, forgeTemperature } from "./forge-prompt.js"; // prompt-forge/forge-prompt.js');
replaceOnce('      const mode = cfg.mode === "fast" ? "fast" : "full";\n      const route = await resolveRoute', '      const mode = cfg.mode === "fast" ? "fast" : "full";\n      const forgeReq = normalizeForgeRequest(body, "discovery");\n      const forgeMode = forgeReq.forgeMode;\n      const forgeStrategy = forgeReq.strategy === "auto" ? (body.previous ? "continue" : "fresh") : forgeReq.strategy;\n      const route = await resolveRoute');
replaceOnce('      const maxTokens = cfg.autoMaxTokens === false ? cfg.maxTokens : Math.min(32768, Math.max(cfg.maxTokens, Math.ceil(estimateTokens(text) * (mode === "fast" ? 1.5 : 2))));', '      const maxTokens = cfg.autoMaxTokens === false ? cfg.maxTokens : Math.min(32768, Math.max(cfg.maxTokens, Math.ceil(estimateTokens(text) * (forgeMode === "standard" ? 1.8 : forgeStrategy === "rethink" ? 3.4 : 3.0))));');
replaceOnce('      const system = buildSystemPrompt(language, mode, context?.length ? "intent" : "template");', '      const system = buildForgeSystemPrompt(language, forgeMode, forgeStrategy, Boolean(previous));');
replaceOnce('              temperature: cfg.temperature ?? 0.2,', '              temperature: forgeTemperature(forgeMode, forgeStrategy, cfg.temperature),');
fs.writeFileSync(index, src, 'utf8');
console.log('Prompt Forge applied to', pkg);
