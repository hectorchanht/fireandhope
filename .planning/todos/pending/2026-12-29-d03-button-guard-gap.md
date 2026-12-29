---
title: Close the gap in the button guard
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D3)
---

README says the `.btn` block is the one place that paints a button and that `buttons.test.mjs` fails on any other rule. Neither holds. The test only looks at a class or id on the last part of a selector, so a rule ending in a bare `button` is never checked. Proven on a throwaway copy: adding `.wrap button{background:#ff0000;border:9px solid #00ff00}` still gave 32 passed, 0 failed. Rules of that shape already ship.

**Evidence:** `README.md:26-28`, `README.en.md:26-28`; `tests/buttons.test.mjs` (the `bespoke` loop); `index.html:80`, `:103`, `:167`, `:215`, `:2253`

**Fix:** Make the guard match element selectors. Then decide for the language, stepper, tab, difficulty and redeem buttons: move them to a `.btn` variant, or name them as exceptions in the test and both READMEs.

**Done when:** The mutation above fails the suite, and the README sentence is true.
