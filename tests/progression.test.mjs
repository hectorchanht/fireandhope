// Fire and Hope 薪火 — progression coverage (coverage burn 2026-12-21). Exit 1 if broken.
// Covers the paths the other suites do not:
//   - inheritance: inbox -> ceremony -> 2 choices -> the picked legacy is stored, applied and survives a reload
//   - ages: every requirement gates (gen / buildings / pop), the chain cascades, bonuses multiply to the last age
//   - first-time guide 1 -> 2 -> 3 -> 4 -> done, skip, and "old save never sees the guide"
//   - dilemma strip: priority hungry > food-low > pop-full, and where its button leads
//   - save: jobs/buildings/resources/tier survive a reload; bad language / tier values fall back
//   - i18n: every language has every key and the same {placeholders}
//   - a lost 長冬 village stays stopped while away; a village's ceremonies stay with that village
//
// knownBug() = a product bug this suite found and does not fix. It is printed, never fails the run while the bug
// exists, and FAILS once the behaviour is right, so the marker must then be turned into a plain check().
//
//   node tests/progression.test.mjs           local static server on the repo
//   node tests/progression.test.mjs --live    https://fireandhope.dawnstudio.app/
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

const SAVE = "yu-jiang-xin-huo-save-v1", DIFF = "yu-jiang-xin-huo-diff", LANG = "yu-jiang-xin-huo-lang";
const browser = await chromium.launch();
async function ready(page) { await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.difficulty); }
async function open(seed = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const kv = { [LANG]: "zh", ...seed };
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, kv);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await ready(page);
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
const veilOn = (page, id) => page.waitForFunction((id) => document.getElementById(id).classList.contains("on"), id, { timeout: 8000 });

