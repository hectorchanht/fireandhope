// Fire and Hope 薪火 — who is counted by the analytics, and what is sent (coverage burn 2027-01-01). Exit 1 if broken.
// The repo's page is served under the live address inside the browser, and the sender is replaced, so nothing leaves the machine.
//   - the live address counts a visit, with no address, no profile and no account in it
//   - a local run, a preview, Do-Not-Track and the opt-out send nothing
//   - the suites themselves are never counted, also with --live
//
//   node tests/analytics.test.mjs [--webkit]   (no --live: it would test the same page)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, browser, check, ready, watchErrors, finish } from "./helpers/game.mjs";

const LIVE_ADDRESS = "https://fireandhope.dawnstudio.app/", html = readFileSync(join(ROOT, "index.html"), "utf8");
async function visit(url, { counted = true, seed = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, counted });
  await ctx.route(new URL(url).origin + "/**", (r) => r.request().url() === url ? r.fulfill({ contentType: "text/html", body: html }) : r.fulfill({ status: 404, body: "" }));
  let leaked = 0;
  await ctx.route(/posthog\.com/, (r) => { leaked++; return r.abort(); });
  await ctx.addInitScript((kv) => {
    for (const k in kv) localStorage.setItem(k, kv[k]);
    window.__sent = [];
    navigator.sendBeacon = (to, blob) => { window.__sent.push(blob.text().then((t) => ({ to, ...JSON.parse(t) }))); return true; };
  }, seed);
  const page = await ctx.newPage(), errors = watchErrors(page);
  await page.goto(url, { waitUntil: "load" }); await ready(page);
  await page.evaluate(() => DA.flush());
  const sent = await page.evaluate(() => Promise.all(window.__sent)), id = await page.evaluate(() => localStorage.getItem("dawn-anon-id"));
  await ctx.close();
  return { events: sent.flatMap((s) => s.batch), id, errors, leaked };
}

const live = await visit(LIVE_ADDRESS), first = live.events[0], p = first ? first.properties : {};
check("the live game counts a visit as this game", live.events.length === 1 && first.event === "session_start" && p.game === "fireandhope" && p.product_type === "game", JSON.stringify(live.events));
check("what is sent hides the address, makes no profile, and carries only a random id", p.$ip === "0.0.0.0" && p.$geoip_disable === true && p.$process_person_profile === false && /^[0-9a-f-]{36}$/.test(first?.distinct_id) && first.distinct_id === live.id, JSON.stringify(first));
const quiet = {
  "a local run": await visit("http://127.0.0.1:4173/"),
  "a preview": await visit("https://abc123.fireandhope.pages.dev/"),
  "the opt-out": await visit(LIVE_ADDRESS, { seed: { "dawn-analytics-off": "1" } }),
  "Do-Not-Track (every page these suites open)": await visit(LIVE_ADDRESS, { counted: false }),
};
for (const [who, v] of Object.entries(quiet)) check(`${who}: nothing is sent and no id is made`, v.events.length === 0 && v.id === null, JSON.stringify(v));
const all = [live, ...Object.values(quiet)];
check("nothing reached the real analytics server, no page errors", all.every((v) => v.leaked === 0 && v.errors.length === 0), JSON.stringify(all.map((v) => [v.leaked, v.errors])));
await finish();
