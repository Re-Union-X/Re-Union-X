# Events (non-raid event quests): what the client needs

Status: mapping done 6 November 2026 (Events Part 1, Task 1). Read-only: the 4.3.1 master types (`recon/out/master_types_ww431.json`),
our notes, the private client notes and a donated Worldwide master snapshot of 2021 (untrusted, read only, no row copied here).
Raids are already served through the same Events tab, see [raid.md](raid.md); this note covers what a quest event needs **beyond** a raid.
Anything not proven on the bench is marked **(unverified)**. Design: `docs/superpowers/specs/2026-11-06-events-design.md`.

## How an event reaches the screen

- The Events tab sends `GET /stage/event` with `eventCategory` 2 (Special is 1; no other value was ever seen from the 4.3.1 client).
  The reply is built by the server (`events[]`, each with `stages[]`, `eventStageId`, `showIcon`, `bannerUrl`, `eventType`, `status`,
  `endTime`, `newStageId`, `isLock`, `complete`; see [server.md](server.md#eventi)). The list is not filtered by master category, time or weekday.
- Every `eventStageId` listed (and every stage in it) must exist in the master `evStage` / `stage` tables, or the client crashes.
  The event list banner opens the quest list of the event; `/stage/start` carries `eventId` = the `eventStageId`.
- A master table that breaks the schema is dropped as a whole ([raid.md](raid.md), «evStage rows and the client's master»):
  `evStage.stageId` is `int[5]`, so one row with more than 5 stage ids kills the table. Rule from the raids: keep the first 5 ids and put the
  full range in `stageStartId` / `stageEndId` (the server lists the stages itself).

## `evStage` fields (one row per event, or per day of a daily event)

All fields are mandatory in the master. What a non-raid quest event sets:

| Field | Raid rows | Quest events (pilot rows of the donated 2021 master) |
|---|---|---|
| `eventCategory` | 2 | 2, 3 or 4 in the donor (3 = most quest events, 4 = High Score). The client never filters by it in the list; **on tap, 4 selects the High Score mode, anything else is a plain quest list** (bench 30-10). So our rows keep 2 except High Score (4) |
| `eventType` | 2 (raid button, Raid Boards: raids only), 0 (catalog banner), our events: the donor value (07-11) | 1 on most quest events (daily, coins, quiz, Org XIII, time attack), 3 on the countdown dailies, High Score, the keyblade and the character-return events, **(unverified)** what the client does with 1 and 3 (the 30-10 note says 1/2/4 are board/raid modes: check on the bench before relying on it) |
| `validStageId`, `stageId[5]` | count and first 5 ids | same; with more than 5 stages the donor uses `validStageId` 0 and the range |
| `stageStartId`, `stageEndId` | first and last stage | same; the range is contiguous in stage ids but not in every id between |
| `validStageWidthId` | 0 | 1 on range rows (the donor), meaning «use the range» **(unverified)**; 0 on a one-stage daily row |
| `parentEventStageId` | 0 | a shared parent id on later events (grouping under an earlier event row); 0 on the earliest. The client use is not known **(unverified)**; the server can leave 0 |
| `resetFlag` | 0 | 1 on most of the pilot rows (progress reset), 0 on COIN and on the daily countdown. Client effect **(unverified)** |
| `startTime`, `endTime`, `endDispTime`, `boardEndTime` | all must parse as dates | `startTime`/`endTime` in the original period; `boardEndTime` equals `endTime` on all pilot rows (1 hour after the end only on raid rows); `endDispTime` is a sentinel (a year-2015 date) on 1,013 of 3,103 donor rows |
| `weekMonday`..`weekSunday`, `benefit*` | all 1, all 0 | all 1, benefit 0 on the pilot; the client never reads them (bench 30-10) |
| `scoreMedalListId`, `scoreStartReward`, `scoreEndReward`, `rankingId` | 0 | set only on the High Score row (a medal list id and three reward/ranking ids) |
| `mypageBanner` | 0 | a banner id (per family: 5500, 5600, 5700...) |
| `bannerUrl`, `detailUrl` | ours | `detailUrl` not empty gives the banner a Details button (WebView, no `?` in the URL) |
| `groupPattern`, `validMinute` | 0 | 0 on **every** one of the 3,103 donor rows: the client has no time-window use we need. A window shorter than a day (e.g. 45 minutes) is expressed by `startTime` / `endTime` only |
| `benefitId` | 0 | 0 on all pilot rows (100 on 89 other donor rows: campaigns) |

Time zone: the donor rows start at 07:00:00 (midnight Pacific in summer) and end at 06:59:59; the daily rows run 07:00 to 06:59:59 of the next day.
A daily event is **one `evStage` row per day**, each with one stage (the pilot countdown has 6 rows for 3 names).

## `stage` fields an event quest uses

Same row shape as a raid fight stage ([raid.md](raid.md), «Fight stages»), `stageKind` 2. What the pilot sets beyond that:

- **Cost**: `useAp` (5 on the pilot rows; the cost of an event stage is changed by `evCampaign`, as for raids).
- **Continue**: `disableContinue` 1 forbids continue (popup text 103000017, as on Proud). Set on High Score and the Org XIII challenge.
- **Level add**: `addLevel` (+N to the enemy level; the client adds it to the map's enemy levels, also on the event card TARGET panel: bench 23-11-2026). Set on boss-style quests (Titan, Shiva, Ramuh: 499 / 1999 / 4999).
- **Keyblade held**: `holdKeyblade` = a keyblade **series id**; without it the popup says «You need this Keyblade» and Start is disabled (no crash), see [mappe_storia.md](mappe_storia.md). The pilot COIN event uses series 1000..10000 (five stages).
- **Conditions**: `hardmodeRequire` (+ `hardmodeName`, `hardmodeComparison`, `hardmodeNum`): the codes are those of the Proud conditions (2 attribute, 3 darklight, 5 rarity, 6 guilt tier, 7 level, 8 STR, 9 DEF ...). Values on the pilot: 0 and 1 (no limit) on most, 10 on the Titan and Shiva hard stages. This is where an **attribute** restriction lives. **Deck cost** has no field in `stage`: the player's deck cost is checked by the client against `maxDeckCost` of the user data (`/stage/start`).
- **Turn limit, time limit, no-continue, chests, keyblade**: not stage fields but **objectives** (`submission*`). The codes seen on the pilot are the ones `make-story-oltre.js` already knows: 3 defeat N enemies, 4 defeat an enemy N times (id type 1), 5 / 6 special attacks at least / at most, 7 turn limit, 8 battle limit, 9 no damage, 10 no continue, 12 defeat the target in N turns, 13 single-hit damage, 17 chests, 25 equip a keyblade (id type 5), 28 clear in 1 turn, 29 Lux, 32 hits at most, 33 hits at least, 37 time limit in seconds. `combinedSubmissionFlag` 1 (all together) on the countdown, quiz and Egg Hunt.
- **Objective rewards**: `submissionRewardType` / `submissionItemId` / `submissionItemNum` with `validSubmission` 3. Reward types seen: 3 medal, 7, 15 Event Coins, 26, 28 Skip Ticket+, 33 Spirit part, 40. 15 is **not paid** on event quests until the event boards exist ([bacheche.md](bacheche.md)); never as Raid Coins (see «Calendar and routes»).
- **First-clear reward**: `validClearGetItem` with `clearGetItemType/Id/Num`: **0 on all 16 pilot events** (19 of 3,852 event-range donor stages have one; `validClearGetSphere`, `validClearGetTitle` never). So a quest event pays only through its objectives.
- **Drama**: `validBeforeDrama` / `validAfterDrama` set on the Quiz (every stage), the Dark-Winged and New Friend events: the dialogue ids point at drama files (**unverified**: whether our resources have them).
- **Map**: `stageBinId` 0 on most pilot rows; the quiz sets bins 740260-740262. The client loads `mappoi_stg<stageBinId>`, or `mappoi_stg<stageId>` when the bin is 0; the donor `mapName` is a placeholder («...»).
- **Boss**: `raidBoss` is a `raidSetting` id of the 2016 table (2000 = Behemoth ...). The client does not dereference it from a story or event row ([raid.md](raid.md), audit): our event stages should set 0.
- Music: `bgmField`, `bgmBattle`, `bgmBoss` ids per world.

## The 16 pilot events

Rows (census id, family, period, `evStage` rows, stages, notable fields). All are in category 2, 3 or 4 of the donor, none is in our master (no `stage` or `evStage` row), and none sets a first-clear reward.

| Census | Family | Period | evStage / stages | Notes |
|---|---|---|---|---|
| EV-0753 | CELEB | 04-01..04-07 | 6 / 6 | daily, one row per day, type 3, 3 objectives incl. chests/no-continue, combined |
| EV-0759 | COIN | 04-02..05-01 | 1 / 3 | `holdKeyblade` objective (equip a keyblade, id type 5), turn limit, no-continue; reward type 15 |
| EV-0760 | EQ | 04-04..04-14 | 1 / 10 | `addLevel` 99..1499, turn-limit objectives, parent row |
| EV-0761 | CELEB | 04-07..04-10 | 3 / 3 | daily, no-continue only |
| EV-0763 | QUIZ | 04-07..05-01 | 1 / 10 | before/after drama on the stages, combined objectives, own `stageBinId` |
| EV-0764 | CELEB | 04-07..04-14 | 1 / 12 | 12 stages, "defeat all within 1 turn" |
| EV-0765 | EQ | 04-07..04-15 | 1 / 3 | Beginner/Intermediate/Advanced: `addLevel` 499/1999/4999, `hardmodeRequire` 10 on the hard tier |
| EV-0771 | HSC | 04-12..04-19 | 1 / 1 | **category 4**, `scoreMedalListId`, `scoreStartReward`, `scoreEndReward`, `rankingId`, `disableContinue` 1, objectives on defeats, specials, Lux |
| EV-0772 | CELEB | 04-14..04-21 | 1 / 25 | story-style, drama, mixed objectives, many maps |
| EV-0774 | COIN | 04-14..04-24 | 1 / 5 | `holdKeyblade` 1000..10000, `addLevel` 999..1999, `hardmodeRequire` 1 |
| EV-0775 | EQ | 04-15..05-01 | 1 / 4 | time-limit objectives (code 37), `addLevel` 1999 |
| EV-0776 | EQ | 04-15..04-22 | 1 / 3 | as the Titan layout |
| EV-0777 | CELEB | 04-15..04-22 | 1 / 5 | defeat-an-enemy-N-times objectives (id type 1), combined |
| EV-0781 | STORY | 04-20..05-01 | 1 / 12 | `disableContinue` 1, `addLevel` 499..4999 |
| EV-0783 | KEY | 04-21..04-28 | 1 / 34 | 34 stages over several days, equip-a-keyblade objective, drama; more than 5 stages so range |
| EV-0784 | EQ | 04-22..05-01 | 1 / 3 | as the Titan layout |

**Values our master does not have** (all of them, for the 16 events): the `evStage` and `stage` rows themselves; the `raidBoss` settings they name; the
maps in our own WW resources (`stage_gen` holds none of the pilot map keys). The stage tables do not name enemies or drops: those come from the map files
(`mappoi_stg<key>*.bin`) and the `enemy` / `reward` tables.

**Map presence in the Japan 4.3.1 data** (re-derived 6 Nov; this replaces an earlier claim from the census field `maps_in_jp431`, which counted the single
value 0 of `stageBinId` and so understated it). Key per stage = `stageBinId`, or the stage id itself when `stageBinId` is 0 (the client loads
`mappoi_stg<key>`, see [mappe_storia.md](mappe_storia.md)). Stages / keys found in the JP 4.3.1 `stage/` folder / missing: EV-0753 6/6/0, EV-0759 3/3/0,
EV-0760 10/10/0, EV-0761 3/3/0, EV-0763 10/10/0 (own bins), EV-0764 12/12/0, EV-0765 3/3/0, EV-0771 1/1/0, EV-0772 25/25/0 (15 own bins), EV-0774 5/5/0,
EV-0775 4/4/0, EV-0776 3/3/0, EV-0777 5/5/0, EV-0781 12/12/0, EV-0783 34/34/0, EV-0784 3/3/0: **120 of 120 pilot stages have a map file**.
**Unverified**: that each file is the same quest content as the Worldwide event (the donor stage ids equal the JP file keys, but the JP and WW versions of a
quest can differ in enemies and drops), and that the file loads on the WW client (checked only by name, not opened). Per-stage ids stay in the private notes.

## Id ranges

Checked on our master (`server/master_data`, 6 Nov 2026):

- `stageId` and `eventStageId` are `int` in the types, and the server validates `int` as signed 32-bit (-2147483648..2147483647). The donor's largest stage id is 201,609,281, also in range.
- `evStage` ids used: 7000-7999 (Special), 8000-8999 (raids and the Raid Catalog). **20000-29999 is free** in `evStage` (the donor uses 200xxx-210xxx and 9100, no collision with 20000+r).
- `stage` ids used: 1010-39159 (story), 970000-989999 (Special, raids), 1000000-1039159 (Proud and its copies). **4,000,000-4,006,500 is free** in `stage` and in every table with a stage-id column (`evCampaign`, `theater`, `colosseumStage`, `multi*`: none above 1,039,159). Other id spaces of the raids (raidEnemy 2,000,000+, boards 3,000,000+, raidReward 200,000,000+) are different tables.
- Proposal confirmed: `evStage` 20000 + r (r = event row index, room for 10,000 rows) and `stage` 4000000 + n (room for the ~6,500 stages of the census, 4,000,000 to 4,009,999 in all). The two key spaces do not clash: the server must not look up an `eventId` in the stage table or the reverse.

## Open points for the next tasks

1. What `eventType` 1 and 3 do on the tap (board button? plain list?). Plan: serve 1 and check the quest list on the bench; if a raid-style button appears, use a different value.
2. Whether `parentEventStageId`, `resetFlag`, `validStageWidthId` have any client effect; start with the donor's values.
3. Daily events as several `evStage` rows: confirm `/stage/event` lists only the day's row (server decision, not client).
4. Drama ids of each pilot event: found/missing per event goes into the data, not into this note. Maps: the JP files exist for all 120 pilot stages; compare their enemies and drops with the WW quests before serving.
5. `eventCategory` 4 for High Score rows: confirm the tap opens the High Score mode with a stage row of `disableContinue` 1.
6. Reward type 15 (Event Coins) is not paid on event quests until the event boards exist (Task 4; the raids keep paying their own coin
   tables as before).
7. Event card images: made by Task 6 (see «Cards and maps» below); served once the user approves them.
8. Event map POI and reward rows: written by make-events.js in the master run (Task 6, see «Cards and maps» below).

## Calendar and routes (Events Part 1, Task 4: tests only, bench pending)

- **Index**: `server/game_data/events.json` (make-events.js), read once by `server.js` (`KHUX_EVENT_INDEX` overrides the path for tests);
  absent: the Events tab lists only the raids.
- **Order of the Events tab** (`/stage/event` category 2, `server/events-tab-order.js`, user 10-11-2026): Raid Catalog banner, Event
  Catalog banner, kept raid, kept event, then the week's raids (routes-raid.js) and the week's events (`routes-events.js`), then
  `save/event.json` (bench only). A kept card is recognised by its `-kept` banner copy.
- **Which events are listed** (`event-calendar.js`, the Shop week `shopFrom` / `shopTo` of `storyCtx()`, as the raids): every entry with an
  `evStage` row whose dates overlap the week, all of them (an event of three weeks stays three real weeks; no largest-overlap rule as for
  the weekly raids), with its served quests only. A short-window event (`days`) opens on the real weekday (Pacific) of its day inside the
  Shop week, all day, closed the day after; a quest with `days` of its own only on them. A daily event (one quest per original day,
  24 h windows, no `days`) is listed with every served quest for its whole period: no weekday restriction (ruling of 6 Nov).
- **Card**: `bannerUrl` `/web/event/img/v<EVENT_IMG_VERSION>/<evStageId>.png` (`event_config.json` `imgVersion`, the value of the evStage rows),
  `eventType` of `event_config.json` (2), `endTime` the end of the real day for a short-window event, else of the real week; `useAp` the quest's;
  crown as the Special tab (objectives 1..min(3, `validSubmission`)).
- **Rewards** (`onStageClear`, from `/stage/clear`): first-clear items once per quest (first entry in `player.events.cleared`), each objective
  reward once; type 15 (Event Coins) never paid, only logged. `server.js` skips its own first-clear and objective payment for stage ids
  4,000,000-4,009,999. Drops: the usual path, on every clear, through the POI of the quest's map key (`poiStageId`: `stageBinId`).
- **Save**: `player.events = {kept: censusId | null, cleared: {stageId: [missionIds]}}`, created at the first clear or keep; listing never
  writes it. `keep(evStageId)` / `unkeep()` / `catalogCtx()` (shared `rowState` of `calendar-util.js`: only a past event can be kept) are
  ready for the Event Catalog (Task 5); the kept event is listed first with the `-kept` card, a short-window one on the real weekday of its days.

## Cards and maps (Events Part 1, Task 6: files staged, nothing served)

- **Cards**: `recon/tools/make_event_banners.py --fetch` downloads the banner image of each entry's own notice (`noticeIds`; the notice
  list of `reference\banners\notices.json`, first image key that is not the shared page header) into a private folder, one request every
  2 s, cached, giving up after two failures; without `--fetch` it writes the 640x140 cards `server/game_data/event_img/<evStageId>.png`.
  `make_special_banners.py --section event` then writes the Event Catalog banner (`catalogEvStage` 20000) and a «KEPT EVENT» copy of
  every card. The Event Catalog banner has its own design, never the Raid Catalog layout (user, 6 Nov): cyan to green background, the
  game's Event Coin icon as emblem, a large white «EVENT CATALOG», the subtitle and the small TRAINING sticker. The KEPT tab is at the
  top left, or at the top right for the cards listed in `event_config.json` `keptTab` (the Quiz card, whose top left holds art).
  After a change: bump `imgVersion` in `event_config.json`.
- **Maps** are the original JP 4.3.1 files, not generated: `recon/tools/import_event_stages.py` reads `event_maps.json` (every candidate
  event stage, served or held back for its map; `key` = the stage row's `stageBinId`), takes `mappoi_stg<key>.bin` + `_NN.bin` (highest
  JP revision) and copies them under the same names (the client loads `mappoi_stg<stageBinId>`: the stage id 4,000,000+n is never in a
  file name). A stage is left out when its STG or a part is absent, a room is not served, or a map enemy is not in the master.
  Output `stage_gen\event_stages\` (`stage\`, `stage_poi_events.json`, `report.json`); `--stage-dir stage_gen\files\stage` copies the
  files into the resource staging. `gen_story_maps.py` is not used for event quests.
- **WW enemy on two maps** (user, 6 Nov: «they must have the WW enemy»): `event_config.json` `mapEnemySwaps` names, per map key, an
  enemy id of the JP map and the WW enemy of our master that replaces it (Dark-Winged Warrior - 7/12: Gummi Hammer -> Morning Star;
  Agrabah Mission #2: Bag O' Coal -> Bag O' Jewels). The import tool changes only that id in the enemy records of its copy (position,
  count, level, drop slot and uid stay; the JP files are never changed); make-events.js swaps the same id in the quest and labels it
  `wwEnemy`. A WW enemy missing from the master leaves the quest unserved (no substitute).
- **Serving rule** (make-events.js, master run): a quest is served only when the import report says its map is `imported`
  (else `why: "map not usable: <status>, <reason>"`), and every reward id of its map is in the master or in the record's original drop
  rows (else `why: "reward rows missing: <ids>"`). make-events.js writes those reward rows with the original contents and odds and
  merges the POI of the served maps into `server/game_data/stage_poi.json` in the same run, so POI and reward rows land together
  (`events.json` `own.reward` / `own.poi`; the next run drops them first). `make-game-tables.js` leaves those POI keys and reward ids
  out of its own generic reward rows. The import report is read from `D:\Progetto_Restauro_KH_UX\stage_gen\event_stages`
  (`KHUX_EVENT_MAPS` overrides it); without it no event quest is served.
- If `stage_poi.json` is regenerated with `stage_poi.py`, the next master run puts the event keys back (make-events.js).

## Bench of the pilot (Events Part 1, Task 7, 6 November 2026)

Resources **106** (a full version: the 16 approved event enemy families are in the static `enemy_gen` pack, which `-Quick` never rebuilds),
master **rev 277**, built with `KHUX_EVENT_ENEMIES=1`. The server log shows 106 valid tables (as before) and no `evStage` line.
Master: +44 event enemy rows; 5 events and 49 quests served.
Save `events1`: `maxpower` without the story clears above Q850 and without `gacha.rot`, so the first login gives the Shop week
2019-04-04..04-10. Screenshots are in `D:\Progetto_Restauro_KH_UX\screenshots\`.

- `events1_tab`, `events1_tab2`, `events1_tab3` (Events tab), in this order:
  - Raid Catalog and Event Catalog: the new full-colour cards display correctly;
  - the save's kept raid, then the weekly raid;
  - Countdown, Daily Event and Dark-Winged Warrior, the three pilot events of the week.
- `events1_details`, `events1_details2`: the Details of an event show «On this server» and the original notice.
- `events1_quests`: the Dark-Winged Warrior quest list (Powerwild LV 100, AP 5, served quests only).
- `events1_catalog`, `events1_catalog_event`, `events1_catalog_event2`: the Event Catalog, with its row states, «Not restored yet» rows and
  «Not served yet» quests with their reasons.
- `events1_special`: the Special Catalog card.
- One real week later (`relogin -Save events1 -RealNow 2026-11-10T20:00:00Z`, Shop week 04-11..04-17):
  - `events1_w2_catalog`: «Past event — can be kept»;
  - `events1_keep`: Keep;
  - `events1_kept`: the KEPT EVENT card in the tab.

Open points:
1. The quest list of an event shows the Raid Boards button (`eventType` 2 of `event_config.json`). **Raid spawns from event quests,
   decided 07-11 by the author: none, by default.** Research (private `events/sources/EVENT_RAID_SPAWNS.md`): notice 49535 ends raid
   spawns outside raid events from 2019-01-24 00:00 PT, and khuxwiki `raid=` (2750 event quest pages) stops at that date; before it, event
   quests did spawn (Behemoth / Behemoth Ω from the January 2017 events). The April 2019 re-runs of the pilot fall after it, so «no spawn»
   is original for them; for 2016-2018 runs it is a declared simplification (all events are served as re-runs on the same rule). The
   server already behaves this way (event quests add nothing to the raid counter). **Raid Boards button: not original on non-raid events,
   fixed 07-11 (rev 278).** Frames of original videos (private `reference/event_quest_screen/sources.md`: JP 2017-01 cup event, WW
   2018-04 Hidden Menace, 2018-09 Dark-Winged Warrior 12/12 (4:3, probable), 2019-09 Defeat Titan) show nothing at the top right of a
   non-raid event's quest list; raid events (JP 2017-01, WW 2018-01) show «Raid Boards», and «Event Coins Galore!» (2019-08) shows
   «Event Boards». In the client, `/stage/event` `eventType` 2 is the raid mode that builds `AdventureTop2_Raid_Button`. make-events now
   writes the donor eventType per entry (pilot: 3, the Daily Event 1; fallback `event_config.json` eventType 1, never 2) into the
   evStage row and the index, and routes-events serves it. Bench (rev 278, `events1_dww_list_no_raid_button`): no button on Dark-Winged
   Warrior (type 3), the quest still starts and clears. Not benched: a type 1 list (the Daily Event is not in the 04-11..17 week), and
   which value maps to «Event Boards» (needed with the Event Coin boards, Part 2+).
2. ~~The quest counter says «1/12» on an event with 9 served quests.~~ Not a bug (07-11): «1/12» is part of the original quest NAME
   («Dark-Winged Warrior - 1/12», donor row and khuxwiki alike), the client shows no counter.
3. ~~«Complete without having to continue» twice.~~ Original (07-11): the donor row has objectives [28, 10, 10] and khuxwiki DWW 1/12 lists
   obj 2 and obj 3 with that same text (rewards Huey 5★ and Moogle 6★).
4. The Details page says «the reasons are with the quests below», but the Details view has no quest table; the catalog page has one.
5. The Story progress on the Quests menu reads 1% on `events1`.

**Keyblade event save (07-11, rev 278).** Save `events2` = `maxpower` with story quests 856-979 removed (last story quest 855, period
2019-04-18; script `tmp/events_p1/mksave2.js`, private), `relogin -Save events2` on the real clock: Shop week 04-18..24 lists the weekly
raid, «A New Friend? Returns!» and «Keyblade Wielders Summer Adventure Returns!» (EV-0783, 20012, eventType 3). The Summer Adventure card
loads a few seconds late (first download of `v4/20012.png`), then shows (`events2_tab`). Its quest list opens on «DAY 1 - 1/3» (Dual
Blade LV 150, AP 5, objectives 1 turn / no continue / Equip the Starlight Keyblade) with no Raid Boards button (`events2_key_list`).
Played by Claude (07-11, user asked): Day 1 - 1/3 (stage 4000094) with Starlight +60 (picked with the side arrows of «Select a
Keyblade»), pet Steal on: one turn, the 3 objectives ticked including «Equip the Starlight Keyblade» (`events2_key1_results`), first
clear paid once (Moogle 6★ 90146, Huey 5★ 90025, Huey & Dewey & Louie 6★ 90016, `events2_key1_objectives`); drops Moogle x1, x1 and x5
(Steal x4) = +7 Moogle 90011 in the save, same as the client (`events2_key1_drops`); `events.cleared` 4000094 = [1,2,3]; raid state
unchanged (the client reports raidPoint 1458, ignored for event quests). Day unlock: every quest of the 2019 re-run has the same donor
window (04-21 07:00 .. 04-28 06:59 PT), so all 17 served quests are open at once (Day 1 - 2/3 opens with «Equip the Treasure Trove
Keyblade»); 17 of 34 are not served yet (maps not imported, enemies 11547 / 11026 missing).

**Quest played on the bench (07-11, save `events1`, `-RealNow 2026-11-10T20:00:00Z`, deck of `maxpower`, pet Steal x4 open).**
Dark-Winged Warrior 1/12 (stage 4000030 on map 734910, Powerwild LV 100, AP 5):
- first clear in one turn: the 3 objectives ticked, «Objective Complete!» Moogle 6★, Huey 5★, Huey & Dewey & Louie 6★ paid once
  (`events1_dww1_results`, `events1_dww1_objectives`); Lux and Munny as the client reported; raid, Raid Coins, raid points and draw
  points unchanged;
- **bug found and fixed (d8339ed):** the original drop row 62202 (Moogle 15%, Louie, Dewey, Huey 5% each, odds independent per
  position) was paid whole, x4 by the Steal: 16 medals, while CONGRATULATIONS showed «Moogle x4» and a nameless silver bag
  (`events1_dww1_drops_before_fix`). Now the odds are rolled at `/stage/start` (`rollDropTypes`) and `/stage/clear` pays the rolled
  positions only (test `server/test-drop-odds.js`);
- 6 replays after the fix: objectives never paid again, AP 5 each; 5 runs «No items gathered.» (`events1_dww1_replay`), 1 run «Huey x4»
  (Steal) = 4 Huey 1★ in the save (`events1_dww1_steal_huey`).
- Pre-existing test failures on HEAD 98e60b1 (same without the fix, to check in the final review): test-enemy-attack, test-enemy-mechanics,
  test-enemy-oltre, test-enemy-start-state, test-medal-renumber, test-raid-routes, test-special-server, test-trait-medals; test-keyblades
  runs over 300 s.

## Weekly gem quests of 2017-09..2018-02 (Events Part 2, Task 4)

The 22 weekly gem quests and the Moon Gem Cup of 11 Jan 2018 (EV-0367) have no donor evStage row, but the donor stage table holds
the same quest in a later run (`No Continues: Weekly Gem`, stages in order of the weeks) with its JP 4.3.1 map. The private builder
accepts a stage only when its map has exactly the enemy names and counts of the khuxwiki page and the same target; the quest then
takes AP, gem, objectives and world from the wiki page and the map, level (999) and Moogle 6★ reward from that stage row (label
`laterRun`). They keep their `w1` keys of event_ids.json. A quest is served only when its map is imported and all its enemies
are in the master (no substitute): 9 of 23 are served today. The Almighty Challenge (EV-0417) has no map in any source: not served (`wikiEmpty`).

## Event enemy models and SP Chip & Dale (Events Part 2, Task 5a, 7 November 2026)

- **Models**: the 36 event enemy models the user approved on the rendered review (17 of the pilot: 12 Organization XIII members,
  1026 Queen Bee Ω, 1547 Assault Dragon, 1555 Titan, 1564 Ramuh, 2009 guest Keyblade wielder; 19 of the gem quests) and 96
  Circus Clown are served from `recon/tools/extra_donors_events2.tsv` (`events2_export.py` from the private reconstruction
  manifest of `tmp\events_enemies`; rows: published path, container, rule, declared size, short rule label). `make_jp_enemies.py
  --events2` (default on, `''` off) takes each animation of the table WHOLE, before every other source (override priority:
  the table is the exact recipe the user approved), never mixing in another table; a texture without a usable row leaves
  the animation incomplete. Rules: `events2-jp` (own JP file, category 1), `events2-copy` (2), `events2-recon`, `events2-cand`,
  `events2-rescale` (212 off-size copies rescaled to EXACTLY the declared size, like dedup-rescale) and `events2-blank` (89
  fully transparent pieces for the slots still missing in the mandatory animations of the accepted partial models 282, 1032,
  1033, 1034, 1607), all category 3. Container `events2` = `D:\Progetto_Restauro_KH_UX\enemy_gen_src\events2` (rescaled,
  blank, frozen copies of raid_gen/enemy_x sources). 65 Cloudy Sunrise is complete with the standard rules.
- **Standard dead**: rule `std-dead` of `extra_donors_whole.tsv` (`whole_export.py`, label «std-dead (user-approved 07-11)»,
  category 3): 1568, 1570, 1572, 1573 (no dead anywhere) and 96 take the whole enemy/1/dead (Shadow smoke cloud).
- **Optional animations**: an atkSp with holes is not served (19 families: the client falls back to wait), as for every
  family; the notice draft names them. **2009** is an event guest ally (team flag 0x20) and joins `ally_families.json`
  (wait + atk1_o; move/knockback/dead from wait).
- **185 Enraged Elk**: no own model (user decision 07-11): `server/make-event-enemies.js DISPLAY_AS` {185: 184} shows the served
  story model 184 on its event rows (the private row keeps the donor displayId; the drawn gate checks 184).
- **Families**: `event_enemy_families.json` now lists 53 families, all approved (`partial`, `std_dead`, `no_b2016` for 96);
  the 11 pilot families of the dedup pending list moved to `extra_donors_dedup_approved.txt`.
- **Event rows**: the private builder (`tmp/events_p1/pilot/work/build_event_enemies.py`) now also writes the gem rows and the
  12 later-run map ids of Task 4: 590 rows, none missing. Regen 07-11: 116 of 897 quests served (58 before; gem 32, was 9);
  not served: mapUnusable 620, enemyMissing 115 (map enemies with no id, label mapIncomplete), mapKeyUsed 45, wikiEmpty 1.
- **SP Chip & Dale 6★ (90346)**: `server/medal-restored.js` clones our 90056 «Chip» 6★ (name, flavor, advantage, album 1702,
  enhanceAttack/enhanceDefense 1000; cost/minCost 999 like the siblings) only when `medal_gen\files\img\medal\Medal_L/S_90346`
  exist (master and package together); art from the Roboloid render (`fetch_medal_images.py`, `medal_map.json` 90346 -> 1796),
  no cut-in. Served with resources 107.
- **Riku & Moogle 6★ (90296)** (Events Part 3, Task 7a2, 8 November 2026): Gift Shadow drop (6.35%, reward 190804; the EV-0894 Sparkler 1507
  drops it at 100%, reward 190805) of the four «Event Coins plus Riku & Moogle» events (EV-0885/0894/0909/0925, Aug-Sep 2019). A Sell Medal (type 3,
  attribute none, upright, album 1588, Roboloid 1638), no stats and no Special Attack, sold for 500 Jewels (khuxwiki «Riku &
  Moogle»: «can be sold for 500 Jewels each»); not a Subslot Medal (I-169, type 10), so no dependency on that feature.
  `medal-restored.js` clones our 90016 «Moogle» 6★ (name, flavor, advantage, album 1588, sell 0, sellJewel 500, materialExp 0).
  Art: the original JP 4.3.1 files (`img/medal/Medal_S_90296.png` and the texture of `mixture/medal/compose/90296/Medal_L`,
  which is the medal's Medal_L byte for byte), BTF-encoded into `medal_gen\files\img\medal`; `medal_map.json` 90296 -> 1638.
  `server.js respondMedalSell` now credits `medal.sellJewel` to the Jewels (`freeStone`; no other medal of our master has it).
  Regen 08-11: 628 of 798 event quests (616 before); coin quests 94 of 114 (82): EV-0885, EV-0909, EV-0925 4 each; EV-0894
  still waits for the 1507 Sparkler (Task 7b). Board sets handed out 9 (6 before): + 2019-08, 2019-09, 2019-09b; 2019-08b is
  EV-0894's. The 268 cells left off then were Booster cells (265) and 3 Halloween A cells, not Subslot cells (correction 03-12,
  I-169: «Subslot Medal: Upright / Power ...» are board names; their cells are the Kyroo, served; the latest regen leaves 0 off).

## One card per original evStage row (Events Part 2, Task 5, 7 November 2026)

User decision: the original event list showed one banner per original `evStage` row, so a record that bundles several donor
rows (18 Monthly Gem Quests records, Battle VS Ramuh, the 3rd Anniversary Countdown, the Daily Gem events) is no longer one card.

- `make-events.js` builds one `evStage` row per donor row of the record with a served quest (`allocateRows`); a record with no
  donor row (wiki-only, weekly 2017-18) keeps its single row. A quest goes to its donor row by its `evStageId`, else by the
  row's stage list / range (`stageRange`, added to the private records by the builder from the donor table). A row whose
  quests are all not served is not built; the raid / Special rule stays per record.
- Ids: the record id (`event_ids.json` `rows`) stays on one donor row, frozen in the private sidecar as `<censusId>#row`: the
  row whose banner was the record's card (migration of 7 Nov), else the first donor row. The other donor rows are numbered in
  `subRows` (`<censusId>/r+<offset from that row>`, no donor id), same number space; quest stage ids never change.
- Index (`events.json`, git-ignored): the catalogue keeps one entry per record (its id, notice, quests) with `rows`
  [{evStageId, donorEvStageId, start, end, days?, eventType, origCategory, parentEventStageId, bannerKey, stageIds, available}];
  each quest has the `evStageId` of its row. A row of a record with several rows has its own Pacific dates (a donor window past
  the record end, as the category 1 rows until 2037, ends with the record; the entry widens to cover a row that starts
  earlier); a single row keeps the record dates. Our rows keep `parentEventStageId` 0 (the donor value is only in the index:
  some December 2019 rows are children of another row of their month; client effect untested, bench).
- Routes: `/stage/event` lists one card per built row of the week (`event-calendar.js currentCards`: own dates, days and
  quests; own `eventStageId`, card and `eventType`); the kept event lists one KEPT card per row. Keep, Details and the notice
  page accept a row id (it opens its record). The details page lists the rows (card, dates, quests) under «Cards».
- Cards: `make_event_banners.py` writes one card per card id (the entry id and every built row) from the row's donor banner key
  (fetched as `row_<key>.png` into `reference\event_banners_ww`, or any `*_<key>.png` already there), else `--extra`, else for
  the entry id its notice banner; `make_special_banners.py --section event` writes the KEPT copies of every card id.
- Battle VS Ramuh (fix of 7 Nov): the census gave it the notices of the Iron Giant week and of the permanent Daily Quests, so
  it held their rows. The private builder now corrects its notice (its own row: Defeat Ramuh 1-10, not served until the Ramuh
  enemies are in the master); its old quest keys stay reserved in `event_ids.json` under `EV-1360~old/` (numbers never
  reused, no record reads them). Every donor row of a record now has its notice among the record's notices.
- Row owners (controller ruling, 7 Nov): a donor row belongs to the census event whose content it is, not to every record of its
  notice. The private builder (`ROW_OWNER`) keeps on a Monthly Gem record only its own «Clear All Challenges» row; the rows of
  the other events of the monthly notice go to their census row: the gem drop events (Magic / PSM / Power Gem) to their own GEM
  records, which are no longer shared rows; Event Coins Galore, Defeat X, New Year's Challenge, Keyblade Challenges, Org. XIII
  avatars, Daily Enhancement / Avatar Coin to census rows not selected yet (not built); the raid rows (eventType 2) to the raids.
  Quests that moved to a record keep their stage ids (key moved); the others keep them reserved under `<censusId>~old/`.
  The three «Event & Trait Medals» rows of June-August 2020 belong to the medal event of the month (EV-1154 Stitch Screen Debut
  Celebration, EV-1198 SN++ Aeleus, EV-1232 SN++ Dilan): their banner sits under that event's heading in the monthly notice and
  their quest gives its SN++ medal (fix round 1); not selected, so not built.
- Full map import (Task 5 Step 2, 7 Nov): with the event enemies in the master, `import_event_stages.py` imports 373 of 418
  candidate maps (43 skipped: rooms not served; 2 missing). Served after fix round 1: 534 of 684 quests (gem 441, pilot records
  93; before: 117). New check in make-events.js: the rooms of the map must be of the quest's world (`event_config.json`
  `roomWorlds`, a prefix missing there is another world; `neutralRooms` {DG: 1}: the Corridor of Darkness / DG_0100 arenas fit
  world 1, where the original quests stand on DG rooms alone, or any world when the map also has a room of the quest's world;
  `worldExceptions` by map key: EV-0282 and EV-0293, donor world kept on the Enchanted Dominion rooms of the later run's JP
  map), else `worldMismatch`. A script check of the new quests (world, event enemy models, no substitution, reward rows, AP /
  addLevel against the donor row or the documented khuxwiki AP, one record per map key) found no failure. The resource staging
  (`stage_gen\files\stage`) holds exactly the event maps of the import.
- Fix round 1: every record freezes the row of its id (`<censusId>#row`, one row too); stored row keys without it stop the run.
  A quest that matches no donor row is flagged `rowGuess` (warning; none today). Quests whose AP comes from the khuxwiki page of
  their run (the private record's conflict) carry the label `wikiAp`. The details page draws a card only for built rows.

## Bench of the gem quests (Events Part 2, Task 6, 8 November 2026)

Resources 107, master rev 281. Saves made from `maxpower` with the `mksave2.js` pattern (story quests above LIMIT removed, Shop
rotation reset): `gem1` = LIMIT 690 (tranche 2017-10-05, first Shop week 10-05..10-11), `gem2` = LIMIT 825 (tranche 2019-01-10,
week 01-10..01-16).

- `gem1_tab`/`gem1_tab6`: the week lists both Weekly Gem Quests (Oct. 2 Speed Gem, 20019; Oct. 9 Magic Gem, 20020) after the raids.
  On the first visit the Oct. 9 card stayed black (heart placeholder) although `/web/event/img/v5/20020.png` was served 200 with the
  right bytes; it showed on the next visit: the client's first-download delay, as for Summer Adventure (07-11), not a server fault.
- `gem1_list`: «No Continues: Weekly Gem», Malicious Spider LV 999 (round 8 model), AP 25, three «no continue» objectives
  (Magic Gem, Jewels, Moogle). **Fixed (dd6a811, rev 281):** the list showed an «Event Boards» button: the client turns
  `eventType` 1 into the board mode. The weekly gem records have no donor row (fallback 1) and the pilot type-1 events had it too;
  original videos show no button on non-board lists (Defeat Titan has donor 1). Now `servedEventTypes: [3]`: every event row is
  served 3 (plain list) until the event boards are served (Part 3); the donor value stays in `origEventType`.
- `gem_catalog`: Event Catalog, 95 events / 79 with quests served. **Fixed (6e71fa5):** the three Gem Boards records (no banner in
  the original notice) showed a broken-image icon; now a box «No card in the original».
- `gem2_tab`, `gem2_list`: «Monthly Gem Quests!» card; list «No Continues: Monthly Gem», Iron Giant LV 500, AP 5, quest
  thumbnails in a row, no board button.
- **Weekly gem quest played (gem1, Oct. 9 Magic Gem, stage 4000134):** Begin -> «Select a Keyblade» -> friends -> map (two rooms)
  -> Results with the three objectives. First clear: Magic Gem +1 (material 50), Jewels +30, Moogle medal, drops (Spring Water,
  Iron Ore), munny 4,617; score and clear missions [1,2,3] saved. Three replays: no objective paid again (gem and Jewels unchanged),
  drops and munny only. A reward row that looks empty for a moment is the client's bonus animation (the text fills in), not a fault.
- **Monthly gem quest crashed on Begin, fixed (rev 283, -Quick on resources 107):** a stage with `holdKeyblade` != 0 (event/story mode)
  opens the fixed-keyblade start popup `StartDeckEdit3Scene_ver330`, which WW serves without its children: the client crashed in
  GUIReader (320 event quests: the 84 Monthly Gem rows and 236 «Quest - N/15» / «Clear All Challenges» rows). Proud quests use
  StartDeckProudScene and were not affected. Imported from JP 4.3.1 (`jp_coco_layouts.txt`): StartDeckEdit3_Panel_KB(_Ad)_ver240,
  StartDeckEdit3_Deck_ver240, StartDeckEdit2_NotChangeKB_ver240, StartDeckEdit3_Rules_ver240 (+ NotChange_panel01/02,
  MMode_Rule_Panel_A). `noPartner` only hides the friend list and adds «*No borrowed Medals.»; the right box (Rules) shows only
  when `hardmodeRequire` != 0, so the short-lived 1 -> 0 mapping was reverted (1 = «No special attack restrictions.», a valid
  «no limit» code). Original frames: private `reference/quest_start_screen/` (WW 2018-05 Monthly Gem: «CONDITION» box, orange
  «Stroke of Midnight +25 Cannot change» plate; WW 2017-12 weekly: empty right area, as ours).
  Bench (`gem2_begin`): «This quest must be played with this Keyblade.», box with the three lines, «Starlight +60 Cannot change», lock,
  no friend column. Differences left: the box header reads «RULE» (JP texture) instead of the WW «CONDITION», no yellow frame,
  red plate instead of orange (user 08-11: keep the JP version, to declare in the Events notice). Played: Iron Giant LV 500, objectives paid once (Power Gem +1, Huey, Moogle), clear [1,2,3].

## Event Boards spike (Part 3, Task 1, 8 November 2026)

Bench of the client side of the event boards (sphere `type` 4) before the generator is written. Temporary server code
behind `event_config.json` `spike` (off by default; `server.js` `EVENT_SPIKE`, Task 5 replaces it): the event `censusId`
is served with `eventType` 1, the two boards of `server/test-fixtures/event_board_spike.json` are added to the master
`sphere`/`sphereArray`/`sphereMasu` tables, handed out on `GET /user/sphere` and on a check whose `boardTypes` has 4, paid
in `userPoint.stageSpherePoint`. Fixture: layout, costs and `openId`/`openParam` of the donor WW type-4 rows «Event Board 1/2»
(numbers only), our test ids 4999901/4999902 (Board 1 `openId` 3 / `openParam` 0, Board 2 `openId` 5 / `openParam` 4999901),
every cell and the completion pay Jewels, no card picture, `boardId` 4. The plan named EV-0759, which is not a served record;
EV-0760 «Defeat the Pink Possessor!» (donor `eventType` 1) was used. Save: copy `evboard1` of `events1`,
`-RealNow 2026-11-10T20:00:00Z` (week 2019-04-11..17). Master revisions 284 (variant A), 285 (B, C), 286 (spike off).
Frames: `D:\Progetto_Restauro_KH_UX\reference\event_boards\spike_*.png`.

- **Button.** With `eventType` 1 the quest list of the event shows the «Event Boards» button (right of the list, where raid
  events show «Raid Boards»). The tap sends `POST /user/sphere/reset {}`, `POST /user/sphere/check/170119
  {"checkTypes":[3],"boardTypes":[1]}` (close), then `{"checkTypes":[1,2],"boardTypes":[4,7]}`, and opens the list.
  Back from a board screen to the list sends `{"checkTypes":[1,2],"boardTypes":[4]}`. The home check after the Notices sends
  `{"checkTypes":[1,2],"boardTypes":[1,2,3,4,5,6,7,8,9,10,11]}`.
- **«Unlocked an Event Board!» popup.** Every type-4 entry of `userSphereDatas` in a check answer opens one
  «CONGRATULATIONS! Unlocked an Event Board!» popup with the card and `boardName` (home and board list alike, one per entry,
  also for Board 2 while Board 1 is not complete). The spike sent both boards on every check, so the popups came back each
  time: the real server must send a board in a check once (as `sphereNotified` does for type 1), and the full list only on
  `GET /user/sphere`.
- **List.** «Tap a board to view its details.»; one card per type-4 board the client holds, both with the NEW tag, title
  bar = `boardName`, «Event Coins» box with the coin icon (`SpherePointIcon_EV`, the Event Coin of the event cards) and the
  `stageSpherePoint` balance (500), «To Complete» = sum of the board's cell costs (10450 / 45900), «Nodes 0 / 19». Cards
  without `img/sphere_incentive/<id>.png` are the plain lilac frame (as the raid boards before their art). Empty list
  (variant C, no type-4 board handed out): «No Event Boards.».
- **Board screen.** Title «Event Board N», marquee «Complete the boards while the event lasts! All Event Coins will be lost
  when the event ends.», costs on the cells, «Event Coins» balance, reward line («Jewels / Jewel x 10»), Unlock grey when the
  balance is below the Target cell cost. Unlock sends `POST /user/sphere/update {"sphereBoardId":4999901,"releaseMasuId":19}`
  (node numbers as for type 1/5, first node after START = 19 on this layout); the answer's `userPoint` is shown at once
  (500 -> 400) with the «You received Jewel x 10!» popup; Jewels in the header updated on the next screen.
- **`openId` 5 / `openParam` is not enforced by the client.** Board 2 (`openId` 5, `openParam` = Board 1) is listed, opens,
  and with 5000 coins its Unlock is red and works (3600 left) while Board 1 is 1/19. The chain must be enforced by the server
  (hand out Board 2 only when Board 1 is complete, and refuse updates on it before).
- **`boardEndTime` is not read for the list.** Variant B (`boardEndTime` of the EV-0760 row 2015-01-02, master rev 285): the
  button, the list and both boards stay as in A, progress kept (1/19). So, as for raid boards, the server decides which type-4
  boards exist by handing their ids out; `endTime`/`boardEndTime` do not hide them.
- Not seen: the client never sent `checkTypes` 3 with `boardTypes` 4, so closing event boards at the end of an event must go
  through `GET /user/sphere` (replaces the list) or a `checkTypes [3]` answer of the first Event Boards check
  (`closeEventSphereBoardIds`, which the client reads whatever `boardTypes` is: untested).

## Event Coins and Event Boards served (Part 3, Task 5, 8 November 2026)

`server/routes-event-boards.js` replaces the spike (removed with its fixture and the `event_config.json` `spike` key). Not benched
yet (Task 7).

- **Coins.** Reward type 15 of an event quest goes into the balance of its entry's board set (`events.json` `entry.boardSet`):
  objectives and first-clear items once (`routes-events.js`), enemy drops on every clear (`grantItem(15, .., {coinSet})` in
  `/stage/clear`; 15 is now one of the enemy drop types, no row outside events has it). Without a set: logged, not paid, never
  Raid Coins (`raidSpherePoint` is type 16 only). Save `player.eventCoins {[setKey]: n}`; coins never expire.
- **Focus.** `/stage/start` of an event quest with a set sets `player.eventCoinFocus`. A set is available while a feeder event
  (`boardSets[set].censusIds`) is listed in the story week or is the kept event. Focus = the last started set if available, else the
  newest set of the week, else the kept event's. `userPoint.stageSpherePoint` = the focus balance (all other userPoint keys kept:
  test `userpoint_keys`).
- **Boards.** Only the focus set's boards are handed out (`player.eventSphere`, kept for good); a chained board (`chains`) only once
  the board before is complete. Check: `checkTypes` with 3 answers `closeEventSphereBoardIds` = every type-4 board sent or ever handed out that is not handed
  out now; a check without 3 whose `boardTypes` has 4 sends each newly handed-out board once (`player.eventSphereSent`); `GET /user/sphere`
  lists the handed-out boards and replaces `eventSphereSent`. Update: refused with no change when the board is not handed out
  (window, focus, chain), the node is invalid or open, or the set's balance is short; each cell paid once, the completion (index 22)
  once.
- Test: `server/test-event-board-routes.js`.

## Bench of the coin events (Part 3, Task 7)

- **Content (Task 7b, 8 November 2026, f0cb34e).** 1507 Sparkler user-approved (event_enemy_families.json, whole_export.py label,
  extra_donors_events2.tsv +139 rows); `make_jp_enemies.py`: 1507 complete (category 3 for the standard ground shadow).
  The four EV-0894 maps use the original JP rooms DB_0026_09..12_00, which have no story door: `make_jp_rooms.py` `EVENT_ROOMS`
  builds them with `--story-only` (they also let DAY 9 - 1/2 and 2/2, stages 730190/730191, be imported). Regen: 634 of 798
  event quests served (628), EV-0894 4 quests, board sets 10 (+2019-08b), eventType 1 entries 22.
- **No card for EV-0579 (20181)** (user 08-11): an entry with `noQuests` 'board' (announcement notice played only on the boards, no
  quest and no evStage row) gets no card from `make_event_banners.py` (test in test_make_event_banners.py); the Event Catalog shows the
  «No card in the original» box. Cards written: 138 (25 new coin cards, identical to the reviewed ones), imgVersion 6.
- **Keeping an October event from April 2019**: only a past event can be kept (`rowState`: a later event is 'later'), so the
  October 2019 set cannot be kept on an April 2019 save; the focus test uses an October 2018 coin event (EV-0603, set 2018-10).
- **Riku & Moogle on the bench**: no save tool can add it (`grant-all-medals.js` skips medals with sell 0); its sale is benched only
  with a save that got it from a drop (August-September 2019 events).
- **Resources 108 / master rev 287** (6ee7982): full build 5.04 GiB (41 parts), installed with update-resources + Download.
- **Bench (8 November 2026, save `coin1` = copy of `events1`, `relogin -Save coin1 -RealNow 2026-11-10T20:00:00Z`, week
  2019-04-11..17; battles played by Claude with the save's deck, user «giocale tu»).** Frames: `reference\event_boards\t7b_*.png`.
  - Events tab: the April 2019 coin events with their cards (Event Coins Galore 20187, Banish the Heartless 20188, Pink Possessor,
    Titan, Boss Time Attack, Shiva, Egg Hunt, Quiz...); the last cards of the long list draw only after a moment (lazy load, no bug).
    The Event Boards button shows on the eventType 1 entries.
  - «Unlocked an Event Board!» popup: **bug fixed (3d0529a)**: the login `GET /user/sphere` marked Board 1 as sent before the home
    check, so the popup never showed; now the list does not mark new boards and the home check pops it once (not again at the next
    login). Board 2 popped once when Board 1 was completed (back to the list); the six 2018-10 boards popped once each when the focus moved.
  - Board list: Board 1 only (Board 2 chained), Event Coins = the set balance (0, then 200...), To Complete 4100.
  - **Crash fixed (7dc0cf4)**: after the first unlock (cell 19, 100 coins, Sora & Chip & Dale) the client crashed (SIGSEGV, native)
    on OK and again on reopening the board: its cursor went to a pass-through node (a Booster cell left off: cost 0, rewardSelect 0).
    Pass-through nodes are now handed out already open (`openPassThrough`, also for older states); the board opens with the cursor on
    the next paid cell. Side effect: with the boosters open several paid cells of Board 1 are reachable at once (the original path
    order had boosters in between); the Event Catalog shows them as «Not restored yet» / done.
  - Coins: EV-0774 quest 1 first clear 3 objectives = 150 + 50 coins (balance 200, shown on the board screen); second clear pays
    no objective again (200 kept). Objective coins of 5 EV-0774 + 3 Titan + 2 Shiva + 5 Pink Possessor quests; Event Coins Galore
    Beginner also paid **enemy coin drops** (Event Coin x15 lines in CONGRATULATIONS; +2015 with the pet's Steal x4, which
    multiplies the coin drops too). Egg Hunt 1/5 «Clear All Challenges Together»: objectives failed (eggs not on the target path).
  - Cells: cell 2 (300, Trait Medal #95) by Unlock, then Unlock All («Use 3700 coins to unlock all nodes?») -> «You completed the
    board! You got a Boost Medal!» (Magic Mirror), Jewels +500 from the 1000 cell (5889 -> 6389); Board 2 handed out (COMPLETE ribbon
    on Board 1), opens, first cell 1400 -> Jewel x100 (6389 -> 6489).
  - Focus: `POST /web/event/keep/20185` (EV-0603 «Event Coins Galore!» Oct 2018; an October **2019** event cannot be kept on an
    April 2019 save: only past events can be kept), Kept card at the top, quest Beginner played: focus 2019-04 -> 2018-10, the Event
    Boards list shows the six 2018-10 boards (Cherub x2, P/S/M Booster, Re: Halloween Medals Board), April boards closed
    (`closeEventSphereBoardIds` 4000009, 4000010), balance 8. Then a Boss Time Attack quest (2019-04): focus back, Board 1 COMPLETE,
    Board 2 1/19, balance 515 (265 + 250): April progress kept.
  - Event Catalog: feeder pages list the boards with cells, costs, done marks and «Your Event Coins: N. One balance per board set,
    shared by 12 events; Event Coins never expire.»; the 20181 card is absent (404) and the «No card in the original» box is drawn.
    **Fixed (52e747f)**: the EV-0579 page did not list its set's boards (it promises them); it now uses `boardSetKey` for board-only
    announcements (6 boards of 2018-10).
  - Not checked: Riku & Moogle 6★ sale (no save tool can give a sell-0 medal; coordinator: later, with an Aug-Sep 2019 save);
    the board card art (`img/sphere_incentive`) is still the plain lilac frame.

### Boards with unpayable cells, informative notices (Task 7c, 8 November 2026)

User decisions 08-11 (4c5ce3f, master rev 288, 8f87e7f):
- **No pass-through cells.** In the donor WW master every cell of every type-4 board has a reward and a coin cost (Booster cells cost
  150-1000 coins); no original board had an empty or pre-opened cell. The pass-through cells of Task 3 / 7dc0cf4 let paid cells open
  out of the original path order, so `event-boards.js` now skips a board with ANY cell we cannot pay (`report.skipped`: `unpayable
  cells (Boosters: Part 6)`, `unmatched medal`, a bad index, a grid node without a cell); a board chained behind a skipped one is
  skipped too (`chained to a skipped board`), a skipped Board 2 leaves Board 1 served. The pre-open logic of 7dc0cf4 is gone;
  `routes-event-boards.js` keeps a guard: a board with a rewardSelect 0 node is never handed out, opened or bought (logged once).
  A board held in a save but no longer in the master is closed by the next check and never listed (tests).
- **Medal names of the donor study.** A medal cell whose donor name has a variant letter our master lacks uses the study's `ourName`
  when it gives exactly one medal of the same rarity: 5★ Halloween Sora A -> 22095 (x2), 5★ Halloween Goofy A -> 21095, so the
  «Re: Halloween Medals Board» of 2018-10 is served whole.
- **Event Catalog = playable events only.** An informative notice with no quest and no original card (`noQuests 'board'`: EV-0579
  «New Event Coins Available in October!», EV-0223, EV-0280, EV-0396 Gem Boards announcements) has no row and no page (404); 52e747f
  is reverted. Playable events whose quests are not served yet stay with their reason; the 2018-10 boards are listed on the pages of
  the playable 2018-10 events (EV-0582, 0588, 0589, 0603).
- **Regen** (`KHUX_EVENT_BOARDS=D:/Progetto_Restauro_KH_UX/tmp/events/boards/board_sets.json`, log `tmp\events\t7c\regen.log`):
  83 donor boards -> 53 built, 30 skipped (19 `no matched cells` = all of 2019-12, 6 `unpayable cells (Boosters: Part 6)` = 3 of
  2018-10 + Board 1 of 2019-04 / 2019-06 / 2019-10, 3 `chained to a skipped board` = their Board 2, 2 completion Booster = 2019-02);
  265 cells left off, all Boosters. **7 sets handed out** (2018-10 with 3 boards, 2019-08, 08b, 09, 09b, 11, 11b; 41 type-4 rows);
  2020-01 / 01b built but not handed out (no coin quest served: `noCoinSource`); 2019-02, 04, 06, 10, 12 not served (`boardsLater`,
  their entries eventType 3). Entries by eventType {1: 10, 3: 106}; catalogue 110 events (was 114). No resource change (event boards
  have no card art in the resources).
- **Bench** (save `coin1`, `relogin -Save coin1 -RealNow 2026-11-10T20:00:00Z`, rev 288, Download tapped; frames
  `screenshots\t7c_*.png`): `[master] 106 tabelle valide`. Focus fell to the kept EV-0603 (2018-10): «Unlocked an Event Board!»
  popped for the three 2018-10 boards (Cherub x2, Re: Halloween Medals Board). The April 2019 events show no Event Boards button.
  Event Boards list of the kept event: 3 boards, coins 8. Cursor moved over all 19 cells of each Cherub board and all 11 cells of the
  Halloween board: no crash; cell 1 of Cherub unlocked (5 coins, EXP Medal Huey & Dewey & Louie), the cursor moved to cell 2, no
  crash. Event Catalog: 110 events, June 2017 Gem Boards (EV-0223) and Sept. 25 Gem Boards (EV-0280) gone, EV-0242 (coin, with card)
  kept; `/web/event/event/20181` 404. EV-0603 page (via its card Details -> «See this event in the Event Catalog»): Event Boards
  section with the Cherub cells, costs, «Not unlocked» / «Unlocked» (cell 19).
- **Leftover on the test save `coin1` only:** the Halloween board 4000006 holds cells 2, 3, 14 unlocked by the 7dc0cf4 pre-open
  (they were the Halloween A cells, now paid medal cells): shown unlocked, never paid. 7dc0cf4 was never released, so only bench
  saves can hold this; clear them by hand if the save is reused.
- **Coins into held sets (coordinator 08-11).** A set whose boards are held (not handed out) still collects its Event Coins:
  `boardSetOf` falls back to the entry's `boardSetKey` and `addCoins` accepts a set that has member entries; the set is never
  handed out nor the focus, its entries stay eventType 3 (test `coins_paid_to_held_set`). Master unchanged (rev stays 288).
  Save `coin1`: the 7dc0cf4 leftovers on board 4000006 (cells 2, 3, 14) cleared by hand.

## Part 3 summary (event coins and boards, 8 November 2026)

Final state (rev 288, resources 108; plan `docs/superpowers/plans/2026-11-08-events-part3-coins.md`, ledger
`.superpowers/sdd/2026-11-08-events-part3-coins/progress.md`):
- **Coins.** Event Coins = reward type 15; Raid Coins moved to type 16 (same amounts). Objectives and first-clear items pay once,
  enemy drops at every clear (kept events included), into `player.eventCoins[set]`: one balance per board set, never expiring (the
  original lost them when the event ended; the client's board marquee still says so). A served event whose set is held
  (`boardSetKey` without a `boardSets` entry) pays into its set too; the balance is not shown until the boards are served.
- **Focus.** One set listed at a time: the set of the last event quest started, else the newest set of the story week, else the kept
  event's; `userPoint.stageSpherePoint` = that set's balance.
- **Boards.** 83 donor boards -> 53 built, 41 handed out in 7 sets (2018-10 with 3 of 6, 2019-08, 08b, 09, 09b, 11, 11b); each cell
  and each completion paid once; chains and windows enforced by the server. No pass-through cells: a board with any unpayable cell
  (265 Booster cells) is held with any board chained behind it (30 boards: all of 2019-12, 3 of 2018-10, both boards of 2019-04 /
  06 / 10, 2 of 2019-02) until Part 6 (Boosters, I-166). 2020-01 / 01b have no served coin quest (`noCoinSource`).
- **Content.** 47 missing event enemies served as event rows, new model 1507 Sparkler (user-approved; defeat = Shadow smoke cloud,
  standard ground shadow, both declared); Riku & Moogle 6★ Sell Medal 90296 (500 Jewels, `sellJewel`); EV-0894 rooms
  DB_0026_09..12. 95 events / 634 of 798 quests served; Event Catalog 110 events (informative notices without a banner left out;
  «shared by N events» counts only listed events, Task 8).
- **Notice.** «Events» (11/08) section «Event coins and boards» (counts from `events.json` via `eventNoticeFacts().coins`) and the
  Sparkler line in «Enemy graphics».
- **Open:** pet Steal x4 multiplies coin drops (+2015 on one Galore clear: check the original Steal rule); EV-0603 objective rewards
  pay 1 coin each (check the records); board card art is the plain lilac frame (`img/sphere_incentive` art missing); the Riku & Moogle
  sale not benched in the client; test-make-special and the 8 known failing tests; deferred minors in the ledger.
- **Lessons for Part 4.** Check what the original paid before inventing a fallback (the pass-through cells had to be undone: every
  original cell had a cost and a reward); a missing enemy is found and approved on a rendered review, never substituted; a feature
  half-served (boards without Boosters) is held back whole and declared in the notice; memory-heavy steps (resources build,
  update-resources) can be killed by the host: stop, free memory, resume, never chain taps after a kill.

## Map coverage (Events Part 4, Task 2, 8 November 2026)

- **Event rooms list.** `import_event_stages.py --rooms-out` (default `D:\Progetto_Restauro_KH_UX\tmp\events\maps\event_rooms.json`)
  writes the rooms of every event map it could read (imported or left out for its rooms) with their map keys; `make_jp_rooms.py`
  reads it (`--event-rooms`, `event_rooms_from_list`) in place of the four hand-listed DB_0026_09..12 rooms and builds them with
  `--story-only`. A missing list or a bad room name stops the run (rooms_gen removes the files of the rooms it does not plan).
  Order: import (list) -> `make_jp_rooms.py --story-only` -> import again with `--stage-dir`. Test: `test_make_jp_rooms.py`.
- **Other copies.** An STG or part missing from the JP 4.3.1 copy is taken from the WW 2016 bundle copy of the same bin (byte for
  byte, `copies` in the stage's report); the WW 2018 name index is listed in `tried` (names only). A stage left out gets `cause`
  (`by_cause` in the summary: STG absent, part N absent, rooms not served, ...), a missing one `tried`.
- **Result.** 162 event rooms in the list; rooms_gen 251 -> 267 complete rooms (+16: AG_0009_01_00, AG_0010_00_01, AG_0018_00_00,
  BC_0004_00_00, CD_0016_00_00, DB_0020_02_00, DB_0020_03_00, DB_0022_00_01, DB_0023_02_00, DB_0025_00_00, DB_0026_05_00,
  DB_0026_06_00, DB_0029_00_00, DG_0006_00_00, OC_0001_02_00, OC_0001_03_00; 1,938 files, +65 MB). Import: 470 -> 510 of 520 maps
  imported; left out: rooms not served 47 -> 7 (all DB_0000_01_00: 4 base1 tiles of its last column exist in no copy on disk),
  STG absent 3 (735820, 740280, 740282: only part 00 in any copy). 42 of the 49 «rooms not served» quests now have their map
  (served at the next master run if the world and reward checks pass).
- **Incomplete records.** The 106 quests with the record map status «STG header absent» (98) / «part 2 absent» (8) use 60 map keys:
  no other copy holds the missing files (55 keys have no file at all in any copy; 740260/740262 have parts 00-01 of 3). Survey of
  every copy tried: private `tmp\events\maps\INCOMPLETE.md`. They stay unserved (`mapUnusable`).

## Generator rules for the challenge events (Events Part 4, Task 4, 10 November 2026)

- **Booster only.** A quest is held as `boosterOnly` when all its objective and first-clear rewards are Boosters. Drops are not
  counted: a quest with drops and only a Booster objective is held too (review ruling, behaviour kept).

## Challenge events (Part 4, Task 6 preparation, 10 November 2026)

Everything up to the live master regen; the regen, resources 109 and the bench follow.
- **Record corrections** (private, from the card verification `tmp\events\t5p4\verify_nobanner.json`). The records are rebuilt
  with `build_challenge.py` (same builder, inputs of today), so only labels and `eventEnemyRows` follow the Task 3 enemy rows.
  - EV-0990 is the WW «Daily Gem Event! (12/23)»: census.py `NOTICE_FIX` gives notice 60751, so it gets its donor rows
    200852..200860, 27 donor quests and 9 cards from banner 98XLNkmVW. Its raid row 10263 goes to the raids (rowsMoved RAID).
  - EV-1163: the census khuxwiki match «High Score Challenge #61» (HSC, Part 8) is dropped (`wikiMatchDropped`).
  - The six «Chasm of Challenges: new quest» lines carry `scheduleLineOf` (the EV-1300 row they announce), so they are never
    built twice.
  - `short_2020.json` (Surprise events, Time Missions) is written into the sibling folder `tmp\events\records_later` until
    Task 7: `KHUX_EVENT_SRC` reads every `*.json` of the records folder, so a config exclusion was not needed.
- **Enemies.** The 15 approved challenge models are `approved: true` in `event_enemy_families.json`. 25, 135, 156 and 157 are
  complete with the generator's standard rules (`events2_export.py` SKIP, like 65). `extra_donors_events2.tsv` has 48 families.
  `make_jp_enemies.py` reports 314 complete, 0 incomplete. `build_event_enemies.py` adds 105 rows that waited for these models.
  The 12 models still missing stay held.
- **Maps and rooms.** The dry regen lists 1,467 candidate maps. The import (against the dry master, which has the new enemy rows)
  takes 1,449. 15 are left out for DB_0000_01_00 and 3 for STG absent. The rooms list grows from 162 to 208.
  rooms_gen has 272 complete rooms, 5 more: AG_0003_12_00, BC_0007_00_00, DB_0029_01_00, DB_0030_00_00 and DB_0030_02_00
  (543 files). `stage_gen\files\stage` holds the imported maps.
- **Quiz boards.** `recon/tools/make_quiz_dramas.py` gives each quiz stage its own drama and board ids. The plan
  `recon/tools/quiz_dramas.json` has 75 stages and 78 boards: dramas 1906101..1906178, pictures 39401..39478.
  - It writes `img/light/SEQ/<drama>.l`: the JP quiz script with the picture id (int 13) changed.
  - It writes the boards `img/light/NPC/<picture>.png` (private) and a generated transparent `30300.png`.
  - It writes `stage_gen\event_dramas.json` for `KHUX_EVENT_DRAMAS`. build-resources.ps1 runs it before btf_fix.
  - `event_config.json` quizDramas has 85 quest keys (EV-0763 included). Labels: quizBoard (khuxwiki text), quizBoardFootage,
    quizBoardScreenshot.
- **Cards.** `make_event_banners.py --all-rows --extra extra_part4_staging.json` on the dry index wrote 479 cards; the 138 old
  ones are byte-identical. make_special_banners `--section event` wrote 439 kept copies. imgVersion is 7.
- **Event Catalog.** Game-year tabs like the Raid Catalog's. The Story week's year opens first, and only its cards load.
  Real index: 324 events, 57.5 KB.
- **Dry regen** (copy of server/ at the repository's depth `tmp\t6r`, records copied; nothing live written):
  - 2,012 of 2,896 event quests served (634 of 798 before); 247 events with a served quest.
  - Challenge records: 2018 453 served, 2019 295, 2020 532, 2021 56 (1,336 of 2,272 quests).
  - Not served: mapUnusable 597, enemyMissing 146, mapKeyUsed 79, wikiEmpty 38, objectiveMismatch 18, boosterOnly 5,
    rewardTypeUnknown 1.
  - Quizzes: 53 served (EV-0484 14, EV-0500 7, EV-0538 14, EV-0624 9, EV-0910 7, EV-0763 2); the others are on the
    incomplete maps 720520 / 740260 / 740262 (mapUnusable).
    - **Shared answer maps** (coordinator ruling): every original quiz run sent its stages to the same answer maps 720510 /
      720520 / 720530 (and 740260-62). A quiz stage of another quiz record may share such a map key when the drops are equal;
      any other second record on a key still waits (make-events.js, test quiz_answer_map_shared).
    - **Quiz pages pinned by their answers** (build_challenge.py `quiz_pages_pinned`, private test `test_quiz_pin.py`).
      EV-0484 / EV-0500 share their stage names with EV-0538, so the run rules could not pin their bare khuxwiki pages, and
      the WW check held them. The bare page is now the page of the run when every quiz stage of the record has its page in
      quiz_texts.json and each page's answer is the exit of the stage's WW answer map (20 / 10 independent checks). The WW
      check then runs on that page's enemy list: it agrees on 720510 / 720530. The 720520 quests stay held (map incomplete).
  - 106 of 106 tables valid. Changed tables: stage, evStage, reward, enemy, enemyAttack.
  - Every stage and evStage id served before is unchanged. Only 4000021 and 4000027 change (their board drama).

## Surprise events and Time Missions (Part 4, Task 7 preparation, 10 November 2026)

Everything up to the live master regen; the regen, the resources and the bench follow.
- **Records.** `short_2020.json` (57 records: 51 Surprise events, 6 Time Missions, 2020-02..2021-02) is now in the records
  folder; `build_challenge.py` writes it there. Do not rerun the builder against a master that already holds the challenge
  enemy rows (since the Task 6 regen): it reads the live master, marks those enemies as present and shrinks
  `missing_challenge.json`, and a later `build_event_enemies.py` would then drop the rows. The Task 6 outputs are kept in
  `tmp\events\t6p4\rebuild`.
- **Surprise events are one-day events.** The donor master has ONE row per Surprise event, from 08:00 UTC to 07:59:59 UTC the
  next day, and every WW notice gave that whole Pacific day («12:00 a.m. to 11:59 p.m. (PT)»; the «15-60 minutes» of the
  plan was wrong, see the follow-up section below). The 12 h rule (`shortWindowHours`) did not see them: the event was listed
  for the whole Shop week. The builder now marks these records `shortWindow`, and make-events.js treats every donor row of such
  a record as a one-day row: the record is open on the Pacific day where its row starts (test
  `short_window_record_whole_day`; since the follow-up `oneDay`, no wholeDay label). It uses the start day only, because in summer
  08:00 UTC is 01:00 Pacific and the row would touch the next day. Time Missions need no mark: their donor rows are the hourly
  windows (6 targets x 4 hours a day), merged into one row per day (`short_rows_one_per_day`). Each day row lists all 18 or 21
  quests.
- **Calendar.** `test-event-calendar.js` `short_rows_generated_shape` uses the shapes of the dry index. EV-1055 is listed on
  Thursday 2020-03-05 from 00:00 to 23:59 Pacific, and not on 2020-03-06, its census end day. The Time Missions rows change
  every day.
- **Maps.** The dry regen lists 40 new candidate maps; all 40 are imported (1,489 of 1,507; same 15 + 3 left out as before),
  80 files in `stage_gen\files\stage`. No new room (event rooms list 208, unchanged). The maps are part of the generated
  pack, so `build-resources.ps1 -Quick` (or a full version) carries them; no static pack changes.
- **Dry regen** (`tmp\t7r`, nothing live written): 2,130 of 3,070 quests served (2,012 before), 254 events.
  - short_2020: 118 quests served in 7 events: EV-1055 (1 quest), the Time Missions EV-1075 (18), EV-1111, EV-1148, EV-1189,
    EV-1224 (21 each) and EV-1271 (15 of 21). 75 evStage rows.
  - Not served: 29 quests `enemyMissing` (26 Surprise events + 3 of EV-1271). The Surprise ones carry the Task 1 marker «no
    WW enemy list»: no khuxwiki page pinned to the run, so the map enemies stay unconfirmed. 21 `mapKeyUsed`: every Surprise
    event uses map 741710, and EV-1055 holds it. 6 `mapUnusable` (EV-1389/1398/1408 on map 743840 carry the same marker;
    3 of EV-1271).
  - Tables (dry run at imgVersion 8): only stage (+118) and evStage (+75) change. No served stage or evStage id moves;
    106 tables valid. With imgVersion 9 the live regen also changes the bannerUrl of every event row (v9).
- **Cards.** `make_event_banners.py --all-rows --extra` on the dry index: 125 new cards, each byte-identical to an approved
  staging card (`t5p4\event_img_staging_short`, different ids then). The 479 old cards are unchanged. make_special_banners
  `--section event` adds 125 kept copies; the catalogue banner is unchanged. imgVersion 8 -> 9.
- **Notice.** «Challenge events» gains the Surprise events / Time Missions line (counts from events.json, the whole day
  declared as not original).

## Surprise events, follow-up: shared map, confirmed enemies, community goals (Part 4, Task 7, 10 November 2026)

User decisions of 10 November 2026; everything up to the live master regen (dry run in `tmp\t7f`).
- **One whole day is original.** Every WW Surprise notice gave «12:00 a.m. to 11:59 p.m. (PT)» (62306, 64147, ...; research in
  `private\events\sources\surprise_2020\FINDINGS.md`). A `shortWindow` record whose rows are all whole days now gets `oneDay`
  (entry field) and no wholeDay label; wholeDay stays on the Time Missions, whose targets appeared at four set hours a day
  (notice 67747): declared as not original in the Events notice.
- **Shared map.** Every Surprise run used map 741710 (Cave of Wonders: Treasure Room; 743840 Beast's Castle: Fireplace for the
  Holiday Draw Tickets). A quest of another `shortWindow` record now shares the map key whatever its objective rewards (test
  `surprise_map_shared`); each keeps its own stage row. The drops are in the shared map file, so they must still be equal: all
  51 Surprise quests have the same drops (Gift Shadow / Bag O' Gifts drop slot 1, one Attack Prize chest, reward 80).
- **Enemies confirmed.** The khuxwiki pages of the 29 held quests list every run date, so they are pinned to these runs: 26 gem
  quests Gift Shadow x1 (target, Lv10), EV-1389 / 1398 / 1408 Bag O' Gifts x1 (target, Lv10; enemy 157 is in our master). The
  records are patched surgically by `tmp\events\challenge\patch_surprise.py` (idempotent; backup in
  `tmp\events\backup\t7f_before`); a rerun of build_challenge.py writes the marker back, so the patch must follow it.
- **Why EV-1389 / 1398 / 1408 were «map not usable».** No file was missing: the marker «(no WW enemy list)» has no enemy id, so
  the quests stopped before they became map candidates, and map 743840 was never in `event_maps.json`, never imported. With the
  marker gone the regen lists it, `import_event_stages.py` imports it (JP `mappoi_stg743840.bin` + `_00.bin`, room
  BC_0005_00_00 already served) and the next regen serves the three quests on the shared key.
- **Community goals** (user rule). The events whose result notice gives the number of players who cleared all objectives pay,
  once per event, the tier the original reached. Private data `tmp\events\community_bonus.json` (written by
  `tmp\events\challenge\make_community_bonus.py`, every quote checked against the notice text); make-events.js reads it
  (KHUX_EVENT_BONUS, default: next to the records folder) into `entry.communityBonus`; routes-events.js pays it into the
  Presents when every objective of the counted quests is cleared (`player.events.bonus`, once per event, kept events too; at
  login for an old save). Seven events: EV-1026 Summon Rush (732 players, 740 Jewels: «based on round number»), EV-1058
  Savage Vanguard (7,237), EV-1100 Sephiroth (8,529), EV-1127 Dragon Maleficent (7,701, also Draw Ticket x10), EV-1175 Mean
  Maiden (3,931; only its «Defeat the Mean Maiden» quests), EV-1221 Flame Core (4,370), EV-1243 Heartless Battle (4,026): all
  on the top tier (30 Power, Speed and Magic Gems). Left out: the FFBE collaboration (58199: goals counted in FFBE), the Union
  Challenges (tiers by Union), and two fixed completion rewards (61226, 68893: open question).
- **Dry regen** (`tmp\t7f`): 2,180 of 3,070 quests served (2,130 before), 304 events (254). +50 stage and +50 evStage rows (51
  Surprise events, all served; the 3 Holiday ones after the map import); no other row changes, event_ids.json unchanged (the
  ids were numbered in the Task 7 regen), 106 tables valid. Not served by reason: enemyMissing 175 -> 149, mapKeyUsed
  100 -> 79, mapUnusable 603 -> 600. The cards (and kept copies) of the 50 rows exist since Task 7 (`--all-rows`): no
  imgVersion change. Map import 1,490 of 1,508 (+743840); rooms unchanged (208). The new map goes into
  `stage_gen\files\stage` with `--stage-dir`, so `build-resources.ps1 -Quick` carries it.
- **Not added:** the 2020-05-15 Moon Gems run (notice 65678). The donor master has its row (201584, 2020-05-15 07:00 to
  05-16 06:59:59 UTC, stage 742560 «[Surprise Event] Moon Gems», map 741710, banner of the other Surprise rows), but the
  event census has no row for it (the notice is filed as the Proud Leviathan update), so it has no census id yet.
- **Added later (round g, below):** the 2020-05-15 Moon Gems run is EV-1532.

## Surprise events and completion rewards, second follow-up (Part 4, Task 7, 10 November 2026)

User decisions of 10 November 2026; everything up to the live master regen (dry run in `tmp\t7g`).
- **Holiday Draw Tickets.** The official notices of the three runs (72001, 72216, 72706) all say «Complete the challenge and
  receive 10 Holiday Draw Tickets!» (4 + 3 + 3 per run), as khuxwiki. The objectives of EV-1389 / EV-1398 / EV-1408 now pay
  type 41 id 1 (our Holiday Draw Ticket, `drawTickets.holiday`) instead of the donor value type 41 id 41 (paid here as a
  plain Draw Ticket). Record patch in `tmp\events\challenge\patch_surprise.py` (step 3, with the notice quote in each reward
  `note`), so it survives a rebuild like the other Surprise patches.
- **The 2020-05-15 Moon Gems run** is census row **EV-1532** (appended: no EV id moves; the notice 65678 was filed as the Proud
  Leviathan update only) and a record in `short_2020.json` (step 4 of patch_surprise.py): donor row 201584 (2020-05-15 07:00 to
  05-16 06:59:59 UTC), stage 742560 «[Surprise Event] Moon Gems» (equal to stage 741890 of EV-1036 but for its id), map 741710
  (shared, same drops), Gift Shadow x1, Moon Gem x1 per objective; khuxwiki lists May 15, 2020. Its card is the banner of the
  other Moon Gems runs (9ayfNxJF8): the new card and kept copy are byte-identical to theirs, no existing card changes, so no
  imgVersion change (the version only renews URLs whose picture changed).
- **Fixed completion rewards** use the community-goal mechanism: a `community_bonus.json` event with `kind: 'completion'`, the
  same `rewards` for every finisher (no count, no tiers) and `quests` (the name prefixes of the counted quests). make-events.js
  writes `communityBonus {kind: 'completion', count: null, rewards, ready, missing?}`: ready when every prefix has a quest and
  all are served; label `completionReward` (an original reward: the entry label stays); paid once into the Presents
  («Completion reward: ...»). The «Community goals» line of the Events notice (plain) lists them, worded as original.
  - **The Keyblade War Challenge Campaign** (notice 61226, census EV-1009: «Complete all of the challenges by Jan. 20 to receive
    every type of 1 Tier 10 Subslot Medals!», 3,847 winners): the six Kyroo [SAB LV 10] (Spirit / NM x Lord / Chef / Sir: our
    medals 311905, 301908, 311913, 301916, 301920, 311925; khuxwiki «The Keyblade War» names the same six). Counted: the eleven
    quests of The Keyblade War (khuxwiki: Battle vs. Master Aced, Looking for Master Gula Pt. 1-4, The Darkest Darklings, The
    Worst Nightmare, The Ultimate Test Pt. 1-4, part 3 by Union). Attached to EV-0929, the only record of The Keyblade War
    (parts 1-2, seven quests): **not ready** — the record has no start date (not listed) and part 3 is in no record.
  - **JP 5th Anniversary KHUX & KHDR Campaign** (notice 68893, census EV-1266): WW content (WW notice in English with Pacific
    times, rewards «Distributed to only KHUX» into the WW gift box). The challenge is the ten «Genie Jafar - n/10» quests of
    donor row 202665 (Sep. 3-15, 2020: their objectives give exactly «up to 30 Draw Tickets, and 30 Gems»); that row has no
    record yet (EV-1266 is a CELEB row), so the reward is kept in `pending` of community_bonus.json with its full list
    (3,000 Jewels, Draw Ticket x50, M-type = Sir Kyroo upright / reversed LV 7 x10, LV 8 x6, LV 9 x3, LV 10 x1, Power / Speed /
    Magic Gem x10, Sun and Moon Gem x1; the KHDR-only rewards left out) until its record is built.
- **Checks kept:** the Mean Maiden bonus counts only its ten «Defeat the Mean Maiden» quests (test community_bonus_attached,
  `questPrefix`; dry index: 10 of 15 quests); quests on a shared Surprise map must still have equal drops (test
  surprise_map_shared, «other drops: still a clash»).
- **Dry regen** (`tmp\t7g`): 2,181 of 3,071 quests served (2,180 of 3,070), 305 events (304); +1 stage row (4003301), +1 evStage
  row (22627), the three Holiday stage rows change only `submissionItemId` (41 -> 1); no other row changes, no served quest
  moves; event_ids.json +1 row, +1 entry, +1 check; 106 tables valid. No map import (741710 is served), no resource build.

## Part 4 summary (challenge and battle events, 10 November 2026)

Final state (rev 293, resources 110 + a `-Quick` pack with map 743840; plan
`docs/superpowers/plans/2026-11-09-events-part4-challenges.md`, ledger `.superpowers/sdd/2026-11-09-events-part4-challenges/progress.md`):
- **Data.** Private records `challenge_2018..2021.json` and `short_2020.json` (census EQ, KEY, QUIZ; built by
  `tmp\events\challenge\build_challenge.py`, then `patch_surprise.py`, which must be re-applied after every rebuild). Every donor quest
  cross-checked against khuxwiki: an unpinned page never sets enemies, objectives that disagree hold the quest (`objectiveMismatch`,
  CROSSCHECK.md, I-251).
- **Served.** 305 events, 2,181 of 3,071 quests (challenge events: 213 events, 1,564 of 2,340 quests; 2018 44 events / 453 quests,
  2019 45 / 372, 2020 109 / 675, 2021 15 / 64). Not served: mapUnusable 600, enemyMissing 149, mapKeyUsed 79, wikiEmpty 38,
  objectiveMismatch 18, boosterOnly 5, rewardTypeUnknown 1.
- **Maps.** Event rooms list (`event_rooms.json`) read by `make_jp_rooms.py`; other original copies tried for incomplete maps (one copy
  per map, a mix only when the shared files are identical); 1,490 of 1,508 candidate maps imported.
- **Enemies.** 15 new models approved by the user on rendered reviews (two rounds; Demon Tide repeats tentacle frame 14, declared);
  atkSp of Leviathan, Metal Giant and Jack in the Box completed; 12 models still missing (I-250); renders to recheck (I-252).
- **Rewards.** Payable types widened to what the server pays; a Booster reward goes once into `player.pendingBoosters` for Part 6
  (I-166), a Booster-only quest is held; an unknown reward type holds the quest and never reaches the client.
- **Quizzes.** No original WW quiz file survives: 75 boards (5 original screenshots, 5 redrawn from footage, 65 rebuilt from the
  khuxwiki text, style and typo fixes approved by the user), each quiz stage with its own drama (1906101..178) and picture
  (39401..478), made by `recon/tools/make_quiz_dramas.py`; quiz stages share the answer maps 720510 / 720530 as in the original.
- **Short events.** Surprise events open their whole Pacific day (original, every WW notice) and share map 741710 (743840 for the
  Holiday Draw Tickets runs, which pay the Holiday ticket); the 2020-05-15 Moon Gems run is EV-1532; Time Missions open all day
  (not original, declared).
- **Community goals and completion rewards.** 7 events pay once into the Presents the tier the original reached
  (`community_bonus.json`, KHUX_EVENT_BONUS); fixed completion rewards use the same mechanism (`kind: 'completion'`): The Keyblade
  War waits for its date and part 3 (I-247), the 5th-anniversary Genie Jafar quests wait for their record (I-248).
- **Catalogue and cards.** 479 cards after Task 6 and 125 for the short events (imgVersion 9); Event Catalog with game-year tabs (the story week's year opens first);
  KEPT RAID / KEPT EVENT tabs top left in their catalogue colours (variant B).
- **Notice.** «Events» section «Challenge events»: counts by year from `events.json`, quiz boards and their sources, Boosters later,
  Surprise events (whole day, original) and Time Missions (not original), community goals and completion rewards.
- **Open:** I-247 .. I-252; map 743840 bench look (I-249); the Part 3 open points still stand.

## I-251: khuxwiki / donor objective conflicts decided (10 November 2026)

User decisions (evidence table private `tmp\events\i251\DECISIONS.md`), applied in the private importer so a rerun reproduces them:
- **Precedence rule (new).** A donor stage used by ONE run only is that run's own game data: the donor value wins over a khuxwiki
  transcription unless a contemporary notice or banner contradicts it. The old order (notice > khuxwiki > donor) stays for stages
  reused by later runs, decided case by case. Written as a comment where it is applied (private pilot `build.py`, `P4_OBJ_DECIDED`).
- **Decided for the donor (20 quests).** Group A (wiki copy errors: EV-1236 Heartless of Speed / Magic, EV-0853 Lady Luck (3),
  EV-0450 Mean Maiden 9/10), group C (single-use stages: EV-0513 Coco 4/10 and 10/10, EV-0522 #2, EV-0584 Equipment Cost Challenge
  Returns x7, EV-0641 10/10, EV-0670 1/10, EV-0795 #4, EV-0904 Shiva 10/10, EV-0917 Titan 10/10) and DAY 10 (stage 730200, Moogle
  O' Glory in the 2018, 2019 and 2020 runs: the series' 7-keyblade rotation). The record keeps the donor objective and reward and
  carries `objectiveResolved` (a note) instead of `objectiveMismatch` (a hold); make-events.js needs no change
  (`test-make-events.js` `objective_resolved_is_served`).
- **Page pin fixes (separate change, `P4_PAGE_PIN`).** EV-0948 (October 2019) used the «(November 2019)» pages of EV-0968: now
  the bare «Big Bonus Challenge n/7» pages (Savage Vanguard, within 4 turns, as the donor and notice 58881). EV-1300 Round 3
  stages 355200-355203 used the «(Round 2)» pages: now the «(Round 3)» pages (Sun Gem / Moon Gem, Round 3 targets). EV-0483 720470
  now uses the (06/11/2018) page (Queen Bee, Defeat 13); 720460 has no page. Group B (11 quests) needs no objective decision after
  these pins.
- **Rerun without drift.** The builders read «our master» frozen as the Task 6 records saw it (private `our_master_snapshot.json`):
  a rerun against the live master no longer marks the event enemy rows as ours. `KHUX_CHALLENGE_OUT` writes a rerun to a scratch
  folder; zero drift was proven before the I-251 changes. A private check (`tmp\events\i251\check_i251.py`) proves the values.
- **Dry regen** (scratch copies, live files untouched): `objectiveMismatch` 18 -> 0. The released quests' maps were never imported, so
  the served totals stay 305 events / 2,181 quests until `import_event_stages.py` runs; with the maps imported on the dry index:
  307 events / 2,210 quests (+29: 26 of the 30 and EV-1300 355200-355202). Still held: EV-0450 722690, EV-0853 740643 (JP map
  incomplete), EV-0522 729920 (room DB_0000_01_00 not served), EV-0483 720460 (no khuxwiki page, enemies unconfirmed).
  event_ids.json unchanged. Live order: regen, `import_event_stages.py`, regen, bench.
- **Lessons for Part 5.** Never run `make_jp_enemies.py --ids` (it pruned enemy_gen and a master regen during the rebuild served only
  393 quests); a builder rerun against a master that already has the new enemy rows shrinks the missing list; read the original
  notices before trusting the plan's window rules (the Surprise «15-60 minutes» was wrong); a shared map is allowed when the drops
  are equal; banner art and notices decide reward mixes over the wiki.

## Generator rules for the Org XIII events and The Keyblade War (Events Part 5, Task 3, 10 November 2026)

`server/make-events.js` (plan `docs/superpowers/plans/2026-11-10-events-part5-orgxiii.md`, report
`.superpowers/sdd/2026-11-10-events-part5-orgxiii/task-3-report.md`):
- **Objectives.** An objective with `code: null` holds its quest (`objectiveUnmapped`, the text in `why`); no stopgap code, no
  text-to-code mapper (Task 1 found none: the 2016-17 runs are donor stage rows).
- **Generated maps** (`map.source 'generate'`, label `wikiRoom`). stageBinId = the quest's own stage id. Enemies from `wikiEnemies`
  (target counted once) by the make-special.js name rule (event rows never answer); an objective on an enemy id puts that id on
  the map for as many members as it counts. Unknown name, or a JP «variant» target the record names without Ω: `enemyMissing`, no
  entry. «Collect all materials» on a generated map: held (`mapUnusable`). Every other candidate goes into
  `game_data/event_gen_maps.json` (gen_story_maps.py config key `events`, the «special» list shape plus `roomCodes`, `censusId`).
  Served only when the gen_story_maps.py report (`<KHUX_EVENT_MAPS>/gen_report.json` or `KHUX_EVENT_GEN_REPORT`) lists its stageId
  with `event: true`.
- **JP twins** (`map.source 'jpTwin'`, label `jpTwinMap`) are served on the JP key and may share it with another record's quest
  (equal drops). A `levelShifted` twin (label `levelShifted`) gets its own key (its stage id) with `fromKey` = the JP file and
  `levelShift {from, to, delta}` in `event_maps.json`; it is served only when the import report marks that key `levelShifted: true`
  (contract for `import_event_stages.py`, Task 4: copy `fromKey` to the stage id and shift every enemy level).
- **Data-hole records** (`rec.dataHole`): a quest whose original stage row loaded another stage's map (`map.stageBinId`, the Daily
  XIII quests on the monthly maps) shares that map (equal drops). Other records keep the Part 4 rule.
- **Second notices.** `scheduleLineOf` -> reason `scheduleLine`: no row, no card, no catalogue row. `datesOf` dates the target
  (EV-0913 -> EV-0929 from 2019-09-03; with no end, the Pacific day its last donor row ends: 2019-10-03).
- **Rewards.** `rewardTypeAliases {18: 20, 19: 20}`: avatar sets and style parts are paid as avatar parts (type 20), each id as the
  row lists it (the ♂ part on one objective, the ♀ part on the other, as the Special quests), once.
- **Unions** (The Keyblade War Pt. 3). `unionQuests` give each index quest its `union` (1 Ursus, 2 Anguis, 3 Unicornis, 4 Vulpes,
  5 Leopardus); routes-events.js lists only the player's own Union version. `stagesOf` lists EV-0929's built quests on the EV-0941
  card (`sharedWith`). The record's `completionReward` joins the bonus list: `communityBonus.byUnion` / `readyUnions`, paid to a
  player when the common quests and their own Union's quests are done. I-253 item 2 fixed: a counted quest without objectives
  counts once cleared (playStatus).
- **Catalogue.** `catalogName` renames the Event Catalog row and page (EV-1089 «Challenge Organization XIII Pt.1»).
- **Fix round 1 (review).** Generated-map enemy ids are never picked silently: an explicit record id (`wikiEnemyIds {name: id}`,
  `targets[0].id`) wins; else one row (or same-stat rows) of the name; rows with different stats hold the quest (`enemyAmbiguous`,
  the candidates in `why`): 42 of the 55 candidate quests until Task 4 pins the ids. `datesOf.quests` opens only those quests on
  the line's date; the others get `openFrom` (their own donor row's Pacific day, EV-0929 740905 / 740910 on 2019-09-20), read by
  event-calendar.js. The bonus check counts the stage being cleared (server.js writes its playStatus after `onStageClear`). JP-twin
  map sharing is limited to `dataHole` records, as `binShare`.

## Maps and rooms for the Org XIII events and The Keyblade War (Events Part 5, Task 4, 10 November 2026)

- **Level-shifted twins.** `import_event_stages.py` reads an `event_maps.json` item with `fromKey` from the files of that JP map
  (any copy, enemy swaps keyed by `fromKey`) and writes them under the item's own key (its stage id): every enemy record level and
  STG [11] + `levelShift.delta` (at least 1); ids, positions, drops and uids stay; the JP folder never changes. The report entry
  carries `fromKey`, `levelShift`, `levelShifted: true`; a JP map whose levels are not all `from` is left out (cause `level shift`).
  Test: `test_import_event_stages.py` (Marluxia I, JP 68710 Lv 25 -> 4003322 Lv 20).
- **Generated maps in the build.** `build-resources.ps1` runs `gen_story_maps.py` with the `events` key on
  `server\game_data\event_gen_maps.json` after `make_quiz_dramas.py`: maps into `$sg\files\stage` (beside the Special maps; stage
  ids 4000000+ never touch an old key), report `<KHUX_EVENT_MAPS>\gen_report.json` (default `stage_gen\event_stages`), POI merged
  into `server\game_data\stage_poi.json` as the Special maps; `-DryRun` keeps report and POI inside the dry copy. Order for a live
  run: master regen (writes the list) -> resources build (maps + report) -> master regen again (serves them).
- **Explicit enemy ids.** The private builder pins `wikiEnemyIds` / `targets[0].id` only from evidence (CROSSCHECK.md «Explicit
  enemy ids»): the EV-0333 Daily XIII replay of the same member and level whose JP map holds the same names, counts and target
  (Larxene V / XII on 69650 / 69720, Xemnas III, VI, X, XII, XIII), and the Task 2 row 1701242 (Xemnas XI). 55 generated-map
  quests have no evidence; 40 of them stay `enemyAmbiguous`.
- **Rooms.** The event rooms list grows 208 -> 213; `make_jp_rooms.py --story-only` builds 4 new rooms (CD_0001_00_00,
  DB_0017_01_00, DB_0023_01_01, KG_0000_01_00; 575 files in the static `rooms_gen` pack, so a full resource version is needed).
- **Dry result** (`tmp\t5r`): import 1,726 of 1,812 maps (17 rooms not served, 3 STG absent, 66 part 0 absent); 17 generated maps
  (validate_maps 0 errors); 2,498 of 3,570 quests served (2,210 before, none lost). Org XIII 2016-17 186/242, 2018-19 65/186, 2020
  30/38, EV-0929 6/7, The Keyblade War 0/20 (5 boss maps imported but held `worldMismatch`: KG room vs quest world 13; 15 maps
  without part 0). The 592 new files in `stage_gen\files\stage` leave every old file byte-identical (md5).
- **Follow-up (user gate, 10 November 2026).**
  - *Part sources (dedup stubs).* The JP 4.3.1 extraction did not write its dedup stub records (4 bytes: «same data as record N»),
    so a part whose STG is present can be missing although the game had it as a byte copy of another part. A record's
    `map.partSources {part: {key, part, reconstructed, basis, why}}` goes into the `event_maps.json` item; `import_event_stages.py`
    fills an absent part from the named source part of the same copy, byte for byte (never a part the copy holds), and reports it
    (`partSources` per stage, summary `partSources` / `reconstructedParts`). The Keyblade War 14 maps (the only part with the
    STG's target: proven) and the Org XIII 2018-19 part 0 lobby of 107 quests: 37 with the only lobby of a stage with the same start
    point, 70 with the nearest of several equivalent same-event lobbies (`reconstructed: true`, record phrase «map part rebuilt» ->
    label `mapPartRebuilt`, declared in the Notice). Test: `test_import_event_stages.py` (740911 part 0 from 740920_00).
  - *Rooms of the generated maps.* The donor stage row's thumbId names the quest's start room (room * 10000 + variant * 100 + sub);
    the record's `thumbRoomCodes` come before the khuxwiki room-name codes in the `event_gen_maps.json` entry (make-events.js).
    The khuxwiki «Corridor of Darkness» now also matches DG_0100 / DG_0200_27 (reference/world_schema/areas.json); 7 Org XIII
    2016-17 quests use their exact JP map (Larxene V/XII, Xemnas III/VI/X/XII/XIII; the EV-0333 replay maps). Other candidates that
    lookup adds are not used until the user rules on them.
  - *Dry result.* Import 1,795 of 1,815 maps (69 with a part from its source, 28 of them rebuilt lobbies); 10 generated maps
    (validate_maps 0 errors); 2,609 of 3,570 quests served. Org XIII 2016-17 186/242 (10 generated), 2018-19 170/186, The Keyblade
    War 0/20 (19 maps imported, held `worldMismatch`). 193 new files in `stage_gen\files\stage`, every old file byte-identical (md5).
- **Follow-up 2 (user review of the generated maps, 10 November 2026).**
  - *Start and placement.* A record's `genLayout {room, start, groups, target, arena, targetWith {name: n}, source, why}` keeps the
    start and the placement of an original map of the same event and room (positions read from the JP 4.3.1 file, the quest's own
    enemies placed on them) or points measured on the original footage. make-events.js moves the `targetWith` members out of the
    normal groups into the entry's `targetWith` (they fight in the target's own team) and passes `layout`; gen_story_maps.py
    (`apply_layout`) refuses a layout of another room or a point not reachable from the start, and without a layout every map is
    byte-identical to before. Applied: Xaldin V (start on the bridge, target + 6 Armored Knights in one team: JP 704130, Xaldin
    III), Lexaeus V/VI/IX (JP 706720, Lexaeus II), Marluxia XII (footage: target above the start, the second Spook in its team below).
  - *Target ids from the footage.* The target card shows «Lux» at the quest level, which is the row's lux curve: Gargoyle Knight
    10015, Fat Bandit 10002, Cerberus 10112, Behemoth 11023 (1023 has the same lux at Lv 225: not excluded) pinned in the records.
  - *Dry result.* 10 generated maps, validate_maps 0 errors; 2,609 of 3,570 quests served (unchanged).
- **User decisions 1, 3, 6 (10 November 2026).**
  - *Marluxia XII run row (decision 1).* The original footage and khuxwiki show both Wandering Spooks of Organization XIII No. 11
    Marluxia XII as Speed; our 160110233 is Power. The run's own row 161210233 (Speed) exists only in the donated table: it is an
    event enemy row (private event_enemies.json, added in place; the full private builder rerun would drop Task 2 rows) and the
    record pins it for the target and the second Spook (`targets[0].id`, `wikiEnemyIds`). No stand-in (160310233 not used).
  - *The Keyblade War world (decision 3).* The donor stage rows of The Ultimate Test (740911/916/921/926) say worldId 13 with
    thumbId 100 (= KG_0000_01_00), and the donor world table names world 13 «KG» (our `roomWorlds` numbers KG 15): the 19 maps are
    `worldExceptions` entries, the evidence noted per key. The 18 other quests are now held `rewardRowsMissing` (reward 1905913:
    only the 740926 record carries its drop rows).
  - *Parts 1-4 maps from the JP dedup stubs (decision 6, I-254).* The map audit's 42 stub files (39 parts: Time Trial EV-0450
    rounds 1-9, Boss Time Attack EV-0478, KH Pop Quiz answer map 720520 part 2, EV-0763 740260/740262, Brainteaser 740878; 3 STG
    headers: 740280/740282 <- 740281, 735820 <- 735810) go through `partSources`: the part `stg` (source part null) is the STG
    header itself (`import_event_stages.py`, test 740280). The record builders read the same table (private
    `tmp\events\maps\dedup_stubs.json`), so the 68 quests carry their enemies, target and drops. 735820: five headers of the same
    event fit and differ only in field [7] (a running counter): the first is used, `reconstructed: true`, basis `stgCandidate`.
  - *Room DB_0000_01_00.* Its base1 tiles 013/026/039/052 (last column, rows 1-4: a band transparent in every other column and in
    DB_0000_00_00) were dropped as dedup stubs: `make_jp_rooms.py` `DEDUP_TILES` rebuilds them from a transparent 256x256 tile (the
    45-byte placeholder of every transparent tile), listed in the room report (`rebuilt_tiles`). 134 new files in the static
    `rooms_gen` pack: **the next resource version must be a FULL build**.
  - *Labels (make-events.js `mapRestoreLabels`).* From the import report: an exact stub copy -> `mapPartShared` (original data);
    a nearest candidate -> `partSourceLabels[basis]` (`stgCandidate` -> `mapHeaderRebuilt`), else `mapPartRebuilt`; a map on a room
    of `rebuiltRooms` (DB_0000_01_00) -> `roomTilesRebuilt`. All declared in the Notice.
  - *Dry result* (`tmp\t5r`). Import 1,854 of 1,854 maps (111 with a part or header from its source, 29 reconstructed); 10
    generated maps (Marluxia XII now on 161210233; validate_maps 0 errors); 2,714 of 3,570 quests served (2,609 before, none lost).
    Parts 1-4 record files: 2,217 (live 2,210 + EV-0929 6 + EV-0723/+6 of Part 5) -> 2,320: +98 (68 stub maps, 30 room quests)
    and 5 EV-0576 listings of the same DB maps; Org XIII 2018-19
    170 -> 171 (its room quest), The Keyblade War 0 -> 1. 137 new files in `stage_gen\files\stage`, all 9,078 old files
    byte-identical (md5). validate_maps: 52 of 59 new maps clean; 7 DB_0000_01_00 maps keep the «exit not walkable» errors of
    their original JP files (9 of 51 served original maps on the same DB rooms have them too).
- **User decisions 2 and 7, Keyblade War drops (10 November 2026).**
  - *Lexaeus IX (decision 2).* Target 11023 (HP 875,000 at Lv 225) proven on the footage: the Behemoth survives 836,558 shown
    damage and falls at 890,632, so 1023 (437,500) is excluded. The pin was already 11023; the record now carries this evidence.
  - *Same-series layout twins (decision 7).* EV-1287 Defeat Dragon Maleficent 1-10/10 and EV-1288 Defeat Ramuh 1-8/10 (Sept 2020)
    lost their maps (STG header absent). Each uses the map of another run of the same series (742530 May 2020; 743750 / 743754
    Nov 2020: same room, the target alone, map level 1, every difficulty on one map) with this run's own enemy row (2009T01561 /
    2009T01564 of the donated master, private event enemy rows with their attacks 1561051-1561056, 1561017, 1564060-1564061).
    Record `map.layoutTwin {fromKey, swaps, why}` -> make-events.js lists the own key with `fromKey`, `enemySwaps`, `layoutTwin`
    -> `import_event_stages.py` copies the twin under the own key with the enemy id replaced (STG [6] too) and reports
    `layoutTwin: true`; served only then. Label `seriesLayoutTwin` (layout reconstructed, enemy row original). Ramuh 9-10/10 held
    (twin of another series).
  - *The Keyblade War drops.* The Union quests and those whose fight part was absent at build time had no drop rows: the Org XIII
    builder now reads the drops from the map the import serves (own parts + the dedup-stub source part): reward 1905913 on all 18.
  - *Dry result.* 2,750 of 3,570 quests served (2,714 before, none lost): challenge_2020 538 -> 556 (+18), The Keyblade War
    1 -> 19; import 1,862 of 1,862 (8 layout twins); 16 new files in `stage_gen\files\stage`, every old file byte-identical;
    validate_maps 0 errors on the 8 twins and the 19 KW maps.
- **User decisions 4 and 5, part 1 (10 November 2026).**
  - *Same-run evidence for non-target rows.* A generated-map quest of the 2016-17 runs gets `wikiEnemyIds[name]` only when the
    same run's surviving original maps (own JP maps or JP twins of the same stages) use exactly one row for that name as a
    non-target (private builder, evidence in `wikiEnemyIdsWhy`); 8 quests pinned (Marluxia II, IV, V, VI, VII, IX, X; Xaldin VI
    Invisible only). Targets keep the 1xxxx band rule or a footage pin.
  - *Xigbar XIII (decision 5).* The JP replay of this stage (711050, Waterfront Park, warp portals, Black Copter Fleet) is used under
    the quest's own key with the WW target: the footage target card reads «Armored Archer LV 250, 298 Lux», the lux curve of 10024
    at Lv 250 (24: 2, 15024: 0). `map.layoutTwin.label` names the Notice label (`jpReplayLayoutTwin`, make-events.js); drops are
    the twin map's reward rows (62252, donor reward table).
  - *Dry result.* 2,758 of 3,570 quests served (2,750 before, none lost): Org XIII 2016-17 186 -> 194 (7 Marluxia generated
    maps, Xigbar XIII). validate_maps: the 7 generated maps 0 errors; 702930 keeps the «exit to part 0» errors of its JP map 711050.
  - *Not done yet.* Multi-room generated maps (wiki «x3/x4/x5» rooms and named areas, groups per room, chests), Xigbar III own
    maze, Xigbar IX on 711040 (Dark Plant row unproven); 34 quests still `enemyAmbiguous`.
  - *Footage verification (user 10-11, dry).* The private footage check (original footage of the Marluxia and Larxene runs) pins the
    target rows of the generated Marluxia quests (the run rows 16MM10233, MM = quest number, imported from the donated table) and
    serves Larxene II, III, VIII, X (XIII pinned to 11023). Non-target names never hit on footage keep their same-run row with the
    label `enemiesInferred`. The donated «little HP» run rows 2016120001 / 2016120033 / 2016121021 have HP 10, which the footage
    contradicts: their HP is the smallest value compatible with the footage at the measured level (Gigas Shadow 9,583 at Lv 100,
    Neoshadow 5,130 at Lv 150; Shadow only has an upper bound, so it takes the Neoshadow ratio), scaled over the levels as
    k x curveAt(base row) (make-enemy-oltre.js); every quest that fights them has the label `hpFromFootage`. Generator rule:
    a target pinned to the id of an enemy objective counts among that objective's members (the JP twins Larxene I / IV place
    «Defeat 5 ... little HP» as 4 run rows + the run-row target), so `genMapOf` places one member fewer. Vexen's 170420xxx rows are
    not this run's rows and are not used. Dry: 2,762 of 3,570 served (+4, none lost); validate_maps 21 generated maps 0 errors.
  - *Larxene XI (user 10-11, dry).* I-256 closed: the footage measures a normal Gigas Shadow at 200,000 HP at Lv 100 and
    184,000 at Lv 180, our 1021 curve exactly (the donated 70,000 is the 2018 variant 1801101021). HP gauge rule: one gauge = 20,000
    HP; the bar shows the top gauge, and the extra gauges are chips beside the level badge, at most 4 drawn and the rest as «+N».
    Larxene XI 502280 (Lv 180) = 12 normal Gigas 1021 + 2 little-HP decoys and the target 2016121021 (the objective «Defeat 3
    Gigas Shadows that have little HP» counts the target). Dry: 2,763 of 3,570 served (+1, none lost); validate_maps 22 generated
    maps 0 errors.
- **Multi-area generated maps (11 November 2026, dry).** Plan step «multi-room generator for event entries».
  - *Structure from khuxwiki.* The pages of 14 generated-map quests list the map as several areas: «Corridor of Darkness x5»
    (Xigbar II, IV, VI, VIII, X, XII), «x4» (Xigbar III), «x3» (Lexaeus I, IV, VII, X), «Corridor of Darkness B + A» with
    «A (Top)», «A (Bottom)», «A (3)» (Larxene IX), «Frozen Forest + Entrance» (Vexen IV), «Frozen Forest C / B / A + Entrance»
    (Vexen XI), with the groups and chests of each area. «xN» is N parts of the same room: Lexaeus XIII (same run, khuxwiki
    «x3») is JP 706830, three parts of DG_0200_27_00 with one enemy each; Larxene XII (khuxwiki (1)-(3)) is JP 69720, three parts
    of DG_0100_02_00. Rooms of the khuxwiki pictures: «Frozen Forest (3)» = BC_0012_02_00 (Vexen III, V, X, XII JP maps),
    «Frozen Forest» = BC_0012_00_00 (Vexen I, IV thumbs), so «(2)» = BC_0012_01_00 (the third variant, by elimination);
    Entrance = BC_0011_00_00 (Vexen XIII JP map); Larxene IX starts in its thumb room DG_0100_01_00 (B), A = DG_0100_02_00.
  - *Record and generator.* The private Org XIII builder (block 11h) writes `genAreas {areas: [{label, room, groups, chests,
    layout}], backExits, source, why}`; make-events.js `genAreasOf` turns it into `entry.areas` (ids by the one-room rule, per-name
    counts checked against the page, one target group whose other members fight in the target's team; label `wikiAreas`, Notice
    text in event_config.json); gen_story_maps.py `build_event_areas` writes one MAP part per area, chained by forward exits
    (the way back only between different rooms, as the originals 69670 / 300510 / 720430; none on a repeated room, as 706830 /
    69720), exit field 4 and the route left as the original multi-part maps. Layout points come from original maps of the same
    rooms: start, doors and arrivals as the files (doors at the room edge snapped to the walkable area, 25-57 units), team spots of
    non-boss teams of those maps spread over the area, the target team on a boss team spot. An exit closer than 200 to an enemy is
    moved (706830 has its portal on the enemy's spot; validate_maps rejects an enemy within 96 of an exit). Not rebuilt: Xigbar's
    warp portals inside an area (JP 711020 / 711040 have them as exits to the same part, WW positions unknown), the «hidden» flag of
    Vexen XI's Darkballs, the Wandering Spook hit countdown.
  - *Dry result.* All 14 quests stay held: 13 `enemyAmbiguous` (non-target names with several rows and no same-run evidence) and
    Lexaeus X `enemyMissing` (Ringmaster has no non-event row). Their maps were built only for the review page, with provisional
    rows (14 maps, 2-5 parts, validate_maps 0 errors, 0 warnings). Served list unchanged: 22 generated maps byte-identical,
    2,763 of 3,570 quests served.
  - *Served on footage rows (11 November 2026, dry, user approval 10-11).* The private footage check of the 14 quests (HP gauge
    chips, Lux per hit, kill / survive sums, target cards) gives their rows (private builder block 11i): a measured name takes its
    confirmed row; a name never fought, or whose base and 30xxx rows the footage cannot separate, takes the base row (every measured
    non-target of these runs is the base row) and is listed in the record's `enemiesInferred` (label `enemiesInferred`, per quest
    in the Notices). Every non-target name of the 14 is pinned, none is left to the 8xxxx band rule. Special cases: Xigbar VIII's
    Shadow is 20001 (3 gauges, 1 Lux, survives ~35k at Lv 200); Lexaeus VII's «CAUTION» Shadow fits none of our Shadow rows but
    the donated row 285 «Shadow» (Lux 10, 61,639 HP at Lv 175: 4 gauges, 3-4 Lux per hit), whose id is an Armored Knight in our
    master: it is imported as a private event row under a **new id 2140000285** (range 2,140,000,000 + donor id, reserved for
    donated rows rebuilt under a new id: above every id of our master, the donated and the JP tables, below 2^31), stats, Lux,
    attacks and countdown as donated, displayId 1 (the Shadow look; the donated displayId 285 draws the Armored Knight here); label
    `enemyRowRebuilt` (Notice text in event_config.json). The data has no separate «caution» field: the donated row carries a
    countdown attack (validUrgency 1), kept as is; whether the client shows CAUTION is checked on the bench (Task 6). Lexaeus X:
    Ringmaster 97 (8 gauges, Power, 50,675 -> 4 Lux; 10097 contradicted) and the target Wandering Spook 160410233 (card «LV 250,
    298 Lux» with the Power icon: the target-band curve with Power; 10233 is Magic; 160410233 / 160710233 / 161010233 /
    161310233 are identical rows).
  - *make-events.js fix (Lexaeus X).* `genMapOf` looks names up without the event rows (an event row never answers a name lookup),
    so a name whose only rows are event rows (Ringmaster 97 / 10097 / 1609197...) was reported «enemies not in the master» although
    the row exists. Now such a name is held as `enemyAmbiguous` with the line «event rows only, an explicit id is needed: ...» until
    the record pins it, and a target whose 1xxxx band holds only event rows no longer falls back silently to another row of the
    name (Lexaeus X had taken 160110233, the Marluxia I run row with another curve). Test: test-make-events.js
    `wiki_room_enemy_missing_held`.
  - *Dry result.* 14 more quests served: **2,777 of 3,570** (Org XIII 2016-17 199 -> 213, none lost); 36 generated maps
    (22 one-room unchanged byte for byte, 14 multi-area), validate_maps 0 errors (maps_x and rooms_gen; the 2 known «long route»
    warnings 4003337, 4003344). Review page private `tmp\events\p5d6\maps_review\index.html` (the real maps with their rows).
- **Task 4 closing review (11 November 2026, dry).** Private check `tmp\events\p5d7
eview_t4.py` over the 486 Part 5 quests
  (433 served, 36 on generated maps): every generated map uses master ids only (no placeholder), every served label has its
  Notice text, every layout twin / rebuilt part / shifted level carries its label, `wikiRoom` / `wikiAreas` / `enemiesInferred` /
  `hpFromFootage` / `enemyRowRebuilt` present exactly where the record calls for them, the gen report matches the generated
  entries one to one (exact room, no unknown enemy, enemy counts). Found and fixed: 9 generated-map targets came from the 1xxxx
  band rule without a pin: now pinned on the footage target cards (Xemnas I 10071, IX 10057; Vexen VII 10035, XI 10019; Xigbar
  II 10126, VIII 10126, X 10138; Lexaeus IV 10144, VII 10108; Lux read where the card shows it, else the attribute icon); Xaldin
  V's 6 Armored Knights had 80017 from the 8xxxx band rule with no footage: now the base row 17 (same strength at Lv 125) with
  `enemiesInferred`; the silent target fallback above. After the fixes the check reports nothing; served count unchanged.

## Cards of the Org XIII events and The Keyblade War (Events Part 5, Task 5, 11 November 2026)

Staging only; the served `event_img` folder is unchanged until the user approves the cards and Task 6 serves the quests.
- **Banners.** `make_event_banners.py --fetch --all-rows` on the Part 5 entries of the dry index (`tmp\t5r`) downloaded 47 notice
  and row banners privately into `reference\event_banners_ww`; every other own image of the 35 notices (avatar previews, the
  Revival member pictures, the second notices' images) was fetched too as evidence for the review (98 files in all).
- **Cards.** 33 new cards, none missing:
  - 2018-04..2020 and the Keyblade War Pt. 3 (18 cards): the banner of the original evStage row (donor `bannerKey`);
  - 2016-11..2017-12 (15 cards, the data hole: no donor row): the first own banner of the event's notice («13th of Each Month XIII
    Event, Number N, <member> is Here!», «DAILY XIII EVENT» for the XIII Revival). Each one was checked: it names the member and
    the run.
- **Second notices get no card** (tool fix, test in `test_make_event_banners.py`). `card_ids` and `wanted` now skip an entry with
  `scheduleLineOf`, as make-events.js and the Event Catalog already did. Before, EV-0648, EV-0678 and EV-0913 would have had
  cards made from their notices: two «XIII Falling Price Deal» shop banners and «The Keyblade War Part 1». The served EV-0929
  card «Part 1 & 2» covers the Part 1 dates.
- **imgVersion stays 9.** The whole dry index rebuilt with `--all-rows` gives 638 cards. The 605 cards already served are
  byte-identical, so no served picture changes. 20095 (EV-1530, undated) is not remade by the Part 4 extras file; its live card
  stays as it is.
- **EV-1103.** The record has two original rows. Row 201232 is the Jafar «Big Bonus Challenge» («Defeat Jafar 1/7..7/7» and a
  Bonus Quest, not built: the second-phase forms «Jafar (Cobra)» / «Jafar (Genie)» have no enemy id; tracked in I-257, not
  I-248, which is the 5th-anniversary «Genie Jafar» row 202665). Row 201231 is «Challenge Organization XIII Pt.2 - No.I ~ No.VI -»,
  built, card 22663. The Events tab lists only 22663. The Event Catalog draws the entry's own id, which is the Jafar banner. Four
  Part 4 entries already behave this way (EV-0478, EV-1032, EV-1086, EV-1249).
- **User decisions (10 November 2026).** The 33 cards are approved. EV-1103 and the four Part 4 entries keep the ORIGINAL
  first-row card in the Event Catalog even though that row is not playable yet (event-pages.js unchanged): the goal is to make
  every part playable (I-257), and the testers wait until the events are complete. EV-0913 keeps one card (the EV-0929 «Part 1 &
  2» card).
- **Card cross-check (Task 6 step A).** `tmp\events\p5t6\cardcheck.py` (private): all 33 staged cards equal a fresh build; each
  banner belongs to one of its entry's notices, notice date = start, member / run name in the notice title or the row's quests.
  Two flags, both checked and harmless: EV-0941 (notice 58489 carries its 2021 «Updated» date) and EV-1273 (umbrella notice
  69374 «JP 5th Anniversary Events and Campaign!»; the row banner itself reads «CHALLENGE ORGANIZATION XIII»).
- Review page (private): `tmp\events\orgxiii\cards.html`, grouped by year.

## Org XIII events served on the bench (Events Part 5, Task 6, 11 November 2026)

Local bench only (nothing published; the public play package is decided with the user later).
- **Master regen** (HANDOFF command, `KHUX_EVENT_ENEMIES=1`, `KHUX_EVENT_GEN_REPORT=tmp\events\p5d7\gen\event_stages\gen_report.json`;
  dry anchors and `server/event_ids.json` copied from `tmp\t5r` first, both supersets of the live files): 439 entries, **2,777 of
  3,570 quests served** (live before: 2,210), 36 generated maps listed. `events.json` byte-identical to the dry run. Tables changed:
  only stage, evStage, reward, enemy, enemyAttack (md5); no served stage or evStage id moved, none lost. The event row 2140000285
  (Lexaeus VII CAUTION Shadow) and its attacks 285020 / 285021 are in the master. 106 tables valid on the server.
- **Cards.** `make_event_banners.py --all-rows --extra tmp\events\t5p4\extra_part4_staging.json`: 638 cards, the 605 served ones
  unchanged, the 33 new ones byte-identical to the approved staging; `make_special_banners.py --section event`: 608 kept copies
  (76 new files, 0 changed, catalogue banner unchanged). imgVersion stays 9.
- **Resources 111** (full build, 2,015 s; 5.18 GiB in 41 parts): `gen_story_maps.py` in the build wrote the 36 event maps; its
  report and the 113 map files are byte-identical to `tmp\events\p5d7\gen`. A second regen with the build's report gives the same
  master (only the `enemy_display_orig.json` cache gained 170 missing keys, no row changed). Installed with `update-resources.ps1`
  (660 s), master revision **295** in the four session scripts.
- **Saves** (from `maxpower`, `tmp\events\p5t6\mksaves.js`: story quests above LIMIT removed, Shop rotation `gacha.rot` set so the
  Shop week holds the date): `org17` (LIMIT 540, week 2017-01-12..18: Xemnas XIII Event), `org18` (LIMIT 780, rot k 3, week
  2018-08-09..15: Axel NEW XIII), `org20` (LIMIT 940, rot k 1, week 2020-09-10..16: Challenge Organization XIII). The rotation
  week is counted from the real week: remake the saves in a later week.
- **Smoke (no battle), screenshots `D:\Progetto_Restauro_KH_UX\screenshots\t6p_*.png`.** org17: Events tab shows the «Xemnas is
  Here!» card; quest list (Xemnas I, target Possessors LV 50, 102 Lux), keyblade and friend screens, the generated map 4003348
  (DG_0100_02_00) loads with its TARGET marker, Give Up back to the list. Event Catalog: new cards in the Launch year (Marluxia,
  Larxene, Xemnas, Xigbar...), entry page and quest table open. org18: «CHALLENGE AXEL!!» card, Axel LV 500 boss card. org20:
  «Japanese ver. 5th Anniversary CHALLENGE ORGANIZATION XIII» card, Larxene 1/12 list. No crash.
- **Seen, to check:** (1) on org20 the Time Missions SP card (22459, Part 4, unchanged file, served 200) is drawn as the black
  heart placeholder in the Events tab; (2) the Xemnas I quest thumbnail shows a Daybreak Town fountain while its generated map is
  DG_0100_02_00 (thumbnail = donor thumbId).
- **Battle checks: the user's** (list in HANDOFF): Lexaeus VII CAUTION, the 14 multi-area quests, Larxene little-HP decoys,
  Marluxia run-row targets, the hpFromFootage rows.

### Battle checks on the bench (11 November 2026, master rev 295 / resources 111 + -Quick map rebuilds)

Played by hand on the bench (field and battle speed at max, maxpower deck). Two generator bugs found and fixed:
- **Guarded exits moved away** (commit bf964fb): `build_event_areas` moved an exit EXIT_KEEP (200) units from the enemy that
  stands on it in the original map, so Lexaeus IV could be crossed without fighting. The original exit is now kept when an
  enemy guards it (a doubt is logged), and `validate_maps.py` reports an enemy within TRIG of an exit as a warning («la
  sorveglia»), not an error. Benched: Lexaeus IV and VII, both guards fought, target in area 3.
- **Target battle not starting on contact** (commit cb09da1): generated event maps gave the target team a 120 x 80 arena polygon
  (arena field of the team record in the map file); the battle only started inside it, so a target that walked out of it never triggered. Original maps mostly
  use a zero polygon (JP 4.3.1: 3,379 zero vs 2,187 non-zero boss strips) and start the battle on contact. Event maps now write a
  zero polygon unless the layout gives one; Special maps keep theirs. Benched: Larxene IX target battle starts on contact.

Results:
| Check | Result |
|---|---|
| Lexaeus IV / VII (3 areas) | transitions, guards fought, target in area 3 |
| Lexaeus VII Shadow 2140000285 | Shadow look, Lv 175, 4 gauges as footage; CAUTION not seen (the team kills it in one turn; CAUTION needs HP < 20,000) |
| Larxene XI | normal Gigas Shadow Lv 180 «4 chips +5» (= 184,000 HP as footage), little-HP decoy one bar, all 3 objectives |
| Larxene IX (3 areas) | transitions, Wizard 2 gauges, target on contact (after cb09da1) |
| Xigbar II (5 areas, one room) | every transition, target Gummi Hammer in area 5 on contact |
| Vexen IV (2 areas, back exit) | Entrance back exit returns to Frozen Forest, forward again, target Defender on contact |
| Vexen XI (4 areas, back exits) | C -> B -> A -> Entrance, target Wayward Wardrobe on contact; in C the way to the exit (4363, 1266; original 4401, 1266) goes below the fallen log |
| Vexen XII (hpFromFootage) | little-HP Neoshadow 2016120033 at Lv 300 shows one bar, no chip (10,861 HP); the map holds 4 of them with the target, so «Defeat Neoshadow with little HP x 4» can be met |
| Marluxia II / IV / VI targets | run rows 16MM10233: Magic Lv 30 82 Lux, Power Lv 50 102 Lux, Speed Lv 70 119 Lux (rows give 82.6 / 102.7 / 119.6) |
| Wandering Spook look | user: a grey cloak in the wait animation; 21 downscaled pieces came from the grey recolour 5069, replaced by own purple frames (I-258) |
| First clear / replay | Larxene IX first clear +20 Jewels, replay +0; a run with no objective met pays nothing (Xigbar II) |

Bench notes: walk with a held drag (`Swipe` 3-5 s) toward the arrows, single taps move a few steps; the real target has the red
TARGET label (enemy id 10000 + base), same-name normal enemies wander too; in Larxene IX area 3 the back exit lies under the
target arrow. Time objectives were not judged (the hand-driven bench is far slower than a player).
Still to check: CAUTION with a weaker deck, Marluxia targets (attribute icon, Lux per hit), the hpFromFootage gauges of
Vexen III, Larxene I/IV/VIII and the Daily XIII quests.

### Battle checks of 14 November 2026 (master rev 317 / resources 119)

After the exact enemy graphics (13-11), the original quest music (13-11) and the status ailment table (I-273), on save `org20lx`
(= `org20` with EV-0097 kept):
- Larxene I (EV-0097, JP twin map, hpFromFootage Shadows Lv 25): field, battles, target, «Complete within 5 battles» x2 paid
  (Huey, 20 Jewels: the record lists the objective twice, as the wiki), drops; no crash.
- Challenge Organization XIII, No. XII Larxene 1/12 (Lv 500): exact atk1_o / atkSp / wait / dead; recorded with an empty Keyblade
  (`tmp\p5bench\lx.mp4`): counter slash and lightning special drawn complete. The white squares of her defeat are the
  original 21x24 white bitmap (pixel-identical to Xigbar 1607 dead, exact-twin): part of the Org XIII dead animation (user 14-11).
- Time Missions SP card 22459 now drawn (the black heart of 11-11 is gone).
Not judged: the hpFromFootage gauges of Larxene IV/VIII, Vexen III, Daily XIII (a max deck kills them in one hit; the
mechanism is the one benched on Vexen XII and Larxene XI).

## Part 5 summary (Org XIII events and The Keyblade War, 14 November 2026)

- Served: 32 Org XIII events / 451 of 504 quests (monthly XIII Events 2016-17 rebuilt from khuxwiki + JP 13-stage tables: 213/242,
  177 on the JP map of the same quest, 36 on reconstructed maps, 14 multi-area; NEW XIII 2018-19, SP Challenge, Final Challenge:
  183/198; Challenge Organization XIII 2020: 30/38), The Keyblade War part 3 per Union 25/26. All events: 349 / 2,843 of 3,570.
- Held: enemyAmbiguous 19, enemyMissing 2, mapUnusable 32 (reasons in the Event Catalog).
- Notice «Events», section «Org XIII events» (counts from events.json, groups in `event_config.json` `orgxiiiCensus`);
  its enemy-graphics paragraphs follow the exact import (the Lexaeus tint, Ribbitoad dot, Demon Tide frame, Leviathan glints,
  Metal Giant sparks claims removed; I-250 enemies back).
- Lessons: a map generator change needs a bench walk (guarded exits, zero arena polygon); a renamed/reused donor row needs its
  own id range (2140000000 + donor id); never rerun `build_event_enemies.py` (add rows with `add_run_row.py`).

## Boosters: client behaviour (Events Part 6, Task 1, 14 November 2026)

Study of the 4.3.1 client (private notes, nothing of the client in the repo) and a bench test with three hand-made test rows of
the `emblem` table, served for one session only (the test rows and the temporary server change were not committed). **The client
applies the Booster bonus by itself: the server only serves the `emblem` rows and the owned ids in `emblemIds`.**

- **Row.** 16 fields, all required (a missing one drops the row). `category` 1 = keyblade Booster, 2 = Medal Booster.
  `endTime` uses the usual `YYYY-MM-DD HH:MM:SS` form. An owned id without its row, or a reward of type 34 without its row, is
  read without a check: every served id needs its row.
- **Medal Booster** (`category` 2). `source` 0 = every Medal, else one of the Medal's `source` codes (the Booster groups of the
  Medal table). `attribute` 0 = all, 3 / 4 / 5 = Power / Speed / Magic, 6 / 7 = Upright / Reversed. `upperParam` in hundredths
  of a percent (+25% = 2500). It raises the **special attack**: the Medal Details page shows the cyan plate «+N%» (sum of the
  matching Boosters). It does not change a normal attack.
- **Bracket names are icons (07-12-2026, user report: Judy & Nick +5% with no «Judy» Booster).** «Booster [Pinocchio] +5%» (1803006) is a Magic Booster: donor description «M SP Attack +5%», khuxwiki «Booster» page lists it under «Magic Boosters: increase the damage dealt by Magic Medals». The bracket is the character on the icon. All 205 Medal Boosters with `source` 0 have an attribute / Upright / Reversed description; every description naming a group has its code (test-make-emblems.js `live_master_generic_boosters_by_description`). Nothing changed in the data; the «Boosters» notice now says so.
- **Keyblade Booster** (`category` 1). `keybladeCategory` = the keyblade family (`keyblade.category`, Lady Luck 301), `slot1..5`
  the slots it covers, `attribute` 2 = all-attribute match, `upperParam` in ten-thousandths of the slot multiplier (+2.00 = 20000).
  It is added to the slot multiplier, shown on the Equipment screen, and raises every attack of that slot.
- **Boosters list** (Profile, «Boosters»): one cell per owned id (icon, name, description, NEW, «Expires N days» countdown from
  `endTime`). The client never removes an expired Booster nor its bonus: **the server expires them** by leaving their ids out of
  `emblemIds`. The client merges the lists it receives without duplicates: send each id once (copies of a Booster stack only as
  different ids, as in the original data).
- **Responses carrying `emblemIds`:** `PUT /emblem/list` (at login and when the list opens), stage clear, sphere update, present
  receive, mission receive, Moogle Shop buy, advertisement, PvP start.

Bench (save `boost0`, master revision 319, test rows: «P Booster +25%» Medal / Power, «Booster Upright +10%» Medal / Upright,
«Lady Luck Booster +2.00» keyblade / Lady Luck all-attribute match slots 1-5):

| Check | Result | Frame |
|---|---|---|
| Boosters list | 3 cells, NEW, «Expires 13 days»; icon a placeholder (the `Emblem_*` pictures are not in the WW resources: Task 6) | `t6s_dialog` |
| Power Upright Medal (SN+ Illustrated Cloud) | plate «+35%» (25 + 10: different Boosters add up) | `t6s_plate_p` |
| Speed Upright Medal (SN+ Illustrated Riku) | plate «+10%» | `t6s_plate_su` |
| Speed Reversed Medal (SP Xion) | no plate | `t6s_plate_s` |
| Lady Luck +60 slots | ×6.300 / 6.400 / 7.000 / 7.500 / 7.800 with, ×4.300 / 4.400 / 5.000 / 5.500 / 5.800 without (+2.00 each; Treasure Trove unchanged) | `t6s_kb_on`, `t6s_kb_off` |
| Same normal attack, slot 1, Training Grounds | 320,9xx with, 218,158 without (x1.47 = 6.3 / 4.3); second hit about 87 thousand in both | `t6s_dmg_on`, `t6s_dmg_off` |

Still to check in the build task: a special attack with a Medal Booster (damage), the type 34 reward in an objective and on a
board cell, whether reopening the list drops a Booster expired meanwhile, and the «7★» Boosters (no rarity field: held).

## Boosters (Events Part 6, Tasks 2-7, 14 November 2026)

- **Records** (private builder `tmp\events\boosters\build_boosters.py`, user gate 14-11): 288 Boosters paid by served sources, 0 held:
  19 from event quests (EV-0556, EV-0624, EV-1217), 265 Event Board cells (2018-10, 2019-02, 2019-04, 2019-06, 2019-10,
  2019-12), 4 Raid Board cells (HD Vanitas (EX+) +5% x3, Final Form Sora +5%). Effects from the donor descriptions (label
  `boosterEffect`); expiry from the event's notice (260; always the end of the event's month) or the event's window (28, label
  `boosterExpiryWindow`); the span from the start of the event to that expiry is how long a Booster lasts from when it is obtained
  (8 to 32 days). Raid cells named only by the wiki take distinct donor copies, lowest id first (label `boosterIdByName`, user 14-11).
- **Group Boosters**: the served medal rows get the donor Booster-group codes after their series code (`make-emblems.js`, user
  14-11): 126 medal rows (Mickey 181101, Sora & Peter Pan 190201, Sora & Chip & Dale 190322, Sora & Stitch 190530, Graveyard 191001).
- **Server**: `make-emblems.js` (rows, `game_data/boosters.json`, group codes), `boosters.js` (owned, once per source, same id
  renews, expiry by leaving the id out, pending Boosters granted at login), type 34 paid from quests (`routes-events.js`), Event Boards
  (`event-boards.js`) and Raid Boards (`raid-boards.js`) through `grantSphereReward`.
- **Icons**: `originals.tsv` section 55 (24 JP 4.3.1, imageId 30 and 52 from a community archive copy, user 14-11).
- **Master 321 / resources 121**: changed only emblem, medal, stage (4 rows with a type-34 reward), evStage and the three sphere
  tables; 2,843 quests as before. Event Board sets handed out: 11 (were 6). EV-1217 «Get Yourself a Booster» is no longer held for its
  Boosters but for its map (`mapUnusable`, not imported); the 2019-02 set is not handed out (no entry of it served as a board event).

Bench (instance 0, saves `boostold` = org20lx with a pending Booster [Mickey] +25% and EV-0556 kept, `boostexp` = the same, played
past the expiry):

| Check | Result | Frame |
|---|---|---|
| Login with a Booster recorded before Part 6 | granted once, log line; list shows its icon and «Expires 13 days» | `t6p_dialog` |
| Group Booster on a Mickey medal (SN++ - KH II King Mickey) | plate «+25%» | `t6p_plate_mickey` |
| Same on another medal (SN+ - Illustrated Cloud) | no plate | `t6p_plate_other` |
| EV-0556 1/10 objective 1 (type 34) | the Treasure Trove Booster icon in the objectives popup | `t6p_05` |
| Real clock past the expiry (`-RealNow 2026-11-29`) | «No current boosters.» | `t6p_expired` |

Played by Claude on the bench (user 14-11, saves `boostold` with EV-0624 kept, `boostbd` = + EV-0973 kept and 20,000 test Event
Coins in the 2019-12 set, `boostrd` = + WW-E38970-1 kept and 50,000 test Raid Coins; test balances only on these bench saves):

| Check | Result | Frame |
|---|---|---|
| EV-0624 5/15, objective 1 «Defeat the target enemy within 1 turn» (Mickey Booster icon on the objective) | cleared: `Booster [Mickey] +5%` (1811009) granted once, key `{stageId 4001669, objective 1}` | `t6b_15` |
| Same quest replayed, all objectives again | no grant | log |
| Boosters list after the clear (same session) | two Mickey Boosters; the new one shows «13 days» at once (session-span endTime) | `t6b_dialog2` |
| 2019-12 «Starlight Booster» Event Board, cell 1 (100 coins) | popup «Unlocked Starlight Booster +0.10!» with its original icon; granted once, key `{board 4000053, cell 18}`, 32 days | `t6b_30` |
| Starlight +60 slot 1 after it | x4.300 (x4.200 before: +0.10) | `t6b_38` |
| Gear Golem board «Booster [HD Vanitas (EX+)] 4/16/18», Unlock All | three copies granted (1804001-1804003, keys cells 16-18), 16 days | log |
| SP Xion (Speed Reversed) | plate «+15%» (3 x 5%); Upright medals no plate | `t6b_plate_rev3` |
| Boosters list with six | every icon shown, the community-archive icon 30 included | `t6b_dialog3` |

Noted: the 2019-12 Event Board cards have no picture (blank cards; board art of that set not served, a separate issue). The EV-0556
1/10 objectives (all together, 5 chests in 5 rooms) were not completed by bench automation; the special-attack damage with a Medal
Booster was not measured (automated taps did not trigger a special attack): the client study and the plates cover it.

## Part 6 summary (15 November 2026)

- 274 Boosters paid by served sources: 4 event quests (EV-0556, EV-0624 x3), 267 Event Board cells (completion rewards included),
  3 Raid Board cells (HD Vanitas (EX+) +5%). The private records hold 320: also the 15 Boosters of EV-1217 (held for its map,
  `mapUnusable`) and 30 P/S/M +3% of quests held for other reasons; they are paid when their quests are served.
- 15-11 fix: `build_boosters.py` scoped only cell rewards, so the two **completion** Boosters of 2019-02 ([Sora & Peter Pan] +18%
  1902117 and +34% 1902133) were unbuilt and the whole set stayed held (`boardsLater`, 5 served events without boards). Now board
  completions are in scope, and every event quest record is read (a held quest no longer drops its Boosters from the records).
  Master 323 (only emblem, evStage, sphere, sphereArray, sphereMasu changed; 2,843 quests as before): 12 sets handed out,
  0 boards skipped; cards 4000007 / 4000008 = JP 2300181 / 2300182 (resources 124).
- Expiry under the Story calendar (user question 15-11): a Booster from a board or event reached later (kept event, older set)
  lasts its full span from when it is obtained (`boosters.js` until = now + spanDays, real clock), so it still works; each
  source pays once ever.
- Notice: «Events» section «Boosters» (counts from boosters.json + master sphereMasu + served `boosterRewards`), Event coins
  paragraph without the «later update»; raid notice no longer lists the Final Form Sora Boosters among the JP-only rewards left
  off; Event Catalog `boardsLater` text neutral.

## Part 7 summary (avatar boards, 16 November 2026)

- **Served** (master revision 331, resources 130): 461 avatar boards from the private records (297 entries): 343 on sale for
  Jewels (outfit 227, gem 56, skill 46, medal 11, Jewel Booster 3), 118 free (Avatar Coin 34, Avatar Coin Booster 76, level 8).
  Windows on the story calendar; a week board counts down to the end of the story week (not original, user 15-11). Bought =
  kept for good. 29 boards held (24 Enhancement Set+ sets 3-6, 5 Draw Ticket: no dated notice); Medal Fusion Set 1 unmapped
  (no WW source). Start-Up Boost Board permanent, 100 Jewels (khuxwiki: on sale for good from 2.3.1, date unknown).
- **Skills:** 6 skills imported from the donor (1265-1270) keep an empty description (no text in any source).
- **Cards:** section 56 (445): 225 WW, 139 JP 4.3.1, 34 khuxwiki Avatar Coin cards, 4 Bad Guy Breaker; 42 cropped from
  screenshots (corners cleaned, light sharpening); 8 Skill Enhancement runs keep the plain card. KEPT twin cards = section 57.
- **Avatar Board Catalog** (Special tab, gold banner evStage 22929): boards left the Event Catalog (user 15-11); own keep,
  one entry, independent of the event keep; Bought / Not bought, node PROGRESS, board cards in rows and pages.
- **KEPT twins** (453, 5500000+n, `event_ids.json avatarTwins`): KEPT BOARD tab, no countdown, purchase and progress shared
  with the original; delivered with «Unlocked an Avatar Board!» on re-entering Avatar Boards (user 15-11); after an unkeep a
  bought board stays as its twin until the next login.
- **Notice (Task 7):** «Events» (11/16) sections «Avatar boards» and «Avatar Board Catalog» (`routes-info-album.js
  avatarNoticeFacts` / `avatarBoardLines`, counts from `avatar_boards.json` and `avatar_img/cards.json`); the Gem Boards
  sentence points to them; the Booster sources count the Avatar Board cells (79) apart from the raid cells; the BOARD entries
  are no longer counted as events in the «events in the data» figure (439). Player text no longer says «restored»: raid
  pages and notices «Not built yet», Special Catalog «Not built» (quests left out for good), Spirit deal page reworded.
  Only a server restart is needed (no regen, no resources).
- **Not benched:** a bought board in its own later week after an unkeep (needs a week change; covered by tests).

## Part 10a summary (events of 2016-11..2018-03, 22 November 2026)

Design `docs/superpowers/specs/2026-11-22-events-part10-design.md`, plan `docs/superpowers/plans/2026-11-22-events-part10a-records.md`, I-294.

- **Data hole, smaller than assumed.** The donated WW master keeps the stage rows of almost every quest of the period (calendar-ordered id
  blocks, one per khuxwiki run); only the evStage rows (dates: the notices) and the WW-only map files (50xxxx, 700xxx) are lost.
- **Private input and builder.** `tmp\events\part10\hole_input.py` (census fixes, census id -> donor stage block, windows; checked by
  `check_hole_input.py`) and `build_hole.py` (the data-hole path of the Part 5 Org XIII builder: pilot census/extract/build with `--twins`,
  JP maps by own key or by content via `jpmatch.py`, level-shifted twins (user rule 10-11), I-251, WW enemy check with `WW_SAME` and
  `mapEnemySwaps`, donor 2021 medal ids mapped to ours by name/rarity/attribute, boosted copies by bonus) -> `tmp\events
ecords\hole_2016_18.json`.
  Double run identical. EV-0152 «Coliseum Challenge for Gems» pages pinned in the pilot `build.py` (P4_PAGE_PIN, «(March 2017)» pages).
- **Server.** `make-events.js`: `map.source 'generateLater'` = held «map to generate (Events Part 10b)», never listed for generation;
  a reward medal of the same id whose name differs only by «Ver.» is that medal (KH Sora A = KH Sora Ver. A). `event_config.json`:
  `serve.censusIds` + 11 CELEB / SPEC / COLLAB quest events, `mapEnemySwaps` 715070 (Gummi Hammer -> Morning Star). `raid_config.json`
  `boostedMedals`: Maleficent B 6★ +1,000 STR (copy 1300918, donor 123256). Enemies: 12 donor rows added to the private event enemy file.
- **Served.** 153 of the 569 quests of the period (master revision 355, resources 143): the JP-map events (Maleficent, Tag Team,
  Coliseum One-on-One, KH 3D, maze, FFRK, Time Attack, Boss Time Attack, Consecutive Battle, Flower Snuggly, 6M, Evade!).
  Held: 401 «map to generate» (Part 10b), 11 WW enemy check (one enemy more / other), 4 level shifts refused by the import check
  (EV-0310 Advanced 3/4, EV-0398 x3). EV-0178 (30 «Colossal Creatures» quests, no donor rows) is wiki-only (Part 10b).
- **Notice.** «Events» section «Events of 2016-2018».
- **Cards** (user 22-11: every playable event must have its original card). The 67 playable events of the period had none:
  `make_event_banners.py --fetch` on their ids fetched the banner of each event's own notice (70 files, private
  `reference\event_banners_ww`), then the cards were built and checked one by one (the dates printed on each banner match the
  event). One wrong pick: the World of Final Fantasy notice 24589 opens with a 1340x924 game advert; its 640x140 «Special Avatar
  Event» banner (3rd image) is given by `--extra` (private `private\events\event_card_extra.json` {"23018": ...}). No other card
  came from an image of the wrong shape. The 52 entries still without a card are Avatar / Gem Boards (no quests; own catalogue).
  Every event with quests now has a card. imgVersion 10, master revision 356.

## Part 10b summary (generated maps, drops and Event Boards of 2016-2018, 22 November 2026)

Plan `docs/superpowers/plans/2026-11-22-events-part10b-generated-maps.md`, ledger `.superpowers/sdd/2026-11-22-events-part10b-generated-maps/progress.md`, I-295.
- **Generated maps.** The private builder (`tmp/events/part10/build_hole.py`, steps 3b-3d) turns the 401 quests held in 10a into
  generated-map quests with the Part 8 page method (`tmp/events/hsc/gen_areas.py`): areas in khuxwiki page order, one group per
  enemy row with its LV, the target row last, rooms by name. Enemy rows only from evidence: the row the JP 4.3.1 event maps of
  2016-11..2018-03 place for the name in at least 90 % of at least 10 placements, else the HSC base row; targets: the 1xxxx row placed
  as target in at least 90 % of the JP maps' target placements. khuxwiki typo «RoomTarget enemy» read as room + target row.
  Result: 334 quests generated (64 without a khuxwiki page, 2 rooms without a code, 1 target row unread stay held); make-events.js:
  37 enemyAmbiguous, 14 page/area count mismatches, 10 «Collect all materials», 2 Large Fireworks missing; **292 served**.
- **Drops.** Only where the event's notice names a drop (EV-0094 Christmas Sora; EV-0095 / EV-0123 the medal of the day): normal
  enemies the 5★ at 500, the target the 6★ at 500, «random» days split; odds of the KH 3D rows 69300-69304 (EV-0134). Record field
  `genDrops {byName, target, rows}`, reward rows 2316000+, label `dropsCalibrated` (make-events.js, test gen_drops_calibrated);
  make-game-tables.js counts the reward ids of `event_gen_maps.json` as make-events rows. Goofy A / KH Sora A / Donald A have no
  5★/6★ here: no drop on their days.
- **Event Boards.** 12 sets / 41 donor boards mapped to the coin events by notice evidence (`tmp/events/part10/hole_boards.json`,
  appended as sets «hole-*» by `add_hole_boards.py`); a data-hole record in a board set is a board event (eventType 1, test
  board_entry_data_hole). 8 sets handed out; EV-0074 / EV-0090 / EV-0121 / EV-0242 noCoinSource (coins were drops, or no quest).
  Board card pictures are blank (no boardArt yet).
- **Large Fireworks (user 22-11).** Donor rows 26 / 10026 (and Festive Fireworks target 10025) added to the private event enemy file; model 26 complete in JP 4.3.1, rendered and approved by the user (`recon/tools/event_enemy_families.json` family 26), built in enemy_gen (336 models), resources 145: EV-0108 Beginner / Intermediate and EV-0310 Beginner Round 3/4 served (bench p10f: four Large Fireworks Lv 50 on the generated map).
- **Served.** Period 725 of 905 quests (was 430), revision 359, resources 145. Bench p10e: HD Aqua Beginner on its generated map, 30
  Event Coins, HD Aqua Set 1 board.

## Part 8 summary (High Score Challenges, 16 November 2026)

- **Served** (master revision 340, resources 138): **67 High Score Challenges** of 2016-2021 (all 71 records built, 67 with a
  map; all events 417, 2,914 of 3,636 quests). Client behaviour in «High Score Challenge: client behaviour» above; routes in
  `server/routes-hsc.js` (stage clear `highScoreReward[]`, Rankings, `/ranking/reward/check` only on `type` 5, the result popup
  opens on Home by itself after `/mypage rankingHighScore` 1), thresholds in `server/ranked-rewards.js` (pure).
- **Maps:** 27 lost maps generated from the khuxwiki pages (`wikiRoom` + `wikiAreas` + `hscBaseRows`): per-group levels, the 14
  three-path pages built branched (start area with one exit per path, layout of the JP three-path maps 300370/300390/300400),
  rooms Rocky Crag / Mine: Section 9 / Ballroom found in `reference/world_schema/areas.json`; per-member enemy rows (EV-0067
  Pumpkin Soldier by attribute, EV-0874 Ribbitoad 11588); 6 JP twin maps (`hscJpTwin`), level shifts (`levelShifted`),
  EV-0050 on JP story map 60422. Enemies: Chipper Chef 1513 and 129/172/248 approved on their renders (16-11).
- **Thresholds (user 16-11):** the original leaderboard borders, from the online evidence (private `tmp/events/hsc/online_scores`,
  230 rows for 63 events: Border Rank screens in videos, community posts), else the era pattern; brackets above rank 1,000
  lowered to the rank-1,000 border (rank 1 = that score), `originalScore` kept and shown («Original:» on the Details page); no
  threshold below half the lowest point milestone; the cap is at least the top milestone (#3, #47, #51). The ceiling model and
  the bench «reference deck» samples were dropped (the user: runs cannot be played in full on the bench). Point milestones
  unchanged. Private table `tmp/events/hsc/THRESHOLDS.md` approved by the user.
- **Score bonus medals:** the SCORE badge art imported from JP (§60); the served evStage closes the HSC rows not listed now so
  the client's bonus marks follow the listed HSC; Supernova forms count as their 7★ root (served `groupId`, 142 families, as
  the 2021 master); battle multiplier checked by the user (+26% medal: 36,291 -> 45,051 on the same hit).
- **Notice:** «Events» section «High Score Challenges» (`eventHscLines`). JP logo «SCORE BONUS MEDAL» kept (user choice).
- **Open:** PvP Rankings unreachable (known PvP crash); Coliseum «Tier Rewards» `GET /colosseum/reward/list` unhandled
  («200 ERROR :125», separate issue); new-game crash after naming reported by a tester (not reproduced
  server-side, waiting for a log); `test-special-server` fails also before this part («VIP fissata senza VIP»).

## Event Board card pictures (14 November 2026)

User 14-11: the Event Board cards were the plain lilac frame since Part 3 (no `img/sphere_incentive/<id>.png` for the event board
ids; Roboloid has none of them; the worldwide resources we hold do not carry them). Search (private `tmp\events\boards\wiki_cards`,
`wiki_shots`): the khuxwiki card pictures («Preview - …», 41 files) and the screenshots of the worldwide boards («Event Board - … KHUX»,
70 files), downloaded with the user's go, matched against the 3,244 JP 4.3.1 cards on the opaque pixels.

- 83 boards (69 served): 79 JP 4.3.1 originals (34 identical to the wiki card, 37 the same picture with the JP glow, checked one by
  one at full size, 8 found from the board screenshot), 2 khuxwiki cards (Cherub Male / Female: no JP card), 2 cut from the
  screenshot (Bad Guy Breaker Booster: the JP card has another drawing; Event Board 1 of October 2019: no JP card), label `boardArt`.
- Cherub Male / Female (31-12-2026, I-566): the khuxwiki pictures were 187 x 335 and 188 x 327 and the game stretched them to the square
  card. Now cut from the original board screenshots («screenshot» in `boardArt`, `recon/tools/event_board_screens.py`); `--check` of the
  same tool stops the resource build when a private Event Board card is not 306 x 306.
- The worldwide December 2019 boards show the emblem-only cards (JP 2300227-2300245: the 16 keyblades, then P/S/M); the wiki card
  pictures of those boards are the versions with the Cid / Huey-Dewey-Louie medals (other runs): the screenshot rules.
- `event_config.json` `boardArt` (donor board id -> jp / loc), `event-boards.js` art, `make-events.js` writes
  `game_data/event_board_art.tsv`, imported by `build-resources.ps1` like the raid board cards.

## Avatar boards served (Events Part 7, Task 6, 15 November 2026)

Master revision 329, resources 128 (`build-resources.ps1 -Append`, 408 records: the 402 avatar board cards and the 6 Moogle Shop
tab / Traits row pictures of 905c5caf).

- **Regen.** make-game-tables (imports the 6 donor skills as 1265-1270), the private records rebuilt
  (`tmp\events\avatar_boards\build_avatar_boards.py`: 296 entries, 907 board windows), make-game-tables again with
  `KHUX_AVATAR_BOARDS`: **460 boards served** (342 on sale, 118 handed out, 8 of them the level boards), 0 held by the build,
  0 cells unmatched. The records hold 29 boards back (24 Enhancement Set+ sets 3-6: no notice dates the monthly sets after
  May 2019; 5 Draw Ticket boards: no notice dates them) and 2 unmapped (Medal Fusion Set 1: no source; Start-Up Boost Board:
  no dated source). Event Catalog: 264 BOARD entries (703 entries in all), `event_ids.json` +264 `rows`, +87 `avatarBoards`
  (append-only).
- **Skill texts.** The 6 imported skills keep an empty description: khuxwiki has no text for any of them (its only skill
  list, the «Medal» page, lacks these six names). To be declared in the notice.
- **Card pictures** (`recon/tools/originals.tsv` section 56, 402 lines; never drawn): 225 worldwide cards of the same board
  id (image archive, copied to `--loc` `img/sphere_incentive_av/`), 139 JP 4.3.1 cards with the same picture as the khuxwiki
  card of that board or run (Skill Enhancement runs by date section, Enhancement Set+, medal boards, Monstropolis, Jewel
  Boosters, the Avatar Coin Booster boards = the cards of the December 2019 Event Boards), 34 Avatar Coin Boards with the
  khuxwiki card (the JP card carries a Japanese date banner), 4 Bad Guy Breaker Booster boards with the card cut in Part 6.
  41 of the 50 got a gold-background card later (user 15-11): the khuxwiki Power / Magic Gem (Premium) pictures (2017 and 2018
  versions) and the Moon Gem Board, resized to 306x306 (`img\sphere_incentive_av`, review `screenshots\av_cards_gold_added.png`);
  then the 13 Speed Gem Premium boards and the Sun Gem Board, cut from the top-left corner of khuxwiki's board-layout screenshots
  (`Avatar Board - Speed Gem KHUX` for 2017, `... Speed Gem 2 KHUX` for 2018, `... Sun Gem Board KHUX`; review
  `screenshots\av_cards_cropped.png`).
  Prime - Halloween Sora is cut from the clean card in the purchase popup of a player video of 12 October 2018 (the list view
  draws «Offer ends» and the price over the card, the popup does not).
  8 boards keep the plain card: the 8 Skill Enhancement runs
  (2020-02-21, 2020-04-20, 2020-10-12, 2020-11-02): khuxwiki has no section for them and none of its board screenshots carries
  their skills. Review sheets: `screenshots\av_cards_found_1.png`, `av_cards_found_2.png`, `av_cards_missing.png`.

Bench (saves `avb19` = events2 with 30,000 test Jewels, story week of 18 April 2019; `avb20` = hol20g with 100 Jewels, week
of 17 December 2020; both bench only):

| Check | Result | Screenshots |
|---|---|---|
| Outfit / skill / gem boards on sale listed with price and countdown | «Offer ends in 13 hours», 2000 / 3500 / 2500 Jewels | t6_av1, t6_av3 |
| «Offer ends in» vs Moogle Shop countdown | same: 13 hours (Shop rows «13 hours left»); a month later 4 days on both | t6_ms_traits, t6_m6, t6_m5 |
| Buy (Skill Enhancement Board A) | popup «Spend 2000 Jewels», «Purchased Avatar Board!», Jewels 30,000 → 28,000 on screen at once | t6_buy1-3 |
| Open, unlock a skill cell | «You got a Skill Medal!» (Attack Boost VIII Max, skill level 20 = maxLv) | t6_open1, t6_node1-2 |
| Gem Board (Enhancement Set+ 1: Magic Gems) | bought (28,000 → 24,500), Unlock All, «Unlocked Magic Gem!» | t6_gem5-7 |
| Level boards (285-300) | announced at login («Unlocked an Avatar Board!» Pastry Cook ... Chip Snuggly) | t6_home2, t6_pop6 |
| `-RealNow` a month later | bought boards still listed; ended boards gone (KH II Cloud / Tifa, the 1 May 2019 Set+ runs; count 154 → 151); the chained Set+ 2 stays hidden behind Set+ 1 | t6_m6-9, t6_scan_names2 |
| Avatar Coin Booster Board (M Booster, Dec. 2020) | 200 Avatar Coins, «Unlocked M Booster +30%!», completion 6★ Chip | t6_d3, t6_b1-5 |
| Refused purchase (100 Jewels, 1500 board) | the client refuses by itself («You don't have enough Jewels. Would you like to buy some?»), no request, no «200 ERROR :73» | t6_r1 |
| Kept BOARD entry (Nov. 2020 Avatar Coin / Booster boards) | Event Catalog FIND «Treasure», «Keep in Events» → «Kept: its boards are in Avatar Boards»; 21 boards announced on the home, count 172 → 193 | t6_k6-12, t6_kpop3 |
| Event Catalog load (165 KB) | page drawn 2.7-3.8 s after the tap | t6_cl1-6 |
| Moogle Shop JP art (905c5caf) | Traits rows gold and blue drawn with rounded corners and a small gap under the frame; tabs JP art, on and off; no crash | t6_ms_traits, t6_ms_items |

## Avatar Board Catalog (Events Part 7, Task 5b)

User decision 15-11: avatar boards are not playable events, so they leave the Event Catalog.
- **Event Catalog:** events only (no BOARD entry, no undated board list). Its intro links to the Avatar Board Catalog. On the real data it is 111 KB packed (was 165 KB).
- **Avatar Board Catalog** (`event-pages.js boardCatalogPage`, `GET /web/avatar/catalog`): every entry with avatar boards (the 264 BOARD entries plus EV-0741, an event that also sold boards), with the Task 5 status lines, «Unlocks after the previous board», «On sale this week» from `listState`, the prices of each window and the undated held boards at the end. TYPE filter by board group. Details: `GET /web/avatar/board/<evStageId>`. 84 KB packed on the real data.
- **Entry points:** its own banner in the Special tab, right after the Special Catalog banner (user 15-11). The block under the intro of the Special Catalog page and the line at the top of the Event Catalog were removed (user 23-11): the banner is the only way in.
  - The banner is an evStage made by make-events.js (`avatarCatalog`): eventCategory 1, eventType 0, the Training Grounds 970000 as the Special / Event / Raid Catalog banners, Details `/web/avatar/catalog`. Its id is the `event_ids.json` `rows` number of `@avatarBoardCatalog` (append-only). `events.json` `avatarCatalog`; routes-events.js `withAvatarCatalog` puts it in the Special tab list; it is neither a home plate nor counted in the Special Progress.
  - Its picture (user 15-11): our own banner in the gold catalogue family, in GOLD (`make_special_banners.py avatar_option`: gold rays, the Avatar Coin of the game UI behind the avatars of three original board cards, the family title, subtitle, TRAINING sticker and frame). `recon/tools/make_avatar_catalog_banner.py` writes it to `game_data/event_img/<id>.png` after the regen (id = `evStageBase` + `event_ids.json` rows `@avatarBoardCatalog`); `--montage` gives `screenshots\avb_catalog_banner_gold.png` (the four catalogue banners).
- **BACK:** the catalogue rows carry its origin (`?from=catalog&cat=special|event`), so BACK returns to the catalogue with its own BACK bar; an event page links to its Avatar Board page with `?from=event`.
- **Package save:** `make-package-save.js` clears `avatarBoards.kept` too.
- **Own keep:** `player.avatarBoards.kept` (routes-events.js `keepBoard` / `unkeepBoard`, POST `/web/avatar/keep/<id>` and `/web/avatar/unkeep`). One entry at a time, independent of `player.events.kept`. `avatarKept()` and the sphere body cache key read it. An older save whose `events.kept` holds a BOARD entry is read as the board keep and moved at login (`migrateKept`); one that kept an event with served boards (EV-0741) keeps the event and gets the same key as board keep (once: `player.avatarBoards` marks the save as migrated). An entry whose boards are all held is «Not built yet», never keepable.
- **Bench fixes:** the keep messages say «Leave and re-enter Avatar Boards»; a kept entry's boards join `avatarBoardsSent` silently (`avatar-boards.js markKept`), so the next check pops no «Unlocked an Avatar Board!».

## Avatar Board Catalog cards and filters (Events Part 7, Task 5c, 15 November 2026)

User 15-11: the rows showed «No card in the original» because a BOARD entry has no event card.
- **Cards:** `recon/tools/make_avatar_card_web.py` copies the board cards the client shows in Avatar Boards (`img/sphere_incentive/<id>.png`) into `server/game_data/avatar_img/<sphereBoardId>.png` (git-ignored).
  - It reads the section 56 rows of `originals.tsv` with the reader of `import_originals.py`, so the sources and the resolution are the same as in the resources build.
  - It only resizes, to at most 160 px. It takes only the boards of `avatar_boards.json` and writes `cards.json` {version, ids}.
  - It is re-runnable: run it again after the loc cards change (corner cleaning). Stale cards are removed and the version changes with the pictures. The server reads `cards.json` at request time: no restart, no master regen, no resources build.
  - Real data: 445 cards (~44 KB each). The 8 Skill Enhancement runs have the plain card and show a neutral box.
- **Route:** `GET /web/avatar/img/v<version>/<sphereBoardId>.png` (`server.js respondAvatarCard`). Only numeric ids are accepted, other names and paths give 404. It sends `Cache-Control: public, max-age=3600`, as the other image routes do.
- **Board table:** the Avatar Boards table has the class `ab` (card | Board | Dates | Price | Status). Board and Dates wrap; Price stays on one line. Page budget test: 120 KB packed (`board_catalog_size_budget`).
- **Catalogue row:** up to 3 served boards' cards side by side at the row height (70 px), «+N» for the others. An entry with no served board shows a «No card» box, never «in the original».
  - The card ids, the «+N» number and the row marks are packed apart (`catalog-pages.js packCatalog` `fields.c` / `cm` / `a`), so the rows still share their templates.
  - `kxImgs` loads every card of a shown row (`data-src`, `loading="lazy"`). The page is about 104-110 KB packed on the real data (was 84 KB).
- **Board page:** each board line has its card (64 px) before the name, price and status. A held board or a plain card shows the neutral box. A BOARD entry has no event banner; an event that also sold boards keeps its card, with the «No card» fallback.
- **Filters:**
  - SHOW «Bought» / «Not bought» (`avatar-boards.js owned`). A board on sale counts once it is in `avatarBoardsBought`. A free board (type 1) counts once it is in `avatarBoardsSent` or has a node unlocked.
    - Bought = at least one board of the entry owned. Not bought = at least one served board not owned yet, so a partly bought entry is under both. The rule is in the sheet's help text.
  - The state options stay, because each one selects board entries: In Avatar Boards now, Can be kept now, Kept, Later in the Story, Not built yet. None was dropped.
  - PROGRESS is counted on the nodes (`avatar-boards.js progress`): Completed (every served board complete, crown on the row), In progress (a node unlocked), Not started.
  - FIND «Board, character or outfit name», matching the entry name, the board group and the board names. No event wording is left in the panel.

## Start-Up Boost Board, catalogue banner and keep delivery (Events Part 7, Task 6b, 15 November 2026)

Master revision **330**, resources **129** (incremental on 128: 43 records = the 42 new cards of section 56 and the
Start-Up Boost Board card). Regen: the r328 HANDOFF line (`KHUX_WORLDTOUR=0`) plus `KHUX_AVATAR_BOARDS`.
- **Start-Up Boost Board** (donor 2510000, user ruling 15-11): khuxwiki «permanently available from version 2.3.1»; the date of
  2.3.1 is in none of our sources, so the entry `startUpBoost/medal` is listed in every story week (window 2016-04-07, the first
  Shop story week, to 2021-06-29, end of service), 100 Jewels, label `permanentFromWiki` with its `reconstructedWhy`. 19 nodes at
  0 Avatar Coins: 8 x «Increase Keyblade cost capacity by 5» (rewardSelect 22, value 5) and 11 x 6★ Cid 10 (medal 90078),
  completion 6★ Cid 10. The builder checks these counts and stops if the donor row differs. Served id 5000453; card = khuxwiki
  «Preview - Start-Up Boost Board» (the original file is already 306x306). «Medal Fusion Set 1» (2500001) stays unmapped.
- **Builder fix:** `build_avatar_boards.py` read our served `sphere` rows as standard boards; after a regen with
  `KHUX_AVATAR_BOARDS` the served avatar boards (5000000-5999999, level 2100119-2100126) are in it and 25 entries vanished
  (avatarCoin runs 2020-21 and level 285-300). Those ids are now left out of that read: 297 entries (296 + Start-Up), 29 held,
  1 unmapped, the other 296 entries byte-identical to Task 6.
- **No weekly countdown** (`avatar-boards.js servedRow`): a type-2 row gets the end of the story week only when one of its
  windows is in the story week. A permanent board (`index.permanent`) and a board listed only through the kept catalogue entry
  keep the row's far end (2099-12-31): the client then draws the card **with no «Offer ends» plate at all** (bench: Start-Up
  Boost Board, Sun / Moon Gem Board, Prime - Halloween Sora), next to week boards that say «Offer ends in 10 hours».
- **Kept boards reach the client** (`markKept` / `check`): the client asks `GET /user/sphere` only at login, so a board kept
  mid-session was never delivered (Task 5b had marked it as sent). The kept boards now wait in `player.avatarBoardsKeptPending`:
  the home check (boardTypes 1-11) skips them, the Avatar Boards list check (boardTypes [1,2,6,8,10,11], sent on entering the
  list) delivers them, on sale or not; a login list delivers them too. The client shows one «Unlocked an Avatar Board!» per
  delivered board, in the list (not on the home).
- **Avatar Board Catalog banner**: evStage **22929** (`@avatarBoardCatalog` 2929; the Start-Up entry took 2928 first),
  picture `game_data/event_img/22929.png` from `make_avatar_catalog_banner.py`.

| Check | Result | Screenshots (D:\Progetto_Restauro_KH_UX\screenshots) |
|---|---|---|
| Special tab | gold «Avatar Board Catalog» banner right after the Special Catalog banner; both open the Training Grounds, no error | t6b_sp1, t6b_sp2, t6b_sp4 |
| Banner Details | opens the Avatar Board Catalog (266 entries, no BACK bar from the banner); entry page BACK returns to the list | t6b_cat1, t6b_det1, t6b_back1 |
| Event Catalog | 415 events, no BOARD entry; link to the Avatar Board Catalog | t6b_evc1 |
| Login migration (avb20) | `events.kept` EV-1331 moved to `avatarBoards.kept` at login (log «moved to the Avatar Board Catalog keep») | — |
| Keep a past entry | «Kept! Leave and re-enter Avatar Boards to see it.»; no popup on the home | t6b_keep1, t6b_keep2, t6b_home6 |
| Re-enter Avatar Boards | kept boards delivered with one popup each (Prime - Halloween Sora; Power / Speed / Magic Gem Oct. 2017), listed at the original price (8000, 5000) with no countdown | t6b_av12, t6b_pop1-4, t6b_halloween, t6b_kept_vs_week |
| Event keep vs board keep | event keep EV-1095 leaves the board keep EV-0591; board keep EV-0311 leaves the event keep | t6b_evkeep, t6b_keep3 |
| Cards | Start-Up, Sun Gem, Moon Gem (gold), Prime - Halloween Sora, Power / Magic Gem gold (2017), Speed Gem (cropped) | t6b_startup1, t6b_kept_vs_week, t6b_pop1-3 |
| Start-Up Boost Board | listed with no countdown, 100 Jewels, bought (100 -> 0), «Keyblade cost capacity increased by 5!», Unlock All 19/19, completion «You got a Cost Medal!» (Cid 10); Equipment Cost 80/461 -> 80/501 (+40) | t6b_cost1, t6b_buy1, t6b_buy2, t6b_open1, t6b_node1, t6b_all1, t6b_equip0, t6b_equip1 |

## KEPT twin boards (Events Part 7, Task 6c, 15 November 2026)

User design 15-11: a board listed in Avatar Boards **only because of the Avatar Board Catalog keep** shows its own card with a
«KEPT BOARD» tab and no countdown; its progress is the original's, so nothing can be earned twice.
- **Twin rows** (`avatar-boards.js buildAvatarBoards`): every served board except the 8 level boards (never listed through the
  keep) gets a twin with its own `sphere` / `sphereArray` / `sphereMasu` rows, same layout and rewards: sphereBoardId = arryId =
  masuId = **5500000 + n**, `event_ids.json avatarTwins {"<donorId>": n}` (append-only; a new twin takes the number of its
  original, so twin = original + 500000; a taken number gives the next free one). The originals are now capped at 5499999. The
  index keeps the twin in `index[original].twin` (twins are not index keys: the Event Catalog joins by donor id). A chained twin
  opens after the twin of the board before it. Regen log: «+461 boards (...) and 453 KEPT twins».
- **Which one is listed** (per player, per call; `listState` / `listedIds`): 'week' (a window in the story week) = the ORIGINAL
  with the week countdown; listed only through the keep ('kept') = the TWIN, far end (no «Offer ends» plate), price of the kept
  window; both = the original only; bought, outside its weeks, not kept = the original (far end, no tab); bought, outside its
  weeks and kept = the twin ('kept', no longer 'bought'). Original and twin are never listed together. Hand-out (type 1) boards
  follow the same rule.
- **Shared state**: buy / update / complete / owned / progress resolve a twin to its original. A purchase through the twin is
  stored on the original (`avatarBoardsBought`), charged once at the kept window's price; progress lives in
  `avatarSphere[original]` (the twin's own userSphereBoardId is `avatarSphere[original].twinId`, so the client never sees two
  entries with one id); the rewards are paid from the original's `sphereMasu` row (one Booster / skill key per cell), each node
  and the completion once across the pair. A buy or unlock is accepted on either id while the pair is listed (the client may
  still hold the other one until the close check). `GET /user/sphere` answers the twin with the original's progress under the
  twin id (`server.js sphereState` -> `sphereOf`); the Lux level path never opens a twin as a standard board.
- **Delivery and close (ruling, Task 6b decision kept):** the brief said «a kept twin is marked sent silently»; the 6b user
  decision (15-11) supersedes it: `markKept` puts the TWIN ids in `avatarBoardsKeptPending` and the Avatar Boards list check
  announces them with one «Unlocked an Avatar Board!» each. When the keep turns a held original into its twin, the list close
  check (checkTypes 3) closes the original; an unkeep closes the twin and never an original still in its week.
- **Cards**: `recon/tools/make_avatar_kept_cards.py` (re-runnable: run it again whenever a section 56 card changes) draws the
  section 56 card with `make_special_banners.avatar_kept_tab` (KEPT_STYLES 'avatar': band y 14..44 brown / amber (150,78,18) ->
  (70,30,6), catalogue frame gold lines, catalogue-title gold «KEPT BOARD» on a brown outline, font 19; the banner tabs are
  pixel-identical after the `_tab` geometry options) into the private `raid_loc\img\sphere_incentive_kept\<twinId>.png`, and
  `--write-tsv` makes **originals.tsv section 57** again (445 loc rows). The 8 Skill Enhancement Boards without an original card
  keep the plain card on both. Review sheet: `screenshots\av_kept_twins.png` (12 boards, original | twin).
- **Serve** (controller, after the card cleaning): master regen first (the r328 HANDOFF line plus `KHUX_AVATAR_BOARDS`,
  revision +1: it writes `event_ids.json avatarTwins`), then `python -I recon/tools/make_avatar_kept_cards.py --write-tsv` on the
  cleaned cards (it takes the twin ids from `avatarTwins` only and stops with an error before the regen), `build-resources.ps1
  -Append`, update-resources, relogin. Bench: still to do (see the Task 6c report).
- **Fix round 1:** unkeeping a bought board gives its original back silently (marked sent by the check, no «Unlocked an Avatar
  Board!» for a board the player owns); a hand-out board delivered as its twin counts as owned (catalogue filter); the twin
  rows are left out of the Booster-cell count of the Events notice.

### KEPT twin boards served and benched (master revision 331, resources 130, 16 November 2026)

Regen: the r328 line plus `KHUX_AVATAR_BOARDS` («+461 boards (type 2: 343, type 1: 118) and 453 KEPT twins»), `event_ids.json
avatarTwins` 453 (n = the avatarBoards number). Twin cards made again from the cleaned section 56 cards (445). `build-resources.ps1
-Append` -> resources **130**: 487 records, 68 MB (445 twin cards + the 42 cleaned loc cards), 1804 s (first cached run: the
raid-model stamp and the btf_fix states were made, `import_jp_coco` 457 s, `resource_pack` 321 s, `import_originals` 270 s,
`btf_fix` 245 s). Bench save `avb20` with 20000 test Jewels (pre-6c copy `tmp\t6c_saves\avb20.pre6c.json`).

| Check | Result | Screenshots (D:\Progetto_Restauro_KH_UX\screenshots) |
|---|---|---|
| Kept entry EV-0311 at login | Power / Speed / Magic Gem (Oct. 2017) listed as KEPT BOARD cards, 2000 Jewels, no «Offer ends» plate; this week's Festive Robe / Gold «Offer ends in 8 hours»; no popup on the home | t6c_av1, t6c_av2, t6c_av6 |
| Buy through a twin | KEPT Power Gem: «Spend 2000 Jewels», 20000 -> 18000 once; save: bought 5000094 (the original id) | t6c_buy1, t6c_buy2 |
| Unlock on the twin | «Unlocked Power Gem!»; save: `avatarSphere[5000094].unlock [19]`, no twin key | t6c_open1, t6c_node1 |
| Unkeep, re-enter | Speed / Magic twins gone (176 -> 174); the bought Power Gem stays as its twin, 1/19, until the next login | t6c_unk2 |
| Login after the unkeep | the Power Gem back as itself, no popup (174) | t6c_home3, t6c_av8 |
| Re-keep | one «Unlocked an Avatar Board!» per twin with the KEPT card; Power Gem twin 1/19 (progress kept), Jewels unchanged | t6c_rk1, t6c_rk4, t6c_rk5 |
| NEW flag | the client marks every newly added id «NEW» (the twins after a keep); it keeps the flag per id | t6c_rk4, t6c_moon |
| Cleaned cards | Gem 2017 / 2018, Sun, Moon, Prime - Halloween Sora twins: no coloured corners | t6c_sun2, t6c_moon, t6c_hs1, t6c_g18b |
| Avatar Board Catalog | board cards in the rows; Filters Bought + In progress = 2 entries (Gem Boards Oct. 2017, Avatar Coin Booster Boards); entry page table Board / Dates / Price / Status, Power Gem «Bought» | t6c_cat1, t6c_f2, t6c_f3, t6c_page2 |
| Crash | none (no tombstone, game alive to the end) | t6c_end |

**Bug found and fixed on the bench (6c5bfa05):** after the unkeep the bought Power Gem vanished from Avatar Boards (173). The fix
round 1 «silent» path marked it sent on the server, but the client learns a board only from a check answer (a popup) or the
login list. Now a bought board stays listed as the twin the client holds until the next login list, which gives the original
back with no popup (re-benched: t6c_unk2, t6c_av8). Not benched: a bought board in its own later week (needs a week change; covered
by `twin_buy_once` / `twin_unkeep_bought_no_popup`).

## High Score Challenge: client behaviour (Events Part 8, Task 1, 16 November 2026)

Bench spike on one hand-built HSC row (evStage eventCategory 4, a cloned easy quest, ranking with 2 brackets, 2 score rewards),
resources 133, then two passes with stub server answers. Screenshots `t8s_*` (private).

- **Layouts.** A tap on an eventCategory 4 card loads `publish/AdventureTop2_HiScore_Button.json` without a check; WW served
  none of the High Score layouts, so the client crashed (SIGSEGV in the layout reader). The 9 JP 4.3.1 layouts of the event
  button, the bonus-medal deck panels and the battle score panels are imported (`recon/tools/jp_coco_layouts.txt`, resources
  133); their textures carry no Japanese text. The ranking layouts were already served.
- **Quest view.** «Current: Nth  Goal: Mth» bar (Current from `/stage/event highScoreRank`; Goal = the next bracket up, the
  lowest bracket when unranked) with a Rewards button (popup: the goal bracket and its `rankingReward`), the «High Score» bar
  (= `/stage/event stages[].score`: the server must send the HSC best there, not the best Lux), Rankings and Rewards buttons.
- **Ranking tables.** `ranking.startRank..endRank` is the range of `rankingReward` ids; `rankingReward.startRank/endRank` are
  ranks. Confirmed by the goal popup and the «Ranking Rewards» list.
- **Rankings screen** (`/ranking/highscore`, `/own`, `/border`, actions 135/136/179): root `{rankingDatas[], rankingStatus,
  rankingTermStart, rankingTermEnd, lastRank}`; each row is the full player record of the High Score parser (userData,
  userAvatar, rank, userMedals, userSkills, userKeyblade, petBaseSlotMedal, supportUserMedals, supportUserSkills, pet,
  emblemIds) ending with `lux` = **the score shown**. A Lux-ranking row fails the whole parse («200 ERROR :135»). «Ends in» =
  `rankingTermEnd`.
- **End-of-event result.** `/ranking/reward/check` `{lastRankingResults[{lastRankingId, lastRank, lastUnionRank, pvpClass}],
  rankingRewardIds[], openRankingIds[]}` opens the original «Congratulations! Score Ranking Results — Your Rank — bracket
  rewards» popup when the Rankings screen opens; it shows again on every answer that carries it (the server sends it once).
- **Point milestones.** `/stage/highscore/reward/list` `{getHighscore, getHighscoreRewardIds[]}` feeds the «High Score Rewards»
  list (evScoreReward rows; «Ends in» = evStage endTime). `/stage/clear highScoreReward[]` (evScoreReward ids) adds «N points
  scored! <reward>» rows to the Congratulations screen after Results: the original milestone delivery.
  `/stage/start startStageData.highScore` is the best score.
- **Deck.** «SCORE BONUS MEDAL» panel from the evMedalList rows whose `listId` = the stage's `scoreMedalListId`: `display` 1..3
  is the panel slot (two rows with the same slot overwrite each other), «+N%» = `rate` / 100 (2600 = +26%). An orange «Medals»
  button (list of the `display` 0 rows) appears when at least one row has `display` 0. Every row of the list counts. The
  «SCORE +N%» deck total (StartDeckHiScore_Deck_ver230, node `Panel_HS`) is drawn on `Hs_Total_Bonus_Panel.png`, which no WW copy
  holds: imported from JP 4.3.1 (originals.tsv §60, user report 16-11, video reference). The deck total and the battle multiplier
  read the played stage's own `scoreMedalListId`; a medal counts when its medalId or its groupId equals the row's `medalId` (5
  deck slots, the friend's medal, the pet base-slot medal). The bonus marks of the medal views, medal lists and «High Score» sort
  come instead from ONE evStage row of eventCategory 4 whose start..end holds now (the client reads a single list): the server serves
  every HSC row not listed now (story week, kept event) with its end in 2015, so the marks follow the listed HSC. The client takes
  the **first** open row (bench 22-11: kept 22952 won over 22998; the 16-11 reading «the higher id» came from a stale master). **I-287
  (user 22-11, option B):** with two or more HSC listed the served evStage gets a **phantom row 5999** (category 4, before every HSC
  row, below every evStage id, copy of the first listed row with `scoreMedalListId` 19999) and the served evMedalList a merged list
  19999 (every listed HSC's medals, the highest rate of a medal, `display` 0, ids 9999000+); the real rows keep their own lists, so
  the deck panel and the battle multiplier are unchanged. The phantom is not in the server's Events list, so no card shows. **The
  client downloads the master only when the global revision changes** (`respondMaster`): a login whose listed HSC set differs from
  the previous one raises the revision by one (`player.hscListRev`, signature `player.hscListSig`; ~40 MB master download), else a
  keep kept the client's old master (kept HSC closed, no phantom). Benched 22-11 on `kbfix` (22998 week + kept 22952): the Medal
  List «Score» sort marks +26/+23/+21/+19/+14% from both lists (`server/test-hsc-served-evstage.js` parts 3-4). The JP logo «SCORE BONUS MEDAL» stays (WW read
  «ASSIST MEDALS»; kept by the user's choice, 16-11).
  Supernova forms count as their 7★ root, as in the original master (2021 donor: SN / SN+ / SN++ and their copies carry
  groupId = the root; star and Prime 6★→7★ chains do not): our master keeps groupId 0 on them (it means «copy of» to 25 of our
  readers), so server.js serves the medal table with the root groupId on those rows (medal-boost.js `supernovaRoots`, 142
  families, `server/test-supernova-groups.js`), and the dot-material check of /user/medal/enhance uses the same groups.
- **Battle score.** Only in an eventCategory 4 stage. Each hit pays floor(damage / max HP × the enemy's `score` at its level)
  until that score is paid, plus a kill bonus; everything is multiplied by M = (10000 + the `rate` of the deck's bonus medals) /
  10000 and dropped as score prizes that the HUD counts when collected; `/stage/clear getPoint.score` carries the total. Each payment (after M) drops as stars: 1,000 or less only small stars (`cocostudio/publish/ScorePrize01.png`, prize table index 12), above 1,000 big ones first (`ScorePrize02.png`, index 13). The battle total counts every payment, the HUD only the collected stars: without `ScorePrize01.png` (in no WW copy, imported from JP 4.3.1, originals.tsv §61, I-275) payments of 1,000 or less showed no star and the HUD stayed 0 on low-score enemies, while the run total was right. The
  enemy `score` field is an original level curve like `lux`; the spike's cloned enemies really had score 1, so the HUD stayed 0
  and the run scored 4. HSC quests need their original enemies (donor curves, 163 of the 311 HSC enemies are not in our master
  yet); the bench needs a real HSC stage.

## High Score Challenge maps rebuilt (Events Part 8, user decisions 16 November 2026)

- **Why maps are lost.** The served HSC maps are JP-range ids (300xxx) that the JP 4.3.1 files kept. The 2016-17 worldwide runs
  used WW-only ids (590xxx) delivered per event; no file of them is in any copy we hold (JP 4.3.1, WW 2016 container, WW 4.4.0
  OBB, WW 2020 index, IPAs, JP 5.0.1, donated packs: searched by name and by content).
- **Rebuilt (private records, `map_recon.py` of the HSC builder):**
  - EV-0395 (300380, own JP map): parts 15, 16, 19-24 were dropped by the JP extraction; no exit leads into them and parts 0-29
    hold every enemy and chest the STG counts. Filled from the map's own spare empty parts 27 / 28 (`partSources`, basis
    `hscSparePart` -> label `mapPartSpare`).
  - EV-0140 (590140) <- JP-only HSC map 300270, EV-0247 (590230) <- 300260: `map.layoutTwin` with label `hscJpTwin`; same
    target, level and world.
  - EV-0300 (300150) <- 300250 with level shift +300 (card 300 -> 600) and EV-0395 (its own 300380, -700 to the page's 1300):
    `levelShiftMixed` in event_config.json lets `import_event_stages.py` shift a layout whose enemies have several levels (only the
    card level must equal `from`).
  - EV-0050 (590060) <- JP story map 60422 (Playing Cards 10169 alone in The Queen's Castle, the page's room), +10 to level 150.
- **Generated (rulings 16-11-2026):** the maps lost in every source are generated multi-area maps (`genAreas`, labels
  `wikiRoom` / `wikiAreas`) from the run's own khuxwiki page: areas in page order (the target's area last), one group per enemy
  row with its «LV n» (make-events.js `genAreasOf` passes a group's `level` to its members; gen_story_maps.py `build_event_areas`
  writes it), chests per area, rooms by name (area_names_master.json, the quest's world first, served rooms only). Enemy rows by
  name (`wikiEnemyIds`, label `hscBaseRows`): the row the JP HSC maps 300000-300499 place for that name (one row for at least 90 % of
  its placements), else its only row under 10000; the target its 1xxxx row.
- **Branched maps (16-11-2026).** 14 pages give one path per attribute (khuxwiki tabs). As the JP three-path HSC maps 300370 /
  300390 / 300400 (a start part whose exits lead to three chains that end in one target part), the record gets a start area with
  no enemies (DG_0100_02_00, as 300370's start), each path's areas in page order and the common target area last; an area's
  `next` lists the later areas its exits lead to. make-events.js `genAreasOf` checks and passes `next` (and holds a map whose target
  area is not the last); gen_story_maps.py `build_event_areas` writes one exit per `next` (the doors of a branch area at least
  HUB_GAP = 400 apart), field4 = parts left to the target + 1 over the shortest branch.
- **Rooms.** Rocky Crag (DW_0020_00_00), Mine: Section 9 (DW_0005_06_00) and Ballroom (BC_0004_00_00) come from
  reference/world_schema/areas.json (the room schema, khuxwiki area names matched to the room pictures); all three are served.
- **Result (dry run 16-11-2026):** 25 generated maps (validate_maps 0 errors); held EV-0067 (Jack O' Lantern / Pumpkin Soldier:
  several rows, no evidence), EV-0874 (Ribbitoad: event rows only).
- **Held:** EV-0395 until Chipper Chef (displayId 1513) has a model; EV-0247 needs the event enemy rows 199 / 240 (served
  models) in the master.

## Part 10c summary (special mechanics, Damage Contests, Booster Challenges of 2016-2018, 22 November 2026)

Plan `docs/superpowers/plans/2026-11-22-events-part10c-special-mechanics.md`. Period 2016-11..2018-03: **751 of 905** quests served
(725 after 10b). Resources 147, revision 360.

- **Booster Challenges** (EV-0319, 0332, 0350, 0369, 0392, 0411): Part 6 code unchanged; the private Booster builder matched a
  block's Boosters by donor stage id (it built only the first of a non-consecutive block). Quests whose Booster-paying objective is
  held (enemy missing / ambiguous) leave the event listed without Boosters; the Notices count only challenges that pay one.
- **Damage Contests** (EV-0238 / 0309 / 0352, «Test Your Might»): the client runs them as High Score runs (2019 donor evStage rows:
  eventCategory 4, eventType 3). Records come from the private HSC builder (type HSC, `hsc.damageContest`), donor stages
  703910 / 705710 / 707110 in id = date order; July / October use the December JP map 707110 (no other map survives, label
  hscJpTwin); thresholds calibrated (group B1, interpolated). Label `damageContest`. Not benched yet (the bench save's Story week
  is before July 2017).
- **«chance» rows** of the khuxwiki pages (Eggcognito / Shenaneggan random spawns) are never placed as fixed enemies (private
  builder, `genAreas.chanceLeftOut`): 26 generated maps of 10b changed.
- **WOFF EV-0121**: Beginner / Intermediate on generated maps (the 2017 footage agrees fight by fight), Advanced held (footage not
  countable at 480p). **EV-0423** 2nd Anniversary countdown: 7 generated maps from its pages (= the donor rows).
- **Raid summons** (WOFF Adventurer, Daily Challenge #13 Eggcognitos): no served raid row has the strength of January 2017, so no
  summon; quest label `raidSummonLater`; no spawn code.
- **Time windows inside the day** (`server/event-time-windows.js`, record / entry `timeWindows`, Pacific clock, both minutes
  inside, a window across midnight open on both sides): `open` lists the entry (and a kept copy) only inside it (Classic Donald,
  12:00-23:59 PT, reconstructed: label `openWindowsReconstructed`); `dropBoost` multiplies drop odds below 100% in
  `rollDropTypes` (Classic Goofy Bonus Time 12:00-13:59 / 20:00-21:59 PT, notice 23795, x2 assumed). Goofy's generated quests drop
  nothing yet, so the label is `bonusHoursLater`.
- «Collect all materials» (objective code 18) counts enemy material drops: generated maps with it stay held.
- Open: contest bench on a later save; WOFF Advanced; 41 ambiguous enemy names (`tmp/events/part10/gen_held.md`); Goofy medal
  drops; card endTime vs window end in daylight time (minor); M5 «Open all treasure chests» with 0 chests to bench.


### Skill objectives (bench 23-11-2026)

- Objective code 14 «Trigger the skill %s» (dataType 3, idType 6, id = skillId): the client fills in the skill name from the
  `%s` template; a record text with the bare id is printed as is, so `make-events.js` turns «Trigger the skill N» into the
  template (test `objective_text_skill_id`).
- The client clears it only for the exact skill id: «ATK B XIV Max & Poison» (1168) does not count for «Poison» (1104).
  The original rows use the same ids (7 rows on 1104, 44 on 1101 Attack Boost II), so this is original behaviour.
  The objective is reported in `clearMissionIds` of `/stage/clear`; the `14_0` condition stays 0 even when it is met.

### Stage row fields copied from the story reference row (bench 23-11-2026)

- Event and raid stage rows start from a story row of the world (`storyRefs`). Its `hideIcon` leaked: the reference rows of
  worlds 5 and 6 («A Job for Two Heroes», «A Frosty Monstrosity») hide their boss, so 1303 event quests and 793 raid quests
  showed the TARGET as «???». `make-events.js` now writes `hideIcon` 0 (the records carry none; the donor rows seen have 0),
  `make-raid.js` the donor stage's own value or 0 (tests `stage_hide_icon_not_inherited`, `raid_stage_hide_icon`).
- Generated maps (Part 10b) place the enemies at the quest's own level (khuxwiki), which already includes the donor's
  `addLevel`: the stage row now has `addLevel` 0 on them (49 quests showed e.g. LV 400 + 390 = 790; test `gen_map_no_add_level`).
- Event cards of Part 10c (evStage 23074-23082) built from the original notice banners (`make_event_banners.py --fetch --ids`),
  checked one by one; KEPT copies by `make_special_banners.py --section event`.

## Part 10d summary (social prizes, 0 AP days, EV-0085 VIP set, 23 November 2026)

Plan `docs/superpowers/plans/2026-11-23-events-part10d-social-ap-vip.md`, spec `2026-11-23-events-part10d-design.md`.
Part 10 (events of 2016-11..2018-03) is complete with 10a-10d.

- **Social-goal prizes** (checked on the official X account): new Conditional Present kind `date` in `campaign-gifts.js`
  (one unit once the campaign is open). 64 rows with `"source": "x"` in `campaign_gifts.json`: 80,000 followers
  (Fantasia Mickey B + 2,000 Jewels, 2017-05-05), Halloween Screenshot Contest retweets (3,000 Jewels + Fantasia Mickey B,
  2017-11-03), 62 #ChirithyMini quizzes 2018-01..2020-07 (200 Jewels each, paid on the Sunday the result was announced;
  the research header said 60, its list has 62 dates: all paid). The August 2017 retweet goal stays paid only by login
  specials 333/334. Notice «Campaign Rewards» lists them.
- **0 AP days**: nothing to add. The seven notices (EV-0093, 0110, 0129, 0150, 0168, 0197, 0230) are already in the Part 9a
  calendar (docs/notes/campaigns.md «Notice-backed 0 AP days»).
- **EV-0085 Cyber Week VIP set**: campaign C22565 (evStageId 7621, stages 976210-976214), the Chip & Dale set like C23990,
  2016-11-21..12-04; private catalogue row E22565-1 in `special_quests.json`. The Jewel sale is not served.

## Unbuilt event quests, rounds 1-2 (23 November 2026)

Plan `docs/superpowers/plans/2026-11-23-events-unbuilt-round2.md`; user rulings of 23-11 (A1, A2, Hidden Menace part fill,
month-prefix enemy ids from mid-2018, EV-0941 JP twin). Served quests 3,405 (rev 365) -> 3,804 (rev 366): 399 added, none
lost or changed (served-quest diff on censusId + quest key: stage id, AP, level, evStage). Bench rev 366 (user played):
EV-0921 Vs. Cloud Round 1 (A2), EV-0098 Corridor of Darkness Round 1 (JP twin), EV-0568 Swiftstriker: Power, EV-0429 Hidden
Menace Intermediate #4 (filled corridor parts walked to the Gold Tricholoma of part 16, all objectives).

- **Repo rules** (make-events.js, tests in test-make-events.js): `binShare` also outside the data hole when the map is the holder
  quest's own map (`prior.ownKey === mapKey`); the medal resolver falls back from «Name A» to «Name»; labels `otherRunWiki`
  (A1) and `prefixVersion` (D3) with their `reconstructedWhy` text (the Events notice lists every used label).
- **Private record patches, outside the repo. Re-apply them, in this order, after any rerun of the record builders**
  (`tmp\events\challenge\build_challenge.py`, `tmp\events\part10\build_hole.py`, `tmp\events\hsc\build_hsc.py`):
  1. `tmp\events\hsc\build_hsc.py` CENSUS_ERRORS (EV-0187, EV-0685 Shop deals: not events) - in the builder itself;
  2. `tmp\events\challenge\patch_ww_ruling.py` (A1/A2, 268 quests);
  3. `tmp\events_p1\pilot\work\build.py` P10_PAGE_PIN + `tmp\events\unbuilt\pins_r2.json` (made by `pins_r2.py`: 52 page pins
     of the 2016-18 hole, a pin needs the day/ordinal AND the objective match) - read by build_hole.py;
  4. `tmp\events\unbuilt\r2_splice.py` (EV-0429 Hidden Menace, EV-0568/0615/0918/1109 Swiftstriker rebuilt from the donor
     rows with I-251; EV-0931 + its Time Trial 741230; Hidden Menace `map.partSources` from `r2_donor\hm_partsources.json`
     and the Shadow target id 10001 from the donor row when a filled part carries the Shadow);
  5. `tmp\events\unbuilt\patch_prefix_ids.py` (39 quests, wikiEnemyIds / target id by the event's YYMM id prefix).
  Enemy rows: `tmp\events\part10\add_census_rows.py`, `add_r2_rows.py`, `add_prefix_rows.py` (44 rows, all with a served model).
- **Hidden Menace (EV-0429)**: 8 complete maps; 10 filled from the Legendary map of the same world (empty corridor parts, same part
  index; label mapPartRebuilt); still held: 711610/711740/711750 (no Shadow in any part), 711620/630/640/660 (foreign enemy
  parts), 711680/700/780 (no STG header). The record enemy lists predate the fill (import report `map_only`); the map files
  carry the Shadow and the Gold Tricholoma.
- **Month-prefix quests on generated maps** (user 23-11, option 1; rev **368**, resources 154, 3,843 served): no JP file holds
  their STG header (map audit 10-11: group «none»), so `tmp\events\unbuilt\patch_prefix_gen.py` (patch 6, after
  patch_prefix_ids.py) sets `map.source: generate` and the room of the donor stage row's thumbId (build_hole.py thumb_room
  rule: exactly one served room); label wikiRoom. 31 served; held: EV-1005 Day 4/5 (thumbId 0 / two served rooms), EV-0872
  Beach Fun 6/10 and 9/10 (Watermelon rows with no month prefix).
- **Remaining-quests audit, no-ruling fixes** (user 23-11 «vai con le 90»; rev **369**, resources 155, 3,925 served: +82, none
  lost or changed). Audit: `tmp\events\unbuilt\remaining\remaining.json` (one row per unserved quest: blocker, fix, evidence).
  - Patch 7 `patch_g1_annotations.py`: 58 quests whose complete JP map was never imported because no-id annotation rows («(no WW
    enemy) JP X», «(no WW enemy list)», khuxwiki count/name variants) made make-events hold them before listing the map; the
    rows move to `wikiOnlyEnemies`.
  - Patch 8 `patch_thumb_gen.py`: generated maps in the thumbId room for EV-0744 ×2, EV-1001 ×5, EV-0392 (EV-0080 / EV-0172 now
    stop on the Gold Tricholoma versions: ruling).
  - Patch 9 `patch_levelshift_addlevel.py`: EV-0310 / EV-0398 ×3 levelShifted from/to in map-file levels (build_hole.py wrote
    them with addLevel; rerun the patch after it).
  - make-events.js: shared-map drops compared without the builder note `inOurMaster` (EV-0529 ×6, EV-1237 ×2 on EV-0783's maps);
    a donor «X A» medal is our «X» when id and rarity match (EV-0123 Pence/Hayner/Olette A).
  - Room DB_0030_01_00 built by `make_jp_rooms.py --story-only` (63 files; EV-1373).
  - Left out: EV-1433 / EV-1501 (a map none of the quests owns: the Part 4 rule `map_key_shared_quest` holds it; needs the
    user), EV-0429 711610 / 711740 / 711750 (no Shadow in any part), EV-0929 (needs an enemy row import).
- **Rules 1 and 2** (user 23-11, approved): patch 10 `tmp\events\unbuilt\patch_rules12.py` (records; report
  `unbuilt\rules12_report.json`) and `tmp\events\part10\add_rules12_rows.py` (76 donor WW rows, all with a served model; reads
  `unbuilt\rules12_rows.json`). Rule 1: a donor row of the name with the event's YYMM id prefix, imported and pinned, also for
  names that are not ambiguous (label prefixVersion); several month rows with the same stats = held, never a pick. Rule 2: an
  ambiguous name with no month row takes the row the JP 4.3.1 maps of the period (event windows starting within 183 days) place
  in the same role (target / not target), at least 90 % of at least 10 placements (label jpPeriodVersion, reason in the Notices).
  Quests with every name resolved get the generated map (thumbId room, else the one khuxwiki room code). A quest with any held
  name gets no map.
- **Research 3 (A/B/C, user 23-11, approved as recommended)**, research in `tmp\events\unbuilt\research3\`. Patches 11-13, applied
  in this order after patch 10: `patch_research_c.py` (right-run page re-pins with ordinal + objectives: EV-0683, EV-0742,
  EV-0875, EV-1216, EV-0410; room ties by the codes the JP maps use; thumbId 0 = room XX_0000_00_00; R1 cases where the right
  page agrees with the JP map: khuxwiki-only rows to `wikiOnlyEnemies` / `wikiOtherRunRows`), `patch_research_b.py` (rule 2 window
  365 days, >= 90 % of >= 10 placements per quest leave-one-out, level check; the same-event ladder: one month row per quest
  level, label monthRowOrder), `patch_research_a.py` (month rows are difficulty tiers: each row belongs to one event, the tier
  never goes down as the level rises; only high / medium-high picks, label monthRowOrder; also re-pins 740688, 740753, 740756,
  served before on generic rows). Rows: `tmp\events\part10\add_rules12_rows.py`, `add_research_b_rows.py`,
  `add_research_a_rows.py` (event_enemies.json 2,096 rows).
- **Research 3 D (online, original videos; user 23-11)**: patch 14 `patch_research_d.py` (after patch 13): EV-0417 on donor row
  530010 (Assault Dragon Lv 2000 alone, Corridor of Darkness, AP 5 by I-251; the wiki-only key EV-0417/w1 is `retiredKeys`),
  EV-0121 700330 enemy list counted from the footage (chance enemies left out), «Angry Adventurer» = Adventurer (EV-0622,
  EV-0737; EV-0999 held: no January 2020 row), EV-0156 704190 / EV-0202 706830 follow the video over the JP maps. Each quest
  carries `researchDWhy` with the video and timestamp. Next (approved, own plan): chance spawns random as in the original
  (official notice «can appear»), Collect-all-materials spots with the khuxwiki unit totals (declared rebuilt).
- **Still held**: EV-0941 (Union twin of 740926, sharing would merge it);
  the 18 materials pins (`pins_r2_skipped.json`); EV-0108 / EV-0417 (no source).

## Chance spawns and material spots (23 November 2026)

Plan `docs/superpowers/plans/2026-11-23-chance-spawns-materials.md`, design
`docs/superpowers/specs/2026-11-23-chance-spawns-materials-design.md`.

### How the original worked

The client reverse-engineering (WW 4.3.1) shows how the original handled these enemies:

- **The removal list.** `POST /stage/start` `userRandomEnemies` is `[{uniqueSymbolEnemyId}]`, the list of squads the client **removes** for this play.
  - The id is the squad uid (squad int [5]).
  - The client lowers STG [8]/[9] itself (`FUN_007a1690` parser, `FUN_00e60610` loader, `FUN_00e5e1f4` counters).
  - The stage file does not say which squads were random: the original server decided.
- **Our server.** `server.js` `stageRandomEnemies` sends each uid of the stage POI `random` list with probability 1/2 (our rate). It never sends the POI `target`.
- **Generated maps.** A genAreas group `chance: true` (members with their own `enemyId`) is written as a normal squad, and its uid goes into POI `random`.
  - Material spots: `areas[].materials [{materialId, n}]`, written into the MAP `materials` section as `ceil(n/2)` spots per material, split evenly; STG [15] is the spot count.
  - The rule matches the 04/11/2017 footage: 4 units in 2 spots, 2 in 1, 5 in 3.
  - Labels: `chanceSpawns`, `materialSpots`.
- **Original maps.** `server/random_squads.json` `{stageBinId: {uids, target, source}}` lists only the squads a public source says «can appear». At present that is 11 maps, from khuxwiki chance rows and notices 67064 / 67953.
- **Collect all materials.** The 20 served original maps with this objective already hold spots equal to STG [15] and to the infobox totals. Generated quests with code 18 are now served when their genAreas has materials.

### Other species on original maps (24 November 2026)

The user approved (24-11) making the khuxwiki {{chance}} squads of the other species random too (Gift Shadow, Prize Egg, the
Pretenders, Sparkler, Icy Beast, Iron Giant, Gold Hammer Frame, Martial Monkey), at the same rate 1/2.

- Private patch 18 `tmp\events\unbuilt\patch_chance_other_species.py`, run after patch 15 (which rewrites `random_squads.json`
  from the GT/Fireworks rows only). It adds 64 maps (68 quests): the census rows whose {{chance}} members equal, name for name,
  the candidate squads of the original map, none of them the target squad. `random_squads.json` now lists 75 maps.
- No objective of those quests names a chance species.
- Left as they are (12): EV-0546 and EV-0994 (maps generated from the page list, no genAreas: a chance squad would be invented),
  EV-0999 (its Adventurer is already a chance group), EV-1131 742540 (the page's Gold Hammer Frame has no squad of its own on the
  original map).
- The 83 census rows with no source naming the random squad stay fixed (user 24-11: never guessed).

### Private patch 15

`tmp\events\unbuilt\patch_chance_materials.py`, run after patch 14. It is idempotent (backup `r2_bak/*.pre15`) and reads the census `tmp\events\unbuilt\chance_materials\census.json`. It does three things:

- moves `genAreas.chanceLeftOut` back into the areas as chance groups;
- adds the census materials to the census area, or to the first area;
- writes `server/random_squads.json`.

### Left out and listed

- **No genAreas.** EV-1007 x4, EV-0080, EV-0172, EV-0108 (records without genAreas) and EV-0182 (materials).
- **Guessed rows.** The Power-attribute Gold Tricholoma of EV-0090 501860, whose row would be a guess.
- **Census rows for a later decision.** 83 `noSource` rows, among them the HSC 0x80 Gold Tricholoma squads 300660-300770, and 80 `otherSpeciesOriginal` rows (Gift Shadow, Prize Egg, Pretenders).

## EV-0242 Magic Gems Challenge Event (I-310, 24 November 2026)

The census gave EV-0242 no quests (`noQuests 'coin'`, «quests in no source»); a tester saw it as «Not built yet». It is khuxwiki
«Challenge Event #8»: the notice's «4 quests of increasing difficulty» are 4 tiers (Beginner, Intermediate, Advanced, Legendary)
of 4 rounds each. The donated WW master keeps the 16 stage rows 511080..511230 and the 16 khuxwiki pages «… Round n/4 (July
2017)» agree with them (AP 5, the 3 objectives of 10 Event Coins each); all enemies exist in our master. The maps are lost:
generated maps in Daybreak Town, Corridor of Darkness (the donor thumbId room, as EV-0211), label wikiRoom. The Magic Gem Board
2310052 (set `hole-2017-07-magicgem`, 480 coins = 16 x 3 x 10) is now handed out (it was `noCoinSource`). The tiers opened on
7/31, 8/1, 8/3 and 8/5 in the original: here all 16 are open the whole event, like EV-0258 / EV-0279 (user 24-11; already
declared in the Notices, «Events of 2016-2018»). The khuxwiki series «Defeat Enemies to get Magic Gems!» is another event
(Dec 2019, Feb 2020, May 2020), linked by name only: unlinked in the census.

- Builder inputs: `tmp\events\part10\hole_input.py` CELEB `EV-0242`; pilot `tmp\events_p1\pilot\work\build.py` P10_PAGE_PIN for
  the 16 «(July 2017)» pages (the GEM page rule took the bare pages of other runs) and a SPLITS guard (a `--ids` run without
  EV-0988 / EV-1165).
- **Private record patches #23**, after #22, in order: **#23a** `tmp\events\unbuilt\i310\patch_i310_gem.py` (EV-0242 out of
  records/gem.json), **#23b** `splice_i310.py` (the EV-0242 record of a `KHUX_HOLE_OUT=…\i310\hole_out` build_hole.py run into
  the live hole_2016_18.json), **#23c** `patch_i310_census.py` (census unlink).
- Master regen: 4,260 of 4,260 event quests served; only additions (16 stage, 1 evStage, 1 board); stage ids 4004500..4004515,
  evStage 20015, board 4000110.
- Board card (user 24-11: the board had no picture): the khuxwiki card «Preview - Magic Gem Board» is 144 px (grainy at 306 on the
  bench, user), so it is redrawn at full size: the 306 px card of the June Speed Gem Board (2310043, the same Chip / Dale / Magic
  Mirror / Cid medals and layout) with its gem replaced by the Magic Gem of the 306 px khuxwiki card «Preview - Magic Gem (Cross)»
  (private script `tmp\eventboards\missing_art\scripts\magicgem_card.py`; the bottom band of the gem, hidden by «x15» on that card,
  from the khuxwiki card of this board aligned on the medals), `boardArt` 2310052 (loc), label boardArt; resources 177.
  The full board needs all 48 objectives (480 coins), as in the original.

## Game Catalog (26 November 2026)

User request 26-11: the catalogues were split between the Special tab (Special Catalog, Avatar Board Catalog) and the Events tab
(Coliseum Catalog, Raid Catalog, Event Catalog). They now have one hub; the **Banner Catalog** stays in the Shop.

- **Banner.** `server/make-game-catalog.js` writes evStage **5000** (`GAME_CATALOG_EV`; free id below the Coliseum Catalog 6000):
  eventType 0, eventCategory 2, the Training Grounds stage 970000 of make-special.js (a tap opens it, as the catalogue banners did),
  `detailUrl` `/web/catalog`, `bannerUrl` `/web/catalog/img/v1/5000.png` (`GAME_CATALOG_IMG_VERSION`). Run by make-game-tables.js
  after make-colosseum (`KHUX_GAME_CATALOG=0`: off); re-runnable (its own row replaced, nothing else touched). Without the stage 970000
  in the master no row (warning).
- **Listing** (server.js `gameCatalogEvents`, `eventsTabNow`; events-tab-order.js 5th argument): when the served master has the row,
  the Events tab lists the Game Catalog banner **first and alone** among the catalogue banners (no 6000 / 8000 / 20000 cards), then
  the kept raid, the kept event, the week's raids and events; the Special tab no longer lists the Special Catalog banner (7000) nor the
  Avatar Board Catalog banner (`specialEventsNow`). The older banner rows stay in the master, unlisted; a master without row 5000
  lists the older banners as before (no crash window between server and master). Home banners and the tabs' Progress use the same
  list (the Training Grounds now count in the Events Progress only).
- **Hub page** `GET /web/catalog` (server/game-catalog-pages.js `hubPage`, cards built by server.js `gameCatalogCards`): one card per
  catalogue in the order Coliseum, Raid, Event, Avatar Board, Special, as `#rows>.row` (the phone 3-column card grid of phone-css.js
  applies): its banner picture (6000 / 8000 / 20000 / the Avatar Board Catalog row / 7000), a one-line description, the count of the
  catalogue's own summary (seasons; raids + Japan-only raids; events; entries + boards; quests + campaigns, the Special count computed
  like its card list, special-pages.js `catalogFacts`), the kept item (or «No … kept»), the coin chip of its header (Coliseum Coins of
  the live season, Raid / Event / Avatar Coins; none for Special) and, before Story Quest 130, «The Coliseum opens at Story Quest 130».
  A catalogue whose data fails is left out of the page (logged). The hub has no BACK bar of its own (the game's BACK closes it).
- **BACK.** The five catalogue list pages show a BACK bar to `/web/catalog` while the banner is served (game-catalog-pages.js
  `withHubBack`, with the bar CSS of the detail pages); the Avatar Board Catalog opened with `?from=special|event` keeps its own BACK.
  Detail pages are unchanged (their BACK returns to their catalogue, whose BACK returns to the hub).
- **Picture** `server/game_data/catalog_img/5000.png` (git-ignored), `python -I recon/tools/make_special_banners.py --section game`
  (also run by build-resources.ps1; test `recon/tools/test_make_game_catalog_banner.py`): the catalogue family (gold title «GAME
  CATALOG», subtitle, TRAINING sticker, gold frame) on royal blue -> violet with gold rays, and the five catalogue emblems (Coliseum
  Coin, Raid Coin, Moogle medal, Event Coin, Avatar Coin, original UI pieces of the local JP data). After a change bump
  `GAME_CATALOG_IMG_VERSION`, then the master revision. Route `/web/catalog/img/v<N>/<id>.png` (numeric ids only, else 404).
- **Notices:** new «Game Catalog» (11/26, INFORMATION, not original); the rules card «Catalogs: keep one of each» and the sections
  Event / Raid / Coliseum / Avatar Board / Special Catalog say they open from the Game Catalog banner of the Events tab.
- **Tests:** server/test-game-catalog.js (generator, tab order, hub page, BACK bars; the server wiring on a scratch copy of
  master_data made of hard links with row 5000 added), test-notices.js.

### Raid and Event Board web cards in the resources build

The boards tables of the Raid / Event Catalog detail pages show the board cards from `server/game_data/raid_board_img` and
`event_board_img` (+ cards.json). Since 26-11 build-resources.ps1 writes them, next to the Coliseum web cards:
`python -I recon/tools/make_avatar_card_web.py --tsv server/game_data/<raid|event>_board_art.tsv --jp <jp_data> --b16
<ref_work>/bundle2016/files --loc D:\Progetto_Restauro_KH_UX\raid_loc --out server/game_data/<raid|event>_board_img --all --strict`.
A card with no source stops the build (`--strict`), and so does a missing list (regenerate the master first). Before, they were
made by hand (26-11: 501 raid and 115 event cards).

### Coin icons of the catalogue chips (26 November 2026)

The coin chips of the Game Catalog hub and of the Coliseum / Raid / Event / Avatar Board Catalog headers show the game's own reward
icons (user 26-11: no drawn or substitute icons): IncentiveIcon_14 Avatar Coin, 15 Event Coin (one icon for every board set, as the
Event Boards screen), 16 Raid Coin, 17 Coliseum Coin. `python -I recon/tools/make_coin_icons.py [--strict]` copies them (worldwide
2016 bundle first, then JP 4.3.1 img/incentive, then JP cocostudio/publish; decoded only, own size) into
`server/game_data/coin_icons/<key>.png` + `icons.json {version, keys}` (git-ignored; build-resources.ps1 runs it with --strict).
server.js `coinWallet` serves them at `/web/coin/v<version>/<key>.png` (keys avatar / event / raid / coliseum only); a coin without
its file shows no icon. Test: recon/tools/test_make_coin_icons.py, server/test-game-catalog.js `wiring_coin_icons`.

### «Kept now» on the hub (26 November 2026)

Above the catalogue cards the hub lists everything kept now (server.js `gameCatalogKept`, game-catalog-pages.js `keptSection`, a
section card of detail-cards.js): the kept Coliseum season, raid, event, avatar board entry and Special quest, the five hub
catalogues only (user 26-11: never the Shop's kept banner of the Banner Catalog, test-game-catalog.js). One compact line each: its card, name, catalogue,
a link to its detail page and the catalogue's own Remove request (`/web/colosseum/unkeep`, `/web/raid/unkeep`, `/web/event/unkeep`,
`/web/avatar/unkeep`, `/web/special/unpin`; no confirmation, as the catalogue buttons), then the hub reloads.
Nothing kept: «Nothing kept: pick a past item in a catalog to keep it».

### Hub layout on large screens (26 November 2026)

Off the phone layout the hub shows the five catalogues side by side as cards (`#rows` grid, `repeat(auto-fit, minmax(200px, 1fr))`)
and the kept items in two columns, so the whole hub fits a 1280x720 WebView without vertical scrolling (checked with six kept rows:
page height 628 px in a 628 px viewport). The phone keeps its 3-column grid; there the Remove buttons read «Remove» only.

## Genie Jafar quests of the WW 5th anniversary (I-248, 27 November 2026)

User decision 10-11: the ten «Genie Jafar - n/10» quests of WW notice 68893 («Japanese ver. 5th Anniversary KHUX & KHDR Campaign»,
Sep. 3-15, 2020 PT) and the completion reward of that notice, 3,000 Jewels in full.
- **Record.** Census EV-1266 is a CELEB row, outside the challenge selection (EQ, KEY, QUIZ): build_challenge.py read its donor
  evStage row 202665 under EV-1263 (same notice) and moved it to EV-1266 (`rowsMoved`, rule_window), where no record existed. The
  private script `tmp\events\i248\add_ev1266.py` writes the record into `challenge_2020.json` after EV-1263 from the builder's own
  quests of that row (`challenge\work\built_all.json`): donor stage rows 743270..743279, JP 4.3.1 maps 743270 / 743273 / 743276 /
  743279 (three quests per map, as in the original), donor objectives (Draw Tickets 2-5 and Power / Speed / Magic Gems: «up to 30
  Draw Tickets, and 30 Gems» of the notice), drops and restrictions (no continue), card from the row's banner key 9BEENftQu (the
  notice banner). A rerun of build_challenge.py drops the record: rerun the script after it (like patch_surprise.py).
- **Enemies.** The run's own rows 2009001554 / 2009101554 / 2009201554 / 2009301554 (Jafar, displayId 1554 = the genie form,
  already served; attacks 1554013..1554016 and 1554023 from the donated table), added in place to the private event enemy file by
  `tmp\events\i248\add_jafar_rows.py` (as the Sept 2020 Dragon Maleficent / Ramuh rows). khuxwiki «KHUX & KHDR Campaign» is this
  event's own series page (one run): «Jafar (Genie)» x1, Magic, every objective and reward equal to the donor's (wwCheck
  `confirmed`, khuxwiki name of displayId 1554). Nothing is reconstructed: entry label `original`.
- **Completion reward.** `make_community_bonus.py` moved EV-1266 from `pending` to `events` (kind `completion`, prefix «Genie Jafar - »):
  3,000 Jewels, Draw Ticket x50, Spirit / NM Sir Kyroo [SAB LV 7] x10, LV 8 x6, LV 9 x3, LV 10 x1, Power / Speed / Magic Gem x10,
  Sun and Moon Gem x1 (the KHDR-only rewards left out), paid once into the Presents when all 30 objectives are cleared (label
  completionReward; the «Community goals» paragraph of the Events notice lists it from events.json).
- **Served** with `serve.censusIds` EV-1266 (event_config.json), test `genie_jafar_completion`. Music: the ten donor stage rows
  (bgm 501005001 / 501005002) added to `event_bgm.json`.
- **Dry regen** (`tmp\i248`, copies): 4,270 of 4,270 quests (4,260 before); +10 stage (4004516..4004525), +1 evStage (23088), +4
  enemy, +5 enemyAttack rows, +4 POI keys, no other row or entry changed; event_ids.json +1 row, +10 entries, +1 check. The four
  maps must be imported by `import_event_stages.py` (all four import, room DG_0100_02_00 served).

## Original music of every event quest (I-343, 27 November 2026)

User decision 27-11: every event quest plays its original music (the donor stage row's bgmField / bgmBattle / bgmBoss, see «Music»
in the make-events.js header). The private overlay `tmp\events\event_bgm.json` was last written on 13-11, before Events Parts 7-10,
so their quests played the music of the copied story row. `tmp\event_bgm\scripts\make_event_bgm.py` was rerun on the records:
4,148 stages with music (3,421 before; 86 inferred from the quest they were rebuilt from, none without); the ten Genie Jafar stages
of I-248 come from their record and stay. The overlay must be rerun after any records change (it now also holds the 19 stages of the
I-343 events below: 4,167).
- **Dry regen** (`tmp\i343`, master copies, same environment as the recipe, current records): only the three music fields change,
  on 299 event stage rows (stageKind 2); no other field, row or table. Of the 727 new overlay stages, 396 already had the same
  music through their story row and 47 have no built quest.
- **Sound files.** All 30 music ids of the overlay are served: 25 by the client, 501000630 / 501000730 / 501005002 by
  `recon/tools/originals.tsv` (group 39), 501006041 / 501006042 copied from JP 4.3.1 by `import_jp_coco.py` (stage_bgm_plan).
  None is missing.

## Halloween, Coco and Year-End Countdown 2020 quests (I-343, 27 November 2026)

Three WW census CELEB rows whose quests had no record, built the same way as EV-1266 Genie Jafar (I-248): build_challenge.py read
their donor evStage rows under the EQ records of the same notice and moved them (`rowsMoved`) to a census id without a record.
- **EV-1305 «Halloween Event»** (notice 70277, Oct. 12-25, 2020 PT): donor row 203074 (banner 94EnNJHQ3), the ten «Happy Halloween!
  - n/10» quests, stages 743510..743519, Lv 100-3000, JP 4.3.1 maps of their own keys in Daybreak Town (DB_0030_00/01/02_00).
  Enemies: Jack O' Lantern, Pumpkin Soldier, Swaying Spook, Wight Knight, Nimble Reaper (khuxwiki's lists of every page = the maps).
- **EV-1319 «Coco Screen Debut Celebration»** (notice 70583, Oct. 26 - Nov. 1, 2020 PT): row 203081 (banner 94KyNbK9k), the five
  «Coco Screen Debut Celebration - n/5» quests, stages 743580..743584, Lv 100-2000, maps 743580 / 743582 / 743584 (two quests
  share a map, as in the original), Jewel Sorceress x1, no continue; rewards include the Dante Ornament spirit part (402073) and the
  two Balloon Sugar Skull avatar parts (208118 / 208119, khuxwiki's «(♂)» and «(♀)»).
- **EV-1414 «Year-End Countdown Event»** (notice 72707, Dec. 28-31, 2020 PT): rows 208979 / 208978 / 208977 / 208976, one quest
  and one Pacific day each («Countdown Event: 4 days left!» .. «1 day left!», stages 743970..743973, Lv 100), maps 741551..741554
  named by the stage rows (the JP maps of the December 2019 countdown: Enchanted Dominion / Castle of Dreams rooms), Sparkler row
  1912001507 (model 1507, user-approved), objectives «Launch Sparkler x 4..7» plus gems and Kyroo [SAB LV 10] medals.
- **Enemy rows.** The 16 run rows (2010x00042, 2010x00043, 2010x00172, 2010x02505, 2010001639, 2010x01546, 1912001507; every
  model already drawn) and 13 attacks were added in place to the private event enemy file by `tmp\events\i343\add_i343_rows.py`
  (the add_jafar_rows.py procedure). The records are written into `challenge_2020.json` by `tmp\events\i343\add_i343_records.py`
  (idempotent; rerun it, after add_ev1266.py, after any build_challenge.py rebuild). WW check: khuxwiki agrees with the JP maps on
  all 19 quests; entry label `original`.
- **Seasonal currency.** The first objective of every quest pays donor type 41 id 41 (a plain Draw Ticket here) where khuxwiki and
  the record's own notice name the run's currency, so it pays our seasonal ticket, as the Holiday Draw Tickets rule of 10-11
  (patch_surprise.py step 3): Spooky Cookies (type 41 id 2) for EV-1305 («Complete the challenge and receive 100 Spooky
  Cookies!», also printed on the banner) and EV-1319 («... 50 Spooky Cookies, and Speed Gem!»), Holiday Draw Tickets (type 41
  id 1) for EV-1414 («Complete the challenge and receive Holiday Draw Tickets, Gems, and Subslot Medals!»). Each reward carries
  the notice quote in its `note`. No completion reward: each notice's total is the sum of the objectives.
- **Seasonal currency on the served 2020-21 records (28-11, user 27-11).** The same rule now covers every served record inside a
  seasonal Shop Deal window (Spooky Cookies Deal 2020-10-12..11-01, Holiday Draw Tickets Deal 2020-12-07..2021-01-05, Moogle
  Points Deal 2021-02-08..03-06): 75 objectives of 17 records that still paid donor type 41 id 41 now pay type 41 id 2 Spooky
  Cookie (EV-1304, EV-1309, EV-1312, EV-1316, EV-1321, EV-1323: 30 objectives), id 1 Holiday Draw Ticket (EV-1381, EV-1388,
  EV-1392, EV-1397, EV-1400: 26) or id 3 Moogle Point (EV-1485, EV-1486, EV-1488, EV-1497, EV-1501, EV-1508: 19). Each objective
  changes only when a source names the currency: the khuxwiki conflict of that objective (every one of the 75 has it, with the
  same count), the objective text, or the record's notice. The reward `note` cites the notice sentence only when exactly one
  «Complete the challenge ...» sentence states this record's total (e.g. EV-1486 «... receive 30 Moogle Points, 5 Speed Gems, an
  Axel Doll ...»); otherwise it says that the notice names the currency for the campaign (multi-event notices such as 70277
  give 50 Spooky Cookies to both EV-1304 and the Surprise EV-1309). Totals agree with the notices (EV-1304 50, EV-1309 / 1316 /
  1323 50, EV-1312 / 1321 100, EV-1397 10, EV-1400 5, EV-1488 / 1501 50, EV-1485 / 1497 / 1508 20). Private idempotent patch
  `tmp\events\i343\patch_seasonal.py <records dir>` (rerun after build_challenge.py, add_ev1266.py, add_i343_records.py and
  patch_surprise.py). Regen: only `stage.json` `submissionItemId` changes (41 -> 2 x30, -> 1 x26, -> 3 x19), master revision 407.
- **Music** from the donor stage rows through `event_bgm.json` (501000810 / 820 / 130 Halloween and Coco; 501000710 / 720 / 730
  and 501006005 / 006 Countdown; all served).
- **Served** with `serve.censusIds` EV-1305, EV-1319, EV-1414 (event_config.json), test `ww_celebrations_i343`.
- **Dry regen** (`tmp\i343`, copies, maps imported into a scratch folder): 4,279 of 4,289 quests served (the ten not served are
  Genie Jafar, whose maps the live import has not run yet); +19 stage (4004526..4004544), +6 evStage (23089..23094), +16 enemy,
  +13 enemyAttack rows, +0 reward rows, +17 POI keys; no other row changed. event_ids.json +3 rows, +19 entries, +3 checks, +3
  subRows (EV-1414/r-1..r-3). The 17 maps import (rooms served, enemies in the master, no reward missing).
- **Cards.** Only the Halloween banner (row key 94EnNJHQ3) is in the local banner folder. The Coco row key 94KyNbK9k and the four
  Countdown keys (9wBFNq1nI, 9wBrNRLji, 9wBaNeMyk, 9wBHN7oXJu) must be fetched (`make_event_banners.py --fetch --ids 23090-23094`)
  before the cards are built: without them the tool falls back to the first banner of the notice, which is another event's
  (a Surprise Event and a Union Cross banner).

## Unserved WW events, Part A: records from quests already built (I-344, 28 November 2026)

The I-344 audit found 58 WW event groups of 2018-04..2021 with no record. A re-check against every served quest, at any date, found
none of them served in its own window. Plan: `docs/superpowers/plans/2026-11-28-events-i344-unserved.md`. The user's rulings of
28-11 are listed there.

**Part A** serves the eight events whose quests `build_challenge.py` had already built under a neighbouring census id and moved out
(`rowsMoved`, rule_window) to an id without a record, the I-248 way:

| Census | Event | Notice | Row | Quests | Card |
|---|---|---|---|---|---|
| EV-1084 | Returning Org. XIII Avatar Parts (April 2020) | 64156 | 201210 | 14 | 23095 |
| EV-1091 | Event & Trait Medals (April 2020) | 64990 | 201223 | 1 | 23096 |
| EV-1154 | Event & Trait Medals (June 2020) | 66106 | 201931 | 1 | 23097 |
| EV-1180 | Stitch Screen Debut Celebration 1-5/5 (June 2020) | 66624 | 201950 | 5 | 23098 |
| EV-1349 | Daily Event: Avatar Coins (Nov 2020) | 71256 | 203094 | 1 | 23099 |
| EV-1418 | Defeat the White Mushroom 1-5/5 (Jan 2021) | 72710 | 208974 | 5 | 23100 |
| EV-1463 | Daily Event: Avatar Coins (Feb 2021) | 73874 | 208960 | 1 | 23101 |
| EV-1473 | Get Avatar Parts (Feb 2021) | 73880 | 208958 | 4 | 23102 |

- **Records.** The private `tmp\events\i344\add_i344a_records.py` writes them into challenge_2020 / 2021, using the builder's own
  quests (built_all.json), the donor evStage rows and the census rows.
  - WW check: khuxwiki enemies = JP map for 30 quests.
  - The two Avatar Coin quests have only another run's page: ruling A1, as EV-1381.
  - The builder's conflicts are kept, as in the served records.
  - No seasonal currency: `patch_seasonal.py` changes 0 objectives.
  - Rerun order after `build_challenge.py`: add_ev1266, add_i343_records, add_i344a_records, patch_surprise, patch_seasonal.
- **Run rows.** `add_i344a_rows.py` adds 7 rows to the private event enemy file, all models drawn:
  - Ringmaster 2004000097;
  - Bad Dog 2004000110, Nimble Bee 2004000170, Creeper Plant 2004000036, Wild Shaman 2004102507, High Wizard 2004000111;
  - Colorful Copter Fleet 257.
- **Census BOARD rows with quests** (EV-1084, EV-1349, EV-1463, EV-1473) are selected by id. They are event cards, not
  board-only entries. Test `i344_part_a`.
- **Shared map of the Avatar Coin runs (make-events.js `rowShare`, test `map_named_by_rows_shared`).**
  - The two quests use map 743680: the own map of 743680, and the stageBinId of 744210. The served EV-1381 quest (743830) already
    held it, so they waited (mapKeyUsed).
  - New rule: runs of one quest (same name, other donor stages) whose original stage rows all name the map share it, when the key
    is the own stage of a record quest and the drops are equal.
  - Any other quest naming a Surprise map still waits (surprise_map_shared).
- **Same content.** These two Avatar Coin quests have the name and map of the served EV-1381 quest; their own donor rewards are
  kept (20 / 15 / 15 Avatar Coins). The user ruled on 28-11 that they are served with their own dates.
- **Regen** (master revision 408): 4,321 of 4,321 quests served. Against the previous master:
  - added: +32 stage, +8 evStage (23095-23102), +7 enemy, +2 enemyAttack, +5 reward rows;
  - music: `event_bgm.json` +32 stages, none inferred;
  - maps: 2,402 imported, none left out. The import must run with `--stage-dir D:/Progetto_Restauro_KH_UX/stage_gen/files/stage`:
    without it the maps stay in `stage_gen\event_stages` only, the resources build finds nothing new, and the client crashes
    (SIGSEGV, null pointer) when an event card of a quest without its map file is tapped (bench 28-11).
- **Side effect of resources 203.** Families 114, 257, 1617 and 1630 were generated for the first time by the I-246 full
  `make_jp_enemies.py` run. The regen now draws four Coliseum enemies with their own models instead of substitutes:
  - 20114 Cerberus (was 5085);
  - 20257 Colorful Copter Fleet, 21617 Paralysis Platoon, 21630 Gummi Adventurer (were 17).
  - Renders (every animation, assembled, private review folder) approved by the user on 28-11.
- **Cards.** The four missing notice banners were fetched; 8 cards were built.

## Unserved WW events, Part B: the pilot builder by census id (I-344, 28 November 2026)

**Part B** serves 41 records: 36 census ids with quests and no record, plus five sibling records. Census types: CELEB, BOARD,
MISSION, RANK, SPEC, COLLAB, CAMP-LOGIN and STORY. Totals: 341 quests on 88 cards (evStage 23103..23190), master rev 409,
resources 206. All 4,662 event quests are served.

- **Builder by id.** The private `build_challenge.py` takes `KHUX_CHALLENGE_IDS=<census ids>` and `KHUX_CHALLENGE_SKIP_ALL=1`
  (every other record file counts as served). Both require `KHUX_CHALLENGE_OUT`. With the options off, the output is
  byte-identical to before; this was checked again after each change of the pilot builder.
- **Driver.** `tmp\events\i344uild_i344b.py` writes `celeb_2018_21.json` from a frozen table (`i344b_table.py`) and is
  idempotent. It keeps the listed donor rows and moves each High Score row to `rowsMoved` (its record is in hsc.json). It also
  checks that no kept row is served by another census id. This is a row test, not a stage test, so rerun stages are allowed.
- **Run rows.** `add_i344b_rows.py` adds 112 rows to the private event enemy file, every model drawn.
- **WW check.** The 341 quests split as follows:
  - 295 agree, 2 confirmed, 4 targetOnly.
  - 35 ruled A1 (page of another run): 24 of EV-1161 and 11 of EV-1093.
  - 5 ruled R5 (user 28-11, JP map served as is):
    - 732160 Incredibles 2 6/10;
    - 714790 Find the Keyblade Wielders #9;
    - 742104 Clarice 5/5;
    - 725440 Agrabah Mission #2, with the existing swap;
    - 734970 Dark-Winged Warrior 7/12, with the existing swap.
  - The objective of 739912 Sweet Valentine 3/7 is the donor's (pilot `P4_OBJ_DECIDED`, group A).
- **Page pins.** The three 2020 Screen Debut series have khuxwiki pages under other titles: Huey, Dewey & Louie; Alice «Event»;
  Bambi «Event». The pins live in the pilot `P4_PAGE_PIN`, and all 15 quests agree.
- **Reruns.** EV-1161 (June 2020) row 201936 and EV-1093 (FF7R campaign, April 2020) row 201225 rerun the quests of EV-0576 /
  EV-0565. They are served through those stage rows (`sharedWith`, 22 quests), so their objectives are paid once.
- **Sibling records (ruling R4).** EV-1040b, EV-1068b, EV-1101b, EV-1139b and EV-1222b are the non-High-Score half of a notice
  whose HSC record is in hsc.json. They carry `splitFrom`, as EV-0988b, and are never of type HSC.
- **Cumulative day rows (ruling R2 (a), make-events `cumulativeRows`).**
  - EV-0728, the Org. XIII dailies of March 2019, has 14 day rows. Each lists the stages unlocked so far (2, 4 ... 28).
  - Every row lists the quests of its `alsoInRows`. The calendar and the kept card show only the latest row of the Shop week.
  - Tests: `cumulative_rows_list_earlier_quests`, `cumulative_one_card_per_week`, `kept_cumulative_last_row`.
- **Map shared in either order (make-events `ownerShare`, test `bin_share_either_order`).**
  - The EV-1180 Stitch 2020 quests load the maps of EV-1085's Chip & Dale quests (stageBinId 742170..742174).
  - Stitch was built first and held the keys, so Chip & Dale waited (mapKeyUsed).
  - The owner now shares the map with an earlier quest whose stage row loads it. The drops must still be equal.
- **Boosters.** `build_boosters.py` then builds the 33 Boosters: 2004011..2004040 for the EV-1101b «Get Yourself a Booster»
  quests, and 1808007..1808009 for EV-0532 Incredibles 2.
- **Booster icon.** The Incredibles 2 Boosters use icon 41, which the JP 4.3.1 files have. It is now in originals.tsv section
  55, which had listed only the icons of the Boosters served before (test `live_master_icons_imported`).
- **Catalog chips (ruling R3).** MISSION «Monthly Missions», RANK «Damage Contests», CAMP-LOGIN «Campaign Quests».
- **Rerun order after `build_challenge.py`.** add_ev1266, add_i343_records, add_i344a_records, build_i344b (its own file; it must
  stay equal), patch_surprise, patch_seasonal. No Part B record falls inside a seasonal Deal window.
- **Left for later parts.** Row 209002 (Chasm #1, September 2019, a monthly row of the served EV-1300) and row 200817 go to Part E.
  The High Score row 266 of EV-1182 also goes to Part E.

## Unserved WW events, Part C: JP models, reward type 23, guest allies (I-344, 29 November 2026)

**Part C** serves ten 2020-2021 records: 94 quests on 13 cards (evStage 23191..23203), 63 enemy rows, 12 Boosters. Master rev
410, resources 208 (207 + the Radiant Rewards Board card). All 4,756 event quests are served.

| Record | Event | Quests |
|---|---|---|
| EV-1057 | Tasty Treats + Wonderland scenario rerun 2020 | 18 |
| EV-1065 / EV-1121 / EV-1157 / EV-1201 | Returning Avatar Parts boards (EV-1121 also Reversed Appreciation) | 8 / 14 / 5 / 5 |
| EV-1214 | Returning Spirit Part / Defeat Ferocious Fins | 15 |
| EV-1187 | KINGDOM HEARTS Dark Road Release Celebration («Event Coins Galore») | 4 |
| EV-1211 | Summer Event «Keep the Beaches Safe! - n/10» | 10 |
| EV-1483 | Valentine's Event 2021 | 10 |
| EV-1498 | Get Avatar Parts! (Black Fungus) | 5 |

- **Six JP 4.3.1 models.** 1036 Spiteful Sweets, 1571 Black Fungus, 1599 Circus Crab, 1647 / 1648 / 1649 Savage / Noble / Trick
  Wizard. The user approved the assembled renders on 29-11 (wait, move, atk1_o, atkSp, knockback, dead). After the full
  `make_jp_enemies.py` run, 347 families are complete and none is incomplete. Black Fungus has no atkSp: the client uses wait.
- **Reward type 23 is an avatar set.** It is paid as type 20 through `rewardTypeAliases` {"23": 20}, beside 18 / 19 (test
  `reward_type_23_avatar_set`).
- **Guest allies.** EV-1211 uses `sEnm_2005` / `sEnm_2006`: the allies «Keyblade Wielder» and «Mog», as in the served EV-1167.
- **Selection.** The ten census ids are in `serve.censusIds` (test `i344_part_c`).
- **Moogle Points (EV-1483).** The donor pays five objectives as type 41 id 0 (a plain Draw Ticket), but their texts say «for 10
  Moogle Points». They fall inside the Moogle Points Deal (2021-02-08..03-07), so the private `patch_seasonal.py` now also takes
  id 0 when the objective text names the currency: 50 Moogle Points in all, the total of notice 74163. Other id 0 objectives stay
  plain Draw Tickets.
- **Radiant Rewards Board (EV-1187, user 29-11: «cerchiamo il radiant rewards board»).** The four «Event Coins Galore» quests
  pay Event Coins for the Event Board of the Dark Road Release Celebration, donor sphere 2310162. Three sources agree cell by cell:
  the donor WW master, the khuxwiki page «Radiant Rewards Board (Event Board)» (17 cells, 9,900 Event Coins in all, completion
  6★ Chip, June 22 - July 5, 2020) and notice 66853 (skills Second Chance IV, Defense Boost VI Max, ATK Boost XIII Max; Subslot
  Medals; Sun and Moon Gem).
  - Private `tmp\i344
adiantdd_radiant_board.py` adds the set `darkroad-2020-06` (window = donor row 201956) to the board file.
  - Served as board 4000125: 12 Spirit Kyroo SAB LV 7-10 medals (our ids by name), Sun / Moon Gem, three 6★ Scrooge cells with
    their skill. EV-1187 gets the Event Boards button; no other entry changed.
  - **Skill medal cells (`event-boards.js` cellMatch, tests `skill_medal_cell_keeps_its_skill`, `skill_not_in_master_skips_board`).**
    The donor writes rewardExpand 3 / rewardExpandId / medalCategory, as on the avatar boards; the event boards dropped them
    before. The donor skill ids are other skills in our master (donor 1167 Second Chance IV = our 1228; 1243 ATK Boost XIII Max =
    1145; 1218 Defense Boost VI Max = 1156), so the board file gives our id, matched by name (`skillId`, `donorSkillId`).
    make-events now loads skill.json for this check. No board served before had a skill cell.
  - Card: the JP 4.3.1 card 2300258 (`boardArt`), identical to the khuxwiki card picture and to the card on the WW board screenshot.
- **Boosters.** `build_boosters.py` adds 2005011..2005022 for the EV-1121 Reversed Appreciation quests.
- **Rerun order after `build_challenge.py`.** add_ev1266, add_i343_records, add_i344a_records, build_i344b, build_i344c, then
  patch_surprise and patch_seasonal (build_i344c stops on EV-1483 after patch_seasonal, by design: rerun it on a fresh records
  folder).
- **Regen.** 4,756 of 4,756 quests served; outside Part C no entry changed. Music +94 stages (none inferred), maps 2,680
  imported (none left out), 13 cards from the original notice banners. Second regen (Radiant Rewards Board): +1 sphere row
  (4000125), evStage 23195 now the Event Boards type, nothing else changed.

## Unserved WW events, Part D: maps rebuilt from khuxwiki (I-344, 29 November 2026)

**Part D** serves ten 2018-2020 records with 59 quests whose JP map is lost or incomplete: master rev 411, resources 210. All
4,815 event quests are served. Plan «Part D» in docs/superpowers/plans/2026-11-28-events-i344-unserved.md (rulings R-D1..R-D8 and
the user's resolutions of 29-11).

| Record | Event | Quests | Maps |
|---|---|---|---|
| EV-0502 | Toy Story Teamwork Pt. 1-7 | 7 | rebuilt |
| EV-0665 | New Year's Challenge 2019 #1-3 | 3 | 1 rebuilt, 2 JP (#2 served as the JP map, R-D4) |
| EV-0689 | KINGDOM HEARTS III Countdown (5 days) | 5 | rebuilt |
| EV-0747 | Clarice Screen Debut 2019 1-7/7 | 7 | rebuilt |
| EV-0865 | White Hedgestar «A Certain Kind n/5» | 5 | rebuilt |
| EV-0866 | 10M DLs weekly «Draw Tickets» | 4 | 3 rebuilt, 1 JP |
| EV-0868 | A Heartless Mission 1-10/10 | 10 | rebuilt |
| EV-0986 | Winter Holiday Event 2019 1-10/10 | 10 | 9 JP, 741501 the JP twin of 741500 |
| EV-0992 | Countdown Event 2019 | 5 | 1 rebuilt, 4 JP shared with EV-1414 (equal drops) |
| EV-0998 | New Year's Challenge 2020 | 3 | rebuilt |

- **Enemy versions.** The rebuilt maps take each enemy's row by the existing chain (objective id, month rows, rule 2 of the JP 4.3.1
  maps of ±365 days) plus the rulings: base rows when no version reaches 90 % (R-D2), the event-year rows of EV-0998 (R-D3), the
  event's target convention (1xxxx target rows: 739353 «2 days» Shadow 10001, Toy Story Pt. 3 / 5), Clarice's Emerald Sonata month
  rows by quest order (stats exact; only the special-attack countdown is reconstructed), and for Toy Story the «event type» rule:
  month / run rows appear only in challenge-type records, collaboration and celebration events used the base rows. R-D1 (count only
  the period's rows) re-measured at 89.7 %, below 90 %, so it is not used. Labels: periodBaseVersion, yearVersion,
  questOrderVersion, eventTypeVersion, levelAbove999 (Toy Story Pt. 6, Lv 1000), levelAboveServed (Pt. 7, Lv 1200, as the other
  908 served placements above a row's last curve point).
- **741501.** Its JP map lost part 0; the JP map of 741500 places the enemies at Lv 1 and the stage row's addLevel gives the level,
  so 741501 shares 741500's map file at its own addLevel (400); no level shift.
- **genMapOf fix.** A «Defeat X within N turns» objective (code 12) no longer counts as N enemies on genAreas maps (test
  genareas_turn_objective_counts_one); the flat maps too since 02-12 (I-350, test flat_turn_objective_counts_one: 16 maps of
  EV-0683 / EV-0742 / EV-0880 regenerated with the khuxwiki counts, master revision 430).
- **Found on the way:** I-351 (enemy rows served as family clones while the WW donor has the originals, e.g. Silver Hammer Frame
  11536, Bunch O' Balloons 1500 attribute).
- **Bench (resources 210):** A Heartless Mission 1/10 on its rebuilt map (rooms, Possessors, Thorned Snake, clear); Toy Story Pt. 1
  (Curious Room, Bunch O' Balloons Lv 600); Winter Event 2/10 (two Raging Reindeer Lv 400 on 741500's map, clear).
- **Rerun order after `build_challenge.py`:** add_ev1266, add_i343_records, add_i344a_records, build_i344b, build_i344c,
  build_i344d, then patch_surprise and patch_seasonal.


## Unserved WW events, Part E: quiz, contests, Jungle Book, Chasm months (I-344, 29 November 2026)

**Part E** serves 15 new quests and fixes 2 rows: master rev 412, resources 211. All 4,830 event quests are served. Plan «Part E»
in docs/superpowers/plans/2026-11-28-events-i344-unserved.md (rulings R-E1..R-E9, user 29-11; R-E5 changed by the user).

| Record | Event | Quests | Notes |
|---|---|---|---|
| EV-1091 | KHIII Pop Quiz 1-10/10 (4th Anniversary, April 2020) | 10 | quest flag `quiz` (R-E1); the 10 boards redrawn from WW footage (approved 29-11) |
| EV-0889 | Damage Contest Returns! (August 2019) | 1 | HSC record, 2019 ceiling rule for the thresholds (R-E4) |
| EV-0980 | Damage Contest Returns! (December 2019) | 1 | as EV-0889 |
| EV-1182b | High Score Event (June 2020), HSC #61 | 1 | sibling of the CELEB EV-1182 (R-E3) |
| EV-0042 | Welcome to the Jungle (Jungle Book, 2016) | 2 | maps generated from khuxwiki; open all day (R-E5, user) |
| EV-1300 | Chasm of Challenges, row 209002 (September 2019) | 0 | `cumulativeRows` with the subset rule (R-E8) |
| EV-0931 | Swiftstrike Time Trial, row 200817 | 0 | own card for 741230; time rank rewards in I-352 (R-E9) |

- **EV-0042.** The original ran in 241 half-hour windows; like the other windowed missions it is open all day (user 29-11), one card
  per original day group. The {{chance}} Huge Shenaneggan drops the 5★ event medal x5 (khuxwiki only, label `wikiDrop`, R-E7).
- **Quiz boards.** The board scene plays before the quest (do not SKIP it on the bench); the answer is picked by walking into a portal.
- **Fix found on the bench: records with no end.** A record with `end: null` (EV-1300, EV-1089, EV-1093, EV-0941, EV-0956, EV-0998)
  was never «past» in calendar-util.js rowState (`null < shopFrom` is false), so it could not be kept and a saved keep stayed inert.
  Its end is now the last end of its rows, else its start day (as event-calendar.js currentCards); test row_state_no_end.
- **Cards made after the day groups.** make_event_banners.py must run after the last regen: EV-0042's 13 day-group cards
  (23248..23455) were numbered by regen 3, after the banner step, and showed the empty card until rerun with `--ids`.
- **Bench (resources 211):** EV-1091 Pop Quiz 1/10 (board, answer, Gift Shadow, 3/3); EV-1182b HSC #61 (thresholds as approved,
  3/3); EV-0889 contest on its Olympus map (3/3) and EV-0980's card; EV-0042 Mowgli & Baloo on the generated map (Jewels x30 and the
  medal paid); kept EV-1300 shows two cards (the first group and the last cumulative row) after the rowState fix.
- **Rerun order after `build_challenge.py`:** add_ev1266, add_i343_records, add_i344a_records, build_i344b, build_i344c,
  build_i344d, build_i344e, then patch_surprise and patch_seasonal.

## Unserved WW events, Part F: Hades Cups, Moon Gem Cups, Proud Leviathan, Daily Draw Tickets (I-344, 29 November 2026)

**Part F** serves 112 new quests (128 quest entries: EV-1537 lists EV-1536's 15 again). One quest is held. This takes the event
quests to 4,957 of 4,958, on master rev 413 and resources 212 (4,958 of 4,958 since the footage reading of 740249, below). The rulings are R-F1..R-F6 and R-F20..R-F26 (user 29-11) in the
plan's «Part F» section, docs/superpowers/plans/2026-11-28-events-i344-unserved.md. The records are private
(`tmp/events/i344/build_i344f.py`, file `i344f_2018_20.json`). All are served by type (EQ / GEM), so no census id was added to
`serve.censusIds`.

| Record | Event | Quests | Notes |
|---|---|---|---|
| EV-1536 | Hades Cup (September 2018) | 15 | JP maps, enemies at Lv 100 + addLevel (= the khuxwiki levels) |
| EV-1537 | Hades Cup Extended + Hades Paradox Cup (October 2018) | 30 | one card (donor row); shares the 15 maps of EV-1536 (equal drops) |
| EV-1538 | 3rd Anniversary: Hades Cup Returns! (April 2019) | 14 + 1 held | Event Coins feeder of board set 2019-04; Round 10/15 held |
| EV-1539 | Hades Cup + Paradox Cup (July 2019, 10M DLs) | 21 | no map survives: rebuilt from khuxwiki (Part D generator); two cards |
| EV-1091b | Hades Cup (April 2020, 4th Anniversary) | 15 | sibling of EV-1091 |
| EV-1268b | Hades Cup (September 2020, JP 5th Anniversary) | 15 | sibling of EV-1268 |
| EV-1533 / EV-1534 | Moon Gem Cup (June / October 2018) | 3 + 3 | GEM; EV-1534 is an Event Coins feeder of board set 2018-10 |
| EV-1532b | Proud Event VS Leviathan (May 2020) | 10 | sibling of EV-1532; the «special attacks of n or more gauges» rule |
| EV-1535 | Daily Draw Ticket Event (May 2020) | 1 | one-time objectives, as EV-0737 (R-F22) |

**Reused cup rows.** WW reran cup rounds by reusing the cup rows of an earlier run and retuning their curve knot in place to the new
level. The donated master (2021) therefore holds the last tuning of a reused row; the served EV-0931 and 2020-04 already show it.
Examples:
- 2020-09 Round 8 is July 2019 Round 9's pair at knot 1800;
- 2020-09 Round 5 is April 2019 Round 2's pair at knot 900.

Such rows are served as the master has them.

**The July 2019 pins** (label `cupRowVersion`):
- **Round 2/15:** the July cup pair 1907110011 Wizard + 1907010005 Blue Rhapsody, knot 200. It has the same composition as April's
  Round 2; the other candidate pair is a «squad» row.
- **Round 12/15:** Barrier Master 1907211534. It is the only July cup row of that enemy, reused by 2020-09 Round 11 at knot 3000.
  The four «unused» rows are not cup rows (6-knot curves).

**April 2019 Round 10/15 (740249): HP read from the original footage (29-11, served).** Its Fluttering x2, 1904111521, has no
stats row in any source. It was never reused and had gone from the master before 2021; online sources give no HP. The 2019 videos
of the round solve it: the game draws a number below each enemy's HP bar that equals **HP / 20,000** (minus 5 at full HP).
Calibrated in the same video on April rows that the donor master still holds unchanged: Eliminator 1904010249 (5e9 at Lv 3000)
shows +249995, Volcanic / Blizzard Lord 1904011540/41 (12e9 at Lv 3500) show +599995. The hits of the first medal confirm it:
each of the three numbers drops by exactly 6 x the hit's damage / 20,000. Round 10 (Lv 2500) shows +49995 on each Fluttering
(**1,000,000,000 HP**) and +59995 on the target (**1,200,000,000 HP**: the donor row 1904011527 holds the Sept. 2019 retune,
5.5e9 at Lv 2000 with a 15-attack counter; April had a 3-attack counter). User rulings 29-11: ATK/DEF of both = the target row at
Lv 2500 (21,250,000 / 312,500); the target at its April value as a row of its own, 1904211527, served on map 740249 by
`mapEnemySwaps` (Sept. 2019 keeps the donor row). The Fluttering row takes the kit of the 2019-04 Fluttering 1904011521 (model,
counter, poison and counterattack skills) with cup growth. A swap can now carry its own label (make-events.js); label
**hpCupFootage**. All 4,958 event quests are served. Rows: private `add_i344f_footage_rows.py`; build_i344f.py FOOTAGE (it ran
with `--replace EV-1538` once). The same reading also shows that the donor holds retuned values for other reused cup rows (Dual
Durandal 1904010271: 3.6e9 at Lv 3000 in April, 19e9 at Lv 2000 now).

**Rows 200615 / 200616** (2018-10-15..17) are test rows, dropped (R-F24). They have a test banner host, no notice, no mypage
banner and no census row, so they appear nowhere. Their stages are served by the 2020 runs.

**Lesson: KEPT copies after the cards.** Run `make_special_banners.py --section event` after `make_event_banners.py`, before any
login. The server answers a missing `<id>-kept.png` with the plain card, and the client caches it under the kept URL. On the bench,
the July 2019 cards then showed no KEPT tab until a card was loaded for the first time after the copies were made.

**Bench (resources 212):**
- Kept EV-1539: two cards. Round 2/15 (Wizard + 2 Blue Rhapsody, Lv 200, generated Coliseum map) and Round 12/15 (Ferry
  Reaper + Barrier Master, Lv 2800, the dusk Coliseum room) were each cleared 3/3.
- Kept EV-1537: the KEPT EVENT tab shows; Round 1/15 (Armored Archer, JP map) cleared 3/3.
- Kept EV-1532b: the rule «Only special attacks requiring 1 or more gauges allowed» is shown, the JP map loads and Leviathan
  Lv 500 is fought. The quest was given up: Leviathan absorbs magic damage and the bench deck is magic.

**Rerun order after `build_challenge.py`:** add_ev1266, add_i343_records, add_i344a_records, build_i344b, build_i344c, build_i344d,
build_i344e, build_i344f, then patch_surprise and patch_seasonal. Before `build_i344f.py`, run:
- `add_i344f_census.py`;
- `add_i344f_rows.py`.

`build_challenge.py` keeps the sibling rows 201224 / 202668 / 201583 in their parent only with `KHUX_CHALLENGE_KEEP_ROWS`.

## Unserved WW events, Part G: 2016-04..10 (I-344, from 30 November 2026)

Rulings R-G1..R-G9 (user 30-11) are in the plan's «Part G» section, docs/superpowers/plans/2026-11-28-events-i344-unserved.md.

**Drops (ruling 7, R-G7).** Row 200565 «Map AG1» (test row), the template rows 9100001..9100078 and the undated census rows
EV-1514..1528 have no record, so neither the Event Catalog nor any other page lists them: they are dropped with this note only,
no `reasonText` line (precedent: rows 200615 / 200616 of Part F).

**BOARD rows with khuxwiki quests add nothing:** EV-0126 is served as EV-0131, EV-0962 as EV-0966, EV-0839 / 0840 as EV-0847,
EV-0707 as EV-0712, EV-0096 as EV-0099, EV-0149 as EV-0153 (also EV-0087 as EV-0090, EV-0997 as EV-0998, EV-0870 as EV-0866,
EV-0701 as EV-0705 / EV-0790, EV-0265 as EV-0268); EV-0391 is not a worldwide event.

**Raid summon rows** of 2016-05..10 («Lure a ...», «Raid Level: Legendary! Don't Go Alone!», 12 quests) are raid content, not
event quests (R-G8): they go to the raid census check.

**Batch G2 (EV-0178 «Colossal Creatures Pt. 1-30», rulings R-G2 / R-G3).** No stage row of these quests survives, so the record
quests carry the khuxwiki values (label `wikiQuest`) on their JP 4.3.1 maps 66510..66800. «Complete within N turns» is objective
code 7 (dataType 2, num N), as the WW stage rows that say it (e.g. 742580, Proud Event VS Leviathan). The second half
(Pt. 16-30) opened two weeks after the event: a record quest may carry `openFrom` (a Pacific day after the record start), which
make-events.js copies to the index quest and event-calendar.js reads, as the `datesOf` quests.

**Part G summary (30 November 2026).** 5,152 of 5,152 event quests served (master rev 419, resources 218). Batches: G1 the 2016
exact events + HSC #2 (59 quests: EV-0002, EV-0009, EV-0018, the four Daily Challenge: Jewels runs EV-0007 / 0020 / 0033 / 0044,
EV-0051 with 8 rounds on same-level JP twins, EV-0030), G2 EV-0178 1st Anniversary (30, JP maps 66510..66800, AP / objectives /
rewards from khuxwiki: `wikiQuest`; «within N turns» = code 7 as donor row 742580, «within 1 turn» = code 28; Pt. 16-30
`openFrom` 2017-04-20), G3 2016-06..10-03 on generated maps (63), G4 the October 2016 data-hole events (42) and the 2016 Event
Coin boards (5 sets, 14 boards). Private drivers `tmp/events/i344/build_i344g.py`, `build_i344g2.py`, `build_i344g3.py`,
`build_i344g4.py`, `add_i344g_hsc.py`, `add_i344g4_boards.py` (rerun order: after build_i344f).
- **Original drop rows** (user 30-11): the 2016 reward tables keep the map drop rows at `stageId + k` (+0 page enemies, +1 target,
  +2.. a member named by an objective, coin rows by level); label `originalDrops`. EV-0048 / EV-0054 have no row anywhere (no
  drops). Every page member takes +0 (the original maps gave it to some members of a squad only: declared).
- **EV-0071**: Speed members on 16109172 (I-578, label `videoVersion`), the rest on 16102172. 16109172 is the Speed twin of 16102172 (private event
  enemies file): the original video ORZ57ZYTo3w (1:54-2:12) shows both Speed Spooks LV 500 with 8 HP bars and a quarter (the Magic row: 164,966)
  and the counters Power 1, Speed 2, Magic 2. Until I-578: the Oct. 2017 row 171029172 (81,737 HP, ATK 84,176), too strong in attack.
- **Fixes:** a data-hole entry whose served quests pay Event Coins by drops (coinDropsRebuilt or original coin rows) hands out
  its board set (EV-0074, EV-0090 Moana, EV-0153 had read noCoinSource; user report 30-11); make-game-tables.js leaves to
  make-events.js every reward row named only by event stage POI keys (generic rows had held 7 October quests).
- **Board card art** (user approved 30-11 in game): 23 blank boards got pictures, 11 JP 4.3.1 cards (2300001..04, 2300007/08,
  2300014, 2300038/39, 2200040) and 12 khuxwiki card pictures (Special Bonus #1/#2, Bonus Chip / Dale, Moana, Maui; label
  boardArt), sources in reference/board_art_2016, loc files in raid_loc/img/sphere_incentive_ev.

**Original drop rows, round 2 (30 November 2026, master rev 420, resources 219).** 31 Part 10b generated quests of
`hole_2016_18.json` (EV-0074, 0080, 0090, 0094, 0095, 0099, 0123, 0153, 0240) and EV-0042 now drop from their original
2016-17 reward rows (`stageId + k`, label originalDrops) instead of the rebuilt rows. Rows +2 and up only where pinned with
evidence (coin rows rising with member level: EV-0074 Mega-Shadow / Gigas Shadow / Gold Tricholoma +2..+5, EV-0094 Strange Tree
+2..+6, EV-0123 +2/+3, EV-0240 +2..+4; EV-0099 +2 the Gold Tricholoma; EV-0153 Advanced +2 the Huge Shenaneggan; EV-0080 +4 the
Gold Tricholoma; EV-0042 +4 the Huge Shenaneggan, which replaces the R-E7 wikiDrop row of the same contents). A special member no
original row can be pinned to keeps its earlier rebuilt row (EV-0080 I-307 5★ and chest medals, EV-0153 Shenaneggan coins):
those quests carry both labels. Left out: EV-0116 / EV-0125 (their rows pay reward type 32, in no row of our master). The board
sets of EV-0074 / 0090 / 0099 / 0153 / 0240 are still handed out. EV-0015's unreferenced rows 1500100..1500190 are not proven to
be chest rows: unused.
- **Private record patch #24**, after #23: `tmp\events\unbuilt\patch_original_drops.py` (+ frozen
  `patch_original_drops_rebuilt.json`); then `tmp\events\i344\build_i344e.py` (EV-0042) and the Part G drivers.

**Drop rows by enemy level (I-362, user ruling 01-12-2026).** EV-0059 «Happy Halloween (Power / Speed / Magic): Halloween Sora»
had only rows +0 / +1 served (Halloween Sora 1 % / 2 %); its rows +2..+5 (3 / 4 / 5 / 10 Event Coins, Halloween Sora 7.5 / 12.5 /
25 / 50 %) went to no enemy. They now go to the squads by level, higher level higher row (our inference, no source records which
enemy carried which row): the six page levels (Jack O' Lantern 25 / 50, Pumpkin Soldier 100 / 120 / 150 / 200) for four rows give
the four Pumpkin Soldier squads +2 / +3 / +4 / +5, the Jack O' Lantern squads keep +0 and the Jack O' Lantern target +1 (between
+0 and +2). Record phrase «drop rows by enemy level» -> label `dropsByLevel` (Details page line «The original drop rows, given to
the enemies by level: which enemy carried which row is not recorded»), beside `originalDrops`. Private table
`i344g4_table.LEVEL_ROWS`; rebuild with `build_i344g4.py --replace=EV-0059` (the other G4 records must stay equal).

## Catalog status fixes (30 November 2026)

- **Special Catalog, later weeks of the current period** (user 30-11): a VIP campaign week after this Shop week and a quest of the current period whose `from` is after this week said only «Coming in June 2019» / «This period, not this week»; they now say «Coming in <month> · Story Quest N» (or «· not reached in this version») from the same `unlockQuestOf` as the later periods (`special-pages.js comingStatus`).
- **Avatar Board Catalog, row progress icon** (user 30-11): every row with served boards ends its name with the icon of its PROGRESS chip: the gold crown (Completed), `unlocked.png` (In progress), the grey crown `todo.png` (Not started), the chip label as alt / title (`event-pages.js BOARD_PROG_MARK`); no served board, no icon. Page budget 130 KB (+3.2 KB).
- **Avatar Board Catalog, TYPE «drawTicket»** (user 30-11): a real board group (the five free «Draw Ticket» boards of 2019-03-29..05-06) missing from `BOARD_TYPE_OPTS`, so the chip showed the bare key; now «Draw Ticket Boards» (make-events.js label) with the new icon key `ticket` (the original Draw Ticket icon, the Shop's `draw` one; `recon/tools/special_icons.py`, run it again to make `ticket.png`).

## I-348 part 1: Tutorial Quests (02-12-2026)

The six permanent «... for Beginners» quests are served as census record **EV-1523 «Tutorial Quests»** (type EQ, served by type,
no `serve.censusIds` line). Built, dry-regenerated; live regen and bench pending.

| Stage | Quest | Lv | World / room | Objective rewards (donor row) |
|---|---|---|---|---|
| 78510 | Equipping Medals for Beginners | 5 | Dwarf Woodlands, Dwarf's Cottage | Louie 6★ x5, Moogle 5★ x5, Moogle 3★ x10 |
| 78520 | Skills for Beginners | 10 | Dwarf Woodlands, Path to the Mine | Scrooge 5★ (Attack Boost II LV 15), Scrooge 5★ (Defense Boost II LV 15), Scrooge 3★ (Poison LV 10) |
| 78530 | Status Effects for Beginners | 15 | Wonderland, Curious Room | DiZ 5★, Huey & Dewey & Louie 6★, Moogle 6★ |
| 78540 | Traits for Beginners | 20 | Dwarf Woodlands, Dwarf's Cottage 1st / 2nd Floor | Donald B 6★, Donald B 6★, Cid 10 6★ x2 |
| 78550 | Special Attack Bonuses for Beginners | 25 | Daybreak Town, Rooftop | Donald B 6★ x2, x2, x1 |
| 78560 | Nova Attacks for Beginners | 30 | Olympus Coliseum, Coliseum | Magic Mirror 6★ x2, x2, x1 |

- **Sources.** Donor evStage row 210000 (category 3, type 3, stage range 78510..78560, every weekday, 2017-04-06 07:00 UTC to
  2037) and the donor stage rows (objectives, rewards, 30 Jewels first clear, AP 0, music, raidBoss, before scenes 1800001..1800009),
  on the JP 4.3.1 maps 78510..78560 (all complete, no stub). The khuxwiki pages agree on level, world, room, target, enemies and
  rewards (the «Version 2.6.0+» tab of Equipping Medals for Beginners); one wiki typo («Collect 150 or Lux»).
- **Window.** 2017-04-06 (WW update notes 27489: «Tutorial Quests have been added») to 2021-06-29, the last day of the game (notice
  74823: «Tutorial Quests: will continue until the end of service»; the end of the permanent avatar boards). One card, listed every
  Shop week from April 2017; the Event Catalog shows it once, under 2017. Details (user ruling 02-12): the WW update notes 27489
  (the record's `notices`, build_i348a.py; the census row has none), so evStage 23563 has detailUrl `/web/event/notice/23563`.
- **Medal rewards with a skill (make-events.js `questSubs`, test `objective_reward_skill`).** A record reward {skillId, skillLv,
  skillType} is written in submissionSkillType / Id / Lv, as the donor row; server.js gives the medal that skill (as the Special
  quests). A skill the master does not have holds the quest (rewardItemMissing). The three donor skills are ours by id and name.
- **Base master row 78510 (make-events.js `ownStubRow`, test `base_stub_row_of_the_quest`).** The base master (stage_base.json)
  keeps the WW row 78510 «Equipping Medals for Beginners» (stageKind 2, no scenes), listed by no evStage row. It made the record a
  «raid or Special» quest and its map key «used». A master row with the quest's own stage id and name that no evStage row lists is
  now the quest's own original row; a listed row, or one of another name, still holds the quest.
- **Deviations (Notices, «Event Quests: how they work» › Tutorial Quests).** Scene boards from screenshots (below); AP 0 for the whole window (notice 49535: no AP from 2019-01-24; the earlier AP is unknown, khuxwiki
  «ap=???»); Equipping Medals for Beginners pays the 2.6.0+ Medals also before that version (khuxwiki: Mythril Crystal x5 / Gem x5 /
  Stone x10); the raid boss each quest could summon until 2019-01-24 (`raidSummonLater`, Behemoth / Trickmaster / Darkside / Guard
  Armor) is not summoned, as for every event quest.
- **Scenes (user ruling 02-12: served in English).** The nine before scenes 1800001..1800009 are not dialogues but picture boards:
  each is the 320-byte picture script of the quiz boards (byte-identical to `1900501` with the picture 38001..38009: slot 5008,
  hold picture 30300, music 501000810). The worldwide files existed (SEQ and NPC names in the 2018 WW container index,
  `bundle2016/names.tsv`) but their data is in none of our sources (WW 4.3.1, 2016 package, IPA 4.3.1 / 4.4.0, donor packages);
  JP 4.3.1 has the scripts and the Japanese pictures. khuxwiki has a screenshot of every worldwide board («<Quest>[ n]
  Walkthrough.png», 2340x1080, 18-06-2021, in drama order), so no translation was needed: private
  `tmp/events/i348/scenes/build_scenes.py` registers each screenshot on the JP picture (scale ~1.6906, offset ~(250, -13), fitted
  by minimising the grey difference; the WW boards use other battle shots than the JP ones, the frame and art match) and pastes
  the board (118..1018 x 58..582) into the JP picture; outside it (black margin, the screenshot's SKIP) stays JP. Boards and
  manifest in `tmp/events/i348/scenes/boards` (private). `make_quiz_dramas.py` serves them from the plan's new `scenes` section
  (original ids; the JP script must equal the template with the picture, else it stops) and lists the ids in
  `stage_gen\event_dramas.json`; make-events.js `sceneDramas` (event_config.json, label `sceneScreenshot`; ids must be the quest's
  own before ids and in KHUX_EVENT_DRAMAS, else the run stops; test `scene_dramas_served`) puts them back on the stage rows
  instead of `dramaOff`. Live order: make_quiz_dramas.py (pack + list) before the master regen, then resources -Append.
- **Records.** Private driver `tmp/events/i348/build_i348a.py` (idempotent, its own file `i348_2017.json`; rerun after
  build_i344g4.py in the rerun order).
- **Dry regen** (make-events.js on copies, maps counted as imported): 968 entries, 5,158 of 5,158 quests served; +6 stage, +1 evStage
  (23563), +0 reward, +0 enemy; no other entry changed. Card: the original banner (key of the donor row), fetched. Second dry regen
  (scenes + Details, 02-12): only the six stage rows (beforeDramaId 1800001 / 1800002-3 / 1800004 / 1800005 / 1800006-7 /
  1800008-9) and evStage 23563 (detailUrl) change; EV-1523 labels raidSummonLater + sceneScreenshot, noticeIds [27489].

## I-348 part 2: Training Stage (02-12-2026)

The twelve permanent quests of the **Training Stage** («Test Your Strength!», WW notice 44154) are served as census record
**EV-1540 «Training Stage»** (type EQ, served by type). Built, dry-regenerated; live regen and bench pending.

| Stages | Quests | Lv | Training enemy (Lv 5000) | Target (Lv 5) |
|---|---|---|---|---|
| 733110-733130 | Single Ground Enemy: Power / Speed / Magic | 5 | Pink Agaricus 180911553 / 180921553 / 180931553 | Shadow / Soldier / Candy Apple |
| 733140-733160 | Single Aerial Enemy: Power / Speed / Magic | 5 | Emerald Sonata 180911503 / 180921503 / 180931503 | Red / Yellow / Blue Gummi Copter |
| 733170-733190 | Multiple Ground Enemies: Power / Speed / Magic | 5 | Pink Agaricus x3 (same ids) | Ratty Rat Trio 180912504 / 2504 / 180922504 |
| 733200-733220 | Multiple Aerial Enemies: Power / Speed / Magic | 5 | Emerald Sonata x3 (same ids) | Red / Yellow / Blue Copter Fleet |

- **Sources.** One donor evStage row lists these stages: 209100 (category 2, type 3, range 733110..733220, every weekday,
  2018-09-01 07:00 UTC to 2037, detailUrl notice 44154, banner oJJENRHYr). The assessment's «733110-733320» and the audit's «8 run
  rows» were wrong: 733300..733380 are «Take No Damage» (row 200624, EV-0550, already served) and no other donor row lists
  733110..733220. The twelve donor stage rows are equal but for the name: AP 0, no first-clear item, no continue (disableContinue 1),
  three «Complete without having to continue» objectives paying Moogle 1★ x1 each, raidBoss 1010 (Darkside), world 1, music
  501005001 / 501005002. Maps: JP 4.3.1 733110..733220, all complete, one room DG_0200_27_00 (khuxwiki «Corridor of Darkness»);
  the training enemy on the right (drop row 62250; the two extra ones of the Multiple stages drop nothing), the target on the left
  (drop row 62200). The khuxwiki pages agree on level, world, room, AP («zero»), target, objectives, rewards and enemy counts.
- **Enemies.** Eight ids are in no master of ours: the six training enemies (Pink Agaricus / Emerald Sonata, one per attribute, HP
  800,000,100,000 at every level, one «Attack» skill each) and two Ratty Rat Trio of their own attribute (Power 180912504, Magic
  180922504). Their donated WW rows (ReLux Team) go into the private event enemy file (`tmp/events/i348b/add_i348b_rows.py`, the
  add_i344f_rows.py procedure, models 1553 / 1503 / 2504 already drawn; attacks 1553020 / 1503050 added), merged by the regen
  (KHUX_EVENT_ENEMIES=1). All rows pass the WW 4.3.1 master schema (hp int64).
- **Window.** 2018-09-01 (notice 44154, «Starting Date Sep. 1, 2018 7:00 (UTC)») to 2021-06-29, the last day of the game (the same
  notice, updated 2021-02-25: «this event will continue until the end of service»), as EV-1523. Details: notice 44154.
- **Census.** The notice was filed «other / misc» by the catalogue (E44154-1) and had no census row: new private row EV-1540
  (`tmp/events/i348b/add_i348b_census.py`, the I-344 Part F pattern).
- **Deviations (Notices, «Event Quests: how they work» › Training Stage).** The enemy HP is the donor's (the last version): notice
  44154 says the HP was adjusted on 2019-03-07 and 2019-07-11, the earlier values are in no source; served for the whole window. The
  raid boss the clear could summon until 2019-01-24 (label `raidSummonLater`) is not summoned, as for every event quest. The
  Notices also say that the Training Stage is not our **Training Grounds** (stage 970000, the Game Catalog banner), which stays.
- **Records.** Private driver `tmp/events/i348b/build_i348b.py` (idempotent, its own file `i348b_2018.json`; the eight run rows are
  frozen as «not in our master», so a rerun after the live regen stays equal; rerun after build_i348a.py in the rerun order).
- **Dry regen** (`tmp/events/i348b/dry`, make-events.js on copies with and without the record, maps counted as imported, the eight
  rows added to the copied enemy table): 969 entries, 5,170 of 5,170 quests served; +12 stage (4005414..4005425, stageBinId =
  donor stage id, AP 0, disableContinue 1, objectives as the donor, no first-clear item, music 501005001 / 501005002), +1 evStage
  (23564, category 2, type 3, detailUrl `/web/event/notice/23564`), +0 reward; no other entry or row changed. EV-1540 label
  raidSummonLater, noticeIds [44154]. Card: the original banner (key oJJENRHYr), fetched.

## I-348 part 3: «Raid Time!» rows of EV-0570 (02-12-2026, read-only, nothing to build)

The four stages 734111-734114 «[Advanced / Intermediate / Beginner / Epic] Raid Time!» are **not Org. XIII event content**:
they are the weekly raid quests of January 2021, already served by our raids.

- **Why they look like EV-0570.** Donor evStage 200637 (Returning Organization XIII, 2018-09-24..10-01) lists its stages by a
  range, 734110..734280 (the 18 Mega Challenge quests, one every 10 ids). In January 2021 the free ids between them were reused
  for raid quests (734107..734114): 734111..734114 fall inside that range by accident. Notice 44506 has 18 quests; `stagesLeftOut` of EV-0570
  already drops the four.
- **What they are.** Each is a plain weekly «Raid Time!» quest (stageKind 2, the standard objectives: 1 turn / no continue /
  time, reward type 16 x5), whose `raidBoss` is the raidSetting of its tier. Donor evStage rows listing them (eventCategory 2,
  eventType 2, the raid rows): 734111 / 734112 / 734113 = raidSetting 201702 / 201703 / 201704, Lion Headliner Advanced /
  Intermediate / Beginner (HP 400,000,000,000 / 150,000,000,000 / 150,000,000), row 10316, 2021-01-01..01-11, beside
  734108 (Epic, 201700) and 734109 (Legendary, 201701); 734114 = raidSetting 201800, Trident Tail Ω Epic
  (HP 999,999,999,999), row 10317, 2021-01-11..01-18, beside 90020212..90020215. AP 90 (5 for 734114) is the raid quest AP
  of the time (90 outside the raid hours from 2019-02-01, [raid notes](raid.md)), not an event quest cost.
- **Ours.** make-raid.js serves both weeks with every tier and the same HP: WW-W-2021-01-01 (Lion Headliner, Beginner..Epic,
  stages 980250-980254) and WW-W-2021-01-11 (Trident Tail Ω, Beginner..Epic, 980255-980259), questAp [0, 5, 90] / [0, 5].
  Serving the four rows as event quests would duplicate those raids with a 2018 date they never had. Proposed: close part 3
  with no build (user to confirm).

## I-348 part 5: Proud / Proud+ Quests (04-12-2026)

The 48 permanent **Proud / Proud+ Quests** (16 per attribute, «Proud Quest: Power / Speed / Magic LV 45 .. 500»; not the story
Proud Mode of make-proud.js) are served as three records, one card each (user rulings 04-12-2026). Built, dry-regenerated; live
regen and bench pending.

| Record | Donor evStage | Stages | Banner |
|---|---|---|---|
| EV-1518 «Power Proud+ Quests» | 211000 | 79010-79097 | 9lIuNA8jz |
| EV-1519 «Speed Proud+ Quests» | 211001 | 79110-79197 | 9lIpNmLCL |
| EV-1517 «Magic Proud+ Quests» | 211002 | 79210-79297 | 9lIONzU22 |

- **Sources.** The donor evStage rows (category 3, type 3, by range, 2017-02-23 08:00 UTC .. 2019-09-01 06:59:59, every weekday,
  detailUrl notice 25826; no other donor row lists these stages) and the 48 donor stage rows (objectives, rewards, first clear 30
  Jewels, raidBoss, music; AP 0); the JP 4.3.1 maps 79010-79297 (all complete). Rewards: titles 16001-16012, Avatar Coins,
  Power / Speed / Magic Gem, Sun Gem, Chip / Dale / Cid / Huey medals, all ours by id and name. The khuxwiki pages agree on level,
  world, AP, jewels and (but for spelling) targets; recorded conflicts: Power LV 45 objective 3 (2016 Orichalcum, donor Huey 6★),
  LV 430 Sun Gem x1 (wiki) / x2 (donor), the LV 495 objectives (wiki «Complete without having to continue»), one enemy name
  spelling; the donor is served. Room names from khuxwiki (our area list has none or a wrong one for 4 rooms).
- **Census.** The undated khuxwiki rows EV-1517 / 1518 / 1519 (dropped 28-11 with EV-1514..1528 as served duplicates: they were
  not) are dated 2016-04-07 .. 2019-09-01 with notices 25826 / 25358 / 49535 / 17717 (private `tmp/events/i348c/add_i348c_census.py`).
- **Enemies.** Four ids in no master of ours: 1609110097 Ringmaster, 17011233 / 17012233 Wandering Spook, 10245 Jack in the Box;
  their donated WW rows go into the private event enemy file (`add_i348c_rows.py`, the add_i348b_rows.py procedure, models drawn).
- **Window (ruling 1).** The record runs 2016-04-07 (LV 45 / 90 / 140, «available from start») to 2019-09-01 (notice 25826 update:
  ending Aug. 31, 2019 11:59 p.m. PT); the later quests open on their EN release day (quest `openFrom`): LV 280 2017-02-09 (notice
  25358), LV 400 2017-02-23 (notice 25826), then 410 03-09, 420 03-23, 430 04-06, 440 04-20, 450 05-11, 460 05-25, 470 06-08, 480
  06-22, 490 07-06, 495 07-20, 500 08-10 (khuxwiki series pages; Power and Speed agree, the Magic page gives LV 495 on July 22, a
  Saturday: 07-20 served, conflict recorded). No notice of each two-week release is in our notice texts.
- **After the end (ruling 2).** Out of the Shop weeks after 2019-09-01 like every finished event; the Event Catalog offers Keep
  (calendar-util.js rowState «can», checked on the dry index). No new mechanism.
- **AP by period (ruling 3).** Record quest `ap` = the AP at release (khuxwiki «cost N AP prior to February 23, 2017»: 15 / 28 / 35
  / 40 for LV 45 / 90 / 140 / 280; LV 400+ released at 10) and `apPeriods` [{from, to, ap}]: 10 from 2017-02-23 (notice 25826), 0
  from 2019-01-24 (notice 49535) to 2021-06-29 (kept plays). `make-events.js apPeriodsOf` checks them (days in order, not
  overlapping, AP 0..ap) and copies them to the index quest; the stage row keeps the AP at release. `make-campaigns.js
  apPeriodKinds` serves each period as AP rows (type 7, explicit lists) on every Pacific day of it, power 0 for 0 AP, else the
  largest power whose client rounding gives exactly the period's AP (15 -> 6666, 28 -> 3571, 35 -> 2857, 40 -> 2500). The client
  shows and the server charges that AP (campaigns.js, as every AP Bonus Time). Days with an original «0 AP!» event campaign keep
  0; the April 2016 «Half AP» event campaign halves the launch AP (both original). Tests: test-make-events ap_periods_to_index,
  test-make-campaigns (AP periods block).
- **KIND.** event-kinds.js: «Proud+ Quests» -> boss (Boss Battles, with the Proud Event bosses).
- **Beginner Missions (ruling 5).** `beginner-switch.js`: conditionId 38 («Complete event "Proud Quest" of all attributes x 1 /
  x 10», rows 1013 / 1014) counts every clear of a Proud+ quest (counter proudEvent); from the Story day 2019-09-19 (the Shop week's
  first day) rows 1035 / 1036 «Complete event "Tutorial" x 1 / x 6» (conditionId 45, counter tutorialEvent, same sortId) replace
  them, flagged as completed (received or reached) when the old row was (notice 25826 update). make-beginner-missions.js writes
  the two rows (36 Beginner rows). Tests: test-beginner-switch.js (pure + server wiring on a fixture index), test-beginner.js.
- **Notice 17717 prize (user 04-12: served).** Timeless River Mickey 5★ for clearing any LV 140 Proud Quest: campaign
  `proud-timeless-2016` in campaign_gifts.json, new condition kind `quest` (stage names -> ids, cleared = player.stageScores).
- **Not served.** The «sequential order» unlock of notice 25826 (no server rule; every listed quest playable).
- **Deviations (Notices, «Event Quests: how they work» › Proud+ Quests).** AP applied as an AP Bonus Time; names and banners of the
  last version (2019, «Until Aug. 31!») for the whole period; donor rewards for the whole period (LV 45 Orichalcum of 2016); no
  sequential unlock; the raid boss of the clear not summoned (general line).
- **Records.** Private driver `tmp/events/i348c/build_i348c.py` (idempotent, its own file `i348c_2016.json`; the four enemy rows
  frozen as «not in our master»; rerun after build_i348b.py in the rerun order).
- **Dry regen** (`tmp/events/i348c/dry`, make-events.js on copies with and without the records, maps counted as imported, the four
  rows added to the copied enemy table): 1,164 entries, 5,218 of 5,218 quests served; +48 stage (4005426..4005473, stageBinId =
  donor stage id, AP 15 / 28 / 35 / 40 / 10), +3 evStage (23757 / 23758 / 23759), +4 enemy, +0 reward (the 11 drop rows
  79010 .. 79240 of the map POI come with the live import + second regen); no other entry or row changed. Campaigns on the dry index:
  the period rows give 15/28/35/40/10 AP until 2017-02-22, 10 from 2017-02-23, 0 from 2019-01-24. Cards: the three original
  banners, fetched (private `tmp/events/i348c/cards`).

## I-348 part 6: Adamantite Ore Challenge (04-12-2026)

User ruling 04-12-2026: the **Adamantite Ore Challenge** (Special quests SQ08, «<Keyblade> Pt. 1-5», 45 quests) is served again
with the rewards of the donated 2021 rows, reopening the 30-10 removal («Adamantite Ore feeds no keyblade upgrade in 4.3.1»: the
2021 rows pay Dewey 6★ instead). Mythril Madness stays removed: the 2021 master has no Mythril Madness row (only the 1.x rows
71010-71030, whose rewards are Mythril materials), so the reason for its removal still holds. Built, dry-regenerated; live import,
regen and bench pending.

| Keyblade | Entry (evStage) | Stages (map keys) | Day from 2016-10-03 |
|---|---|---|---|
| Lady Luck | adamantite-lady-luck (7091) | 970910-970914 (60410-60414) | Thu |
| Treasure Trove | adamantite-treasure-trove (7101) | 971010-971014 (60420-60424) | Tue |
| Three Wishes | adamantite-three-wishes (7094) | 970940-970944 (60430-60434) | Wed |
| Starlight | adamantite-starlight (7095) | 970950-970954 (60440-60444) | Fri |
| Olympia | adamantite-olympia (7096) | 970960-970964 (60450-60454) | Mon |
| Divine Rose | adamantite-divine-rose (7097) | 970970-970974 (60460-60464) | Sat |
| Moogle O' Glory | adamantite-moogle-o-glory (7098) | 970980-970984 (60470-60474) | Sun |
| Stroke of Midnight | adamantite-stroke-of-midnight (7099) | 970990-970994 (60480-60484) | Wed from 2017-04-06 |
| Fairy Stars | adamantite-fairy-stars (7100) | 971000-971004 (60490-60494) | Fri from 2017-10-05 (rebuilt) |

- **Sources.** Stage rows 60410-60494 of the donated 2021 master (ReLux Team) in the private extract
  `private\donations\relux_2026-11\verified\adamantite_2021.json` (`_provenance`; driver `tmp\i348a\build_adamantite_extract.py`):
  objectives and rewards (objective 1 Dewey 6★ x1 / x1 / x2 / x3 / x4 by part, Pt. 1 and Pt. 5 a title «Adamantite Quest Reward»,
  20 Avatar Coins for «Equip the %s Keyblade»), first clear 30 Jewels, room, music; the 65 drop rows 60410-60478 the maps name
  (2021 values: 60430 / 60431 have Moogle 3★ / Louie 6★ where the 1.x rows had Mythril Stone / Crystal). The 1.x master gives the
  AP of 2016 (20 on every row) and the schedule (evStage rows 104-147); the JP 4.3.1 maps give target and level (card level
  120-160 for the 2016 series, MOG 140-220, Stroke of Midnight 140-260, Fairy Stars 150-350). The 2021 master has no evStage row.
- **Maps.** The original JP 4.3.1 maps, imported with `recon/tools/import_event_stages.py` on the list `make-special.js --donor-maps`
  (output `stage_gen\special_stages`: report.json + stage_poi_events.json, the files copied into `stage_gen\files\stage` with
  `--stage-dir`). Stage row `stageBinId` = the original stage id (the client loads `mappoi_stg<stageBinId>`); `server.js poiStageId`
  reads the POI of that key (`special.originalMapKey`); `make-special.js` merges the POI into `game_data/stage_poi.json` and writes the
  drop rows (special.json `own.poi` / `own.reward`, dropped first by the next run). No generated map for these quests. Dry import:
  44 of 45 imported; **60484 «Stroke of Midnight Pt. 5»** is left out until the Ringmaster row 1609110097 (also needed by part 5) is
  in the master.
- **Rulings (04-12, builder's calls with reasons, to confirm).**
  - Dates: the original weekly rotation 2016-05-27 .. 10-02 (37 week versions `rules.donorWeeks`, ids 7110-7146 = 7110 + row - 104,
    each listing the parts of its 1.x row: Pt. 1 only at first, Pt. 1-5 from 2016-08-22), then the fixed weekday rotation of notice
    21483 from 2016-10-03 to the end of period 2 (Ver 2.6.0 removed them on 2018-05-25, notices 40371 / 40729). Stroke of Midnight:
    Wednesdays from 2017-04-06 (notice 27148). Fairy Stars: no notice or row dates its Adamantite quest (notice 33002 only says the
    keyblade uses Adamantite Ore): Fridays from 2017-10-05 like its Keyblade Materials quest (rebuilt).
  - Week versions share the stage rows of their keyblade's daily entry (the original reused stage 60410 in every week): objectives
    and first clear are paid once. They are never kept on their own (replacedBy = the daily entry, which holds every part). The
    Special tab follows the Story's Shop week, so a Shop week straddling two original weeks lists the keyblades of both.
  - AP 20 for all 45 (the 1.x value of 2016-2018; the 2021 rows say 0, a value written after the quests were removed). khuxwiki
    says 10 for Treasure Trove Pt. 1 and Fairy Stars Pt. 1; the 1.x master contradicts it for Treasure Trove, so 20 everywhere.
  - Levels: those of the original maps (nothing to choose). Raid boss 0 (no raid summon, as every event quest).
  - VIP: the Weekly Jewels Extravaganza did not open the Adamantite challenges on other days (catalogue SQ08, khuxwiki): entry flag
    `vipUnlock: false` (special.lockOf); a kept quest opens every day, as the other kept weekday quests.
  - «Equip the %s Keyblade» (submissionRequire 25, idType 5): the donor ids 1000 .. 14000 are our keyblade ids (same table); code 25
    is already served on story and event rows and was benched ticked on an event quest («Equip the Starlight Keyblade»).
  - Banner: the one original «Adamantite Ore Challenge» banner for all nine (the per-keyblade khuxwiki banners are not on disk).
- **Dry regen** (`tmp\i348a\dry`, make-special.js on a copy of master_data with the dry import): +44 stage rows, +46 evStage (9
  entries + 37 weeks), +64 reward rows 60410-60478 (60424 already written by make-events.js for an event map: same contents), +44
  POI keys; special.json 411 -> 457 entries (the removed `adamantite` entry replaced); a second run changes nothing. All map reward
  rows, objective medals / titles and keyblade ids resolve.

## Assessment of I-348 / I-352 / I-359 (02-12-2026, read-only)

- **I-348** (donor WW master + JP 4.3.1 maps): «for Beginners» evStage 210000, 6 stages 78510-78560, maps 6/6 (S);
  Training Stage evStage 209100, **12** stages 733110-733320 (Single/Multiple x Ground/Aerial x P/S/M), maps 12/12, no first
  clear reward (S-M; beside or instead of our Training 970000?); EV-0570 Raid Time!: 4 stages 734111-734114 not served
  (useAp 90, raidBoss 201702-201800, maps 4/4; how a raidBoss stage fits our raids is unchecked); Proud+ P/S/M evStage
  211000-211002, 48 stages 79010-79297, maps 48/48 (M; where and when to serve); 2016 keyblade quests: 35 stage rows, maps
  35/35, no evStage row (dates from notices / wiki, M); Daily Challenge Cid / Chip & Dale 2016 (rows 870-876): no map found,
  probably covered by the served Daily Challenges; weekly VIP 2020-12..2021-03: special.json already serves VIP weeks to
  2021-02-22, ~82 (week, quest) pairs unmatched, to re-check against the permanent VIP periods before building.
  Order agreed with the user: Beginners, Training, Raid Time! first.
- **I-352**: the five Swiftstriker records are served; no time ranking. Time objectives are code 37 (client-evaluated); the
  /stage/clear body has `conditions["37_0"]`, growing with the run length (unit unverified: bench it with a stopwatch).
  Needs a best time per censusId (as hscBest), thresholds from the original borders (notice 58019, 46979), Present at the end.
- **I-359**: TYPE filter = census type; EQ (348 entries) is the group to split by kind (name rules + per-censusId overrides,
  a KIND chip group); kind list to agree with the user (khuxwiki Event list categories).

## I-371: corner spawns in generated maps (02-12-2026)

- **Report.** «Challenge Accepted (Speed): Beginner» (EV-0068, stageId 4005385, generated map, layoutSource khuxwiki): the Soldier
  group, the Flower Rider and 3 chests bunched in one corner of «Morning Dew Grove: Upper Level» (WL_0002_00_00).
- **Root cause.** WL_0002_00_00 is a room of islands: its collision bitmap has 12 separate walkable pixel components (14 even
  without the 16-unit reach erosion), joined in game only by the room's internal jumps (`_jmp.bin`, 52 arcs). `gen_story_maps.py`
  `walk_grid` ignored the jumps and kept the biggest island alone (the top-right one, 117 of 282 grid points, x 2800-3440,
  y 560-960), so the start, all 8 enemies, the 5 chests and the exit of part 0 were all placed there. The original maps of the
  room (JP 66580 / 715030 / 740144 / 735910) spread their enemies over all the islands and start on the bottom one.
- **Jump record format** (checked on WL_0002_00_00): `JMP`, n, 0, 0, then n records {cell, k, k x (x1, y1, x2, y2, h)} of int32.
  `cell` = row * cols + col of the CHP grid (`_chp.bin` header `CHP`, cols, rows; cells of W / cols = 60 units) where the player
  **lands**; (x1, y1) = the take-off point; (x2, y2) / h = the arc (apex, height), not the landing: 22 of 52 arcs end > 100 units
  from any walkable pixel while every landing cell holds one. Joining take-off component -> landing-cell component, all 12
  components of WL_0002_00_00 become one area. Note: `validate_maps.py --jmp` and `gen_tours_v2.py` read (x2, y2) as the
  landing, which misses some links (not changed here).
- **Fix** (`gen_story_maps.py`, config key `jumps`, default on for a run with `events`, off otherwise, so story / Special /
  raid maps stay byte for byte): `room_jumps` reads the arcs, `pixel_comp` gives one label to the components that reach each
  other both ways by jumps (strongly connected: no placement on a one-way ledge), `geodesic` crosses the jumps (cells step only
  within one island), and `walk_grid` uses every jump-joined island with grid points, the walk starting at the leftmost point of
  the biggest island. Test: `test_gen_story_maps_events.py` (island room: >= 3 islands, >= 1500 x 1000; `jumps: false` -> one
  island as before).
- **Scope** (all 929 generated event maps regenerated into `tmp\i371\new`, compared with the old code's output, which equals the
  served files): 145 part files of 114 stages change (map binaries only: report and POI identical); 77 parts of 76 stages now use
  more islands than before, in 14 jump rooms (OC_0002_00_00 16, DW_0004_00_00 14, DB_0003_00_00 11, OC_0005_00_00 7,
  WL_0002_00_00 6, DW_0004_01_00 5, OC_0007_01_00 4, ...), among them the 5 others on WL_0002_00_00 (Marluxia IV 4003325,
  Mowgli & Baloo 4005084, Challenge Accepted (Speed) Intermediate / Advanced / Legendary 4005389 / 4005393 / 4005397). The other
  changed parts move within one area (walking distances now cross jumps) or are parts of a changed multi-part stage (exit route).
- **Verification.** 4005385 part 0: before 8 enemies + 5 chests in x 2920-3440, y 600-960 (1 island, bbox 158,400 units^2);
  after x 320-3320, y 640-2000 on all 5 islands with grid points (bbox 4,080,000, x25.8); the exit moves to the bottom island
  (1760, 2120). In the 223 parts of the 114 changed stages every enemy, chest and exit is in the jump-joined area of its part's
  entry. Room bbox ratios (new / old, median per room): WL_0002_00_00 25.8, OC_0005_00_00 38.5, DB_0003_00_00 8.7,
  DW_0004_00_00 8.6, OC_0002_00_00 6.8, OC_0007_01_00 5.7.
- **Serving.** `build-resources.ps1 -Append` runs the event map generator itself (event_gen_cfg, no `jumps` key -> on), so the
  next -Append version carries the 145 changed parts; no master regen is needed (report and POI unchanged).

## Generated maps from the original rooms (I-393, 04-12-2026)

Tester reports on build 2026-12-04.1716 (Zootopia «Going the Distance» R1 «Open all treasure chests» with no chest, R15 start and
exit, Wonderland exits, an exit where none should be, spawning on an enemy). Audit of the 929 generated maps (private
`tmp\genmaps_audit`, re-runnable): 24 quests with a chest objective and no chest, 47 with an enemy inside the hitRadius of a start
or arrival, 98 multi-part quests with misplaced exits, 274 starts away from every original start. User decisions 04-12:

- **One-area entries** (make-events.js genAreasOf with one area, 486 maps) go through `build_event_areas` like the multi-area ones:
  their chests, khuxwiki chest codes, kinds and layout were dropped by the old one-part path (Going the Distance R1, R8, R14).
- **Chest objective held**: make-events.js holds a generated quest with «Open all treasure chests» (code 17) whose entry has no
  chest (`mapUnusable`, «a generated map has no chests for ...»): EV-0204 / EV-0298 Daily Challenge (their pages list none).
- **Keep-out**: no enemy within max(hitRadius, 200) of the start and of every arrival (`START_KEEP`, `keep_levels`): the exits'
  `KEEP_OUT` shrinks first; a pool of fewer than 12 points is accepted down to 3; then the entry radius falls to 160 / 110. Layout
  points stay where the layout puts them. Flat entries: `build_part(keep=...)`.
- **Original starts, doors and arrivals** (`recon/tools/orig_room_points.py` -> `stage_gen\orig_room_points.json`, local, read
  once from the JP 4.3.1 maps: 4,505 maps, 354 rooms, 812 room chains; `gen_story_maps.py` config key `orig_points`, set by
  build-resources.ps1, which builds the file when missing). Start of area 0: the start of an original map with the same room chain,
  else the most common start of the room (with its facing). Areas R -> D: the most common original door of R toward D and its
  arrival in D (R -> R for a repeated room); the way back of a backExits map the same way; branch doors distinct (HUB_GAP).
  Without one, the world_links.json doors (arrival ~240 inside from D's door toward R); the old rules (leftmost walk point,
  farthest point) only where neither exists. A candidate counts only if it lies in the room's walk component (a door snapped at most
  150): an original door on a part of the room our collision file does not join to the walk component is skipped. Report keys
  `start` (layout / original / rule), `doors` (per forward edge: layout / original / world_links / rule), `backDoors`.
- **CAUTION teams**: the khuxwiki {{caution}} rows (pre-emptive strike teams) become genAreas groups `caution: true` (private record
  patch #26 `tmp\events\genmaps_fix\patch_caution.py`, 71 areas of 49 quests, 1 area unmatched: EV-0182 705260 Entrance, its rows
  differ from the record's groups); make-events.js genAreasOf writes the area's `kinds` (2 per caution group, 0 otherwise) and
  `targetKind`; build_event_areas writes them on the squad record +0x18 (layout kinds still win). «Hidden» rows are not done.
- **20 maps from the JP originals** (private record patch #25 `tmp\events\genmaps_fix\patch_genmaps_originals.py`, sources
  `tmp\genmaps_sources`): own JP STG + part 00 = the byte copy of the identical JP part (dedup stub; import_event_stages.py
  partSources). EV-0410 [Power] R1-R4 <- 718750_00, [Speed] R1-R4 <- 718800_00 (their own STG targets Werewolf 18011505 / Blitz
  Spear 18011523 replace Behemoth Ω / Gargoyle of the JP twin maps 719750 / 719800, decision 2), [Magic] R1 / R2 / R4 <- 718850_00
  (Blizzard Lord 18011541; generated before); EV-0051 Trials 63880 ... 64000 (jpTwin before) and EV-0986 741501 <- 741500_00: label
  mapPartShared; EV-0051 63910 / 63960: two parts of the same room fit, the nearer quest's (63860_00) taken, basis
  `nearestSameRoom` -> new label **mapPartNearest** (Notice text in event_config.json). EV-1433 / EV-1501 «Daily Event: Avatar
  Coins»: layoutTwin `label: null` (the WW master names 743680 as their own map: no jpTwinMap label).
- **DB_0000_01_00 tiles**: make_jp_rooms.py takes the 4 missing base1 tiles (013 / 026 / 039 / 052) from the private copy of the
  ReLux WW 2018 container (`private\donations\relux_2026-11\verified\tiles`, PROVENANCE.json; decision 3), byte for byte (45-byte
  empty BTF, +0x11 = 4 as the room's 52 other empty tiles there): room report `original_tiles`; event_config.json `rebuiltRooms`
  is empty, so the 35 quests lose roomTilesRebuilt once rooms_gen is rebuilt.
- **Notices**: the generated-map sentences of the 2016-2018 sections say «with the starts and doors taken from the original maps
  of the same rooms».
- **Private patches order**: #25 then #26 then #27, after #24 and the Part G drivers (all idempotent, backups `*.pre25` / `*.pre26` /
  `*.pre27`). #27 (`tmp\events\genmaps_fix\patch_ev0410_drops.py`, 06-12): EV-0410 [Magic] R1 / R2 / R4 take the round 5 drops
  (their records had none: generated maps before; the copied round 5 part names drop row 62252, so make-events.js held them «reward
  rows missing: 62252»).
- **Why the 20 maps were not served after the 04-12 regen (06-12)**: the live steps ran the import before the master run that
  listed the 20 new map items (`event_maps.json` is written by the master run, `import_event_stages.py` reads it): report.json
  held 2,907 of the 2,927 items. Order for any record patch that adds or changes map items: master run -> `import_event_stages.py
  --stage-dir <stage_gen>iles\stage` -> master run -> resources build. Guards: `import_event_stages.py --check` (exit 1 when
  report.json does not cover event_maps.json; build-resources.ps1 runs it and stops), and the master run warns «N map keys of
  event_maps.json not in the import report». Scratch chain 06-12 (`tmp\i393_20maps`): master 5195 -> import 2927 imported ->
  master 5215 of 5218 served (left: EV-0204 / EV-0298 chest objective, 1 raidSpecial); all 20 served.
- **Verification** (scratch regen of the 924 entries the next master run lists, `tmp\genmaps_fix`, audit re-run): chest objective
  without chests 24 -> 0 quests; enemy inside hitRadius of a start / arrival 47 -> 1 (4005315: DW_0004_03_00 has 24 walk points
  for 11 enemies and 3 chests, the fallback keeps 171); start off the originals 274 -> 1 (4003333, a layout start read on the
  footage); exits 98 -> 59 quests (159 rows: 48 rooms the originals never join, 4 backExits by design, the rest pairs with no
  original / world_links door or with original doors outside our collision component). validate_maps: no new error class (the 58
  stages with errors already had them: the `--jmp` landing reading of I-371).
- **Narrow rooms and stacked teams (06-12-2026)**, user report on 4003976 «WoFF Avatar Quest: Beginner» (DW_0004_03_00: its 11
  enemies at x 280-360 next to the start). Cause: the walk grid wants 80 x 80 free units around a point (GRID = MARGIN = 40), so a long
  narrow walkway keeps 24 grid points, all at one end, while the original maps of the room put their enemies at x 174-4762; and where
  a pool's walking distances jump (WL_0004_00_00 «A Race Against Time»: no grid point in the corridor from the arrival) several
  groups fell on the one nearest point (7 teams on 4 points). Change (`gen_story_maps.py` room_cover / place_pool / group_centre /
  member_points / chest_spots): `orig_room_points.py` also records every room's original enemy, team (first member) and chest
  points; room_cover = share of the room's original enemy points within 200 of a grid point (rooms with fewer than 5: share of the
  fine points); under 0.6 (DW_0004_03_00 0.11, BC_0011_00_00 0.42, WL_0007_00_00 0.46, CD_0005_00_00 0.50, ED_0001_02_00 0.53) the
  event maps of the room place on a wider pool: grid + a 20-unit lattice of the walk component with the free space the originals use
  (median clearance of the room's original enemies, 20-40) + the original team / chest points (snapped at most 60), walking
  distances from the entry; group centres on original team points, members 40 apart, chests on the original chest points. Every
  generated event map: a group centre within 150 (TEAM_GAP) of a centre taken (target, layout, earlier groups) moves to the nearest
  -want point 150 from them. Keep-out, layout points, CAUTION kinds and chest codes unchanged; Special / story / raid maps unchanged.
  Report key `widePool` [{part, cover, points}]. build-resources.ps1 rebuilds `stage_gen\orig_room_points.json` when it lacks the
  enemy points. Scratch regen of the 923 entries (`tmp\crowding_fix`, audit `tmp\genmaps_auditudit.py --gen --out`, new metrics
  e crowding / f grid coverage / g chests with the room jumps): 69 quests change (28 wide pool, 44 team gap); severe crowding (bunched
  teams on < 35% of the original span) 6 -> 1 quest, any crowding flag 46 -> 33, team centres closer than 150 335 pairs / 62 quests
  -> 1 / 1, enemy inside hitRadius of a start 1 -> 0, quests with fewer chests than their entry 3 -> 0 (4003976 had 1 of 3), chests
  unreachable or against a wall 0 -> 0. User check 07-12-2026: «WORLD OF FINAL FANTASY Event!» (EV-0121, 4003976-78) OK on the bench. Left: 4003964 Daily Challenge (OC_0001_00_00, 21 enemies in 4 teams between the start and
  the exit in the middle of the room) and soft flags in rooms the grid covers (3 teams near the entry of a small room).
- Tests: `test_gen_event_maps_orig.py` (a-f on fixtures with their original points; f = the narrow room and the team gap), `test_orig_room_points.py`,
  `test_make_jp_rooms.py` (original tiles), test-make-events.js `gen_chest_objective_needs_chests`, `gen_caution_kinds`,
  `layout_twin_without_label`, `map_restore_labels` (mapPartNearest, empty rebuiltRooms), test-notices.js.

### Going the Distance from the original footage (06-12-2026)

Tester report 04-12 (starts and exits wrong, R15 starting by the sewer stairs with the stairs as exit, «there should not even be
an exit here»). The five original playthroughs of EV-0029 (rounds 1-16, local copies, never published) were read frame by frame:
1 fps frames registered on the stitched base layer of each room (SIFT matches, similarity fit with RANSAC; field zoom 0.5633
frame px per map unit on 640 x 360, battle zoom 0.676), mosaics of each round in map units, then start, groups, target, chests
and doors read on them. Private record patch #29 (`tmp\events\genmaps_fix\patch_gtd_footage_layout.py`, data
`gtd_layout.json`, backups `*.pre29`) writes the points as `genAreas.areas[k].layout` (start / arrive, exit + exitAngle, groups
with null = rule, target, chests) and `backExits`; no code change (make-events.js genAreasOf and gen_story_maps.py
build_event_areas already carry them).

- **Starts.** The served starts came from the most common original start of each room, not this event's: R1 (414, 1052) ->
  (700, 1200), R3 -> by the arched door (1360, 1710), R4 -> right end of the market (4120, 800), R5 -> right side of the warehouse,
  R6 / R7 / R8 / R10 / R11 / R12 / R13 / R14 -> the footage point (several were at the opposite end of the room).
- **R2** (Attic -> Moogle Shop): the player goes back and forth twice; the shop's stairs door leads back to the attic: backExits
  on (original doors on both sides). The footage start is on the attic's upper floor, which our DB_0002_00_00 collision does not
  join to the lower floor (stairs not walkable): the original room start (lower floor) is kept.
- **R15** (sewer): start on the stairs (unchanged), Invisible at their foot, Soldiers further right; the target pointer points
  right and the player leaves by the right end of the walkway: exit 3242,820 -> DB_0018_02_00 arrival 495,848 (an original door
  of this pair, 1 of 3 JP maps; the generator had taken the left door 248,824, 2 of 3); in the second room the Neoshadow and the
  target team to the right of the arrival (served: mirrored).
- **R5**: the third Neoshadow, the target and two chests stand on the warehouse's upper walkway, which our DB_0009_00_00 collision
  does not join to the floor: kept on the floor, target at its far (left) end.
- **User check 07-12-2026:** the user benched «Nick and Judy are Back for a New Event!» (EV-0029, rev 459 / res 258, save uc451): OK.
- **Not changed.** R9 (whole round on the upper bridge of DB_0008_01_00, which uses the art of DB_0008_00_00): the bridge is a
  walk component apart from the garden; build_event_areas takes its placement pool from the room's main component, so with the
  start on the bridge the second member of a group, the target escorts and the rule chests fall in the garden (validate_maps: 6
  unreachable). Needs the pool to follow the entry's component; the measured points wait in the data file (`apply: false`).
  R16: the footage starts in the middle of the battle (no field view).
- **Validation** (scratch regen of the 16 entries, `tmp\footage_gtd\regen`): before, 33 of 34 files byte-identical to the served
  ones; after, validate_maps with every room's collision: only the errors the served maps already had (R1 rooftops, R14 without
  `--jmp`: the jump landing reading of I-371), none new; with maps_x as the build uses it: 0 errors. Review images (footage |
  served | after) in `tmp\footage_gtd\review`.

## I-359: event kind filter proposal (02-12-2026) - implemented

**Implemented 02-12-2026** (user rulings of 02-12 on the proposal below). Tester request (#trusted-chat 30-11): finer Event
Catalog filters by kind of event.

- **10 kinds**, as proposed except **no «Campaigns»**: the notice-only campaign entries are informative and already out of
  the catalogue (event-pages.js entriesOf, calendar-util.js informative, rule of 08-11). No Summon split, Big Bonus stays
  apart, Daily Munny / Daily Enhancement stay in Medals & Materials.
- **Code.** `server/event-kinds.js` (KIND_OPTS: key, chip label, icon; NAME_RULES in the order of the table below; kindOf,
  unkinded). The two quest-name rules are dropped: the special cases are per-censusId **overrides** in
  `server/event_config.json` `kindOverrides` (with kindOverridesNote): EV-0095 -> daily, EV-0931 -> cup, and **EV-0736**
  «Power Speed Magic - Test Your Strength!» -> rule (it matched only the dropped Campaigns rule; it shares the attribute-limit
  quests of EV-0735 «Overcome Attribute Limitations!»).
- **Index field.** make-events.js buildEvents writes `kind` into every EQ entry that has one; **patch stops** (nothing written)
  when an EQ entry the Event Catalog lists (event-pages.js eventEntriesOf) has none: a new event needs a name rule or a
  kindOverrides entry. test-event-kinds.js checks the same on the live game_data/events.json (and that its `kind` agrees).
- **Page** (event-pages.js catalogOf): KIND group under TYPE, only the kinds of the listed EQ rows, each chip with its count
  of listed rows (gold number); the line «Event kinds as in the khuxwiki Event list» (link to the wiki page); the group hides
  (and its choice drops) when TYPE is neither All nor Event Quests; one summary chip «Event Quests · <kind>» (its × clears
  TYPE and KIND); FIND also matches the kind name; rows carry data-kind. An index without `kind` shows no KIND group.
- **Counts on the catalogue** (live index of 02-12, 334 listed EQ entries): Boss Battles 77, Restriction Challenges 49,
  Cups & Gauntlets 27, Daily Challenges 32, Time Attack 29, Medals & Materials 27, Big Bonus Challenges 18, World & Character
  Events 17, Surprise Gifts 55, Beginner Quests 3; unassigned 0. (The table counts below are on all 350 EQ entries of
  events.json, informative notices included.)

The proposal as approved (counts on events.json):

- **Today.** The Filters sheet has FIND / SHOW / PROGRESS / TYPE; TYPE = census type of the entry (`TYPE_OPTS`,
  server/event-pages.js). Of the 969 index entries of server/game_data/events.json, **350 are EQ** «Event Quests» (329
  playable, 21 «Not built yet» with no quest); the other types already split by kind (Avatar Boards 287, Gem Quests 88,
  HSC 76, Celebrations 57, Story Events 38, Keyblade Challenges 23, Event Coins 21, Quizzes 6, Booster Challenges 6,
  Collaborations 5, Campaign Quests 4, Monthly Missions 4, Daily Presents 3, Damage Contests 1).
- **khuxwiki «Event» page.** It has no list of kinds: its headings are only Recurring Events / Single-Time Events (+ JP
  Single Time) / Raid Events (Recurring, Single-Time, JP). The kinds live in the names of its Recurring Events table: Daily
  Challenge Event, Daily Jewel Challenge, Challenge Event, Time Attack Event, Hades Cup, XIII Event, High Score Challenge,
  Damage Contest, Weekly Gem Quest, Booster Challenge. The last four are already census types (HSC, RANK, GEM, BOOST); the
  others, plus the Single-Time character / world events, give the KIND values below (the rest come from our event names).
- **Proposed KIND** (only on EQ entries; a chip group «KIND» under TYPE, shown when TYPE is All or Event Quests). Counts =
  EQ entries in events.json (playable / Not built yet). Assignment: the first matching **name rule** in the order below
  (case-insensitive regex on the event name), then 2 quest-name rules, then per-censusId overrides.

| # | KIND (chip) | Definition | Name rule (in order) | Count | Examples |
|---|---|---|---|---|---|
| 1 | Surprise Gifts | One-quest gift events: gems, draw tickets, Moogle points | `Surprise Event\|Draw Ticket\|Prize Restriction` | 55 (55 / 0) | Surprise Event (5/15) [Moon Gems]; Daily Draw Tickets Event!; Prize Restriction Battle |
| 2 | Beginner Quests | Tutorial / training quests for new players | `Tutorial\|Training Stage\|Beginner.s Welcome` | 3 (3 / 0) | Tutorial Quests; Training Stage; A Beginner's Welcome! |
| 3 | Medals & Materials | Quests run for EXP / trait / event medals, munny, materials, enhancement | `Munny\|Enhancement\|Medal Event\|Experience Medals\|EXP and Cid\|Medal Roundup\|Treasure Hunters\|Subslot\|Tier 10 Medals\|Medals Return\|Magic Mirrors\|Event Medals` | 28 (26 / 2) | Daily Munny Event; Daily Enhancement Event; SN++ - Aeleus Medal Event |
| 4 | Big Bonus Challenges | The monthly Big Bonus boss (2019-07..2021-02) | `Big Bonus` | 18 (18 / 0) | July's Big Bonus Challenge!; Big Bonus Challenge (5/20); BIG Bonus Challenge Defeat Gummi Dragon |
| 5 | Time Attack | Time trials, Time Missions, Swiftstriker (wiki: Time Attack Event) | `Time Attack\|Time Trial\|Time Mission\|Swiftstriker\|Clock.s Ticking\|Decathlon\|Time Challenge` | 29 (29 / 0) | Boss Time Attack Event!; Time Missions! (3/26); Swiftstriker Championship! #1 |
| 6 | Cups & Gauntlets | Long no-continue / multi-round runs (wiki: Hades Cup, Challenge Event) | `Hades Cup\|Chasm of Challenges\|Gauntlet\|Corridor of Darkness\|Tag Team\|Coliseum\|Ultimate Trial\|Consecutive Battle\|Winning Streak\|^New Challenge Event!$\|All-New Challenge` | 33 (27 / 6) | The Hades Cup (September 2018); Run the Gauntlet for Jewels!; The Ultimate Trial - 100 Battles vs. Cloud |
| 7 | Daily Challenges | Weekly sets of one quest a day, mostly for jewels (wiki: Daily Challenge Event / Daily Jewel Challenge) | `Daily\|Every Day` | 32 (32 / 0) | Daily Jewel Challenge; Daily Challenge Quests!; Daily Boss Challenge! |
| 8 | Boss Battles | «Defeat X» events against one boss / summon / Heartless group | `^(\[..\] )?Defeat \|Battle Event\|Banish\|Weapon Master\|Summon Rush\|Mysterious Sir\|Proud Event\|Heartless Hunt\|Dark-Winged\|Sweeping Shadows\|Metal & Steel\|Big Bad\|SN\+\+ - TR Mickey\|Lure Gift\|Release Campaign Event\|New Heartless\|Upright & the Reversed` | 77 (74 / 3) | Defeat Titan!; Dragon Maleficent Battle Event; Banishing the Behemoth Event! |
| 9 | Restriction Challenges | Rule challenges: tier / rarity / attribute / cost / gauge limits, one-shot, one-turn, no damage, Critical, Lux, Keyblade | `Tier \d\|Medal Challenge\|Attribute\|Limited Gauge\|Special Attack\|Equipment Cost\|One-Shot\|One-Turn\|Take No Damage\|Status Effects\|Buff\|Reflect\|Critical Event\|10-turn\|Masters of Magic\|Lux Challenge\|Keyblade Challenge\|Super Challenge\|Powerful Enemies\|Challenge Quests are Here\|New Challenge Event Arrives\|Flower Snuggly\|Sleeping Lion\|Evade` | 49 (48 / 1) | Tier 4 or Below Challenge!; One-Shot Damage Challenge!; Critical Event (4/11) |
| 10 | World & Character Events | Single-time Disney / world / character story events (wiki: Single-Time Events) | `Seven Dwarfs\|Alice\|Nick and Judy\|Jungle\|Beauty and the Beast\|Classic (Goofy\|Donald)\|Happi\|Maleficent.s Villainous\|Coco\|Fireworks\|hidden enemies\|Dwarf Woodlands\|Hidden Mickey\|A New Friend\|WORLD OF FINAL FANTASY` | 17 (17 / 0) | Help the Seven Dwarfs!; Welcome to the Jungle!; Fantastical Fireworks! |
| 11 | Campaigns | Campaign notices with no quest of their own (all «Not built yet») | `Campaign\|Make Your Mark\|Test Your Strength` | 9 (0 / 9) | SN+ - KH III Aqua Campaign!; Jewel Box Campaign Reminder!; Event Support Campaign! |

- **Quest-name rules** (after the name rules): `^Daily Challenge` -> Daily Challenges (1: EV-0095 «Earn Jewels while Leveling
  Up your Nova!»); `^(Defeat|Eliminate)` -> Boss Battles (0 today, kept for new entries).
- **Overrides** (1): EV-0931 «Swiftstriker Championship! #4» -> Cups & Gauntlets (its 18 quests are the Hades Cup rounds).
- **Total** 350 = 55 + 3 + 28 + 18 + 29 + 33 + 32 + 77 + 49 + 17 + 9; **unassigned: 0** (348 by name, 1 by quest, 1 override).
- **Choices for the user.** (a) Campaigns: keep as a kind, or leave its 9 notice-only entries without a kind (they show only
  under SHOW «Not built yet»). (b) Boss Battles (77) could be split into Summon Battles (Titan / Shiva / Ramuh / Leviathan /
  Summon Rush / Defeat Summons, about 15) and Boss Battles. (c) Big Bonus could merge into Boss Battles (they are boss fights).
  (d) Daily Munny / Daily Enhancement (16) are counted as Medals & Materials, not Daily Challenges. (e) No «XIII Event» kind:
  only EV-1089 «Get SN++ - TR Mickey!» has Organization XIII quests among EQ (the XIII events are other census types).
- **Mock of the chip row** (Filters sheet, after TYPE; counts as the sheet would show them for All events):

```
KIND   [All] [Boss Battles 77] [Restriction Challenges 49] [Cups & Gauntlets 33] [Daily Challenges 32]
       [Time Attack 29] [Medals & Materials 28] [Big Bonus Challenges 18] [World & Character Events 17]
       [Surprise Gifts 55] [Beginner Quests 3] [Campaigns 9]
       Event kinds as in the khuxwiki Event list -> https://www.khuxwiki.com/wiki/Event
```

  Summary line chip when set, e.g. «Event Quests · Time Attack». Implementation sketch (later): `kindOf(e)` in make-events.js
  writes `kind` into each EQ index entry (rules + overrides in one table), event-pages.js adds `KIND_OPTS` and a `data-g="kind"`
  group exactly like TYPE (only kinds present get a chip), FIND also matches the kind label.

## I-352: Swiftstriker time ranking (research 02-12)

Research and design proposal, implemented the same day (see «Implemented» at the end of this section). Private work (decompiler output, notice texts) in
`D:\Progetto_Restauro_KH_UX\tmp\i352\` and the private notice catalogue; WW 4.3.1 arm64 client, Ghidra base 0x100000.

**Client facts (unit of `conditions["37_0"]`: hundredths of a second, high confidence).**
- The battle keeps a float **elapsed time in seconds** in the stage request data (protected field +0x43cc, run flag
  +0x43d0, both reset when the stage request is set up, FUN_00868b7c). The battle scene's per-frame update (FUN_00b6e448,
  skipped while the battle is paused or a menu holds it) calls FUN_0086af80(dt): while the flag is on, elapsed += dt (the
  frame delta in seconds), capped at 3600 s.
- The same update passes the elapsed time to FUN_00b34970, the on-screen counter: minutes = (int)t / 60 printed «%02d»,
  then seconds and hundredths (t x 100): the MM'SS''cc clock the notices quote («time counter on the bottom right»).
- The code-37 objective test (FUN_0086b06c) is `(int)(elapsed x 100.0) <= submissionNum x 100`: «Complete within N
  seconds», N in **seconds** (the five records: 100/200/300, 180/540/900, 80/120/180), compared in hundredths, inclusive.
- The /stage/clear request builder (FUN_007e8818) writes `"37_0": (int)(elapsed x 100.0)` (float 100.0 at 0x1768770),
  next to the other `NN_k` counters, into `conditions`. So 37_0 = **clear time in 1/100 s** (bench example 1742 = 17''42).
  A ticket-skipped clear has no battle: never use its value.
- The stage/clear response has a `clearTimeMissionIds` array (we send []); no ranking parser of the client carries a
  time field, the Swiftstriker evStage rows have rankingId 0 and the master has no time ranking row: the original time
  ranking lived only on the server, the HOME ticker and the notices. There is **no client Rankings view to feed**.

**Original rules (WW notices; times MM'SS''cc).** Best time over the event's quests (one shared record, any attribute);
ties share the rank; rewards sent to the Present Box after the end (#3 / #4: 1-2 days later). Titles in master
12216-12220 (#1), 12234-12240 (#2), 12283-12289 (#3), 12430-12436 (#4), 12497-12503 (#5), type 7 rewards.

| Run | Record | Notice | Rewards | Final borders |
|---|---|---|---|---|
| #1 2018-09-17..23 | EV-0568 (3 quests) | 45113 | top 5 only: titles Champ, #2-#5 (no Jewels) | 1st 15''39, 2nd 15''45, 3rd 15''99, 4th 16''28, 5th 16''96 |
| #2 2018-11-05..11 | EV-0615 (1 quest) | 46979 | 1-5 / 6-10 / 11-100: title + 500 Jewels; 101-1,000: 500; 1,001-5,000: 300 | 1st 25''47, 5th 25''66, 10th 25''73, 100th 26''96, 1,000th 40''94, 5,000th 1'40''77 |
| #3 2019-09-09..16 | EV-0918 (3 quests, bosses) | 57439 | as #2 (titles «Swiftstrike 3 ...») | 1st 1'01''86, 5th 1'27''30, 10th 1'36''60, 100th 2'29''52, 1,000th 3'25''74, 5,000th 5'24''14 |
| #4 2019-09-23..30 | EV-0931 / EV-0933 (741230) | 58019 | as #2 (titles «Swiftstrike 4 ...») | 1st 30''10, 5th 30''84, 10th 31''07, 100th 58''39, 1,000th 1'03''08, 5,000th 1'10''39 |
| #5 2020-04-25..05-06 | EV-1109 (742260) | 65023 | Power/Speed/Magic Gems each: 1-5 x30, 6-10 x25, 11-50 x20, 51-100 x15, 101-250 x10, 251-500 x7, 501-1,000 x5, 1,001-3,000 x3, 3,001-5,000 x1; titles 1-100 | 1st 36''45, 5th 36''72, 10th 36''82, 50th 37''98, ~100th 38''70, 1,000th 47''94, 5,000th «N/A» |

**Proposal (server).**
- Index entry block `timeTrial` (make-events.js, like `hsc`): `brackets` (lowest -> top, rewards as the notice) and
  `thresholds` in hundredths (lower is better, reached when best <= threshold), each with its label and the original border.
- `server/ranked-rewards.js` gets a direction option (lower-is-better) instead of a copy; new `routes-swift.js` (or a mode
  in routes-hsc.js): on /stage/clear of a timeTrial quest, a real clear (not skipped, 0 < 37_0 <= 360000) updates
  `player.swift[censusId] = {best, paidIndex}` (best = min) and pays the bracket difference (rule 4.9) into the Presents,
  text «Swiftstriker Championship #n: <bracket>»; paid once per event id, kept / rerun plays count for the same record.
- What the player sees: the client's own clock and the three «Complete within» objectives (unchanged); the event's Details
  page gets «Your best time» + the threshold table (time, reward, reached), as the HSC block of event-pages.js; the
  Present Box items. No Rankings screen and no «Score Ranking Results» popup (the client has none for times).
- Notices: a section «Swiftstriker Championships» under Events: «The original ranked the fastest clear times of all
  players and sent titles and Jewels (Gems in 2020) after the event. Here your best clear time of each Championship is
  kept, and every time threshold you beat pays its rank rewards into your Present Box at once (only the difference when
  you improve). The thresholds come from the final times the original published.»

**Thresholds, two candidates** (hundredths shown as times; L = the 5,000th border, C = the 1,000th border).
- **A, published borders as they are** (spec 6.3 of the ranked-rewards design): each bracket = the original time at its
  last rank; rank 1 = the winner's time (e.g. #4 Ace 30''10). Honest but the top is elite play.
- **B, the HSC rule of 16-11 («original borders, top reduced»)**: 1,001-5,000 = L; the n brackets of ranks 1..1,000
  evenly spaced from L to C, top = C, original kept for display.
  - #2: 1'40''77 / 1'33''29 / 1'25''81 / 1'18''33 / 1'10''85 / 1'03''37 / 55''90 / 48''42 / Ace 40''94
  - #3: 5'24''14 / 5'09''34 / 4'54''54 / 4'39''74 / 4'24''94 / 4'10''14 / 3'55''34 / 3'40''54 / Ace 3'25''74
  - #4: 1'10''39 / 1'09''48 / 1'08''56 / 1'07''65 / 1'06''73 / 1'05''82 / 1'04''91 / 1'03''99 / Ace 1'03''08
  - #5 (5,000th and 3,000th unpublished, from #4's 5,000/1,000 ratio 1.116, interpolated): 3,001-5,000 53''50,
    1,001-3,000 50''72, then 11 steps of 0''25 to Ace 47''94
  - #1 (top 5 only, no 1,000 / 5,000 border): from #2's shape (1,000th = 1.607 x 1st, 5,000th = 3.957 x 1st): 5th 53''67,
    4th 46''43, 3rd 39''20, 2nd 31''96, Champ 24''73 (all «scaled»); or the five published times.

**Open decisions for the user.**
1. Thresholds: A (published) or B (HSC «top reduced», recommended for consistency with the HSC ruling)?
2. #1: thresholds scaled from #2's shape, or the five published times (15''39..16''96)?
3. #5: estimate the missing 5,000th / 3,000th borders from #4 (as above), or drop the 1,001-5,000 brackets?
4. Payout: at once when a threshold is beaten (recommended, as the HSC) or only when the card closes in the player's week
   (as the original; needs an end-of-card pass)?
5. A stopwatch bench check of 37_0 (one run) before serving, or trust the code reading?

**Implemented (02-12-2026, user rulings on the open decisions: 1 = B, 2 = scaled from #2, 3 = estimated from #4, 4 = at once;
5 = trust the code reading, bench a run).**
- `server/time_trials.json` (versioned, ours): per census id `{start, run, name, quests, source, brackets, thresholds}`, brackets
  and thresholds lowest bracket -> top, `time` in hundredths going down, labels original / scaled / interpolated / estimated,
  `originalTime` where the original published the bracket's last-rank time. The values are the option B tables above
  (#2 / #3 / #4 as listed; #5 3,001-5,000 53''50, 1,001-3,000 50''72, then 50''47 .. 47''94; #1 53''67 .. 24''73). Rewards:
  #1 titles 12216-12220; #2-#4 titles Ace / #2-#5 / T10 / T100 + 500 Jewels (101-1,000: 500, 1,001-5,000: 300); #5 Power /
  Speed / Magic Gems (materials 48 / 49 / 50) x30 .. x1 + titles 12497-12503 for ranks 1-100. EV-0931 counts only its
  Swiftstrike Time Trial (`EV-0931/+280`, stage 4004497), not the Hades Cup rounds.
- `make-events.js` (timeTrialPrepare): the index entry gets `timeTrial {run, name, source, stageIds, brackets, thresholds}` and
  the label `timeThresholds` (reconstructedWhy text, Event Catalog note «Time thresholds»); an error in the table (times going
  up, out of 1..360000, brackets not matching, a quest key not of the event, an unpayable type or an id not in the master)
  stops the run. Needs the master regen to reach the served index.
- `ranked-rewards.js`: options `{lower: true, field: 'time'}` (reached when result <= threshold, best = minimum); the HSC
  default is unchanged.
- `routes-swift.js`, wired in `server.js` respondStageClear next to the HSC onClear: a clear of a listed quest, not skipped,
  with `0 < conditions["37_0"] <= 360000`, updates `player.swift[censusId] = {best, paidIndex}` and pays each newly reached
  bracket's difference into the Presents, text «Swiftstriker Championship #n: <bracket>» (ASCII « - », as the HSC). Kept / rerun
  plays share the record. No Rankings screen, no popup.
- `event-pages.js` swiftSection: the details page shows «Your best time» (ctx.swiftBest) and the time thresholds top first
  (ranks, time, «Original:», source, rewards, Reached / Not reached).
- Notices: «Swiftstriker Championships» in the «Event Challenges & High Scores» notice (facts from time_trials.json).
- Tests: test-ranked-rewards (lower is better), test-make-events (time_trial_block, time_trial_table), test-swift-routes
  (unit, out of range, skip, other quests, payout difference, idempotent re-clear, server wiring), test-event-pages
  (swift_time_thresholds), test-notices.

## Always-listed beginner events (02-12-2026)

User ruling 02-12-2026: the **Tutorial Quests** (EV-1523, from 2017-04-06) and the **Training Stage** (EV-1540, from
2018-09-01) are meant for new players, so they are listed in the Events tab as soon as the Events section unlocks, whatever the
Story week (before, only from the Story weeks of their dates). Their Event Catalog year and the dates of their Details stay the
original ones.
- `event_config.json` `alwaysListed: ["EV-1523", "EV-1540"]` -> `make-events.js` sets `entry.alwaysListed` (index regen needed).
- `event-calendar.js` currentCards: such an entry's built rows are listed in every Shop week, start and end ignored (the end
  2021-06-29 is the end of service: open-ended); still nothing without a Shop week, never an unbuilt row.
- `calendar-util.js` rowState: an alwaysListed entry is «now» in any Shop week (also when ctx.current misses it), so the Event
  Catalog never offers Keep and never shows «Unlocks at Story Quest N» for it.
- Notices: one line under «Tutorial Quests» and «Training Stage» (from the start, before the original date, not original).
- Tests: test-make-events always_listed_entries, test-event-calendar always_listed_any_week, test-event-pages always_listed_now,
  test-notices.

## I-375: event quest scenes (02-12)

Census of every served event quest whose original stage row (donor WW 2021 `stage.json`, matched by the quest's donor stage id)
cites before / after dramas, against our stage rows (`server/master_data/stage.json`) and the drama files: WW index
`names_v4.tsv` + generated pack `stage_gen\files` (what we serve), 2016 package (`bundle2016`, current rows), JP 4.3.1, and the
2018 WW container index (`bundle2016\names.tsv`, names only). Private scripts and data: `tmp/i375` (census.py, deps2.py,
summary.py, census.json, jpseq2.json).

- **360 listings = 278 built quests** (stage rows; the rest are reruns / stagesOf listings sharing a row), **215 distinct dramas**.
  No event drama is in the 2016 package. Drama sources: 37 served by the WW resources (28 lwf cutscenes, 9 SEQ = the Tutorial
  boards), 178 JP 4.3.1 only (176 SEQ scripts, 2 lwf), 0 nowhere. Drama types on the donor rows: 0 (603 uses), 1 (10); our story rows
  already serve type 1 too.

| Cause | Quests | Dramas | Records |
|---|---|---|---|
| A. Served already (I-348 part 1 picture boards, `sceneScreenshot`) | 6 | 9 | EV-1523 |
| B. Quiz: the JP board 1900501..520 replaced by our English quiz board (`quizDramas`) | 95 | 20 | EV-0484, 0500, 0538, 0624, 0763, 0910, 1091 |
| C. **Fixed now**: every scene a WW lwf cutscene we serve (`wwScenes`) | 9 | 27 | EV-0929, EV-0941, EV-0764 |
| D. Partial: after = SEQ 1001139 (JP only) + lwf 2340801 (WW) | 3 | 2 | EV-0529 / EV-0783 «DAY 22 - 2/2» |
| E. Every scene JP 4.3.1 only | 165 | 157 | 12 records, below |

Cause E by record (quests / dramas): EV-0131 Alice & Cheshire Cat 6 / 8 (1640101..), EV-0145 Tag Team Tournament 4 / 10
(1450101..), EV-0378 Time Attack 2 / 3, EV-0429 hidden enemies 28 / 28 (1711610..880), EV-0529 + EV-0783 Summer Adventure
56 + 28 / 60 (1000901..1001138), EV-0600 Halloween Scenario 5 / 5 (incl. the JP-only lwf 2321201 / 2321301), EV-0764 Dark-Winged
Warrior 1-3/12 3 / 6 (1001201..212), EV-0772 A New Friend? Returns 10 / 16, EV-1032 Banish the Heartless 8 / 9, EV-1057 Tasty
Treats 7 / 12, EV-1161 Returning Scenario 8 / 13.

What the 158 non-quiz JP-only dramas lack (the WW client reads the same SEQ format; JP scripts are 20-byte records of ids only):
- **104 dialogues**: their 582 lines `text/drama/201xxxxxx.txt` are Japanese in JP 4.3.1 and in none of WW / 2016 / the 2018
  index; 134 cited pictures (event NPC portraits 305xx / 389xx, BG 200xx) are missing from WW too (JP has them).
- **52 picture boards** (no text, like the Tutorial boards): 1001051..1001072 (Summer Adventure, pictures 38101..38122),
  1711610..1711880 (hidden enemies, 39301..39328 + BG 29999), 1000901, 1001138; the pictures are JP.
- **2 lwf** 2321201 / 2321301 (Halloween Scenario): JP only, in no WW index.
- 8 JP-only scripts are named in the 2018 WW container index (the WW file existed, its data is lost, as for I-348 part 1).

**Named quests.**
- «A New Friend?» (EV-0576, 2018; its quests are built once by the 2019 rerun EV-0772): 10 quests, 16 SEQ dialogues, all JP 4.3.1
  only (cause E): Find the Target Pt. 1 before 1000601; Defeat an Iron Giant 1000606 / after 1000608; Daybreak Town Mission #1
  1000701, 1000707; #2 after 1000720; Agrabah Mission #7 after 1000725; Martial Monkey Malice after 1000737; Where's the Captain?
  Pt. 1 before 1000801, Pt. 2 after 1000804; Find the Captain! Pt. 2 after 1000810, 1000815, 1000818, 1000819;
  The Ferry Reaper after 1000824, 1000845. The texts and the event pictures (38991..38995, BG 20066 / 20070..20073) exist only in JP.
- «The Keyblade War» Pt. 2 (EV-0929) and Pt. 3 (EV-0941): every scene is a WW lwf cutscene we serve (cause C, fixed): 740900 Battle
  vs. Master Aced 2400101, 2400301, 2400401 / after 2400501, 2400601, 2400701; 740904 Looking for Master Gula Pt. 4 after 2400801,
  2400901, 2401001; 740905 The Darkest Darklings 2420101 (type 1), 2420201..2420501 / after 2420601; 740910 The Worst Nightmare
  after 2420701; The Ultimate Test Pt. 1-4 (740911 / 916 / 921 / 926, type 1) 2420801 / 2420901, 2421001 / 2421101, 2421201 /
  2421301, 2421401 / 2421501, 2421601 (type 0). Pt. 1 (EV-0913) has no quest of its own.
- «Timeless Adventure» (user 02-12): no event, quest or notice of that name in the census, the catalogue, the served events or the
  donor stage rows; the only «Timeless» entries are the Timeless River medals and the Illustrated Timeless River Sora High Score
  Challenge (EV-0613, stage 80857, no dramas). Needs the date or a screenshot from the user.

**Fix (cause C).** make-events.js `wwSceneOf` + event_config.json `wwScenes` (9 quest keys): a quest whose own before / after ids
are all served by the resources (WW index + generated pack, read as make-game-tables.js does: KHUX_RESOURCE_NAMES / KHUX_GEN_PACK)
gets them on its stage row with the donor row's types; no label (the original files), no `dramaOff`. Ids not the quest's own, a
type per id missing, an unserved id, or a quiz / sceneDramas quest stop the run (test `ww_scenes_served`). Dry regen on copies
(tmp/i375/dry): only the nine stage rows change (4000253, 4000257-4000259, 4003302, 4003307, 4003312, 4003317, 4000041); EV-0929
and EV-0941 lose `dramaOff`, EV-0764 keeps it (1-3/12). Needs only the master regen (files already served), then the bench: the
Pt. 2 Battle vs. Master Aced openings and closings, a type-1 scene (The Ultimate Test Pt. 1), Dark-Winged Warrior 12/12.
- The Ultimate Test quests of the other four Unions (740912-15 etc.) have no donor row (rebuilt Union twins): no scene (served since, see the follow-up below).
- Cause D stays `dramaOff`: serving only the lwf would drop the dialogue that opens the closing.

**Recommendations (not built).** Picture boards (52): the I-348 part 1 way (English boards from khuxwiki / footage screenshots
registered on the JP picture) where screenshots exist, else declared missing. Dialogues (104, 582 lines) and the 2 Halloween lwf:
English only from transcripts (khuxwiki story pages, footage); without a source they stay `dramaOff` (a translation of the JP
text would not be the original wording: user decision). Union-twin scenes and cause D: user decision.

**Follow-up: Union-twin scenes (user ruling 02-12, «check the original»).** The original had one cutscene per Union for every
part of The Ultimate Test, chosen by the client, not by the stage row:
- The WW resources we serve (`names_v4.tsv`) hold five files per scene, 2420801..2420805, 2420901..05, 2421001..05 ... 2421501..05
  (one file 2421601); JP 4.3.1 has the same files. The Ursus donor row 740911 cites only the `..01` id with drama type 1.
- Type 1 = the player's Union variant, id + unionId - 1: the same mechanism as The Darkest Darklings (one donor row 740905 for all
  five Unions, before 2420101 type 1, files 2420101..05) and the story's Combat 102 (after 2001001 / 2002001 type 1, five files each).
- The suffix order is our unionId order (Ursus 1, Anguis 2, Unicornis 3, Vulpes 4, Leopardus 5): the JP 4.3.1 lwf sizes group
  exactly as each Union's opponent (Pt. 1: ..01 alone = Invi, ..02-05 equal = Aced; Pt. 2: 01-02 Gula, 03-05 Invi; Pt. 3: 01, 02, 05
  Ira, 03-04 Gula; Pt. 4: 04 alone = Ira, the others Ava, and only 2421504 / 2421404 name Ira / lack Ava). So the twin rows of
  740912..740930 (not in the 2021 master) cited the same scenes, and each Union saw its own file.

Built: event_config.json `wwScenes` {unionTwinOf: source key} for the 16 twins (EV-0941/+1..4, +6..9, +11..14, +16..19);
make-events.js `wwTwinSceneOf` gives a twin the source's ids and types as they are and checks that its own variant (id + unionId - 1)
of every type-1 scene is served (test `ww_scenes_union_twin`). Dry regen on copies (`tmp/i375/dry2`): only the 16 stage rows
4003303-06, 4003308-11, 4003313-16, 4003318-21 change (drama fields). Needs only the master regen (files already served); bench: The
Ultimate Test Pt. 1 of a non-Ursus save (e.g. 4003303, Anguis vs Aced) opens and closes with its own scene.

### I-375b: English text of the JP-only event scenes (02-12)

User ruling 02-12: for the scenes kept only in the Japanese data, find the ORIGINAL English text of the worldwide game (no
translation of ours). Source: the khuxwiki quest pages, section «Script» (or the subpage `<Quest>/Script`, templates `{{scr}}`):
transcripts of the worldwide game, one line per text box. Private: raw pages `tmp/i375b/wiki` (index.json), alignment
`tmp/i375b/align.json` / `review.txt`, scripts `tmp/i375b/tools` (fetch_wiki, coverage_lib, align, buildset, build_scene_texts),
manual fixes `tmp/i375b/fixes.json`, English lines `tmp/i375b/scene_texts/<drama>.json`.

| Event (records) | JP-only dramas | English source | Lines found / JP boxes | Built |
|---|---|---|---|---|
| A New Friend? (EV-0576 / 0772 / 1161) | 16 dialogues | khuxwiki quest pages «Script» (transcript) | 98 / 98 | all 10 quests |
| Keyblade Wielders Summer Adventure (EV-0529 / 0783 / 1237) | 36 dialogues + 24 boards | khuxwiki «DAY n» pages (transcript; the DAY cards as «[--DAY n--]») | 186 / 186 (1 split, 1 join, DAY 22 - 2/2: the first 11 of 42, the rest is the WW lwf 2340801) | all 28 quests |
| The Dark-Winged Warrior 1, 6, 9/12 (EV-0565 / 0764 / 1093) | 6 dialogues | khuxwiki `/Script` subpages | 13 / 13 | 3 quests |
| Banish the Heartless (EV-1032, Valentine) | 9 dialogues | khuxwiki quest pages | 56 / 75 | 7 of 8 quests (not Fetching the Dwarfs Pt. 1) |
| Tasty Treats (EV-1057) | 12 dialogues | khuxwiki quest pages | 71 / 71 | all 7 quests |
| Halloween Scenario «Find the Keyblade Wielders» (EV-0600) | 3 dialogues + 2 lwf | khuxwiki `/Script` subpages | 9 / 9 (the lwf 2321201 / 2321301 have a transcript, 10 / 8 lines, but are JP lwf animations) | #2, #5, #8 (not #1, #10) |
| Time Attack Event (EV-0378) | 3 dialogues | khuxwiki `/Script` subpages (`{{scr}}`) | 25 / 25 | both quests |
| Alice & Cheshire Cat (EV-0131, 2016) | 8 dialogues | khuxwiki pages: transcript with several boxes merged into one line (1 line for 9 boxes, 5 for 12, ...) | text found, box split unknown (20 lines / 40 boxes) | no |
| Tag Team Tournament (EV-0145, 2016) | 10 dialogues | khuxwiki `/Script` subpages, boxes merged as above | text found, box split unknown (42 / 58) | no |
| The Hidden Menace (EV-0429) | 28 boards («ここに敵が隠れているぞ!» on a room picture) | none: no screenshot on khuxwiki (file search), two web searches (incl. YouTube) found nothing | 0 / 28 | no |

- **Alignment.** The JP SEQ script and the worldwide one have the same text boxes: on 69 of the 81 dialogue sides the khuxwiki line
  count equals the JP box count; the speakers agree with the JP name ids (Chirithy 30041, the four NPC wielders 30331..30361 «Keyblade
  Wielder», ...), every pair read by eye (`review.txt`; the English is a localization, boxes say the same thing in other words).
  Fixes: DAY 1 - 1/3 (one wiki line holds two boxes «...all year round.» / «Agrabah!»), DAY 20 (two wiki lines are one box). Fetching
  the Dwarfs Pt. 1 has 20 wiki lines for 19 boxes with no clear seam (left out). Total: 458 of the 575 dialogue boxes have their
  English line (85 of 104 dialogues). The JP scripts of every id are byte-identical in all
  their revisions.
- **Boards.** The Summer Adventure boards 1001051..1001072 («DAY 1» .. «DAY 22» cards, pictures 38101..38122), 1000901 and 1001138
  (scene pictures) have no words in their pictures: served as they are. The 136 pictures the dialogues cite that the WW index lacks
  (event NPC portraits, BG 200xx, 22015) have no text drawn either (contact sheets `tmp/i375b/jp_pics/need_0/1.png`).
- **Names.** Speaker names the resources lack come from the 2016 worldwide package (Cloud 30011, Bashful 30071, Sneezy 30091, Player
  39994). One has no file anywhere (WW, 2016, JP 4.3.1, 2018 index): 30401, the former leader of A New Friend? (khuxwiki «Formal
  Hairstyle Keyblade Wielder»); it shows «Keyblade Wielder», the name of the other NPC wielders (ours, in `scene_texts/names.json`).
- **Text form.** As the 2016 English files: one line, no quotes, `${PLAYER}` for the player's name, «―» for the dash.
- **Built.** `recon/tools/event_scene_texts.py` (called by `make_quiz_dramas.py`, plan `recon/tools/event_scenes.json`: 109 dramas,
  85 dialogues + 24 boards, ids only) writes into the generated pack the JP script of each drama with its original id, its English
  lines (`text/drama/201xxxxxx.txt`), the pictures and names the WW index lacks (a file already in the pack is kept); it stops on a
  box without a line, a line without a box, Japanese text, a board with text, an id the WW index serves, a missing source (test
  `test_event_scene_texts.py`). event_config.json `wwScenes`: 203 quest keys with `"label": "sceneTranscript"` (quests with a
  dialogue; the 2 board-only quests DAY 5 - 1/2 and DAY 21 - 1/2 have no label); make-events.js `wwSceneOf` takes the label
  (WW_SCENE_LABELS, test `ww_scenes_served`); event-pages.js «Scenes» note; Notices «Event Quests: how they work» › Rewards.
- **Dry regen** (copies, `tmp/i375b/dry`, served dramas = WW index + stage_gen + the scratch pack `tmp/i375b/dry_pack`): 5,170 of
  5,170 quests served before and after; only 127 stage rows change (drama fields); EV-0529, 0576, 0764, 0772, 0783, 0378, 1057,
  1161, 1237 lose `dramaOff`.
- **Live order.** `python -I recon/tools/make_quiz_dramas.py --out D:\Progetto_Restauro_KH_UX\stage_gen\files --list
  D:\Progetto_Restauro_KH_UX\stage_gen\event_dramas.json` (or let `build-resources.ps1 -Append` run it), master regen, then
  `build-resources.ps1 -Append`. Bench: A New Friend? Find the Target Pt. 1 (opening), Summer Adventure DAY 1 - 1/3 (5 scenes:
  DAY 13 card, picture, dialogue, DAY 1 card, dialogue), The Ferry Reaper closing (unnamed leader), Fetching the Dwarfs Pt. 2.
- **Left without English:** The Hidden Menace (28 boards), Halloween lwf 2321201 / 2321301 (transcript found, the animation's text
  is drawn in JP textures), Fetching the Dwarfs Pt. 1 (box mismatch), Alice & Cheshire Cat and Tag Team Tournament (2016: text found
  but merged boxes; serving them needs a user ruling on splitting the English at sentence boundaries).

**I-375b round 2 (user rulings 02-12).**
- **Alice & Cheshire Cat (EV-0131) and Tag Team Tournament (EV-0145): merged khuxwiki lines split at sentence boundaries** (ruling:
  every word kept, in order, only split; reviewed pair by pair against the Japanese; `tmp/i375b/fixes.json` «boxes», whose join is
  checked equal to the join of the wiki lines). Every box keeps its JP speaker id, so a split must also fall where the speaker
  changes. Built: The Cat's Meow Pt. 2 (5 boxes from 1 line), Through the Maze Pt. 1 (2 from 1; the «During quest» lines are map
  NPC talk, not this scene), Pt. 9 (4 from 3), Pt. 11 (12 from 5); Tag Team ★ Round 1/7 (13 boxes from 7 lines + the stage direction
  «Another tournament is about to begin...», the JP narration box), ★★ Round 7/7 (10 from 8), ★★★ Round 6/6 (5 from 4). Names
  The White Rabbit 30181 and Hercules 30451 from the 2016 package; 9 more JP portraits / BG with no text drawn. Plan 120 dramas
  (96 dialogues), 509 of the 575 boxes; event_config.json `wwScenes` 210 keys; Notices paragraph extended ({rebuilt} for the split).
- **Not fitting at sentence boundaries:** The Cat's Meow Pt. 1 (the narration has 2 boxes, the transcript 1 sentence for both; the
  2018 WW index lists both texts 201640108 / 201640109, so the second WW line existed and is not transcribed); Through the Maze
  Pt. 6 (8 Cheshire Cat boxes, 6 English sentences); Tag Team ★★★ Round 5/6 (its before drama 1450701 has 8 Hades boxes and 6
  English Hades sentences; the after drama 1451101 fits, but the quest needs both).
- **Fetching the Dwarfs Pt. 1** (19 boxes, 20 lines): boxes 0-14 match one to one by meaning; then the JP has Snow White 15
  «ありがとうございます», 16 «the dwarfs work in the mine», 17 «よろしくお願いします», Frog-hat 18 «quit sulking, let's go», while the
  wiki has Snow White «Oh!», «Thank you.», «You're very kind.», Frog-hat «Quit crying and come with us!», Snow White «You'll find the
  Dwarfs in the mine.». The JP speaker order puts the Frog-hat line last, the wiki puts a Snow White line after it: a join is
  not enough, the wiki order would have to change. Not served.
- **Searched again, nothing in English:** The Hidden Menace: khuxwiki file list (allimages «Hid», «Hidden», «Visit», «Menace»,
  file-namespace search), the 28 quest pages and the event page (no picture but the banner; Wayback copies of 2025 equal),
  the WW notice 38652 «2nd Anniversary Challenge Event!» (its only picture is the banner; text «Follow the hints to find hidden
  enemies»), web and YouTube searches (no video, no guide); Reddit cannot be read by our tools. Halloween lwf 2321201 / 2321301:
  no WW copy under any id (names_v4.tsv serves 2321001-2321101 and 2321401-2322101, not 2321201 / 2321301; the 2016 package and
  the 2018 index have neither; no WW file shares their texture names). Their dialogue is text in the lwf itself (JP strings
  «たすけて», «こわいよー», «みんなキミを驚かそうと思って» ...) plus glyph pictures «た», «す», «け», «て» (`tmp/i375b/jp_pics/
  halloween_bitmaps.png`); the khuxwiki `/Script` transcripts have 10 / 8 English lines. An English version would be a rebuild of
  the lwf strings and glyph pictures ({rebuilt}, not done: needs a ruling).

### I-375c: the worldwide English scene files, found in a donated pack (02-12)

User 02-12: look in every local archive for the ORIGINAL worldwide files of the scenes still served from transcripts or not at
all. Private work: `tmp/i375c` (tools/, `relux_unserved.json`, `cover.json`, `ww2018/` + `manifest.json`, dry regen `dry/`).

**Found: the 2018 WW download container's records are inside the ReLux Team donated pack** (`KHUX_Pacchetto_12-11-2026`,
`pkg/lang/en/index/misc.png` + `common/data`, read as data with the I-261 helper `tmp/stub_hunt/scripts/rlx.py`). Its index
(469,661 names) holds the names of the 2018 WW container index (`bundle2016/names.tsv`, names only until now) and 32,004 of them
at the very same offsets: those records ARE the lost 2018 container. Every text file the 2018 index named for the Alice &
Cheshire Cat (EV-0131, 2016) and Tag Team Tournament (EV-0145, 2016) scenes is there, at its 2018 offset.
- **Checked:** every WW box is word for word, in order, in the khuxwiki transcript (18 dramas, 100 % but one word: «I'm doing
  this just this once», the wiki drops «this»); the WW scripts present (all 8 Alice scripts) are byte-identical to the JP 4.3.1
  ones; the pictures equal byte for byte the 2016 package's copies where both exist.
- **Why the transcripts did not fit:** the WW game left some JP boxes EMPTY (a 1-byte NUL file, one shared record): The Cat's Meow
  Pt. 1 201640109, Through the Maze Pt. 6 201640404/405, Round 5/6 206450706/709, Round 7/7 206450206. Our round-2 sentence split
  was wrong on 4 dramas (10 boxes: 1450201, 1640201, 1640301, 1640701; e.g. WW box 1640202 = «The Cheshire Cat? Oh, I don't have
  time for this nonsense!»); `\f` (0x0C) inside a box is the original page break.
- **Built:** event_scene_texts.py `"texts": "ww"` (the box files from `--ww`, bytes as they are, NUL box allowed, a WW script must
  equal the JP one; pictures and names from `--ww` before JP / 2016; `--ww` files rewrite the pack's copies);
  make_quiz_dramas.py `--ww` (default `tmp/i375c/ww2018`, built by private `tmp/i375c/tools/make_ww2018.py`: texts only at their
  2018 offset, pictures / names only at their 2018 offset or equal to the 2016 package: 144 files, 29 pictures); plan
  event_scenes.json 127 dramas, the 18 EV-0131 / EV-0145 ones `"texts": "ww"` (7 new: 1640101, 1640401, 1450501, 1450701,
  1450801, 1450901, 1451101); event_config.json wwScenes: the 10 scene quests of EV-0131 / EV-0145 with the new label
  `sceneWwText` (3 new keys: EV-0131/+0 The Cat's Meow Pt. 1, /+80 Through the Maze Pt. 6, EV-0145/+180 Round 5/6), reasonText,
  event-pages.js, Notices paragraph. Tests: test_event_scene_texts.py (ww cases), test-make-events.js.
- **Dry regen** (copies, `tmp/i375c/dry`, both runs with the scratch pack `tmp/i375c/dry_pack`): only stage rows 4003998, 4004007,
  4004063 change; EV-0131 and EV-0145 lose `dramaOff` (all their scene quests served).
- **Live order:** `python -I recon/tools/make_quiz_dramas.py --out D:\Progetto_Restauro_KH_UX\stage_gen\files --list
  D:\Progetto_Restauro_KH_UX\stage_gen\event_dramas.json` (or `build-resources.ps1 -Append`, which runs it), master regen, then
  `build-resources.ps1 -Append`. Bench: The Cat's Meow Pt. 1 (narration box 2 empty), Through the Maze Pt. 6, Tag Team ★★★ Round
  5/6 (4 openings + closing).

| Missing scene | Sources checked | Result |
|---|---|---|
| The Cat's Meow Pt. 1 1640101 (texts 201640101..109) | ReLux pack | **FOUND** (all 9, 2018 offsets; 109 = original empty box); served |
| Through the Maze Pt. 6 1640401 | ReLux pack | **FOUND** (8, 404/405 empty); served |
| Tag Team ★★★ Round 5/6 1450501 / 701 / 801 / 901 + 1451101 | ReLux pack | **FOUND** (33 boxes, 2 empty); served |
| Fetching the Dwarfs Pt. 1 1000401 (201000401..419) | every source below | not found (2020 event: no WW container we have is later than 2018 for texts) |
| The Hidden Menace 1711610..880 (NPC 39301..39328) | every source below; the donated workbook (banner only) | not found (BG 29999 is in the 2016 package: the plaza, no text) |
| Halloween lwf 2321201 / 2321301 | every source below | not found (pack: 2321001/1101/1401..1901 only) |

Sources searched (by name in each index, 0 hits unless said): WW OBB 5.0.1 / served index `names_v4.tsv` (+ v3, v33, v35, names49),
IPA 4.3.1 `names_addnl.tsv`, IPA 4.4.0 `names440.tsv` / `names440misc.tsv`, `apk501/aliud_index.txt`, `assets431` misc index,
`tmp/darkroad/aliud431_index.txt`, the 2016 package (`bundle2016` files / scan: no event texts), the 2018 index (names: 48 hits,
data now found), ReLux pack 12-11 full + 12-11 update + 18-11 en / jp indexes (same 469k names, the finds above), thethiny data
(1.0.1 / 1.1.3 / 1.2.3 apk assets, 4.4.0 OBB = obb76, jp_final_4.3.1 = JP), donations (`private/donations` = master JSON only),
a donated event workbook (1,473 pictures = event banners, one per row), a donated screenshot / video archive (
2018-09..2019-08: no Hidden Menace (2018-04) or Halloween Scenario (2018-10-21..31) dates), JP 5.0.1 / JP 4.4.1 IPA skipped (no
English).

**More in the pack (not wired, leads):** names the served resources (`names_v4` + addnl + stage_gen) lack: 586 `text/drama` files
(514 at their 2018 offset) and ~90 SEQ scripts of WW scenes no served stage row cites (1170101..1331301, 2350101..: 2016-2017
content, e.g. 201190101 «Nice timing, Kid. We just got a new post.»), 134 `text/ui`, `img/tutorial/tutorial_48..65` (12 of the
I-159 tutorials 49-65), 891 `img/Cutin` (6 of 90xxx; none of 301051-301684), 643 `cocostudio/publish`, lwf/drama textures. To map
before use: provenance by offset (2018 index) or equality with the 2016 package, as here.

**«!» drawn like «/» (bench 02-12, Tag Team ★★★ Round 5/6 opening): original look, no change.** The text files hold a plain
ASCII «!» (0x21), as the 2016 story files. The JP scripts and the WW ones use the same SEQ commands (no font or style field: the
4004 box record is name + text id only; the window effect on slot 5005 is 1012 in both 1450501 and Quest 8's 1010201). The client
draws every normal dialogue box (window effects other than 1011) and the speaker name with the font
`cocostudio/publish/Cinema_Calligraphy_Web.ttf` of its own misc package; the WW 5.0.1 APK copy is byte-identical to the IPA 4.4.0
WW copy and to the JP one, and its «!» glyph is a slanted stroke with a dot (it reads like «/»). Quest 8 «Jiminy Crickets!» uses
the same box and font, so it shows the same glyph. Window effect 1011 (narration: 102 uses in the 2016 scripts, 2 in the event
plan) uses the other label, whose font (the WW misc maps DFPSoGei / PNGoIWA / PRGoth to one PRGothIWA-Dm file) has an upright «!».
Coverage check: every character of every `text/drama` file in the generated pack (story, I-375b transcripts, I-375c WW texts) is in
the Cinema font's cmap (none would draw blank). Private check files: `tmp/i375c/bang_excl` (font renders, client notes).

### I-375 The Hidden Menace: the 28 hint boards in English (02-12)

User ruling 02-12: the 28 boards of «The Hidden Menace» (EV-0429, one before scene per quest, 1711610..1711880 step 10) are
rebuilt in their worldwide English form from footage of the original worldwide game (one community-recorded play-through video
per quest, approved by the user; private, never in the repository). The JP 4.3.1 scripts are picture scripts with no text box
(1711610..1711670: the 320-byte quiz shape; 1711680..1711880: the same with the black BG 29999 and NARRATION 99999 faded in) on
the pictures 39301..39328, where the words «ここに敵が隠れているぞ!» are drawn under a circular photo of the room. The worldwide
board reads «There are hidden enemies here!» (same frame, photo and arrow).

- **Boards.** Private `tmp/i375c/hm_work` (tools `detect.py`, `grab.py`, `build_boards.py`): every video's first minute at 4 fps
  matched on the 28 JP pictures (each video matches exactly one picture, its quest's: no mislabelled video, no quest without its
  board, one board per quest); the board window extracted at the native rate; among the frames whose board is at rest (closest
  to the JP board), the sharpest; registered on the JP picture (scale ~1.1248, offset ~(0.6, -7.8): the footage is shifted up
  ~7 px; clipped grey difference 2.8-3.6). Each picture = the JP picture with its board (the non-black box, 2 px margin) replaced
  by the registered frame; outside it (black margin, the recording's SKIP label and player bar) the JP picture. Manifest
  `boards/manifest.json` (video, time, registration per picture); contact sheets `review/sheet_1.png`, `sheet_2.png`.
- **Built.** `event_scene_texts.py`: a board with `"footage": [picture ids]` takes those NPC pictures from `--footage`
  (make_quiz_dramas.py, default private `tmp/i375c/hm_work/boards`) before `--ww` and JP; a picture the script lacks, one the WW
  index serves, a missing file or footage on a dialogue stop the run; the pack's copies are rewritten (test
  `test_event_scene_texts.py` `footage_boards`). `event_scenes.json`: 28 boards (155 dramas). event_config.json `wwScenes`: 28 keys
  EV-0429/+0..+270 with the new label `sceneFootage` (make-events.js WW_SCENE_LABELS, reasonText, event-pages.js «Scenes»;
  test `ww_scenes_served`). Notices «Event Quests: how they work»: a paragraph after the scene ones ({rebuilt}).
- **Dry regen** (copies, `tmp/i375c/hm_work/dry`, both runs with the scratch pack of make_quiz_dramas.py): 5,170 of 5,170 quests
  served before and after; only the 28 stage rows 4004462..4004489 change (beforeDramaId / Type, validBeforeDrama); EV-0429 loses
  `dramaOff`, gets `sceneFootage`.
- **Live order.** `python -I recon/tools/make_quiz_dramas.py --out D:\Progetto_Restauro_KH_UX\stage_gen\files --list
  D:\Progetto_Restauro_KH_UX\stage_gen\event_dramas.json`, master regen, `build-resources.ps1 -Append`. Bench: Beginner #1 (the
  320-byte script) and Intermediate #1 (the BG / NARRATION script) show the English board, SKIP closes it.

**Bench 02-12 (Anguis save, rev 437): verified, no change.** The WW lines of the scenes (`text/drama/2024208NN` /
`2024209NN`, cited by id inside each lwf) settle the variants: 2420801 = lines 01-05 (Ursus vs Invi), 2420802..05 = lines 06-12 (vs
Aced: «You! I deemed you unworthy ... I could use someone like you in my Union»); 2420901 = lines 01-03 (Invi: «I'm impressed,
Aced»), 2420902..05 = lines 04-09 (Aced: «You are indeed worthy! ... you must disappear!» - «Ira!» - «This ends now.»). So Ira
stepping in at the close of Pt. 1 is the original non-Ursus scene, and its showing to an Anguis player proves the client applies
the type-1 Union offset on event stages too. Target Master Aced for Anguis Pt. 1 = khuxwiki «The Keyblade War» table.

### I-375d: the after boards of the 3rd Anniversary quiz, Dark-Winged Warrior reruns (03-12)

Remaining `dramaOff` after master rev 438: EV-0600 Halloween Scenario (2 lwf, ruling pending), EV-1032 Fetching the Dwarfs Pt. 1
(ruling pending), EV-0763 Pop Quiz 2/10, 3/10, 6/10 (after scenes), EV-0565 / EV-1093 Dark-Winged Warrior 12/12.
- **Dark-Winged Warrior 12/12 reruns.** EV-0565 and EV-1093 list the same donor stage 735020 as EV-0764 and share its stage row
  4000041, which already plays the WW scenes 2340901 / 2341001 (wwScenes EV-0764/+110). Only the label was wrong (the Details said
  «scenes off» while they play): wwScenes keys EV-0565/+110 and EV-1093/+110 with the same ids. Stage row unchanged.
- **3rd Anniv. Pop Quiz after boards.** The donor rows 740271 / 740272 / 740275 have an after drama (1900503 / 1900505 / 1900509):
  in JP 4.3.1 the same 320-byte quiz script as 1900501 (only the picture id differs, every revision checked) on a text-only board
  (JP revisions `39103.00000074`, `39105.00000081`, `39109.00000086`: panel, no separators, centred text explaining the answer).
  The English text is the khuxwiki «after-quest text» already in `quiz_texts.json` (`afterText`). Private builder
  `tmp/i375d/build_after_boards.py`: panel rectangle of the JP board, board.py renderer (same art, font, edge and shadow as the
  approved question boards), paragraph break as JP (63 px). Plan `quiz_dramas.json`: one more board per stage with `"after": true`
  (dramas 1906189..1906191, pictures 39489..39491); `event_config.json` quizDramas `after` (make-events.js `quizDramaOf`: one
  board per after scene of the record, every id available, else the run stops; test `quiz_after_board`). Label stays quizBoard.
- **Served:** master rev 439 (stage rows 4000021 / 4000022 / 4000025 get `validAfterDrama 1`), resources 240 (`-Append`).

### I-375e: the Halloween Scenario cutscenes 2321201 / 2321301 in English (03-12)

User ruling 03-12: rebuild in English. EV-0600 «Find the Keyblade Wielders #1» (before 2321201) and «#10» (after 2321301), JP 4.3.1
lwf only (no WW copy under any id).
- **What the lwf shows.** The dialogue is not inside the lwf: events `dispString_2023212NN` / `2023213NN` make the client draw
  `text/drama/<id>.txt` in the balloons (as the WW cutscenes, e.g. 202321401..416). Cited: 2321201 201-204, 207-213 (205 / 206 not
  cited); 2321301 301-311 (JP has no 306 file: the original JP scene showed an empty box there, label «そうだね»). The Japanese
  label / linkage strings («たすけて», «こわいよー» ...) are Flash names, never drawn. The only drawn words: the lettering «たすけて───»
  of `80_etc_mc_txt_help_mov` (2321201, twice: wiki «???: Help...»), four glyph pictures (ビットマップ 6/5/4/3, 20 px cells,
  24 px pitch, typed in with fades) and a dash picture (ビットマップ 2, three copies; no words, kept).
- **English lines** (private `tmp/i375e/texts`, khuxwiki `/Script`, every word in order, split only at sentence boundaries):
  2321201: 201 «It's scary in here.» 202 «Is this where you're meeting the others?» 203 «Maybe they're hiding somewhere waiting to
  jump out and frighten you!» 204 «It is Halloween, after all.» 207 «See?» 208 «They're trying to scare you.» 209 «Help!» 210
  «${PLAYER}, help me!» 211 «I'm so scared!» (JP こわいよー) 212 «Run, ${PLAYER}!» (JP 来ちゃダメよ; the wiki lists it before 211, the
  two boxes open 5 frames apart, labels 1243 / 1248) 213 «...Maybe I was wrong.»; the two «Help...» = the lettering.
  2321301: 301 «Thanks for coming to our rescue, ${PLAYER}.» 302 «The whole thing was Moogle Head's fault! He invited you here to
  try to scare you.» 303 «Who knew this place would really be haunted?» 304 «Where is he anyway?» 305 «Let's wait outside. This
  place gives me the creeps.» 306 «Okay!» 307 «Let's go outside and join in the Halloween fun!» 308 «Ha!» 309 «Gotcha, kupo!» 310
  «Trick or Treat!» 311 «...Guys? Wait for me!» (the wiki line «Ha! Gotcha, kupo! Trick or Treat!» over the three Mog boxes
  クポー！ / お菓子をくれないと…… / いたずらしちゃうクポ！). Manual line breaks at ~28 characters, as the WW cutscene texts.
- **Lettering** {rebuilt}: H E L P in DFPSoGei-W5, the game's own font (user review 03-12), white, size 23 (the font's caps beside
  its kana of the JP glyph height), strokes eroded at 8x until the ink of the four letters equals the four kana (385 px), each
  letter centred in its JP cell, same texture sizes; private
  `tmp/i375e/build_help_glyphs.py` -> `tmp/i375e/rebuilt/2321201`; the dash pictures stay.
- **Textures the JP dump lacks.** The JP container stores identical files once: 2321201 declares 77 textures (36 absent, Chirithy
  and the balloons among them), 2321301 414 (321 absent: the four Keyblade Wielders' parts). Private recovery (`tmp/i375e`
  sig.py, recover.py / recover2b.py, recover3.py; result `tmp/i375e/recovered/<id>`): (1) the same placement signature (size +
  every placement matrix of the bitmap) in another cutscene, WW 23xxxxx (served index) or JP (553 folders), identical pixels;
  between pixel groups the one with most copies wins (user review 03-12: preferring a JP copy picked a light 97x24 ellipse of JP
  2021501 for the characters' floor shadow, 1 copy, against the dark shadow of 162 cutscenes); (2) a texture whose size matches exactly one JP-present texture of the same lwf (Flash duplicates, e.g.
  eight 62x70 head pieces); (3) the last four (Mog's held item 165x71, kira 50x50, 35x35, 136x55) by exact signature in JP
  2400101. Every declared texture is now covered (515 files). Renders: `tmp/i375e/review` (r1201_v3_*, r1301_v3_*, help_lettering_jp_en). The Afro wielder's white afro, swirl glasses and
  yellow nose are his worldwide look (identical in the WW cutscene 2340801, `r1301_v3_afro_vs_ww.png`). Uncertain textures (58, a
  candidate group with other pixels exists: mostly face expression variants of the same slot) listed in `tmp/i375e/uncertain.tsv`.
- **Served by** `recon/tools/event_lwf_scenes.py` (plan `event_lwf_scenes.json`, run by make_quiz_dramas.py, so by
  build-resources.ps1; test `test_event_lwf_scenes.py`): JP lwf as it is, textures rebuilt > JP > recovered, English texts;
  stops on any gap, on Japanese in a line, on a drama or text id the WW index serves. Sounds the lwf cites and WW lacks
  (quest_se_1047event1_01/02, quest_se_1048event1_01 = AKB 512001790 / 512001800 / 512101810) come from jp_sound_effects.py
  in the same build. Map background event `mapBG_3840_1560_DB_0025_00_00`: room DB_0025_00_00 is in rooms_gen (bench check).
- **Wiring.** event_config.json wwScenes EV-0600/+0 before [2321201], EV-0600/+90 after [2321301], new label
  `sceneLwfTranscript` (make-events.js WW_SCENE_LABELS / GENERATED_LABELS, reasonText, event-pages.js), Notices paragraph
  (routes-info-album.js, {not original} / {rebuilt}). EV-0600 loses dramaOff at the next regen after make_quiz_dramas.py.

- **User review 03-12:** renders approved (HELP in DFPSoGei-W5, floor shadow ranked by cutscene votes, the Afro wielder's head = the WW 2340801 one). Fetching the Dwarfs Pt. 1 (EV-1032/+0): the 19 before-quest lines of the khuxwiki script, one per JP box with the same speakers; the «During quest» line is map talk, not part of the scene (no reorder needed).

### I-375f: map NPC talks still in Japanese (03-12)

User bench 03-12: Snow White on the map of «Fetching the Dwarfs Pt. 1» spoke Japanese (text/drama/204000201). 39 text/drama
files of the generated pack were JP 4.3.1 fallbacks of `recon/tools/import_npc_talk.py` (a scan that counts «ー» finds 45: the
other 6 are English WW originals using that dash). English sources, none ours: EV-0131 Through the Maze (16 talks + 5 silent
ones) = ReLux records at their 2018 WW container offset (private `private/npc_talk_ww2018`, `--ww`); EV-0600 / EV-1032 / A Massive
Menace (6) and EV-0178 Colossal Creatures (18) = khuxwiki «During quest» lines (private `npc_talk_en.tsv`, kind wiki; 204900601
/ 204900603 differ in meaning from the JP but match order and speaker). `import_npc_talk.py` stops when a talk stays Japanese;
`--check-pack` (run by build-resources.ps1 after btf_fix) stops the build on any Japanese text/drama file in the pack. Still
silent: 200000001 / 200000002 (no source). Notices: «Event Quests» paragraph. Served in resources 242 with the Halloween #10
wing fix (I-375e v4: a missing texture takes the only JP-present same-size sibling of its sub-animation, 7 files).

## I-397: Daily Challenge days on the first day's page (07-12-2026)

User bench 07-12 on EV-0112 «A New Challenge Event for a New Year!»: six of the seven days end in the same Wonderland room «Fork in
the Road» with the same 8 chests (none in the first area), the Agrabah / Dwarf Woodlands / Coliseum / Castle days included.

- **Cause.** A multi-day series has one khuxwiki page per day («Daily Challenge Event (01/02/2017)» ... «(01/08/2017)», all quests named
  «Daily Challenge Event»). The run rules of the private builder (`tmp\events_p1\pilot\workuild.py`, «page of the run (title
  suffix)») took the run's start date for every quest, so all days got the first day's page: areas, enemy rows, target (Ice Plant
  for all of EV-0112), level, chests, raid boss, and for the JP twins the map found by those contents (EV-0218: all 7 days on
  708110). I-318 had only replaced the first room by the donor row's thumb room. The objectives (game data) were right: the
  page mismatch showed as «objectiveResolved» / reward conflicts.
- **Fix (private record patch #30, 07-12-2026, `tmp\events\genmaps_fix`).** Day page: day k = (stage id - lowest stage of the record)
  / 10 (one donor stage row per day, calendar order), page = series + (start + k days); checked on 120 quests where page room1 =
  thumb room and objectives agree, the other 11 differ only by room variant or objective wording. `dc_day_pins.json` (131 pins) is
  read by build.py into P10_PAGE_PIN; `build_hole.py` rebuilt into a scratch dir; `patch_dc_day_pages_merge.py` takes the rebuilt
  quests, keeps I-318 (first area in the thumb room when it can carry a map: 24 quests; not DB_0018_01_00, an incomplete room) and
  keeps generated a JP twin the list cannot serve (EV-0362 524020 / 524040: Gold Tricholoma rows 170505901 / 180671501 not in
  the master; EV-0210 507060: Special map 60422); then #21 chest codes, #26 cautions, #15 materials, #20 coin drops and #24
  original drops again (`dc_chain.sh`; quests outside the pins restored, coin rows renumbered onto the existing rows).
- **Result (scratch make-events + gen_story_maps on the 131 quests).** 127 served now, 4 after the build (EV-0204 506040 and
  EV-0298 517090: maps to generate, their day pages have the chests their «Open all treasure chests» objective needs, held
  before; EV-0218 508040, EV-0362 524070: JP twins to import). 120 maps generated, audit: chests objective without chests 0,
  enemy on a start 0, start off the originals 0, severe crowding 0; validate_maps --jmp: 7 maps with a part unreachable
  (4003962 EV-0112 day 2, 4004043, 4004110, 4004156, 4004157, 4004160, 4004283: long day routes through rooms the originals
  do not join with our doors) against 6 before (EV-0106).
- **Left.** EV-0089 501900-501930 (days 12/01-12/04: no page in the dump), EV-0138 503240 (room «Dwarf's Cottage: 2nd Floor» with
  no code), EV-0224 509070 (target row), EV-0289 516180 (no enemy rows): still on the first day's page. make-events.js
  `sharedDayPages` warns on every dated page shared inside a record (4 pages now).
- **EV-0112 day 1 (4003961, page 01/02 right).** The 8 chests of «Fork in the Road» are the page's (none in Tea Party Garden),
  179-300 apart on or near original chest points (4 within 63), spread from x 1760 to 3800: the left third, where the originals
  also put chests (1370,682 x4; 678,672 x3; 772,1578 x3), gets none. No way back: genAreas.backExits is false on every Part 10b
  map, while all 18 JP maps that join Tea Party Garden and Fork in the Road have doors both ways (381 of 499 JP multi-part event
  maps have a way back somewhere): ruling for the user.

### I-397 follow-up: back exits on generated maps, EV-0050, validation (07-12-2026)

- **Ruling (user 07-12-2026): generated multi-area event maps get doors back to the previous area, as the JP originals.**
  make-events.js `backExitsOf`: every generated map with two or more areas has backExits, except a branched map (one path per
  attribute) and a map where two following areas are the same room (Corridor (1) / (2) / (3): the originals JP 706830 / 69720 have
  no way back there); a record can still set `noBackExits: true`. The records' `backExits: false` was the builder default, not a
  ruling. Now 83 of 138 multi-area maps have back doors (55 left without: a repeated room). The back doors are the original doors
  of the room pair where an original map joins them (orig_room_points, as the forward doors), else the world_links door, else the
  old rule.
- **gen_story_maps.py.** On a back-exit map an arrival keeps BACK_GAP (120) from every door of its part: the back door from the
  part's entry and from the arrival of the way back, that arrival from the forward / back / branch doors, and an exit moved off an
  enemy stays off the arrival of the way back (validate_maps: an arrival within 96 of a door sends the player back at once).
- **EV-0050 «High Score Challenge: Attack with LUXury!» (590060).** Held as «raid or Special stage 971012»: its quest is the JP map
  60422 at +10 (levelShifted, a copy under its own stage id), and the Adamantite «Treasure Trove Pt. 3» Special stage 971012
  (rev 450) loads the same file, so make-events.js counted the whole record as a Special one. Now a levelShifted quest's map key
  is only the source of its copy (`isOwnCopy`), never a raid / Special match; the Special map itself still counts. EV-0050 was the
  only entry held that way (raid / Special entries 1 -> 0); it is served once its copy is imported. The same rule lets EV-0210
  507060 (05/31/2017 day page) take its JP twin 60422 at +40 instead of a generated map.
- **Validation of the 183 maps that change** (the 120 day-page maps of I-397 and every map whose back exits change; scratch
  `tmp\events\genmaps_fix\scratch`). validate_maps with one cls dir (maps_x) reported 7 «unreachable» maps (4003962, 4004043,
  4004110, 4004156, 4004157, 4004160, 4004283): their rooms (AG_0003_01_00, DW_0004_00_00, ...) have their collision only in
  rooms_geniles, which gen_story_maps.py reads (extra_cls_dir) and validate_maps cannot. With every room's collision and the
  jump landing of I-371 (the CHP cell centre, as the generator): 1 map with an error now, the same 1 on the served maps (4005214
  part 4, an arrival 64 from a door: older than this change), 0 new. Audit: chests objective without chests 0, starts off the
  originals 0, enemy within 96 of an arrival 1 (4005325 Going the Distance R2: the footage group at 1000,1490 next to the
  original arrival of the way back, as served); severe crowding 4 quests (4003796, 4003948, 4003988, 4005321: the keep-out around
  the arrival of the way back, next to the forward door, pushes the teams towards the entry; 4003948 is a day-page map).
- **Combined rebuild:** after this, every event quest is served (scratch make-events: 5,212 of 5,218 before the import and map
  build; the 6 left are the 2 maps to generate, the 3 JP twins / copy to import and EV-0050).

### I-397 follow-up 2: page rooms, portals, team and chest spacing, Ballroom lines (07-12-2026)

User bench on rev 460 / resources 259 (EV-0112 «A New Challenge Event for a New Year!»).

- **Page rooms (01/03 Bazaar: the rooftop led straight into the desert).** The Part 10b areas kept only the khuxwiki rooms with
  enemy rows. Private record patch #31 (`tmp/events/genmaps_fix/patch_page_rooms.py`, backup `.pre31`, last step of
  `dc_chain.sh`): every infobox room (room1..roomN, page order; «A, B» = two rooms, «xN» dropped, the «Trecherous» typo fixed)
  is an area, empty when it has no row (`pageRoom: true`); variants «Name A..E» / «Name (n)» are one page room; an empty room on
  the same room as a neighbour is not added (Merchant's Madness and Parched Sands are both AG_0003_01_00); empty rooms after the
  target area are dropped. Audit of the 629 records with genAreas: 4 quests gain 11 rooms (EV-0112 502690 +6, EV-0130 502960
  +3, EV-0193 505050 +1, EV-0402 720170 +1); 3 rooms have no served room (Dwarf's Cottage: 2nd Floor x3, I-397); the 13 branched
  HSC maps are left as they are.
- **Portals.** The khuxwiki walkthroughs name 11 portals («a portal behind the Cannon Guns leads straight to the Target enemy»,
  the Copter Fleets of EV-0193...). A record area gets `portals` [later area] and `shortcutGuard` (the enemy name in front of
  it); make-events.js passes next = [k + 1, ...portals] (a portal back, onto the next area or beside `next` holds the quest) and
  keeps the way back (`backExitsOf`: only `next` itself means a branched map); gen_story_maps.py accepts back exits on such a
  portal chain and places the guard team EXIT_KEEP..EXIT_KEEP+150 in front of the portal (nearer the entry, out of the entry /
  way-back arrival keep-out). A portal is an ordinary exit of the original MAP format (the client draws it as a portal); it lands
  on the destination area's arrival, not «the middle section of Mine: Section 2» (EV-0268 515050: the destination is the next
  area anyway, no portal added; 515030 likewise).
- **Not modelled:** EV-0112 01/03 Parched Sands «the top exit, guarded by a Bandit, leads back to the left side of the map»: an
  exit into the same part is not in our generator (the way back of the room goes to the previous room).
- **Team spacing (01/04 Mine: Section 2 «overcrowded»).** The originals of the series (EV-0218 4004218 / 20 / 22 / 23, one-member
  teams) keep team centres a median 226 apart (min 199); ours 164 (min 160). `group_centre` now wants TEAM_GAP_WIDE 220 where the
  room allows, else TEAM_GAP 150. 4003963: nearest neighbour median 164 -> 233, min 160 -> 226.
- **Chests (01/07 Storehouse: 15 chests and 10 Pretender teams piled in one strip).** Reference: JP 740435 (BC_0001_01_00, 10
  chests among 21 Pretenders): chests a median 142 apart (min 113), a Pretender 67-78 from its chest, the other enemies 650+;
  the 4.3.1 story maps with chests and Pretenders: chests 150-800 apart (`tmp/events/genmaps_fix/pretender_ref.py`).
  `event_chest_spots`: the whole pool past its first eighth, EXIT_KEEP from the doors, CHEST_WIDE 140 apart and CHEST_ENEMY 120 from
  every enemy where the room allows (then 70, then the old 80 / 0). 4003966: chest-chest min 80 -> 144, chest-enemy min 40 -> 120.
- **Ballroom lines (01/08).** Walkthrough: «The enemies form lines, with each line containing one LV 10 enemy.» No original map
  of the day; the JP Ballroom map of the series (4004222) has no lines (two zig-zag rows of single Chomper Eggs), so the geometry
  is ours: private patch #32 (`patch_ballroom_lines.py`, backup `.pre32`) writes `layout.groups` / `target`: six walls at x 1080,
  1560, 2040, 2520, 3000, 3480 across the walkable height of BC_0004_00_00 (one colour block of the page each, its LV 10 member at
  its page position, members 120-160 apart), the two extra Red Nocturnes at x 3840 and the target at (4000, 800).
- **Scratch check of all 923 generated maps** (`tmp/events/genmaps_fix/scratch/run_full2.sh`, live records): make-events 5218 of
  5218 served; rooms exact 923, unknown enemies 0; validate_maps (merged collision dirs, I-371 jumps) errors 1 (4005214, as live,
  28 live -> 1); standard validate 23 (the known missing-collision false positives, 49 live); audit: enemy on a start / arrival 1
  (4005325, the approved Going the Distance footage group), crowding flags 31 -> 24 quests, severe 4 -> 3, chests objective
  without chests 0. Note: replaying `dc_chain.sh` from `.pre30` no longer reproduces the live records (EV-0218 508040 gets 708110
  instead of 708140): patches #31 / #32 were applied on the live records, not through a replay.
- **HSC score labels benched (07-12-2026, user):** after a login with EV-0050 «Attack with LUXury!» kept, the Medal List Score sort shows its bonus medals (they read +0% when the HSC was kept mid-session: the client reads the open HSC lists at login).

### I-397 follow-up 3: room order of the portal maps (07-12-2026)

User bench (rev 461, EV-0112 01/03 Bazaar, 4003962): «the room scrolling is broken, the rooms are not in order». The chain itself was
right (dest_part 0 -> 1 -> ... -> 8, back exits k -> k-1), two things made the walk look out of order:

- **The portal was the guided route.** The exit records carry the route left (`dist`) and the parts left (`field4`) to the target,
  as the originals do (shortest route). The rooftop portal (0 -> 8) read field4 1 against 8 for the chain door, so the client's
  target pointer led into it and the player came out in Scarab Sands, walking the rooms backwards. `gen_story_maps.py`
  `build_event_areas`: on a portal map (chain with `portals`), route and parts left follow the chain door only, and a portal
  exit reads one more than its area's chain (`rem[k] + 1`, `steps[k] + 1`): a hidden shortcut, never the guided way.
- **The way back into area 0 landed by the portal.** The forward door of area 0 toward area 1 had no original source (a rule
  door at (3040, 1120)), but the way back from area 1 took the arrival of an original door pair (668, 1640), on the other side
  of the room. Now an original `backArrive` is used only when the previous area's forward door is itself original / layout
  (`fwd_src`), else the arrival is next to the forward door. On the rooftop the 80-unit grid has no point within 1440 units of
  that door (narrow walkway): `back_arrival` then takes a walkable pixel ~240 units in from the door (doubt line in the report).

Scratch regen of the 923 maps (`tmp/events/genmaps_fix/scratch/run_full2.sh`): exits change on 11 portal maps (guidance:
4003962, 4003992, 4004155-4004161, 4004280, 4004284) and 4 maps (way-back arrival: 4003795, 4003962, 4004160, 4004386); nothing
else in the exits. validate_maps I-371 reading 1 error (also live), standard 23 (all live), audit unchanged (crowding 24, severe 3).
Test `test_gen_story_maps_events.py`: the portal never reads shorter than the chain door; the way back into area 0 lands within
400 units of its forward door. The Parched Sands top exit (back to the left of the same room) is still not modelled.

### I-403: one KEPT card per quest set (07-12-2026)

Tester report: keeping EV-0042 «Welcome to the Jungle!» (the «Jungle Book Event!» card) listed two identical KEPT cards. The event runs two weeks with one row per day (14 rows, the same 2 quests); `keptCards` lists the rows of today's PT weekday, so the week-1 and week-2 rows of that weekday both matched. Now one card per quest set (the first row in index order). Same on EV-1075, EV-1111, EV-1148, EV-1189, EV-1224, EV-1271 («Time Missions!»). Server code only (routes-events.js), test `kept_two_weeks_one_card`.
- **I-397 follow-up 4 (07-12-2026, user bench, patch #33):** EV-0112 01/03 Bazaar (4003962): the rooftop door to Merchant's Dwelling had no original source (rule: right edge of the rooftop, 3040,1120). The user stood at the right door; the bench screenshot matched on the stitched room art (TM_CCOEFF_NORMED 0.848, 0.5625 frame px per map unit) gives the feet at (1064,1551). Our collision reading keeps that ledge as an island (x 1035-1080) apart from the entry component (the client reaches it, probably dropping from the walkway above, which the jump reading does not model): new layout keys in `gen_story_maps.py`: `exitKeep` (an exit seen reached in game: no snap, no reachability assert; noted in the doubts) and `portalAt` (the area's other doors in next order on a walk grid point, else the farthest-point rule). Record: area 0 exit (1060,1556) + exitKeep, portalAt [(280,1760)] (the portal stays beside its Cannon Gun), area 1 backArrive (720,1595) (the island is too short for an arrival 120 from the door). validate_maps (I-371 reading) reports «exit (1060,1556) unreachable» on part 0: a known false positive of our collision reading. Test: portalAt swap + exitKeep in test_gen_story_maps_events.py.

### I-397 follow-up 4: the dark vortex on wiki portals (07-12-2026)

User ruling 07-12: a portal off the room chain (a khuxwiki «portal», e.g. «There's a portal behind the Cannon Guns that leads
straight to the Target enemy») shows the dark vortex with the exit arrow inside, as in the original, not a plain arrow.
- **Original evidence.** The JP 4.3.1 warp maps 711050 (DB_0008_00_00), 711040 (AG_0003_09_00), 711020 (CD_0012_02/03),
  706830 (DG_0200_27_00) and 69720 (DG_0100_02_00) place the vortex as an NPC record of the MAP part: id **5528**, type 4,
  facing 1, no talk, on the exit (91 exit/vortex pairs, median offset +4, +11; +5, -10 over the Corridor of Darkness rooms,
  I-260). **5529** (the white vortex) stands about 160 left of the arrival point in the multi-part warp maps (12 pairs,
  -130..-200, -2..-26). Both are already served (I-260, benched 11-11): no resource import.
- **Generator** (`gen_story_maps.py build_event_areas`, code in commit f6bf2296, whose message is about I-402): on a portal chain
  every portal exit (`doors[k][1:]`) gets 5528 at (+5, -10); the chain doors and the way back get none. No 5529: the portal lands
  on the area's ordinary arrival point (shared with the chain door), where a white vortex would mark the normal entrance too.
  Test `test_gen_story_maps_events.py` (portal map EVD now on a non-corridor room: one 5528 on the portal, none elsewhere).
- **Scratch regen** of the 11 portal maps (4003962, 4003992, 4004155-4004161, 4004280, 4004284): one vortex each, on its
  portal exit; validate_maps with the merged collision dirs and the I-371 reading 0 errors (the standard one only the known
  rooms_gen false positives of 4003962 / 4004156 / 4004157 / 4004160); audit: no new flag. Live: build-resources -Append, master,
  revision bump, update-resources (no record or import change).

### I-404 kept event boards focus (07-12-2026)

Tester report: «Be Our Guest!» (EV-0047) kept, its Event Boards screen showed the Story week's Halloween set. The set mapping was right; the focus rule (one set handed out) preferred the week's set until a quest of the kept event was started. Now the kept set wins over the week's when nothing focused and over a focus older than the keep (`player.events.keptAt` vs `player.eventCoinFocusAt`); a quest of another set started after the keep still moves the focus. Server code only (relogin). Supersedes the 08-11 ruling «a set of the week wins over the kept one when no quest was started».

## I-405: Pretender mimics on generated maps (07-12-2026)

Tester report: Pretenders that fight without being opened. In the original story maps (1,444 parsed by recon/tools/mapfile.py) every Pretender-type team (Pretender 95, Great Pretender 69, King Pretender 32, target teams included) carries team kind 5 at record +0x18 (1 + hidden bit 4): an «Item Prize» chest on the field, the battle starts when it is opened; the CAUTION bit (2) is never set on them. Kind values seen in the originals: 1 (4,721 teams), 2 (144), 3 (213), 4 (77, hidden ambushes: Shadows, Possessors...), 5 (209, all Pretender-type). The generator wrote 1 or 2 (khuxwiki {{caution}} rows); `gen_story_maps.py` now writes 5 for a team made only of `MIMIC_NAMES` (test in test_gen_story_maps_events.py: a Pretender team on a {{caution}} row -> 5, a Shadow team stays 1). Affected: 22 generated maps / 94 teams; scratch regen `tmp/events/genmaps_fix/scratch/gen_mimic` differs from live only in those kinds. Imported originals unchanged (byte copies). Audit scripts: private `tmp/kind_survey.py`, `tmp/pret_served.py`.
- **I-404 ruling (07-12-2026, user):** the kept event's Event Boards win (replaces the 08-11 rule «the week's set wins over the kept one»): «if the user keeps an event he must see its boards». One set at a time stays (the client has one Event Coins field); starting a quest of another set still moves the focus there.
- **Bench OK (07-12-2026, user, rev 463 / res 263):** EV-0112 01/03 Bazaar (wooden door, way back, dark portal vortex), Pretender mimics open as chests (I-405), «Be Our Guest!» shows its own boards when kept (I-404), «Welcome to the Jungle!» one KEPT card (I-403).
- **Bench OK (07-12-2026, user, rev 463):** EV-0193 Dodging Darkness 4004156 (Flower Glade) and 4004157 (Path to the Chateau A): portals show the dark vortex (NPC 5528) with the exit arrow; the target pointer follows the normal route.
- **Crowding check (07-12-2026, user, rev 463):** the 3 maps still flagged as severely crowded (4003796 EV-0083 Bazaar HSC, 4003948 EV-0106 Underground Waterway, 4003988 EV-0125 Warehouse Advanced) look fine in game; the flag stays informative. 4003796 exit not on a door: general fix in progress (exits on the room's original exit points).

### I-397 follow-up 5: generated exits on real doors (07-12-2026)

User bench (rev 463): EV-0083 4003796 «High Score Event: 11/18 - 11/24» had an exit in the middle of the Bazaar: Upper Level floor.
Cause: with no original door of the room pair in our walk component (or none at all), `build_event_areas` fell back to a rule point
(241 forward doors, 54 back doors on the 923 generated maps). `door_cands` now tries, in order: the original door of the pair
(walk component), the world_links door, then **any original door of the room toward another room** (`original_any`: the farthest
from the area's entry for a forward door, at least HUB_GAP from it so a one-door room keeps its door for the way back; the
nearest for a way back), then the original door of the pair that our collision reading puts on an island of the room
(`original_island`, kept where it is with `exitKeep` / `backKeep`, like the rooftop door the user stood at), and only then a rule
point. Scratch regen of the 923 maps (`tmp/events/genmaps_fix/scratch/gen_door`, audit `door_audit.txt`): forward rule doors
241 -> 19, back rule doors 54 -> 3, quests with a rule door 73 -> 16; 4003796: doors `original, rule, original_any, original,
original` / back `original, rule, original_any, original, original_island` (the area-5 way back on the AG_0002_00_00 wooden door
(1099,1548)). validate_maps (merged collision, I-371 jumps): 8 maps with an error against 28 live; new ones: 4003796 / 4003858 /
4004160 on the wooden door the user reached (island false positive), 4004386 (CD_0003_00_01 way back (1455,632)) and 4005321
(WL_0002_01_00 forward (2500,2555)) on island doors to check on the bench. Audit: exits off original doors 364 -> 308 rows,
severe crowding 3 -> 2 quests (4003796, 4003948 out, 4004160 in). The remaining 22 rule doors (16 quests) are in one-door rooms
(Storehouse AG_0001_15_00, Abandoned Building AG_0001_14_00, AG_0001_01_00: their only door is the way in) or branch / portal
areas; list in `door_audit.txt`. Test: `test_gen_event_maps_orig.py` g) (`original_any`).

### I-397 follow-up 6: original doors trusted over our collision (08-12-2026)

User 08-12 (EV-0083 4003796 had its exit off the drawn door because our reading called that zone unreachable): the original maps are
the safe reference, so the original door of a room toward the next room is now used even where our collision reading disagrees.
Measured on the 923 generated maps (scratch `tmp/events/genmaps_fix/scratch/why`): 36 doors in 17 quests had an original door toward
the right room and fell back to another room's door or a rule point: door on an island of our reading, door with no walkable pixel
within 150, or the original arrival in the next room off its main walk (DW_0001_00_00 <-> DW_0002_00_00 both ways in 5 quests).
`door_cands` now tries, right after the strict original door: the original door toward n kept where it is ('original_island', exitKeep
/ backKeep) or, when the door is in the walk, with its original arrival off n's main walk ('original_arrival'). An area entered on such
an arrival measures its walk (enemy order, placement pool) from the nearest main pixel (`anchor`), so the enemies stay on the main walk;
a doubt line names it. Scratch regen (`scratch/gen_trust`): 14 quests change; forward original_any 220 -> 210, rule 19 -> 15; back
original_any 48 -> 35, rule 3 -> 4 (4004386 area 1 way back: its forward door now takes the room's original door, the way back has
no other door far enough). Test `test_gen_event_maps_orig.py` h). To bench after the next build: the 14 quests of the scratch report.

Islands proven by the originals (user 08-12, same day): the original maps put teams on islands of our reading in 24 rooms the
generated maps use (591 of 16,504 team points weighted by maps; DB_0002_00_00 46 of 69, DW_0001_00_00 90, DB_0008_00_00 91), so the
client reaches them (stairs / drops our collision misses). `room_proven` (teams, chests, starts, doors of the room, arrivals into it,
JUMPS runs only) + `proven_links`: a component with PROVEN_MIN (2) original points is joined to the biggest one through its closest
border pixel pair, both ways, like a jump: walk, geodesic distances, enemy / chest / material pools and door checks all see it. An
island no original map uses stays out. Scratch regen `scratch/gen_proven` vs `gen_trust`: forward original doors 241 -> 256, rule
15 -> 13, back original 118 -> 129, quests with a rule door 11; in the 160 parts of those 24 rooms (145 with moved enemies) median
nearest team 362 -> 566, chest 291 -> 394, any point (teams, chests, materials) 240 -> 312; pairs closer than 250: teams 100 -> 65,
chests 115 -> 87, all 558 -> 386; spread of the points 622 -> 971.

Chests on the original chest points (I-408, tester 08-12, EV-0091 «Feat of Strength» 4003901, Curious Room WL_0000_00_00: the 5
chests in one corner): in a corridor the walk grid is a thin strip (75 points, x 800-2800) the 15 enemies fill, so every chest fell
on its far end, while the original maps put this room's chests at x 380-1374. The room's original chest points (room_cover: in the
main walk with free space around them) now join the chest pool of every generated area and come first (chest_spots prefer), as on the
narrow rooms. Scratch regen `scratch/gen_chest` vs `gen_proven`: 560 parts with moved chests, no enemy moved; over the 325 parts with
2+ chests median nearest chest 495 -> 518, chests closer than 250: 250 -> 223, spread 673 -> 716; 4003901 chests at x 1110 / 1232 /
2176 / 2410 / 2484. Needs a resources build to reach the game.

## Tester map reviews (I-425, 12-12-2026)

The map review sheet (tmp/mapsheet/make_sheet.py --tester, private: game art) lets the testers move every placement of a generated
quest and export a JSON (`changes`: spawn, nodes with their part/index ids, exits, arrivals; `marks`: labels, new items, notes).
`recon/tools/apply_map_review.py <review.json> --stage-dir stage_gen/files/stage --poi server/game_data/stage_poi.json
--base stage_gen/review_base [--skip ...] [--snap sid:label=x,y] [--mat-pool pools.json]` applies it to those quests only:
- it always starts from the pristine generated files in `--base` (copied the first time), so it can be run again; a quest whose base
  no longer has the review's «old» coordinates is refused (the generator ran again: the review must be redone);
- a rewrite with no change is byte for byte the same file and POI entry (checked on all 17 quests);
- notes: «SP ... CHEST» / «HP ... CHEST» with LEVEL 2/3 -> the khuxwiki chest codes a1-a3 (80-82, Special gauge 1.5/3/6, looks 13/15/17)
  and h1-h3 (90-92, HP 14%/28%/100%, looks 7/9/11); «CAUTION» -> team kind 2; «Hidden» -> kind 4; «east and west» / «walks» -> the
  originals' patrol: +0x08 = 128, +0x1c = 1 and a 4-point box (400 x 100 around the team); «DELETE MATERIAL» -> removed (the sheet
  cannot delete, testers park such spots off the map);
- new material spots take the quest's own materials in turn; a quest with none gets the materials the original maps of the same
  room use (top 6 by frequency, smooth weighted round robin): Agrabah sands / jewels, Wonderland leaves / biscuits / nectar...
Check before applying: tmp/mapsheet/verify_review.py (every final point walkable, reachable from the new start / arrivals, not
behind the target); after: make_sheet.py --only <ids> gave 0 warnings on the 17 quests. A full regeneration of the event maps
overwrites the stage files, so build-resources.ps1 applies every review right after it generates the event maps: list `private\map_reviews\reviews.json` (or KHUX_MAP_REVIEWS; entries {review, skip, snap, matPool}), `apply_map_review.py --list`, base = the maps just generated; a review that no longer fits stops the build (the first build after applying by hand lost the patch: «niente di cambiato rispetto alla versione 284»).

## Enemies without HP at the level of their quest (I-541, 29-12-2026)

- The client's HP are linear between the level knots of the enemy row and go on in a straight line outside them. A row whose first
  knot is far above the quest gives negative HP: the enemy dies when touched, and if it is the target the quest never ends.
- `server/test-enemy-levels.js` checks every enemy of every served map at the level of its quest. Six quests failed:

| Quest | Enemy | Row before | Row now | Why |
|---|---|---|---|---|
| 4001124, 4001129 | Mega-Shadow | 2003001020 | 11020 | row of the other quests of the series |
| 4001774 | Paralysis Archer | 190111509 | 1509 | base row, as the other enemies of the quest |
| 4000228 | High Wizard | 1907010111 | 2004000111 | deduced: at LV 500 its HP and DEF are close to the first quests of the June and August 2019 runs |
| 4000205 | Savage Spider | 181111029 | 1906011029 | deduced: row of another run |
| 4004697 | Darkside Ω | 1904010199 | 1710000005 | deduced: row of another run |

- 190700111 was tried first for the High Wizard and is wrong: it is a LV 200 row, with ATK and DEF of 3 million at LV 500.
- The first four are in the private records (`tmp\events\unbuilt\patch_low_levels.py`, no number, run after the last numbered
  patch). The last two are original maps: `mapEnemySwaps` of `server/event_config.json`, label `rowOtherRun`.

## Winning Streak: the battles of the videos (I-546, 29-12-2026)

EV-0455, stages 4001120-4001129 (Beginner and Intermediate #1-#5, the same battles). khuxwiki lists the enemies in one row, which the
generator cut in fives. The original videos show 5 to 7 battles per quest; two readings (ours 22-12, SummersetLeo's 29-12) agree. The
private patch `patch_winning_streak.py` writes them in the record as `genAreas` with one area: the groups in order, their places, the
start and the chests. The map reviews of 22-12 on these ten quests are skipped (`reviews.json`, `skip`), because their points belonged
to the old groups.

## High Score Challenge: HP from footage and kill bonus (I-548 / I-549, 29-12-2026)

- `hscFootageHp` (event_config.json): full HP of an enemy of one quest at one level, read in original footage. `hsc-score.js` gives its
  per-quest row the curve of Martial Monkey (181011537) scaled to that HP. The same enemy had other HP in another challenge (Silver Hammer
  Frame LV 3000: 26,813 here, 19,500 in Zack B, in units of 20,000), so the values are per quest. The points of these enemies belong
  to `known` of `hscOriginalPoints`.
- LV 3000 values, units of 20,000 HP. Boss Xemnas: Eliminator 25,000, Volcanic Lord 37,500, Blizzard Lord 32,500, Thorned Snake 29,000,
  Pot Centipede 20,000, Flutterings 31,500. Zack B: Ratty Rat Trio 37,000, Flutterings 33,000, Silver Hammer Frame 19,500,
  Jewel Sorceress 25,000, Heat Saber 23,000, Ogre 27,000. All read in footage.
- **Kill bonus** (client): bonus = points x b130 / 10000 x x^2 / (b132 + x^2) x Medal multiplier, x = V / b131, V = the largest total
  damage of one attack on that enemy, b = battleMisc. At most +40 %. Two sets of constants: 2016 master b131 = 1,000, b132 = 20,000;
  final master (served) 100,000 and 4,000,000.
- Which one was in force: Zack B (from 5 October 2018) paid the full 40 %, possible only with the first set; Timeless River Sora (from
  2 November 2018) paid 10.0-10.2 % with hits of about 102,000,000, as the final set gives (the first one would give 40 %). So the constants changed in between.
- Bench, same weak deck (five 1-star Medals), Soldier LV 50 x3 then Loudmouth LV 100 x3: +601 and +1,002 points with the 2016 set, +6 and +6 with
  the served one. With a strong deck both give the full 40 % (51,690 for 36,923 points). battleMisc is one table for
  the whole game, not per event.
- **Served since I-588** (`era-rules.js`, `server.js` eraSession): the constants of the open challenge are chosen at the login, the 2016 ones
  for a start before 2 November 2018, else the final ones. The kept challenge decides, else the one of the Story week. A change
  raises the revision (`player.eraRev`), so the client downloads the table again; a keep in the middle of a session counts from the next login.
- Only attacks of type 0 (the player's) feed V: enemies beaten by the opening attack of the Spirit give Lux and their points, but no kill bonus,
  however high the damage (client; bench 01-01-2027: five Soldiers, about 940,000,000 each, +0).

## A way back close to the forward door (I-552, 30-12-2026)

- `gen_story_maps.py` `door_cands` drops every door closer than HUB_GAP (400) to the forward door of its area. In the 2nd floor of the
  Merchant's Dwelling (`AG_0001_10_00`) the stairs down are 314-381 units from the door to the roofs in all the 25 original maps that
  join the two floors, so the way back of 970540 «4★ Evolve Medals: Magic» fell on `original_any`: (1469, 794), the door toward another room.
- For a way back, with no other door toward the previous area, the original doors are tried again at EXIT_KEEP (200, more than twice the
  96 units of a door), before any door toward another room. Forward and branch doors keep HUB_GAP.
- Test: case i) of `test_gen_event_maps_orig.py`, the three real rooms of the quest.
- Special maps are not generated by the build: copy the changed files to `stage_gen/special` and `stage_gen/files/stage` by hand.
  `test_door_traps.py` fails when a packed file of a quest with several rooms is not the one the generator writes now (I-553: 970560
  was left behind by I-512); run it after every change of `gen_story_maps.py`.

## Hades Cup of April 2019: rows of a later cup (I-555, 30-12-2026)

- The donor master is of 2021: an enemy row used again by a later cup holds the values of that cup. Sign: the middle level knot is not the
  level of the round (not enough alone: Aerial Knocker of round 3 has the right knot and other HP).
- EV-1538, stages 4005178-4005192. Values at the level of the round; the number under the bar is HP / 20,000 - 5:

| Round | Enemy | HP before | HP now | Counter now | Starting boosts now |
|---|---|---|---|---|---|
| 1 | Ratty Rat | 88,235,294 | 100,000 | - | - |
| 2 | Wizard / Blue Rhapsody | 2,222,223 / 666,667 | 500,000 / 300,000 | - | - |
| 3 | Aerial Knocker | 630,000 | 800,000 | - | - |
| 4 | Black / Yellow Gummi Copter | 25,000,000 / 4,166,667 | 2,000,000 / 1,500,000 | - | P, S, M DEF 1 / S DEF 1 |
| 5 | Poison / Paralysis Archer | 4.1 billion / 21,000,000 | 2,200,000 | 2 attacks | - |
| 6 | Gummi Hammer / Mega-Shadow | 3.9 billion / 333,333,334 | 8,000,000 / 10,000,000 | - | - |
| 9 | Gargoyle | 142,857,143 | 450,000,000 | - | - |
| 11 | Dual Durandal | 28.5 billion | 3.6 billion | 4 attacks | Power ATK 1 |
| 13 | Cloud | 228.6 billion | 20 billion | none | DEF, S DEF, Upright DEF 15 |
| 14 | Hades | 450 billion | 20 billion | 15 hits | DEF, M DEF, Reverse DEF 15 |

- Counters: khuxwiki and the videos. An amount without xN on its icon is taken as 1. Ratty Rat shows no number: 5 bars of 20,000.
- ATK and DEF: deduced, linear in the level between the rows of the same cup nobody changed; ATK never above the row served before.
- Private rows: `add_i555_cup_rows.py` (ids + 300,000), served by `mapEnemySwaps`, label `hpCupFootage`. Check: `test-cup-footage-rows.js`.
- New rows in `enemy.json` empty the cache of the generated event maps: fill it in blocks of 100 before the build (the maps come out the same).

## Hades Cups of September 2019 and April 2020: rows of a later cup (I-556, 30-12-2026)

- The seven other cup editions left open by I-555 were compared with their original videos. Five enemies of two cups held the values of the
  September 2020 cup; September 2018 (EV-1536, EV-1537) was right but for one enemy (I-557, below). Values at the level of the round:

| Cup, round | Enemy | HP before | HP now | Counter now | Starting boosts now |
|---|---|---|---|---|---|
| Sept. 2019, 3 | Aeroplane | 20,000,000 | 5,000,000 | - | S DEF 3 |
| April 2020, 4 | Large Body | 3,571,429 | 1,000,000 | - | DEF 4 |
| April 2020, 4 | Armored Knight | 2,857,143 | 760,000 | - | DEF 3 |
| April 2020, 13 | Ogre | 98.5 billion | 105 billion | 25 hits | Upright, Reverse DEF 14 |
| April 2020, 14 | Cerberus | 270 billion | 146 billion | 3 attacks | DEF, P, S, M DEF 15 |

- Counters: videos and khuxwiki agree. The buttons cover part of two icons: the second digit of the Ogre's boosts (14 as its partner) and
  the P / S / M boosts of Cerberus (15 as its DEF) are deduced.
- ATK and DEF: deduced from the partner of the round or, in round 4 of April 2020, from rounds 3 and 5. There the ATK rises from about 7,000
  to 419,000: the neighbour rounds, never retuned, have 175,000 and 663,000. The ATK of Cerberus is the served one.
- Private rows: `add_i556_cup_rows.py` (ids + 300,000), `mapEnemySwaps`, label `hpCupFootage`. Check: `test-cup-footage-rows.js`.
- Not compared with footage: September 2020 (EV-1268b, whose rows are its own) and the two High Score events EV-1314 and EV-1363 (no sign of a
  later row).

## Gigas Shadow above LV 999 (I-557, 30-12-2026)

- Row 1021 ended at LV 999; above it the client went on along the last segment (1.9 million HP at LV 1600). The donated worldwide table has
  its LV 9999 values (HP 150,973,430, ATK 5,725,059, DEF 317,984). Its HP at LV 1600 is 11.1 million: +551 under the bar, as in the original
  video of round 9 of the September 2018 cup.
- Changes 23 event quests from LV 1100 to LV 4200, and the Gigas Shadow of eight High Score events above LV 999 (copies of the row; their
  points do not change). Up to LV 999 nothing changes (I-256).
- `enemy-counters-2021.js` had skipped the row because its HP at LV 100 differs from the donated one (200,000 against 70,000: ours is right).
- The other rows without values above LV 999 are checked in I-565, below.

## Darkside and Darkling (I-565, 31-12-2026)

- The number under the bar is HP / 20,000 - 5, rounded up. Original videos against the rows:

| Row | Level | Video | Donated table | Before |
|---|---|---|---|---|
| 10198 | 600 | «Legendary Challenge 5/5», 2017: +164 | +164 | +293 |
| 10198 | 2150 | «Event Coins Galore: Advanced - 2/10»: +7301 | +7301 | about +1468 |
| 10198 | 2500 | High Score Event: Sora & Simba, 2018: +9432 | +9432 | far lower |
| 198 | 400 | FF Record Keeper Challenge, Round 16: +68 | +68 | +141 |
| 198 | 475 | FF Record Keeper Challenge, Round 19: +97 | +97 | about +198 |
| 198 | 2500 | High Score Event: Sora & Simba, 2018: +8564 | +8564 | far lower |

- Rows 213 and 10213 (Darkling, story quests «Inside the Clock Tower»): the values were those of the Darklings (211) and of another boss.
  Row 10213 is compared with the original video of Quest 547 (LV 142: no number, defeated by one hit of 98,577); row 213 has no footage and
  follows the same table.
- High Score events: five copies of the Darkside row follow it. In one of them the points of seven other enemies move by 0.01%, because the
  total of the event is kept.
- Nothing to change: the «Monthly Gem» enemies (EV-0400) and rows 80017, 81020, 89007 end at LV 999 in the donated table too, with the same
  values. Row 20198 (another Darkside) differs from the donated one but no quest uses it.
