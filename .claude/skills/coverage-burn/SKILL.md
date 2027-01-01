---
name: coverage-burn
description: Repeat the test coverage pass on this repo - run every suite, test the most important untested paths, prove the new checks can fail, and write .planning/audits/coverage-<date>.md.
---

1. `git fetch`, then read the newest `.planning/audits/coverage-*.md`. Its "Still untested" list is where to start; if today's audit exists, append to it.
2. `cd tests && npm ci`, then run each suite in `tests/` by itself: `npm test` stops at the first failure.
3. Add tests only. Pin a product bug with `knownBug()`, report it, and leave the product code alone.
4. Wire a new suite into `test`, `test:live` and (if it opens the game) `test:webkit` in `tests/package.json`. Run `npm run test:webkit` too: it is Safari's engine (`npx playwright install webkit` if missing).
5. List a break per new behaviour in `tools/mutation-check.mjs`, then run `node tools/mutation-check.mjs <suite>`. Every break must be caught.
6. Update the audit: results, what was added, bugs, what is still untested. A new bug also gets a file in `.planning/todos/pending/`.
