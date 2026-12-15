// Fire and Hope 薪火 seam test — Dawn game chrome (Dawn-Design §7, conv-482; design-lint T21). Exit 1 if broken:
//   (i)   the game surface (canvas#cv) is framed by a HEADER along the top edge — header[data-game-chrome=header],
//         top edge in the top 12% of a 360×740 phone view, ≥70% of the view wide, carrying the resources/identity
//         (wood/food/stone/jade, flame level, population)
//   (ii)  FOOTER TABS along the bottom edge — nav#tabbar[data-game-chrome=footer], bottom edge in the bottom 12%,
//         ≥70% wide, ≥2 tab buttons on ONE row (primary nav, not a menu button)
//   (iii) the chrome keeps framing the pinned stage (GAME FOCUS LOCK): with the focus lock on and a tab sheet open,
//         header and footer tabs are still visible in place
//
//   node tests/game-chrome.test.mjs           local static server on the repo
//   node tests/game-chrome.test.mjs --live    https://fireandhope.dawnstudio.app/
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const LIVE_URL = "https://fireandhope.dawnstudio.app/";
const W = 360, H = 740, EDGE = 0.12, WIDE = 0.7;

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
  const cv = document.getElementById("cv"), hd = document.querySelector("header[data-game-chrome=header]"), ft = document.querySelector("nav#tabbar[data-game-chrome=footer]");
  const out = { canvas: vis(cv), header: null, footer: null };
  if (hd && vis(hd)) {
    const b = box(hd), t = hd.innerText || "";
    out.header = { top: b.top, w: b.w, inStage: hd.closest("#sceneBox") === cv.parentElement, top12: b.top <= H * EDGE && b.bottom > 0, wide: b.w >= W * WIDE,
      resources: ["rWood", "rFood", "rStone", "rJade", "flameLv", "popPill"].every((id) => hd.querySelector("#" + id) && vis(document.getElementById(id))), text: t.trim().length > 0 };
  }
  if (ft && vis(ft)) {
    const b = box(ft), items = [...ft.querySelectorAll(":scope > button")].filter(vis).map(box);
    const oneRow = items.length >= 2 && items.every((x) => Math.min(x.bottom, items[0].bottom) - Math.max(x.top, items[0].top) >= 0.5 * Math.min(x.h, items[0].h));
    out.footer = { bottom: b.bottom, w: b.w, bottom12: b.bottom >= H * (1 - EDGE) && b.top < H, wide: b.w >= W * WIDE, tabs: items.length, oneRow };
  }
  return out;
}, { EDGE, WIDE });

function judge(tag, c) {
  check(`${tag}: game surface canvas#cv visible`, c.canvas);
  check(`${tag}: header[data-game-chrome=header] visible`, !!c.header);
  if (c.header) {
    check(`${tag}: header sits on the stage, top edge in top 12%`, c.header.inStage && c.header.top12, `top ${Math.round(c.header.top)}px`);
    check(`${tag}: header ≥70% of view wide`, c.header.wide, `${Math.round(c.header.w)}px`);
    check(`${tag}: header carries resources/identity (wood/food/stone/jade, flame Lv, population)`, c.header.resources && c.header.text);
  }
  check(`${tag}: footer tabs nav#tabbar[data-game-chrome=footer] visible`, !!c.footer);
  if (c.footer) {
    check(`${tag}: footer bottom edge in bottom 12%`, c.footer.bottom12, `bottom ${Math.round(c.footer.bottom)}px of ${H}`);
    check(`${tag}: footer ≥70% wide`, c.footer.wide, `${Math.round(c.footer.w)}px`);
    check(`${tag}: footer has 2–5 tabs on one row`, c.footer.tabs >= 2 && c.footer.tabs <= 5 && c.footer.oneRow, `${c.footer.tabs} tabs, oneRow ${c.footer.oneRow}`);
  }
}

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
  await page.click('#tabbar button[data-tab="build"]');
  await page.waitForTimeout(250);
  const sheetOpen = await page.evaluate(() => !document.getElementById("sheet").hidden);
  check("lock on + build sheet open", lk && sheetOpen, `locked ${lk}, sheet ${sheetOpen}`);
  judge("locked + sheet open", await chrome(page));
  check("no page errors", errors.length === 0, errors.join(" | "));
  await ctx.close();
} finally {
  await browser.close();
  if (server) server.close();
}
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
