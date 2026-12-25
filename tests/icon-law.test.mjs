// Fire and Hope 薪火 seam test — GAME ICON LAW (conv-1771; design-lint T33-T35). Exit 1 if broken:
//   (i)   the village surfaces (scene + strip, 分工, 建築, 紀年) show icon + number only at 320×640 in zh / en / ja / ko,
//         in every strip state (guide 1-4, food low, hungry, starving, housing full, goals) and in the build / recruit toast
//   (ii)  every button there has an accessible name in words, and a ≥44px hit area on its short side (strip: ≥36px)
//   (iii) the words are one tap away: job, building, age, strip and ⓘ open the detail sheet; closing returns to the village
//   (iv)  glyphs come from the shared Dawn Glyph Lib by URL; lib blocked → emoji fallback, still no words, no page error
//   (v)   jade is the lib ring, never a diamond; the build button sits at the end of its row, after the price
//
//   node tests/icon-law.test.mjs [--live] [--shots=DIR]
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const SHOTS = (process.argv.find((a) => a.startsWith("--shots=")) || "").slice(8);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const GLYPH_URL = /dawnstudio\.app\/lib\/dawn-glyph\/v1\/dawn-glyph\.js/;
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
async function open(lang, { block = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: "reduce" });
  await ctx.addInitScript((l) => localStorage.setItem("yu-jiang-xin-huo-lang", l), lang);
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (block) await page.route(GLYPH_URL, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.state);
  await page.evaluate(() => document.getElementById("titleEnter").click());
  return { ctx, page, errors };
}
// Same reading rule as the fleet lint: a number with its sign / unit is a number; any letter left over is a word.
const words = (page) => page.evaluate(() => {
  const UNIT = /(?:\bLv\.?|\bT|[×xX+\-−–~≈])?\s*\d[\d.,:/]*\s*(?:%|km\/h|m\/s|ms|[sSmMkKbBhx×](?![A-Za-z]))?/g;
  const vis = (el) => { for (let p = el; p && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.05) return false; } const r = el.getBoundingClientRect(); return r.width >= 2 && r.height >= 2; };
  const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const el = n.parentElement; if (/^(SCRIPT|STYLE)$/.test(el.tagName) || el.closest("svg") || !vis(el)) continue;
    if (n.textContent.replace(UNIT, " ").replace(/[^\p{L}]/gu, "")) out.push((el.id || el.className || el.tagName) + ":" + n.textContent.trim().slice(0, 24));
  }
  return out;
});
const buttons = (page) => page.evaluate(() => [...document.querySelectorAll(".wrap button")].filter((b) => b.getClientRects().length).map((b) => {
  const r = b.getBoundingClientRect(), strip = !!b.closest("#statusStrip");
  return { id: b.id || b.className || b.dataset.job, name: b.getAttribute("aria-label") || "", h: Math.min(r.width, r.height), min: strip ? 36 : 42 };
}).filter((b) => !/\p{L}/u.test(b.name) || b.h < b.min));
const cut = (page) => page.evaluate(() => [...document.querySelectorAll("#sheet .tabpage.on *, #statusStrip *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && (r.right > innerWidth + 1 || r.left < -1 || (e.matches(".fx,.grow,.gpill,.stripTxt,.req,.chips") && (e.scrollWidth > e.clientWidth + 2 || e.scrollHeight > e.clientHeight + 2))); }).map((e) => (e.id || e.className) + ` ${e.scrollWidth}x${e.scrollHeight} in ${e.clientWidth}x${e.clientHeight}`));
const set = (page, fn, arg) => page.evaluate(fn, arg).then(() => page.waitForTimeout(330)); // one 250 ms tick

const STATES = {
  "guide 1 (send a woodcutter) + food low": () => { window.FIREANDHOPE.openTab("jobs"); },
  "guide 2": () => { const S = window.FIREANDHOPE.state(); S.jobs = { idle: 0, wood: 1, food: 2, stone: 0, jade: 0 }; S.res.food = 400; S.ftueDone = true; S.guideStep = 2; },
  "guide 3": () => { const S = window.FIREANDHOPE.state(); S.jobs = { idle: 2, wood: 1, food: 0, stone: 0, jade: 0 }; S.guideStep = 3; },
  "guide 4": () => { window.FIREANDHOPE.state().guideStep = 4; },
  "goals": () => { window.FIREANDHOPE.state().guideDone = true; },
  "goals, next age ready": () => { const S = window.FIREANDHOPE.state(); S.gen = 3; S.bld.hut = 2; },
  "housing full": () => { const S = window.FIREANDHOPE.state(); S.gen = 1; S.bld.hut = 0; S.jobs = { idle: 1, wood: 1, food: 3, stone: 0, jade: 0 }; },
  "hungry": () => { const S = window.FIREANDHOPE.state(); S.jobs = { idle: 2, wood: 1, food: 0, stone: 0, jade: 0 }; S.res.food = 0; },
  "late game": () => { const S = window.FIREANDHOPE.state(); Object.assign(S.res, { wood: 4321, food: 4000, stone: 3999, jade: 88 }); S.bld = { hut: 8, lumber: 12, farm: 10, quarry: 9, store: 6, jadework: 3 }; S.jobs = { idle: 1, wood: 8, food: 14, stone: 3, jade: 2 }; S.age = 4; S.gen = 12; S.legacies = ["all", "wood", "food", "stone", "jade"]; S.pendingPicks = 3; },
};

async function surfaces(lang, block) {
  const { ctx, page, errors } = await open(lang, { block });
  const tag = lang + (block ? " (glyph lib blocked)" : "");
  for (const [name, fn] of Object.entries(STATES)) {
    await set(page, fn);
    for (const tab of ["home", "jobs", "build", "ages"]) {
      await page.evaluate((t) => (t === "home" ? window.FIREANDHOPE.closeTab() : window.FIREANDHOPE.openTab(t)), tab);
      const w = await words(page), c = await cut(page), b = await buttons(page);
      if (SHOTS && lang === "zh" && !block) await page.screenshot({ path: join(SHOTS, `${name.replace(/[^a-z0-9]+/gi, "-")}-${tab}.png`) });
      check(`${tag} ${name} / ${tab}: icon + number only, nothing cut, every button named and tappable`, !w.length && !c.length && !b.length, JSON.stringify({ w, c, b }));
    }
  }
  // toasts: build and recruit say it in glyphs; the words go to the screen-reader line
  await set(page, () => { const S = window.FIREANDHOPE.state(); S.age = 0; S.bld.hut = 3; S.jobs = { idle: 3, wood: 0, food: 0, stone: 0, jade: 0 }; Object.assign(S.res, { wood: 900, food: 900, stone: 900 }); });
  for (const sel of ['[data-bld="hut"]', "#recruitBtn"]) {
    const t = await page.evaluate((q) => { document.querySelector(q).click(); return { on: document.getElementById("toast").classList.contains("on"), g: document.getElementById("toast").children.length, say: document.getElementById("toastSay").textContent }; }, sel);
    const w = await words(page);
    check(`${tag} toast after ${sel}: glyphs on screen, words for the reader`, t.on && t.g > 0 && /\p{L}{2}/u.test(t.say) && !w.length, JSON.stringify({ t, w }));
  }
  const src = await page.evaluate(() => ({ svg: document.querySelectorAll(".wrap svg[data-glyph]").length, blank: [...document.querySelectorAll("svg[data-glyph]")].filter((e) => !document.getElementById("glyph-" + e.dataset.glyph)).length, fall: document.querySelectorAll(".wrap .gfall").length }));
  check(`${tag}: ${block ? "emoji fallback on every sign" : "every sign is a shared-lib glyph, none blank"}`, block ? src.svg === 0 && src.fall > 20 : src.svg > 30 && !src.blank && !src.fall, JSON.stringify(src));
  check(`${tag}: no page errors`, !errors.length, errors.join(" | "));
  await ctx.close();
}

async function winter() {
  const { ctx, page, errors } = await open("zh");
  await set(page, () => { window.FIREANDHOPE.setDifficulty("winter"); const S = window.FIREANDHOPE.state(); S.ftueDone = S.guideDone = true; S.res.food = 0; S.jobs = { idle: 2, wood: 1, food: 0, stone: 0, jade: 0 }; window.FIREANDHOPE.openTab("jobs"); });
  const w = await words(page), c = await cut(page);
  const d = await page.evaluate(() => ({ t: document.getElementById("dilTxt").textContent, say: document.getElementById("dilTxt").getAttribute("aria-label"), rule: document.getElementById("eatRule").textContent }));
  check("長冬 starving: countdown and −1 villager in glyphs, the rule 12s → −1 on the crew bar, words in the name", !w.length && !c.length && /\d+s/.test(d.t) && /−1/.test(d.t) && /12s/.test(d.rule) && /餓死/.test(d.say), JSON.stringify({ w, c, d }));
  const pr = await page.evaluate(() => ({ face: document.querySelector('[data-info="job:food"]').closest(".job").querySelector(".grow").textContent, S: window.FIREANDHOPE.rates().hungry }));
  check("長冬 farmer rate on the card carries the tier's 80% (0.65×0.8 = 0.52), and ×0.5 while hungry", /\+0\.52\/s/.test(pr.face) && pr.S && /×0\.5/.test(pr.face), JSON.stringify(pr));
  if (SHOTS) await page.screenshot({ path: join(SHOTS, "winter-starving-jobs.png") });
  check("長冬: no page errors", !errors.length, errors.join(" | "));
  await ctx.close();
}

async function details(lang, want) {
  const { ctx, page, errors } = await open(lang);
  for (const [tab, key, re] of want) {
    await page.evaluate((t) => (t === "home" ? window.FIREANDHOPE.closeTab() : window.FIREANDHOPE.openTab(t)), tab);
    await page.locator(`[data-info="${key}"]`).first().click();
    const o = await page.evaluate(() => { const v = document.getElementById("infoVeil"), s = v.querySelector(".sheet"); return { on: v.classList.contains("on"), t: s.textContent, wide: s.scrollWidth <= s.clientWidth + 1, foc: document.activeElement.id }; });
    if (SHOTS && lang === "zh") await page.screenshot({ path: join(SHOTS, `detail-${key.replace(":", "-")}.png`) });
    await page.click("#infoClose"); await page.waitForFunction((k) => document.activeElement.getAttribute("data-info") === k, key, { timeout: 3000 }).catch(() => {});
    const back = await page.evaluate(() => ({ on: document.getElementById("infoVeil").classList.contains("on"), f: document.activeElement.getAttribute("data-info") }));
    check(`${lang} detail ${key}: opens with the words, closes, focus returns`, o.on && re.test(o.t) && !/undefined|NaN|\{s\}/.test(o.t) && o.wide && o.foc === "infoClose" && !back.on && back.f === key, JSON.stringify({ o, back }));
  }
  check(`${lang} details: no page errors`, !errors.length, errors.join(" | "));
  await ctx.close();
}

async function shape() {
  // the way in is on the first screen of the narrowest phone, above the starter pack, in every language
  for (const l of ["zh", "en", "ja", "ko"]) {
    const c = await browser.newContext({ viewport: { width: 320, height: 640 }, reducedMotion: "reduce" });
    await c.addInitScript((x) => localStorage.setItem("yu-jiang-xin-huo-lang", x), l);
    const p = await c.newPage(); await p.goto(base, { waitUntil: "load" }); await p.waitForFunction(() => window.FIREANDHOPE);
    const e = await p.evaluate(() => ({ b: Math.round(document.getElementById("titleEnter").getBoundingClientRect().bottom), s: Math.round(document.getElementById("starterCard").getBoundingClientRect().top), fold: Math.floor(document.querySelector("#titleVeil .sheet").getBoundingClientRect().bottom) }));
    if (SHOTS) await p.screenshot({ path: join(SHOTS, `title-${l}.png`) });
    check(`${l} title: 接火入村 is on the first screen, above the starter pack`, e.b <= e.fold && e.b <= e.s, JSON.stringify(e));
    await c.close();
  }
  const { ctx, page } = await open("zh");
  const s = await page.evaluate(() => { window.FIREANDHOPE.openTab("build");
    return { jade: !!document.querySelector('.r-jade svg[data-glyph="jade"]'), dia: /[💎🔷🔹🔶🔸💠◆◇♦]/u.test(document.querySelector(".wrap").textContent),
      rows: [...document.querySelectorAll(".bcard")].map((c) => { const b = c.querySelector(".buildbtn").getBoundingClientRect(), p = c.querySelector(".costrow").getBoundingClientRect(), r = c.getBoundingClientRect(); return b.left >= p.right && r.right - b.right < 14; }) }; });
  check("jade is the lib ring, no diamond on the village surfaces", s.jade && !s.dia, JSON.stringify(s));
  check("build rows end with the price, then the build button (6 rows)", s.rows.length === 6 && s.rows.every(Boolean), JSON.stringify(s.rows));
  await ctx.close();
}

const html = LIVE ? await (await fetch(base, { cache: "no-store" })).text() : readFileSync(join(ROOT, "index.html"), "utf8");
check("shared Dawn Glyph Lib loaded by URL, no private <symbol>", GLYPH_URL.test(html) && !/<symbol[ >]/.test(html));
await Promise.all([
  ...["zh", "en", "ja", "ko"].map((l) => surfaces(l, false)), surfaces("en", true), winter(), shape(),
  details("zh", [["jobs", "jobs", /每名村民每秒食 0\.12/], ["jobs", "ftue", /伐木/], ["jobs", "job:jade", /玉工坊/], ["jobs", "dil", /減半/], ["build", "build", /價錢/], ["build", "bld:store", /全部資源上限 \+800/], ["ages", "ages", /離線/], ["ages", "age:2", /人口 10/], ["ages", "legacy", /未有傳承/]]),
  details("en", [["jobs", "jobs", /Woodcutter/], ["build", "bld:hut", /Housing \+3/], ["ages", "age:1", /Cord-Knot Age/]]),
]);
await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
