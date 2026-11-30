# I-344 Unserved Worldwide Events Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** serve the worldwide event quests that still have no record (I-344): 58 groups / ~645 quests of 2018-04..2021, the
census-excluded quest events the user admitted on 28-11, then the 2016-04..10 period and the wiki-only rows, the way I-248 /
I-343 served Genie Jafar and the three 2020 celebrations.

**Architecture:** no new screen and no new server mechanism in Part A. Each group becomes a private event record (records folder
`tmp\events\records`, read by the master regen through `KHUX_EVENT_SRC`) written from data that already exists: the quests
`build_challenge.py` built under a neighbouring census id (`tmp\events\challenge\work\built_all.json`), the donor evStage rows
and the census rows. Run enemy rows go into the private event enemy file. `server/event_config.json` `serve.censusIds` selects
the new records; `server/test-make-events.js` pins them. Parts B-F (below) each get their own plan once the previous part is
benched: they need the pilot builder for other census types, rulings already given, generated maps and special mechanics.

**Tech Stack:** Node (`node server/test-make-events.js`), Python 3 (`python -I`) private scripts in `tmp\events\i344\`,
PowerShell session scripts (`tools\ldplayer\session\`).

**Spec:** the inventory `D:\Progetto_Restauro_KH_UX\tmp\i344\inventory.md` (private, 28-11; groups G01-G62, §3a-§6) and the
I-344 row of `docs/ISSUES.md`. Models of the method: `tmp\events\i248\add_ev1266.py` + `add_jafar_rows.py` (one record),
`tmp\events\i343\add_i343_records.py` + `add_i343_rows.py` (several records, seasonal currency), test `ww_celebrations_i343`.

## User rulings (28-11-2026)

1. 2016-04..10 is part of I-344, as the **last** part.
2. The census-excluded quest events are served: Hades Cup event quests (6 runs), Moon Gem Cups, «[Proud] Defeat Leviathan»,
   the Daily Draw Ticket quest. **Not** the PvP «Darkgnaw Challenge» (waits for PvP, I-120).
3. Reward type 23 (avatar set ♂/♀ pair) is paid as avatar parts.
4. Reruns are entries of their own, as EV-0772.
5. Maps rebuilt from khuxwiki are accepted for events after 2018-04 too (label reconstructed, declared in the Notices).
6. The six JP 4.3.1 enemy models (displayIds 1036, 1571, 1599, 1647, 1648, 1649) are imported and shown rendered for approval.
7. Row 200565 «Map AG1» is dropped (test row); also the 91000xx template rows and the undated EV-1514..1528 rows.
8. The non-event findings (Proud+ quests, Training Stage, tutorials, 2016 keyblade quests, VIP weeks 2020-12..2021-03) go to a
   separate issue.

## Global Constraints

- Original values only: donor stage rows, donor evStage rows, JP 4.3.1 maps. An enemy that is not in any table is **found, never
  substituted** (enemy 1904111521, Hades Cup 2019-04 Round 10/15).
- Every new private script is idempotent: a record or row already present must be equal, else it stops (the add_ev1266 rule). A
  rerun of `build_challenge.py` rewrites the challenge files without these records: the rerun order after it is
  `add_ev1266.py`, `add_i343_records.py`, the I-344 scripts, `patch_surprise.py`, then `patch_seasonal.py` last.
- Records keep the file layout of the target file (EOL and final newline as read), so the diff is the new records only.
- Master regen recipe (unchanged): `KHUX_MEDALS_ALL=1 KHUX_WORLDTOUR=0 KHUX_EVENT_ENEMIES=1
  KHUX_EVENT_SRC=D:/Progetto_Restauro_KH_UX/tmp/events/records KHUX_EVENT_BOARDS=.../boards/board_sets.json
  KHUX_EVENT_DRAMAS=D:/Progetto_Restauro_KH_UX/stage_gen/event_dramas.json KHUX_AVATAR_BOARDS=.../avatar_boards/avatar_boards.json
  node server/make-game-tables.js D:/Progetto_Restauro_KH_UX/wiki/medals.json`; a dry regen on copies first, then the live one
  with a new master revision in the session scripts (`cycle.ps1`, `relogin.ps1`, `run-server.ps1`, `update-resources.ps1`).
- After any records change: `tmp\event_bgm\scripts\make_event_bgm.py` (music overlay), `import_event_stages.py --stage-dir D:/Progetto_Restauro_KH_UX/stage_gen/files/stage` (without --stage-dir the maps stay out of the resources and the client crashes on the event card) for maps not yet
  imported, `make_event_banners.py --fetch --ids <new evStage ids>` before the cards are built, then
  `build-resources.ps1 -Append` (never `-Quick` on an incremental version).
- Public wording: no «AI»; reconstructed things are «rebuilt» (Notices). No private source names or paths in public docs beyond
  what the events notes already cite.

## Review Focus

- A BOARD census id with quests (EV-1084, EV-1349, EV-1463, EV-1473) must be listed as an event card and be keepable from the Event
  Catalog: `boardOnly` (routes-events.js:196, event-pages.js:104) is false only while the entry has quests. Test it.
- A one-quest daily row (EV-1349 / EV-1463 «Daily Event: Avatar Coins») must open for the whole original window, not one weekday
  (event-calendar.js «daily event» rule): assert its quest has no `days`.
- EV-1091 is also the census id of the KHIII Pop Quiz (Part E) and of the Hades Cup 2020-04 quests (Part F): the Part A record
  holds only row 201223; later parts append rows to the same record, never a second EV-1091 record.
- The seasonal currency patch must not touch the new records unless their notice names a seasonal currency (rerun
  `patch_seasonal.py` and diff: expected 0 changes on Part A records).
- The four events already served under the same row by another census id (`rowsMoved` duplicates: row 203094 under EV-1350 /
  1352 / 1354, row 208960 under EV-1464 / 1465, row 201931 under EV-1150 / 1155 / 1158) must be served once: the stage ids of a
  new record must not already be in `events.json`.

---

## Part A: records from quests already built (this plan, detailed)

| G | New record | Built under | Donor row | Stage ids | Run rows to add | Target file |
|---|---|---|---|---|---|---|
| G45 | EV-1084 «Returning Org. XIII Avatar Parts Event» (BOARD, notice 64156) | EV-1080 | 201210 | 742140..742153 (14) | 0 | challenge_2020.json |
| G47a | EV-1091 «4th Anniversary Event & Campaign» (CELEB, 64990), Event & Trait Medals | EV-1089 | 201223 | 742240 | Ringmaster (d97) | challenge_2020.json |
| G47b | EV-1154 «Stitch Screen Debut Celebration» (CELEB, 66106), Event & Trait Medals (June 2020) | EV-1150 | 201931 | 742720 | 0 | challenge_2020.json |
| G43e | EV-1180 «Stitch Screen Debut Celebration» (CELEB, 66624) | EV-1181 | 201950 | 742840..742844 (5) | the 2 missing per quest | challenge_2020.json |
| G52a | EV-1349 «Daily Avatar Coin Event» (BOARD, 71256) | EV-1350 | 203094 | 743680 | 0 | challenge_2020.json |
| G54 | EV-1418 «Defeat the White Mushroom» (CELEB, 72710) | EV-1417 | 208974 | 743980..743984 (5) | 0 | challenge_2021.json |
| G52b | EV-1463 «Daily Avatar Coin Event» (BOARD, 73874) | EV-1464 | 208960 | 744210 | 0 | challenge_2021.json |
| G55a | EV-1473 «Get Avatar Parts» (BOARD, 73880) | EV-1474 | 208958 | 744220..744223 (4) | Colorful Copter Fleet (d257) | challenge_2021.json |

33 quests. Census names, dates and notices come from the census row; insert each record right after the record it was built under
when that record is in the file (EV-1080, EV-1089, EV-1150, EV-1350, EV-1417, EV-1464), else in census-id order.

### Task A1: run enemy rows

**Files:**
- Create: `D:\Progetto_Restauro_KH_UX\tmp\events\i344\add_i344a_rows.py` (private)
- Modify (by the script): `D:\Progetto_Restauro_KH_UX\private\events\enemies\event_enemies.json`

**Interfaces:**
- Produces: every enemy id named by the Part A quests (non-`uncounted` `enemies[].id`, `targets[].id`) present in the master or in
  the private event enemy file with `approved: true`, `model: 'served'`; `quests` labels `'<census> <quest name> (<stageId>)'`,
  `part: 'seriesRunRow'`.

- [ ] **Step 1:** write the script on the `add_jafar_rows.py` pattern (copy `clean()` / model check, attacks from the donated
  enemyAttack table, equality check on rows already present). The ids to add are computed, not listed: the enemy ids of the
  stage ids of the Part A table (read from `built_all.json`) that are neither in `server/master_data` enemy rows nor in the
  private file. Assert the computed set is non-empty for G47a, G43e, G55a and empty for the others; assert each model is drawn.
- [ ] **Step 2:** run it on a scratch copy: `python -I add_i344a_rows.py D:/Progetto_Restauro_KH_UX/tmp/i344/scratch/event_enemies.json`.
  Expected: «added» lines for Ringmaster (d97), the G43e rows, Colorful Copter Fleet (d257); a second run prints «already present,
  equal» for each.
- [ ] **Step 3:** run it on the live private file; keep the scratch diff in `tmp\i344\a1_rows.txt`.

### Task A2: the eight records

**Files:**
- Create: `D:\Progetto_Restauro_KH_UX\tmp\events\i344\add_i344a_records.py` (private)
- Modify (by the script): `tmp\events\records\challenge_2020.json`, `challenge_2021.json`

**Interfaces:**
- Consumes: Task A1 rows (the script asserts every `eventEnemyRows` id is in the private file).
- Produces: records `{censusId, name, start, end, type, notices, evStage: [donor row], quests, builtBy}` for the eight census ids.

- [ ] **Step 1:** write the script on the `add_i343_records.py` pattern with one table row per record (census id, built-under id,
  donor row, expected stage ids, target file). Per quest apply the builder's later steps as there: `drama.inResources` /
  `jpCopies` = {}, `wikiEnemies` from `wikiEnemiesHint`, WW check kept from the builder when `confirmed`/`agree`, else stop and
  print the quest (a conflict is a ruling for the user, not a guess), `rewardTypes` (`all_rewards`), `eventEnemyRows` = the run
  rows of the quest, `label` `original` when no enemy is missing. Assert the built-under record moves the row to the new id
  (`rowsMoved[].to`) when it has `rowsMoved`; assert no stage id is already served in `server/game_data/events.json`.
- [ ] **Step 2:** run on a scratch copy of the records folder: `python -I add_i344a_records.py D:/Progetto_Restauro_KH_UX/tmp/i344/scratch/records`.
  Expected: «added» for the eight ids, 33 quests; second run «already present, equal» x8.
- [ ] **Step 3:** rerun `patch_seasonal.py` on the scratch copy. Expected: 0 objectives changed on the eight records (no seasonal
  currency in their notices); if one changes, stop and report.

### Task A3: serve selection and test

**Files:**
- Modify: `server/event_config.json` (`serve.censusIds` + the `censusIdsNote` sentence for I-344 Part A)
- Test: `server/test-make-events.js` (new case `i344_part_a`)

- [ ] **Step 1: Write the failing test** `i344_part_a`, on the `ww_celebrations_i343` pattern, with synthetic records:
  - an EV-1084-like BOARD record with two quests is built (`entry.available`, every quest `served`, `label` 'original') with
    `serve: REAL_CONFIG.serve`, and another BOARD id not listed is `skipped` with reason `notSelected`;
  - an EV-1349-like daily record (one quest, row window 7 days) is built with no `days` on entry or quest;
  - an EV-1091-like record with one quest of row 201223 builds one entry whose `rows` hold only that row.
- [ ] **Step 2:** `node server/test-make-events.js` → FAIL on `i344_part_a` (ids not in `serve.censusIds`).
- [ ] **Step 3:** add EV-1084, EV-1091, EV-1154, EV-1180, EV-1349, EV-1418, EV-1463, EV-1473 to `serve.censusIds` and one sentence
  to `censusIdsNote` (rows, notices, scripts).
- [ ] **Step 4:** `node server/test-make-events.js` → all PASS.
- [ ] **Step 5:** commit `I-344 Part A: serve eight WW event records built from existing quests`.

### Task A4: dry regen, live regen, assets

- [ ] **Step 1:** dry regen on copies with the scratch records + scratch enemy file. Expected: +33 stage rows, +8 evStage rows (ids
  after the last used, 23094 at I-343), enemy rows = Task A1 count, no other row or entry changed; events.json 4,322 of 4,322
  quests served (4,289 + 33). Write the counts into `docs/notes/events.md` (new section «I-344 Part A»).
- [ ] **Step 2:** apply A1 / A2 live; `make_event_bgm.py` (expected +33 stages with music, none inferred), `import_event_stages.py`
  for the maps not yet imported (report the count), `make_event_banners.py --fetch --ids <new evStage ids>` then the cards.
- [ ] **Step 3:** live regen with master revision 408 in the four session scripts; `build-resources.ps1 -Append` (resources 204);
  `update-resources.ps1` (tap Download).
- [ ] **Step 4:** commit `I-344 Part A: master 408, resources 204` (session scripts, notes, ISSUES progress line).

### Task A5: bench

- [ ] **Step 1:** save copy of maxpower keeping EV-1473 (BOARD with quests) from the Event Catalog; relogin with `-RealNow` inside
  the run's weekday rules. Expected: KEPT EVENT card, quest 744220 «Terra Doll» starts, Colorful Copter Fleet drawn, objectives
  paid.
- [ ] **Step 2:** same for EV-1349 (daily Avatar Coins) and EV-1418 (one quest each). Screenshots `i344a_*`.
- [ ] **Step 3:** ISSUES I-344 progress line, HANDOFF block, commit and push.

---

## Parts B-F (one plan each, written when the previous part is benched)

- **Part B: pilot builder for census types outside EQ / KEY / QUIZ** (`build.py --ids` into a new private file
  `celeb_2018_21.json`, scratch first, rerun recipe after build_challenge.py). B1 plain lists (G01, G05, G06, G07, G08, G12, G13,
  G14, G18, G19, G20, G23, G24, G25, G26, G27, G28, G39, G43 rest, G53); B2 one-quest-a-day countdowns with subRows, the EV-1414
  code path (G09, G15, G33, G44); B3 day-row rotations (G34, G35, G21 cumulative); B4 the quest rows beside served HSC notices with
  sibling census ids (G40, G40c; precedent EV-0988b); B5 reruns as own entries (G48, G11; ruling 4). About 110 donor run rows in
  one `add_*_rows.py`, khuxwiki check, music, cards.
- **Part C: assets and the type 23 alias.** Import the six JP models (ruling 6) and show the assembled renders in their animations
  before serving G11, G50, G55b, G56; pay reward type 23 as the avatar parts of the pair (ruling 3; G41, G42); find the khuxwiki
  names of the `sEnm_2005` / `sEnm_2006` rows (G51).
- **Part D: maps rebuilt from khuxwiki** (Part 10b method, label reconstructed, Notices line; ruling 5): G04, G16, G17, G22, G29,
  G30, G31, G36, G37, G38, G10 2019-07.
- **Part E: special mechanics.** G46 KHIII Pop Quiz boards (`quizDramas`), G32 / G49 Damage Contest and High Score runs
  (`build_hsc.py`, calibrated thresholds, reconstructed), the EV-0042 Jungle Book short windows (`timeWindows`).
- **Part F: the census-excluded events** (ruling 2): G10 Hades Cup event quests, 6 runs (find enemy 1904111521 first), G03 Moon
  Gem Cups, G57 «[Proud] Defeat Leviathan», G58 Daily Draw Ticket; census additions; G02 Darkgnaw waits for PvP.
- **Part G: 2016-04..10 and the wiki-only rows** (ruling 1, last): the 5 exact groups first (EV-0002, 0009, 0018, 0033 / 0044),
  then the generated-map groups, EV-0178 1st Anniversary and the October 2016 events; check the BOARD rows with khuxwiki quests
  (EV-0126, 0962, 0839 / 0840, 0707, 0096, 0149) against the month's events before building.
- **Drops** (ruling 7): row 200565, the 91000xx template rows, EV-1514..1528: a `reasonText` line each in event_config.json so
  the Event Catalog does not list them as «Not built yet».
- **Separate issue** (ruling 8): open it in ISSUES with §6 of the inventory.

---

## Part B: pilot builder for census types outside EQ / KEY / QUIZ (detailed, 28-11-2026)

Draft researched on 28-11 (private evidence `tmp\i344\partb\`: scratch build, analyze1.txt, rows_per_record.txt). R5 was checked
quest by quest (private `tmp\i344
5\R5_FINDINGS.md`).

### Part B rulings (user, 28-11-2026)

- **R1:** yes. The «Find the Target» rerun row 201936 is served in EV-1161 on EV-0576's stages (`sharedWith`, as EV-0772).
- **R2 (a):** G21 shows one card per Shop week: the latest day row, listing every quest unlocked so far (Task B5).
- **R3:** three new Event Catalog chips (Task B6): MISSION «Monthly Missions», RANK «Damage Contests», CAMP-LOGIN «Campaign Quests».
- **R4:** sibling ids EV-1040b, 1068b, 1101b, 1139b, 1222b, with the names and types of the R4 list below. Never type HSC.
- **R6:** rulings A1 / A2 of 23-11 apply to the new records.
- **R5, verified:**
  - 725440 Agrabah Mission #2 (2020-06): served with the existing `mapEnemySwaps` Bag O' Coal -> Bag O' Jewels (same map file as
    the served 2018 / 2019 runs). The driver clears the builder's hold.
  - 739912 Sweet Valentine 3/7: served with the donor objective «Defeat Chocolate Gargoyle x 15». The JP map has 15; the khuxwiki
    objective is copied from 2/7. This is the I-251 one-run donor rule.
  - 732160 Incredibles 2 Challenge 6/10: served on the JP map as it is (Armored Knight x2). The khuxwiki «Armored Archer» line
    contradicts the page's own enemy list. The user OK overrules it.
  - 714790 Find the Keyblade Wielders #9 and 742104 Clarice Screen Debut 5/5 (2020): **served as the JP map** (user, 28-11, after
    the check in private `tmp\i344
