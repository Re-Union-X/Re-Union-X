# Union Cross Part 2: Cross Boards — design (06-12-2026)

## Intent

Union Cross Part 1 (I-056) serves solo rooms, the 233 original events and one Cross Coin balance (`player.multiPoint`, never
expiring), but the Cross Board button shows the client's own «No Cross Boards.» screen: the coins earned have nothing to buy.
Part 2 restores the original **Cross Boards** (sphere type 9), the boards on which the Union Cross events sold their rewards for
Cross Coins, so the mode is complete: play the event, earn coins, spend them on that event's boards.

## Decisions taken with the user (06-12-2026)

1. **Which boards are listed: only the boards of the event the Union Cross panel shows now** — the kept event when one is kept
   (it replaces the Story-week event on the panel), else the Story-week event. This is also the original behaviour (the boards
   of the event in progress).
2. **Costs: the original costs** of the 2021 master (`sphereMasu.spherePoint`), unchanged. To be reviewed later in the resource
   balance round (memory «Resource balance later», I-164).
3. Already decided in Part 1: **one Cross Coin balance, never expiring** (`userPoint.multiPoint`), not one pool per event.
4. **Boards follow the coin event, not the row of the moment** (builder check, user 06-12). The panel's row changes with the time
   of day (2020-10..2021-02 weeks alternate a coinless «Vs Organization XIII» event at 07:00 and a coin event at 11:00; 2017 events
   are split into several keys sharing one coin: 38 coins have more than one key). The board list follows the **coin** of the
   shown event: every key with that coin shows the same boards, so the list changes only when the shown week or the kept event
   changes.
5. **Events with no coin** (27 served: Chirithy Snuggly - Booster 2018-06, Union Challenge 1-8 2019-12..2020-09, 12 «Vs Organization
   XIII» 2020-10..2021-01, 6 «Defeat …» 2021-01..02) show the boards of the coin event running in the same Story week; with none,
   «No Cross Boards.» (their rooms still pay into the one balance).
6. **Chat-phrase rewards (type 31) are recorded only**: every one of the 280 `multiTalk` phrases stays available in `/multi/talk`
   as today; the cell can be bought and counts as taken, with no other effect; Notice line «in solo play every chat phrase is
   already unlocked».
   **Superseded 06-12 (user, fix 2): «like the original»**: phrases 1-20 + the 16 on no board are owned from the start, every
   other phrase is unlocked by buying its cell (`/multi/talk` = the owned phrases; docs/notes/union_cross.md «Chat phrases»).

## Goals

- Serve the original type-9 boards (1,102 rows `sphere`, their `sphereArray` / `sphereMasu`) of the donated 2021 master with
  their original ids 2900001..2911102 (free in our master: no collision), layouts, costs and rewards.
- Hand out only the boards of the event shown on the panel; switching the shown event (keep / unkeep / Story week change) closes
  the previous event's boards and opens the new ones; the progress of every board is kept per board id.
- Pay every reward type the boards use: 2 Jewels, 3 medals, 5 materials, 7 titles, 20 / 23 avatar parts, 31 chat phrases
  (`multiTalk` talkId), 33 Spirit parts, 34 Boosters, 40 / 41 tickets; node 23 = completion bonus.
- Spend Cross Coins on `POST /user/sphere/update`; the answer's `userPoint.multiPoint` shows the new balance.
- Board-to-board openings (`openId` 5 + `openParam`: opens when board openParam is complete).
- Union Cross Catalog: each event card lists its boards (count), and the Notice «Union Cross» explains the boards.

## Non-goals

- No change of costs or rewards (decision 2). No per-event coin pools (Part 1 decision).
- No party / matching features.
- No new art: the board scenes are the client's own.

## Anti-goals (failure even if it «works»)

- Boards of another coin than the shown event's (decision 4), or boards of two coins at once.
- A missing `sphereArray` / `sphereMasu` row (native crash in the board scene: docs/notes/bacheche.md).
- A reward cell silently dropped or replaced by a stand-in without a label and a Notice line.
- Progress lost when the event leaves the panel and comes back.

## Constraints and facts (research tmp\uc_boards\report.md, 04-12)

- Rows: donated master `sphere.json` type 9 / boardId 9, ids 2900001..2911102; `kindId` 0 shared (952), 1 / 2 male / female avatar
  boards (75 + 75); `openId` 3 = open at start (858), `openId` 5 + `openParam` (243). No dates in the master.
