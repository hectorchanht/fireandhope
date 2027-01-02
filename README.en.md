# Fire and Hope

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall series (玉降系列)** — Fire and Hope is one entry in the JadeFall series (series name first, game name after: `JadeFall 系列 — 薪火 Fire and Hope`). Shared canon, core monsters/elements, art bible and pixel-fx live at series level, not in this repo.

Live site files for https://fireandhope.dawnstudio.app/ — this repo is the deploy source.

**Pipeline (since 2026-11-30, G1):** Cloudflare Pages is git-connected to this repo; every push to `main` auto-deploys. To ship a new build: export the artifact, write the files into the local dist mirror, then push with

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py fireandhope <dist-dir> "<message>"

Do NOT direct-upload this project (pages-deploy-dir.py is rejected on git-connected projects).
Baseline commit = byte-identical snapshot of the live site on 2026-11-30.

## Icon law (conv-1771, design-lint T33-T35)

The village, crew, build and ages surfaces show **icon + number only**. Words live in the `aria-label` and in the detail sheet
(`#infoVeil`): tap a glyph, the status strip, or the info button. A new sign goes into the shared
[Dawn Glyph Lib](https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js) first, then into `GLYPH_FALL` in `index.html`
(id -> emoji, used only when the lib is blocked or an old cached copy lacks the id). Raise `?v=` with the lib version: its cache lasts 4 h.
The title screen, ceremonies, settings and the detail sheet still use words.

## Buttons (conv-676, design-lint T36)

The `.btn` block near the top of the stylesheet in `index.html` is the one place that paints a button. A button wears `btn` plus one
variant (`btn-primary`, `btn-jade`, `btn-quiet`, `btn-choice`, `btn-danger`, `btn-outline`, `btn-gold`, `btn-hud`, `btn-icon`, `btn-row`);
its own class or id only sizes and places it. `buttons.test.mjs` fails on any other rule that paints one.

Tests: `cd tests && npm ci && npm test` (`npm run test:live` for the deployed game). `icon-law.test.mjs` opens every village
surface in zh / en / ja / ko at 320x640 in nine game states and fails on any word, cut text, unnamed button or blank glyph.

## Main button (Supercell gate, 2027-01-01)

`#recruitBtn`, bottom right of the scene, is the one resident main button and is never dead: it recruits, or, when the village is full or short of grain, leads to the hut or to farming (`goFix()`, shared with the dilemma strip). Buying the pack wears `btn-gold`; the orange `btn-primary` is for play. Pinned by `main-button.test.mjs`.

## Save

The three villages and the wallet are kept together in `fireandhope.save` (shared Dawn Save, plus `.bak` and `.corrupt`); the old keys `yu-jiang-xin-huo-save-v1` (with `-lean`, `-winter`) and `yu-jiang-xin-huo-wallet-v1` are read once and never changed. When another tab saves, this one follows at once. Pinned by `tests/economy.test.mjs`, `resilience.test.mjs` and `world.test.mjs`.
