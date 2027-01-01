# Union Cross (multiplayer)

«Union Cross» section of the Quest screen, unlocked after Quest 24. Server:
`server/multi.js` (hooked in by `server.js`: routes `/multi/*` -> `multi().respond`), tables
`server/make-multi.js` (was make-multi-tables.js).

<a id="api"></a>
## `/multi/*` actions

| Action | Request body fields | Response read by the client |
|---|---|---|
| 158 GET `/multi/status` | none | `serverAddress` string (req.), `multiEvents[]` (req.; element: `multiId` int, `useAp` int, `endTime` "YYYY-MM-DD HH:MM:SS", `bannerUrl` string), `multiUsers[]` (optional, elements like `supportUsers`) |
| 159 GET `/multi/talk` | none | `multiTalkIds[]` |
| 160 POST `/multi/create` | `multiId` | `userRandomEnemies[]`, `userEnemyDropItems[]`, `userTreasures[]`, `userRandomEnemyLevel[]` ({`uniqueSymbolEnemyId`, `addLevel`}), `timeMissionIds[]`, `multiStageId` uint, `multiRoomId` uint64 |
| 161 POST `/multi/recreate` | `multiId`, `prevMultiRoomId` | as 160 |
| 162 POST `/multi/start` | `multiId`, `multiStageId`, `userKeybladeId`, `roomCreateUserId`, `multiRoomId`, `isSteal` | `userData.userPoint`, `userKeybladeId` uint64, `campaigns[]`; then the client takes the room from its Photon connection and prepares the battle |
| 163 POST `/multi/clear` | `exp`, `money`, `lux`, `getPoint`, `materialId`, `number` | as `/stage/clear` (userPoint, userDetail, rewards, stageResumption, Burst lists): automatic schema, never seen |
| 164 POST `/multi/retire` | none | only `ret` |
| 165 POST `/multi/continue` | none | `userKeyblades[]` |
| 166 GET `/multi/matching/member/list` | none | key **`matchingMemberList`** (elements like `supportUsers` of `/stage/support/list`); empty accepted |

- Before the work: `/multi/status` passed with the schema (`serverAddress`, `multiEvents` empty) and
  166 received only `ret` -> rejected -> «200 ERROR :166».
- Public servers (thethiny/KHUx-Server etc.): to be checked (research in
  `reference\union_cross\NOTE.md`).

<a id="flusso"></a>
## Flow in the client

1. Tap on «Union Cross» (Quest screen): `/multi/status`, then `/multi/matching/member/list`, then the
   panel `AdventureTop2_Multi_Button`.
2. The panel needs **at least one entry in `multiEvents`** (empty = crash) and a row of the `multi`
   master for `multiEvents[0].multiId` (missing row = crash); the row's `detailUrl` (empty = Detail button
   hidden). Buttons: `Button_MultiStart`, `Mu_DetailButton`, `Button_Mu_Board` (board),
   `Button_Last_Member` (visible only with a non-empty `matchingMemberList`: opens the list of the Party
   members looking for companions, `PartyTop_MultiMemberList_Scene_ver150`, through action 166).
3. `Button_MultiStart`: stage parameters from `multiEvents[0]` (useAp, multiId) -> deck screen
   (`StartDeckMultiScene_ver260`).
4. Deck confirmation -> matching panel
   (`StartDeckMulti_PartyMatching_Base/HostPanel/GuestsPanel/AcceptPanel`) and **`/multi/create`**.
5. After `/multi/create` the client connects to a Photon server at `serverAddress` from `/multi/status`
   (custom authentication, master server, UDP), joins a lobby named `"50:<hex hash>:<n>"` and creates or
   joins a room (room properties `"%d:%d:%d"`).
6. In the room the host presses Start (`Button_Start`/`Button_LockStart`) -> `/multi/start`
   (`roomCreateUserId`/`multiRoomId` taken from the Photon room) -> battle synchronized with Photon
   events -> `/multi/clear` or `/multi/retire`; result `BattleResultMultiScene_ver150`. Connection error:
   `StartDeckEdit2_MultiConnectionError`.

<a id="offline"></a>
## What works offline and what does not

