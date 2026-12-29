---
title: Ignore .claude/worktrees/
created: 2026-12-29
severity: low
source: .planning/audits/drift-2026-12-29.md (D14)
---

`.claude/worktrees/` is not in `.gitignore`, and dup-sweep counts it: 93 clones / 5387 lines in the main checkout, against 27 / 375 in a clean worktree.

**Evidence:** `.gitignore:1`; sweep output `top` entries under `.claude/worktrees/`

**Fix:** Ignore `.claude/worktrees/` only, because `.claude/skills/` is tracked. If dup-sweep still counts the folder, exclude it in the sweep tool (agent-board).

**Done when:** `git status` is clean with worktrees present, and the sweep gives the same count in the main checkout and in a worktree.
