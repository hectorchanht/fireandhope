// Fire and Hope 薪火 — what each building and legacy really does, the stone and jade chain, and what is promised = what is paid
// (coverage burn 2027-01-01). Exit 1 if broken. The expected numbers are written out here, not read from the game.
//   - all 6 buildings through their real buttons: both prices, the next price, the effect on the rate and on the card
//   - 拾玉 from locked to paid; a building that needs stone when there is only wood
//   - each of the 5 legacies lifts its own rate and no other
//   - a fast double tap on a legacy, damaged saves, the offline report and the starter pack when the storage is full
//
// knownBug() = a product bug this suite found and does not fix (see helpers/game.mjs).
//
//   node tests/buildings.test.mjs [--webkit]   local static server on the repo
//   node tests/buildings.test.mjs --live       https://fireandhope.dawnstudio.app/
import { check, knownBug, near, open, saveOf, SAVE, WALLET, state, set, click, jobs, res, finish } from "./helpers/game.mjs";

const rates = (page) => page.evaluate(() => window.FIREANDHOPE.rates());
const refresh = (page) => page.evaluate(() => render());
const bld = (o) => ({ hut: 0, lumber: 0, farm: 0, quarry: 0, store: 0, jadework: 0, ...o });
const card = (page, id) => page.evaluate((id) => {
  const b = document.querySelector(`[data-bld="${id}"]`), c = b.closest(".bcard");
  return { disabled: b.disabled, cur: c.querySelector(".cur").textContent, price: [...c.querySelectorAll(".costp")].map((e) => e.textContent.trim()).join(" ") };
}, id);

