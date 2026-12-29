---
title: Update the workflow action majors
created: 2026-12-29
severity: low
source: .planning/audits/drift-2026-12-29.md (D12)
---

`actions/checkout@v4` and `actions/setup-node@v4` target Node 20. GitHub forces them onto Node 24 and warns about it.

**Evidence:** `.github/workflows/dawn-publish.yml:16-17`; annotation on run 52416376115

**Fix:** The workflow comes from the shared Dawn Publish tool, so change it there and re-sync.

**Done when:** A run on `main` has no Node 20 annotation.
