# Union Cross Part 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quest > Union Cross plays a solo room of an original event on its original map, from the room to the result screen, with the original rewards and one Cross Coin balance, plus a Union Cross Catalog in the Game Catalog.

**Architecture:** The ReLux Team's Photon emulator (`photon.js`) and Union Cross routes (`multi.js`, `/multi/clear` in `server.js`) are taken into our server and split by responsibility: a data builder writes the original `multi*` master rows and the event index at regen; a pure schedule module picks the shown event and the room stage; the routes answer actions 158-166; `/multi/clear` pays through our `respondStageClear`; the catalog follows the existing catalogue pages.

**Tech Stack:** Node.js (server, `node server/test-*.js` tests), Python 3 (`recon/tools`, run with `python -I`), PowerShell bench scripts (LDPlayer), UDP (Photon reliable UDP + Protocol16).

**Spec:** `docs/superpowers/specs/2026-12-04-union-cross-part1-design.md`

## Global Constraints

- Solo rooms only; no NPC companions; no real multiplayer.
- Base code from the ReLux Team (authorized for full reuse, user 04-12): credit them in each taken file's header, README / README.it, THIRD_PARTY_NOTICES and the Notices.
- Original data: donated 2021 master `Reddit Donators\ReLux Team\KHUX_pacchetto_18_11_2026\pkg\server_master` (`multi`, `multiStage`, `multiTimemission`, `multiTalk`), read from its local path (env override `KHUX_MULTI_SRC`), never committed; original maps from the local JP 4.3.1 data (`python -I recon/tools/private_tools.py path jp_data`, folder `multi_stage`, `mp_stg<id>*.bin`, 4,160 files).
- A stage is served only with its original map and all its enemies; enemies are found and imported (as for event quests), never replaced; stages still missing something are left out and listed in a report.
- Shown event: the kept event (if playable), else the Story week's row by the original time-of-day rotation (gaps take the nearest window, so an event is always open), before 2017-07-24 the first event.
- Room stage: weighted (`weight`) pick among the shown row's own `stageStartId..stageEndId`, playable only.
- Rewards per clear: completion mission, time missions, damage-MVP rank-1, «No Support Needed»; Cross Coins (type 32) into one balance `player.multiPoint`, sent as `userPoint.multiPoint`, never expiring.
- Cross Board button (`Button_Mu_Board`): safe in Part 1 (empty board or message, no crash).
- Docs and comments in English; tests first; master revision +1 with any master change, never down; every deviation in the Notices; no Square Enix files or download sources in the public repo; commits as «Re-Union X», commit and push each task.

## Review Focus

1. The app is closed or put in the background inside a room, then reopened: the next Union Cross entry works (no stuck room, `/multi/recreate` with `prevMultiRoomId`), no reward paid twice.
2. The same `/multi/clear` arrives twice (client retry): paid once.
3. The kept event has no playable stage after a regen (stage left out later): the panel falls back to the Story week's event, never an empty `multiEvents`.
4. The Story day changes while the player is in a room (midnight, Story advance): the room keeps its stage and rewards.
5. The Photon UDP port is not reachable (phone firewall, port taken): the client shows its own connection error, the server keeps running and logs why.

---

## File structure

| File | Responsibility |
|---|---|
| `server/photon.js` (new, from ReLux) | Photon reliable UDP: framing, acks, Protocol16, encryption, one-player room responders; `startPhoton(port, log, address)` |
| `server/test-photon.js` (new) | framing / Protocol16 / encryption round trips, responders |
| `server/make-multi.js` (new, replaces `make-multi-tables.js`) | master `multi`, `multiStage`, `multiTimemission`, `multiTalk` from the donated master, playable filter, `game_data/multi_events.json`, report |
| `server/test-make-multi.js` (new) | builder on fixtures |
| `server/multi-schedule.js` (new) | pure: event index, shown row, room stage |
| `server/test-multi-schedule.js` (new) | schedule rules |
| `server/multi.js` (rewrite, from ReLux + ours) | actions 158-166 with the schedule; room state `player.multiRoom` |
| `server/test-multi-routes.js` (new) | routes on a stub ctx |
| `server/multi-rewards.js` (new) | pure: the reward list of a clear and the coin total |
| `server/test-multi-clear.js` (new) | rewards + server wiring of `/multi/clear` |
| `server/multi-pages.js` (new) | Union Cross Catalog page, Keep / Remove routes |
| `server/test-multi-pages.js` (new) | catalog page and keep |
| `server/game-catalog-pages.js`, `server/server.js` | hub card, wiring, `userPoint.multiPoint`, mission counters |
| `server/make-game-tables.js` | call `make-multi.js` |
| `recon/tools/...` (existing importers) | multi maps + POI + enemies into the resources; banners |
| `server/routes-info-album.js`, `docs/notes/union_cross.md`, `docs/ISSUES.md` | Notices, notes, I-056 |

