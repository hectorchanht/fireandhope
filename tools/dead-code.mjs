// Lists likely dead code in index.html: CSS classes, ids and keyframes nothing else mentions, and ids the script
// looks up that no markup or script creates. Read-only; a report, not a gate (always exits 0).
// A hit is a lead: names built at run time ("ri-" + x) or created by a shared Dawn lib (dgc-*, dawn-lock-*, dg) are false hits.
//   node tools/dead-code.mjs
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "index.html"), "utf8");
const STYLE = /<style[^>]*>([\s\S]*?)<\/style>/g;
const css = [...html.matchAll(STYLE)].map((m) => m[1]).join("\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rest = html.replace(STYLE, "");
const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((m) => m[1]).join(" ");
const names = (re, text) => [...new Set([...text.matchAll(re)].map((m) => m[1]))];
const word = (w) => new RegExp(`(?<![\\w-])${w}(?![\\w-])`, "g");
const unused = (list) => list.filter((w) => !word(w).test(rest));

const report = {
  "classes only in CSS": unused(names(/\.([a-zA-Z][\w-]*)/g, selectors)),
  "ids only in CSS": unused(names(/#([a-zA-Z][\w-]*)/g, selectors)),
  "keyframes never used": names(/@keyframes\s+([\w-]+)/g, css).filter((k) => (html.match(word(k)) || []).length < 2),
  "ids looked up but never created": names(/(?:\$|getElementById)\("([\w-]+)"\)/g, rest)
    .filter((i) => !new RegExp(`\\bid\\s*=\\s*\\\\?["']${i}\\\\?["']`).test(rest)),
};
for (const [label, hits] of Object.entries(report)) console.log(`${label}: ${hits.join(" ") || "none"}`);
