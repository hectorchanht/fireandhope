// Shared harness of the browser suites: serves the repo (or points at the live site with --live), opens the game in
// Chromium, and counts results. A suite imports what it needs and ends with `await finish()`.
import { launch, watchErrors } from "./engine.mjs";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const LIVE = process.argv.includes("--live");
let failed = 0, passed = 0, bugs = null;
export function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}
/** A product bug a suite found and does not fix: printed, never fails the run while the bug exists, FAILS once it is right. */
export function knownBug(name, ok, detail = "") {
  bugs ??= 0;
  if (ok) { failed++; console.log("  FAIL " + name + " — fixed: turn this knownBug() into check()"); }
  else { bugs++; console.log("  BUG  " + name + (detail ? " — " + detail : "")); }
}
export const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

export let base;
let server;
if (LIVE) base = "https://fireandhope.dawnstudio.app/";
else {
  const types = { ".html": "text/html", ".js": "text/javascript", ".png": "image/png", ".webmanifest": "application/manifest+json" };
  server = createServer((req, res) => {
    let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT) || !existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { "content-type": types[extname(f)] || "application/octet-stream" }); res.end(readFileSync(f));
  }).listen(0);
  base = `http://127.0.0.1:${server.address().port}/`;
}

/** SAVE / WALLET are the keys of the build before 2027-01-01: a suite seeds them, the game moves them into KEPT. */
export const KEPT = "fireandhope.save", SAVE = "yu-jiang-xin-huo-save-v1", WALLET = "yu-jiang-xin-huo-wallet-v1", DIFF = "yu-jiang-xin-huo-diff", LANG = "yu-jiang-xin-huo-lang";
export { watchErrors };
export const browser = await launch();
export async function ready(page) { await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty); }
/** Opens the game in 繁中 on a phone, with `seed` in localStorage. clock = page time (timers and animation frames) is driven
 *  by the test (page.clock); init = extra script before the game; block = URL answered with 404. */
export async function open(seed = {}, { clock = false, init, block, reducedMotion } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion });
  const kv = { [LANG]: "zh", ...seed };
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, kv);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(), errors = watchErrors(page);
  if (block) await page.route(block, (r) => r.fulfill({ status: 404, body: "" }));
  if (clock) await page.clock.install();
  await page.goto(base, { waitUntil: "load" });
  await ready(page);
  if (clock) await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  return { ctx, page, errors };
}
/** A save of a village past the first-time guide, with `over` on top. */
export function saveOf(over) {
  return JSON.stringify({ v: 1, res: { wood: 0, food: 400, stone: 0, jade: 0 }, jobs: { idle: 3, wood: 0, food: 0, stone: 0, jade: 0 },
    bld: { hut: 0, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 }, gen: 1, genTime: 0, age: 0, legacies: [], pendingPicks: 0,
    ftueDone: true, guideStep: 4, guideDone: true, totalBuilt: 0, lastSeen: Date.now(), starveT: 0, starved: 0, lost: false, ...over });
}

/** What the game has stored: { wallet, calm, lean, winter }. */
export const kept = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).data, KEPT);
export const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));
export const set = (page, over) => page.evaluate((o) => { Object.assign(window.FIREANDHOPE.state(), o); }, over);
export const click = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
export const jobs = (o) => ({ idle: 0, wood: 0, food: 0, stone: 0, jade: 0, ...o }), res = (o) => ({ wood: 0, food: 0, stone: 0, jade: 0, ...o });

/** Last line of a suite: closes everything, prints the counts and exits. */
export async function finish() {
  await browser.close();
  if (server) server.close();
  console.log(`\n${passed} passed, ${failed} failed${bugs === null ? "" : `, ${bugs} known bugs`}`);
  process.exit(failed ? 1 : 0);
}
