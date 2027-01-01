// Fire and Hope 薪火 seam test — ONE RESIDENT MAIN BUTTON that is never dead (Supercell quality gate S1/S4). Exit 1 if broken:
//   (a) the button on the scene is disabled in any state: can recruit, village full, short of grain
//   (b) it recruits when it can; full, it opens 建築 and points at the hut; short of grain, it opens 分工; neither spends anything
//   (c) its sign does not change with what it does, or its words do not say it
//   (d) buying the pack wears the colour of the main button
//   node tests/main-button.test.mjs [--live]
import { open, check, finish, saveOf, SAVE } from "./helpers/game.mjs";

const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) });
const buy = await page.evaluate(() => { const c = (id) => getComputedStyle(document.getElementById(id)).backgroundColor; return { buy: c("btnBuyStarter"), play: c("titleEnter") }; });
check("(d) the shop button does not wear the main colour", buy.buy !== buy.play, JSON.stringify(buy));
await page.evaluate(() => document.getElementById("titleEnter").click());   // it breathes, so a real tap never finds it still
await page.waitForTimeout(600);

const seen = {};
for (const [name, jobs, food] of [["recruit", 3, 400], ["full", 5, 400], ["grain", 3, 5]]) {
  await page.evaluate(([jobs, food]) => { const g = window.FIREANDHOPE, S = g.state(); g.closeTab(); S.bld.hut = 0; S.jobs = { idle: jobs, wood: 0, food: 0, stone: 0, jade: 0 }; S.res.food = food; }, [jobs, food]);
  await page.waitForTimeout(1300);   // the next tick repaints the button
  const r = await page.evaluate(() => {
    const S = window.FIREANDHOPE.state(), b = document.getElementById("recruitBtn");
    const before = { off: b.disabled, sign: b.querySelector("svg") && b.querySelector("svg").dataset.glyph, say: b.getAttribute("aria-label") };
    b.click();
    const tab = document.querySelector("#dgcTabs [aria-current=page]");
    return { ...before, idle: S.jobs.idle, food: S.res.food, tab: tab && tab.dataset.tab };
  });
  await page.waitForTimeout(150);
  r.points = await page.evaluate(() => !!document.querySelector(".bcard.dilemma-hl [data-bld=hut]"));
  seen[name] = r;
  check(`(a) ${name}: the button works`, !r.off, JSON.stringify(r));
}
check("(b) can recruit: one more villager, grain paid", seen.recruit.idle === 4 && seen.recruit.food < 400 - 29, JSON.stringify(seen.recruit));
check("(b) full: opens 建築 at the hut, nothing spent", seen.full.tab === "build" && seen.full.points && seen.full.idle === 5 && seen.full.food > 395, JSON.stringify(seen.full));
check("(b) short of grain: opens 分工, nothing spent", seen.grain.tab === "jobs" && seen.grain.idle === 3 && seen.grain.food > 3, JSON.stringify(seen.grain));
check("(c) three signs, three sentences", new Set(Object.values(seen).map((r) => r.sign)).size === 3 && new Set(Object.values(seen).map((r) => r.say)).size === 3, JSON.stringify(seen));
check("no page errors", errors.length === 0, errors.join(" | "));
await ctx.close();
await finish();
