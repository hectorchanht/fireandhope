// Fire and Hope 薪火 seam tests — GAME FOCUS LOCK (audit 2026-12-07). Exit 1 if broken:
//   (i)   the lock toggle is on the game surface (>=44px hit, >=22px icon) and its icon swaps on every tap
//   (ii)  while locked the surface does not scroll or shift: opening a tab and a generation turn leave the
//         scene box pixel-identical, and nothing (veil, toast, flash, floating text) appears over it
//   (iii) round start (入村, each new generation, back from the inheritance inbox) sets locked;
//         opening the inbox (round end) releases it
//   (iv)  difficulty — NOT BUILT: blocked on Hector (challenge ruleset vs idle-genre exemption); reported as SKIP
// plus: the lock is the ONE shared lib loaded by URL (served copy MD5-pinned), the page carries no vendored copy,
//       and when the shared URL fails the corner says so (red "!") instead of a silent game with no lock.
//
//   node tests/focus-lock.test.mjs                      local static server on the repo
//   node tests/focus-lock.test.mjs --live [--shot=FILE]  https://fireandhope.dawnstudio.app/ (+ live MD5 == repo)
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const SHOT = (process.argv.find((a) => a.startsWith("--shot=")) || "").slice(7);
const LIVE_URL = "https://fireandhope.dawnstudio.app/";
const SHARED_URL = "https://dawnstudio.app/lib/dawn-focus-lock/v1/dawn-focus-lock.js";
const VENDOR_MD5 = /* the served shared lib */ "fd113e641c27d4d26cdbea4f57fedc34"; // DawnFocusLock 1.0.0
const md5 = (b) => createHash("md5").update(b).digest("hex");

let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}

const LIB_BODY = Buffer.from(await (await fetch(SHARED_URL, { cache: "no-store" })).arrayBuffer());
check("shared lib served at " + SHARED_URL + " + MD5 pinned", md5(LIB_BODY) === VENDOR_MD5, md5(LIB_BODY));
check("repo carries no vendored lock copy", !/vendor\/dawn-focus-lock/.test(readFileSync(join(ROOT, "index.html"), "utf8")) && !existsSync(join(ROOT, "vendor", "dawn-focus-lock.js")));