- `coinId` = the `multiId` of the event's header row (130/130); the served schedule has 27 events with no `coinId` on any row (decision 5).
- Board → event: ids follow the event dates. 2017-04-12..2019-06-24 (2900001..2910491): the notices list boards and paths (exact).
  2019-07-01..2021-02-23 (2910492..2911095): renamed boards, the distinctive reward part names the week (anchors,
  `board_part_anchors.tsv`); `segment.txt` = automatic first cut (146 groups) that needs one manual pass. 2911096..2911102: the
  final event (`coinId` 17103021).
- Timed openings in the notices: Thumper boards 8-9 (2017-11-20), Darkgnaw (2018-05-01), Booster [Org XIII] (2018-08-03).
- Client: `GET /user/sphere`, `POST /user/sphere/check/170119` (`userSphereDatas`, `closeEventSphereBoardIds` with checkTypes 3),
  `POST /user/sphere/update` ({sphereBoardId, releaseMasuId} or allOpen). Home check `boardTypes` 1-11 includes 9. Bench 04-12:
  the Cross Board button sends sphere/reset, user/point, sphere/check (twice).
- Server: `server/sphere-board-core.js` (`sentListProtocol`, nodes, unlock / pay / completion) already serves the handed-out
  Event Boards (type 4) and Coliseum boards (type 3); `server.js` merges each type into `/user/sphere` and the check.

## Approaches

1. **(chosen) A new board type on the shared core.** A generator (`make-multi-boards.js`, run by make-game-tables like the
   other board makers) writes the type-9 rows from the private donated master into `sphere` / `sphereArray` / `sphereMasu` and a
   `game_data/multi_boards.json` (event key → board ids, with label notes); a route module (`routes-multi-boards.js`) uses
   `sentListProtocol` with `active()` = the boards of `multi().current().event` and the core's unlock / pay step with the Cross
   Coin balance. Reuses tested code; same shape as Event / Coliseum boards.
2. Copy the raid-board module (`raid-boards.js`, its own list and pay code): more code to keep in step, no gain.
3. Hand out every type-9 board always (client list only): violates decision 1 and anti-goal 1.

## Design

- **Board → event table.** A private builder turns `tmp\uc_boards` (notices for 2017-04..2019-06, anchors + id order after) into
  `event key → [board ids]` for the served events (`multi_events.json` keys); its manual pass resolves the segment edges; boards
  with no served event are not handed out (reported). The table is keyed by **coin** (`coinId` = header `multiId`), plus the
  week → coin map for the coinless events (decision 5).
- **Rows.** Original rows copied as they are (ids, layout, costs, rewards); `detailUrl` "" (no detail popup), `price` 0. A reward
  id that has no row in our master (medal / part / title / talk / booster) stops the build unless the config declares it
  (then the cell gets an existing equivalent only with a label and a Notice line, never silently; raid-board rule).
- **Hand-out.** `active()` = boards of the shown event's coin (decisions 1, 4, 5: the kept event's coin, else the Story-week
  coin event, a coinless event taking the coin event of its week), filtered by openings: `openId` 3 always; `openId` 5 when board
  `openParam` is complete in the save. Timed openings (Thumper 8-9, Darkgnaw, Booster [Org XIII]) open with their event
  (no mid-event date wait: the event week is replayed out of its original dates) — declared in the Notice (my call).
- **Gender boards.** `kindId` 0 / 1 / 2 are all handed out (ruling 06-12, after the bench; confirmed by the user 06-12): the client does NOT filter by the
  avatar's gender (it popped male, female and shared boards at login) and the card carries a gender icon, as the original client UI
  implies; Raid / Coliseum / Avatar boards hand out both as well. No filter; the Notice says so. (The tentative «only the player's
  gender» line is dropped; a filter would be one check in `active()`.)
- **Pay.** `sphere/update` spends `player.multiPoint`; rewards through `grantSphereReward` / `grantItem`: add the missing cases
  31 (recorded only, decision 6) and 40 (ticket; today only logged «non gestito»). Completion node 23 pays its bonus once.
- **Progress** per board id in the save, kept across event changes.
- **Catalog / Notice.** The Union Cross Catalog card of each event shows «N Cross Boards»; Notice «Union Cross» gets the boards
  paragraph (original costs, one balance, timed openings opened with the event, boards of the shown event only).
- **Tests.** Generator (row counts, ids, every cell's reward resolves, no missing array/masu), routes (hand-out follows the panel
  event incl. keep / unkeep, check closes the old event's boards, update spends coins and pays each reward type once, openId 5
  chain), then a bench: open the Cross Board screen on a 2017 event and a 2020 event, buy cells, complete a board, keep another
  event and see the list change.

## Left to the builder

- The exact manual pass of the 2019-07..2021 segment edges (report every judgement call in the build report).
- Error / empty states beyond the client's own «No Cross Boards.».
