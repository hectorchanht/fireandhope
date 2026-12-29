// Fire and Hope 薪火 — resilience coverage (coverage burn 2026-12-28). Exit 1 if broken.
// Covers the paths the other suites do not:
//   - the running clock: a generation turns by itself, storage caps hold, food resets the 長冬 starvation timer
//   - autosave: every 5 s and when the page is hidden; short absences, a clock set back, ages reached while away
//   - a computer that sleeps with the game open
//   - storage blocked, wallet corrupt, shared game chrome missing: the game still plays
//   - 火熄 -> 去安居; 再燃 after a loss; HUD press-and-hold; Escape on the detail sheet; the ritual before a choice
//
// knownBug() = a product bug this suite found and does not fix. It is printed, never fails the run while the bug
// exists, and FAILS once the behaviour is right, so the marker must then be turned into a plain check().
//
//   node tests/resilience.test.mjs           local static server on the repo
//   node tests/resilience.test.mjs --live    https://fireandhope.dawnstudio.app/
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
let failed = 0, passed = 0, bugs = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}
function knownBug(name, ok, detail = "") {
  if (ok) { failed++; console.log("  FAIL " + name + " — fixed: turn this knownBug() into check()"); }
  else { bugs++; console.log("  BUG  " + name + (detail ? " — " + detail : "")); }
}

let base, server;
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

const SAVE = "yu-jiang-xin-huo-save-v1", WALLET = "yu-jiang-xin-huo-wallet-v1", DIFF = "yu-jiang-xin-huo-diff", LANG = "yu-jiang-xin-huo-lang";
const browser = await chromium.launch();
// clock: true = page time is driven by the test (page.clock); init = extra script before the game; block = URL answered with 404
async function open(seed = {}, { clock = false, init, block } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const kv = { [LANG]: "zh", ...seed };
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, kv);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (block) await page.route(block, (r) => r.fulfill({ status: 404, body: "" }));
  if (clock) await page.clock.install();
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty);
  if (clock) await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
  return { ctx, page, errors };
}
function saveOf(over) {
  return JSON.stringify({ v: 1, res: { wood: 0, food: 400, stone: 0, jade: 0 }, jobs: { idle: 3, wood: 0, food: 0, stone: 0, jade: 0 },
    bld: { hut: 0, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 }, gen: 1, genTime: 0, age: 0, legacies: [], pendingPicks: 0,
    ftueDone: true, guideStep: 4, guideDone: true, totalBuilt: 0, lastSeen: Date.now(), starveT: 0, starved: 0, lost: false, ...over });
}

