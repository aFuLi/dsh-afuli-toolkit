/**
 * Build the toolkit client with the vendored Quick Ask client embedded.
 *
 * The main voice/shortcut client is checked in as client.js. This script
 * refreshes only the generated Quick Ask section from quick-ask/src/* so the
 * former dsh-quick-ask-fixed package is no longer a separate runtime plugin.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const clientPath = join(root, "client.js");
const quickAskClientPath = join(root, "quick-ask", "src", "client.js");
const quickAskCssPath = join(root, "quick-ask", "src", "style.css");

const START = "    // >>> BEGIN dsh-quick-ask-fixed embedded (generated from quick-ask/src; do not edit this block) >>>\n";
const END = "    // <<< END dsh-quick-ask-fixed embedded <<<\n";
const OLD_APPLY = [
  "    function apply(ctx) {",
  "      voicePlugin.apply(ctx);",
  "      quickKeysPlugin.apply(ctx);",
  "    }",
].join("\n");
const NEW_APPLY = [
  "    function apply(ctx) {",
  "      voicePlugin.apply(ctx);",
  "      quickKeysPlugin.apply(ctx);",
  "      // The former standalone Quick Ask bundle is now part of this plugin.",
  "      return quickAskPlugin.apply(ctx);",
  "    }",
  "",
].join("\n");

let toolkit = readFileSync(clientPath, "utf8");
const quickAskClient = readFileSync(quickAskClientPath, "utf8");
const quickAskCss = readFileSync(quickAskCssPath, "utf8");
if (!quickAskClient.includes("function boot()") || !quickAskClient.includes("exports.apply = apply;")) {
  throw new Error("Unexpected Quick Ask client source");
}

const block = [
  START,
  "    const quickAskPlugin = (() => {",
  "      var module = { exports: {} };",
  "      var exports = module.exports;",
  "      Object.defineProperty(exports, Symbol.toStringTag, { value: \"Module\" });",
  "      \"use strict\";",
  `      var SIDECHAT_CSS = ${JSON.stringify(quickAskCss)};`,
  quickAskClient.replace(/\s+$/, ""),
  "      return module.exports;",
  "    })();",
  END,
].join("\n");

const startAt = toolkit.indexOf(START);
const endAt = toolkit.indexOf(END);
if (startAt >= 0 || endAt >= 0) {
  if (startAt < 0 || endAt < 0 || endAt <= startAt) throw new Error("Broken embedded Quick Ask markers");
  toolkit = toolkit.slice(0, startAt) + block + toolkit.slice(endAt + END.length);
} else {
  const applyAt = toolkit.indexOf(OLD_APPLY);
  if (applyAt < 0) throw new Error("Toolkit apply() anchor not found");
  toolkit = toolkit.slice(0, applyAt) + block + NEW_APPLY + toolkit.slice(applyAt + OLD_APPLY.length);
}

writeFileSync(clientPath, toolkit, "utf8");
console.log(
  `[dsh-afuli-toolkit] built client.js (${Buffer.byteLength(toolkit)} bytes; embedded Quick Ask CSS ${Buffer.byteLength(quickAskCss)} bytes)`
);
