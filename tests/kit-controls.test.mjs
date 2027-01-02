// Fire and Hope 薪火 seam test — the controls work from the keyboard (WAI-ARIA APG: radio group, modal dialog). Exit 1 if broken:
//   difficulty   one Tab stop, arrows move and apply the choice, a tap works, also when the shared kit does not load
//   overlays     focus starts inside, Tab never lands on the page or overlay behind, Escape does what an outside press
//                does (nothing where an answer is needed), and focus goes back to the opener
// At 320px, in the light and the dark look. In headless Chromium <body> stands for the browser's own toolbar.
//
//   node tests/kit-controls.test.mjs           local static server on the repo
//   node tests/kit-controls.test.mjs --live    https://fireandhope.dawnstudio.app/
import { base, browser, check, finish, ready, saveOf, watchErrors, LANG, SAVE } from "./helpers/game.mjs";

const WEBKIT = process.argv.includes("--webkit");
const KIT = "**/lib/dawn-components/**";
async function open({ colorScheme = "light", seed = {}, block } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, hasTouch: true, colorScheme, reducedMotion: "reduce" });
  await ctx.addInitScript((kv) => { if (!sessionStorage.getItem("seeded")) { for (const k in kv) localStorage.setItem(k, kv[k]); sessionStorage.setItem("seeded", "1"); } }, { [LANG]: "zh", ...seed });
  const page = await ctx.newPage(), errors = watchErrors(page);
  page.setDefaultTimeout(5000); page.setDefaultNavigationTimeout(30000);
  if (block) await page.route(block, (r) => r.abort());
  await page.goto(base, { waitUntil: "load" });
  await ready(page);
  return { ctx, page, errors };
}
const isOpen = (page, id) => page.locator("#" + id).isVisible();
/** Overlays with one way out start on that button; the others start on the card, so nothing is chosen by a stray Enter. */
const FIRST = { offVeil: "offOk", setVeil: "setClose", infoVeil: "infoClose" };
/** Where focus is: "in" the overlay, "body", or the name of what it reached outside. */
const focusIn = (page, id) => page.evaluate((i) => { const a = document.activeElement;
  return a === document.body ? "body" : a.closest("#" + i) ? "in" : a.id || a.dataset.info || a.dataset.diff || a.className; }, id);
async function strays(page, id) {
  const out = [];
  for (const key of ["Tab", "Shift+Tab"]) for (let i = 0; i < 20; i++) { await page.keyboard.press(key); const f = await focusIn(page, id); if (f !== "in" && f !== "body") out.push(f); }
  return out;
}
const enter = async (page) => { await page.locator("#titleEnter").focus(); await page.keyboard.press("Enter"); await page.locator("#titleVeil").waitFor({ state: "hidden" }); };

async function overlay(page, at, id, back) {
  await page.locator("#" + id).waitFor();
  const first = await page.evaluate((i) => { const a = document.activeElement; return a.matches(`#${i} > .sheet`) ? "card" : a.closest("#" + i) ? a.id : "outside: " + a.tagName; }, id);
  check(`${at} ${id}: focus starts inside, on ${FIRST[id] || "the card"}`, first === (FIRST[id] || "card"), first);
  const out = await strays(page, id);
  check(`${at} ${id}: 40 Tabs, none lands behind it`, !out.length, `${out.length}: ${[...new Set(out)]}`);
  await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.waitForTimeout(100);
  if (back === undefined) return check(`${at} ${id}: needs an answer, Escape leaves it open`, await isOpen(page, id));
  const shut = !(await isOpen(page, id));
  check(`${at} ${id}: Escape closes it`, shut);
  if (shut && back) check(`${at} ${id}: focus goes back to ${back}`, await page.evaluate((s) => document.activeElement === document.querySelector(s), back), await focusIn(page, id));
  if (!shut) await page.evaluate((i) => document.querySelector(`#${i} .bigbtn`).click(), id);   // go on with the next one
}

