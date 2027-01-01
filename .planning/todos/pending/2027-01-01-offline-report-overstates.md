---
title: Offline report prints goods that did not fit in the store
created: 2027-01-01
severity: medium
source: .planning/audits/coverage-2027-01-01.md (bug 1)
---

With 10 places left, 10 minutes away prints +480 wood but stores 10. The game's own rule is that what is printed is what is paid.

**Evidence:** `init` in `index.html`: `gains[r]` is printed, `Math.min(cap(r), ...)` is stored; `tests/buildings.test.mjs`

**Fix:** Print the stored difference, or print both and mark the store as full.

**Done when:** The matching `knownBug()` in `tests/buildings.test.mjs` is turned into a passing `check()`.