// --- inheritance: generation -> inbox -> ceremony -> pick -> applied -> saved
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: { idle: 0, wood: 1, food: 2, stone: 1, jade: 0 } }) });
  await page.click("#titleEnter", { force: true });
  await page.evaluate(() => { window.FIREANDHOPE.generationTurn(); window.FIREANDHOPE.generationTurn(); });
  const s0 = await state(page);
  check("2 generation turns -> gen 3, 2 picks waiting", s0.gen === 3 && s0.pendingPicks === 2, JSON.stringify({ gen: s0.gen, picks: s0.pendingPicks }));

  await click(page, "#inboxBtn");
  for (let i = 0; i < 2; i++) {
    await veilOn(page, "cerVeil");
    await click(page, "#cerSkip");
    const c = await page.evaluate(() => ({ done: document.getElementById("cerDone").style.display !== "none", vals: [...document.querySelectorAll("#cerList .cval")].map((x) => x.textContent) }));
    check(`ceremony ${i + 1}: skip jumps to the final numbers and offers 完成`, c.done && c.vals.length >= 3 && c.vals.every((v) => v !== "0"), JSON.stringify(c));
    await click(page, "#cerDone");
  }
  await veilOn(page, "genVeil");
  const opts = await page.evaluate(() => [...document.querySelectorAll("#pickList [data-leg]")].map((b) => b.getAttribute("data-leg")));
  check("the choice offers 2 different legacies", opts.length === 2 && opts[0] !== opts[1], JSON.stringify(opts));
  const r0 = await page.evaluate(() => window.FIREANDHOPE.rates());
  await click(page, "#pickList [data-leg]");
  const s1 = await state(page), r1 = await page.evaluate(() => window.FIREANDHOPE.rates());
  check("picking stores that legacy and uses up one pick", s1.legacies.length === 1 && s1.legacies[0] === opts[0] && s1.pendingPicks === 1, JSON.stringify({ leg: s1.legacies, picks: s1.pendingPicks }));
  const EAT = 0.12 * 4, gain = { wood: { all: 1.08, wood: 1.25 }, food: { all: 1.08, food: 1.25 }, stone: { all: 1.08, stone: 1.25 } };
  const expect = (r) => (gain[r][opts[0]] || 1);
  check("the picked legacy changes exactly the rates it names",
    near(r1.wood, r0.wood * expect("wood")) && near(r1.stone, r0.stone * expect("stone")) && near(r1.food + EAT, (r0.food + EAT) * expect("food")), JSON.stringify({ leg: opts[0], r0, r1 }));
  await page.waitForTimeout(100);
  await veilOn(page, "genVeil");
  await click(page, "#pickList [data-leg]");
  const s2 = await state(page);
  check("the second waiting pick follows by itself; inbox is then empty", s2.legacies.length === 2 && s2.pendingPicks === 0 && await page.evaluate(() => window.FIREANDHOPE.inbox() === 0 && document.getElementById("inboxBtn").hidden), JSON.stringify(s2.legacies));
  await page.reload({ waitUntil: "load" }); await ready(page);
  const s3 = await state(page);
  check("legacies and generation survive a reload", JSON.stringify(s3.legacies) === JSON.stringify(s2.legacies) && s3.gen === 3 && s3.pendingPicks === 0, JSON.stringify({ leg: s3.legacies, gen: s3.gen }));
  check("no page errors (inheritance)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- ages: each requirement gates, then the chain cascades
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ res: { wood: 0, food: 900, stone: 0, jade: 0 } }) });
  const turnFrom = async (gen, bld, idle) => {   // generationTurn() adds 1 to gen, then checks the ages
    await set(page, { gen: gen - 1, age: 1, bld: { hut: 2, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0, ...bld }, jobs: { idle, wood: 0, food: 0, stone: 0, jade: 0 } });
    await page.evaluate(() => window.FIREANDHOPE.generationTurn());
    return (await state(page)).age;
  };
  const got = { ok: await turnFrom(2, { store: 1 }, 10), noStore: await turnFrom(2, {}, 10), lowPop: await turnFrom(2, { store: 1 }, 9) };
  check("age 2 needs the 倉庫 AND 10 people", got.ok === 2 && got.noStore === 1 && got.lowPop === 1, JSON.stringify(got));
  const early = await turnFrom(2, { store: 1, quarry: 2, jadework: 1 }, 24);
  check("age 3 waits for generation 3 even with everything built", early === 2, String(early));
  const all = await turnFrom(5, { store: 1, quarry: 2, jadework: 1 }, 24);
  check("all requirements met at once -> cascades to the last age (4)", all === 4, String(all));
  await set(page, { jobs: { idle: 23, wood: 1, food: 0, stone: 0, jade: 0 } });
  const wood = await page.evaluate(() => window.FIREANDHOPE.rates().wood);
  check("age bonuses multiply: 0.8×1.10×1.15×1.20×1.30", near(wood, 0.8 * 1.1 * 1.15 * 1.2 * 1.3), String(wood));
  await page.evaluate(() => window.FIREANDHOPE.generationTurn());
  const end = await page.evaluate(() => ({ age: window.FIREANDHOPE.state().age, goal: document.getElementById("goalAge").getAttribute("aria-label") }));
  check("past the last age nothing breaks; goal bar names a final age", end.age === 4 && end.goal.length > 3 && !/undefined|NaN/.test(end.goal), JSON.stringify(end));
  check("no page errors (ages)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- first-time guide
{
  const { ctx, page, errors } = await open();
  const ui = () => page.evaluate(() => ({ hint: !document.getElementById("ftueHint").hidden, bar: !document.getElementById("guideBar").hidden, step: window.FIREANDHOPE.state().guideStep, done: window.FIREANDHOPE.state().guideDone }));
  let u = await ui();
  check("new village: first-step hint shows, guide bar does not", u.hint && !u.bar && u.step === 1, JSON.stringify(u));
  await page.click("#titleEnter", { force: true });
  await click(page, '[data-job="wood"][data-d="1"]');
  u = await ui();
  check("first villager sent -> hint gone, guide step 2", !u.hint && u.bar && u.step === 2, JSON.stringify(u));
  // the walk is drawn per frame and headless Chromium draws only a few: put the villager at the trees instead of waiting for the walk
  await page.waitForFunction(() => { const w = WALK.find((w) => w.job === "wood"); if (w && w.mode === "walk") { w.x = 80; w.tx = 80; } return window.FIREANDHOPE.state().guideStep === 3; }, null, { timeout: 30000 }).catch(() => {});
  u = await ui();
  check("villager seen working at the trees -> step 3", u.step === 3, JSON.stringify(u));
  await click(page, '[data-job="food"][data-d="1"]');
  u = await ui();
  check("one farmer feeds 3 people (0.65 vs 0.36) -> step 4", u.step === 4 && !u.done, JSON.stringify(u));
  await page.evaluate(() => window.FIREANDHOPE.generationTurn());
  u = await ui();
  check("first generation turn finishes the guide", u.done && !u.bar, JSON.stringify(u));
  check("no page errors (guide)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open();
  await click(page, "#ftueSkip");
  const now = await page.evaluate(() => ({ hint: document.getElementById("ftueHint").hidden, bar: document.getElementById("guideBar").hidden }));
  await page.reload({ waitUntil: "load" }); await ready(page);
  const s = await state(page);
  check("skip hides the guide at once and for good", now.hint && now.bar && s.guideDone && s.ftueDone, JSON.stringify(now));
  await ctx.close();

  const old = JSON.parse(saveOf({ gen: 3, ftueDone: false })); delete old.guideStep; delete old.guideDone;
  const o = await open({ [SAVE]: JSON.stringify(old) });
  const os = await state(o.page);
  check("old save with progress and no guide fields never sees the guide", os.ftueDone && os.guideDone && os.gen === 3, JSON.stringify({ f: os.ftueDone, g: os.guideDone }));
  check("no page errors (guide skip / old save)", errors.length + o.errors.length === 0, [...errors, ...o.errors].join(" | "));
  await o.ctx.close();
}

// --- dilemma strip
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) });
  await page.click("#titleEnter", { force: true });
  const kind = async (over) => {
    await set(page, over); await page.waitForTimeout(600);   // > one 250 ms tick
    return page.evaluate(() => document.getElementById("dilemmaBar").hidden ? "none" : document.getElementById("dilBtn").getAttribute("data-dil"));
  };
  const jobs = (idle) => ({ idle, wood: 0, food: 0, stone: 0, jade: 0 }), res = (food) => ({ wood: 0, food, stone: 0, jade: 0 });
  const k = { calm: await kind({ jobs: jobs(3), res: res(400) }), low: await kind({ jobs: jobs(5), res: res(30) }), hungry: await kind({ jobs: jobs(5), res: res(0) }), full: await kind({ jobs: jobs(5), res: res(900) }) };
  check("dilemma: none -> foodlow -> hungry -> popfull, hunger outranks a full village", k.calm === "none" && k.low === "foodlow" && k.hungry === "hungry" && k.full === "popfull", JSON.stringify(k));
  await click(page, "#dilBtn");
  const b = await page.evaluate(() => document.getElementById("page-build").classList.contains("on") && !document.getElementById("sheet").hidden);
  await kind({ jobs: jobs(5), res: res(0) }); await click(page, "#dilBtn");
  const j = await page.evaluate(() => document.getElementById("page-jobs").classList.contains("on") && !document.getElementById("sheet").hidden);
  check("its button opens 建築 for a full village and 分工 for hunger", b && j, JSON.stringify({ b, j }));
  check("no page errors (dilemma)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- save round trip, bad settings
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ res: { wood: 300, food: 400, stone: 0, jade: 0 } }) });
  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("lean"));
  await set(page, { res: { wood: 300, food: 400, stone: 7, jade: 0 } });
  await page.evaluate(() => { document.querySelector('[data-job="food"][data-d="1"]').click(); });
  await page.waitForFunction(() => !document.querySelector('[data-bld="lumber"]').disabled);
  await click(page, '[data-bld="lumber"]');
  await page.reload({ waitUntil: "load" }); await ready(page);
  const s = await state(page), d = await page.evaluate(() => window.FIREANDHOPE.difficulty().id);
  check("reload keeps tier, jobs, buildings and resources", d === "lean" && s.jobs.food === 1 && s.jobs.idle === 2 && s.bld.lumber === 1 && s.res.wood >= 245 && s.res.wood < 246 && s.res.stone === 7, JSON.stringify({ d, jobs: s.jobs, bld: s.bld, res: s.res }));
  await ctx.close();
  const o = await open({ [DIFF]: "nightmare", [LANG]: "fr" });
  const f = await o.page.evaluate(() => ({ d: window.FIREANDHOPE.difficulty().id, l: document.documentElement.lang }));
  check("unknown saved tier / language fall back to 安居 / 繁", f.d === "calm" && f.l === "zh-Hant", JSON.stringify(f));
  check("no page errors (save round trip)", errors.length + o.errors.length === 0, [...errors, ...o.errors].join(" | "));
  await o.ctx.close();
}

