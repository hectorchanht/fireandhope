// Fire and Hope 薪火 seam test (iv) — difficulty doctrine (audit 2026-12-07). Exit 1 if broken:
//   the title screen offers a player-chosen difficulty whose top tier (長冬 · 地獄) changes named numbers
//   (generation length, food eaten per villager, farm output) and adds a real loss: no food -> villagers
//   starve -> everyone gone = the flame dies (火熄), the run is lost. Lower tiers never kill anyone.
//   Each tier keeps its own village; the wallet (kindling / skin / starter pack) is ONE copy shared by all.
//
//   node tests/difficulty.test.mjs           local static server on the repo
//   node tests/difficulty.test.mjs --live    https://fireandhope.dawnstudio.app/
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

const browser = await chromium.launch();
async function open(seed) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  if (seed) await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, seed);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty);
  return { ctx, page, errors };
}
const diff = (page) => page.evaluate(() => window.FIREANDHOPE.difficulty());

// --- selector on the title screen, top tier named 地獄, numbers change
{
  const { ctx, page, errors } = await open({ "yu-jiang-xin-huo-lang": "zh" });
  const seg = await page.evaluate(() => [...document.querySelectorAll("#diffSeg button")].map((b) => ({
    id: b.dataset.diff, text: b.textContent.trim(), checked: b.getAttribute("aria-checked"), h: b.getBoundingClientRect().height,
    inTitle: document.getElementById("titleVeil").contains(b) })));
  check("(iv) title screen offers 3 tiers, default 安居 checked", seg.length === 3 && seg.every((b) => b.inTitle && b.h >= 44) && seg[0].checked === "true", JSON.stringify(seg));
  check("(iv) top tier named in the game's voice: 長冬 · 地獄", /長冬/.test(seg[2].text) && /地獄/.test(seg[2].text), seg[2] && seg[2].text);
  const calm = await diff(page);
  check("(iv) 安居 numbers: gen 100s, eat 0.12, farm 100%, no starvation", calm.genS === 100 && calm.eat === 0.12 && calm.food === 1 && calm.starveS === 0, JSON.stringify(calm));

  // same village layout under both tiers -> food rate must drop on 長冬
  const setup = () => window.FIREANDHOPE.state().jobs = { idle: 1, wood: 0, food: 2, stone: 0, jade: 0 };
  await page.evaluate(setup);
  const calmFood = await page.evaluate(() => window.FIREANDHOPE.rates().food);
  await page.click('#diffSeg button[data-diff="winter"]');
  const w = await diff(page);
  check("(iv) 長冬 changes the named numbers: gen 60s, eat 0.20, farm 80%, starve every 12s", w.id === "winter" && w.genS === 60 && w.eat === 0.2 && w.food === 0.8 && w.starveS === 12, JSON.stringify(w));
  await page.evaluate(setup);
  const winterFood = await page.evaluate(() => window.FIREANDHOPE.rates().food);
  check("(iv) 長冬 food rate for the same village is lower (numbers actually used)", winterFood < calmFood - 0.3, `calm ${calmFood.toFixed(3)} winter ${winterFood.toFixed(3)}`);
  const ui = await page.evaluate(() => ({ note: document.getElementById("diffNote").textContent, eat: document.getElementById("eatNum").textContent,
    checked: document.querySelector('#diffSeg button[aria-checked="true"]').dataset.diff, saved: localStorage.getItem("yu-jiang-xin-huo-diff") }));
  check("(iv) the title prints the tier's numbers + the loss rule; choice remembered", /60s/.test(ui.note) && /火熄/.test(ui.note) && ui.eat === "−0.20/s" && ui.checked === "winter" && ui.saved === "winter", JSON.stringify(ui));
  // design-lint T7 (conv-427): the rule prose sits in a closed <details>, only the stat line + a short warning summary stand on the surface
  const t7 = await page.evaluate(() => { const d = document.getElementById("diffRule"), sum = document.getElementById("diffRuleSum");
    return { tag: d && d.tagName, open: d && d.open, sum: sum && sum.textContent, sumVis: !!(sum && sum.getClientRects().length), inside: !!(d && d.contains(document.querySelector("#diffNote .lossline"))), stats: document.getElementById("diffStats").textContent }; });
  check("T7: 長冬 loss rule lives in a closed <details>; the summary still warns (⚠) on the surface; stat line stays visible",
    t7.tag === "DETAILS" && t7.open === false && t7.inside && t7.sumVis && /⚠/.test(t7.sum) && /60s/.test(t7.stats) && !/火熄/.test(t7.stats), JSON.stringify(t7));
  check("no page errors (selector)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- real loss on 長冬; lower tiers never kill; wallet shared; calm village untouched
{
  const legacy = JSON.stringify({ v: 1, res: { wood: 500, food: 400, stone: 9, jade: 0 }, jobs: { idle: 2, wood: 3, food: 3, stone: 0, jade: 0 },
    bld: { hut: 2, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 }, gen: 4, genTime: 10, age: 0, legacies: [], pendingPicks: 0,
    kindling: 77, skinsOwned: [], equippedSkin: "", starterPackOwned: false, ftueDone: true, guideStep: 4, guideDone: true, totalBuilt: 2, lastSeen: Date.now() });
  const { ctx, page, errors } = await open({ "yu-jiang-xin-huo-lang": "zh", "yu-jiang-xin-huo-save-v1": legacy });
  const k0 = await page.evaluate(() => ({ k: window.FIREANDHOPE.state().kindling, gen: window.FIREANDHOPE.state().gen }));
  check("old save loads into 安居 with its wallet (kindling 77) — no migration loss", k0.k === 77 && k0.gen === 4, JSON.stringify(k0));

  // calm: food 0 for a long time -> nobody dies
  await page.click("#titleEnter", { force: true });
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.food = 0; S.jobs = { idle: 8, wood: 0, food: 0, stone: 0, jade: 0 }; S.starveT = 999; });
  await page.waitForTimeout(800);
  const calmPop = await page.evaluate(() => { const j = window.FIREANDHOPE.state().jobs; return j.idle + j.wood + j.food + j.stone + j.jade; });
  check("(iv) 安居: out of food never kills anyone", calmPop === 8, String(calmPop));
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.food = 400; S.jobs = { idle: 2, wood: 3, food: 3, stone: 0, jade: 0 }; });

  // to 長冬 (fresh winter village, same wallet)
  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("winter"));
  const w0 = await page.evaluate(() => ({ k: window.FIREANDHOPE.state().kindling, gen: window.FIREANDHOPE.state().gen }));
  check("長冬 is its own village (gen 1) but the wallet is the same one (kindling 77)", w0.gen === 1 && w0.k === 77, JSON.stringify(w0));

  // starving: dilemma names the countdown, then a villager dies
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.food = 0; S.jobs = { idle: 1, wood: 1, food: 0, stone: 0, jade: 0 }; S.starveT = 0; });
  await page.waitForTimeout(600);
  const dil = await page.evaluate(() => ({ hidden: document.getElementById("dilemmaBar").hidden, txt: document.getElementById("dilTxt").getAttribute("aria-label"), face: document.getElementById("dilTxt").textContent }));
  check("(iv) 長冬 starving: status strip warns with a countdown (off the scene)", !dil.hidden && /餓死/.test(dil.txt) && /\d+ 秒/.test(dil.txt) && /\d+s/.test(dil.face), JSON.stringify(dil));
  await page.evaluate(() => { window.FIREANDHOPE.state().starveT = 11.95; });
  await page.waitForTimeout(600);
  const after1 = await page.evaluate(() => ({ j: window.FIREANDHOPE.state().jobs, starved: window.FIREANDHOPE.state().starved }));
  check("(iv) 長冬: 12s without food starves one villager (idle first)", after1.j.idle === 0 && after1.j.wood === 1 && after1.starved === 1, JSON.stringify(after1));
  await page.evaluate(() => { window.FIREANDHOPE.state().starveT = 11.95; });
  await page.waitForTimeout(700);
  const lost = await page.evaluate(() => ({ lost: window.FIREANDHOPE.state().lost, veil: document.getElementById("loseVeil").classList.contains("on"),
    txt: document.getElementById("loseD").textContent, locked: window.FIREANDHOPE.lock() ? window.FIREANDHOPE.lock().locked() : null,
    slot: JSON.parse(localStorage.getItem("yu-jiang-xin-huo-save-v1-winter") || "{}").lost }));
  check("(iv) 長冬: last villager starves -> 火熄 = real loss (veil, saved, lock released)", lost.lost && lost.veil && lost.slot === true && lost.locked === false && /2 人餓死/.test(lost.txt), JSON.stringify(lost));
  const frozen = await page.evaluate(async () => { const g = window.FIREANDHOPE.state().genTime; await new Promise((r) => setTimeout(r, 600)); return window.FIREANDHOPE.state().genTime === g; });
  check("(iv) a lost village stops (no generations tick on)", frozen);

  // reload: the loss stands
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty);
  const re = await page.evaluate(() => ({ id: window.FIREANDHOPE.difficulty().id, veil: document.getElementById("loseVeil").classList.contains("on") }));
  check("(iv) reload keeps the loss (no save-scumming by refresh)", re.id === "winter" && re.veil, JSON.stringify(re));
  await page.click("#titleEnter", { force: true });
  const lockAfterEnter = await page.evaluate(() => window.FIREANDHOPE.lock() && window.FIREANDHOPE.lock().locked());
  check("entering on a lost village does not lock the loss screen", lockAfterEnter === false);

  // rekindle: fresh winter run, round start locks
  await page.click("#loseRetry");
  await page.waitForTimeout(200);
  const r = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); return { lost: S.lost, gen: S.gen, pop: S.jobs.idle, k: S.kindling, veil: document.getElementById("loseVeil").classList.contains("on"), locked: window.FIREANDHOPE.lock().locked() }; });
  check("再燃長冬: a fresh winter village, wallet kept, round start locks", !r.lost && r.gen === 1 && r.pop === 3 && r.k === 77 && !r.veil && r.locked, JSON.stringify(r));

  // back to 安居: the old village is exactly where it was
  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("calm"));
  const c = await page.evaluate(() => { const S = window.FIREANDHOPE.state(); return { gen: S.gen, hut: S.bld.hut, k: S.kindling, lost: S.lost }; });
  check("安居 village untouched by the winter loss (gen 4, huts 2, kindling 77)", c.gen === 4 && c.hut === 2 && c.k === 77 && !c.lost, JSON.stringify(c));
  const store = await page.evaluate(() => ({ calmHasWallet: "kindling" in JSON.parse(localStorage.getItem("yu-jiang-xin-huo-save-v1")), wallet: JSON.parse(localStorage.getItem("yu-jiang-xin-huo-wallet-v1")) }));
  check("one owner for the wallet: village saves carry no wallet copy", !store.calmHasWallet && store.wallet && store.wallet.kindling === 77, JSON.stringify(store));
  check("no page errors (loss flow)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