const state = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));
const set = (page, over) => page.evaluate((o) => { Object.assign(window.FIREANDHOPE.state(), o); }, over);
const click = (page, sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const isOn = (page, id) => page.evaluate((id) => document.getElementById(id).classList.contains("on"), id);
const jobs = (o) => ({ idle: 0, wood: 0, food: 0, stone: 0, jade: 0, ...o }), res = (o) => ({ wood: 0, food: 0, stone: 0, jade: 0, ...o });

// --- the running clock
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ wood: 1, food: 2 }), res: res({ wood: 990, food: 400 }) }) }, { clock: true });
  await set(page, { genTime: 97 });
  await page.clock.runFor(2000);
  const a = await state(page);
  await page.clock.runFor(2000);
  const b = await state(page);
  check("a generation turns by itself at 100 s, once, and one pick waits", a.gen === 1 && b.gen === 2 && b.pendingPicks === 1 && b.genTime < 3, JSON.stringify({ a: [a.gen, a.genTime], b: [b.gen, b.genTime, b.pendingPicks] }));
  const f0 = b.res.food, rate = await page.evaluate(() => window.FIREANDHOPE.rates().food);
  await page.clock.runFor(10000);
  const c = await state(page);
  check("10 s of play pays exactly 10 s of the printed rate", Math.abs(c.res.food - f0 - 10 * rate) < 0.3 * rate + 1e-6 && rate > 0, JSON.stringify({ got: c.res.food - f0, want: 10 * rate }));
  await page.clock.runFor(10000);
  const d = await state(page);
  check("storage cap holds while playing (wood stops at 1000)", d.res.wood === 1000, String(d.res.wood));
  await set(page, { bld: { hut: 0, lumber: 0, farm: 0, quarry: 0, store: 1, jadework: 0 } });
  await page.clock.runFor(5000);
  check("a 倉庫 lifts the cap", (await state(page)).res.wood > 1000);
  check("no page errors (clock)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [DIFF]: "winter", [SAVE + "-winter"]: saveOf({ jobs: jobs({ idle: 3 }), res: res({}) }) }, { clock: true });
  await set(page, { starveT: 0, jobs: jobs({ idle: 3 }), res: res({}) });
  await page.clock.runFor(10000);
  const hungry = (await state(page)).starveT;
  await set(page, { res: res({ food: 50 }) });
  await page.clock.runFor(500);
  const fed = (await state(page)).starveT;
  await set(page, { res: res({}) });
  await page.clock.runFor(10000);
  const s = await state(page);
  check("長冬: food resets the starvation timer, so 10 s + 10 s of hunger kills nobody", hungry > 9 && fed === 0 && s.starved === 0 && s.jobs.idle === 3, JSON.stringify({ hungry, fed, starved: s.starved, idle: s.jobs.idle }));
  check("no page errors (starvation timer)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- autosave and time away
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) }, { clock: true });
  const saved = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).res.stone, SAVE);
  await set(page, { res: res({ food: 400, stone: 77 }) });
  await page.clock.runFor(5500);
  check("autosave writes within 5 s with no player action", await saved() === 77, String(await saved()));
  await set(page, { res: res({ food: 400, stone: 88 }) });
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { value: true, configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });
  check("hiding the page saves at once", await saved() === 88, String(await saved()));
  check("no page errors (autosave)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const work = { jobs: jobs({ wood: 2, food: 2 }) };
  const short = await open({ [SAVE]: saveOf({ ...work, lastSeen: Date.now() - 30 * 1000 }) });
  const s = await state(short.page);
  check("30 s away: no offline report, no generation", !await isOn(short.page, "offVeil") && s.gen === 1 && s.res.wood < 10, JSON.stringify({ gen: s.gen, wood: s.res.wood }));
  const back = await open({ [SAVE]: saveOf({ ...work, gen: 4, lastSeen: Date.now() + 86400 * 1000 }) });
  const b = await state(back.page);
  check("clock set back a day: village kept, nothing gained or lost, no report", !await isOn(back.page, "offVeil") && b.gen === 4 && b.res.wood < 10 && b.res.food >= 399, JSON.stringify({ gen: b.gen, res: b.res }));
  const age = await open({ [SAVE]: saveOf({ jobs: jobs({ idle: 4, food: 6 }), res: res({ food: 900 }), age: 1, bld: { hut: 2, lumber: 0, farm: 0, quarry: 0, store: 1, jadework: 0 }, lastSeen: Date.now() - 150 * 1000 }) });
  const g = await state(age.page);
  check("a generation that turns while away can bring the next age", g.gen === 2 && g.age === 2, JSON.stringify({ gen: g.gen, age: g.age }));
  const errors = [...short.errors, ...back.errors, ...age.errors];
  check("no page errors (time away)", errors.length === 0, errors.join(" | "));
  for (const o of [short, back, age]) await o.ctx.close();
}
{
  // The computer sleeps for an hour with the game open: timers fire once on wake. tick() counts at most 2 s of it, and the
  // next autosave moves lastSeen, so a reload does not pay the hour either. Closing the page instead would pay 50 %.
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ wood: 1, food: 2 }) }) }, { clock: true });
  const w0 = (await state(page)).res.wood;
  await page.clock.fastForward(3600 * 1000);
  await page.clock.runFor(6000);
  const s = await state(page), off = await isOn(page, "offVeil");
  const store = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), SAVE);
  knownBug("an hour asleep with the game open is paid like an hour away", s.gen > 1 && s.res.wood - w0 > 100, JSON.stringify({ gen: s.gen, wood: +(s.res.wood - w0).toFixed(1), report: off, savedGen: store.gen }));
  check("no page errors (sleep)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- broken storage, missing shared chrome
{
  const { ctx, page, errors } = await open({}, { init: () => { for (const m of ["getItem", "setItem", "removeItem"]) Storage.prototype[m] = () => { throw new DOMException("blocked", "SecurityError"); }; } });
  await page.click("#titleEnter", { force: true });
  await click(page, '[data-job="wood"][data-d="1"]');
  await page.evaluate(() => { window.FIREANDHOPE.setDifficulty("lean"); window.FIREANDHOPE.setDifficulty("calm"); });
  await page.waitForTimeout(600);
  const s = await state(page);
  check("storage blocked: the village plays and the tiers switch, no page errors", s.gen === 1 && Number.isFinite(s.res.wood) && errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ gen: 5 }), [WALLET]: "{not json" });
  const s = await state(page);
  check("corrupt wallet: the village is kept, the wallet starts empty", s.gen === 5 && s.kindling === 0 && s.starterPackOwned === false && s.skinsOwned.length === 0, JSON.stringify({ gen: s.gen, k: s.kindling }));
  check("no page errors (corrupt wallet)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) }, { block: /dawn-game-chrome\.js/ });
  await page.click("#titleEnter", { force: true });
  const bar = await page.evaluate(() => ({ err: !!document.querySelector("#tabbar .chromeErr"), tabs: [...document.querySelectorAll("#tabbar [data-tab]")].map((b) => b.getAttribute("data-tab")), named: [...document.querySelectorAll("#tabbar [data-tab]")].every((b) => b.getAttribute("aria-label")) }));
  check("shared game chrome missing: red ! plus the four tabs, all named", bar.err && bar.tabs.join() === "home,jobs,build,ages" && bar.named, JSON.stringify(bar));
  await page.click('#tabbar [data-tab="build"]');
  const opened = await page.evaluate(() => document.getElementById("page-build").classList.contains("on") && !document.getElementById("sheet").hidden);
  await page.click('#tabbar [data-tab="home"]');
  check("the fallback tabs open and close the sheet", opened && await page.evaluate(() => document.getElementById("sheet").hidden));
  check("no page errors (chrome missing)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- after a 長冬 loss
{
  const calm = saveOf({ gen: 4 });
  const { ctx, page, errors } = await open({ [DIFF]: "winter", [SAVE]: calm, [SAVE + "-winter"]: saveOf({ jobs: jobs({ idle: 1 }), res: res({ food: 400 }) }) });
  await page.click("#titleEnter", { force: true });
  const die = () => page.evaluate(() => { window.FIREANDHOPE.generationTurn(); Object.assign(window.FIREANDHOPE.state(), { res: { wood: 0, food: 0, stone: 0, jade: 0 }, jobs: { idle: 1, wood: 0, food: 0, stone: 0, jade: 0 }, starveT: 11.9 }); });
  const lost = () => page.waitForFunction(() => document.getElementById("loseVeil").classList.contains("on"), null, { timeout: 8000 });
  await die(); await lost();
  await page.click("#loseRetry");
  const r = await page.evaluate(() => ({ gen: window.FIREANDHOPE.state().gen, picks: window.FIREANDHOPE.state().pendingPicks, inbox: window.FIREANDHOPE.inbox() }));
  check("再燃 starts at generation 1 with no picks", r.gen === 1 && r.picks === 0, JSON.stringify(r));
  knownBug("再燃 starts with an empty inbox (the dead village's ceremony is gone)", r.inbox === 0, JSON.stringify(r));
  await die(); await lost();
  await page.click("#loseCalm");
  const c = await page.evaluate(() => ({ id: window.FIREANDHOPE.difficulty().id, gen: window.FIREANDHOPE.state().gen, lost: window.FIREANDHOPE.state().lost, veil: document.getElementById("loseVeil").classList.contains("on"), locked: window.FIREANDHOPE.lock().locked() }));
  check("去安居 after a loss opens the 安居 village where it was", c.id === "calm" && c.gen === 4 && !c.lost && !c.veil && c.locked, JSON.stringify(c));
  check("no page errors (after a loss)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- HUD peek, detail sheet, ritual
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ pendingPicks: 1, gen: 2 }) });
  await page.click("#titleEnter", { force: true });
  const peek = () => page.evaluate(() => document.getElementById("hud").classList.contains("peek"));
  await page.dispatchEvent("#hud", "pointerdown"); const held = await peek();
  await page.dispatchEvent("body", "pointerup"); const released = await peek();
  await page.focus("#hud"); await page.keyboard.press("Enter"); const key = await peek();
  await page.keyboard.press("Enter"); const key2 = await peek();
  check("HUD detail shows while held and toggles with Enter", held && !released && key && !key2, JSON.stringify({ held, released, key, key2 }));
  await page.evaluate(() => openInfo("jobs")); const infoOn = await isOn(page, "infoVeil");
  await page.keyboard.press("Escape");
  check("Escape closes the detail sheet", infoOn && !await isOn(page, "infoVeil"));
  const see = () => page.evaluate(() => ({ on: document.getElementById("genVeil").classList.contains("on"), ritual: !document.getElementById("pickRitual").hidden, body: getComputedStyle(document.getElementById("pickBody")).visibility }));
  await page.evaluate(() => window.FIREANDHOPE.openInbox());
  const before = await see();
  await click(page, "#pickRitual");
  const after = await see();
  check("first choice opens with the ritual; a tap reveals the choices", before.on && before.ritual && before.body === "hidden" && after.on && !after.ritual && after.body === "visible", JSON.stringify({ before, after }));
  check("no page errors (HUD / detail / ritual)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bugs`);
process.exit(failed ? 1 : 0);
