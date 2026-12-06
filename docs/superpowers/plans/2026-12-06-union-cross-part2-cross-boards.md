# Union Cross Part 2: Cross Boards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** serve the original Union Cross Cross Boards (sphere type 9) for the coin of the event the Union Cross panel shows, bought with the one Cross Coin balance.

**Architecture:** a private builder maps the 1,102 donated type-9 boards to their event coin; `server/make-multi-boards.js` (run by make-game-tables.js) copies the donated rows into `sphere` / `sphereArray` / `sphereMasu` and writes `game_data/multi_boards.json`; `server/routes-multi-boards.js` hands out the shown coin's boards with `sphere-board-core.js` and spends `player.multiPoint`, modelled on `server/routes-colosseum-boards.js` (per-season boards, state kept for good).

**Tech Stack:** Node.js (server, plain `node server/test-*.js` tests), Python 3.10 `-I` for the private builder.

**Spec:** `docs/superpowers/specs/2026-12-06-union-cross-part2-cross-boards-design.md`

## Global Constraints

- Original ids 2900001..2911102, layouts, costs (`sphereMasu.spherePoint`) and rewards unchanged (spec decision 2).
- One balance: `player.multiPoint` = `userPoint.multiPoint`, never expiring; no per-event pools.
- Boards follow the **coin** (`coinId` of the shown event's rows), never the row of the moment (decision 4); a coinless event takes
  the coin event of the same Story week, else none → the client's «No Cross Boards.» (decision 5).
- Type 31 (chat phrase) cells: recorded only, no effect, Notice line (decision 6); type 40 tickets paid.
- Every handed-out board has its `sphere`, `sphereArray` and `sphereMasu` rows (a missing one is a native crash).
- A reward that does not resolve stops the build unless `multi_boards_config.json` declares it (then labelled + Notice line).
- Private data (donated master, board research) never enters the repo; the repo code reads it through env paths with defaults
  (pattern `KHUX_REWARD_2021`).
- Docs and commits in English; commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

- Keep / unkeep / Story-week change between two `/user/sphere/check` calls: the old coin's boards are closed (checkTypes 3) and the
  new ones added once, never both coins listed. → Task 3 `check_switch_coin`.
- Two keys sharing one coin (2017 split events, 38 coins): same boards, no close/add churn when the row changes. → Task 3
  `same_coin_no_churn`.
- Buying with too few Cross Coins: refused, balance and board untouched. → Task 3 `update_refused_without_coins`.
- An `openId` 5 board whose `openParam` board is not complete: not handed out; handed out at the next check after completion. →
  Task 3 `open_chain`.
- An old save with no `multiSphere` / `multiSphereSent` and a coin with no boards: GET /user/sphere answers without error. →
  Task 3 `old_save_and_empty`.

---

### Task 1: Board → coin table (private builder)

**Files:**
- Create: `D:\Progetto_Restauro_KH_UX\tmp\uc_boards\build_cross_boards.py` (private, not in git)
- Output: `D:\Progetto_Restauro_KH_UX\private\events\uc_boards\cross_boards.json`

**Interfaces:**
- Produces `cross_boards.json`: `{ "source": str, "coins": { "<coinId>": [boardId, ...] }, "weekCoin": { "<YYYY-MM-DD story week start>": coinId }, "unassigned": [boardId], "judgements": [str] }`.

- [ ] **Step 1:** From `tmp\uc_boards` (notices_cross.json for 2900001..2910491, board_part_anchors.tsv + segment.txt for 2910492..2911095, 2911096..2911102 → 17103021) and the donated `sphere.json` type 9, assign every board to a `coinId` that appears in `server/game_data/multi_events.json` rows. Resolve the segment edges by hand; write each judgement into `judgements`.
- [ ] **Step 2:** `weekCoin`: for every Story week of the schedule, the coin of the coin event running in it (decision 5); weeks with none are absent.
- [ ] **Step 3:** Self-check printed by the script: every board id 2900001..2911102 is in exactly one coin or in `unassigned`; every coin with boards exists in the schedule; counts per year.
- [ ] **Step 4:** Report the counts and judgements in the task report (no commit: private).

### Task 2: Generator `make-multi-boards.js`

**Files:**
- Create: `server/make-multi-boards.js`, `server/multi_boards_config.json`, `server/test-make-multi-boards.js`
- Modify: `server/make-game-tables.js` (call it where the other board makers run; append the rows)

**Interfaces:**
- Consumes: Task 1 `cross_boards.json` (env `KHUX_CROSS_BOARDS`, default the private path); donated tables (env `KHUX_MULTI_BOARDS_SRC`, default `D:/Progetto_Restauro_KH_UX/Reddit Donators/ReLux Team/KHUX_pacchetto_18_11_2026/pkg/server_master`).
- Produces: `buildMultiBoards({ table, rows: {sphere, sphereArray, sphereMasu}, master }) -> { sphere: [], sphereArray: [], sphereMasu: [], report }` and the file `server/game_data/multi_boards.json` = `{ coins: {coinId: [ids]}, weekCoin: {...}, openAfter: {id: openParamId}, labels: {id: [label]} , report }`.

- [ ] **Step 1: failing tests** in `test-make-multi-boards.js` on a small synthetic table: `rows_copied_unchanged` (spherePoint, rewardSelect, rewardId equal to the source), `three_rows_per_board`, `unresolved_reward_stops` (throws naming board and cell), `declared_unresolved_labelled` (config entry → cell kept with label `boardStandIn`), `open_after_from_openId5` (openId 5 → `openAfter[id] = openParam`), and on the real files when present: 1,102 boards in, every handed board has 3 rows, ids within 2900001..2911102.
- [ ] **Step 2:** run `node server/test-make-multi-boards.js` → FAIL (module missing).
- [ ] **Step 3:** implement. Reward resolution per `rewardSelect`: 3 medal, 5 material, 7 title, 20/23 avatar part, 31 multiTalk talkId, 33 Spirit part, 34 booster, 2 Jewels, 40/41 tickets — each id must exist in our master table of that kind; `detailUrl` "", `price` 0. make-game-tables appends the rows and writes the file; a missing private source = a warning and no type-9 rows (the server then answers «No Cross Boards.» as today).
- [ ] **Step 4:** run the test → PASS; run `node server/make-game-tables.js` only in a scratch copy if needed (the live regen is Task 5).
- [ ] **Step 5:** commit `make-multi-boards.js`, config, test, make-game-tables change.

### Task 3: Routes `routes-multi-boards.js` + server wiring

**Files:**
- Create: `server/routes-multi-boards.js`, `server/test-multi-boards.js`
- Modify: `server/server.js` (list `/user/sphere` ~3402, check ~3441-3453, update ~3501-3525, `stateOf` ~3384, `grantSphereReward` ~3459 cases 31 and 40, memo like `colosseumBoards()` ~5909)

**Interfaces:**
- Consumes: Task 2 `game_data/multi_boards.json`; `multi().current()` (`{event, row}`); `multiEvents()`; `storyCtx()` week (`shopFrom`); `sphere-board-core.js` (`nodesOf`, `sentListProtocol`, `nodesToOpen`, `costOf`, `openNodes`).
- Produces: `multiBoardRoutes({ player, master, boards, shownCoin, grantSphereReward, now, nextUserSphereId, medalCount, medalCap, addPresent, log }) -> { TYPE: 9, list({setSent}), check(body), update(boardId, releaseMasuId, allOpen) -> {ok, why?, spent, completed}, stateOf(id), isMultiBoard(id) }`; `shownCoin() -> coinId|null` defined in server.js: the coin of `multi().current().event` rows, else `boards.weekCoin[story week]`, else null.
- Save: `player.multiSphere {[boardId]: {id, unlock[], getDatetime}}` (kept for good), `player.multiSphereSent [boardId]`.

- [ ] **Step 1: failing tests** in `test-multi-boards.js` (synthetic master + boards file, fake `shownCoin`): `list_shown_coin_only`, `check_switch_coin` (coin A → B: close A ids via checkTypes 3, add B ids once), `same_coin_no_churn`, `coinless_week_coin` (shownCoin from weekCoin), `update_spends_multiPoint` (balance down by `costOf`, rewards paid once, node 23 completion once), `update_refused_without_coins`, `update_refused_not_handed_out`, `open_chain`, `type31_recorded_type40_paid`, `old_save_and_empty`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement the module after `routes-colosseum-boards.js` (servable check, active(), known(), core protocol); wire server.js in the four places with try/catch like the colosseum boards (an error never breaks GET /user/sphere); `grantSphereReward`: 31 → `player.multiTalkCells = [...new Set([...(player.multiTalkCells||[]), id])]` with a log, 40 → `grantItem(40, id, val)`; the update answer's `userPoint` carries the new `multiPoint`. Timed boards (Thumper 8-9, Darkgnaw, Booster [Org XIII]) are handed out with their coin, no date wait (spec «Hand-out»).
- [ ] **Step 4:** run `node server/test-multi-boards.js` and `test-event-board-routes.js`, `test-colosseum-boards.js`, `test-raid-boards.js`, `test-avatar-boards.js` → PASS.
- [ ] **Step 5:** commit.

### Task 4: Catalog count, Notice, docs

**Files:**
- Modify: `server/multi-pages.js` (event card «N Cross Boards» from `ctx.boardsOf(event)`), `server/server.js` `multiPageCtx`, `server/routes-info-album.js` + `server/notice-summaries.js` (Notice «Union Cross» boards paragraph), `server/legal-pages.js` FAQ if it says boards are coming, `docs/notes/union_cross.md` (Part 2 section), `docs/ISSUES.md` I-056, `server/test-multi-pages.js`, `server/test-notices.js`.

- [ ] **Step 1: failing tests:** test-multi-pages `card_shows_board_count` (an event whose coin has 6 boards shows «6 Cross Boards»; a coinless event with no week coin shows none); test-notices `union_cross_boards_paragraph` (mentions original costs, one balance, the shown event's boards only, timed boards open with their event, chat phrases already unlocked).
- [ ] **Step 2:** run → FAIL. **Step 3:** implement; `node server/export-notices.js`. **Step 4:** run both + full `server/test-*.js` suite (per-test timeout ≥ 400 s: test-keyblades takes ~320 s) → PASS. **Step 5:** commit.

### Task 5: Live regen and bench (session owner, not a subagent)

- [ ] Run Task 1 builder; master regen with the HANDOFF recipe (+ `KHUX_CROSS_BOARDS`, `KHUX_MULTI_BOARDS_SRC` defaults); revision +1 in the 4 session scripts; relogin `-Save uc451`.
- [ ] Bench: Cross Board on the 2017-06-26 event (shown) → boards listed; buy a cell, balance drops; complete a board (node 23 bonus); keep a 2020 event in the Union Cross Catalog → list changes; check the gender boards (kindId 1/2) and decide the filter (spec «Gender boards»).
- [ ] Update HANDOFF, ISSUES, memory; commit + push.
