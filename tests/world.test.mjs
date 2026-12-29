// Fire and Hope 薪火 — the drawn village, ceremonies, sound, the pack buttons and two tabs (coverage burn 2026-12-28, second pass).
// Exit 1 if broken. Covers the paths the other suites do not:
//   - drawScene: flame size per tier, hunger look, crowd limit, huts, the skin, the floating yield, wood carried to the fire
//   - ceremonies left to play by themselves, left early, and under reduced motion
//   - Web Audio missing / suspended
//   - the starter pack bought and worn through its real buttons; tester mode relabels the buy button and gives it back
//   - the same save open in two tabs
//
// knownBug() = a product bug this suite found and does not fix. It is printed, never fails the run while the bug
// exists, and FAILS once the behaviour is right, so the marker must then be turned into a plain check().
//
//   node tests/world.test.mjs           local static server on the repo
//   node tests/world.test.mjs --live    https://fireandhope.dawnstudio.app/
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
// clock: true = page time (timers and animation frames) is driven by the test (page.clock); init = extra script before the game
async function open(seed = {}, { clock = false, init, reducedMotion } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, reducedMotion });
  const kv = { [LANG]: "zh", ...seed };
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, kv);
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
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
const jobs = (o) => ({ idle: 0, wood: 0, food: 0, stone: 0, jade: 0, ...o }), res = (o) => ({ wood: 0, food: 0, stone: 0, jade: 0, ...o });

const scene = (page) => page.evaluate(() => window.__fhScene());