- `server/multi.js` (I-056 Task 4, merged from the ReLux Team's version): `/multi/status` with `serverAddress =
  <host of KHUX_PUBLIC_URL>:5055` and **one** event: the kept event (`player.multiKept`) or the Story week's row by time of day
  (`multi-schedule.js` on `game_data/multi_events.json`); a row with no served stage gives way to another row of its event, then
  to the nearest event, then to a master row (never an empty list); `endTime` = end of the Story / Shop week. `/multi/create` and
  `/recreate` pick the stage once (row `weight`, served `multiStage` ids), one time mission per `validTimemission` slot (weighted by
  `weight<slot>`), the POI chests, and save `player.multiRoom = {roomId, multiId, multiStageId, eventKey, created, cleared}`
  (a recreate replaces the room); 166 with `matchingMemberList: []`; `/start`, `/retire`, `/continue`, `/talk`; `/clear` from the
  automatic schema until Task 5.
- `server/make-multi.js` (run by make-game-tables.js, I-056): master `multi`, `multiStage`, `multiTimemission`,
  `multiTalk` from the donated 2021 master (only stages with a JP map, and with POI enemies in `enemy.json` once
  `game_data/multi_poi.json` exists), `game_data/multi_events.json` (one event per banner and run of weeks) and
  `multi_report.json`. Without the donor source the old placeholder event (multiId 1 on stage 1010) is written.
- Photon emulator (`server/photon.js`, the ReLux Team's) on UDP 5055 (`KHUX_PHOTON_PORT`, `KHUX_PHOTON=0` turns it off),
  started with the server; game server address = the `/multi/status` one.
- **Photon in its own thread (08-12-2026).**
  - Symptom: on the phone (07-12) and on the companion on the emulator (08-12, reproduced 2 times out of 2), the client sent `/system/errorlog` type 100 code 1040 «connectionErrorReturn» about 3-5 s after every `/multi/clear`. The Photon connection closed on timeout (DISCONNECT flags 2) instead of normally (flags 1).
  - Cause: `/multi/clear` is answered like `/stage/clear` (inventory, keyblades, missions, event notices). It takes 0.45-1.5 s on the PC and several seconds on a phone, and Photon ran in the same Node thread. The client's PING went unanswered, it retransmitted, gave up and disconnected. The trace (`KHUX_PHOTON_TX=1`) showed the PINGs of those seconds all processed together right after the clear.
  - Fix: `startPhoton` runs the emulator in a `worker_threads` Worker (`photon.js` has no server state; the companion's Node is 18.20.4). Log lines are forwarded to the server log. `KHUX_PHOTON_THREAD=0` keeps the old in-thread mode.
  - Checks: `test-photon.js` `photon_answers_while_server_busy` (a CONNECT is answered in a few ms while the main thread blocks 1.5 s; it fails in-thread). On the companion on the emulator, after a clear the connection closes normally with no 1040.
- **Faster clear answer (08-12-2026).** `/multi/clear` and `/stage/clear` on the phone save went from ~525 to ~185 ms on the PC:
  - per-request file stat cache: `fileStat`, `beginStatScope` / `endStatScope` in the HTTP handler; ~1,300 statSync per clear, slow on Android shared storage; `test-stat-scope.js`;
  - Keyblade sub-slot medal index built once per answer (`keyblade-evo.js` `subslotIndex`);
  - master-derived indexes rebuilt only when the file reloads (`masterDerived`: `multiDecksUnlocked`, `lastStoryStageId`).
- Cross Board button (`Button_Mu_Board`), bench 04-12: `POST /user/sphere/reset`, `GET /user/point`, `POST /user/sphere/check`
  (twice); with no type-9 board the client shows its own «No Cross Boards.» screen (no crash).
- **Not possible offline: the room and the match.** `/multi/start` arrives only after entering
  the Photon room, and the battle is synchronized with Photon events. It needs an emulator of a
  Photon master/game server (UDP «Photon reliable UDP» + Protocol16 serialization, operations
  Authenticate/JoinLobby/JoinOrCreateRoom/RaiseEvent, maybe encryption) with a single player in the
  room: a separate piece of work. The bench `[photon]` logs are the starting point.
- NPC companions: in the client there is no trace of filling with AI (the members come from the room).

<a id="mappe"></a>
## Maps, enemies, rewards and banners (I-056 Task 8)

- **Maps.** `recon/tools/import_multi_stages.py` imports the JP 4.3.1 `multi_stage/mp_stg<key>.bin` + `_NN.bin` + `.mwp` (the
  client reads all three: WW 4.3.1 strings `multi_stage/mp_stg%08d.bin`, `_%02d.bin`, `.mwp`) of every `multiStage` row of the
  donated master (key = `stageBinId || multiStageId`), byte for byte, highest JP revision, into `stage_gen\multi_stages\stage`
  and, with `--stage-dir D:\Progetto_Restauro_KH_UX\stage_gen\files\multi_stage`, into the resource staging (build-resources.ps1
  packs the whole `stage_gen\files`, so the client finds `multi_stage/...`). A map with a missing STG / part, an old format, an
  incoherent stage or a room that is not served is left out (report `stage_gen\multi_stages\report.json`).
- **Dedup stubs.** Two maps lack their part 01 in the JP extraction although the game had it as a byte copy of another map's
  part (research `tmp\uc_missing\report.md`): 31013303 part 01 = `mp_stg31013301_01.bin`, 31013804 part 01 =
  `mp_stg31009701_01.bin` (`PART_SOURCES`, listed under `partSources` in the report; declared in the Union Cross notice).
- **Rooms.** The import writes the rooms of every map it could read to `tmp\uc_maps\multi_rooms.json`; `make_jp_rooms.py
  --story-only` builds them too (`--multi-rooms`; an absent list adds no room). Order: import (list) -> `make_jp_rooms.py
  --story-only` -> import again with `--stage-dir`.
- **POI.** `server/game_data/multi_poi.json` (stage_poi.json format, keyed by map key): `make-multi.js` serves a stage only when
  its key is there (a key the import left out = «map not imported»), every enemy is in `enemy.json` and every reward row its
  enemies and chests name exists: a master row, else the donor 2021 row (appended to `reward.json`, arrays cut to
  `validReward`; a donor row naming a medal we do not serve leaves the stage out). `server.js multiPoiFor` copies the POI under
  the `multiStageId`.
- **Enemies.** The rows the maps name and our master lacks come from the donated 2021 enemy table into the private event enemy
  file (`tmp\uc_maps\add_uc_enemy_rows.py`, the add_i348c_rows.py procedure: `part: unionCross`, served models only); they enter
  the master with `KHUX_EVENT_ENEMIES=1`. Two rows whose model is not drawn (Heartless Tsum 11528, Holiday Sleigh 201901641)
  are not added: their stages stay out (never substituted).
- **Names.** Event names from the khuxwiki «List of Union Cross Events» (`reference\union_cross\data`, `KHUX_MULTI_WIKI`): the
  period (Pacific days) holding the event's first start; the banners of one period share its name; no period = the card keeps
  «Union Cross · <first day>».
- **Banners.** The original banners of the `bannerUrl` keys are fetched once into `reference\union_cross\banners\row_<key>.png`
  (`tmp\uc_maps\fetch_uc_banners.py`: the make_event_banners.py fetch with `KHUX_NOTICE_IMG_BASE`; local only), then
  `python -I recon/tools/make_special_banners.py --section multi` writes the 640x140 cards `game_data/multi_img/<trimmed
  key>.png` (+ `0.png`). The master `multi.bannerUrl` is the card path (`/web/multi/img/v<MULTI_IMG_VERSION>/<key>.png`, made
  absolute by server.js, in `/multi/status` too): the panel shows the original banner from our server, never the original host.
- **Cross Coin icon.** `make_coin_icons.py` key `cross` = `IncentiveIcon_32` (JP 4.3.1 `img/incentive`), the catalogue chip.

<a id="part1"></a>
## Part 1 state and rules (I-056, 04-12-2026)

Spec `docs/superpowers/specs/2026-12-04-union-cross-part1-design.md`, plan `docs/superpowers/plans/2026-12-04-union-cross-part1.md`,
master revision 451, resources 252. The in-game Notice «Union Cross» (server/routes-info-album.js, one-liners in
server/notice-summaries.js) says only what a player notices; the server rules behind it:

- **Clear = quest clear.** `/multi/clear` goes through `respondStageClear` with `stageId = multiStageId`: it counts as a quest clear
  (mission condition 1), writes `stageScores` / `clearMissions` under the multiStageId, and gives the raid Eggcognito points as any
  clear. The Lux Bonus factor comes from the Story current stage (`player.currentStageId`), not from the multi stage.
- **Union Cross missions.** `missionCount('union', 1)` per paid clear: Beginner condition 44 («Complete Union Cross quest x 10») and
  Weekly condition 12. The Weekly missions are party missions (I-365): condition 12 counts only inside a party (Other > Party, the
  player alone), so a player without a party does not move it. With Union Cross back every Weekly can be completed, so the VIP benefit
  (all the Weekly Missions) can be earned: the VIP lines of the Notices were updated (rules notice, VIP Draws, Special Quests, Raid
  Bosses, Missions; the in-game FAQ of server/legal-pages.js).
- **Solo rewards.** Completion mission, the time missions of the room the client reports, damage MVP rank 1 and «No Support Needed»
  (as a host alone); the support MVP is not paid. Paid once per room (`player.multiRoom.cleared`).
- **One Cross Coin balance** (`player.multiPoint`, `userPoint.multiPoint`), never expiring {not original}: the original had one pool per
  event (`coinId` = the event's header multiId), spendable only during it (user decision 04-12, declared in the Notice).
- **Copied map parts.** 31013303 and 31013804 use a part 01 copied byte for byte from an identical part of another stage
  (`PART_SOURCES`, declared in the Notice like the event dedup fills).
- **Left out** (game_data/multi_report.json, 04-12): 81 of 1,074 stages: 63 «no map», 6 «map not imported» (a part missing),
  12 «enemy missing» (Heartless Tsum 11528: 17040600-03; Holiday Sleigh 201901641: 31009700-04, 31009750-52; their models are not
  drawn, never substituted). After the 06-12 launch fix (scratch run): 1,003 of 1,098 served, 95 left out (64 «no map», 19 «map
  not imported», 12 «enemy missing»). The Notice reads the counts from multi_report.json (`multiStageLine`).
- **Launch events (fix 06-12, research `tmp\uc_rewards_research\report.md` §2).** In the donor `valid` is the number of stage
  slots of a `multi` row: (2,2) 747, (3,3) 348, (4,4) 60, and 5..10 only on the 7 launch events 2017-03-20..06-25. The old filter
  `valid 1..4` dropped them; `make-multi.js` now reads every row with `valid 1..SLOTS` (10). A `stageEndId` 0 means the start stage
  only (rows 17032301 / 17032302, slot 17040600 of 17040601 / 17042001 / 17051701, and 30000020 of the September 2017 rows, now
  reported as «no map»). Served stages per launch event (scratch run 06-12): β Ver 17032301 (03-20) 3, Get Moogle Avatar Parts!
  17032302 (04-12) 6, Union Cross 17040601 (04-28) 12, Water Samurai 17042001 (05-17) 13, Beat Adventurer 17051701 (05-31) 14,
  Challenge Boss 17052501 (06-12) 18, Challenge Boss 2 17052502 (06-19) 21 (10 stages new to the served set). Left out from their
  ranges: 17032300 / 02 / 03 / 04 / 10 / 12 / 13 / 16, 17040604 / 08, 17042000-04, 20000001 / 02 «map not imported» (a JP map part
  missing), 17040600-03 Heartless Tsum. The β Ver row starts before its wiki period (04-06): its name is the first wiki period
  starting inside the row. Their cards need `make_special_banners.py --section multi`; no original banner of the 7 keys is local
  yet (plates until fetched).
- **First event.** The schedule's first row starts on 2017-03-20 (launch row 17032301, «Union Cross β Ver»; Union Cross launched on
  2017-04-06); before the 06-12 fix it was 2017-06-26. Story weeks before it show it. The Notice line takes the date from
  multi_events.json (`multiFirstLine`, the launch date declared). `make-multi.js FIRST` (2017-07-24, written into
  multi_events.json `first`) is not read by the schedule.
- **Windows.** The banners name Bonus Times or extra hard bosses at given hours (e.g. «BONUS TIME AT 4AM, 10AM, 2PM, 7PM & 11PM PT»):
  the short windows were the hours of those rows, the event stayed open. The served rotation picks the row of the time of day and
  fills the gaps with the nearest window {not original}. Whether the row times are UTC or Pacific was not checked.

### Bench 04-12 (resources 252, rev 451, save uc451 = copy of maxpower)

Screenshots in `D:\Progetto_Restauro_KH_UX\tmp\uc_bench`.

- OK: Quest > Union Cross panel with the original banner, AP 0, not shown closed (the `endTime` concern of Task 4); a Keep from the
  Union Cross Catalog (POST /web/multi/keep/oSsqNebtx) makes the panel show the kept event (06/26-07/09 banner).
- OK: **Cross Board** button: POST /user/sphere/reset, GET /user/point, POST /user/sphere/check (twice); the client shows its own
  «No Cross Boards.» screen, no crash; BACK returns to the panel.
- OK: Begin -> deck («Begin with Party» grey, «Begin Now») -> /multi/create (stage picked), Photon: Authenticate, JoinLobby,
  JoinRandomGame (32760), redirect, Authenticate on the game server, JoinGame (226) with the join event; then /multi/start and
  POST /user/sphere/reset. The client never shows a room: «Begin Now» goes straight to the battle load.
- **CRASH** 2-3 s into the battle load, on every stage tried (31023000, 31023002, 20000003): SIGSEGV null pointer + 0x2c, GLThread.
  Frames (Ghidra, image addresses): 0x1251ac8 in FUN_0125194c (ImageView::loadTexture, LOCAL) -> 0x126f988 FUN_0126f95c ->
  0x12db038 FUN_012dafc0 (Sprite create: texture cache lookup FUN_01372560 returns NULL, the init reads it). The name string in
  rbx was 46 characters long (e.g. `cocostudio/publish/Multi_TimeMisson_Panel0.png`).
- Cause: the WW 4.3.1 resources (names_v4.tsv) lack the Union Cross battle HUD. Missing and present in JP 4.3.1:
  - textures of the battle layouts: Multi_TimeMisson_Alert1 / EnemyPanel0 / Panel0 / TimeNum / TimePanel0-3 / title / Start06
    (ActionMap_StatusField_Multi, ActionMap_Success_Treasure_Null), MultiInfo_AvatarMask1 / Panel1 / Panel2, MultiFever_Gauge0-2 /
    Txt0 / btn0-2, Multi_NamePanel0 / 1 (ActionMap_PlayerNamePanel, PartnerNamePanel, MultiRevive), MultiComment_But2 / 3,
    MultiComment_SelectBut1 / 2, Plate17, SphereMap_Mark (result layouts); `image.png` of three layouts is in no source;
  - other JP files named for Union Cross: ActMapMultiAnim (ExportJson + plist + png), MultiBoss_Entry, MultiComment_Arrow1 /
    SelectPanel, MultiInfo_AvatarPanel, MultiRevive_Eff3, Multi_Banner01, Multi_TimeMisson_Start / Success0-1 / TimeOver0-1,
    Result_Multi_Win, the ver210 / ver220 result layouts, StartDeckEdit2_FieldMenu_Multi(_ver340), img/ui/Mu_Pa_Name1 / 2,
    img/incentive/SpherePointIcon_Multi, img/adventure/stage/stage_select_ico_Multi, lwf/effects/Multi_Battle_Symbole,
    _Symbole1, _Symbole3, _Symbole5 (with 30 textures), lwf/heading/Multi_target_battle_start2 / 3.
  94 files in all (`D:\Progetto_Restauro_KH_UX\tmp\uc_bench\jp_multi_missing.py` lists them). Fix: a new originals.tsv section from
  the JP root, then the resources build; then rebench clear (type-32 enemy / chest drops and medals paid once, balance before /
  after, a second clear pays nothing), the client time-mission field, give up, continue (PopupNormal_Continue_Multi / Plate21).
- Not reachable because of the crash: the result screen, the Cross Coin balance after a clear, give up and continue.
- The Union Cross card of the Quest screen (user 06-12, as the Special / Events tabs): `/stage/achievements` multi = the served
  quests of the event the panel shows now (the kept one, else the Story week's), one objective each (a multiStage has one
  completion mission, paid at every clear), done when cleared (stageScores entry); no event 0/1 (server.js multiAchievement).
  The ReLux server counted every multi stage with a stageScores entry.
- Battle HUD (06-12): the 94 JP 4.3.1 files the battle lacked are in originals.tsv section 73 (resources 253); the textures
  lettered in Japanese are to be checked after the rebench.

<a id="part2"></a>
## Part 2: Cross Boards (I-056, 06-12-2026)

Spec `docs/superpowers/specs/2026-12-06-union-cross-part2-cross-boards-design.md`. Boards are sphere type 9.

- **Data.** `server/make-multi-boards.js` copies the original type-9 rows (sphere / sphereArray / sphereMasu, ids 2900001..2911102) of
  the donated 2021 master (`KHUX_MULTI_BOARDS_SRC`, the master folder) into the generated tables, with the board -> coin table of the
  private builder (`KHUX_CROSS_BOARDS`), and writes `server/game_data/multi_boards.json` = `{coins, weekCoin, eventCoin, openAfter,
  labels, report}`. The server reads that file, or the path in `KHUX_MULTI_BOARDS` (tests). Without the file there is no Cross Board
  anywhere («No Cross Boards.»). `node server/make-game-tables.js` runs the builder.
- **Costs and rewards.** The original ones, unchanged. One Cross Coin balance (`player.multiPoint`), never expiring {not original}.
- **Coin rule** (`routes-multi-boards.js` `shownCoinOf`): the coin of the shown event's rows, else `eventCoin[eventKey]`, else
  `weekCoin[start of the Story week]` (the date part of `storyCtx().shopFrom`: a Thursday, Wednesday or Friday), else none. Only the boards of that coin are handed out. The catalog card count
  (`boardCountOf`, «N Cross Boards») applies the same rule with the Story week of the event's first row.
- **Chained boards.** `openAfter` (openId 5): a board opens when its `openParam` board is complete.
- **Timed boards.** The timed openings (Thumper 8-9, Darkgnaw, Booster [Org XIII]) are simply handed out with their coin.
- **Gender boards.** kindId 0 / 1 / 2 are all handed out (the client does not filter; the card shows a gender icon). Confirmed by the user 06-12.
- **Chat phrases (user 06-12 «like the original»).** `/multi/talk` answers the phrases the player owns (`multiTalkIds`, as the ReLux
  server): `talkStart` of `multi_boards.json` (make-multi-boards: the `multiTalk` phrases no type-9 board of the source pays = talkIds
  1-20, the starting set, never a reward, plus 16 phrases on no board, unlocked {not original}) and `player.multiTalk` (a bought type-31
  cell, `grantSphereReward` -> `multi.js unlockTalk`, once per phrase). Older saves: `player.multiTalk` is built once from
  `multiTalkCells` (06-12 records) and the type-31 cells of the boards already bought (`multiSphere`, completion included). No
  `talkStart` (no index, or one written before this change): every phrase. 30 phrases are only on boards not served yet. The earlier
  reading «8 equipped slots» (I-299) was a guess: bench the «Select a chat phrase» screen with a list longer than 8.
- **Ticket cells (41).** The currency named by the board (`ticketByBoardName`), else `ticketByBoard` in `multi_boards_config.json`
  (label `ticketByBoard`): the «Completion Rewards» boards 2911064 / 2911075 / 2911085 of the Monday challenges of 2021-02-08 / 15 / 22
  pay 50 **Moogle Points** (notices: «Complete the challenge and receive 50 Moogle Points»), not Draw Tickets. 2911064 and 2911085
  share masu 4911064: boards sharing a masu row must resolve to the same ticket, else the build stops.
- **Launch boards (06-12).** The 7 launch events have `coinId` 0 and the 2017-04-06 notice says one coin pool per event: the private
  builder (`tmp\uc_boards\build_cross_boards.py`, fix round 2; `KHUX_MULTI_EVENTS` = a scratch schedule for test runs) gives each its
  own coin `event:<eventKey>` (as `event:oTSUNaweb`) with its 49 boards (2900001-05, 2900006-13, 2900014-23, 2910024-31, 2910032-41,
  2910042-45, 2910046-49). Unassigned 101 -> 52 (Faline / Baymax / Pascal / Gems / New Year's Chirithy Hat: no maps; Starry Ribbon:
  Holiday Sleigh not drawn). Built with a schedule lacking the launch events the boards stay unassigned.
- **Held boards.** `report.held` / `heldBoards` (`multi_boards_config.json`): empty since fix 2 of 06-12. The FINAL FANTASY
  (2910187), 7★ R Booster (2910283) and Organization XIII (2910290) boards are served with their Boosters (private
  `build_boosters.py`): Organization XIII = medal code 181111 (on every khuxwiki medal), FINAL FANTASY = code 180223 of ours on the
  donor FF-series (code 7) names, both labelled `boosterGroupDeduced` (board label, Notice line); 7★ R = donor code 180702 (only on
  7★ Reversed rows; its sibling 180701 only on 7★ Speed rows = JP «★7 SPEEDブースト» of 2018-07-02), covering every 7★ Reversed
  medal of ours as notice 42157 says, as Prime 7★ (180771). A medal row holds 3 codes: Prime - Illustrated Roxas / Axel 7★ R carry
  181111 in the donor WW master too, so (06-12, rev 459) they give up our series code 7 (no Booster uses it) and hold
  181111, 180702 and 180771 (`make-emblems.js` `addGroupCodes`).
- **Save keys.** `player.multiSphere {boardId: {id, unlock[], getDatetime}}` (kept for good: progress returns with the coin) and
  `player.multiSphereSent [boardId]` (the type-9 boards the client holds as far as the server knows).
- **Notice / catalog.** Notice «Union Cross» section «Cross Boards»; each Union Cross Catalog card shows its board count.
- **Catalog cards and detail page (07-12-2026, user request).** Each Union Cross Catalog row shows the event's Cross Board cards under its banner (as the Coliseum Catalog: left column `.lc`, neutral box without a picture, completed / not completed board mark on the name, CROSS BOARDS filter), and the row, banner, name and › open `/web/multi/event/<eventKey>?from=catalog` (`multi-pages.js` `detailPage`; exact key, a trailing-space key encoded as %20, the trimmed key also resolves; unknown: 404). Sections: Event (dates, game year, progress), Quests (served multiStage ids, clear mission, cleared or not), Cross Boards (`detail-cards.js` boardTable in Cross Coins). The Game Catalog hub «Kept now» card opens the kept event's page. Web cards: `make-multi-boards.js` writes `game_data/multi_board_art.tsv`, `build-resources.ps1` makes `game_data/multi_board_img` with `make_avatar_card_web.py` (served at `/web/multi/board-img/v<N>/<id>.png`). Not shown (no data): quest names (multiStage rows have none) and per-quest map origin (WW 2018 / JP / generated).
- Bench done 06-12 (save uc451): login popups for 3 boards with gender icons, list, balance, one node bought (-100), Unlock All (-3400) -> COMPLETE with the chat phrase «Kupo!», chain opened (2910051). Board pictures added from the donated WW 2018 container (originals.tsv section 74, resources 255): I-395.

<a id="banco"></a>
## Test on the bench

1. `node server\make-game-tables.js` (regen line of the HANDOFF), then server restart with master revision + 1
   (`relogin.ps1 -Revision <n+1>`).
2. Quest -> Union Cross: no more «200 ERROR :166»; the panel shows the event. If it crashes,
   look at the panel (`multiEvents`, `multi` row) and the images of `Mu_Banner`/`Mu_Ground` (empty
   `bannerUrl`).
3. Start -> deck -> confirm: `/multi/create` in the log, then `[photon]` lines (the client tries
   port 5055) and after the timeout the connection error popup.

<a id="layout"></a>
## Layouts and textures of the Union Cross path

Check on `catalog\layouts.tsv`/`textures.tsv` (68 layouts, sub-layouts included, starting from
`AdventureTop2Scene_ver350`, `AdventureTop2_Multi_Button`, `PartyTop_MultiMemberList_Scene_ver150`,
`StartDeckMultiScene_ver260`, `StartDeckMulti_*`, `StartDeckEdit2_MultiConnectionError`,
`BattleResultMultiScene_ver150`, `ActionMap_*Multi*`): **all present** in the resources; no
layout to generate for panel, deck, matching and connection error.

- Textures missing from the WW resources (cited by those layouts) now imported from the JP 4.3.1 root by `recon/tools/originals.tsv`
  section 72 (`recon/tools/test_union_cross_layouts.py`): `MultiBoss_EnemyCount01`, `TimeAttack_num1`, `MultiBoss_EntryGauge01/02`,
  `But32_Disable/Off/On`, `Multi_Info_title`, `Multi_Member_Panel0`, `Bg_Shade_Top`, `Conpane_Top3`. `Plate21` (the 9-slice
  `Countdown_panel` of `PopupNormal_Continue_Multi`, the I-049 crash) and `Result_Clear_Raid` were already imported there. The countdown
  keeps the original Plate21 art, so no `NO_PLATE21`-style replacement is applied to this layout. Takes effect with the resources build.
- In `catalog\missing_layouts.txt`: `PopupNormal_Party_General`/`_JoinRequest` (join
  request by tapping a member of the list: with an empty list it does not
  open), `PopupNormal_Invitation_NotJoin`/`_Invitation_Jewel`/`PopupNormal_Party_Jewel`
  (invitations), `BattleResultMultiRankUP(Lock)Scene_ver220`,
  `BattleResult_GetItemMulti_ver220`, `BattleResult_MultiMember_Panel_ver220` (multi result),
  all the `PartyTop_*` (I-006).
- **First result panel (bench 08-12-2026).**
  - Every Union Cross clear opened with «Raid Boss Defeated!». The WW resources serve the 2016 `BattleResult_MultiBattle_Win_ver150`, the panel `BattleResultMultiScene_ver150` shows before the rewards. That revision is a tall `Result_Clear_Win` with an image heading `Line` = `Result_Clear_Raid` and a `Txt_Wording` label.
  - The heading image differs by language. JP 4.3.1 reads 討伐成功, a generic «defeated». The 2016 and 2018 WW copies read «Raid Boss Defeated!».
  - The WW 2018 download container (ReLux Team pack, records at their 2018 index offsets) holds the later revision, a short `Result_Clear_Win_S` panel (750x322). It has Lux, level and gauge only, with no heading and no wording. Its `BattleResultMultiScene_ver150` moves `LevelUP_Anime` (y 195 -> 321) to fit the panel.
  - All three files are served from those records: originals.tsv section 79, checked by `test_union_cross_layouts.py`.
  - Raids use `BattleResultReidScene` and keep their heading.
  - Benched on resources 265 (save uc451, Donut Cap Expert): after QUEST COMPLETE the short panel shows CONGRATULATIONS, Lux and the level bar, then the Cross Coin rewards.

<a id="originale"></a>
## What the original was like (`D:\Progetto_Restauro_KH_UX\reference\union_cross\NOTE.md`)

- Union Cross panel of the Quest screen: event banner, AP pill, «Details», big red
  «Begin»; on the right «Cross Board» and «Previous Members» (= `Button_Mu_Board`,
  `Button_Last_Member`).
- Up to 6 players of the same Union; «Start with Party» with «Lock Party»; otherwise public
  matching. Lobby: host + 5 columns, countdown. If nobody joins the host can start
  alone (but always in a Photon room); no filling with NPCs.
- Cross Coins (rewards: completion 150, «No Support Needed» 100, MVP 150, mission 75) spent on the
  event Cross Boards: `coinId` of the `multi` master is probably the event currency.
- No public rows of the `multi*` masters and no JSON example of `/multi/*` (thethiny does not
  implement multiplayer); list of the 2017-2021 events in
  `reference\union_cross\data\khuxwiki_Union_Cross_Quests_wikitext.txt`. Official banners
  900x200 and 640x140 (`bannerUrl`) in the same folder.

- **User bench 07-12-2026:** the user cleared a Heartless Tsum stage (kept event oIRbNJqiM «Get Tsum Tsum Avatar Parts!», rev 459 / res 258, save uc451): quest cleared, the Heartless Tsum model draws correctly.
- **Room schedules removed (07-12-2026, user):** the original time slots of an event (multi rows) are not shown on the catalog rows nor the detail page: of no use to the player.
- **Progress by Cross Boards (07-12-2026, user):** a room picks its quest at random and the player cannot choose it, so the catalog rows, the PROGRESS filter and the detail page no longer count cleared quests (no Quests section): progress is «X of N Cross Boards completed» (detail page: plus the Cross Coins to go). Board strip: two lines (12 cards; more: 11 + a «+N» tile); on phones the Coliseum size (44px) in two lines of a fixed height so the card grid stays level (user 07-12: 34px too small).

<a id="i-398-cross-board-pictures"></a>
### I-398: Cross Board pictures (07-12-2026)

User report on «Balloon Naminé» (2910888-2910904): the Spirit Part card shows a grey spirit with glasses, «Magic Mirror» has a purple background like a raid board, one card is blurry. Audit of the 1,102 container pictures (private `tmp\uc_board_audit`):

- **Cause.** The WW container records (I-395) hold one picture per recurring board name; the original game changed the picture per set or event. Byte-identical pictures are shared by boards of different contents: 33 Spirit Part boards from 2910579 (Fungus's Glasses, Nov 2019) to 2911045 all show the Fungus's Glasses spirit; khuxwiki has a distinct preview for each («Preview - Spirit Part (21)» = Balloon Naminé).
- **Purple Magic Mirror.** The 47 «Magic Mirror» pictures are the WW event / raid board art `ev2-magic-mirror` (MSE 0.002 against our raid board card 3000494). Raid boards use purple backgrounds (45 of the first 400 raid cards), no Cross Board preview on khuxwiki does. The Sept 2020 Cross Board is Set F «Preview - Magic Mirror 3» (one 6★ Magic Mirror, teal style).
- **Blurry.** 74 pictures are 144 px: 3 are original 144 px boards (e.g. Devious Gentleman; the wiki file is 144 px too), 57 are the 2017 Set A picture reused for later sets (Magic Broom, Huey & Dewey & Louie) whose own previews are 306 px, 14 are not mapped yet.
- **Other.** 19 Radiant Rewards boards share one Minnie-ears picture (14 contents); 16 Avatar Parts / Holiday Present / Brilliant Gem pictures are fully transparent. Families whose wiki preview differs only by crop (Munny, gems, Draw Ticket, Spooky Cookie, plain Huey & Dewey & Louie) are the same art: kept.
- **Fix prepared, not built.** 143 pictures from the khuxwiki previews at game size (306 / 144 px RGBA), chosen per board from the wiki Set sections and event dates or the Spirit Part pet part reward (Magic Mirror 41, Magic Broom 39, Spirit Part 32, Huey & Dewey & Louie 23, Subslot Medal 6, Radiant Rewards 2): `tmp\uc_board_audit\fix\img\sphere_incentive`, list `fix_list.tsv`. 19 need review (wiki file cropped: Magic Broom 2 / 4, Magic Mirror Set 1). Open: Radiant Rewards (17) and the blank group need a board -> preview mapping (9 blank-group previews are missing on khuxwiki).
- **Build when approved.** Back up `raid_loc\img\sphere_incentive`, copy the ready pictures, record the khuxwiki source in originals.tsv, `build-resources.ps1` (resources + `multi_board_img` web cards), `update-resources.ps1 -Save uc451`.
- **Staged 07-12 (user approved the 143 pictures).** Backup of the 1,102 container pictures in `tmp\uc_board_audit\backup_sphere_incentive_pre398`; the 143 «ready» pictures copied into `raid_loc\img\sphere_incentive` (same paths, served by the section 74 row); originals.tsv section 78 lists them. The 19 «review» ones, the 17 Radiant Rewards and the blank group are not changed. Next: the resources build combined with the I-397 maps rebuild (`build-resources.ps1` also rebuilds the `multi_board_img` web cards), install, bench the Balloon Naminé boards.
- **19 reviewed boards staged 07-12 (user approved, 162 in all).** Checked against their sphereMasu nodes: 2910096 / 2910100 (Moogle x2, Magic Mirror x2, Huey & Dewey & Louie) take the container original 2900001.png (Magic Mirror Set 1 art, they showed the purple raid art); 2910105 / 2910109 / 2910113 (Moogle x3, Magic Broom 5★, no Mirror) take khuxwiki «Preview - Magic Broom 2» padded to 306 px (frameless, art untouched); the 14 boards 2910124 .. 2910226 (with a Cid 6★) take khuxwiki «Preview - Magic Broom 4» scaled to 306 px (they showed the 144 px Set A picture without Cid). Sheet `tmp\review19_verdict.png`, originals.tsv section 78. Still not changed: the 17 Radiant Rewards boards and the blank Avatar Parts group.

### I-399 attached boards

User ruling 07-12-2026 (option 1). 60 stages have no surviving map (I-056); in some weeks they were the only stages of their coin, so
no event of those coins is served and the 55 boards of the private board table's `unassigned` list (judgements «no served coin
event») were handed out by nothing. `multi_boards_config.json` `attachBoards` appends each group after the own boards of the coin of
the nearest served event (coin windows from the donor multi rows: overlap first, then the smallest gap in days) {not original}:

| Boards | Original coin / rows | Attached to (coin) | Why |
|---|---|---|---|
| 2910422-428 Faline Snuggly (avatar part, S Booster, Mirror / Broom Sets 1-2) | 17096098, 2019-03-09..03-18 | Final Fantasy Record Keeper (17095957) | overlaps its rows (to 03-10) |
| 2910429-435 Baymax Snuggly (avatar part, P Booster, Sets 1-2) | 17096193, 2019-03-18..03-25 | Stitch Hat Mochi Snuggly (17096264) | ends as it starts |
| 2910496-501 Pascal Ornament & Lantern (Radiant Rewards: Spirit parts) | 17097254, 2019-07-01..07-08 | Balloon Magic Broom (17097183) | overlaps |
| 2910502-507 Boo Snuggly (Radiant Rewards: avatar part) | 17097325, 2019-07-08..07-22 | Balloon Magic Broom (17097183) | 1 day after it; Mickey Mask 7 days after the end |
| 2910508-513 Cream Soda (Radiant Rewards: avatar part) | 17097466, 2019-07-22..08-01 | Mickey Mask (17097567) | overlaps (from 07-29) |
| 2910550-563 Get Tons of Gems (Power / Speed / Magic / Sun / Moon Gems 1-2, Sets 1-2) | 17098243, 2019-10-07..10-14 | Moogle Spirit Parts (17098102) | 6 days of overlap |
| 2910642-650 New Year's Chirithy Hat (Spirit part, New Year's Message 1-2 phrases, Chip..Broom core) | 17099114, 2020-01-04..01-13 | Union Cross 5 (17099052) | 2 days of overlap |

Every reward resolves with the existing rules (S / P Booster ids by name: `boosterIdByName`); each board has the label
`attachedBoard`, `report.attached` feeds the notice line (routes-info-album.js `multiAttachedLine`), and the chat phrases of the two
New Year's Message boards are now on served boards (report.talk.onlyOnBoardsNotServed 0: the «still missing» sentence of the notice
drops). An event may now show two boards of one name (its own Mirror / Broom sets and those of the attached week, same cells): both
pay. Pictures: the 55 are in raid_loc; the I-398 causes apply to some (6 Radiant Rewards share the Minnie-ears picture, 2910642 the
glasses Spirit Part, 2910648-650 HDL / purple Magic Mirror / 144 px Magic Broom). 2910648-650 share their cells (masu 4910616-618)
with 2910616-618, whose I-398 pictures are copied to `tmp\uc_board_audit\orphan55` (not staged, user approval pending); the Spirit
Part preview of New Year's Chirithy Hat («Spirit Part (7)») is not in the khuxwiki download. Needs the master run with revision 460.
- **16 Radiant Rewards Boards staged 07-12 (user approved, 181 in all).** They all showed one Minnie-ears picture; each now takes the khuxwiki «Preview - Radiant Rewards Board N (Cross)» of its own reward (avatar part pairs by gender: avatarParts.gender 1 / 2 = board kindId 1 / 2 = Male / Female; spirit parts by name), including the 6 boards attached by I-399 (2910496 .. 2910509, nodes read from the donor master). Sheet `tmp\radiant_compare.png`. 2910564 (Balloon Blimp Chirithy, 2019-10-14) has no preview found yet: it keeps the container picture.
- **Medal drops benched (07-12-2026, user):** kept «Collect Medals to Complete the Hayner & Pence & Olette Medal!» (oukBNRiR6), room 31000003: 9 enemies defeated, 4 of them carry Hayner B 5★ at 25%, 2 dropped and were paid (save uc451: Hayner B 5★ 1 -> 3), Cross Coin +2200, time mission 310000303 paid. The component medals of the «Collect Medals to Complete» events come from the original map drops (Hayner/Pence/Olette B 5★ + Sea-Salt Ice Cream; Pooh/Tigger/Rabbit; Halloween Sora/Donald/Goofy C) and evolve into the trio medal by the master recipes. Chest drops in a Union Cross room: not benched yet.

## One card per event (I-400)

User report 07-12: many Union Cross Catalog cards looked doubled. make-multi.js built one event per original banner, but the
original panel changed its banner during the day: the **Expert** banner («Beat the Challenge Boss», stages ending 50..99) in the
Bonus Time half hours between the normal rows, and in 2017 one banner per day (Hayner & Pence & Olette: 4 daily banners + 4
Bonus Time banners in a 4-day rotation, 10 banners over two weeks). User ruling 07-12 (option 1): one card per event.

- **Rule** (`mergeBanners`): banners merge when they have the same wiki name, share a coin (rows with coin 0, the first row of a
  run, count as any) and their rows overlap or are at most one day apart; unnamed events never merge. On the 07-12 data: 239
  banners -> 170 events, 40 merged groups, no name left on two cards, no group with two coins. The merged event keeps every row
  (sorted), its key is the earliest non-Expert banner, `banners` lists every key (main first) and `expert` the Expert ones.
- **Panel** (`multi-schedule.js byCalendar`): a kept event shows the row its original calendar had on the same weekday and minute
  (each week of the event tried in turn), else the time-of-day match as before. Dry run on the real data: kept Donut Cap on a
  Friday 03:10 / 12:10 -> Expert rooms 31002250, 04:00 / 13:00 -> normal rooms 31002200; kept Hayner at 08:00 Mon..Thu -> the four
  daily room sets 21000001 / 06 / 11 / 16. The Story-week path (absolute time) is unchanged. Client protocol unchanged: the shown row's
  multiId is a master row whose bannerUrl is that banner's card.
- **Compatibility**: a save keeping a merged-away banner key (bench save uc451 keeps `oukBNRiR6`, now in the Hayner event keyed
  `oukhN7auoB`) resolves through `banners` (multi-pages.js makeKeep: key rewritten once; findEvent: an old detail URL opens the
  event; routes-multi-boards.js shownCoinOf: the eventCoin entry of any banner).
- **Pages**: one row per event; the detail page lists the other banners («Banners», the Expert one labelled);
  make_special_banners.py `--section multi` makes a card for every banner. Notice «Union Cross»: one card per event, a kept event
  follows its original week.
- **To bench** (after the master run): the catalog shows 170 cards (Donut Cap once, its page with the Expert banner); keep Donut
  Cap and open the panel inside / outside a Bonus Time half hour of its weekday (Expert banner and boss vs normal); Keep / Remove;
  the uc451 kept Hayner event still kept.

- **I-400 follow-up (07-12-2026, user):** (1) no KEPT tab on the kept banner of the catalog (as the Event / Raid / Coliseum catalogs: the kept row is shown by its style and pill). (2) The panel's Details opens the page of its event in the catalog (make-multi.js: every multi row's detailUrl = /web/multi/event/<merged key>?from=catalog; master run + revision). (3) A kept event replays its original week on the REAL clock (multi.js realOpts: UTC weekday and minute of realNow): before, storyDay (the Story week's Monday) and the game clock (restarts at 2021-05-15) made byCalendar always pick Monday, so the 2017 daily banners never changed. (4) The event page's Banners section (single-banner events: «Rooms and drops») lists every banner with WHEN it shows while kept (UTC week windows, shown in the viewer's time zone by a small script, zone name in the text), Expert or normal, its quests and the medals its rooms drop with the best chance (server.js multiStageDrops from multi_poi.json), and marks the banner shown now (multi current()). Merged rows carry their banner (make-multi.js mergeBanners). Known limit: a banner that only ran in a later week of the event (e.g. the two all-medal banners of Hayner & Pence & Olette's second week) is never reached by the replay (byCalendar takes the first week with a row at that weekday and minute): shown «Not shown while kept»; its medals are on the other banners.
- **Per-banner Keep (07-12-2026, user, not original).** The event page offers «Keep this banner» on each banner of a keepable event (POST `/web/multi/keep/<eventKey>?banner=<bannerKey>`, 404 «unknown banner» for a banner of another event). One keep at a time: `player.multiKept` = the event key, `player.multiKeptBanner` = the banner or null (saves without it keep the whole event). A kept banner: `multi-schedule.js shownRow` keptBanner shows that banner's rows on any day and hour (several rows: the time-of-day match among them), also the second-week-only banners the replay never reaches; keeping the whole event again replays its week; Remove clears both. The catalog card reads «Kept: only banner N · Expert · Wed, Sun»; the page shows «Kept banner», «Keep the whole event» and Remove. Declared NOT ORIGINAL on the page and in the «Union Cross» notice. Live with a server restart (relogin); the banner tags of merged rows need the master run.
- **Bench OK (07-12-2026, user, rev 463 / res 263):** the 103 Cross Board pictures with transparent corners (Baymax Snuggly boards attached to «Stitch Hat Mochi Snuggly», I-399) look right in game.
- **Bench OK (07-12-2026, user, rev 463):** per-banner keep of the Donut Cap Expert banner (o2kyN7H690 ?banner=o2kbNOco2): the panel shows the Expert «Beat the Challenge Boss» banner and its rooms.
- **«Avatar Parts» board pictures (I-573, 01-01-2027):** the pictures of seven boards were one place off in the recovered data, moved to their
  own boards; nine boards without a surviving picture have one rebuilt from the original part thumbnail (originals.tsv section 78).
  Still blank: 2910987-989, 2911065 / 076 / 086, 2911079.
