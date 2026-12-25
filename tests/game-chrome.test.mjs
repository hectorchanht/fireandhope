// Fire and Hope 薪火 seam test — the SHARED Dawn Game Chrome v1 (Dawn-Design §7, conv-482; design-lint T21). Exit 1 if broken:
//   (0)   the chrome is the shared lib, loaded by URL (no vendored copy), byte-pinned by MD5 — a lib change fails here first
//   (i)   the game surface (canvas#cv) is framed by the lib HEADER along the top edge — header#dgcHeader[data-game-chrome=header],
//         top edge in the top 12% of a 360×740 phone view, ≥70% of the view wide, carrying the resources/identity
//         (wood/food/stone/jade, flame level, population); the scene keeps clear of it (--dgc-top)
//   (ii)  the lib FOOTER TABS along the bottom edge — nav#dgcTabs[data-game-chrome=footer], bottom edge in the bottom 12%,
//         ≥70% wide, 2–5 tab buttons on ONE row (primary nav, not a menu button); status strip keeps clear (--dgc-bottom)
//   (iii) the chrome keeps framing the pinned stage (GAME FOCUS LOCK): with the focus lock on and a tab sheet open,
//         header and footer tabs are still visible in place; the focus-lock toggle sits top-right inside the header
//   (iv)  tabs navigate, never act: 村 (home) closes the sheet, the recruit ACTION lives on the stage (not in the nav)
//
//   node tests/game-chrome.test.mjs           local static server on the repo
//   node tests/game-chrome.test.mjs --live    https://fireandhope.dawnstudio.app/
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const LIVE_URL = "https://fireandhope.dawnstudio.app/";
const W = 360, H = 740, EDGE = 0.12, WIDE = 0.7;
const LIB_URL = "https://dawnstudio.app/lib/dawn-game-chrome/v1/dawn-game-chrome.js";
const LIB_MD5 = "84be1da04aaf2454707588a35794af7d";   // hectorchanht/dawn-studio d3430e8 — bump deliberately with the lib

let failed = 0, passed = 0;
function check(name, ok, detail = "") {
  if (ok) { passed++; console.log("  ok   " + name); }
  else { failed++; console.log("  FAIL " + name + (detail ? " — " + detail : "")); }
}

let base, server;
if (LIVE) base = LIVE_URL;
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

const chrome = (page) => page.evaluate(({ EDGE, WIDE }) => {
  const W = innerWidth, H = innerHeight;
  const vis = (el) => { if (!el) return false; const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.display !== "none" && s.visibility !== "hidden" && +s.opacity > 0 && r.width > 0 && r.height > 0; };
  const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width, h: r.height }; };
  const cv = document.getElementById("cv"), hd = document.querySelector("header#dgcHeader[data-game-chrome=header]"), ft = document.querySelector("nav#dgcTabs[data-game-chrome=footer]");
  const out = { canvas: vis(cv), header: null, footer: null };
  if (hd && vis(hd)) {
    const b = box(hd), t = hd.innerText || "";
    const sc = document.getElementById("sceneBox").getBoundingClientRect(), lk = document.getElementById("lockBtn"), lr = lk && lk.getBoundingClientRect();
    out.header = { top: b.top, w: b.w, clear: sc.top >= b.bottom - 1, lockTR: !!lk && hd.contains(lk) && lr.right >= W - 64 && lr.top >= b.top && lr.bottom <= b.bottom + 1, top12: b.top <= H * EDGE && b.bottom > 0, wide: b.w >= W * WIDE,
      resources: ["rWood", "rFood", "rStone", "rJade", "flameLv", "popPill"].every((id) => hd.querySelector("#" + id) && vis(document.getElementById(id))), text: t.trim().length > 0 };
  }
  if (ft && vis(ft)) {
    const b = box(ft), items = [...ft.querySelectorAll(":scope > button")].filter(vis).map(box);
    const oneRow = items.length >= 2 && items.every((x) => Math.min(x.bottom, items[0].bottom) - Math.max(x.top, items[0].top) >= 0.5 * Math.min(x.h, items[0].h));
    const st = document.getElementById("statusStrip").getBoundingClientRect();
    out.footer = { clear: st.bottom <= b.top + 1, recruitInNav: !!ft.querySelector("#recruitBtn"), bottom: b.bottom, w: b.w, bottom12: b.bottom >= H * (1 - EDGE) && b.top < H, wide: b.w >= W * WIDE, tabs: items.length, oneRow };
  }
  return out;
}, { EDGE, WIDE });

