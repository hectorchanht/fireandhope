# Rulings and their guards

One line per ruling: what was ruled, and the test or written rule that fails if it regresses.

- **JadeFall series label** (Hector 2026-11-30 系列總名定案, commit b71d887): series name first, game name after (`JadeFall 系列 — 薪火 Fire and Hope`) in title, og/twitter title, manifest name/description and README (`README.md` zh and `README.en.md`, since conv-678). Guard: `tests/series-label.test.mjs`, first step of `npm test` in `tests/`.
  - Verified 2026-12-28: 10/10 pass on the repo and on the live site. Each of the 10 checks was broken once in a scratch copy, and each time the suite exited 1 naming that check.
  - Limit: the guard only fails when someone runs it. No CI workflow runs `tests/`, and a push to `main` deploys, so run `node tests/series-label.test.mjs` (no install needed) before pushing a change to `index.html`, `manifest.webmanifest` or either README. Closing this is todo `2026-12-29-d01-ci-never-runs-tests.md`.