---

### Task 1: Photon emulator

**Files:**
- Create: `server/photon.js` (from `...\pkg\server\photon.js`, header translated to English, ReLux credit), `server/test-photon.js`

**Interfaces:**
- Produces: `startPhoton(port: number, log: (s) => void, gameAddress: string) -> dgram.Socket`; exports for tests `decodeMessage(buf) -> {kind, op|code, params}`, `opResponse(op, rc, params) -> Buffer`, `eventMsg(code, params) -> Buffer`, `RESPONDERS`.

- [ ] **Step 1: Write the failing tests** `test-photon.js`:
  - `protocol16_round_trip`: encode then `decodeMessage` an op response with params `{255: 'room', 254: 1, 249: {a: 1}}`; equal after decode.
  - `connect_handshake`: a CONNECT command datagram → reply contains a VERIFY_CONNECT command for the same peer.
  - `join_lobby`: request op 229 → response rc 0 and events 226 (AppStats) and 230 (GameList).
  - `join_random_none`: op 225 → rc 32760.
  - `master_redirect_then_join`: op 226 on the master → response with param 230 = the game address; op 230 with param 221 marks the peer `game`; op 226 there → actor 1, event 255.
  - `encryption_round_trip`: shared secret from two `newDh()` sides; AES encrypt/decrypt of a payload equals the input.
  - `bad_datagram`: a 3-byte datagram → no throw, a log line.
- [ ] **Step 2: Run** `node server/test-photon.js` → Expected: FAIL (`Cannot find module './photon'`).
- [ ] **Step 3: Implement** by taking ReLux's `photon.js`; English comments; export the functions above; every handler wrapped so a malformed datagram never throws.
- [ ] **Step 4: Run** `node server/test-photon.js` → Expected: `test-photon: OK`.
- [ ] **Step 5: Commit** `git add server/photon.js server/test-photon.js` — «Union Cross: Photon emulator from the ReLux Team (I-056)».

### Task 2: Original data builder

**Files:**
- Create: `server/make-multi.js`, `server/test-make-multi.js`
- Modify: `server/make-game-tables.js` (call `require('./make-multi').patch(OUT)` where `make-multi-tables.js` was used; delete `make-multi-tables.js`)

**Interfaces:**
- Consumes: donated master rows; JP map listing; our `master_data/enemy.json`.
- Produces: `build(src: {multi, multiStage, multiTimemission, multiTalk}, have: {mapKeys: Set<number>, enemyIds: Set<number>, poi: {[mapKey]: {enemies, chests}}}) -> {rows: {multi, multiStage, multiTimemission, multiTalk}, events: Event[], report: {served: number[], leftOut: [stageId, why][]}}`; `patch(masterDir) -> same`. `Event = {eventKey: string, banner: string, rows: [{multiId, start, end, stageStartId[], stageEndId[], weight[], useAp, coinId}], from: 'YYYY-MM-DD', to: 'YYYY-MM-DD'}` (eventKey = banner image id; rows of one banner and one run of consecutive weeks). Writes `game_data/multi_events.json` = `{events: Event[], first: '2017-07-24'}` and `game_data/multi_report.json`.

- [ ] **Step 1: Failing tests** on fixtures:
  - `only_valid_2017_2021`: rows with `valid 0` or `startTime` outside 2017-01-01..2021-12-31 (e.g. the 2037 sentinel) are dropped.
  - `stage_needs_map`: a stage whose `stageBinId || multiStageId` has no map → `leftOut` `[id, 'no map']`; a row keeps only playable stages in its ranges; a row with none is dropped.
  - `stage_needs_enemies`: a POI enemy id not in `enemyIds` → `leftOut` `[id, 'enemy <id> missing']`.
  - `events_group_by_banner`: two rows with the same `bannerUrl` in consecutive weeks → one event, `from` = first Monday, `to` = last Sunday.
  - `talk_and_timemissions_copied`: all `multiTalk` rows, the `multiTimemission` rows referenced by served stages.
- [ ] **Step 2: Run** `node server/test-make-multi.js` → FAIL (module missing).
- [ ] **Step 3: Implement** `build` / `patch`: source path `process.env.KHUX_MULTI_SRC || 'D:/Progetto_Restauro_KH_UX/Reddit Donators/ReLux Team/KHUX_pacchetto_18_11_2026/pkg/server_master'` (absent: keep the placeholder event and log); map keys from `jp_data/multi_stage`; POI read with the event POI reader (`recon/tools` stage_poi format) from the map import of Task 8 (`game_data/multi_poi.json`; absent → only the map check).
- [ ] **Step 4: Run** the test → `test-make-multi: OK`; then the regen line of the HANDOFF on the live master; Expected log `multi: <n> stages served, <m> left out (report game_data/multi_report.json), <k> events`.
- [ ] **Step 5: Commit** — «Union Cross: original multi rows and event index (I-056)».

