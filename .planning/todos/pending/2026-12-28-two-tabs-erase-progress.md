---
title: Stop an old tab from overwriting newer progress and the wallet
created: 2026-12-28
severity: high
source: .planning/audits/coverage-2026-12-28.md (bug 6)
---

Two tabs on the game each hold their own state and write all of it every 5 s, on hide and on close. The older tab wins: a pack bought and a hut built in the other tab are gone within 5 s.

**Evidence:** `save()` in `index.html` writes the wallet and the village without reading what is stored; the two "two tabs" `knownBug()` checks in `tests/world.test.mjs`

**Fix:** Let one tab own the save (Web Locks, or a `storage` listener that reloads the state or pauses the older tab). Must be done before real payment is connected.

**Done when:** Both `knownBug()` markers are turned into passing `check()`s.
