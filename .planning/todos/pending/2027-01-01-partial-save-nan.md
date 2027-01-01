---
title: A save with a missing inner entry turns a resource into NaN
created: 2027-01-01
severity: low
source: .planning/audits/coverage-2027-01-01.md (bug 3)
---

`load()` fills in missing top-level fields only. A save without `res.jade` / `jobs.jade` / `bld.jadework` makes jade NaN. No released version is known to have written such a save; the risk is the next job, building or resource added to the game, which every existing save will lack.

**Evidence:** `load()` in `index.html`; `tests/buildings.test.mjs`

**Fix:** Merge `res`, `jobs` and `bld` entry by entry with `freshState()`.

**Done when:** The matching `knownBug()` in `tests/buildings.test.mjs` is turned into a passing `check()`.
