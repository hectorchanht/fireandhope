---
title: Run the test suites in CI
created: 2026-12-29
severity: high
source: .planning/audits/drift-2026-12-29.md (D1)
---

No workflow runs the 14 test suites. The only workflow is `dawn-publish`, and every push to `main` deploys, so a red suite does not stop or even flag a release. The suites are also chained with `&&`, so one failure (or one network error on a shared lib) hides every later suite.

**Evidence:** `.github/workflows/dawn-publish.yml:19-30` (no `npm test`); `README.md:9`; `tests/package.json:6`; `.planning/audits/coverage-2026-12-21.md` (ETIMEDOUT stopped the chain)

**Fix:** Add a test job on push and pull request that runs each suite, reports all failures, and is required before `main`.

**Done when:** A deliberately broken suite turns the run red on a branch, and the other suites still report.
