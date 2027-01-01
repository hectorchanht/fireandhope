---
title: Starter pack materials are lost when the store is full
created: 2027-01-01
severity: medium
source: .planning/audits/coverage-2027-01-01.md (bug 2)
---

The pack promises 50 wood and 30 stone. With a full store the player gets 0 of both, without a word, and the pack can be bought only once. No real payment is wired yet.

**Evidence:** `buyStarterPack()` in `index.html` clamps to `cap()`; `tests/buildings.test.mjs`

**Fix:** Owner's choice: let the pack go over the cap (the tick clamps it again, so that needs changing too), keep the rest until there is room, or say so before buying. Settle it before real payment is connected.

**Done when:** The matching `knownBug()` in `tests/buildings.test.mjs` is turned into a passing `check()`.
