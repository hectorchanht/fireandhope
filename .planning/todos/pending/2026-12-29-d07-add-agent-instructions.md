---
title: Add a CLAUDE.md
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D7)
---

There is no `CLAUDE.md` or `AGENTS.md`. Rules an agent must know are spread over README, test headers, CSS comments and `.planning/rulings.md`: a push to `main` is a live deploy, shared libs are loaded by URL and two are pinned by MD5 in tests, a new site file needs an allowlist entry, what `knownBug()` means.

**Evidence:** repo root; `README.md:9-31`; `functions/_middleware.js:1-4`; `tests/game-chrome.test.mjs:26`; `tests/focus-lock.test.mjs:25`; `.planning/rulings.md`

**Fix:** Write a short `CLAUDE.md` that points to those sources instead of copying them.

**Done when:** `CLAUDE.md` exists, and `dawn-publish.mjs check .` still passes (it must not be served).
