---
name: drift-sweep
description: Repeat the drift/pitfall audit of this repo (docs vs code, dead code, duplicates, tests, live parity) and write .planning/audits/drift-<date>.md plus todos.
---

1. Read the newest `.planning/audits/drift-*.md`; its baseline table is what you compare with.
2. `node tools/dead-code.mjs` for dead CSS and missing ids. Hits are leads; check each one by hand.
3. `node /Users/muse/agent-board/tools/dup-sweep/sweep.js repo .` for clones. Growth over the last audit is a finding. It skips HTML, so extract the inline scripts and styles of `index.html` to scan them.
4. Run every suite in `tests/` by itself: `npm test` stops at the first failure.
5. Check README claims against the code. For a claim that a test guards something, break it on a throwaway copy and see the test fail.
6. Compare the live `index.html` MD5 with the repo.
7. Write the audit, and one file per finding in `.planning/todos/pending/`. Change no product code.
