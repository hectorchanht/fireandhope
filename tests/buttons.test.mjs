// Fire and Hope 薪火 seam test — BUTTONS LOOK CLICKABLE, ONE SOURCE (conv-676; design-lint T36). Exit 1 if broken:
//   (i)   only the .btn block in index.html paints a button (fill, border, shadow); any other class or #id that does is bespoke
//   (ii)  every .btn variant worn in the markup or the script has a rule, so no button ships unstyled
//   (iii) at 320×640, in light and dark, every visible button on every surface shows a fill, border, shadow or icon
//
//   node tests/buttons.test.mjs [--live] [--shots=DIR]
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const LIVE = process.argv.includes("--live");
const SHOTS = (process.argv.find((a) => a.startsWith("--shots=")) || "").slice(8);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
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

// ---- (i) + (ii) the stylesheet
const html = LIVE ? await (await fetch(base, { cache: "no-store" })).text() : readFileSync(join(ROOT, "index.html"), "utf8");
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1].replace(/\/\*[\s\S]*?\*\//g, "");
const tags = [...html.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
// controls with a look of their own as a group, not single buttons: goal pills; the first-guide state of the ± stepper
const GROUP = new Set(["gpill", "ftue-pulse"]);
const worn = new Set(), ids = new Set();
for (const t of tags) {
  for (const c of ((t.match(/class=["']([^"']*)/) || [])[1] || "").split(/\s+/)) if (/^[\w-]+$/.test(c) && !GROUP.has(c)) worn.add(c);
  const id = (t.match(/\bid=["']([\w-]+)/) || [])[1]; if (id) ids.add(id);
}
const PAINT = /(^|;)\s*(background(-color|-image)?|border(-(top|right|bottom|left|color|style))?|box-shadow)\s*:(?!\s*(none|0|transparent|inherit)\s*(;|$))/;
const bespoke = [], ruled = new Set();
for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const sel of m[1].split(",")) {
  const last = sel.trim().split(/[\s>+~]+/).pop();
  if (/::/.test(last)) continue;
  const cls = [...last.matchAll(/\.([\w-]+)/g)].map((x) => x[1]), id = (last.match(/#([\w-]+)/) || [])[1];
  if (cls.some((c) => /^btn(-|$)/.test(c)) && !id) { cls.forEach((c) => ruled.add(c)); continue; }
  if (/:focus/.test(last) || !PAINT.test(m[2])) continue;
  if (ids.has(id) || cls.some((c) => worn.has(c))) bespoke.push(sel.trim());
}
check(`${tags.length} buttons read, and the .btn block paints them all`, tags.length > 25 && !bespoke.length, bespoke.join(" | "));
const noRule = [...worn].filter((c) => /^btn(-|$)/.test(c) && !ruled.has(c));
check("every .btn variant in use has a rule", ruled.has("btn") && !noRule.length, noRule.join(", "));

// ---- (iii) what a player sees
const STATES = [
  ["title", () => {}],
  ["village", () => document.getElementById("titleEnter").click()],
  ["jobs, first guide", () => window.FIREANDHOPE.openTab("jobs")],
  ["build, poor", () => window.FIREANDHOPE.openTab("build")],
  ["guide 3", () => { const S = window.FIREANDHOPE.state(); S.ftueDone = true; S.jobs = { idle: 2, wood: 1, food: 0, stone: 0, jade: 0 }; S.res.food = 400; S.guideStep = 3; }],
  ["build, rich", () => { const S = window.FIREANDHOPE.state(); S.guideDone = true; S.age = 2; Object.assign(S.res, { wood: 4000, food: 4000, stone: 3999, jade: 88 }); }],
  ["ages", () => window.FIREANDHOPE.openTab("ages")],
  ["hungry", () => { window.FIREANDHOPE.closeTab(); const S = window.FIREANDHOPE.state(); S.jobs = { idle: 2, wood: 1, food: 0, stone: 0, jade: 0 }; S.res.food = 0; }],
  ["settings", () => document.getElementById("gearBtn").click()],
  ...["info", "off", "lose", "gen", "cer"].map((v) => [v + " sheet", v]),
];
const weak = () => {
  const cx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const f = (v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  const behind = (el) => { const st = []; for (let p = el; p; p = p.parentElement) { const s = getComputedStyle(p); st.push(rgba(s.backgroundColor)); if (st.at(-1)[3] >= .99) break; } return st.reverse().reduce((b, c) => over(c, b), [255, 255, 255, 1]); };
  const seen = [...document.querySelectorAll("button")].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 1);
  return { n: seen.length, weak: seen.filter((e) => {
    const s = getComputedStyle(e), b = behind(e.parentElement);
    return !(ratio(over(rgba(s.backgroundColor), b), b) >= 1.2 || (parseFloat(s.borderTopWidth) >= 1 && s.borderTopStyle !== "none" && ratio(over(rgba(s.borderTopColor), b), b) >= 1.2)
      || s.boxShadow !== "none" || /underline/.test(s.textDecorationLine) || e.querySelector("svg, .gfall, [data-gl]") || e.matches("[data-gl]"));
  }).map((e) => (e.id || e.className) + "「" + e.textContent.trim().slice(0, 16) + "」") };
};
const browser = await chromium.launch();
await Promise.all(["light", "dark"].map(async (colorScheme) => {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, reducedMotion: "reduce", colorScheme });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(base, { waitUntil: "load" });
  await page.waitForFunction(() => window.FIREANDHOPE && window.FIREANDHOPE.state);
  for (const [name, go] of STATES) {
    if (typeof go === "string") await page.evaluate((v) => { document.querySelectorAll(".veil.on").forEach((x) => x.classList.remove("on")); document.getElementById(v + "Veil").classList.add("on"); }, go);
    else await page.evaluate(go);
    await page.waitForTimeout(330); // one 250 ms tick
    const r = await page.evaluate(weak);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${colorScheme}-${name.replace(/[^a-z0-9]+/gi, "-")}.png`) });
    check(`${colorScheme} ${name}: all ${r.n} buttons look clickable`, r.n > 0 && !r.weak.length, r.weak.join(", "));
  }
  check(`${colorScheme}: no page errors`, !errors.length, errors.join(" | "));
  await ctx.close();
}));
await browser.close();
if (server) server.close();
console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
