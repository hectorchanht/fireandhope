// Fire and Hope 薪火 — economy / save / offline coverage (coverage burn 2026-12-14). Exit 1 if broken.
// Covers the paths the seam tests (focus-lock, difficulty) do not:
//   - job assignment, build (cost, growth, can't-afford), recruit (cost, pop cap)
//   - computeRates: hunger halves production, legacy + age multipliers are applied ("印出 = 計出")
//   - offline progress: rate × 50%, capped at 8h, resource caps, offline generations (per-tier gen length)
//   - save robustness: corrupt JSON / unknown version -> fresh village, no page error
//   - 歉收 (middle tier) numbers + never kills; 長冬 starvation with no idle takes from the biggest job
//   - wallet: starter pack is once-only and follows the player across tiers; skin equip toggles
//   - DAWN222 tester redeem code (wrong code rejected, right code case/space-insensitive)
//
//   node tests/economy.test.mjs           local static server on the repo
//   node tests/economy.test.mjs --live    https://fireandhope.dawnstudio.app/
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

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

const SAVE = "yu-jiang-xin-huo-save-v1";
const browser = await chromium.launch();
async function open(seed = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const kv = { "yu-jiang-xin-huo-lang": "zh", ...seed };
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, kv);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty);
  return { ctx, page, errors };
}
function saveOf(over) {
  return JSON.stringify({ v: 1, res: { wood: 0, food: 400, stone: 0, jade: 0 }, jobs: { idle: 3, wood: 0, food: 0, stone: 0, jade: 0 },
    bld: { hut: 0, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 }, gen: 1, genTime: 0, age: 0, legacies: [], pendingPicks: 0,
    ftueDone: true, guideStep: 4, guideDone: true, totalBuilt: 0, lastSeen: Date.now(), starveT: 0, starved: 0, lost: false, ...over });
}

