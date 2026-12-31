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
  "screen-first": [
    ["a panel opens by itself for a new player", "(function loop(t){ drawScene", "if (ftueActive()) openTab('jobs'); (function loop(t){ drawScene"],
    ["no nudge on the jobs tab", 'tab.classList.toggle("ftue-tab", !el.hidden)', 'tab.classList.toggle("ftue-tab", false)'],
    ["scene shrinks", "canvas#cv{position:absolute;inset:0;width:100%;height:100%}", "canvas#cv{position:absolute;left:0;right:0;bottom:0;width:100%;height:60%!important}"],
    ["language buttons back on the scene", 'wrap.appendChild(view);\n', 'wrap.appendChild(view); $("statusStrip").appendChild(document.querySelector(".langseg"));\n'],
    ["a new resident control", '<div class="genbar">', '<button type="button" id="shopBtn" style="position:absolute;left:8px;top:8px">shop</button><div class="genbar">'],
    ["redeem code rejected", 'if(v==="DAWN222")', 'if(v==="DAWN22X")'],
    ["rates always shown", '.hud.peek .hp .rate,', '.hud .hp .rate,'],
    ["settings button dead", '$("setVeil").classList.add("on");', ''],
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
