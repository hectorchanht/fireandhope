---
title: Fix the five pinned known bugs
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D6)
---

The coverage audits pin five product bugs with `knownBug()`, but the repo had no todo for them. (1) Sleep with the game open pays almost nothing. (2) Relighting a lost winter village keeps its ceremonies. (3) Ceremonies follow the player across a difficulty switch. (4) A lost village gains generations while away. (5) English shows `Gen 1 代`.

**Evidence:** `.planning/audits/coverage-2026-12-28.md` (Bugs 1-5); this run: progression 3 known bugs, resilience 2 known bugs

**Fix:** Fix 2 and 3 together (`CERQ` is not cleared), 4 in the offline block, 5 in `T()`. Bug 1 needs the owner to say whether an open but hidden game should pay.

**Done when:** Each `knownBug()` marker is turned into a passing `check()`.
