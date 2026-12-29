---
title: Reuse the shared game settings panel
created: 2026-12-29
severity: low
source: .planning/audits/drift-2026-12-29.md (D8)
---

The game has its own settings button and sheet. The shared Dawn Game Settings lib is meant to be the one panel for every Dawn game: it moves a game's existing controls into its sheet and adopts the redeem box.

**Evidence:** `index.html:469`, `:535`, `:2143-2150`; https://dawnstudio.app/lib/dawn-game-settings/v1/dawn-game-settings.js (header)

**Fix:** Mount the shared panel, or record in `.planning/rulings.md` why this game keeps its own. Check first how its corner button fits with the game chrome header.

**Done when:** One settings implementation remains, or the exception is written down.
