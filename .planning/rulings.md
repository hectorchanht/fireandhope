# Rulings and their guards

One line per ruling: what was ruled, and the test or written rule that fails if it regresses.

- **JadeFall series label** (Hector 2026-11-30 系列總名定案, commit b71d887): series name first, game name after (`JadeFall 系列 — 薪火 Fire and Hope`) in title, og/twitter title, manifest name/description and README (`README.md` zh and `README.en.md`, since conv-678). Guard: `tests/series-label.test.mjs`, first step of `npm test` in `tests/`.
