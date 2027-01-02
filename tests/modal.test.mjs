// Fire and Hope 薪火 seam test — veils are modal dialogs (design-lint T11, WAI-ARIA dialog pattern). Exit 1 if broken:
//   every .veil is a named native <dialog>; while one is open no control of the game behind it takes focus (it is covered
//   by design, not by accident). Closing the last one gives the game back; opening ⚙ takes it away again.
//   Keys inside each overlay: tests/kit-controls.test.mjs.
//
//   node tests/modal.test.mjs           local static server on the repo
//   node tests/modal.test.mjs --live    https://fireandhope.dawnstudio.app/
import { base, browser, check, finish, watchErrors } from "./helpers/game.mjs";

const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("yu-jiang-xin-huo-lang", "zh"); sessionStorage.setItem("seeded", "1"); } });
const page = await ctx.newPage(); const errors = [];
watchErrors(page, errors);
await page.goto(base, { waitUntil: "load" });
await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.state);

// A modal dialog makes the rest of the page inert without an attribute, so ask the browser: which controls behind take focus?
const state = () => page.evaluate(() => {
  const was = document.activeElement, behind = [...document.querySelectorAll(".wrap button, .wrap [tabindex]")].filter((el) => el.getClientRects().length);
  const reach = behind.filter((el) => { el.focus({ preventScroll: true }); return document.activeElement === el; }).length; was.focus({ preventScroll: true });
  return { open: [...document.querySelectorAll(".veil[open]")].map((v) => v.id), modal: document.querySelectorAll(".veil:modal").length, behind: behind.length, reach };
});

const veils = await page.evaluate(() => [...document.querySelectorAll(".veil")].map((v) => ({ id: v.id, tag: v.tagName, role: v.getAttribute("role") || "dialog",
  name: v.getAttribute("aria-label") || ((document.getElementById(v.getAttribute("aria-labelledby") || "") || {}).id || "") })));
check("every veil is a named native dialog", veils.length >= 6 && veils.every((v) => v.tag === "DIALOG" && /^(dialog|alertdialog)$/.test(v.role) && v.name), JSON.stringify(veils));

const s0 = await state();
check("title screen open: the game behind it is inert", s0.open.includes("titleVeil") && s0.modal === 1 && s0.behind > 0 && s0.reach === 0, JSON.stringify(s0));
const tapThrough = await page.evaluate(() => { const b = document.getElementById("gearBtn"); try { b.focus(); } catch {} return document.activeElement === b; });
check("title screen open: a game control behind it cannot take focus", tapThrough === false);

await page.click("#titleEnter", { force: true });   /* pulses (animation) — same as the other suites */
await page.waitForFunction(() => !document.querySelector(".veil[open]"), null, { timeout: 5000 }).catch(() => {});
const s1 = await state();
check("entered the village: no veil open, the village takes focus", s1.open.length === 0 && s1.reach > 0, JSON.stringify(s1));

await page.click("#gearBtn");
const s2 = await state();
check("⚙ settings open: the game goes inert again", s2.open.includes("setVeil") && s2.modal === 1 && s2.reach === 0, JSON.stringify(s2));
await page.click("#setClose");
const s3 = await state();
check("⚙ closed: inert lifted", s3.open.length === 0 && s3.reach > 0, JSON.stringify(s3));
check("no page errors", errors.length === 0, errors.join(" | "));

await finish();
