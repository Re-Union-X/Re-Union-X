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
- Cross Board button (`Button_Mu_Board`): the request is not captured yet. By the other board buttons of the same layout family
  it should be `POST /user/sphere/reset` then `/user/sphere/check {checkTypes:[1,2], boardTypes:[9]}`: both answer a valid list
  with no type-9 board (none served in Part 1). Bench check pending.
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
