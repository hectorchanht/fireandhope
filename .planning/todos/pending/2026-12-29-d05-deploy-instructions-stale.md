---
title: Correct the deploy instructions
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D5)
---

README tells the reader to export an artifact into a dist mirror and push it with `gh-push-dist.py`. Neither the script nor its Python environment exists on this machine, and the git history shows work arriving through branches merged into `main`. Not verified: whether the script still exists on another host, and whether it would drop `tests/`, `functions/` or `.planning/`.

**Evidence:** `README.md:9-13`, `README.en.md:9-13`; `ls ~/workspace/game-sites ~/workspace/venvs/deploy` (no such file); `git log` (`2647fa2`, `834279d`)

**Fix:** Describe the route in use: branch, tests, merge to `main`, Pages deploys, the `dawn-publish` live check. Remove the script, or say where it lives and what it does to files that are not in the dist.

**Done when:** Both READMEs describe steps that work from a fresh clone.