function judge(tag, c) {
  check(`${tag}: game surface canvas#cv visible`, c.canvas);
  check(`${tag}: header#dgcHeader[data-game-chrome=header] visible`, !!c.header);
  if (c.header) {
    check(`${tag}: header top edge in top 12%`, c.header.top12, `top ${Math.round(c.header.top)}px`);
    check(`${tag}: scene keeps clear of the header (--dgc-top)`, c.header.clear);
    check(`${tag}: focus-lock toggle sits top-right inside the header`, c.header.lockTR);
    check(`${tag}: header ≥70% of view wide`, c.header.wide, `${Math.round(c.header.w)}px`);
    check(`${tag}: header carries resources/identity (wood/food/stone/jade, flame Lv, population)`, c.header.resources && c.header.text);
  }
  check(`${tag}: footer tabs nav#dgcTabs[data-game-chrome=footer] visible`, !!c.footer);
  if (c.footer) {
    check(`${tag}: footer bottom edge in bottom 12%`, c.footer.bottom12, `bottom ${Math.round(c.footer.bottom)}px of ${H}`);
    check(`${tag}: footer ≥70% wide`, c.footer.wide, `${Math.round(c.footer.w)}px`);
    check(`${tag}: footer has 2–5 tabs on one row`, c.footer.tabs >= 2 && c.footer.tabs <= 5 && c.footer.oneRow, `${c.footer.tabs} tabs, oneRow ${c.footer.oneRow}`);
    check(`${tag}: status strip keeps clear of the footer (--dgc-bottom)`, c.footer.clear);
    check(`${tag}: no action in the nav (recruit lives on the stage)`, !c.footer.recruitInNav);
  }
}

// (0) shared lib by URL, MD5-pinned, no vendored copy
const html = LIVE ? await (await fetch(LIVE_URL)).text() : readFileSync(join(ROOT, "index.html"), "utf8");
check("index.html loads the shared lib by URL", html.includes(`<script src="${LIB_URL}"></script>`));
const vendored = readdirSync(ROOT, { recursive: true }).filter((f) => !String(f).includes("node_modules") && /dawn-game-chrome/.test(String(f)));
check("no vendored dawn-game-chrome copy in the repo", vendored.length === 0, vendored.join(", "));
const libMd5 = createHash("md5").update(Buffer.from(await (await fetch(LIB_URL)).arrayBuffer())).digest("hex");
check("shared lib bytes match the pinned MD5", libMd5 === LIB_MD5, `${libMd5} != ${LIB_MD5}`);

const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.lock());
  console.log(`game chrome @ ${W}×${H} — ${base}`);
  judge("first screen", await chrome(page));

  // (iii) chrome keeps framing the pinned stage: lock on + a tab sheet open
  await page.click("#titleEnter", { force: true });   // 入村: round start auto-locks the stage
  await page.waitForTimeout(300);
  judge("in play", await chrome(page));
  const lk = await page.evaluate(() => window.FIREANDHOPE.lock().locked());
  const lib = await page.evaluate(() => !!window.DawnGameChromeMounted && document.querySelectorAll("[data-game-chrome=header]").length === 1 && document.querySelectorAll("[data-game-chrome=footer]").length === 1);
  check("chrome mounted by the shared lib, exactly one header + one footer", lib);
  await page.click('#dgcTabs button[data-tab="build"]');
  await page.waitForTimeout(250);
  const sheetOpen = await page.evaluate(() => !document.getElementById("sheet").hidden && document.querySelector('#dgcTabs [data-tab="build"]').getAttribute("aria-current") === "page");
  check("lock on + build sheet open, 建築 tab current", lk && sheetOpen, `locked ${lk}, sheet ${sheetOpen}`);
  judge("locked + sheet open", await chrome(page));
  // (iv) 村 (home) tab closes the sheet and becomes current
  await page.click('#dgcTabs button[data-tab="home"]');
  await page.waitForTimeout(150);
  const home = await page.evaluate(() => document.getElementById("sheet").hidden && document.querySelector('#dgcTabs [data-tab="home"]').getAttribute("aria-current") === "page");
  check("村 tab closes the sheet and is current", home);
  const fab = await page.evaluate(() => { const b = document.getElementById("recruitBtn"), r = b.getBoundingClientRect(), sc = document.getElementById("sceneBox").getBoundingClientRect();
    return !!b.closest("#sceneBox") && r.width >= 44 && r.height >= 44 && r.bottom <= sc.bottom - 107 * sc.width / 720; });   // above the roofline (ground 62 + tallest building 45 canvas units)
  check("recruit action is a ≥44px button on the stage, above the roofline", fab);
  // badge rides the 紀年 tab
  const badge = await page.evaluate(() => document.getElementById("inboxBadge").closest('#dgcTabs [data-tab="ages"]') !== null);
  check("inheritance inbox badge sits on the 紀年 tab", badge);
  // language switch relabels the lib tabs and keeps the badge
  await page.evaluate(() => { document.querySelector('.langseg button[data-lang="en"]').click(); });
  const en = await page.evaluate(() => ({ t: document.querySelector('#dgcTabs [data-tab="jobs"]').getAttribute("aria-label"), b: !!document.querySelector('#dgcTabs [data-tab="ages"] #inboxBadge') }));
  check("language switch relabels the tabs (glyph face, words in aria-label), badge survives", /Crew/.test(en.t) && en.b, JSON.stringify(en));
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
} finally {
  await browser.close();
  if (server) server.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