// --- i18n
{
  const { ctx, page, errors } = await open();
  const gaps = await page.evaluate(() => {
    const out = [], ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join();
    const used = [...document.querySelectorAll("[data-t]")].map((e) => e.getAttribute("data-t")).concat([...document.querySelectorAll("[data-t-aria]")].map((e) => e.getAttribute("data-t-aria")));
    for (const k of used) if (!I18N.zh[k]) out.push("zh lacks used key " + k);
    for (const l of ["en", "ja", "ko"]) {
      for (const k in I18N.zh) { if (!(k in I18N[l])) out.push(`${l} lacks ${k}`); else if (ph(I18N[l][k]) !== ph(I18N.zh[k])) out.push(`${l}.${k} placeholders`); }
      for (const k in I18N[l]) if (!(k in I18N.zh)) out.push(`${l} has extra ${k}`);
    }
    return out;
  });
  check("en / ja / ko carry every key and the same {placeholders} as zh", gaps.length === 0, gaps.join("; "));
  const ages = await page.evaluate(() => { setLang("en"); return document.getElementById("ageList").textContent + " " + [0, 1, 2, 3, 4].map((i) => infoOf("age:" + i).h).join(" "); });
  knownBug("English 紀年 text shows no Chinese (T() falls back to zh on an empty string)", !/[\u4e00-\u9fff]/.test(ages), (ages.match(/Gen \d+ [^·]*/) || [""])[0].trim());
  for (const [l, html] of [["en", "en"], ["ja", "ja"], ["ko", "ko"]]) {
    await click(page, `.langseg button[data-lang="${l}"]`);
    const r = await page.evaluate((l) => ({ html: document.documentElement.lang, title: document.querySelector('[data-t="bldT"]').textContent === I18N[l].bldT, saved: localStorage.getItem("yu-jiang-xin-huo-lang") }), l);
    check(`switch to ${l}: page language, text and saved choice follow`, r.html === html && r.title && r.saved === l, JSON.stringify(r));
  }
  check("no page errors (i18n)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- a lost village, and one village's ceremonies in another
{
  const { ctx, page, errors } = await open({ [DIFF]: "winter", [SAVE + "-winter"]: saveOf({ lost: true, starved: 3, gen: 3, jobs: { idle: 0, wood: 0, food: 0, stone: 0, jade: 0 }, res: { wood: 0, food: 0, stone: 0, jade: 0 }, lastSeen: Date.now() - 600 * 1000 }) });
  const r = await page.evaluate(() => ({ gen: window.FIREANDHOPE.state().gen, picks: window.FIREANDHOPE.state().pendingPicks, lose: document.getElementById("loseVeil").classList.contains("on"), off: document.getElementById("offVeil").classList.contains("on"), txt: document.getElementById("loseD").textContent }));
  check("a lost 長冬 village is still lost after 10 min away", r.lose, JSON.stringify(r));
  knownBug("a lost village gains no generations while away (gen stays 3, no offline report)", r.gen === 3 && r.picks === 0 && !r.off, JSON.stringify(r));
  check("no page errors (lost + away)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) });
  await page.click("#titleEnter", { force: true });
  await page.evaluate(() => { window.FIREANDHOPE.generationTurn(); window.FIREANDHOPE.setDifficulty("winter"); });
  const r = await page.evaluate(() => ({ gen: window.FIREANDHOPE.state().gen, picks: window.FIREANDHOPE.state().pendingPicks, inbox: window.FIREANDHOPE.inbox() }));
  check("a fresh 長冬 village has no picks from the 安居 village", r.gen === 1 && r.picks === 0, JSON.stringify(r));
  knownBug("a fresh 長冬 village has an empty inbox (安居's ceremony does not follow)", r.inbox === 0, JSON.stringify(r));
  check("no page errors (tier switch with a waiting ceremony)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed, ${bugs} known bugs`);
process.exit(failed ? 1 : 0);
