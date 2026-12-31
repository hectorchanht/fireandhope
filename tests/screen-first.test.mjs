// Fire and Hope 薪火 seam test — SCREEN FIRST (Hector 2026-12-01 畫面第一法). Exit 1 if broken, at 360×740 and 360×640:
//   (a) after 入村 the village is the first screen, for a NEW player and a returning one: canvas#cv fully inside the viewport,
//       ≥65% of its height, nothing scrolls, and no panel lies over the scene until the player taps a tab
//   (b) no language button, redeem box or tester message on the first screen
//   (c) every control on the first screen is on the named list below: a new resident control fails here by name
//   (d) ⚙ opens with language + redeem inside, both work by real taps; the redeem result is a toast that goes away
//   (e) rates and caps show only while the HUD is held; the new player's nudge sits on the 分工 tab and leads to the first ＋
// Numbers in step with the tick, and jobs acting at once, are covered by economy.test.mjs and progression.test.mjs.
//
//   node tests/screen-first.test.mjs           local static server on the repo
//   node tests/screen-first.test.mjs --live    https://fireandhope.dawnstudio.app/
import { base, browser, check, finish, saveOf, SAVE, LANG } from "./helpers/game.mjs";

const MIN_SHARE = 0.65;
const ALWAYS = ["hud", "gearBtn", "lockBtn", "recruitBtn", "tab:home", "tab:jobs", "tab:build", "tab:ages"];
const STRIP = ["goalFire", "goalGen", "goalAge", "dilTxt", "dilBtn", "guideTxt", "guideSkip"];   // one slot: goal, dilemma or guide
const MAX_CONTROLS = ALWAYS.length + 3;

const look = (page) => page.evaluate(() => {
  const inView = (el) => { const r = el.getBoundingClientRect(); return el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && r.width > 0 && r.height > 0 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0; };
  const cv = document.getElementById("cv"), r = cv.getBoundingClientRect(), scene = cv.parentElement;
  let hits = 0, n = 0; const over = new Set();
  for (let i = 1; i < 10; i++) for (let j = 1; j < 16; j++) {
    const el = document.elementFromPoint(r.left + r.width * i / 10, r.top + r.height * j / 16); n++;
    if (el && scene.contains(el)) hits++; else over.add(el ? el.id || el.className || el.tagName : "outside the viewport");
  }
  const doc = document.documentElement;
  return {
    share: r.height / innerHeight, inside: r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth,
    open: hits / n, over: [...over].slice(0, 5), scroll: doc.scrollHeight > innerHeight + 1 || doc.scrollWidth > innerWidth + 1,
    controls: [...document.querySelectorAll("button,input,select,textarea,a[href],summary,[role=button]")].filter(inView).map((e) => e.dataset.tab ? "tab:" + e.dataset.tab : e.id || e.dataset.lang || e.className || e.textContent.trim()),
    offGame: [...document.querySelectorAll("[data-lang],.langseg,#dawnRedeem,#dawnRedeemInput,#dawnRedeemMsg,.dr-state")].filter(inView).map((e) => e.id || e.dataset.lang || e.className),
  };
});

async function enter(height, seed = {}) {
  const ctx = await browser.newContext({ viewport: { width: 360, height }, hasTouch: true, isMobile: true });
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, { [LANG]: "zh", ...seed });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  if (await page.locator("#titleEnter").count()) await page.click("#titleEnter", { force: true });   // the button pulses
  await page.waitForFunction(() => !document.querySelector(".veil.on"), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  return { ctx, page, errors };
}

const returning = { [SAVE]: saveOf({ jobs: { idle: 0, wood: 1, food: 2, stone: 0, jade: 0 } }) };
for (const height of [740, 640]) for (const [who, seed] of [["new player", {}], ["returning player", returning]]) {
  const { ctx, page, errors } = await enter(height, seed), tag = `360×${height} ${who}`;
  const s = await look(page);
  check(`${tag}: canvas fully inside the viewport, ≥${MIN_SHARE * 100}% of its height`, s.inside && s.share >= MIN_SHARE, `inside ${s.inside}, ${(s.share * 100).toFixed(1)}%`);
  check(`${tag}: nothing lies over the scene`, s.open === 1, `${Math.round(s.open * 100)}% of the canvas free; over it: ${s.over.join(", ")}`);
  check(`${tag}: no scroll`, !s.scroll);
  check(`${tag}: no language, redeem or tester message on the first screen`, s.offGame.length === 0, s.offGame.join(", "));
  const extra = s.controls.filter((c) => !ALWAYS.includes(c) && !STRIP.includes(c)), missing = ALWAYS.filter((c) => !s.controls.includes(c));
  check(`${tag}: first-screen controls are the named list, at most ${MAX_CONTROLS}`, !extra.length && !missing.length && s.controls.length <= MAX_CONTROLS, `${s.controls.length}; extra: ${extra.join(", ")}; missing: ${missing.join(", ")}`);
  check(`${tag}: no page errors`, errors.length === 0, errors.join(" | "));
  await ctx.close();
}

