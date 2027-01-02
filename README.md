# 薪火 Fire and Hope

**[繁體中文](README.md) | [English](README.en.md)**

**JadeFall 系列（玉降系列）**：Fire and Hope 是 JadeFall 系列其中一作（系列名在前，遊戲名在後：`JadeFall 系列 — 薪火 Fire and Hope`）。共用的 canon、核心怪物／元素、art bible 及 pixel-fx 均放在系列層面，不在本 repo。

https://fireandhope.dawnstudio.app/ 的線上網站檔案；本 repo 即部署來源。

**Pipeline（自 2026-11-30 起，G1）：** Cloudflare Pages 已與本 repo 作 git 連接；每次 push 到 `main` 都會自動部署。要推出新 build：匯出 artifact，把檔案寫入本機 dist mirror，然後以此指令 push：

    ~/workspace/venvs/deploy/bin/python ~/workspace/game-sites/gh-push-dist.py fireandhope <dist-dir> "<message>"

切勿 direct-upload 此 project（git-connected project 會拒絕 pages-deploy-dir.py）。
Baseline commit = 2026-11-30 線上網站的 byte-identical snapshot。

## Icon 守則（conv-1771，design-lint T33-T35）

村莊、隊伍、建造及時代各介面只顯示 **icon + 數字**。文字放在 `aria-label` 及詳情面板
（`#infoVeil`）：點按圖示、狀態列或資訊按鈕即可開啟。新圖示須先加入共用的
[Dawn Glyph Lib](https://dawnstudio.app/lib/dawn-glyph/v1/dawn-glyph.js)，再加入 `index.html` 的 `GLYPH_FALL`
（id -> emoji，只在 lib 被封鎖，或舊 cache 版本缺少該 id 時使用）。Lib 版本更新時須一併提高 `?v=`：其 cache 維持 4 小時。
標題畫面、儀式、設定及詳情面板仍使用文字。

## 按鈕（conv-676，design-lint T36）

`index.html` stylesheet 近頂部的 `.btn` 區塊，是唯一為按鈕上色的地方。每個按鈕使用 `btn` 加一個
variant（`btn-primary`、`btn-jade`、`btn-quiet`、`btn-choice`、`btn-danger`、`btn-outline`、`btn-gold`、`btn-hud`、`btn-icon`、`btn-row`）；
按鈕自己的 class 或 id 只決定大小及位置。若有其他規則為按鈕上色，`buttons.test.mjs` 即告失敗。

測試：`cd tests && npm ci && npm test`（已部署的遊戲用 `npm run test:live`）。`icon-law.test.mjs` 會以 320x640、
zh / en / ja / ko 四種語言，在九種遊戲狀態下開啟每個村莊介面；遇到任何文字、被截斷的文字、未命名的按鈕或空白圖示即告失敗。

## 主掣（Supercell gate，2027-01-01）

畫面右下 `#recruitBtn` 為唯一常駐主掣，永不失效：招得到人即招；人滿則帶往草棚，糧不足則帶往耕作（`goFix()`，與困境條共用）。買入禮包用 `btn-gold`，橙色 `btn-primary` 留予遊戲動作。`main-button.test.mjs` 守住。

## 存檔

三條村及錢包同存於 `fireandhope.save`（共用 Dawn Save，另有 `.bak` 及 `.corrupt`）；舊鍵 `yu-jiang-xin-huo-save-v1`（及 `-lean`、`-winter`）與 `yu-jiang-xin-huo-wallet-v1` 只讀一次，不改動。另一分頁存檔時，本頁即時跟上。`tests/economy.test.mjs`、`resilience.test.mjs`、`world.test.mjs` 守住。
