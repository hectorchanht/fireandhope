// Fire and Hope 薪火 seam test — veils are modal dialogs (design-lint T11, WAI-ARIA dialog pattern). Exit 1 if broken:
//   every .veil carries role=dialog|alertdialog + aria-modal=true + an accessible name; while any veil is open,
//   everything else in <body> is inert (the game behind the title screen is covered by design, not by accident:
//   it takes no taps, no focus, no screen-reader reading). Closing the last veil lifts inert; opening ⚙ restores it.
//
//   node tests/modal.test.mjs           local static server on the repo
//   node tests/modal.test.mjs --live    https://fireandhope.dawnstudio.app/
import { base, browser, check, finish } from "./helpers/game.mjs";

const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("yu-jiang-xin-huo-lang", "zh"); sessionStorage.setItem("seeded", "1"); } });
const page = await ctx.newPage(); const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(base, { waitUntil: "load" });
await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.state);

const state = () => page.evaluate(() => {
  const others = [...document.body.children].filter((el) => !el.classList.contains("veil") && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName));
  return { open: [...document.querySelectorAll(".veil.on")].map((v) => v.id), others: others.length, inert: others.filter((el) => el.inert).length };
});

const veils = await page.evaluate(() => [...document.querySelectorAll(".veil")].map((v) => ({ id: v.id, role: v.getAttribute("role"), modal: v.getAttribute("aria-modal"),
  name: v.getAttribute("aria-label") || ((document.getElementById(v.getAttribute("aria-labelledby") || "") || {}).id || "") })));
check("every veil is a named modal dialog (role + aria-modal=true + label)", veils.length >= 6 && veils.every((v) => /^(dialog|alertdialog)$/.test(v.role) && v.modal === "true" && v.name), JSON.stringify(veils));

const s0 = await state();
check("title screen open: the game behind it is inert", s0.open.includes("titleVeil") && s0.others > 0 && s0.inert === s0.others, JSON.stringify(s0));
const tapThrough = await page.evaluate(() => { const b = document.getElementById("gearBtn"); try { b.focus(); } catch {} return document.activeElement === b; });
check("title screen open: a game control behind it cannot take focus", tapThrough === false);

await page.click("#titleEnter", { force: true });   /* pulses (animation) — same as the other suites */
await page.waitForFunction(() => !document.querySelector(".veil.on"), null, { timeout: 5000 }).catch(() => {});
const s1 = await state();
check("entered the village: no veil open, nothing inert", s1.open.length === 0 && s1.inert === 0, JSON.stringify(s1));

await page.click("#gearBtn");
const s2 = await state();
check("⚙ settings open: the game goes inert again", s2.open.includes("setVeil") && s2.inert === s2.others, JSON.stringify(s2));
await page.click("#setClose");
const s3 = await state();
check("⚙ closed: inert lifted", s3.open.length === 0 && s3.inert === 0, JSON.stringify(s3));
check("no page errors", errors.length === 0, errors.join(" | "));

await finish();