5\R5_VERIFY_EXTRA.md`). The extra team is in the original file: one copy, no revision, no
    reconstruction, counts agree. It is a normal team: Great Pretender 1002 (in our master) / Pretender 2003001001 (run row, Task
    B4). khuxwiki likely missed a chance squad, and no source settles it. The driver drops the builder's «(no WW enemy)» hold marker
    and keeps the map counts.
    - Objectives checked: #9 «Open all treasure chests», «Equip the %s Keyblade», «Complete without having to continue»; Clarice 5/5
      «Open 3 treasure chests», «Complete without having to continue» x2. None counts enemies, so the extra team never blocks
      them.
    - No map edit: Task B5b is dropped.
  - Enemy rows still to add (in Task B4, never substituted): Chocolate Gargoyle 190210083 (also for 6/7), and the Clarice 2020
    Pretender 2003001001 / Shadow 2003500001. All three are in the donor master.

### Task B0 result (28-11-2026)

Script: private `tmp\i344\partbudit_rows_b0.py`; output: `b0_rows2.txt`. Test: a row is served when a served events.json row
or quest names it, or a served record holds it in `evStage`. Six rows pass the old «stage served» test but fail this one:

| Row | Window | What it is | Decision |
|---|---|---|---|
| 201936 | 2020-06-06..22 | «Find the Target» rerun (EV-1161) | Part B, ruling R1 |
| 201225 | 2020-04-10..30 | «Dark-Winged Warrior - 1..12/12», FINAL FANTASY VII REMAKE Release Campaign EV-1093 (COLLAB, not served at all); rerun of EV-0565's quests | add to Part B5 (rerun = own entry, ruling 4) |
| 200817 | 2019-09-23..30 | «Swiftstrike Time Trial», EV-0933 Speedrun Ranking Event; the stage is EV-0931's | Part E (ranking) |
| 209002 | 2019-09-05..10-02 | «No Continues: Chasm of Challenges #1», second window of #1; EV-1300 holds the other rows | check in Part B (add the row to EV-1300 if its window is original) |
| 200808 | 2019-09-03..19 | The Keyblade War Pt. 1 scenario (EV-0913, «second notice»); its stages are served by EV-0929 | no gap (same event, served once) |
| 200615 | 2018-10-15..17 | «A Massive Menace / Fetching the Dwarfs», no notice, no census row | Part F (census addition, with G11's 200616) |

### Task B5b: dropped (28-11: R5 #9 and Clarice 5/5 are served as the JP map, no map edit)

**Goal:** serve the 40 Part B records (35 census ids + 5 sibling ids), 87 donor evStage rows and 329 quests of inventory §3b:
B1 plain lists, B2 one-quest-a-day countdowns, B3 day-row rotations (G21 cumulative), B4 HSC side rows (sibling ids), B5 the
G48 reruns. G11 waits for Part C.

**Architecture:** one builder, not a fork. `build_challenge.py` gets three env hooks (default behaviour unchanged, proven by a
zero-drift rerun). A private driver `tmp\events\i344\build_i344b.py` runs it by census id into a work folder, then applies the
Part B rules: a hand row table, sibling ids, rulings A1 / A2, record types, the `cumulativeRows` flag. It writes ONE new record
file `tmp\events\records\celeb_2018_21.json`. The challenge files are not touched. One make-events.js rule (`cumulativeRows`)
and one calendar rule are needed, for G21 only.

**Evidence (scratch run, 28-11, read-only):** `tmp\i344\partb\scratch_build_partb.py` is a copy of build_challenge.py with the
three changes below hard-wired, writing only to `tmp\i344\partb\scratch1`. It ran in 11 s: 40 records, 335 quests (329 without
the HSC rows), 8 board-set lines. The per-record survey is in `analyze1.txt` (script `analyze.py`) and `rows_per_record.txt`.

## Findings that change the inventory

1. **G48 has 35 quests, not 25.** Notice 66111 has four donor rows: 201935 Lady Luck (10), **201936 «Find the Target Pt. 1-9» +
   «Defeat an Iron Giant» (10)**, 201937 Agrabah / Daybreak (10) and 201938 Captain / Ferry Reaper (5). The audit counted 201936
   as served because its donor stages 723110..723200 are the stages of EV-0576 (the audit test is «a stage is served», not «the row
   is served»). The same blind spot can hide other rerun rows: see Task B0.
2. **15 «no khuxwiki page» quests have pages under other titles.** EV-1099 «Huey, Dewey & Louie Screen Debut Celebration - n/5»,
   EV-1226 «Alice Screen Debut Event - n/5», EV-1241 «Bambi Screen Debut Event - n/5». The donor names differ, so the run rules
   never matched. A page pin fixes them. A rough check gives 12 equal, 3 to confirm with the builder's parser (742333, 743121,
   743122).
3. **The census types of Part B are RANK, SPEC, COLLAB, CAMP-LOGIN, STORY, CELEB, BOARD, MISSION and HSC.** RANK, MISSION and
   CAMP-LOGIN have no Event Catalog TYPE chip (event-pages.js TYPE_OPTS shows the bare code), and SPEC shows «Daily Presents»
   (EV-0505 is Critical Quests). Ruling R3.
4. **Boosters not built:** the 30 «Get Yourself a Booster» Boosters 2004011..2004040 (EV-1101b: all 10 quests boosterOnly) and the
   Incredibles 2 Boosters 1808007..1808009 (EV-0532: 3 quests boosterLater). The donor emblem rows exist
   (`private\donations\relux_2026-11\verified\emblem_boosters.json`). `build_boosters.py` takes them in once the records exist
   (scope «records ... served or held boosterOnly»), so this needs a second regen pass.
5. **Builder holds that stay held** (as in the served records, 65 heldBack today): 732160 (EV-0532 Incredibles 2 Challenge 6/10:
   khuxwiki Armored Archer x2, JP map Armored Knight), 714790 (EV-0600 Find the Keyblade Wielders #9: Great Pretender count),
   742104 (EV-1069 Clarice 5/5: JP Pretender not in the WW sources), 725440 (EV-1161 Agrabah Mission #2: Bag O' Jewels vs Bag O'
   Coal; EV-0576 holds the same quest too), 739912 (EV-0712 Sweet Valentine 3/7: objectiveMismatch). Ruling R5.
6. **24 of the 25 G48 rerun quests** have only the khuxwiki page of another run, and it agrees with the map: ruling A1 (23-11),
   as Part A. Agrabah Mission #2 differs and stays held.
7. **No other record holds a Part B row** (scan of `evStage`, `rowsMoved` and `rowsUnclear` over every record file: none). The
   exception is `challenge/work/built_all.json`, where EV-1109 held 201230 before its round-2 rebuild. The HSC rows 262..267 are in
   hsc.json. If the builder is selected by id, it keeps them on the HSC census ids, so the driver must drop them (row table).
8. **B2 and B3 (G34 / G35) need no code.** EV-1414 already serves 24 h one-quest rows: one card per donor row (allocateRows /
   subRows), no `days` (24 h is above shortWindowHours 12), and the 06-11 daily rule lists every card of the Shop week. G21 needs
   code: the 14 day rows list the stages cumulatively (2, 4, ... 26, then 28). After dedup («one quest per stage»), each quest
   sits only on its first row. The last row (03-14..03-31) would then list just its own 2 quests, and the Shop weeks after
   03-14 would show 2 of the 28.

## Part B table (from the scratch run; HSC rows removed)

| Sub | G | Record (type now) | Donor rows | Q | Run rows | Notes |
|---|---|---|---|---|---|---|
| B1 | G01 | EV-0460 (RANK) | 200453 | 9 | 0 | |
| B1 | G05 | EV-0505 (SPEC) | 200492 | 3 | 0 | |
| B1 | G06 | EV-0517 (COLLAB) | 200575 | 5 | 0 | |
| B1 | G07 | EV-0530 (CAMP-LOGIN) | 200598 | 1 | 0 | |
| B1 | G08 | EV-0532 (COLLAB) | 200594 | 10 | 0 | 732160 held; 3 boosterLater |
| B1 | G12 | EV-0600 (STORY) | 200652 | 10 | 2 | 714790 held |
| B1 | G13 | EV-0634 (CELEB) | 200668 | 10 | 7 | |
| B1 | G14 | EV-0652 (CELEB) | 200681 | 15 | 6 | |
| B1 | G18 | EV-0695 (CELEB) | 200702 | 1 | 0 | |
| B1 | G19 | EV-0712 (CELEB) | 200706 | 7 | 4 | feeder of set 2019-02; 739912 objectiveMismatch |
| B1 | G20 | EV-0715 (CELEB) | 200708 | 7 | 0 | feeder of set 2019-02 |
| B1 | G23 | EV-0751 (BOARD) | 200735 | 5 | 0 | |
| B1 | G24 | EV-0756 / EV-0792 (MISSION) | 209963 / 209962 | 5 + 5 | 2 | two records |
| B1 | G25 | EV-0786 (BOARD) | 200759 | 1 | 2 | linked to 2019-04, no coins |
| B1 | G26 | EV-0815 (CELEB) | 200767 | 5 | 0 | |
| B1 | G27 | EV-0834 (CELEB) | 200774 | 5 | 1 | feeder of set 2019-06 |
| B1 | G28 | EV-0849 (CELEB) | 200779 | 6 | 0 | feeder of set 2019-06 |
| B1 | G39 | EV-1021 (MISSION) | 200886 | 10 | 12 | |
| B1 | G43 | EV-1069 / 1072 / 1099 / 1182 / 1226 / 1241 (CELEB) | 200918 / 200920 / 201228 / 201952 / 202645 / 202652 | 30 | 18 | EV-1085 Chip & Dale is in the G44 record; 15 page pins; EV-1182 without HSC row 266 (Part E, G49 appends it to the same record); 742104 held |
| B1 | G53 | EV-1357 (CELEB) | 203092 | 5 | 10 | type 41 x5; window 11-19..12-03 is outside every seasonal Deal: plain Draw Tickets |
| B2 | G09 | EV-0557 (CELEB) | 200620..200622 | 3 | 3 | 3 one-day rows |
| B2 | G15 | EV-0661 (CELEB) | 200674..200678 | 5 | 0 | 5 one-day rows |
| B2 | G33 | EV-0901 (CELEB) | 200799..200803 | 5 | 0 | 5 one-day rows |
| B2 | G44 + G43 | EV-1085 (CELEB) | 201212 (Chip & Dale, 12 days) + 201213..201217 (countdown) | 10 | 0 | one record, 6 cards |
| B2 | G44 | EV-1253 (CELEB) | 202660..202664 | 5 | 0 | 5 one-day rows |
| B3 | G34 | EV-0949 (CELEB) | 200821..200827 | 21 | 7 | 7 day rows x 3; linked to 2019-10, no coins |
| B3 | G35 | EV-0966 (CELEB) | 200838..200844 | 21 | 0 | raid row 10258 moved (RAID) |
| B3 | G21 | EV-0728 (BOARD) | 200713..200726 | 28 | 1 | cumulative (210 row refs -> 28 quests); type 19 = alias 20, ids in avatarParts |
| B4 | G40 | EV-1040b «Speed Gem Drop Event» | 200902 | 4 | 0 | rerun of EV-0988b / EV-1131 quests (rowShare) |
| B4 | G40 | EV-1068b «March's Big Bonus Challenge» | 200917 | 7 | 7 | Nimble Reaper |
| B4 | G40c | EV-1101b «Keyblade Wielder Appreciation Event» | 201230 | 10 | 0 | boosterOnly until the Boosters are built |
| B4 | G40 | EV-1139b «Magic Gem Drop Event! (5/22)» | 201589 | 4 | 0 | rerun of EV-1031 quests (rowShare) |
| B4 | G40 | EV-1222b «Keyblade Challenge (7/24)» | 202308 | 16 | 21 | |
| B5 | G48 | EV-1161 (CAMP-LOGIN) | 201935, 201936, 201937, 201938 | 35 | 10 | 201936 shares EV-0576's stages (sharedWith); 201937 / 201938 share its maps (rowShare); A1 x24; 725440 held |

Total: 40 records, 87 rows (evStage 23103..23189 at most; Part A ended at 23102), 329 quests, 112 run rows (dedup over records,
every model drawn or approved: MISSING.md «model drawn» 78 lines, «new model approved» 35, none missing). Expected served on the
first pass: 329 − 5 held − 10 boosterOnly − (0..3 page-pin quests that differ) = 311..314; after the Booster pass +10.

## Rulings (asked 28-11; the user answers are in «Part B rulings» above)

- **R1 (G48, finding 1):** the 2020-06 «Find the Target» rerun row 201936 is served in EV-1161 like the other two returning
  scenario rows (ruling 4). Its quests have EV-0576's own donor stages. They are served through EV-0576's stage rows
  (`sharedWith`, as EV-0772), so a quest cleared in one run shows as cleared in the other, and its objectives are paid once.
- **R2 (G21, finding 8):** how the cumulative Org. XIII dailies show in the Shop-week model. **Recommended (a):** one card per
  Shop week, the latest day row of the week, listing every quest unlocked up to that day (the original card of that day; the
  week shows its last day, as countdowns show the whole week). (b) One card per day row with its cumulative list: the same quest
  then repeats on up to 7 cards in one week. (c) No code: each card lists only its 2 new quests, and after 03-14 the week shows 2
  of 28 (not faithful).
- **R3 (finding 3):** record types. **Recommended:** keep the census type, and add three Event Catalog chips in
  event-pages.js TYPE_OPTS: MISSION «Monthly Missions», RANK «Damage Contests», CAMP-LOGIN «Campaign Quests». Alternative, data
  only: give each record the type of the served series of the same quests (MISSION -> GEM as EV-0825..0886, RANK / CAMP-LOGIN ->
  EQ, SPEC EV-0505 -> EQ).
- **R4 (B4):** sibling ids and names, on the EV-0988b precedent (`splitFrom`). The name is the notice's half for that row:
  EV-1040b «Speed Gem Drop Event» (GEM), EV-1068b «March's Big Bonus Challenge» (EQ), EV-1101b «Keyblade Wielder Appreciation
  Event» (KEY, as EV-1173 / EV-1217), EV-1139b «Magic Gem Drop Event! (5/22)» (GEM), EV-1222b «Keyblade Challenge (7/24)» (KEY,
  as EV-1086). Never type HSC (isHsc would make them High Score rows).
- **R5 (finding 5):** the 5 builder holds stay «not served yet», the way the served records hold them. Or the user rules on each
  one (725440 is also held in EV-0576 but served in the pilot EV-0772: say whether the A1-like treatment should extend to «differ
  (other run)»).
- **R6 (finding 6):** confirm that rulings A1 / A2 of 23-11 apply to new records (Part A did so for A1).

---

### Task B0: re-audit by donor row (finding 1)

**Files:** Create `tmp\i344\partb\audit_rows_b0.py` (read-only).
- [ ] **Step 1:** for every non-raid ReLux row, count it as served only when an `events.json` row has `donorEvStageId` = the row, or
  a quest has `donorRow` = the row, or the row is in a record's `rowsMoved` / `evStage`. List the rows that `audit_rows.json`
  calls served but this test does not.
  Expected: 201936, plus any other rerun row (each one goes into this Part or a later Part's table; report the list to the user
  with R1).

### Task B1: env hooks in build_challenge.py (default unchanged)

**Files:** Modify `tmp\events\challenge\build_challenge.py` (private; backup `.bak_i344b`).

**Interfaces:**
- `KHUX_CHALLENGE_IDS=<ids>`: SEL becomes `['--ids', ids]` (no `--from` / `--types` / `--skip-in`).
- `KHUX_CHALLENGE_SKIP_ALL=1`: `SKIP_IN` (other_rows, USED_BY) is every record file except `event_anchors.json` and the output
  file of the driver.
- `KHUX_CHALLENGE_OUT` (exists): with the two hooks, it is required (the hooks never write the live folders).
- [ ] **Step 1:** add the three lines (the hard-wired versions are lines 61 / 65 / 250 of `tmp\i344\partb\scratch_build_partb.py`)
  plus a header paragraph «I-344 Part B».
- [ ] **Step 2:** zero-drift check, hooks off: `KHUX_CHALLENGE_OUT=D:/Progetto_Restauro_KH_UX/tmp/i344/partb/drift python -I
  build_challenge.py`, then compare `drift/records/challenge_20xx.json` with the scratch rerun of the same file BEFORE the edit
  (run it first into `drift0`). Expected: byte-identical. The live records differ from both by the post-builder scripts
  (add_ev1266, add_i343, add_i344a, patch_surprise, patch_seasonal, round 2), which is why the comparison is with drift0, not
  with the live files.

### Task B2: page pins for the three 2020 Screen Debut series (finding 2)

**Files:** Modify `tmp\events_p1\pilot\work\build.py` (P4_PAGE_PIN, backup `.bak_i344b`).
- [ ] **Step 1:** add the loops on the 720470 / EV-0423 pattern, with the evidence (the series name and `nadesc` of each page):
  742330 + k -> «Huey, Dewey & Louie Screen Debut Celebration - (k+1)/5»; 743120 + k -> «Alice Screen Debut Event - (k+1)/5»;
  743210 + k -> «Bambi Screen Debut Event - (k+1)/5».
- [ ] **Step 2:** rerun Task B1 Step 2 (hooks off). Expected: still byte-identical (these stages are not in the EQ / KEY / QUIZ
  selection).
- [ ] **Step 3:** scratch Part B run. Expected: the 15 quests have wwCheck `agree`. A quest that differs stays held: report it.

### Task B3: driver build_i344b.py

**Files:** Create `tmp\events\i344\build_i344b.py`, `tmp\events\i344\i344b_table.py` (private). Writes
`tmp\events\records\celeb_2018_21.json`, `tmp\events\i344\partb_work\` (builder outputs), and `board_sets.json` lines (feeders).

**Interfaces:**
- `TABLE`: `(recordId, censusId, name|None, type|None, rows [donor ids], expectedStages [..], flags)`, one entry per Part B
  table line. Sibling entries carry `splitFrom` and the R4 name and type.
- Produces records `{censusId, name, start, end, type, notices, evStage, quests, builtBy, [splitFrom], [cumulativeRows],
  [rowsMoved]}`.
- [ ] **Step 1:** run build_challenge.py with `KHUX_CHALLENGE_IDS=<the 40 census ids> KHUX_CHALLENGE_SKIP_ALL=1
  KHUX_CHALLENGE_OUT=D:/Progetto_Restauro_KH_UX/tmp/events/i344/partb_work`, and read the year files of `partb_work/records`.
- [ ] **Step 2:** for each TABLE entry:
  - keep exactly the listed rows. Every other row goes to `rowsMoved` `{to, why}`: 262..267 -> the HSC record (hsc.json), 266 ->
    «EV-1182 (Part E, G49)», raid rows as the builder moved them;
  - assert the kept quests' stage ids = expectedStages;
  - assert no kept row is a `donorEvStageId` or quest `donorRow` in `server/game_data/events.json` (the row test, not the stage
    test: rerun stages are allowed, as EV-0772).
- [ ] **Step 3:** rulings per quest:
  - A1 when `enemyAgreement == 'agree (other run)'` and the marker row is present (patch_ww_ruling.patch_quest);
  - A2 when `'no khuxwiki page'` and the JP map ids are among the donor row ids;
  - anything else held stays as built;
  - EV-0728 gets `cumulativeRows` with its evidence (the 14 donor ranges 739980..739981+2k).
- [ ] **Step 4:** write `celeb_2018_21.json` (indent 1, `\n`, records in census order). Idempotent: an equal record prints «already
  present, equal», a different one stops. Apply the builder's feeder lines to `tmp\events\boards\board_sets.json` (censusRecords
  -> celeb_2018_21.json for EV-0712 / 0715 / 0834 / 0849; their censusIds are already members), idempotently.
- [ ] **Step 5:** scratch run `python -I build_i344b.py D:/Progetto_Restauro_KH_UX/tmp/i344/partb/scratch_recs`. Expected: «added»
  x40, 329 quests, 87 rows. Second run «already present, equal» x40. `analyze.py` on it: held = the 5 of R5 (+ the
  boosterOnly 10), no `noWiki` left.

### Task B4: run enemy rows

**Files:** Create `tmp\events\i344\add_i344b_rows.py` on the `add_i344a_rows.py` pattern. Modify (by the script)
`private\events\enemies\event_enemies.json`.
- [ ] **Step 1:** ids = counted enemy / target ids of the kept quests that are neither in `server/master_data/enemy.json` nor in
  the private file. Expected: 112 ids. Assert each donor row exists and each model is drawn.
- [ ] **Step 2:** scratch copy first (`tmp\i344\partb\event_enemies.json`). Expected: «added» x112; second run «already present,
  equal» x112. Then the live file (backup `tmp\i344\partb\event_enemies.before_b4.json`).
- [ ] **Step 3:** the driver (Task B3) fills `eventEnemyRows` after this. Run it live (backup `tmp\i344\partb\backup_b3`).

### Task B5: make-events.js `cumulativeRows` (G21, ruling R2 (a)) — TDD

**Files:** Modify `server/make-events.js`, `server/event-calendar.js`, `server/routes-events.js` (keptCards). Test
`server/test-make-events.js`, `server/test-event-calendar.js`, `server/test-event-routes.js`.

**Interfaces:** record `cumulativeRows: '<evidence>'` -> entry `cumulativeRows: true`. A quest is on every row that lists it
(`donorRow` or `alsoInRows`). Calendar: of the rows of such an entry that overlap the Shop week, only the last one is listed
(its quests include those of the earlier rows). Kept: only the last built row.

- [ ] **Step 1: failing tests.**
  - `cumulative_rows_list_earlier_quests` (test-make-events.js): one record with three 24 h donor rows A (stages s1, s2), B (s1..s4)
    and C (s1..s6, 10 days). Quests deduped as the builder writes them (s1 / s2 on A with `alsoInRows` [B, C], ...) and
    `cumulativeRows` set. Assert: `e.cumulativeRows === true`; `e.rows.map(r => r.stageIds.length)` = [2, 4, 6]; the stage rows are
    6 (not 12); `out.evStage` has 3 rows, C with `stageStartId` = s1's stage and `stageEndId` = s6's stage.
  - `alsoInRows_without_flag_unchanged` (test-make-events.js): the same record without the flag gives [2, 2, 2], as today (the
    challenge records with `alsoInRows` on long rows do not change).
  - `cumulative_one_card_per_week` (test-event-calendar.js): an entry with `cumulativeRows` and rows A (day 1, 2 quests), B (day 2,
    4 quests), C (days 3-12, 6 quests). Shop week = days 1-2: `currentCards(...).length === 1`, the card is B with 4 quests. Shop
    week = days 1-7: one card, C with 6 quests. Shop week = day 1 only: one card, A with 2 quests. The same entry without the flag:
    3 cards (today's rule).
  - `kept_cumulative_last_row` (test-event-routes.js): a kept `cumulativeRows` entry gives one card with all 6 quests.
- [ ] **Step 2:** `node server/test-make-events.js` and `node server/test-event-calendar.js` -> FAIL on the new tests only.
- [ ] **Step 3:** code:
  - make-events.js `inGroup`: `|| (rec.cumulativeRows && ((srcOf.get(x) || {}).alsoInRows || []).includes(m.eventStageId))`;
    `entry.cumulativeRows = true` when the record has it (line ~1634);
  - event-calendar.js `currentCards`: for `e.cumulativeRows`, push only the last overlapping row that has open quests;
  - routes-events.js `keptCards`: for `e.cumulativeRows`, `builtRows(e).slice(-1)`.
  Header comments: one line each.
- [ ] **Step 4:** the three files -> all PASS; full suite (`for f in server/test-*.js`) passes.
- [ ] **Step 5:** commit `I-344 Part B: cumulative day rows (make-events cumulativeRows, one card per week)`.

(With ruling R2 (b): only the make-events part and its two tests. With (c): no code, the driver sets no flag.)

### Task B6: Event Catalog chips (ruling R3 recommended) — TDD

**Files:** Modify `server/event-pages.js` TYPE_OPTS. Test `server/test-event-pages.js`.
- [ ] **Step 1:** failing test `type_chips_part_b`: an index with entries of types MISSION, RANK, CAMP-LOGIN renders the chips
  «Monthly Missions», «Damage Contests», «Campaign Quests» (not the bare codes).
- [ ] **Step 2:** FAIL; **Step 3:** add the three rows; **Step 4:** PASS; commit with Task B7.
(With the data-only alternative of R3, the driver's TABLE sets `type` and this task is dropped.)

### Task B7: serve selection and test

**Files:** Modify `server/event_config.json` (`serve.censusIds` + a `censusIdsNote` sentence «I-344 Part B»). Test
`server/test-make-events.js` (new case `i344_part_b`).
- [ ] **Step 1: failing test** `i344_part_b`, with synthetic records on the `i344_part_a` pattern and `serve: REAL_CONFIG.serve`:
  - a countdown record (EV-0557-like, three 24 h rows of one quest each): built, 3 rows, each row's `stageIds` = its own quest,
    no `days` on entry, rows or quests (daily rule);
  - a sibling record EV-1040b (`splitFrom: 'EV-1040'`, type GEM) built beside an HSC record EV-1040 with the same notice: both
    available, the sibling's evStage rows have `eventCategory` = config.eventCategory (not the HSC category), its entry has no
    `hsc` block;
  - a rerun record EV-1161-like whose quest has the donor stage of an earlier record's quest: entry available, quest
    `sharedWith` the earlier id, no second stage row;
  - a RANK / MISSION / CAMP-LOGIN record listed by id is built (`notSelected` otherwise).
- [ ] **Step 2:** FAIL (ids not in serve.censusIds).
- [ ] **Step 3:** add the 35 census ids and the 5 sibling ids (the GEM / EQ / KEY siblings are also selected by type;
  listing them keeps the note complete).
- [ ] **Step 4:** PASS, full suite. Commit `I-344 Part B: serve 40 WW event records (pilot builder by id)`.

### Task B8: regen, Boosters, maps, music, cards, resources

- [ ] **Step 1:** backups (`tmp\i344\partb\backup_b8`: master_data, game_data, event_ids.json, records, event_enemies,
  board_sets). Live regen 1 with the recipe of the Global Constraints. Expected:
  - +87 evStage rows at most (23103..);
  - stage rows = served quests minus the `sharedWith` ones (the 10 «Find the Target» quests share EV-0576's rows);
  - enemy rows +112;
  - no `mapKeyUsed` on EV-1040b / EV-1139b / EV-1161 201937-201938 (rowShare; if «drops differ», stop and report);
  - every other entry unchanged (diff of events.json outside the 40 ids = 0).
- [ ] **Step 2:** `python -I tmp\events\boosters\build_boosters.py`. Expected: + the 30 Boosters 2004011..2004040 and
  1808007..1808009 built, 0 held (the CROSSCHECK lists their expiry source). Then regen 2: EV-1101b's 10 quests served,
  EV-0532's boosterLater cleared.
- [ ] **Step 3:** `python -I tmp\event_bgm\scripts\make_event_bgm.py` (reads every record file). Expected: + the new stages with
  music, none inferred.
- [ ] **Step 4:** `python -I recon\tools\import_event_stages.py --stage-dir D:/Progetto_Restauro_KH_UX/stage_gen/files/stage`.
  Expected: «left out by cause: {}», the new map keys imported (most rows have `imported 0` in evidence.json).
- [ ] **Step 5:** cards: `KHUX_NOTICE_IMG_BASE=<memory value> python -I recon/tools/make_event_banners.py --fetch --banners
  D:/Progetto_Restauro_KH_UX/reference/event_banners_ww --ids 23103-23189`, then the same without `--fetch`, then
  `make_special_banners.py --section event`. Expected: 0 failed, 0 cards without a banner.
- [ ] **Step 6:** regen 3 (final) with master revision 409 in `cycle.ps1`, `relogin.ps1`, `run-server.ps1`,
  `update-resources.ps1`; `build-resources.ps1 -Append` (resources 205, never -Quick); `update-resources.ps1` (tap Download).
- [ ] **Step 7:** `docs/notes/events.md` section «Unserved WW events, Part B» (counts, the cumulativeRows rule, sibling ids, the
  row-audit finding), ISSUES I-344 progress line. Commit `I-344 Part B: master 409, resources 205`.

### Task B9: bench

- [ ] **Step 1:** maxpower save copy kept EV-0728 (`-RealNow` inside March): one card with the unlocked quests, a quest starts,
  Pink Agaricus drawn.
- [ ] **Step 2:** a countdown (EV-1085: Chip & Dale card + 5 countdown cards in the week), a day rotation (EV-0949: 7 cards x 3), a
  sibling (EV-1222b beside the HSC card of the same week), the rerun EV-1161 (4 cards; a «Find the Target» quest shows EV-0576's
  clear state). Screenshots `i344b_*`. Bench helper: SKIP every dialogue; AppAlive guard.
- [ ] **Step 3:** HANDOFF, ISSUES, commit and push.

## Rerun recipe (after any build_challenge.py rerun)

`add_ev1266.py`, `add_i343_records.py`, `add_i344a_records.py`, **`build_i344b.py`** (its own file: unaffected by the challenge
rerun, but it reruns the builder and must stay equal), `patch_surprise.py`, `patch_seasonal.py` last. patch_seasonal's FILES do
not include celeb_2018_21.json. No Part B record is inside a 2020-21 seasonal Deal window: EV-1357 ends 12-03 and the Holiday
Deal starts 12-07. If a later Part adds one, add the file to FILES.

## Risks

- **Builder edits** (B1 hooks, B2 pins) touch the tool that rebuilds 2,000+ served quests. The zero-drift check against a
  pre-edit scratch run is the guard; never compare with the live files, which carry the post-builder patches.
- **Shared maps:** rowShare needs equal drops. If the 2020 donor drops of the Agrabah / Captain or the Speed / Magic Gem stages
  differ from the served run, those quests wait (mapKeyUsed): report them, never force them.
- **Shared stages (R1):** the EV-1161 «Find the Target» quests reuse EV-0576's stage rows. The clear state and objectives are
  shared, as with EV-0772.
- **Two-pass regen** for the Boosters: forgetting `build_boosters.py` leaves EV-1101b unavailable (boosterOnly), with no error.
- **Card volume:** up to 87 new cards. The banner fetch must run first, else the cards fall back to wrong banners.
- **G21 calendar rule** is new server code on the event list path: the bench must cover a week before and a week after 03-14.
- **Census type chips** (R3) change the Event Catalog filters for everyone. The data-only alternative avoids code but hides the
  census type.
- **Audit blind spot (Task B0):** more rerun rows may surface. They go into a table (this Part or the next), not into ad-hoc
  fixes.


---

## Part C: JP models, reward type 23, the guest-ally rows (detailed, 28-11-2026)

**Goal:** serve the ten Part C records: 2020-2021, 94 quests, 57 run rows plus 6 guest-ally rows. Import the six JP 4.3.1 enemy
models after the user approves their renders.

**Scratch run (28-11, `build_challenge.py` by id into `tmp\i344\partc\scratch1`):** every quest has wwCheck `agree`. No stage is
already served, and no donor row is served by another id.

| Record | Event | Rows | Q | Reward types to settle | Models |
|---|---|---|---|---|---|
| EV-1057 (STORY) | Tasty Treats + Wonderland scenario rerun (G41, G11 2020) | 200909, 200910 | 18 | 23 (231 / 232 Mango Prep / Sweetie) | **1036 Spiteful Sweets** |
| EV-1065 (COIN) | Returning Avatar Parts #1 (G42) | 200914 (raid 10275 moved) | 8 | 23 (225 / 226 Disco) | drawn |
| EV-1121 (BOARD) | Returning Avatar Parts / Reversed Appreciation (G42) | 201576, 201575 | 14 | 23 (227 / 228 Illusionist), 34 Boosters 2005011..2005022 | drawn |
| EV-1157 (BOARD) | Returning Avatar Parts (6/3) (G42) | 201934 | 5 | 23 (69 / 70 Fire Samurai) | drawn |
| EV-1187 (CELEB) | Dark Road Release «Event Coins Galore» (G50) | 201956 | 4 | - | **1599 Circus Crab** |
| EV-1201 (BOARD) | Returning Avatar Parts (7/4) (G42) | 202296 | 5 | - | drawn |
| EV-1211 (CELEB) | Summer Event «Keep the Beaches Safe! - n/10» (G51) | 202299 (raid 10290 moved) | 10 | - | drawn; guest allies 2005 / 2006 |
| EV-1214 (BOARD) | Returning Spirit Part / Defeat Ferocious Fins (G42) | 202302, 202301 | 15 | - | drawn |
| EV-1483 (CELEB) | Valentine's Event 2021 (G56) | 208955 (208956 -> EV-1477, raid 10321) | 10 | 41 inside the Moogle Point Deal | **1647 / 1648 / 1649 Wizards** |
| EV-1498 (BOARD) | Get Avatar Parts! (Black Fungus) (G55b) | 208949 | 5 | inside the Moogle Point Deal | **1571 Black Fungus** |

**Findings that settle the open items without a new ruling**
- **Type 23 is an avatar set.** Each id is an avatarParts row with `setKind` 1 and `setCloth`, like type 18 (Organization XIII
  Coat 331 / 332). Ruling 3 is therefore applied as the existing alias: `rewardTypeAliases` {"23": 20} beside 18 / 19.
- **G51 needs no khuxwiki names.** `sEnm_2005` / `sEnm_2006` are guest allies: displayIds 2005 «Keyblade Wielder» and 2006
  «Mog» in `recon/tools/ally_families.json`, both complete. The served EV-1167 already uses rows 2006002005 / 2006002006 with
  the placeholder name, which the client never shows. They are uncounted rows, so the rows script must include uncounted ids that
  are not in the master: 2007002005 / 6, 2007102005 / 6, 2007202005 / 6.
- **G11 2018 (row 200616, 2018-10-15..17)** has no notice and no census row: census addition, Part F. Only the 2020 run is
  served here, in EV-1057.
- **EV-1208** (KHUX & KHDR Link Campaign) has no quest of its own: its row is EV-1211's. No record.

### Task C1: the six JP models (ruling 6)
- **Step 1.** In `recon/tools/event_enemy_families.json`, add 1036, 1571, 1599, 1647, 1648, 1649 with `model: new`,
  `approved: false` and the review line «I-344 Part C, pending user review».
- **Step 2.** Run `python recon/tools/make_jp_enemies.py --event-all --out D:/Progetto_Restauro_KH_UX/tmp/i344/partc/enemy_gen`
  (scratch, never the live enemy_gen). Expected: the six families complete, or a list of the incomplete animations to report.
- **Step 3.** Render with the Part A method (`tmp\i246\scripts\rend.py`, script `tmp\i344\scripts\r344.py`): the assembled
  wait, move, atk1_o, atkSp, knockback and dead GIFs, the checks table and an INDEX.md in `tmp\i344\partc\renders`.
  **Stop: the user approves or rejects each family.**
- **Step 4.** After approval: `approved: true`, then the live `make_jp_enemies.py` run (the full run, never `--ids`).
  Expected: complete = before + 6, nothing else changed (diff of report.json).

### Task C2: reward type 23 (TDD)
- **Test `reward_type_23_avatar_set`** (test-make-events.js): a quest objective of type 23 id 231 is built with type 20 and the
  quest is served, not `rewardTypeUnknown`.
- **Code:** event_config.json `rewardTypeAliases` gets "23": 20, plus one sentence in the note.

### Task C3: records
- `tmp\events\i344\i344c_table.py` and `build_i344c.py`: the Part B driver with its own table and its own file
  `i344c_2020_21.json`.
- `add_i344c_rows.py` writes 63 rows (57 run rows + 6 guest allies, frozen). The driver asserts every model is drawn. Run order:
  scratch twice, then live.
- `patch_seasonal.py`: add `i344c_2020_21.json` to FILES (EV-1483 / EV-1498 fall in the Moogle Point Deal, 2021-02-08..03-07).
  Rerun and check the type 41 objectives of EV-1483.
- Rerun recipe: add build_i344c after build_i344b.

### Task C4: serve selection (TDD)
- Test `i344_part_c`: a BOARD record listed by id is built; a type 23 objective is paid as an avatar part.
- Add the ten census ids to `serve.censusIds` with a note sentence; `serve_selection` +10.

### Task C5: regen, Boosters (EV-1121 2005011..2005022), music, maps (`--stage-dir`), cards, master 410, resources (-Append)

### Task C6: bench
- Kept EV-1057 (a Mango Prep objective pays the set; Spiteful Sweets in battle).
- Kept EV-1483 (the three Wizards drawn; the Draw Ticket objective shows Moogle Points).
- Kept EV-1211 (the guest allies join the fight).
- Then HANDOFF, ISSUES, commit.

---

## Part D: maps rebuilt from khuxwiki (detailed, 29-11-2026)

**Goal.** Serve the ten Part D records of 2018-06..2020-01: 59 quests. The JP 4.3.1 maps of 16 of them are complete. One quest
(741501) has its STG header but not its part 0. For the other 42 the map is lost in every source. These maps are rebuilt from the
quest's own khuxwiki page with the Part 8 / 10b method (ruling 5: `genAreas`, label `wikiRoom` / `wikiAreas`, declared in the
Notices). The enemy rows follow the 2018+ chain (I-251, rules 1-2 and research A/B of 23-11). An enemy is never substituted.

**Scratch run (29-11, `build_challenge.py` by id into `tmp\i344\partd\scratch1`).** Settings: KHUX_CHALLENGE_IDS = the ten ids,
SKIP_ALL=1, OUT=scratch1. Result: 10 records / 59 quests, unclear 0, board sets changed 0. The live board_sets.json was not
written (mtime unchanged). Builder log: «events 10 quests 84 missing enemies 20» (84 counts the moved EV-0998 rows).

The private analysis was read only. Its files are in `tmp\i344\partd\`:
- `analyze_d.py` -> `analyze_d.txt`: per quest the page, the areas, the room codes, the thumbId room, the month rows and the
  objectives.
- `resolve_d.py` -> `resolve_d.txt` / `.json`: the name -> row chain below, on the live master and event file.
- `fallback_d.py` -> `fallback_d.txt`: the rows held by rule 2, checked against the Part 10b fallback.
- `rexcl_d.txt`: who else uses the tied month rows.
- `g10_jul19.py` -> `g10_jul19.txt`: Hades Cup July 2019.
- `verdict_d.txt`: one line per quest.

Chain used by `resolve_d.py`, per name and role (target / member):
1. the donor objective id (idType 1);
2. rule 1 (one YYMM month row, or the one with the quest level in its baseLv steps);
3. the ladder (research B, targets);
4. genMapOf (one row, or rows of equal stats);
5. rule 2: the research B window, 365 days, equal stats merged, with the id / level / leave-one-out guards;
6. otherwise the name is held.

**khuxwiki.** The local cache is `wiki/wiki_all.json` plus the pilot `wikipages.json`. **Every quest of Part D has its own page.**
No page is missing, so nothing has to be fetched.

| Record | Event | Row(s) | Q | JP map | Ready today (existing rules) | Held by | Run rows | Models |
|---|---|---|---|---|---|---|---|---|
| EV-0502 COLLAB (G04) | Toy Story Teamwork Pt. 1-7 (2018-06-29..07-31) | 200501 | 7 | 0/7 | 1 (Pt. 7) | rule 2 below 90 % (Bunch O' Balloons, Ratty Rat, Blue Rhapsody, Hammer Frame ...); Pt. 3 / Pt. 5 targets with fewer than 10 placements; Pt. 6 level 1000 above the base rows' baseLv (999) | 0 | all in master |
| EV-0665 CELEB (G16) | New Year's Challenge 2019 #1-3 | 200679 | 3 | 2/3 | 1 (#3) | #1: Bag O' Jewels, Large Rice Cake, Bitter Macaron, Mighty Macaron (rule 2: too few placements / 79 %); #2 exact but wwCheck heldBack (khuxwiki Yellow Opera x2, JP map Violet Waltz) | 0 | in master |
| EV-0689 CELEB (G17) | KH III Countdown (5 day rows) | 200688..692 | 5 | 0/5 | 2 (3 days, 1 day) | 5 days / 4 days / 2 days: generic Heartless below 90 % (Shadow 85 %, Blue Rhapsody 89 %, King Pretender 7 placements, Red Rose 74 %); 2 days: target Shadow (row 1 = 92, 10001 = 59 target placements); 4 days: «Collect all materials» | 1 (Fat Bandit 19010002) | drawn |
| EV-0747 CELEB (G22) | Clarice Screen Debut 2019 1-7/7 | 200733 | 7 | 0/7 | 1 (1/7) | Emerald Sonata in 2/7..7/7: 4 month rows; 190311503 is used by JP maps 360901 / 361120 (R-EXCL); 3 rows left for 6 quests (research A R-PART: no general rule) | 7 (Ogre ladder 1903011530..1903611530) | drawn (d1530) |
| EV-0865 BOARD (G29) | White Hedgestar «A Certain Kind n/5» (2019-07-08..17) | 200784 | 5 | 0/5 | 3 (2/5, 4/5, 5/5) | 1/5 Blue Rhapsody, 3/5 Wizard: several 1907 rows (research A) | 17 (9-digit 1907 rows) | drawn |
| EV-0866 CELEB (G30) | 10M DLs «Draw Tickets» Pt. 1-4 (weekly rows) | 200786 / 789 / 792 / 795 | 4 | 1/4 | **4** after the page pins (finding 1) | - | 12 | drawn (Circus Crab d1599 since Part C) |
| EV-0868 MISSION (G31) | A Heartless Mission 1-10/10 (2019-07-12..21) | 200787 | 10 | 0/10 | **10** | - | 8 (Thorned Snake / Possessors by objective id) | drawn |
| EV-0986 CELEB (G36) | Winter Holiday Event 2019 1-10/10 | 200849 | 10 | 9/10 + 741501 STG only | **10** (finding 4) | - | 14 | drawn |
| EV-0992 CELEB (G37) | Countdown Event 2019 (5 day rows) | 200861..865 | 5 | 4/5 | **5** (741550 in its thumbId room) | - | 0 | in master |
| EV-0998 CELEB (G38) | New Year's Challenge 2020 Trial 1-3 | 200868 (the other rows moved, as the builder wrote) | 3 | 0/3 | 0 | Cloudy Sunrise / Lion Dancer / Round Rice Cake: no placement on any JP map within 365 days; Cloudy Sunrise has no 1xxxx target row | 0 | in master |

**Totals.**
- Ready today: **37 of 59** with the existing rules and findings 1-6. **38** if R-D4 is accepted.
- Run rows: 59 donor rows. All are donor-only and every model is drawn (displayIds 2, 3, 4, 20, 38, 54, 55, 57, 59, 71, 76, 86,
  93, 94, 97, 111, 117, 141, 147, 154, 156, 173, 1500, 1501, 1502, 1503, 1530, 1531, 1542, 1580, 1598, 1599, 1600, 2506, 2507,
  2508, 2510).
- No enemy needs to be found: no NO MODEL row and no name without a row.

### Findings that settle items without a new ruling

1. **Draw Tickets page pins.**
   - The builder pinned all four EV-0866 quests to «Draw Tickets (Pt. 1)».
   - The pages match the donor worlds one to one: Pt. 1 Agrabah = 740670, Pt. 2 Daybreak Town = 740740, Pt. 3 Wonderland = 740760,
     Pt. 4 Castle of Dreams = 740820.
   - With pins 740740 / 740760 / 740820 in the pilot `P4_PAGE_PIN` (the Part B Task B2 way), the objectiveMismatch of the three
     quests goes away.
   - The JP map of 740820 (room CD_0019_00_00) then holds exactly the Pt. 4 enemies: Bunch O' Balloons target 1907011500, Loudmouth
     Parade 1907011598, Wild Shaman 1907112507 x2.
   - Notice 54909 gives the four weekly windows (Jul 8 / 15 / 22 / 29, 2019), equal to the donor rows.
2. **«Angry Adventurer» = Adventurer** (research D, 23-11: EV-0622 / EV-0737 / EV-0999). In 740670 the name resolves to the
   month row 1907011531 (d1531).
3. **I-251 objective.**
   - The khuxwiki objective 2 of Toy Story Pt. 3 (535310) reads «Complete without 58 seconds». That is the Pt. 2 objective
     copied; the donor objective is code 10 «Complete without having to continue».
   - The donor stage is used by one run only, so the donor wins (I-251): `P4_OBJ_DECIDED` in the pilot, as 739912 in Part B.
4. **741501 Winter Event 2/10 is a level-shifted JP twin of 741500, not a generated map.**
   - The JP STG header of 741501 survives. Only part 0 is lost.
   - The header equals 741500's in start (818, 676), parts 1, teams 1, enemies 2, chests 1 and target 1912000156.
   - The khuxwiki page agrees: Raging Reindeer x2, Frozen Forest.
   - 741500's part 0 is room BC_0012_01_00, which is also the thumbId room of 741501.
   - Row 1912000156 has baseLv steps [1, 200, 400, 9999], so it was made for both quests.
   - This is the existing user rule of 10-11-2026 (the same JP layout at another level, declared): `jpTwin` 741500 with
     `levelShifted` 200 -> 400, labels jpTwinMap + levelShifted.
5. **thumbId rooms** (patch_prefix_gen / rules12 rule: the donor stage row's thumbId, the only served room of the world).
   - They resolve the two rooms the page names without a code:
     - 740693 «Dwarf's Cottage: 2nd Floor» -> DW_0007_01_00 (areas.json gives DW_0007_??_00);
     - 741550 «Raven Rocks» -> AG_0003_09_00 (areas.json: «codice ignoto»).
   - On one-area pages they give the variant of the same room: 740104 ED_0002_02_00, 740105 ED_0001_04_00, 740106 ED_0000_01_00,
     740670 AG_0010_02_00, 535300 / 535340 WL_0019_00_00.
   - 741562 «Waterfront Park» is DB_0008_00_00 by thumbId. The name lookup gives DB_0007_00_00, which only one story stage uses.
   - Rule for the driver: a one-area page takes the thumbId room. A multi-area page keeps the page room, except where the thumbId
     code is a code of that area's name.
6. **Exact maps only need run rows.**
   - EV-0986 741500 / 502..509 (14 rows, wwCheck agree).
   - EV-0992 741551..554 (wwCheck agree). These four maps are already served as the stageBinId of EV-1414 743970..973 (not a
     shortWindow record), so make-events `ownerShare` must share them. Drops must be equal; checked in Task D7.
7. **Reward type 19** (Clarice Beret 201054 / 201055, Clarice Snuggly 209005 / 209006): the ids are in our avatarParts. The
   builder label rewardTypeUnknown is a RECORD_FLAG that make-events decides itself (alias 19 -> 20), so no change is needed.
8. **Collect all materials** (739351 «4 days»). The infobox gives the unit totals (curativebulb 8, swampwater 3, springwater 5,
   forestmushrooms 6, curativeleaf 4, ironore 4, copperore 3), so the approved patch-15 rule applies (ceil(n/2) spots, label
   materialSpots). The quest is held only by its enemy rows (R-D2).
9. **Heartless Mission (EV-0868).**
   - 10 quests on 4 donor map keys (stageBinId 740730 / 740733 / 740736 / 740739, the R-PART 3/3/3/1 split).
   - The objective ids give each quest its own rows: Thorned Snake 1907310020 / 1907410020 / 1907510020 / 1907610020, Possessors
     1907010071 .. 1907310071.
   - The pages name 4 rooms (OC_0002_00_00, OC_0004_00_00, OC_0007_02_00, OC_0007_03_00), equal to the thumbId rooms.
   - Generated maps get their own stageBinId (make-events), so the shared donor key does not matter.

### G10 2019-07 (Hades Cup, 36 row refs): Part F, not Part D (recommendation, R-D7)

- **The data.** Donor rows 200785 (07-08..21, Round 1-15/15) and 200794 (07-22..31, the same 15 plus Paradox Cup 1-6/6) give 21
  distinct stages, 740700..740720, with no JP map.
- **khuxwiki has all 21 pages**: «No Continues: Hades Cup Round n/15 (July 2019)» and «No Continues: Hades Paradox Cup - n/6
  (July 2019)». Each is one area, Coliseum OC_0001_00_00, and the page levels equal the donor addLevel + 1.
- **The chain.** It makes 18 of the 21 ready (`g10_jul19.txt`). Held: Round 2/15 (Wizard target + Blue Rhapsody: several 1907
  rows), 12/15 and Paradox 5/6 (Barrier Master: 6 rows), 13/15 (Sleep Archer: 4 rows). These are research A cases.
- **Why Part F.** There is no census row (catalogue E54913, census OUT/Coliseum), so `build_challenge.py` by id cannot build it.
  The record needs the census addition and the Hades Cup layout decisions shared by the six runs (phases, Paradox Cup, the
  EV-0931 same-name rule). Part D supplies the generator; Part F adds the census row and the table lines and reuses it. Cost if
  wrong: none (a later part).

### Rulings needed from the user

| # | Question | Recommendation | Effect / cost |
|---|---|---|---|
| R-D1 | Rule 2 (research B window): count only the rows of this period. Run and month rows of other periods (ids of 8 digits or more) leave the count, since the pick guard already refuses them. | Yes, served only if the leave-one-out re-measure with the change stays at least 90 %. | +5 Toy Story (Pt. 1, 2, 4 by the new count; Pt. 3 Assault Dragon 11547 6/6 and Pt. 5 Submarine Carp 11031 3/3 by the EV-0122 «only 1xxxx row placed as target» evidence pin). Base rows such as 5, 2501, 144 reach 94-100 %. Cost: the 95.8 % measure of 23-11 must be redone. |
| R-D2 | Part 10b base-row fallback for 2018-20: a name with no month row and no rule-2 pick takes the HSC base row. Conditions: the base row is also the plurality row of the ±365-day JP placements (counted as in R-D1), and the quest level is inside its baseLv range. | Yes, with both conditions. Label: a new «period base rows» phrase. | +3: 739221 (#1), 739350 (5 days), 739351 (4 days, with materials). The 2 days quest stays held (R-D6). EV-0998 is better served by R-D3. Cost: the evidence is a plurality (74-89 % for Red Rose / Blue Rhapsody / Shadow), not 90 %; possibly another version than the original. |
| R-D3 | EV-0998: the four New Year enemies have donor rows 2020000062 / 63 / 65 / 66. The prefix is the year, with baseLv [1, 100, 9999]: level 100 = all three Trials. They are in no other quest or map. | Yes (year rows, label «enemy version from the event year»). | +3 (Trial 1-3, including the target Cloudy Sunrise, which has no 1xxxx row). Cost: 4 run rows; the id pattern is inferred (no quest of any source uses them). Alternative: R-D2 serves Trials 2-3 on base rows, and Trial 1 stays held. |
| R-D4 | 739222 New Year's Challenge #2: the JP map is complete; khuxwiki has Yellow Opera x2 where the map has Violet Waltz 141. | Serve the JP map as is (R5, as the five quests of 28-11). | +1. |
| R-D5 | Toy Story Pt. 6 (lv 1000) needs 8 base rows whose baseLv ends at 999 (Bad Dog 110, Neoshadow 33 ...). | Hold, unless a check finds served quests with levels above the row's last baseLv step that play correctly. | 1 quest. |
| R-D6 | 739353 «2 days»: target Shadow, row 1 (92 target placements) vs 10001 (59). | Hold (no 90 % evidence; a pick would be a guess). | 1 quest. |
| R-D7 | G10 2019-07 in Part F (above). | Part F. | none now. |
| R-D8 | Research A for the tied month rows: Emerald Sonata in Clarice 2/7..7/7 (3 rows for 6 quests, R-PART); Blue Rhapsody 740691; Wizard 740693; the 3 G10 names. | As on 23-11: serve high / medium-high picks only. 740691 / 740693 look like R-FAM (the quest's other rows are all 9-digit 1907 rows) + R-EXCL (1907000005 / 1907010011 / 1907210011 are used by other JP maps). | Up to +8 (Clarice 6 is likely medium or lower: R-PART). |

With R-D1..R-D4 and R-D8 (only EV-0865) accepted, Part D serves **51 of 59** (37 + 1 + 5 + 3 + 3 + 2). Still held (8): Toy Story
Pt. 6, «2 days», and Clarice 2/7..7/7 unless research A finds high picks. If R-D3 is refused, Trial 1 is held too.

### Task D0: rulings (stop)
- Ask R-D1..R-D8 with this table. Record the answers in the plan («Part D rulings») and in the ledger.

### Task D1: pilot pins (no repo change)
- **Step 1.** Back up the pilot `build.py` (`.bak_i344d`). Add `P4_PAGE_PIN` 740740 «Draw Tickets (Pt. 2)», 740760 «(Pt. 3)», 740820
  «(Pt. 4)», and `P4_OBJ_DECIDED` 535310 objective 2 = donor (I-251, group A).
- **Step 2.** Drift check with the hooks off: the whole `build_challenge.py` output is byte-identical to `drift0` (the B1 / B2
  check). Then the hooks run into `scratch2`: 740820 wwCheck agree; 740740 / 740760 / 535310 without objectiveMismatch.

### Task D2: resolver freeze `i344d_pins.py` (private)
- **Step 1.** Turn `resolve_d.py` into `tmp\events\i344\i344d_resolve.py`. It applies the ruled chain: objective id, rule 1,
  ladder, genMapOf, rule 2 (plus R-D1), research A picks (R-D8), R-D2 / R-D3 when accepted, the alias of finding 2 and the rooms of
  finding 5. It writes the frozen table `i344d_pins.json`: per stage, per name and role, the id, the rule and the why. Like Part C,
  nothing is recomputed from the served data after the regen.
- **Step 2.** Research A for the R-D8 names: rerun the research3/A rules (R-EXCL, R-MONO, R-BIJ, R-FAM, R-FIRST) on the July 2019
  / March 2019 observations. Write the picks with their confidence into `i344d_pins.json`; anything below the ruled confidence
  stays held.
- **Step 3.** If R-D1 is accepted, re-measure the leave-one-out of rule 2 with the changed count on all known quests. Report the
  new figure (23-11: 95.8 %); below 90 %, stop.

### Task D3: driver `build_i344d.py` + `i344d_table.py` (private, the Part C pattern)
- **File.** Own records file `i344d_2018_20.json`: 10 records in census order, indent 1, idempotent («already present, equal», else
  stop). Its table and the frozen `EXPECTED_ROWS` live in `i344d_table.py`.
- **Asserts.** The kept stage ids equal the table's. No kept row is served by another census id (row test). No stage is already a
  served `donorStageId` (checked 29-11: none). The four EV-1414 map keys are allowed only as shared keys.
- **Generated quests** (`map.source 'generate'`):
  - `genAreas` from the page: gen_areas.py `page_areas`, areas in page order, the target area last, chests per area, rooms from
    finding 5;
  - `wikiEnemies`, `wikiEnemyIds` and `targets[0].id` from `i344d_pins.json`, with the reason fields of the rule used
    (rules12Why / researchBWhy / researchAWhy);
  - `map.searched` (JP 4.3.1 stage, bundle2016, ww2018 index, dedup stubs) and `reconstructedWhy`;
  - labels `wikiRoom` / `wikiAreas` plus the version phrase (prefixVersion / jpPeriodVersion / monthRowOrder / the new R-D2 / R-D3
    phrases);
  - materials for 739351 (finding 8, label materialSpots).
- **741501.** `map.source 'jpTwin'`, `jpTwinOf` 741500, `levelShifted` {from 200, to 400}, label jpTwinMap; levelShifted, and the
  STG evidence in `reconstructedWhy`.
- **Held quests** (rulings refused) keep `map.source 'generateLater'` with `genHeld` = the reason, so make-events holds them as
  `mapUnusable`.
- **Run order.** Scratch twice (added x10, then equal x10), then live.

### Task D4: run rows `add_i344d_rows.py`
- Writes the frozen donor rows of the served quests into the private event enemy file (59 + R-D3's 4 if accepted), each with
  `model: served` (every displayId drawn).
- Scratch twice (added, then equal), then live; backup `event_enemies.before_d4.json`.

### Task D5: repo code (TDD, only for what the rulings add)
- **Labels.** If R-D2 / R-D3 are accepted, add two `labelPhrases` and their `reconstructedWhy` texts in event_config.json. Test
  `label_phrases_part_d` in test-make-events.js: RED with the phrases unknown -> `labelUnknown`, GREEN after.
  - R-D2 example: «enemy version: the base row the Japanese maps of the period place most».
  - R-D3 example: «enemy version from the event year».
- **Test `i344_part_d`.**
  - A genAreas quest of a census CELEB record is built with its areas.
  - The 741501 jpTwin + levelShifted item gets `fromKey` 741500 and delta 200.
  - A held quest (`generateLater`) is not served.
- **Test `owner_share_ev1414`.** The EV-0992 owner and the EV-1414 bin users share 741551..554 only with equal drops.
- **Selection.** Add the census ids served to `serve.censusIds` with a note sentence; `serve_selection` + n.
- Commit after the suite passes (`node server/test-make-events.js`, the full suite).

### Task D6: rerun recipe
- Order after `build_challenge.py`: add_ev1266, add_i343_records, add_i344a_records, build_i344b, build_i344c, **build_i344d**, then
  patch_surprise and patch_seasonal.
- No Part D record falls inside a seasonal Deal window (to be confirmed: patch_seasonal 0 changes on i344d).
- Header note in build_i344d.py: «rerun after a regen: frozen pins, never `--build` on the live master» (the M3 note).

### Task D7: regen, maps, resources (Part 10b order)
- **Step 1.** Master regen 1 (recipe above; backup `tmp\i344\partd\backup_d7`). Expected: Part D served = the exact and twin quests;
  the generated ones are listed in `event_gen_maps.json` but not served yet. Outside Part D: 0 entries changed. +evStage rows
  (23204..), +run rows.
- **Step 2.** `import_event_stages.py --stage-dir D:/Progetto_Restauro_KH_UX/stage_gen/files/stage`. It imports the 16 exact maps and
  the 741501 shifted twin (report `levelShifted: true`), none left out.
- **Step 3.** `make_event_bgm.py` (music, +59 stages expected, none inferred). Then `make_event_banners.py --fetch --ids <new evStage
  ids>`; fetch the missing notice banners first (KHUX_NOTICE_IMG_BASE).
- **Step 4.** `build-resources.ps1 -Append`. It runs `gen_story_maps.py` on `event_gen_maps.json` (build-resources.ps1 line 335):
  the generated maps are written, plus `gen_report.json` with `event: true`. Check `validate_maps` 0 errors and every room with a
  collision file.
- **Step 5.** Master regen 2, which serves the generated quests listed in gen_report. Expected: served = all ruled quests; second
  regen stable. New master revision in cycle / relogin / run-server / update-resources.
- **Step 6.** Suite 149/149 files.

### Task D8: bench (serial, the user's bench rules)
- Kept EV-0868: Heartless Mission 1/10 generated in OC_0002_00_00; Thorned Snake 1907310020; objectives «Defeat the Possessors
  within 2 turns» paid.
- Kept EV-0502 Toy Story Pt. 1: three areas (Curious Room -> Corridor of Darkness -> Curious Room B), exits work, target Neoshadow.
- EV-0986 Winter Event 2/10: the twin map at Lv 400, two Raging Reindeer.
- EV-0992 SP Attack Bonus LV 9 (12/28): the shared map (EV-1414) loads; 741550 in AG_0003_09_00.
- EV-0866 Draw Tickets Pt. 2: Circus Crab and Pester Jester drawn.
- Then HANDOFF, ISSUES (I-344 row), commit + push.

### Notices and docs
- **Notices.** The Events notice lists every used label (wikiRoom, wikiAreas, jpTwinMap, levelShifted, prefixVersion,
  jpPeriodVersion, monthRowOrder, materialSpots and the R-D2 / R-D3 phrases). Ruling 5 asks that the rebuilt maps of 2018-2020 be
  declared.
  - Check that the notice shows them for the Part D entries.
  - If it groups by period, add one sentence: «maps of 2018-2020 rebuilt from the khuxwiki pages».
  - Public wording «rebuilt», never «AI».
- **docs/notes/events.md.** New section «Unserved WW events, Part D: maps rebuilt from khuxwiki (I-344)», like Part C: the table, the
  findings, the rulings, the rerun order.
- **README.** Phase D row only if I-344 closes.

### Risks / uncertain
- The chain in `resolve_d.py` was run against the live master (with the Part C rows). Two things were not re-run there: the
  leave-one-out of the R-D1 count and the research A picks (Task D2).
- **Room tie rule (finding 5).** It is new to genAreas. Before, genMapOf used the thumbId room first; Part 10b genAreas used the
  page room. Task D5's test fixes it.
- **ownerShare with EV-1414.** It works only if the drops are equal. If they differ, EV-0992's four exact quests wait
  (mapKeyUsed), and the fix is a new map key (own copy).
- **Same-event check, not run.** EV-0665's exact #3 places base rows 95 / 1508 / 1563 / 1503 / 56 beside month rows
  190110057 / 190111509. This supports R-D2 for #1, but was not measured as a rule.

### Part D rulings (user, 29-11-2026)

R-D1..R-D8 accepted as recommended. The user asked to **resolve the held quests instead of holding them** (29-11). Resolutions:

- **R-D5 resolved: Toy Story Pt. 6 (535340, lv 1000) is served.** Our base rows (110 Bad Dog, 2501 Ratty Rat, 116 Black Gummi
  Copter, 144 Hammer Frame) stop at baseLv 999; the donor WW rows have a sixth point at 9999, and the client extrapolates linearly
  above the last point (I-206). At lv 1000 the difference is about 1 % of HP (row 110: 253,453 on the donor curve, 250,280 by the
  client's extrapolation). The Part D driver accepts a level above the row's last point by at most 1 % of that point
  (`levelAbove999`), label phrase «level just above the enemy's last curve point (about 1 % of HP)». No master row changes (the
  I-206 HP points stay as they are).
- **R-D6 resolved: 739353 «2 days» target Shadow = row 10001.** Every other day of the same event takes the target version of
  its enemy (1xxxx: Mega-Shadow 11020, Amber Opera 11563, Chill Ripper 11524; Fat Bandit by its objective id): the target row of
  Shadow is 10001. Pin in the driver (`TARGET_PIN[739353] = 10001`), evidence «the event's own target convention».
- **R-D8 resolved for Clarice 2/7..7/7: Emerald Sonata month rows.** The three March 2019 rows 1903011503 / 1903111503 /
  1903211503 are identical except `urgencyValue` (special-attack countdown 1 / 2 / 3 turns), baseLv [1, 100, 500, 1000, 1800,
  9999] (so lv 1400 / 1800 fit). The event's Ogre rows are indexed by quest (1903k11530 for quest k+1), so 2/7 takes 1903111503,
  3/7 takes 1903211503, and 4/7..7/7 (no row of their own) take the last one, 1903211503. Label «enemy version by quest order
  (special-attack countdown reconstructed)»; HP / ATK / DEF are exact either way. 190311503 (another skill 1503024) is not used.
- With these, Part D serves **59 of 59** (Toy Story 7 / 7, KHIII Countdown 5 / 5, Clarice 7 / 7).

---

## Part E: special mechanics (detailed, 29-11-2026)

**Goal.** Serve the six Part E items: G46 KHIII Pop Quiz (EV-1091, 10 quests), G32 the two 2019 Damage Contests (EV-0889 / EV-0980,
1 quest each), G49 the June 2020 High Score Event (HSC #61, row 266, 1 quest), EV-0042 Welcome to the Jungle (2016, 2 quests, 241
half-hour windows), and the two rows left by Part B: 209002 (Chasm of Challenges, September 2019) and 200817 (Swiftstrike Time Trial,
Speedrun Ranking Event #4). That is **15 new served quests** and **2 row fixes** (one moves the served quest 741230 to its own card). Original values only;
every enemy is found (no substitute); rebuilt things are declared in the Notices («rebuilt», never «AI»).

**Scratch runs (29-11, read-only on live data).** All in `tmp\i344\parte\`.
- `hsc_scratch\build_hsc_e.py` = `tmp\events\hsc\build_hsc.py` with WORK / REVIEW / OUT moved to the scratch folder and three entries
  added to `DAMAGE_CONTESTS`: DC-WW-4 -> (EV-0889, 300570), DC-WW-5 -> (EV-0980, 300620), HSC-WW-61 -> (EV-1182, 300690). Run with
  `KHUX_HSC_OUT=...\hsc_e.json`, exit 0, `run1.txt`. Result: 75 records (72 + 3). EV-1182 / HSC #61 builds clean. EV-0889 / EV-0980
  build, but are held `hscRewardUnmapped`: only their 12 DMG title texts are missing from `reward_map.tsv`. The titles are in our master
  (30053..30057, 30084..30090).
- `hsc_scratch\calibrate_e.py` (calibrate.py with the scratch paths) -> `hsc_e_cal.json` + `THRESHOLDS_e.md`. The 70 existing
  thresholds are **byte-equal** to the live `records/hsc.json`.
- `hsc_scratch\calibrate_e2.py` + `scores_e.tsv` (scores.tsv plus the 13 DC 2019 observations of the private
  `ranking_research/damage_contest`) -> `THRESHOLDS_e2.md`. Two findings:
  - the Dec. 2019 brackets 1..1,500 collapse to 14,979,489..14,979,501;
  - the DC rows leak into the C1 era pattern: 12 C1 HSC events change (EV-0729 .. EV-1040).
  Ruling R-E4.
- `records/hsc.json` (live) differs from a fresh build in the quests of 43 records. The later private patches (prefix ids, chance
  squads, ...) were applied to it. So Part E **appends** the three HSC records and never replaces the file.
- KHIII Pop Quiz: no builder rerun was needed. The 10 quests are in `tmp\events\challenge\work\built_all.json` under EV-1089 (donor row
  201221 -> rowsMoved to EV-1091). The khuxwiki pages and the maps were checked by script (below).

### Findings table

| Item | Record (target file) | Donor row(s) | Q | Map | Run rows | Models | Text / evidence | Status today |
|---|---|---|---|---|---|---|---|---|
| G46 KHIII Pop Quiz - 1..10/10 | EV-1091 CELEB, **append** to the Part A record (challenge_2020.json) | 201221 (2020-04-07..30, notice 64990) | 10 | JP 740261 complete (4 quests); 740260 / 740262 part 2 absent (6 quests) = the **same map keys EV-0763 serves** with `partSources` dedupStub 720510 part 2 (map audit 10-11, user decision 6) | 0 (Darkside 19040198, Gift Shadow 53 / 10053 in master) | drawn | **10 / 10 khuxwiki pages with the question script**; each page's answer equals the exit of its WW answer map (740261 = ←, 740260 = ↑, 740262 = →): 10 independent checks agree. Q5 / Q8 show a KHIII picture (Crystal Snow, Fruit Gelée), Q6 a medal (SN - Angelic Amber 7★ = our 301838) | blocked by code: EV-1091 is CELEB, and make-events detects a quiz only by `quizTypes` (QUIZ). Today the 10 quests would be served **without their question board**, and the answer-map share (`quizShare`) would refuse 740260-62 (mapKeyUsed) |
| G32 Damage Contest Returns! Aug. 2019 | EV-0889 (RANK) -> HSC record, **append** to hsc.json | 254 (rankingId 6054, medal list 190725, milestones 6400-6402) | 1 | JP 300570 complete | 5: Werewolf 1908011505, Bad Dog 1908010110, Wandering Spook 1908010233, Aerial Knocker 1908010016, Shadow 1908000001 | drawn (1505, 110, 233, 16, 1) | brackets / milestones donor = khuxwiki (research: identical); khuxwiki enemies = map | built; held only by the 5 title texts (reward_map.tsv); thresholds R-E4 |
| G32 Damage Contest Returns! Dec. 2019 | EV-0980 (RANK) -> HSC, append | 259 (6059, 191128, 6900-6902) | 1 | JP 300620 complete | 2 new: Queen Bee Ω 1912001026, Gummi Hound 1912000266 (+ Shadow 1908000001 above) | drawn (1026, 266) | same; own borders r1..r1,500 3 days before the end (Border Rank screen) | as Aug.; thresholds R-E4 |
| G49 High Score Event (June 2020), HSC #61 | **EV-1182b** HSC (sibling; EV-1182 CELEB already served and numbered since Part B), append to hsc.json | 266 (6066, 200622, 7600-7602) | 1 | JP 300690 complete | 0 (Gold Tricholoma 2003001501 / 101501 / 201501, Shadow 2003400001 in master) | drawn | era C2. The #58-#66 shared hard cap 59.22M (NOTES rule 5) gives sane thresholds: cap 30,000,000 = top milestone | ready after R-E3 |
| EV-0042 Welcome to the Jungle | new record EV-0042 EQ (new file `i344e_2016_20.json`; EQ is served by type) | 241 rows of the 1.x master (thethiny `evStage` 1250..1490), 30 min each, 2016-08-22..09-05 | 2 (65510 Mowgli & Baloo, 65520 King Louie: stage rows with objectives / rewards / raidBoss 2010 / BGM in the 1.x `stage.json`) | **no map in any source** -> generated from the khuxwiki page (one area each: Morning Dew Grove: Upper Level / Dark Forest: Entrance) | 0. Every name has one base row (Candy Apple 92, Possessor 12, Poison Apple 93, Dark Plant 154, Aerial Knocker 16, Large Armor 22, Powerwild 161, Wyvern 137, Huge Shenaneggan 1022); Darkball \|m -> 59 (attribute 3, Magic) / target 10059; Powerwild target 10161 | drawn | notice 20317: «available for 30 minutes randomly»; the 241 windows follow a 3-day cycle, about 17 a day, 90 minutes apart | needs R-E5 / R-E6 / R-E7 |
| Row 209002 | EV-1300, **append** row (challenge_2020.json) | 209002 (2019-09-05..10-02, notice 56947 «[Updated 09/05] Chasm of Challenges!», same banner 9FWHNrsaj as 209003) | 0 new (355200 Chasm #1 of Round 2, served) | - | 0 | - | the donor monthly rows are **cumulative** (209003 lists 355200-201, 209004 lists 355200-202, ...) | today September 2019 has no Chasm card. Today make-events also lists each quest only on its first row: in November 2019 the card shows only #3, not #1-#3 (R-E8) |
| Row 200817 | EV-0931, **append** row (challenge_2019.json) | 200817 (2019-09-23..30, category 2, notice 58019 «Speedrun Ranking Event #4», banner 9FyXNlWz) | 0 new (741230 «Swiftstrike Time Trial», served since round 2 of 23-11) | - | 0 | - | notice 58019: event window, rewards per rank, and the **final** times: 1st 30''10, 5th 30''84, 10th 31''07, 100th 58''39, 1,000th 1'03''08, 5,000th 1'10''39; titles «Swiftstrike 4 ...» are in our master (12430-12436) | today 741230 sits on the card of row 200807 (09-03..19), **before** its original window (its `window` says 09-23..10-01) |

**Totals.** 15 new quests (10 + 2 + 1 + 2), plus the moved Time Trial 741230. 7 run rows (all donor, every model drawn). No enemy to
find, no NO MODEL row. New repo code: three small make-events / calendar rules (R-E1, R-E5, R-E8). Two user approvals: the 10 quiz
boards and the three threshold tables.

### Findings that settle items without a new ruling

1. **Pop Quiz maps = EV-0763's maps.** 742341 / 742342 / 742348 use 740260 and 742343 / 742346 / 742347 use 740262. These are the map
   files served for EV-0763 (3rd Anniversary Pop Quiz), with `partSources` {2: dedupStub 720510 part 2}.
   - The drops live in the map POI (rewardId per enemy). The same key therefore gives the same drops by construction.
   - The builder's `drops` for those 6 quests list only the part-0 Darkside, because part 2 was absent at build time. The driver takes
     `map` + `enemies` + `targets` + `drops` from EV-0763's quest on the same key. Then `quizShare` (drops equal) applies.
   - The 4 quests on 740261 already have drops equal to EV-0763's.
   - Level 5: page `lvl=5`; the builder gave `None` on the incomplete maps.
2. **Pop Quiz answers verified** (10 / 10 against the WW answer-map exits, as the `quiz_pages_pinned` rule of Part 4 Task 6).
3. **The 2019 Damage Contests are 2019+ HSC rows** (eventCategory 4 / eventType 3, rankingId on the donor evStage row). This is
   resolution path 1 of build_hsc.py, not the 2017 «Test Your Might in id order» rule. The record's `donorStage.how` text must say so;
   the scratch run copied DC_HOW. The driver fixes the text, and so does the build_hsc.py change (E1).
4. **HSC #61 needs no new mechanic.** It is a Tricholoma room like #58-#66 and takes the shared 59.22M hard cap. Its bonus medals
   (+26 / 23 / 19 / 14 %) come from donor list 200622.
5. **Appending is required.** A full rebuild of hsc.json would undo the later private patches on 43 records.
6. **Row 200817 belongs to EV-0931's record, not to a new EV-0933 record.** The quest key EV-0931/+280 is numbered. Moving the quest to
   another census id would drop a stored key, and `allocateIds` stops on that. With row 200817 in EV-0931's `evStage`, make-events
   allocates 741230 to that row (its `stageId` list is [741230]). The quest keeps its stage id; only its card changes.
7. **EV-0042 is not served without timeWindows either.** Each donor row is 30 min (< `shortWindowHours` 12). make-events would
   therefore make each quest a one-day quest on its 14 original days (grouped by day: 14 cards). The «whole original day» fallback
   needs no code; that is option (b) of R-E5.
8. **Chasm 209002's quest list** is 355200 only. 355200's `alsoInRows` already lists 209004..209015, but not 209003, because 209003 is
   its first row today. With 209002 added: first row 209002, `alsoInRows` += 209003, `window[0]` = 2019-09-05.

### Rulings needed from the user

| # | Question | Recommendation | Effect / cost |
|---|---|---|---|
| R-E1 | G46: how make-events knows a CELEB quest is a quiz | A quest-level flag `quiz: true` written by the driver. make-events: `quiz = (quizTypes.has(rec.type) \|\| q.quiz === true) && before drama`. quizShare then works as for EV-0763 | +10 quests. About 5 lines + test `quiz_flag_on_celeb_record`. Alternative: add CELEB to `quizTypes`. Rejected: every served CELEB quest with a before drama would become `quizTextMissing` |
| R-E2 | G46 boards: source and pictures | First a footage search for the 2020 WW boards (`quizBoardFootage` if found, as Brainteaser). Else boards rebuilt from the khuxwiki text (`quizBoard`, as EV-0763). Q6 uses our medal art 301838. Q5 / Q8 use the two KHIII pictures of the khuxwiki pages (fetched into `tmp\events\quiz\wiki_images`, private). **Stop: the user approves the 10 boards** | 10 boards, dramas 1906179..1906188, pictures 39479..39488 (`make_quiz_dramas.py --assign`). Cost: one review round |
| R-E3 | G49: census id of the HSC #61 record | `EV-1182b`, type HSC, `splitFrom: EV-1182`, name «High Score Event», notice 66626. The CELEB EV-1182 keeps its id and numbers. It is the reverse of R4 (Part B siblings were the non-HSC half), because here the CELEB half was served first | +1 quest. Renaming the CELEB instead would drop its stored keys (`allocateIds` stops) |
| R-E4 | G32 thresholds: the 2019 contests had a **hard score ceiling** (Dec. top 500 within 0.001 %; Aug. top 200 within 1 %) | **Ceiling rule** for `hsc.damageContest` 2019 records in calibrate.py: (1) no mid-event correction: the field is saturated at the ceiling, and the era C k = 0.228 pushes every border onto the cap; (2) Dec. own borders as read (r1 14,980,569 .. r1,500 14,559,928); (3) Aug. own rows (r1 / r10 / r200) plus Dec.'s shares of the ceiling for r500 / 750 / 1,000 / 1,500 (99.99 / 99.07 / 98.1 / 97.2 %), same rules and stage format (notice 55889 = 60379); (4) under the lowest own border, the era pattern anchored there; (5) DC rows are excluded from the HSC era patterns, so the 70 existing tables stay byte-equal; (6) Part 8 rules unchanged: top 1,000 spread up to the rank-1,000 border, floor = half the lowest milestone. **Stop: the user approves the 3 tables** (+ #61) | +2 quests with original-shaped thresholds. Cost: about 20 lines in private calibrate.py plus 13 scores.tsv lines. Alternative «era pattern only» (as 2017): Dec. rank 1 = 17.5M, above the original 14.98M ceiling (unreachable top brackets), so rejected. Leaving the evidence in the pattern: 12 HSC tables change, rejected |
| R-E5 | EV-0042: the 30-minute windows | (a) **original windows**: `timeWindows` items get an optional `date` (original Pacific date) and may sit on a quest. Inside = the Shop week's date of the real weekday (`weekDateAt`) is `date` and the PT minute is inside. 241 windows, exact. The card's «Ends in» is the end of the current window | (a) +2 quests on original windows. Cost: about 40 lines (event-time-windows.js `date`, event-calendar `openQuests` per-quest windows, routes-events endTime) + tests. (b) whole original day, no code (finding 7, the Surprise-event fallback), label «open all day (originally 30-minute windows)», not original. (c) hold until Part G |
| R-E6 | EV-0042: build the record in Part E or wait for Part G (2016-04..10 rules) | **Part E.** Every name resolves without a period rule: one base row each, Darkball by the page's \|m mark = row 59 (attribute 3), targets 10059 / 10161. Generated maps by the Part 10b method (gen_areas, label wikiRoom), materials (patch 15: whiteflowerdew 4 -> 2 spots, nectar 3 -> 2; curativebulb 7 -> 4, springwater 4 -> 2), the {{chance}} Huge Shenaneggan as a chance group (p 1/2, «can appear» source = khuxwiki chance row), raid summon Behemoth 2010 -> label `raidSummonLater` (10c precedent) | +2 quests. Cost: a one-off driver (2 quests). Part G must reuse these rows (asserted in its driver) |
| R-E7 | EV-0042: «Huge Shenaneggan ... Drops 5 Mowgli & Baloo / King Louie medals» (khuxwiki only; the notice names the medals but no drop) | Serve the drop: the 5★ event medal x5 at 100 % on the chance squad (`genDrops.byName`). New label `wikiDrop` «drop from the khuxwiki page». No other drops (10b rule) | The event's medal farm works as described. Cost: 1 label phrase. Alternative: no drop (medals only from the objective 5★ x1) |
| R-E8 | 209002 + the Chasm months | Add row 209002 to EV-1300, and set `cumulativeRows` on EV-1300 with a refined calendar rule: a row is dropped only when its served quests are a **subset** of a later row listed the same week. Today the rule is `mine.slice(-1)`, which would hide Round 1's 8 quests in the week of 2019-09-02 (209001 ends Wed 09-04, 209002 starts Thu 09-05) | September 2019 gets its card; every Chasm month 10/2019..10/2020 lists all Round 2 quests to date, as the donor rows. EV-0728 behaviour unchanged (test). Cost: about 10 lines + tests |
| R-E9 | 200817 Swiftstrike Time Trial: card fix, and its rank rewards | Card: append row 200817 to EV-0931 (finding 6). Rank rewards (titles + Jewels by **clear time**; final borders in notice 58019, also 46979 for #2): **a separate issue** for the five Swiftstriker runs (EV-0568, 0615, 0918, 0931 / 0933, 1109). It needs a time-ranking mechanic (best clear time per player, thresholds in time, Present Box at the end), the analog of the user's «rank rewards -> score thresholds» rule | Card now: the quest moves from 09-03..19 to its original 09-23..30. Cost: none. Time ranking: new issue (about M); not served by any run today |

### Task E0: rulings (stop)
- Ask R-E1..R-E9 with this table. Write the answers into the plan («Part E rulings») and the ledger.

### Task E1: HSC builder and calibration (private)
- **Step 1 (drift0).** Run the unchanged `build_hsc.py` into a scratch copy (`KHUX_HSC_OUT`, WORK / REVIEW moved as in
  `hsc_scratch\build_hsc_e.py`). Keep the output as `drift0.json`.
- **Step 2.** Back up `build_hsc.py` (`.bak_i344e`). Make three changes:
  - extend `DAMAGE_CONTESTS` with DC-WW-4 / DC-WW-5;
  - add a `SIBLINGS` map {HSC-WW-61: (EV-1182b, census EV-1182, stage 300690)}: the record takes the census dates / notice, censusId
    EV-1182b, `splitFrom`, name «High Score Event», and no `damageContest`;
  - per-run `donorStage.how`: «2019+: donor evStage row of eventCategory 4 with rankingId N».
  Also extend `gen_reward_map.py` to the DC rows (12 title texts).
- **Step 3.** Rerun into scratch. Expected: `drift0` records byte-equal, plus EV-0889 / EV-0980 / EV-1182b, 0 held among them. Private
  test `test_build_hsc.py` passes, plus a new case: a SIBLINGS row builds under its sibling id.
- **Step 4 (R-E4).** Edit `calibrate.py` (backup): the `damageContest` 2019 ceiling rule, DC evidence excluded from the era patterns,
  and the 13 DC lines in `scores.tsv` (sources: research damage_contest 2.6 / 2.7). Private test `test_calibrate.py` gets two cases:
  - a DC record's thresholds are not mid-corrected;
  - the 70 HSC tables are equal with and without the DC lines.
  Run into scratch. Expected: 70 tables byte-equal to live; EV-0889 / EV-0980 / EV-1182b tables written to `THRESHOLDS_e.md`.
  **Stop: the user approves the three tables.**

### Task E2: HSC records and run rows (private)
- `tmp\events\i344\add_i344e_hsc.py`: appends the three calibrated records from the scratch output to `records/hsc.json`. It is
  idempotent: «already present, equal» else stop. It keeps the file layout and asserts:
  - no stage id already served in events.json (300570 / 300620 / 300690);
  - rows 254 / 259 / 266 are held by no other record (EV-1182's `rowsMoved` names 266 -> Part E).
  Run order: scratch twice (added x3, then equal x3), then live.
- `add_i344e_rows.py`: 7 donor run rows (the 5 Aug. + 2 Dec. ids above) into the private event enemy file, `model: served`, with the
  donor `score` curve (asserted non-zero: the HSC battle score needs it). Scratch twice, then live; backup
  `event_enemies.before_e2.json`.

### Task E3: Pop Quiz boards (private, then user approval)
- **Step 1.** Footage search: «KHIII Pop Quiz» April 2020 on YouTube / reddit. Original boards found -> crops in
  `tmp\events\quiz\originals\`, source footage_redraw.
- **Step 2.** Add `quiz_texts.json` entries 742340..742349: question, choices with dir, answer, `answerCheck` «khuxwiki walkthrough
  agrees with the WW master stageBinId», `mapKey`, `events: [EV-1091]`, images (Q5 / Q8 files, Q6 medal 301838).
- **Step 3.** `make_final_boards.py` for the 10 boards (style of the approved 3rd Anniversary boards). Review sheet in
  `tmp\events\quiz\review\`. **Stop: user approval.**
- **Step 4.** `boards_final\manifest.json` + `make_quiz_dramas.py --assign` (plan `recon/tools/quiz_dramas.json`, append-only: dramas
  1906179..1906188, pictures 39479..39488). `event_config.json` `quizDramas` keys `EV-1091/+100` .. `EV-1091/+109` (anchor 742240).
  The key list is in E5.

### Task E4: records driver `build_i344e.py` + `i344e_table.py` (private, the Part C / D pattern)
- **EV-1091 (append).** Row 201221 (from built_all EV-1089 `evStage`) and the 10 quests 742340..49:
  - `quiz: true`, level 5;
  - the 6 incomplete-map quests take `map` / `enemies` / `targets` / `drops` from EV-0763's quest on the same key (finding 1);
  - drama `inResources` / `jpCopies` = {} (as Part A);
  - wwCheck `agree` with the answer check (finding 2).
  Assert: the Part A quest 742240 is unchanged, and the record's census id is still EV-1091 (one record).
- **EV-1300 (append).** Row 209002 (donor evStage as the record's other rows, `detailNoticeId` 56947). Quest 355200: `window[0]`
  2019-09-05 07:00, `alsoInRows` + 209003. Record flag `cumulativeRows: true` (R-E8).
- **EV-0931 (append).** Row 200817 (`detailNoticeId` 58019). Assert 741230 is in its stage list and in no other row.
- **EV-0042 (new record, `i344e_2016_20.json`).**
  - Census name, dates and notice 20317. `evStage` = the 241 1.x rows (source «thethiny 1.x master», eventCategory 2).
  - Quests 65510 / 65520 from the 1.x stage rows: objectives, rewards 22225 / 22215 / 90036 / 30 Jewels, AP 5, BGM, raidBoss 2010
    -> `raidSummonLater`. Level 30 from the page.
  - `map.source 'generate'` with genAreas from the page (gen_areas.py `page_areas`): the rows of R-E6, materials, the chance group, and
    `genDrops` (R-E7).
  - R-E5 (a): quest-level `timeWindows` [{date, from, to, effect: 'open'}] from the 241 rows (PT); (b): none.
- **Asserts (all).** The kept stage ids equal the table's. No new stage id is already served. Every enemy id is in the master or the
  private file, with a drawn model. Run: scratch twice (added / equal), then live; backup `tmp\i344\parte\backup_e4`. Board sets
  unchanged.

### Task E5: repo code (TDD; only what the rulings add)
- **`quiz_flag_on_celeb_record`** (test-make-events.js, R-E1).
  - A CELEB record with a quest `quiz: true` and a before drama, without a quizDramas key -> `quizTextMissing`.
  - With the key -> served, label quizBoard.
  - A second quest of it on an EV-0763-like QUIZ record's answer map with equal drops -> served (quizShare); with other drops ->
    mapKeyUsed.
  RED, then the make-events change, then GREEN.
- **`time_window_date`** (test-event-calendar.js / a new test-event-time-windows.js, R-E5 (a)).
  - `check` accepts `date: 'YYYY-MM-DD'` and refuses a malformed one.
  - A quest with [{date 2016-08-22, 00:00-00:29}] is listed at 00:15 PT on the real weekday that maps to 2016-08-22, and not at 00:31.
  - It is not listed on the same weekday of another week.
  - Two quests of one entry open on their own windows.
  - routes-events: a listed quest's card `endTime` is the window end.
- **`cumulative_rows_subset`** (test-event-calendar.js, R-E8).
  - Week with 209001 (8 quests, ends Wed) and 209002 (355200): both cards listed.
  - Week with 209003 and 209004 (cumulative): only 209004.
  - EV-0728 fixtures unchanged.
- **Labels** (event_config.json `labelPhrases` / `reconstructedWhy`): `wikiDrop` (R-E7), the date-window phrase (R-E5 (a)) or
  «open all day» (R-E5 (b)). Test `label_phrases_part_e`: RED with the phrases unknown -> labelUnknown, GREEN after.
- **`i344_part_e`.**
  - An HSC sibling `EV-1182b` (splitFrom EV-1182) is built as HSC beside a CELEB `EV-1182` with no «given twice» error.
  - An appended row on a record moves a served quest to its own card (the 200817 case).
  - The `damageContest` 2019 record gets eventCategory 4 and its own ranking rows.
- **Config.** `quizDramas` + 10 keys and one sentence in `quizDramasNote`. `serve.censusIds` needs nothing: HSC and EQ are served by
  type, and EV-1091 / EV-1300 / EV-0931 are already selected. `censusIdsNote`: one sentence for Part E.
- Full suite (`node server/test-make-events.js`, then every test file). Commit after the lead's review.

### Task E6: rerun recipe
- Order after `build_challenge.py`: add_ev1266, add_i343_records, add_i344a_records, build_i344b, build_i344c, build_i344d,
  **build_i344e** (appends to EV-1091 / EV-1300 / EV-0931, writes i344e_2016_20.json), then patch_surprise, patch_seasonal.
- After `build_hsc.py` + `calibrate.py`: the E1 changes keep the three records in a full rebuild. The live file still needs the later
  patches, so the safe path stays `add_i344e_hsc.py`.
- `patch_seasonal.py`: expected 0 changes (2016-08 / 2019 / 2020-04 / 2020-06 windows; check).

### Task E7: regen, dramas, maps, resources (Part 10b order)
- **Step 1.** Dry regen on copies (scratch records + scratch enemy file), with `KHUX_EVENT_DRAMAS` listing the new dramas. Expected:
  - +15 quests served (10 + 2 + 1 + 2); 741230 moved to the new 200817 card;
  - +evStage rows for 201221, 254, 259, 266, 209002, 200817, and the EV-0042 day groups;
  - +3 rankings with their rankingReward / evScoreReward / evMedalList rows;
  - +7 enemy rows;
  - outside Part E 0 entries changed, except EV-1300's card lists (cumulative) and EV-0931's two cards (741230 moved): diff them.
- **Step 2.** Live: `make_event_bgm.py` (+15 stages), `import_event_stages.py --stage-dir D:/Progetto_Restauro_KH_UX/stage_gen/files/stage`
  (300570 / 300620 / 300690 and the quiz keys already imported: report), `make_event_banners.py --fetch --ids <new evStage ids>`.
- **Step 3.** `build-resources.ps1 -Append`. It runs `make_quiz_dramas.py` (the new SEQ dramas + NPC boards) and `gen_story_maps.py`
  for the two EV-0042 maps (validate_maps 0 errors). Then regen 2 for the generated quests. New master revision in cycle / relogin /
  run-server / update-resources. Suite.

### Task E8: bench (serial, the user's bench rules; SKIP on every dialogue except the quiz board)
- Kept EV-1091 Pop Quiz 1/10: the board shows; the answer path ← leads to the target; Gift Shadow; clear. Then 2/10 on the shared
  map 740260.
- Kept EV-0980 Dec. 2019 contest: score panel, bonus medals, Queen Bee Ω drawn; Rankings «Current / Goal» bar with the approved
  thresholds.
- HSC #61 (EV-1182b): the card next to the Bianca & Bernard card; the Tricholoma room.
- EV-0042: relogin with `-RealNow` inside a window -> listed; outside -> not listed (R-E5 (a)); generated map; Huge Shenaneggan when
  it appears.
- A Story week of September 2019: the Chasm card 209002 (#1 of Round 2); in November 2019, #1-#3 on one card. EV-0931: the Time Trial
  on its own card 09-23..30.
- Then HANDOFF, ISSUES (I-344 progress line + the new Swiftstriker time-ranking issue), commit + push.

### Notices and docs
- **Notices.**
  - Events notice: the new labels (`wikiDrop`, the date-window phrase or «open all day», `raidSummonLater` already there, wikiRoom,
    materialSpots, chanceSpawns).
  - «High Score Challenges» line (`eventHscLines`): +2 Damage Contests and +1 HSC, thresholds «rebuilt from the original
    leaderboard borders».
  - The quiz boards declared as rebuilt (quizBoard) or redrawn from footage.
- **docs/notes/events.md.** New section «Unserved WW events, Part E: special mechanics (I-344)»: the findings table, the rulings, the
  rerun order, the counts.
- **README.** Phase D row only if I-344 closes.

### Risks / uncertain
- **Quiz pictures (Q5 / Q8).** The KHIII images come from khuxwiki file pages (private use, not in the repo). If the footage search
  finds the 2020 boards, those win.
- **DC ceiling.** The client computes the battle score. The ceiling is reproduced only if the run rows carry the donor `score` curves
  (E2 asserts it). Bench: a high run must not exceed the original ceiling by much (a check, not a rule).
- **R-E5 (a) and the client card.** The client lists the card until its endTime (window end). Starting the quest after the window
  closes is not refused today, for Classic Donald either. Keep the same behaviour (no stage-start guard); note it.
- **EV-0042 enemy rows** are frozen here. Part G must reuse them (its driver asserts equality) so 2016 stays consistent.
- **EV-1300 cumulative lists** change what 13 served Chasm cards show (more quests per card, original). Diff in E7 step 1.

### Part E rulings (user, 29-11-2026)

R-E1..R-E9 accepted as recommended: quest-level `quiz` flag (R-E1); question boards from footage first, else rebuilt from the
khuxwiki text, the user approves the 10 boards (R-E2); sibling id EV-1182b type HSC (R-E3); own ceiling rule for the 2019 Damage
Contests, their evidence kept out of the HSC era patterns, the user approves the three tables (R-E4); exact per-date windows (R-E5);
EV-0042 built in Part E (R-E6); the Huge Shenaneggan drop from the khuxwiki page with a `wikiDrop` label (R-E7); EV-1300 cumulative
rows with the subset rule (R-E8); 200817 card fix only, time-based rank rewards to a separate issue (R-E9).

---

## Part F: Hades Cups, Moon Gem Cups, Proud Leviathan, Daily Draw Tickets (29-11-2026)

**Scope.** The census-excluded quest events of ruling 2 left after Parts A-E:
- the six unserved WW Hades Cup runs (2018-09, 2018-10 + Paradox Cup, 2019-04, 2019-07 + Paradox Cup, 2020-04, 2020-09: 96
  quests, 7 donor rows);
- the Moon Gem Cups of June / October 2018 (6);
- Proud Event VS Leviathan (10);
- the Daily Draw Ticket Event of May 2020 (1).

Darkgnaw waits for PvP. 2019-07 has no JP map: it uses the Part D generator from the khuxwiki pages. All the other runs have
exact JP maps.

### Part F rulings (user, 29-11-2026)

The user approved R-F1..R-F6 and R-F20..R-F26 and asked to verify and research the held quests again («approvo, ma quelle bloccate
verificale e ricerca»).

**Census ids.**

| Run | Census id |
|---|---|
| Hades 2018-09 | EV-1536 |
| Hades 2018-10 | EV-1537 |
| Hades 2019-04 | EV-1538 |
| Hades 2019-07 | EV-1539 |
| Hades 2020-04 | sibling EV-1091b |
| Hades 2020-09 | sibling EV-1268b |
| Moon Gem June 2018 | EV-1533 |
| Moon Gem Oct. 2018 | EV-1534 (feeder of board set 2018-10) |
| Daily Draw Ticket May 2020 | EV-1535 (one-time, as EV-0737) |
| Proud Leviathan | sibling EV-1532b (row 201583) |

**Other rulings.**
- Cards follow the donor rows.
- The 2018 maps are served as is.
- Rows 200615 / 200616 are dropped as test rows (reasonText).
- The records go to a new private file `i344f_2018_20.json`.
- The 6 Moon Gem khuxwiki pages are pinned.

### Verification of the held quests

**Sources.**
- **Web:** khuxwiki has only enemy lists and attack counters, one revision per page. Nothing in the JP wikis, Reddit or Wayback.
  The game shows no HP numbers.
- **Local finding: WW reran cup rounds by reusing earlier cup rows and retuning the curve knot in place to the new level.**
  - 2020-09 R8 (Lv 1800) is July 2019 R9's pair, 1907011549 + 1907010029, with knot 1800 (July: 1700).
  - 2020-09 R5 (Lv 900) is April 2019 R2's pair, 1904010011 + 1904110005, with knot 900 (April: 200).
  - 2019-09 R10 reuses 1904011527 alone, with knot 2000 (April: 2500).
- **So the donor master holds the last tuning of a reused row.** The served EV-0931 and 2020-04 already show it. Those rows are
  served as the master has them (no label).

**Held-quest results.**

| Quest | Result |
|---|---|
| 740701, July 2019 R2 | Pair 1907110011 + 1907010005 confirmed. khuxwiki gives the same composition as April R2. Only this pair is cup-family: validGrowth 3, knot 200, cup score [1,1,1,5000,500,5000], the April flavor / suppress values. The other pair is a «squad» row (battlePattern 1, 9,999,999,999 caps). |
| 740711, July 2019 R12 | **Barrier Master 1907211534**. It is the only July-family cup Barrier Master. 2020-09 R11 reused it at Lv 3000, knot retuned to 3000, as July R9's pair was reused. The four «unused» rows 1907011534 / 1111534 / 1311534 / 1411534 are validGrowth 6, not cup rows. Label: reused row. |
| 740249, April 2019 R10 | **Served 29-11 (HP from footage).** Fluttering x2 1904111521 is in no source. The first footage check (bars) failed; calibrated on known enemies of the same video (the number below each bar = HP / 20000: Eliminator 5e9, Volcanic/Blizzard Lord 12e9), Round 10 gives Fluttering 1e9 and the April target 1.2e9 at Lv 2500. User rulings: ATK/DEF = target at Lv 2500; target at its April value (row 1904211527, mapEnemySwaps). Label hpCupFootage. |

**Part F serves 109 of 110.**

## Part G: 2016-04..10 and the wiki-only rows (research 30-11-2026; rulings R-G1..R-G9 approved as recommended by the user 30-11)

**Scope.** Ruling 1 (last part). Private research: `D:\Progetto_Restauro_KH_UX\tmp\i344\partg\PARTG_RESEARCH.md` (scripts and
outputs in the same folder). Part G would add **194 quests** (4,958 -> 5,152): 58 exact, 30 for EV-0178 (1st Anniversary), 106 on
generated maps (64 of 2016-06..10-03 with the HSC #2 quest, 42 of October 2016).

### Findings that settle items without a new ruling

- **October 2016 is a data hole, not wiki-only:** the donor stage table holds the rows of the seven October events (stages
  500800..501360), with no evStage row and no map (the Part 10a case). By notice text and series dates the quests belong to
  EV-0058 (4), 0059 (3), 0060 (7), 0066 (4), 0068 (16), 0071 (1), 0072 (7): 42 quests.
- **EV-0178 has its JP maps:** 66510..66800 are the 30 «Colossal Creatures» quests (28 exact on enemies, target and level). No
  stage row exists anywhere: AP, objectives and rewards come from khuxwiki (`wikiQuest`, supported and tested, not yet used).
- **EV-0051:** its 8 rounds with no map are twins of rounds of another Trial at the same level (63830 / 63850 / 63860): the
  Part 10a rule, 20 of 20 on original maps.
- **The 2016 Event Coin boards are complete in the donor data:** 13 boards (EV-0002, 0047, 0053, 0059, 0066), unmapped in
  `board_sets.json`.
- **BOARD rows with khuxwiki quests add nothing:** EV-0126 = EV-0131, 0962 = 0966, 0839/0840 = 0847, 0707 = 0712, 0096 = 0099,
  0149 = 0153 (all served); EV-0391 is not a WW event (dropped in Part 10a).
- **Drops (ruling 7):** row 200565, the 91000xx rows and EV-1514..1528 have no record, so the Event Catalog does not show them
  today; a reasonText line would be dead config.
- **Ruling 8:** done, I-348 in docs/ISSUES.md.

### Rulings needed from the user (recommendation first)

- **R-G1:** Daily Jewels as four entries EV-0007 / 0020 / 0033 / 0044 (+28 quests, same 7 JP maps), not only 0033 / 0044 (+14).
- **R-G2:** EV-0178 on the JP maps with the khuxwiki values (`wikiQuest`); «within 1 turn» = code 28 (as EV-0042); the 8 «within
  N turns» objectives get a code after a client check, else those quests are held.
- **R-G3:** EV-0178 Pt. 7 (Lv 55 on the map, 50 on the page) and Pt. 26 (18 enemies, 17 on the page): the JP map as is.
- **R-G4:** the Zootopia record (16 quests) under EV-0029 (own notice), not EV-0031.
- **R-G5:** build the 2016 coin boards in Part G (Part 10b script pattern); Bonus Chip / Dale 2310022..25 after an attribution
  check.
- **R-G6:** EV-0030 (HSC #2, no census link today) with `build_hsc.py` and calibrated thresholds, as EV-0026.
- **R-G7:** the drops recorded in docs/notes only, no config line.
- **R-G8:** the 12 raid-summon rows (Lure / Raid Level: Legendary) stay out of Part G and go to the raid census check.
- **R-G9:** batches G1 exact + HSC, G2 EV-0178, G3 the 2016-06..09 generated maps, G4 October + boards; bench after G2 and G4.

**Uncertain:** the WW stage ids and two-part windows of EV-0178; raidBoss 50000000 on four 2016 rows; the enemy version per name
on the generated maps (not measured yet).
