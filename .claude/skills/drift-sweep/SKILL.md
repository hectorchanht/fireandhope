---
name: drift-sweep
description: Repeat the drift/pitfall audit of this repo (docs vs code, dead code, duplicates, tests, live parity) and write .planning/audits/drift-<date>.md plus todos.
---

0. `git fetch` first and look for today's audit on `origin/main` or a `drift-sweep` branch: another session may have done it. If so, recheck its evidence and append; do not write a second audit.
1. Read the newest `.planning/audits/drift-*.md`; its baseline table is what you compare with.
2. `node tools/dead-code.mjs` for dead CSS and missing ids. Hits are leads; check each one by hand.
3. `node /Users/muse/agent-board/tools/dup-sweep/sweep.js repo .` for clones, from a clean worktree: the main checkout also counts `.claude/worktrees/` (93 clones instead of 27 on 2026-12-28). Growth over the last audit is a finding. It skips HTML, so extract the inline scripts and styles of `index.html` to scan them.
4. Run every suite in `tests/` by itself: `npm test` stops at the first failure. Rerun a failed suite before you call it a regression, and record a pass-on-rerun as flaky.
5. Check README claims against the code. For a claim that a test guards something, break it on a throwaway copy and see the test fail.
6. Compare the live `index.html` MD5 with the repo.
7. Write the audit, and one file per finding in `.planning/todos/pending/`. Change no product code.
