---
title: Reuse Dawn Save for the village and wallet
created: 2026-12-29
severity: medium
source: .planning/audits/drift-2026-12-29.md (D2)
---

The game writes its own localStorage scheme, although the shared Dawn Save lib says a game never does. What the copy lacks: `save()` swallows a storage error, so the player is not told that progress is not kept; there is no `.bak` copy, so a corrupt save becomes a fresh village and the 5 s autosave then writes over it; two tabs overwrite each other. The overwrite and two-tab paths were read in code, not run.

**Evidence:** `index.html:1000-1033`, `index.html:1889`; `tests/economy.test.mjs:155-158` (corrupt save gives a fresh village); https://dawnstudio.app/lib/dawn-save/v1/dawn-save.js (header)

**Fix:** Move to `DawnSave.open()` with a migration from the current keys. Check that the per-tier slots and the shared wallet fit it first. Declare the new `.bak` and `.corrupt` keys in `platform-stores.json`.

**Done when:** Old saves on all three tiers load unchanged, a corrupt main copy recovers from the backup, and blocked storage shows a message.
