// Fire and Hope 薪火 — publish allowlist coverage (coverage burn 2026-12-28). Exit 1 if broken. No browser, no network.
// functions/_middleware.js answers 404 for every path that is not in _routes.json `exclude`. It ships on every push to main,
// so a wrong rule either serves repo-only files or hides a file the game needs.
//
//   node tests/publish.test.mjs
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}
const read = (f) => readFileSync(join(ROOT, f), "utf8");
const routes = JSON.parse(read("_routes.json"));

// Pages bundles the JSON imports; plain Node needs them inlined. Everything else is the shipped source.
const src = read("functions/_middleware.js").replace(/^import (\w+) from '\.\.\/([\w.-]+\.json)';$/gm, (_, name, file) => `const ${name} = ${read(file)};`);
if (/^import /m.test(src)) throw new Error("functions/_middleware.js has an import this test does not inline");
const { isPublic, publish } = await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"));

// --- what must be reachable
const html = read("index.html"), manifest = JSON.parse(read("manifest.webmanifest"));
const local = [...html.replace(/<script[\s\S]*?<\/script>/g, "").matchAll(/(?:href|src)="(\/[^"/][^"]*)"/g)].map((m) => m[1]);
const own = [...html.matchAll(/https:\/\/fireandhope\.dawnstudio\.app(\/[\w./-]*)/g)].map((m) => m[1]);
const needed = [...new Set(["/", "/robots.txt", "/sitemap.xml", manifest.start_url, ...manifest.icons.map((i) => i.src), ...local, ...own])];
check("the page, manifest and share tags name local files (the scan found some)", local.length >= 5 && own.length >= 1, JSON.stringify({ local, own }));
const hidden = needed.filter((p) => !isPublic(p));
check("every file the page, manifest and share tags use is published", hidden.length === 0, hidden.join(" "));
const missing = needed.filter((p) => p !== "/" && !existsSync(join(ROOT, p)));
check("and exists in the repo", missing.length === 0, missing.join(" "));
const dead = routes.exclude.filter((p) => !p.endsWith("*") && p !== "/" && !existsSync(join(ROOT, p)) && !existsSync(join(ROOT, p + ".html")));
check("no allowlist entry points at a file that is gone", dead.length === 0, dead.join(" "));

// --- what must not be
const priv = ["/README.md", "/README.en.md", "/_routes.json", "/dawn-publish.json", "/dawn-design-eval.json", "/functions/_middleware.js", "/.gitignore", "/.git/config",
  "/.github/workflows/dawn-publish.yml", ...readdirSync(join(ROOT, "tests")).filter((f) => f !== "node_modules").map((f) => "/tests/" + f), "/.planning/rulings.md", "/.planning/", "/tests/"];
const served = priv.filter((p) => isPublic(p));
check(`repo-only paths are not published (${priv.length} tried)`, served.length === 0, served.join(" "));
const tricks = ["/README", "/tests/economy.test", "/index.html/../README.md", "//README.md", "/icon-192.png.bak", "/ICON-192.PNG", "/tests/index.html", "/favicon.ico/x"].filter((p) => isPublic(p));
check("near-miss spellings are not published", tricks.length === 0, tricks.join(" "));
const spell = ["/index.html", "/index", "/404.html", "/404/"].filter((p) => !isPublic(p));
check("spellings Pages redirects to a page still pass", spell.length === 0, spell.join(" "));

// --- the handler itself
const ask = async (path, method = "GET") => {
  const asked = [];
  const res = await publish({ request: new Request("https://fireandhope.dawnstudio.app" + path, { method }), next: () => new Response("NEXT"),
    env: { ASSETS: { fetch: async (u) => { asked.push(new URL(u).pathname); return new Response("NOT FOUND PAGE"); } } } });
  return { status: res.status, body: await res.text(), asked, h: res.headers };
};
const pub = await ask("/index.html?x=1"), no = await ask("/README.md?x=/icon-192.png"), head = await ask("/tests/package.json", "HEAD");
check("a public path is passed on; the query is ignored", pub.status === 200 && pub.body === "NEXT" && pub.asked.length === 0, JSON.stringify(pub));
check("a private path gets the site's 404 page and never its own file", no.status === 404 && no.body === "NOT FOUND PAGE" && no.asked.join() === "/404", JSON.stringify(no));
check("the 404 is html and is not cached", /text\/html/.test(no.h.get("content-type")) && no.h.get("cache-control") === "no-store");
check("HEAD on a private path: 404 with no body", head.status === 404 && head.body === "", JSON.stringify(head));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
