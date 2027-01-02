// Proves a test suite can fail: breaks index.html one line at a time in a temp copy and runs the suite on each copy.
// The repo itself is never changed. Exit 1 if a break goes unnoticed, or if the suite fails on the unbroken page.
//   node tools/mutation-check.mjs            suite "world"
//   node tools/mutation-check.mjs <suite>    tests/<suite>.test.mjs; add its breaks to BREAKS first
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// suite -> [what is broken, exact text (must occur once in index.html), replacement]
const BREAKS = {
  world: [
    ["flame tier boundary", "lv <= 5 ? 2", "lv <= 6 ? 2"],
    ["floating yield is not the real rate", "(bv*2.4)", "(bv*2)"],
    ["no wood reaches the fire", "FUELRUNS++;", ""],
    ["worn skin is not drawn", "if (S.equippedSkin === SKIN_ID){ cx.fillStyle", "if (false){ cx.fillStyle"],
    ["hut limit", "Math.min(8, S.bld.hut)", "Math.min(6, S.bld.hut)"],
    ["ceremony goes on after leaving", "cerTimers.forEach(clearTimeout); cerTimers = [];   /*", "/*"],
    ["starter pack pays twice", "if (S.starterPackOwned) return false;", ""],
    ["a new audio context per sound", "if (!AC) AC = new", "AC = new"],
    ["tester mode cannot be cleared", "try{localStorage.removeItem(FLAG);}catch(e){}", ""],
    ["canvas does not follow its box", "if (cv.height !== h) cv.height = h;", ""],
    ["age bonus misprinted", "value:Math.round((a.bonus||0)*100)", "value:Math.round((a.bonus||0)*10)"],
  ],
  buildings: [
    ["price growth of one building", 'cost:{wood:45, stone:25},  grow:1.65', 'cost:{wood:45, stone:25},  grow:1.60'],
    ["a hut gives room for 2", "5 + S.bld.hut*3", "5 + S.bld.hut*2"],
    ["jade workshop weaker than printed", "S.bld.jadework*0.60", "S.bld.jadework*0.50"],
    ["storehouse smaller than printed", "S.bld.store*800", "S.bld.store*700"],
    ["only the first material is checked", "if (S.res[r] < c[r]) return false; return true;", "return S.res[r] >= c[r]; return true;"],
    ["a legacy lifts every rate", "if (L.mult[res]) m *= 1 + L.mult[res];", "for (var q in L.mult) m *= 1 + L.mult[q];"],
    ["jade work stays locked", "S.bld[j.needBld] < 1;\n", "S.bld[j.needBld] < 9;\n"],
    ["the choice stays open after a tap", 'closeVeil("genVeil");\n    beep(740', 'setTimeout(function(){ closeVeil("genVeil"); }, 400);\n    beep(740'],
    ["an older save gets no new fields", "if (d[k] === undefined) continue;", "if (d[k] === undefined && k !== \"starved\") continue;"],
    ["time away pays nothing", "Math.min(cap(r), S.res[r] + gains[r])", "Math.min(cap(r), S.res[r])"],
    ["the pack pays less 薪火", "S.kindling += 200;", "S.kindling += 100;"],
  ],
  analytics: [
    ["counts local runs and previews", "if (window.DA && location.hostname === 'fireandhope.dawnstudio.app')", "if (window.DA)"],
    ["ignores Do-Not-Track", "if (navigator.doNotTrack === '1' || window.doNotTrack === '1') return true;", ""],
    ["lets the address be stored", "$ip: '0.0.0.0',", ""],
    ["makes a person profile", "$process_person_profile: false", "$process_person_profile: true"],
    ["ignores the opt-out", "if (lsGet(lsOff()) === '1') return true;", ""],
  ],
  "kit-controls": [
    ["an overlay is not modal", "v.showModal(); VEILS", "v.show(); VEILS"],
    ["a sheet opens over the title screen", "VEIL_WAIT.push(id); return; }", "}"],
    ["focus is left where the browser puts it", "($(VEIL_FOCUS[id]) || card).focus({ preventScroll:true });", ""],
    ["Escape skips the overlay's own closing", "if (VEILS.indexOf(v.id) < 0 || v.open) return;", "return;"],
    ["a message stays behind the overlay", "if ($(i).parentNode !== host) host.appendChild($(i));", ""],
    ["the keyboard is lost after the last legacy", "if (at === document.body || !at.getClientRects().length)", "if (false)"],
    ["arrows move the radio but not the game", "switchDiff(e.target.value); beep", "beep"],
  ],
  "screen-first": [
    ["a panel opens by itself for a new player", "(function loop(t){ drawScene", "if (ftueActive()) openTab('jobs'); (function loop(t){ drawScene"],
    ["no nudge on the jobs tab", 'tab.classList.toggle("ftue-tab", !el.hidden)', 'tab.classList.toggle("ftue-tab", false)'],
    ["scene shrinks", "canvas#cv{position:absolute;inset:0;width:100%;height:100%}", "canvas#cv{position:absolute;left:0;right:0;bottom:0;width:100%;height:60%!important}"],
    ["language buttons back on the scene", 'wrap.appendChild(view);\n', 'wrap.appendChild(view); $("statusStrip").appendChild(document.querySelector(".langseg"));\n'],
    ["a new resident control", '<div class="genbar">', '<button type="button" id="shopBtn" style="position:absolute;left:8px;top:8px">shop</button><div class="genbar">'],
    ["redeem code rejected", 'if(v==="DAWN222")', 'if(v==="DAWN22X")'],
    ["rates always shown", '.hud.peek .hp .rate,', '.hud .hp .rate,'],
    ["settings button dead", 'openVeil("setVeil");', ''],
  ],
};
const suite = process.argv[2] || "world", breaks = BREAKS[suite];
if (!breaks) { console.error(`no breaks listed for "${suite}"; known: ${Object.keys(BREAKS).join(" ")}`); process.exit(1); }
if (!existsSync(join(ROOT, "tests/node_modules"))) { console.error("run `cd tests && npm ci` first"); process.exit(1); }

const page = readFileSync(join(ROOT, "index.html"), "utf8");
for (const [name, from] of breaks) if (page.split(from).length !== 2) { console.error(`"${name}": its text must occur exactly once in index.html; update BREAKS`); process.exit(1); }

const copy = mkdtempSync(join(tmpdir(), "fireandhope-mutation-"));
let missed = 0;
try {
  cpSync(ROOT, copy, { recursive: true, filter: (p) => ![".git", ".claude", ".codegraph"].includes(basename(p)) || p === ROOT });
  const run = (html) => { writeFileSync(join(copy, "index.html"), html); return spawnSync("node", [`${suite}.test.mjs`], { cwd: join(copy, "tests"), encoding: "utf8" }); };
  const clean = run(page);
  if (clean.status !== 0) { console.error(clean.stdout + clean.stderr); throw new Error("the suite fails on the unbroken page"); }
  console.log("clean page: passes");
  for (const [name, from, to] of breaks) {
    const r = run(page.replace(from, () => to)), hits = r.stdout.split("\n").filter((l) => l.startsWith("  FAIL ")).map((l) => l.slice(7).split(" — ")[0]);
    if (!hits.length) missed++;   // a crash without a named check does not count as noticed
    console.log(`${hits.length ? "caught" : "MISSED"}  ${name}${hits.length ? " -> " + hits.join(" | ") : " " + r.stderr.slice(-300)}`);
  }
} finally { rmSync(copy, { recursive: true, force: true }); }
console.log(`\n${breaks.length - missed} caught, ${missed} missed`);
process.exit(missed ? 1 : 0);