// --- jobs, build, recruit, rates
{
  const { ctx, page, errors } = await open();
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));

  await page.evaluate(() => document.querySelector('[data-job="wood"][data-d="1"]').click());
  let s = await st();
  check("+ on 伐木 moves one villager from idle to wood", s.jobs.idle === 2 && s.jobs.wood === 1, JSON.stringify(s.jobs));
  await page.evaluate(() => { document.querySelector('[data-job="idle"][data-d="1"]').click(); document.querySelector('[data-job="idle"][data-d="-1"]').click(); });
  s = await st();
  check("± on 閒坐 is a no-op (population is not created or destroyed)", s.jobs.idle === 2 && s.jobs.wood === 1, JSON.stringify(s.jobs));
  await page.evaluate(() => document.querySelector('[data-job="wood"][data-d="-1"]').click());
  s = await st();
  check("− on 伐木 sends the villager back to idle", s.jobs.idle === 3 && s.jobs.wood === 0, JSON.stringify(s.jobs));
  const jadeLocked = await page.evaluate(() => document.querySelector('[data-job="jade"][data-d="1"]').disabled);
  check("拾玉 job locked until a 玉工坊 exists", jadeLocked === true);

  // build: cost 20 wood, grows ×1.55, can't build when short
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.wood = 100; document.querySelector('[data-bld="hut"]').click(); });
  s = await st();
  check("build 草棚: pays 20 wood, hut 1, totalBuilt 1", s.bld.hut === 1 && s.totalBuilt === 1 && s.res.wood > 79.9 && s.res.wood < 81, JSON.stringify({ bld: s.bld, wood: s.res.wood }));
  const btxt = await page.evaluate(() => document.querySelector('[data-bld="hut"]').closest(".bcard").textContent);
  check("second 草棚 priced at ceil(20×1.55)=31 on the card", /31/.test(btxt), btxt.slice(0, 120));
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.wood = 10; S.jobs = { idle: 3, wood: 0, food: 0, stone: 0, jade: 0 }; document.querySelector('[data-bld="hut"]').click(); });
  s = await st();
  check("can't afford -> nothing built, nothing paid", s.bld.hut === 1 && s.res.wood >= 10 && s.res.wood < 10.5, JSON.stringify({ hut: s.bld.hut, wood: s.res.wood }));

  // second hut on gen 1 -> age 1 (結繩紀) -> +10% to every rate
  const before = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.jobs = { idle: 2, wood: 1, food: 0, stone: 0, jade: 0 }; S.res.food = 400; return window.FIREANDHOPE.rates().wood; });
  // a tick may have drawn the button disabled while wood was 10: wait for the tick that enables it, then tap
  await page.evaluate(() => { window.FIREANDHOPE.state().res.wood = 100; });
  await page.waitForFunction(() => !document.querySelector('[data-bld="hut"]').disabled);
  await page.evaluate(() => { window.FIREANDHOPE.state().res.wood = 100; document.querySelector('[data-bld="hut"]').click(); });
  s = await st();
  const after = await page.evaluate(() => window.FIREANDHOPE.rates().wood);
  check("2 huts on gen 1 reaches 結繩紀 (age 1)", s.age === 1 && s.bld.hut === 2, JSON.stringify({ age: s.age, hut: s.bld.hut }));
  check("age 1 bonus applied to rates (wood 0.8 -> 0.88)", near(before, 0.8) && near(after, 0.88), `${before} -> ${after}`);

  // legacies multiply: 木傳 +25%, 薪傳 +8% all
  const leg = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.legacies = ["wood", "all"]; const r = window.FIREANDHOPE.rates().wood; S.legacies = []; return r; });
  check("legacies 木傳 + 薪傳 stack multiplicatively (0.8×1.1×1.25×1.08)", near(leg, 0.8 * 1.1 * 1.25 * 1.08), String(leg));

  // hunger halves production, consumption printed
  const hung = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.age = 0; S.jobs = { idle: 0, wood: 2, food: 2, stone: 0, jade: 0 }; S.res.food = 0; const r = window.FIREANDHOPE.rates(); S.res.food = 400; const f = window.FIREANDHOPE.rates(); return { r, f }; });
  check("food 0 -> hungry: production ×0.5 (wood 1.6 -> 0.8)", hung.r.hungry && near(hung.r.wood, 0.8) && near(hung.f.wood, 1.6), JSON.stringify(hung));
  check("food rate = farm output − 0.12 per villager (fed 2×0.65−0.48, hungry ×0.5)", near(hung.f.food, 1.3 - 0.48) && near(hung.r.food, 0.65 - 0.48), JSON.stringify({ fed: hung.f.food, hungry: hung.r.food }));

  // recruit: 30 food at pop 3, ×1.35 per extra head, capped by huts
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.jobs = { idle: 3, wood: 0, food: 0, stone: 0, jade: 0 }; S.bld.hut = 0; S.res.food = 100; document.getElementById("recruitBtn").click(); });
  s = await st();
  check("recruit at pop 3 costs 30 food, +1 idle", s.jobs.idle === 4 && s.res.food <= 70.5 && s.res.food > 69, JSON.stringify({ idle: s.jobs.idle, food: s.res.food }));
  const rc = await page.evaluate(() => document.getElementById("recruitBtn").textContent);
  check("next recruit priced ceil(30×1.35)=41", /41/.test(rc), rc);
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.jobs.idle = 5; S.res.food = 1000; document.getElementById("recruitBtn").click(); });
  s = await st();
  check("pop cap 5 with no huts: recruit refused", s.jobs.idle === 5 && s.res.food > 990, JSON.stringify({ idle: s.jobs.idle, food: s.res.food }));
  check("no page errors (economy)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- offline progress
{
  const away = 600;
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: { idle: 3, wood: 2, food: 0, stone: 0, jade: 0 }, lastSeen: Date.now() - away * 1000 }) });
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));
  const veil = await page.evaluate(() => ({ on: document.getElementById("offVeil").classList.contains("on"), gen: document.getElementById("offGen").textContent, gains: document.getElementById("offGains").textContent }));
  // a slow host adds seconds to the 600 (0.8 wood each offline, 1.6 live); 100% efficiency would be 960
  check("10 min away: wood = 2×0.8×600×50% = 480 (+ load time)", s.res.wood > 478 && s.res.wood < 520, String(s.res.wood));
  // live ticks after load eat 0.6/s; an offline charge would leave ~40 (600 s × 0.6), so >390 separates them
  check("negative food rate is not charged offline (food stays ~400)", s.res.food > 390 && s.res.food <= 400, String(s.res.food));
  check("offline generations counted: 600s / 100s = 6 turns, 6 picks waiting", s.gen === 7 && s.pendingPicks === 6, JSON.stringify({ gen: s.gen, picks: s.pendingPicks }));
  check("offline report veil shows, names the 6 turns and the gains", veil.on && /6/.test(veil.gen) && (() => { const g = +(/\+(\d+)/.exec(veil.gains) || [])[1]; return g >= 479 && g < 520; })(), JSON.stringify(veil));
  check("no page errors (offline)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: { idle: 3, wood: 1, food: 0, stone: 0, jade: 0 }, lastSeen: Date.now() - 20 * 3600 * 1000 }) });
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));
  const dur = await page.evaluate(() => document.getElementById("offDur").textContent);
  check("20h away: generations capped at 8h (288 turns, not 720)", s.gen === 289 && s.pendingPicks === 288, JSON.stringify({ gen: s.gen, picks: s.pendingPicks }));
  check("offline gains respect the storage cap (wood 1000)", s.res.wood === 1000, String(s.res.wood));
  check("offline report says the 8h cap applied", /cap/.test(dur), dur);
  check("no page errors (offline cap)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ "yu-jiang-xin-huo-diff": "winter",
    [SAVE + "-winter"]: saveOf({ res: { wood: 0, food: 0, stone: 0, jade: 0 }, lastSeen: Date.now() - 600 * 1000 }) });
  const s = await page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));
  check("長冬 offline uses its own 60s generation (600s -> 10 turns)", s.gen === 11 && s.pendingPicks === 10, JSON.stringify({ gen: s.gen, picks: s.pendingPicks }));
  check("長冬 offline with no food kills nobody while away", s.jobs.idle === 3 && !s.lost && (s.starved || 0) === 0, JSON.stringify({ jobs: s.jobs, lost: s.lost }));
  check("no page errors (winter offline)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- save robustness
for (const [label, raw] of [["corrupt JSON", "{not json"], ["unknown version v:2", JSON.stringify({ v: 2, gen: 9 })]]) {
  const { ctx, page, errors } = await open({ [SAVE]: raw });
  const s = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); return { gen: S.gen, idle: S.jobs.idle, wood: S.res.wood, k: S.kindling }; });
  check(`${label} save -> fresh village (gen 1, 3 idle, kindling 0)`, s.gen === 1 && s.idle === 3 && s.k === 0, JSON.stringify(s));
  check(`${label} save -> no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- 歉收 tier, 長冬 starvation without idle, wallet, redeem
{
  const { ctx, page, errors } = await open();
  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("lean"));
  const lean = await page.evaluate(() => window.FIREANDHOPE.difficulty());
  check("歉收 numbers: gen 80s, eat 0.15, farm 90%, no starvation", lean.id === "lean" && lean.genS === 80 && lean.eat === 0.15 && lean.food === 0.9 && lean.starveS === 0, JSON.stringify(lean));
  await page.click("#titleEnter", { force: true });
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.food = 0; S.jobs = { idle: 6, wood: 0, food: 0, stone: 0, jade: 0 }; S.starveT = 999; });
  await page.waitForTimeout(800);
  const leanPop = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); return { pop: Object.values(S.jobs).reduce((a, b) => a + b, 0), lost: S.lost }; });
  check("歉收: out of food never kills anyone", leanPop.pop === 6 && !leanPop.lost, JSON.stringify(leanPop));

  // wallet: starter pack once-only, follows across tiers
  const buy = await page.evaluate(() => { const a = window.buyStarterPack(); const k1 = window.FIREANDHOPE.state().kindling; const b = window.buyStarterPack(); const k2 = window.FIREANDHOPE.state().kindling; return { a, b, k1, k2, skins: window.FIREANDHOPE.state().skinsOwned.length }; });
  check("starter pack: +200 kindling + skin, second buy refused", buy.a === true && buy.b === false && buy.k1 === 200 && buy.k2 === 200 && buy.skins === 1, JSON.stringify(buy));
  const eq = await page.evaluate(() => { window.equipSkin(); const on = window.FIREANDHOPE.state().equippedSkin; window.equipSkin(); return { on, off: window.FIREANDHOPE.state().equippedSkin }; });
  check("equipSkin toggles the owned skin on and off", !!eq.on && eq.off === "", JSON.stringify(eq));
  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("winter"));
  const w = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); return { k: S.kindling, pack: S.starterPackOwned, gen: S.gen }; });
  check("wallet follows to 長冬 (kindling 200, pack owned, fresh village)", w.k === 200 && w.pack === true && w.gen === 1, JSON.stringify(w));
  const again = await page.evaluate(() => window.buyStarterPack());
  check("starter pack can't be bought again on another tier", again === false);

  // 長冬, no idle: the biggest job loses a villager
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.food = 0; S.jobs = { idle: 0, wood: 1, food: 3, stone: 2, jade: 0 }; S.starveT = 11.95; });
  await page.waitForTimeout(600);
  const j = await page.evaluate(() => ({ ...window.FIREANDHOPE.state().jobs }));
  check("長冬 starvation with no idle takes from the biggest job (food 3 -> 2)", j.food === 2 && j.wood === 1 && j.stone === 2, JSON.stringify(j));
  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("calm"));

  // DAWN222 tester redeem
  await page.evaluate(() => document.getElementById("gearBtn").click());
  await page.fill("#dawnRedeemInput", "WRONG1");
  await page.click("#dawnRedeemBtn");
  const bad = await page.evaluate(() => window.dawnTesterUnlocked());
  check("wrong redeem code is rejected", bad === false);
  await page.fill("#dawnRedeemInput", "  dawn222 ");
  await page.click("#dawnRedeemBtn");
  const good = await page.evaluate(() => ({ on: window.dawnTesterUnlocked(), flag: localStorage.getItem("dawn-tester-unlock"), clear: !!document.getElementById("dawnRedeemClear") }));
  check("DAWN222 (any case, padded) unlocks tester mode and offers a clear button", good.on && good.flag === "1" && good.clear, JSON.stringify(good));
  check("no page errors (tiers/wallet/redeem)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
