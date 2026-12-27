// Fire and Hope 薪火 seam test — popups close on an outside press (conv-679, design-lint T41). Exit 1 if broken:
//   a popup the player may leave (info, ⚙ settings, offline report, ceremony) closes on a press that starts AND ends
//   on the shade, through the function its own button uses; a press inside, or a drag across the edge, keeps it open.
//   Screens that must be answered (title, pick one legacy, fire out) stay open and say why in the markup.
//
//   node tests/popup.test.mjs           local static server on the repo
//   node tests/popup.test.mjs --live    https://fireandhope.dawnstudio.app/
//   SHOTS=<dir>                         also saves a 320px screenshot of each open popup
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
const SAVE = "yu-jiang-xin-huo-save-v1";
const errors = [];
async function open(viewport, save) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(([k, v]) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1"); localStorage.setItem("yu-jiang-xin-huo-lang", "zh");
    if (v) localStorage.setItem(k, v);
  }, [SAVE, save || ""]);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.state);
  return { ctx, page };
}

for (const viewport of [{ width: 320, height: 640 }, { width: 1280, height: 900 }]) {
  const at = `${viewport.width}px`;
  const on = (page, id) => page.evaluate((i) => document.getElementById(i).classList.contains("on"), id);
  // a point on the shade (the overlay itself is what a press lands on) and a quiet point well inside the card (its edge moves while numbers count up)
  const points = (page, id) => page.evaluate((i) => {
    const v = document.getElementById(i), r = v.querySelector(".sheet").getBoundingClientRect(), hit = (x, y) => document.elementFromPoint(x, y);
    let out = null, inside = null;
    for (let y = 4; y < innerHeight && !out; y += 6) for (let x = 4; x < innerWidth && !out; x += 6) if (hit(x, y) === v) out = { x, y };
    for (let y = r.top + 28; y < r.bottom - 28 && !inside; y += 5) for (let x = r.left + 12; x < r.right - 12 && !inside; x += 5) { const e = hit(x, y); if (e && e !== v && v.contains(e) && !e.closest("button, summary, a, input, #pickRitual")) inside = { x, y }; }
    return { out, inside };
  }, id);
  const drag = async (page, a, b) => { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up(); };
  async function survives(page, id, name) {
    const p = await points(page, id);
    check(`${at} ${name}: has a shade and a card to press`, !!(p.out && p.inside), JSON.stringify(p));
    if (!p.out || !p.inside) return null;
    if (process.env.SHOTS && viewport.width === 320) await page.screenshot({ path: join(process.env.SHOTS, id + ".png") });
    await page.mouse.click(p.inside.x, p.inside.y);
    check(`${at} ${name}: a press inside keeps it open`, await on(page, id));
    await drag(page, p.inside, p.out);
    check(`${at} ${name}: a drag from inside to outside keeps it open`, await on(page, id));
    await drag(page, p.out, p.inside);
    check(`${at} ${name}: a drag from outside to inside keeps it open`, await on(page, id));
    return p.out;
  }
  async function leaves(page, id, name) {
    check(`${at} ${name}: opens`, await on(page, id));
    const out = await survives(page, id, name);
    if (out && await on(page, id)) await page.mouse.click(out.x, out.y);
    check(`${at} ${name}: an outside press closes it`, !(await on(page, id)));
  }
  async function stays(page, id, name) {
    check(`${at} ${name}: opens`, await on(page, id));
    const out = await survives(page, id, name);
    if (out) await page.mouse.click(out.x, out.y);
    check(`${at} ${name}: an outside press does not dismiss it`, await on(page, id));
    const why = await page.evaluate((i) => { const v = document.getElementById(i); return v.getAttribute("role") === "alertdialog" ? "alert dialog role" : v.getAttribute("data-must-answer") || ""; }, id);
    check(`${at} ${name}: says why it must be answered`, why.split(/\s+/).length >= 3, why);
  }
  const usable = (page) => page.evaluate(() => !document.querySelector(".veil.on") && !document.querySelector("body > [inert]"));

  // --- title, settings, info, ceremony, pick one
  const { ctx, page } = await open(viewport);
  await stays(page, "titleVeil", "title");
  await page.click("#titleEnter", { force: true });
  await page.waitForFunction(() => !document.querySelector(".veil.on"));

  await page.click("#gearBtn");
  await leaves(page, "setVeil", "settings");
  check(`${at} settings: the village is usable again`, await usable(page));

  const key = await page.evaluate(() => { const b = [...document.querySelectorAll("[data-info]")].find((x) => x.checkVisibility() && x.getBoundingClientRect().width); b.click(); return b.dataset.info; });
  await leaves(page, "infoVeil", "info");
  await page.waitForTimeout(100);
  check(`${at} info: focus goes back to the button that opened it`, (await page.evaluate(() => document.activeElement.getAttribute("data-info"))) === key, key);

  await page.evaluate(() => { window.FIREANDHOPE.generationTurn(); document.getElementById("inboxBtn").click(); });
  const queued = await page.evaluate(() => window.FIREANDHOPE.inbox());   // the turn may also bring an age ceremony
  await page.locator("#cerDone").waitFor({ state: "visible" });   // the card grows while items play; the next ones are left mid-play
  await leaves(page, "cerVeil", "ceremony");
  for (let i = 0; i < queued + 2 && !(await on(page, "genVeil")); i++) {
    await page.waitForTimeout(400);
    if (await on(page, "cerVeil")) { const p = await points(page, "cerVeil"); await page.mouse.click(p.out.x, p.out.y); }
  }
  await page.waitForTimeout(1300);   // the hand-over ritual plays before the choices show
  check(`${at} ceremony: leaving it goes on to the legacy choice, like its button`, await on(page, "genVeil") && !(await on(page, "cerVeil")));
  await stays(page, "genVeil", "pick one");
  await page.click("#pickList [data-leg]");
  const end = await page.evaluate(() => ({ picks: window.FIREANDHOPE.state().pendingPicks, legacies: window.FIREANDHOPE.state().legacies.length, inbox: window.FIREANDHOPE.inbox() }));
  check(`${at} pick one: the choice counts and the village is usable again`, end.picks === 0 && end.legacies === 1 && end.inbox === 0 && await usable(page), JSON.stringify(end));

  // --- fire out (real loss)
  await page.evaluate(() => { document.getElementById("loseVeil").classList.add("on"); });
  await stays(page, "loseVeil", "fire out");
  const saved = await page.evaluate(() => JSON.parse(JSON.stringify(window.FIREANDHOPE.state())));
  await ctx.close();

  // --- back after 10 minutes: offline report
  saved.lastSeen = Date.now() - 600e3; saved.pendingPicks = 0;
  const back = await open(viewport, JSON.stringify(saved));
  await back.page.click("#titleEnter", { force: true });
  await back.page.waitForFunction(() => !document.getElementById("titleVeil").classList.contains("on"));
  await leaves(back.page, "offVeil", "offline report");
  check(`${at} offline report: the waiting legacies are in the inbox, like its button`, await back.page.evaluate(() => window.FIREANDHOPE.inbox() > 0 && !document.getElementById("inboxBtn").hidden) && await usable(back.page));
  await back.ctx.close();
}
check("no page errors", errors.length === 0, errors.join(" | "));

await browser.close(); if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
