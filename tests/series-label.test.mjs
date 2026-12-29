// Fire and Hope 薪火 — JadeFall series label guard. Exit 1 if broken.
// Ruling (Hector 2026-11-30 系列總名定案, commit b71d887): the series name comes FIRST, the game name after,
// in <title>, og:title, twitter:title, manifest name + description, and the README.
// If a check fails, restore the label; do not edit this test without a newer ruling (see .planning/rulings.md).
//
//   node tests/series-label.test.mjs           repo files (no browser)
//   node tests/series-label.test.mjs --live    https://fireandhope.dawnstudio.app/ (README stays repo-side)
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const LABEL = "JadeFall 系列 — 薪火 Fire and Hope";
let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}
const repo = (f) => readFileSync(join(ROOT, f), "utf8");
async function site(path, file) {
  if (!LIVE) return repo(file);
  const r = await fetch("https://fireandhope.dawnstudio.app/" + path, { cache: "no-store" });
  if (!r.ok) throw new Error(`${r.url} -> HTTP ${r.status}`);
  return r.text();
}

const html = (await site("", "index.html")).replace(/<!--[\s\S]*?-->/g, "");
// the document title only: an inline <svg><title> would come later, inside <body>
const title = html.match(/<title>([\s\S]*?)<\/title>/)?.[1].trim();
check("<title> is the series-first label", title === LABEL, String(title));

// every tag with this key must carry the label, so a stale duplicate cannot hide behind a good one
for (const key of ["og:title", "twitter:title"]) {
  const tags = (html.match(/<meta\b[^>]*>/g) || []).filter((t) => new RegExp(`(?:property|name)=["']${key}["']`).test(t));
  const got = tags.map((t) => t.match(/content=(["'])([\s\S]*?)\1/)?.[2]);
  check(`${key} is the series-first label`, got.length > 0 && got.every((v) => v === LABEL), JSON.stringify(got));
}
check("no script overwrites document.title", !/document\.title\s*=(?!=)/.test(html));

const manifest = JSON.parse(await site("manifest.webmanifest", "manifest.webmanifest"));
check("manifest name is the series-first label", manifest.name === LABEL, String(manifest.name));
check("manifest description opens with the series name", /^JadeFall 系列/.test(manifest.description || ""), String(manifest.description));

// conv-678 (2026-12-27): README.md is Traditional Chinese, English moved to README.en.md, both start with a language switcher line
for (const [file, line] of [["README.md", /^\*\*JadeFall 系列/], ["README.en.md", /^\*\*JadeFall series/]]) {
  const readme = repo(file);
  const intro = readme.split("\n").slice(1).find((l) => l.trim() && !/^\*\*\[.*\]\(README/.test(l)) || "";
  check(`${file} opens with the JadeFall series line`, line.test(intro), intro.slice(0, 80));
  check(`${file} states the series-first label`, readme.includes(LABEL));
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