// records what one drawn frame puts on the canvas
const RECORD = () => {
  window.__rec = null;
  const P = CanvasRenderingContext2D.prototype, rect = P.fillRect, text = P.fillText;
  P.fillRect = function (x, y, w, h) { if (window.__rec) window.__rec.push({ c: this.fillStyle, w, h }); return rect.apply(this, arguments); };
  P.fillText = function (t) { if (window.__rec) window.__rec.push({ t: String(t) }); return text.apply(this, arguments); };
};
async function frame(page, ms = 20) {
  await page.evaluate(() => { window.__rec = []; });
  await page.clock.runFor(ms);
  return page.evaluate(() => { const r = window.__rec; window.__rec = null; return r; });
}
// exactly one draw, for counting things
const drawOnce = (page) => page.evaluate(() => { window.__rec = []; drawScene(performance.now()); const r = window.__rec; window.__rec = null; return r; });
const flameW = (rec, colour) => Math.max(0, ...rec.filter((r) => r.c === colour && r.w > 20).map((r) => r.w));
// counts sounds: every oscillator the page starts, and every context it makes
const AUDIO = () => {
  const log = (window.__audio = { contexts: 0, resumed: 0, started: 0, stopped: 0 });
  window.AudioContext = window.webkitAudioContext = class {
    constructor() { log.contexts++; this.state = "suspended"; this.currentTime = 0; this.destination = {}; }
    resume() { log.resumed++; this.state = "running"; return Promise.resolve(); }
    createOscillator() { return { frequency: {}, connect() {}, start() { log.started++; }, stop() { log.stopped++; } }; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  };
};

// --- the drawn village
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ idle: 1 }), res: res({ food: 900 }) }) }, { clock: true, init: RECORD });
  const steps = [[0, 1, 1, 1], [0, 3, 2, 1], [0, 4, 3, 2], [1, 4, 5, 2], [2, 2, 6, 3], [3, 4, 9, 3], [3, 6, 10, 4]]; // age, gen, level, tier
  const widths = { 1: 30, 2: 42, 3: 56, 4: 72 }, wrong = [];
  for (const [age, gen, lv, tier] of steps) {
    await set(page, { age, gen });
    const w = flameW(await frame(page), "#d95d1e"), s = await scene(page);
    if (s.flameLv !== lv || s.tier !== tier || w !== widths[tier]) wrong.push({ age, gen, lv: s.flameLv, tier: s.tier, w });
  }
  check("the drawn flame grows at levels 3, 6 and 10", wrong.length === 0, JSON.stringify(wrong));

  await set(page, { age: 0, gen: 1, res: res({}) });
  const hungry = await frame(page), hs = await scene(page);
  check("hunger: the fire turns grey and the village slows to 60%", flameW(hungry, "#7d6a58") === 30 && flameW(hungry, "#d95d1e") === 0 && hs.hungry && hs.speedFactor === 0.6, JSON.stringify(hs));
  await set(page, { res: res({ food: 900 }) });
  const fed = await frame(page), fs = await scene(page);
  check("food again: colour and speed come back", flameW(fed, "#d95d1e") === 30 && !fs.hungry && fs.speedFactor === 1, JSON.stringify(fs));

  await set(page, { jobs: jobs({ idle: 1, wood: 9, food: 2 }) });
  await frame(page);
  const some = (await scene(page)).stations;
  await set(page, { jobs: jobs({ idle: 9, wood: 9, food: 9, stone: 9, jade: 9 }) });
  await frame(page);
  const many = (await scene(page)).walkers.length;
  await set(page, { jobs: jobs({ idle: 1 }) });
  await frame(page);
  const one = (await scene(page)).walkers.length;
  check("people drawn: at most 5 per job and 14 in all, and they leave when the village shrinks",
    some.idle === 1 && some.wood === 5 && some.food === 2 && many === 14 && one === 1, JSON.stringify({ some, many, one }));

  const huts = [];
  for (const hut of [0, 3, 20]) {
    await set(page, { bld: { hut, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 } });
    huts.push((await drawOnce(page)).filter((r) => r.c === "#6d5230").length);
  }
  check("huts drawn = huts built, up to 8", JSON.stringify(huts) === "[0,3,8]", JSON.stringify(huts));
  check("no page errors (scene)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- people at work
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ idle: 1, wood: 2 }), res: res({ food: 900 }) }) }, { clock: true, init: RECORD });
  const want = await page.evaluate(() => "+" + (window.FIREANDHOPE.rates().wood * 2.4).toFixed(1));
  const said = [...new Set((await frame(page, 5000)).filter((r) => r.t && r.t[0] === "+").map((r) => r.t))];
  check("the number floating off the fire is the real rate over 2.4 s", said.length === 1 && said[0] === want, JSON.stringify({ said, want }));

  const earlier = (await scene(page)).fuelRuns; let s, t = 0;   // wood may already have arrived above; wait for a new load
  do { await set(page, { genTime: 0 }); await page.clock.runFor(400); s = await scene(page); } while (s.fuelRuns === earlier && ++t < 225);   // steps shorter than the 0.9 s flare
  check("a woodcutter walks to the trees, cuts, and carries wood to the fire, which flares", s.fuelRuns > earlier && s.flare, JSON.stringify({ t, s }));

  await set(page, { jobs: jobs({ idle: 1, wood: 0 }) });
  await page.clock.runFor(500);
  await click(page, '[data-job="food"][data-d="1"]');
  await page.clock.runFor(100);
  const sent = await scene(page);
  let arrived = false;
  for (let i = 0; i < 60 && !arrived; i++) { await page.clock.runFor(500); arrived = await page.evaluate(() => WALK[0].mode === "work" && WALK[0].x >= JOB_ZONE.food[0] - 3 && WALK[0].x <= JOB_ZONE.food[1] + 3); }
  check("a villager sent to the field sets off at once and works there", sent.lastAssign.job === "food" && sent.walkers[0].job === "food" && sent.walkers[0].mode === "walk" && arrived, JSON.stringify({ sent, arrived }));

  await page.evaluate(() => window.FIREANDHOPE.generationTurn());
  const during = (await scene(page)).gather;
  await page.clock.runFor(2000);
  check("a generation turn gathers the village round the fire for a moment only", during && !(await scene(page)).gather);
  check("no page errors (people)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) });
  const fit = () => page.evaluate(() => { const c = document.getElementById("cv"), b = document.getElementById("sceneBox").getBoundingClientRect(); return { w: c.width, h: c.height, want: Math.max(300, Math.round(720 * b.height / b.width)) }; });
  const seen = [];
  for (const size of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 844, height: 600 }]) {
    await page.setViewportSize(size); await page.waitForTimeout(300); seen.push(await fit());
  }
  check("the canvas keeps the shape of its box when the screen changes (no stretched picture)", seen.every((x) => x.w === 720 && x.h === x.want) && new Set(seen.map((x) => x.h)).size > 1, JSON.stringify(seen));
  check("no page errors (resize)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- ceremonies
const cer = (page) => page.evaluate(() => ({
  on: document.getElementById("cerVeil").classList.contains("on"), shown: document.querySelectorAll("#cerList .cerItem.show").length,
  vals: [...document.querySelectorAll("#cerList .cval")].map((e) => e.textContent), big: [...document.querySelectorAll("#cerList .cerItem")].map((e) => e.classList.contains("big")),
  done: document.getElementById("cerDone").style.display !== "none", skip: document.getElementById("cerSkip").style.display !== "none" }));
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ gen: 4, legacies: ["wood"] }) }, { clock: true, init: AUDIO });
  await click(page, "#titleEnter");
  const legacy = await page.evaluate(() => Math.round(LEGACIES.find((l) => l.id === "wood").mult.wood * 100) + "%");
  await page.evaluate(() => { window.FIREANDHOPE.generationTurn(); window.FIREANDHOPE.openInbox(); });
  const start = await cer(page);
  await page.clock.runFor(500);
  const first = await cer(page);
  await page.clock.runFor(480 * 3 + 800);
  const end = await cer(page);
  check("a ceremony reveals one line at a time, and only offers 完成 at the end",
    start.on && start.shown === 0 && first.shown === 1 && !first.done && first.skip && end.shown === 4 && end.done && !end.skip, JSON.stringify({ start, first, end }));
  check("it counts up to the real numbers: generation 5, flame 3, the legacy, 1 pick; the pick comes last and biggest",
    JSON.stringify(end.vals) === JSON.stringify(["5", "3", legacy, "1"]) && JSON.stringify(end.big) === "[false,false,false,true]", JSON.stringify({ end, legacy }));
  check("no page errors (ceremony)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ gen: 4 }) }, { clock: true, init: AUDIO });
  await click(page, "#titleEnter");
  await page.clock.runFor(1000);
  await page.evaluate(() => { window.FIREANDHOPE.generationTurn(); window.FIREANDHOPE.openInbox(); });
  await page.clock.runFor(500);
  await page.evaluate(() => closeCeremony());
  const before = await page.evaluate(() => window.__audio.started);
  await page.clock.runFor(3000);
  const c = await cer(page), after = await page.evaluate(() => window.__audio.started);
  check("leaving a ceremony halfway stops its remaining lines and sounds", !c.on && c.shown === 1 && after === before, JSON.stringify({ c, before, after }));
  check("no page errors (left early)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ bld: { hut: 2, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 } }) }, { clock: true, reducedMotion: "reduce" });
  await click(page, "#titleEnter");
  await page.evaluate(() => { checkAges(); window.FIREANDHOPE.openInbox(); });
  await page.clock.runFor(200);
  const c = await cer(page), want = await page.evaluate(() => [String(window.FIREANDHOPE.state().age), Math.round(ageMult() * 100) / 100 + "×", Math.round(AGES[1].bonus * 100) + "%"]);
  check("reduced motion: the ceremony is complete within 0.2 s", c.on && c.done && c.shown === 3, JSON.stringify(c));
  check("a new age announces its number, the total bonus and its own bonus as the game counts them", want[0] === "1" && JSON.stringify(c.vals) === JSON.stringify(want), JSON.stringify({ got: c.vals, want }));
  check("no page errors (reduced motion)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- sound
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) }, { init: AUDIO });
  const quiet = await page.evaluate(() => window.__audio.contexts);
  await click(page, "#titleEnter");
  for (const d of [1, 1, -1]) await click(page, `[data-job="wood"][data-d="${d}"]`);
  const a = await page.evaluate(() => window.__audio);
  check("sound: none before a tap, then one shared context, woken up, and every note ends", quiet === 0 && a.contexts === 1 && a.resumed === 1 && a.started >= 4 && a.stopped === a.started, JSON.stringify({ quiet, a }));
  check("no page errors (sound)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ res: res({ wood: 100, food: 400 }) }) }, { init: () => { window.AudioContext = undefined; window.webkitAudioContext = undefined; } });
  await click(page, "#titleEnter");
  await click(page, '[data-job="wood"][data-d="1"]');
  await click(page, '[data-bld="hut"]');
  const s = await state(page);
  check("a browser without Web Audio still plays", s.jobs.wood === 1 && s.bld.hut === 1 && errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- the starter pack through its buttons
const label = (page) => page.evaluate(() => document.getElementById("btnBuyStarter").textContent);
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ idle: 3 }) }) }, { clock: true, init: RECORD });
  const price = await label(page);
  await page.evaluate(() => { document.getElementById("dawnRedeemInput").value = "DAWN222"; document.getElementById("dawnRedeemBtn").click(); });
  await page.clock.runFor(1500);
  const tester = await label(page);
  await click(page, '[data-lang="en"]');
  await page.clock.runFor(1500);
  const testerEn = await label(page);
  await click(page, "#dawnRedeemClear");
  await page.clock.runFor(1500);
  const back = await label(page), wantEn = await page.evaluate(() => I18N.en.starterBuy);
  check("tester mode relabels the buy button, follows the language, and gives the price back when cleared",
    tester === "測試購買" && testerEn === "Test purchase" && back === wantEn && price !== tester, JSON.stringify({ price, tester, testerEn, back, wantEn }));

  const s0 = await state(page);
  await click(page, "#btnBuyStarter"); await click(page, "#btnBuyStarter");
  const s1 = await state(page);
  const ui = await page.evaluate(() => ({ card: document.getElementById("starterCard").style.display, equip: document.getElementById("btnEquipSkin").hidden, bal: document.getElementById("invKindBal").textContent }));
  check("the buy button pays out once: +200 薪火, +50 wood, +30 stone, the skin; the offer goes away",
    s0.kindling === 0 && s1.kindling === 200 && s1.res.wood === s0.res.wood + 50 && s1.res.stone === s0.res.stone + 30 && s1.skinsOwned.length === 1 && ui.card === "none" && !ui.equip && ui.bal === "200", JSON.stringify({ kindling: s1.kindling, res: s1.res, skins: s1.skinsOwned, ui }));

  const bands = async () => (await drawOnce(page)).filter((r) => r.c === "#e8b33c" && r.w === 11 && r.h === 3).length;
  const off = await bands(); await click(page, "#btnEquipSkin");
  const on = await bands(); await click(page, "#btnEquipSkin");
  const off2 = await bands();
  check("the skin is really drawn: a gold band on all 3 villagers when worn, none when not", off === 0 && on === 3 && off2 === 0, JSON.stringify({ off, on, off2 }));
  check("no page errors (starter pack)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- the same save in two tabs: B is left open while the player plays in A, then A is closed
{
  const { ctx, page: a, errors } = await open({ [SAVE]: saveOf({ res: res({ wood: 100, food: 400 }) }) });
  const b = await ctx.newPage(); b.on("pageerror", (e) => errors.push(String(e)));
  await b.goto(base, { waitUntil: "load" }); await b.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty);
  await click(a, '[data-bld="hut"]'); await click(a, "#btnBuyStarter");
  const stored = () => b.evaluate(([s, w]) => ({ hut: JSON.parse(localStorage.getItem(s)).bld.hut, pack: JSON.parse(localStorage.getItem(w)).starterPackOwned, kindling: JSON.parse(localStorage.getItem(w)).kindling }), [SAVE, WALLET]);
  const saved = await stored();
  await a.close();
  await b.waitForTimeout(5600);
  const later = await stored();
  check("two tabs: what is done in one tab is saved at once", saved.hut === 1 && saved.pack === true && saved.kindling === 200, JSON.stringify(saved));
  knownBug("two tabs: a tab left open does not erase the pack bought in the other", later.pack === true && later.kindling === 200, JSON.stringify(later));
  knownBug("two tabs: a tab left open does not undo what was built in the other", later.hut === 1, JSON.stringify(later));
  check("no page errors (two tabs)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bugs`);
process.exit(failed ? 1 : 0);
