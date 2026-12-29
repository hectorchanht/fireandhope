---
title: Find why icon-law sometimes times out at page open
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D13)
---

One of 5 local runs of `icon-law.test.mjs` died on a 30 s timeout waiting for `window.FIREANDHOPE.state`; the other 4 gave 224 passed. The exception ends the suite, so the remaining checks never report.

**Evidence:** `tests/icon-law.test.mjs:48`. Ruled out as the sole cause: any one of the three shared libs failing to load (the game API still appears).

**Fix:** On a timeout, log failed requests, page errors and the page state, so the next failure explains itself. Fix the cause it shows; do not only add a retry. Best done before D1 makes the suite a required check.

**Done when:** The cause is written down and 20 runs in a row pass.