const shown = (page, sel) => page.evaluate((q) => { const e = document.querySelector(q); return !!e && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }); }, sel);
const tap = (page, sel) => page.click(sel, { timeout: 3000 }).then(() => true, () => false);

// (e) new player: the nudge is on the tab, one tap opens the panel with the highlighted ＋
{
  const { ctx, page } = await enter(740);
  const nudge = () => page.evaluate(() => { const t = document.querySelector('[data-tab="jobs"]'); return !!t && getComputedStyle(t, "::after").content !== "none"; });
  const before = await nudge();
  const opened = await tap(page, '[data-tab="jobs"]') && await shown(page, "#ftueHint") && await shown(page, ".ftue-pulse");
  const sent = opened && await tap(page, ".ftue-pulse");
  await tap(page, '[data-tab="home"]');
  check("new player: nudge on the 分工 tab, tap -> hint + highlighted ＋, first villager sent -> nudge gone", before && opened && sent && !(await nudge()), JSON.stringify({ before, opened, sent }));

  const rates = () => page.evaluate(() => [...document.querySelectorAll("#hud .rate,#hud .cap")].filter((e) => e.checkVisibility()).length);
  await page.waitForFunction(() => !document.querySelector("#hud .rateflash"), null, { timeout: 5000 }).catch(() => {});   // sending a villager flashes the changed rate once
  const idle = await rates(), hud = await page.locator("#hud").boundingBox().catch(() => null);
  let held = 0, after = -1;
  if (hud) { await page.mouse.move(hud.x + 20, hud.y + 12); await page.mouse.down(); held = await rates(); await page.mouse.up(); after = await rates(); }
  check("rates and caps show only while the HUD is held", idle === 0 && held === 8 && after === 0, `${idle} / ${held} / ${after}`);
  await ctx.close();
}

// (d) ⚙ panel: language and redeem live there and work
{
  const { ctx, page, errors } = await enter(740, returning);
  const open = await tap(page, "#gearBtn") && await shown(page, '.langseg [data-lang="en"]') && await shown(page, "#dawnRedeemInput");
  check("⚙ opens a panel with language and redeem inside", open);
  if (open) {
    await tap(page, '.langseg [data-lang="en"]');
    check("language switch works from ⚙", await page.evaluate((k) => localStorage.getItem(k) === "en" && document.getElementById("setH").textContent.includes("Settings"), LANG));
    await page.waitForFunction(() => document.getElementById("dawnRedeemBtn")?.textContent === "Redeem", null, { timeout: 3000 }).catch(() => {});   // the box follows the language on its own 800 ms timer
    await page.fill("#dawnRedeemInput", "DAWN222"); await tap(page, "#dawnRedeemBtn");
    const on = await page.evaluate(() => localStorage.getItem("dawn-tester-unlock") === "1");
    const cleared = await tap(page, "#dawnRedeemClear") && await page.evaluate(() => localStorage.getItem("dawn-tester-unlock") === null);
    check("redeem works from ⚙: DAWN222 unlocks, clear locks again", on && cleared, JSON.stringify({ on, cleared }));
    const toast = await page.waitForFunction(() => /cleared/i.test(document.getElementById("toast").textContent) && document.getElementById("toast").checkVisibility({ opacityProperty: true }), null, { timeout: 2000 }).then(() => true, () => false);
    await tap(page, "#setClose");
    const gone = await page.waitForFunction(() => !document.getElementById("toast").checkVisibility({ opacityProperty: true }), null, { timeout: 8000 }).then(() => true, () => false);
    const s = await look(page);
    check("the redeem result is a toast that goes away; nothing of it stays on the first screen", toast && gone && s.offGame.length === 0, JSON.stringify({ toast, gone, left: s.offGame }));
  }
  check("no page errors (settings)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await finish();
