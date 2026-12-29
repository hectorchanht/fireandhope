---
title: Move the copied test harness into one module
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D4)
---

dup-sweep went from 15 clones / 237 lines at `834279d` to 27 / 375 at `7b37966`, one commit later. All clones are in `tests/`. Ten suites carry their own copy of the static server, and `check()` and the page-opening code are repeated as well. The sweep's own state file holds 15 as this repo's low-water mark, so 27 is growth by its rule.

**Evidence:** `tests/{buttons,difficulty,economy,focus-lock,game-chrome,icon-law,modal,popup,progression,resilience}.test.mjs` (`createServer`); largest pair `tests/modal.test.mjs:8` = `tests/popup.test.mjs:9`, 29 lines; `agent-board/dup-sweep-state.json:113`

**Fix:** Create one local helper module (server, check, open, summary). Consider the shared `@dawn-studio/test-kit` for page-error and overflow checks, but its own audit (D2, 2026-12-22) says the documented version is not installable from npm, so check that first.

**Done when:** dup-sweep reports fewer than 15 clones and `npm test` has the same check counts.