// --- every building: price, next price, effect
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({}) });
  // id, first price, second price, what one does (rate or limit), the total printed on the card
  const TABLE = [
    ["hut", { wood: 20 }, { wood: 31 }, ["popCap", 5, 8], "8"],
    ["lumber", { wood: 55 }, { wood: 94 }, ["wood", 0.8, 1.04], "×1.3"],
    ["farm", { wood: 40, stone: 10 }, { wood: 68, stone: 17 }, ["food", 0.65, 0.845], "×1.3"],
    ["quarry", { wood: 70 }, { wood: 119 }, ["stone", 0.5, 0.65], "×1.3"],
    ["store", { wood: 45, stone: 25 }, { wood: 75, stone: 42 }, ["cap", 1000, 1800], "1800"],
    ["jadework", { wood: 60, stone: 90 }, { wood: 108, stone: 162 }, ["jade", 0.09, 0.144], "×1.6"],
  ];
  const measure = (what) => page.evaluate((w) => w === "popCap" ? popCap() : w === "cap" ? cap("jade") : window.FIREANDHOPE.rates()[w] + (w === "food" ? 0.12 * popTotal() : 0), what);
  for (const [id, first, second, [what, before, after], total] of TABLE) {
    await set(page, { bld: bld({}), jobs: jobs({ wood: 1, food: 1, stone: 1, jade: 1 }), res: res({ wood: 500, food: 400, stone: 500 }), age: 0 });
    await refresh(page);
    const m0 = await measure(what);
    // one synchronous step, so no production slips in between
    const paid = await page.evaluate((id) => { const S = window.FIREANDHOPE.state(), a = { ...S.res }; document.querySelector(`[data-bld="${id}"]`).click(); return { wood: a.wood - S.res.wood, stone: a.stone - S.res.stone, n: S.bld[id] }; }, id);
    const m1 = await measure(what), c = await card(page, id), next = Object.values(second).join(" ");
    check(`${id}: costs ${JSON.stringify(first)}, then ${JSON.stringify(second)}; ${what} ${before} -> ${after}; the card says ${total}`,
      paid.n === 1 && near(paid.wood, first.wood) && near(paid.stone, first.stone || 0) && c.price === next && near(m0, before) && near(m1, after) && c.cur === total,
      JSON.stringify({ paid, m0, m1, c }));
  }
  check("no page errors (buildings)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- stone -> jade workshop -> jade
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ idle: 2 }), res: res({ wood: 60, food: 400, stone: 89 }) }) }, { clock: true });
  const before = await card(page, "jadework");
  await click(page, '[data-bld="jadework"]');
  const s0 = await state(page);
  check("玉工坊 one stone short: the button is off and no wood is taken", before.disabled && s0.bld.jadework === 0 && s0.res.wood === 60 && s0.res.stone === 89, JSON.stringify({ before, res: s0.res }));
  await set(page, { res: res({ wood: 60, food: 400, stone: 90 }) });
  await page.clock.runFor(300);
  await click(page, '[data-bld="jadework"]');
  await click(page, '[data-job="jade"][data-d="1"]');
  const s1 = await state(page);
  const printed = await page.evaluate(() => document.querySelector('[data-job="jade"]').closest(".job").querySelector(".grow").textContent);
  await page.clock.runFor(10000);
  const s2 = await state(page);
  check("玉工坊 built: 拾玉 opens, the card says +0.14/s, and 10 s pays 1.44 jade", s1.jobs.jade === 1 && s1.jobs.idle === 1 && printed.includes("+0.14/s") && near(s2.res.jade - s1.res.jade, 1.44, 0.04), JSON.stringify({ printed, j1: s1.res.jade, j2: s2.res.jade }));
  check("no page errors (jade)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- legacies
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ wood: 1, food: 1, stone: 1, jade: 1 }), bld: bld({ jadework: 1 }) }) });
  const gross = async () => { const r = await rates(page); return { wood: r.wood, food: r.food + 0.48, stone: r.stone, jade: r.jade }; };
  await set(page, { legacies: [] });
  const r0 = await gross(), wrong = [];
  for (const id of ["all", "wood", "food", "stone", "jade"]) {
    await set(page, { legacies: [id] });
    const r = await gross(), pct = await page.evaluate((id) => Object.values(LEGACIES.find((l) => l.id === id).mult)[0], id);
    const lifted = Object.keys(r0).filter((k) => !near(r[k], r0[k])), want = id === "all" ? ["wood", "food", "stone", "jade"] : [id];
    if (!(pct > 0) || JSON.stringify(lifted) !== JSON.stringify(want) || !want.every((k) => near(r[k], r0[k] * (1 + pct)))) wrong.push({ id, pct, lifted });
  }
  check("each legacy lifts its own rate by its printed percentage and no other", wrong.length === 0, JSON.stringify(wrong));

  await set(page, { legacies: [], pendingPicks: 1 });
  await click(page, "#titleEnter");
  await page.evaluate(() => window.FIREANDHOPE.openInbox());
  await page.click("#pickRitual", { timeout: 2000 }).catch(() => {});
  await page.dblclick(".pick");
  const s = await state(page);
  check("a fast double tap on a legacy takes one, not two", s.legacies.length === 1 && s.pendingPicks === 0, JSON.stringify(s.legacies));
  check("no page errors (legacies)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

// --- damaged or older saves
{
  const older = JSON.parse(saveOf({ gen: 4, res: res({ wood: 50, food: 400 }), bld: bld({ hut: 2 }) }));
  for (const k of ["lost", "starveT", "starved", "guideStep", "guideDone", "totalBuilt"]) delete older[k];
  const a = await open({ [SAVE]: JSON.stringify(older) });
  const s = await state(a.page);
  check("a save from before 長冬 and the guide keeps its village and gets the new fields", s.gen === 4 && s.bld.hut === 2 && s.lost === false && s.starved === 0 && s.guideDone === true && a.errors.length === 0, JSON.stringify(s));
  await a.ctx.close();

  const noJade = JSON.parse(saveOf({ jobs: { idle: 1, wood: 2, food: 0, stone: 0 }, bld: { hut: 2, lumber: 0, farm: 0, quarry: 0, store: 0 } }));
  delete noJade.res.jade;
  const b = await open({ [SAVE]: JSON.stringify(noJade) });
  await b.page.waitForTimeout(600);
  const n = await b.page.evaluate(() => ({ pop: popTotal(), food: window.FIREANDHOPE.state().res.food, jade: window.FIREANDHOPE.state().res.jade, pill: document.getElementById("popPill").textContent }));
  knownBug("a save with no entry for one job, building or resource reads it as 0 (now jade becomes NaN)", n.pop === 3 && n.food > 0 && n.jade === 0, JSON.stringify({ ...n, pop: String(n.pop), food: String(n.food), jade: String(n.jade) }));
  await b.ctx.close();
}

// --- promised = paid when the storage is full
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ jobs: jobs({ idle: 1, wood: 2 }), res: res({ wood: 990, food: 400 }), lastSeen: Date.now() - 600 * 1000 }) });
  const r = await page.evaluate(() => ({ wood: window.FIREANDHOPE.state().res.wood, said: document.querySelector("#offGains .mono").textContent }));
  check("10 min away with 10 places left: the store fills to 1000", r.wood === 1000, JSON.stringify(r));
  knownBug("the offline report prints the wood that was stored (+10), not what did not fit", r.said === "+10", JSON.stringify(r));
  check("no page errors (full storage)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}
{
  const { ctx, page, errors } = await open({ [SAVE]: saveOf({ res: res({ wood: 1000, food: 400, stone: 1000 }) }) });
  await click(page, "#btnBuyStarter");
  const s = await state(page), stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), WALLET);
  check("the pack bought with a full store: 薪火 and skin are paid and saved", s.kindling === 200 && stored.kindling === 200 && stored.starterPackOwned === true && stored.skinsOwned.length === 1, JSON.stringify(stored));
  knownBug("the pack's 50 wood and 30 stone are not lost when the store is full", s.res.wood >= 1050 && s.res.stone >= 1030, JSON.stringify(s.res));
  check("no page errors (pack)", errors.length === 0, errors.join(" | "));
  await ctx.close();
}

await finish();
