---
title: Refresh platform-stores.json and stop serving it
created: 2026-12-29
severity: low
source: .planning/audits/drift-2026-12-29.md (D10)
---

All five line references are stale (826, 910, 911, 911, 1677; the keys are now at 909, 659, 645, 645, 658). The file is also served publicly (HTTP 200) although it only describes internal tooling. It holds no secret.

**Evidence:** `platform-stores.json:4-8`; `index.html:645`, `:658-659`, `:909`; `_routes.json:20`; `dawn-publish.json:4`

**Fix:** Re-draft with the platform-separation gate, list the file under `private` in `dawn-publish.json`, then run `sync`.

**Done when:** References match the code and the live path answers 404.