let base, server;
if (LIVE) {
  base = LIVE_URL;
  const live = Buffer.from(await (await fetch(LIVE_URL, { cache: "no-store" })).arrayBuffer());
  const repo = readFileSync(join(ROOT, "index.html"));
  check("live index.html MD5 == repo", md5(live) === md5(repo), `live ${md5(live)} repo ${md5(repo)}`);
  check("live page carries no vendored lock copy", !/vendor\/dawn-focus-lock/.test(live.toString("utf8")));
} else {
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
async function open(sharedMode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  if (sharedMode === "missing") await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  if (sharedMode === "served") await page.route(SHARED_URL, (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: LIB_BODY }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.lock());
  return { ctx, page, errors };
}
const lockState = (page) => page.evaluate(() => {
  const b = document.getElementById("lockBtn");
  return { state: b.getAttribute("data-state"), icon: b.querySelector("svg").getAttribute("data-state"), pressed: b.getAttribute("aria-pressed"), locked: window.FIREANDHOPE.lock().locked() };
});
const surfaceSnap = (page) => page.evaluate(() => {
  const r = document.getElementById("sceneBox").getBoundingClientRect(), cv = document.getElementById("cv");
  return { box: [r.x, r.y, r.width, r.height].map(Math.round).join(","), cvH: cv.height, strip: Math.round(document.getElementById("statusStrip").getBoundingClientRect().height), sy: window.scrollY };
});
const overSurface = (page) => page.evaluate(() => ({
  veils: [...document.querySelectorAll(".veil.on")].map((v) => v.id),
  toast: document.getElementById("toast").classList.contains("on"),
  flash: document.getElementById("flash").classList.contains("go"),
  pops: document.querySelectorAll("#sceneBox .pop").length,
  hudBanners: document.querySelectorAll(".hudstack #dilemmaBar, .hudstack #guideBar, .hudstack #goalBar").length,
}));

// shared URL down: no silent half-game — the corner shows a red "!" (tap reloads), no page error
if (!LIVE) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.route(SHARED_URL, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => !!window.FIREANDHOPE, null, { timeout: 8000 }).catch(() => {});
  const m = await page.evaluate(() => { const b = document.getElementById("lockBtn"); if (!b) return null; const r = b.getBoundingClientRect();
    return { missing: b.getAttribute("data-dfl-missing"), text: b.textContent.trim(), w: r.width, h: r.height, right: innerWidth - r.right, top: r.top }; });
  console.log("\n[shared copy: missing]");
  check("shared URL missing → corner shows the red \"!\" (no silent game without a lock)", !!m && m.missing === "true" && m.text === "!" && m.w >= 44 && m.top < 120 && m.right < 80, JSON.stringify(m));
  check("shared URL missing → no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

for (const mode of LIVE ? ["live"] : ["served"]) {
  console.log(`\n[shared copy: ${mode}]`);
  const { ctx, page, errors } = await open(mode);

  // (i) toggle on the surface, sized, icon swaps
  const geo = await page.evaluate(() => {
    const b = document.getElementById("lockBtn"), r = b.getBoundingClientRect(), s = b.querySelector("svg").getBoundingClientRect();
    const scene = document.getElementById("sceneBox").getBoundingClientRect();
    return { w: r.width, h: r.height, iw: s.width, ih: s.height, onSurface: document.getElementById("sceneBox").contains(b),
      topCorner: r.top - scene.top < 60 && scene.right - r.right < 60 };
  });
  check("(i) toggle mounted on the game surface, top-right corner", geo.onSurface && geo.topCorner, JSON.stringify(geo));
  check("(i) hit area >= 44px, icon >= 22px", geo.w >= 44 && geo.h >= 44 && geo.iw >= 22 && geo.ih >= 22, JSON.stringify(geo));

  await page.click("#titleEnter", { force: true });
  await page.waitForTimeout(300);
  let st = await lockState(page);
  check("(iii) 入村 (round start) auto-locks and the button shows locked", st.locked && st.state === "locked" && st.icon === "locked" && st.pressed === "true", JSON.stringify(st));

  await page.tap("#lockBtn"); st = await lockState(page);
  check("(i) one tap unlocks, icon swaps to unlocked", !st.locked && st.icon === "unlocked" && st.pressed === "false", JSON.stringify(st));
  await page.tap("#lockBtn"); st = await lockState(page);
  check("(i) second tap locks, icon swaps back to locked", st.locked && st.icon === "locked" && st.pressed === "true", JSON.stringify(st));

  // (ii) locked: nothing shifts, nothing appears over the surface
  await page.evaluate(() => window.FIREANDHOPE.closeTab());
  await page.waitForTimeout(200);
  const before = await surfaceSnap(page);
  await page.click('#tabbar button[data-tab="jobs"]');
  await page.waitForTimeout(250);
  const withTab = await surfaceSnap(page);
  check("(ii) opening a tab does not resize or move the scene", withTab.box === before.box && withTab.cvH === before.cvH, `${before.box}/${before.cvH} -> ${withTab.box}/${withTab.cvH}`);
  await page.click('#tabbar button[data-tab="jobs"]');
  await page.evaluate(() => { document.getElementById("flash").classList.remove("go"); window.FIREANDHOPE.generationTurn(); });
  await page.waitForTimeout(700);
  const afterGen = await surfaceSnap(page), over = await overSurface(page);
  check("(ii) generation turn does not move the scene", afterGen.box === before.box && afterGen.cvH === before.cvH && afterGen.sy === 0, `${before.box} -> ${afterGen.box}`);
  check("(ii) generation turn puts nothing over the surface (no veil/toast/flash/pop)", !over.veils.length && !over.toast && !over.flash && !over.pops, JSON.stringify(over));
  check("(ii) goal/dilemma/guide banners live off the surface (fixed 46px strip)", over.hudBanners === 0 && afterGen.strip === 46 && before.strip === 46, JSON.stringify({ over, strip: afterGen.strip }));
  const inbox = await page.evaluate(() => ({ n: window.FIREANDHOPE.inbox(), badge: !document.getElementById("inboxBadge").hidden }));
  check("(ii) generation result waits in the inheritance inbox (tab badge)", inbox.n >= 2 && inbox.badge, JSON.stringify(inbox));
  const wheel = await page.evaluate(() => {
    const ev = new WheelEvent("wheel", { deltaY: 400, bubbles: true, cancelable: true });
    document.getElementById("cv").dispatchEvent(ev); window.scrollTo(0, 300);
    return { prevented: ev.defaultPrevented, sy: window.scrollY, pinned: document.documentElement.classList.contains("dawn-focus-locked") };
  });
  await page.waitForTimeout(50);
  const sy2 = await page.evaluate(() => window.scrollY);
  check("(ii) locked: wheel on the scene cancelled, page pinned, scroll stays 0", wheel.prevented && wheel.pinned && sy2 === 0, JSON.stringify({ wheel, sy2 }));
  st = await lockState(page);
  check("(iii) still locked after the generation turn", st.locked);

  // (iii) manual unlock respected until the next round start
  await page.tap("#lockBtn");
  await page.evaluate(() => window.FIREANDHOPE.generationTurn());
  await page.waitForTimeout(200);
  st = await lockState(page);
  check("(iii) new generation (round start) re-locks after a manual unlock", st.locked && st.icon === "locked", JSON.stringify(st));

  // inbox: round end releases; returning re-locks
  await page.click('#tabbar button[data-tab="ages"]');
  await page.click("#inboxBtn");
  await page.waitForTimeout(200);
  st = await lockState(page);
  const veilOpen = await page.evaluate(() => document.getElementById("cerVeil").classList.contains("on"));
  check("(iii) opening the inbox (round end, player asked) releases the lock and shows the ceremony", !st.locked && veilOpen, JSON.stringify({ st, veilOpen }));
  for (let guard = 0, idle = 0; guard < 20 && idle < 3; guard++) {
    const s = await page.evaluate(() => ({ cer: document.getElementById("cerVeil").classList.contains("on"), gen: document.getElementById("genVeil").classList.contains("on") }));
    if (s.cer) { await page.click("#cerSkip").catch(() => {}); await page.click("#cerDone").catch(() => {}); await page.waitForTimeout(350); continue; }
    if (s.gen) { await page.evaluate(() => { const r = document.getElementById("pickRitual"); if (r && !r.hidden) r.click(); }); await page.click(".pick"); await page.waitForTimeout(450); continue; }
    idle++; await page.waitForTimeout(400);
  }
  const done = await page.evaluate(() => ({ n: window.FIREANDHOPE.inbox(), veils: [...document.querySelectorAll(".veil.on")].map((v) => v.id), badge: !document.getElementById("inboxBadge").hidden }));
  st = await lockState(page);
  check("(iii) inbox emptied, back to the village locked", done.n === 0 && !done.veils.length && !done.badge && st.locked, JSON.stringify({ done, st }));

  if (SHOT) { await page.evaluate(() => window.FIREANDHOPE.closeTab()); await page.waitForTimeout(200); await page.screenshot({ path: SHOT }); console.log("  shot " + SHOT); }
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

console.log("\n  SKIP (iv) difficulty selector — not built: Hector has not picked challenge ruleset vs idle-genre exemption (todo says do not build until he picks)");
await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