### Task 3: Schedule

**Files:**
- Create: `server/multi-schedule.js`, `server/test-multi-schedule.js`

**Interfaces:**
- Consumes: `Event` of Task 2.
- Produces: `shownRow(events, {storyDay: 'YYYY-MM-DD', minuteOfDay: number, keptKey: string|null}) -> {event: Event, row}`; `pickStage(row, rnd: () => number) -> number` (weighted by `weight`, over the playable ids of the row's ranges).

- [ ] **Step 1: Failing tests:**
  - `kept_wins`: `keptKey` of an event → that event's row for the time of day.
  - `story_week_window`: day with rows A 07:00-01:59 and B 02:00-02:29: minute 120 (02:00) → B, minute 600 → A.
  - `gap_nearest`: no window at the minute → the row whose window starts or ends nearest.
  - `before_first`: `storyDay '2016-05-02'` → the first event (2017-07-24).
  - `after_last`: a day after the last event → the last event.
  - `kept_unplayable`: `keptKey` not in `events` → the Story week's row (never null).
  - `pick_weighted`: weights `[10000, 0]` → always the first; `rnd` 0.99 with `[5000, 5000]` → the second.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (story day's weekday = the original row's day within the event week; the time of day comes from the server clock). **Step 4: Run** → OK. **Step 5: Commit** — «Union Cross: event schedule (I-056)».

### Task 4: Routes 158-166 and room state

**Files:**
- Modify (rewrite): `server/multi.js`; Create: `server/test-multi-routes.js`; Modify: `server/server.js` (`multi()` ctx)

**Interfaces:**
- Consumes: Tasks 1-3.
- Produces: `makeMulti(ctx)` with `respond(kind, res, body)`; `player.multiRoom = {roomId, multiId, multiStageId, eventKey, created, cleared: false}`; ctx adds `schedule()`, `keptKey()`, `storyDay()`, `startPhoton`.

- [ ] **Step 1: Failing tests** (stub ctx):
  - `status_one_event`: `multiEvents.length === 1`, fields `multiId, useAp, endTime, bannerUrl`; `serverAddress` = `<host>:5055`.
  - `status_never_empty`: no events file → the placeholder event (no crash).
  - `create_room`: `multiStageId` from `pickStage`, `timeMissionIds` from the stage's `timemissionStartId..EndId` (one per `validTimemission` slot), `userTreasures` from the POI, `multiRoomId` increasing and saved.
  - `recreate_replaces`: `/multi/recreate` with `prevMultiRoomId` → new room, old one dropped.
  - `room_keeps_stage`: changing `storyDay` after create does not change `player.multiRoom.multiStageId`.
  - `members_empty`: action 166 → `matchingMemberList: []`.
  - `board_safe`: the Cross Board request (find its action in the client API map; if it is a sphere/board action, an empty board) → a valid empty answer.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** by merging ReLux's `multi.js` routes with the schedule. **Step 4: Run** → OK. **Step 5: Commit** — «Union Cross: routes on the schedule (I-056)».

### Task 5: Clear and rewards

**Files:**
- Create: `server/multi-rewards.js`, `server/test-multi-clear.js`; Modify: `server/server.js` (`multiclear` kind, `userPoint.multiPoint`, mission counters for Union Cross conditions)

**Interfaces:**
- Produces: `clearRewards(stageRow, timeMissionRows, req) -> {items: [{type, id, num, skillId?, skillLv?}], coins: number}`; server: `respondMultiClear(res, body)`.

- [ ] **Step 1: Failing tests:**
  - `rewards_alone`: a stage with `clearmission` 32 x100, damage-MVP `[32,32,32]` `[150,100,50]`, nohelp 32 x100, one done time mission 32 x75 → coins 425 (rank 1 = 150).
  - `non_coin_items_paid`: a damage-MVP item type 3 → granted with its skill (as `grantItem` ctx of I-392).
  - `paid_once`: the same body twice for the same `multiRoom` → second pays nothing (`cleared` flag).
  - `userpoint_multipoint`: after a clear `userPointData().multiPoint` equals the balance; a regen does not touch it.
  - `missions_count`: the Union Cross mission condition(s) (12 / 44, read `MISSION_COUNTER`) advance by 1.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** (`/multi/clear` sets `body.stageId` from the room and goes through `respondStageClear`; coins are not a material). **Step 4: Run** `node server/test-multi-clear.js` and the full suite (`for f in server/test-*.js`) → all OK. **Step 5: Commit** — «Union Cross: clear rewards and Cross Coins (I-056)».

### Task 6: Union Cross Catalog

**Files:**
- Create: `server/multi-pages.js`, `server/test-multi-pages.js`; Modify: `server/game-catalog-pages.js` (`KEYS` + card), `server/server.js` (routes `/web/multi`, `/web/multi/keep/<eventKey>`, `/web/multi/unkeep`, the panel's `detailUrl`)

**Interfaces:**
- Produces: `catalogPage(events, {keptKey, progress, storyDay}) -> html`; `keep(eventKey) -> {ok, why?}` (only past events, as the other catalogs; one kept, replaces the previous); `player.multiKept`.

- [ ] **Step 1: Failing tests:** one card per event with banner and dates; KEPT tab top left on the kept card; filters (year, world/boss, progress) present; keep of a future event refused; keep replaces; the hub lists «Union Cross Catalog» with the kept event and the Cross Coin balance.
- [ ] **Step 2-4:** Run → FAIL; implement in the catalogue page style (`catalog-pages.js`, `special-pages.js` CSS); Run → OK.
- [ ] **Step 5: Commit** — «Union Cross: catalog in the Game Catalog (I-056)».

### Task 7: Client crash fixes on the room and result screens

**Files:**
- Modify: `recon/tools/make_layouts.py` (and the generated layouts it writes), `docs/notes/union_cross.md`

- [ ] **Step 1:** List the missing textures/layouts of the path (notes «Layouts and textures»: `PopupNormal_Continue_Multi` Plate21 9-slice (I-049), `ActionMap_MultiBoss_EnemyCount`, `ActionMap_MultiBoss_EntryGauge`, `BattleResult_MultiBattle_Win_ver150`, `StartDeckEdit2_FieldMenu_Multi_ver350`, `PartyTop_MultiMemberList_ver150`) and check each against what ReLux shipped and the JP data.
- [ ] **Step 2:** Add a layout test in the existing layout test (Plate21 replaced on `PopupNormal_Continue_Multi`, countdown kept) → FAIL; fix like `NO_PLATE21`; → PASS.
- [ ] **Step 3: Commit** — «Union Cross: room and result screen layouts (I-056)».

### Task 8: Resources (maps, POI, enemies, banners)

**Files:**
- Modify: the map importer (`recon/tools/import_event_stages.py` with a `--multi` mode, or a small `import_multi_stages.py`), `tools/ldplayer/session/build-resources.ps1`, banner tools (`make_special_banners.py`)

- [ ] **Step 1:** Import the `multi_stage` maps of the served stages into the resource staging (client path `multi_stage/mp_stg<id>*.bin`), POI into `game_data/multi_poi.json`; missing enemies from the 2021 master / JP data into the private enemy records (as event enemies); rerun Task 2's builder; Expected: report lists only stages without map/enemy.
- [ ] **Step 2:** Banners: the event `bannerUrl` images from `reference\union_cross` (900x200 / 640x140) into the catalog cards and the panel; report banners not found.
- [ ] **Step 3:** Revision +1 in the 4 session scripts, `build-resources.ps1 -Append -Verify`, `update-resources.ps1`. Expected: «identici ... versione incrementale <n> pronta».
- [ ] **Step 4: Commit** — «Union Cross: maps, enemies and banners in the resources (I-056)».

### Task 9: Notices, docs, bench

**Files:**
- Modify: `server/routes-info-album.js` (+ `node server/export-notices.js`), `server/test-notices.js`, `docs/notes/union_cross.md`, `docs/ISSUES.md` (I-056), README / README.it / THIRD_PARTY_NOTICES (ReLux credit), `HANDOFF.md`

- [ ] **Step 1: Failing test** in `test-notices.js`: a «Union Cross» notice (IMPORTANT) with: solo rooms, original data and maps (ReLux Team credit), all day + rotation, first event before 2017-07-24, Keep in the Game Catalog, one Cross Coin balance kept for the Cross Boards (coming) and marked {not original} (the original had one pool per event, spendable only during it), stages left out; one-liners ≤ 45 chars.
- [ ] **Step 2:** Write the notice → test OK.
- [ ] **Step 3: Bench** (copy of `maxpower`, `relogin.ps1 -Save <copy>`): Quest > Union Cross → panel with the event banner → Begin → deck → room alone → Start → battle → clear → result screen; Cross Coins balance up; catalog Keep of a past event → the panel shows it; Cross Board button → no crash; give up and continue once each. Screenshots to the user.
- [ ] **Step 4: Commit** — «Union Cross Part 1: Notices, notes, bench (I-056)».