async function difficulty(at, options) {
  const { ctx, page, errors } = await open(options);
  const now = () => page.evaluate(() => ({ on: window.FIREANDHOPE.difficulty().id, focus: (document.activeElement.closest("[data-diff]") || { dataset: {} }).dataset.diff, note: document.querySelector("#diffStats b").textContent }));
  const is = (n, on, note) => n.on === on && n.focus === on && n.note === note;
  const stops = []; await page.evaluate(() => document.activeElement.blur());
  for (let i = 0; i < 9; i++) { await page.keyboard.press("Tab"); const d = (await now()).focus; if (d) stops.push(d); if (await page.evaluate(() => document.activeElement.id === "titleEnter")) break; }
  // Safari's Tab passes over radio buttons unless the user turns "highlight each item" on, and its arrows do not wrap.
  check(`${at} difficulty: one Tab stop, on the chosen tier`, stops.join() === "calm" || (WEBKIT && !stops.length), stops.join());
  await page.evaluate(() => { const e = document.querySelector("#diffSeg [data-diff=calm]"); (e.querySelector("input") || e).focus(); });
  await page.keyboard.press("ArrowRight"); let n = await now();
  check(`${at} difficulty: ArrowRight picks the next tier`, is(n, "lean", "歉收"), JSON.stringify(n));
  await page.keyboard.press("ArrowLeft"); n = await now();
  check(`${at} difficulty: ArrowLeft goes back`, is(n, "calm", "安居"), JSON.stringify(n));
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); n = await now();
  check(`${at} difficulty: the arrows reach the last tier`, is(n, "winter", "長冬"), JSON.stringify(n));
  await page.locator('#diffSeg [data-diff="lean"]').tap(); n = await now();
  check(`${at} difficulty: a tap picks a tier`, n.on === "lean", JSON.stringify(n));
  const box = await page.evaluate(() => ({ h: [...document.querySelectorAll("#diffSeg [data-diff]")].map((e) => e.getBoundingClientRect().height), wide: document.documentElement.scrollWidth, role: document.getElementById("diffSeg").getAttribute("role"), name: document.getElementById("diffSeg").getAttribute("aria-label") }));
  check(`${at} difficulty: a named group, 44px high, no sideways scroll`, box.role === "radiogroup" && !!box.name && box.h.length === 3 && box.h.every((h) => h >= 44) && box.wide <= 320, JSON.stringify(box));
  if (!options.block) {
    const fill = await page.evaluate(() => { const g = document.getElementById("diffSeg"); g.style.setProperty("--dc-accent", "rgb(1, 90, 200)"); return getComputedStyle(g.querySelector('[data-diff="lean"]')).backgroundColor; });
    check(`${at} difficulty: the chosen tier wears a changed accent`, fill === "rgb(1, 90, 200)", fill);
  }
  await page.reload({ waitUntil: "load" }); await ready(page);
  check(`${at} difficulty: the choice is still there after a reload`, (await now()).on === "lean" && await page.evaluate(() => !!document.querySelector('#diffSeg [data-diff="lean"] input:checked')));
  check(`${at} difficulty: no page errors`, !errors.length, errors.join(" | "));
  await ctx.close();
}

async function overlays(colorScheme) {
  const at = colorScheme, { ctx, page, errors } = await open({ colorScheme, seed: { [SAVE]: saveOf({ bld: { hut: 1, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0 }, lastSeen: Date.now() - 600e3 }) } });
  // The offline report waits under the title screen: its button must not be reachable yet.
  await overlay(page, at, "titleVeil");
  await enter(page);
  await overlay(page, at, "offVeil", null);

  await page.locator("#gearBtn").focus(); await page.keyboard.press("Enter");
  await page.locator("#setVeil").waitFor();
  await page.fill("#dawnRedeemInput", "nope"); await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.getElementById("toast").classList.contains("on"));
  check(`${at} setVeil: its message shows above it`, await page.evaluate(() => { const t = document.getElementById("toast"), top = [...document.querySelectorAll("dialog:modal")].pop(); return !!top && top.contains(t) && top.contains(document.getElementById("toastSay")); }));
  await page.locator("#setClose").click();
  check(`${at} setVeil: its button gives focus back to the gear`, await page.evaluate(() => document.activeElement.id === "gearBtn"));
  await page.keyboard.press("Enter");
  await overlay(page, at, "setVeil", "#gearBtn");

  await page.evaluate(() => window.FIREANDHOPE.openTab("build"));
  await page.locator('[data-info="bld:hut"]').focus(); await page.keyboard.press("Enter");
  await overlay(page, at, "infoVeil", '[data-info="bld:hut"]');

  await page.evaluate(() => { const F = window.FIREANDHOPE; F.state().pendingPicks = 0; F.generationTurn(); F.openTab("ages"); });
  await page.locator("#inboxBtn").focus(); await page.keyboard.press("Enter");
  for (let i = 0; i < 6 && !(await isOpen(page, "genVeil")); i++) { if (await isOpen(page, "cerVeil")) await overlay(page, at, "cerVeil", null); await page.waitForTimeout(350); }
  await page.locator("#pickList [data-leg]").first().waitFor();
  await overlay(page, at, "genVeil");
  await page.locator("#pickList [data-leg]").first().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  check(`${at} genVeil: after the last answer the keyboard is on the 紀年 tab, not lost`, await page.evaluate(() => document.activeElement.getAttribute("data-tab") === "ages"), await focusIn(page, "genVeil"));

  await page.evaluate(() => window.FIREANDHOPE.setDifficulty("winter"));
  await page.evaluate(() => { const S = window.FIREANDHOPE.state(); S.res.food = 0; S.jobs = { idle: 1, wood: 0, food: 0, stone: 0, jade: 0 }; S.starveT = 11.95; });
  await overlay(page, at, "loseVeil");
  await page.locator("#loseRetry").click();
  check(`${at} loseVeil: its button starts a new village`, !(await isOpen(page, "loseVeil")) && await page.evaluate(() => !window.FIREANDHOPE.state().lost));
  check(`${at} overlays: no page errors`, !errors.length, errors.join(" | "));
  await ctx.close();
}

const run = (name, p) => p.catch((e) => check(`${name} ran to its end`, false, String(e).split("\n")[0]));
await Promise.all([
  run("light difficulty", difficulty("light", { colorScheme: "light" })),
  run("dark difficulty", difficulty("dark", { colorScheme: "dark" })),
  run("difficulty without the kit", difficulty("no kit", { block: KIT })),
  run("light overlays", overlays("light")),
  run("dark overlays", overlays("dark")),
]);
await finish();
