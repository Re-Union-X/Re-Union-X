#!/usr/bin/env node
// Coliseum master rows (Coliseum Part 1 Task 1; plan docs/superpowers/plans/2026-11-25-coliseum-part1.md, spec
// docs/superpowers/specs/2026-11-25-coliseum-design.md, client facts docs/notes/coliseum.md).
// The four WW seasons 2016-04 .. 2016-07 = 1.1.3 colosseumStageId 800, 900, 1000, 1100, every value from the 1.1.3 master
// (KHUX_COLOSSEUM_SRC, default the thethiny 1.1.3 data folder, outside the repo; without it nothing is written):
// - colosseumStage (one per season) and colosseum (its tier rows head..term; the trailing 0-round end-marker row of each
//   season lies outside head..term, the client never reads it, so it is left out);
// - stage: the season's 10 round stages, stageKind 3, world 5, map "Coliseum", stageId YYYYMMNN (cl_stg<stageId>.bin),
//   id 81001+ as in 1.1.3;
// - enemy: 1.1.3 Coliseum variants (ids 20000-29999) missing from our master only (today none: the 111 rows are there), and
//   (Part 2 Task 3, enemyRows) every id the served stages use missing from our master (Part 3 Task 3: also the month ids
//   161020xxx / 120097, from the raw ReLux table, month copies and the variant rule; see enemyRows);
// - ranking (category 4, ids 4009-4012) + rankingReward (its brackets, ids = the ranking's startRank..endRank): the client's
//   «Rewards» button crashes for a season whose rankingId has no rankingReward rows;
// - sphere / sphereArray / sphereMasu: the Coliseum boards (type 3) of the season (SEASON_BOARDS; 1.1.3 rows, from 2016-11 the
//   ReLux board extract), arryId and masuId renumbered to the sphereBoardId (the 3200001+/4200001+ ids fall in the Raid Boards'
//   range 3000000-3999999);
// - evStage 6000: the Coliseum Catalog banner of the Events tab (Task 6, CATALOG_EV), not a 1.1.3 row.
// Every array is cut to its valid* count, the rest zeroed (the 1.1.3 array tails hold decoder garbage), and padded to the
// 4.3.1 schema length (recon/out/master_types_ww431.json). Dates as make-raid.js writes its rows (START / END): the server
// decides which season is live (story clock or kept season), the original month stays in SEASONS.
//
// Score thresholds (the ranking rewards become thresholds on the original metric, the last round cleared as a global round
// number = rounds of all earlier tiers + round; ranked-rewards.js shape, lowest bracket first). Brackets and rewards: the
// 1.1.3 rankingReward rows of rankings 4009-4012 (2016-04: 4 brackets to rank 300,000; 2016-05: 2 brackets to 10,000,000,
// the same Moogle for everyone ranked, as the wiki says; 2016-06 and 2016-07: 8 brackets to 500,000).
// Cutoffs: no cutoff of these four months is on record. The only WW 2016 border data (private dossier COLISEUM.md,
// «Ranking (item 4)», footage of the WW 2016-08 ranking, same 10-tier structure as 2016-05..07, 110 rounds before the
// endless Tier 10): Top 10 from T10 184/999 (rank 1, global round 294) to T10 147/999 (rank 10, round 257); ranks
// 38,079-38,081 at «Tier 9 10/10» (round 110). Every value below is INTERPOLATED (spec «Left to the builder»): log-linear
// in the rank through (rank 10, round 257) and (rank 38,080, round 110), i.e.
//   round(rank) = 257 - 41.054 x (log10(rank) - 1)   (cutoffRound), at the bracket's last rank, never below 1 round;
// a season with another number of rounds before its endless tier is shifted by the difference (2016-04: 70, so -40); a
// bracket ending at rank 1,000,000 or beyond (2016-05) was open to every ranked player: 1 round (ranked = one round cleared).
//   2016-04 (800, 70 finite rounds):  50,001-300,000 -> 33 | 10,001-50,000 -> 65 | 1,001-10,000 -> 94 | 1-1,000 -> 135
//   2016-05 (900):                     5,000,001-10,000,000 -> 1 | 1-5,000,000 -> 1 (every ranked player, as originally)
//   2016-06 (1000) and 2016-07 (1100): 250,001-500,000 -> 64 | 100,001-250,000 -> 76 | 50,001-100,000 -> 93 |
//     10,001-50,000 -> 105 | 2,501-10,000 -> 134 | 1,001-2,500 -> 159 | 101-1,000 -> 175 | 1-100 -> 216
// (label «interpolated»; to be declared in the Coliseum notice).
//
// Coliseum Part 2 (plan docs/superpowers/plans/2026-11-26-coliseum-part2.md, Task 1): the nine WW seasons 2016-08 .. 2017-04.
// - 2016-08 .. 2016-10 = 1.1.3 rows 1200, 1300, 1400 (source '113'); 2016-11 .. 2017-04 = 1500 .. 2000 from the cleaned ReLux
//   season extract (source 'relux', readRelux; KHUX_COLOSSEUM_RELUX, default DEFAULT_RELUX, outside the repo; without it only the
//   1.1.3 seasons are written). The extract is already cleaned (arrays cut, tier coins /100, rankId «...» -> «»); a type-17
//   tier reward above COIN_MAX (an x100 artefact left in) stops the run; closeDate is START / END as for every season.
// - Tiers (Part 2): head..term cut after the first endless (999-round) tier. Replaced in Part 3 (user 26-11), see below.
//   2016-11 / 2016-12 = eleven tiers (the extra 10-round Tier 10, tier coins 900; Tier 11 999 rounds), 2016-08 .. 2016-10 ten (1.1.3).
// - Stage sets: genStages seasons (2016-08 .. 2016-11: no original WW set; the 1.1.3 sets 20160101/0201/0301 and the extract's
//   20160401 are JP sets WW did not play) serve GEN_STAGE_IDS(month) = 2116MMNN (generated files, Task 2); 2016-12 .. 2017-04
//   serve the extract's JP 4.3.1 sets 20160501 .. 20160901. Stage rows: the 1.1.3 row of the original stage when it exists
//   (1200 .. 1400 keep its id 81041 .. 81070, stageId replaced), else (no 1.1.3 row: 1500 .. 2000) the 1.1.3 row of the
//   STAGE_TEMPLATE season (1400, the last 1.1.3 season) at the same set position, with the next free id (81071+) and name strDummy.
// - Ranking (Task 5): 2016-08 .. 2016-10 = the 1.1.3 rows of rankings 4013-4015 (eight brackets 1-100 .. 250,001-500,000; every
//   bracket equal to the monthly notices 19886, 20641, 21481: test-make-colosseum.js real_part2). ReLux holds no rankingReward rows
//   for 2016-12 .. 2018-03 (its 4019 rows are the donor's invention) and the 1.1.3 row 4016 points to the 4015 rows, so every relux
//   season gets its own ranking row (RANKING_ROW: the constant fields of the 1.1.3 rows 4009-4016, rankingId of its colosseumStage
//   row) and the reward rows of RELUX_RANKING: 2016-11 = notice 22105 (the full table), 2016-12 .. 2017-04 = khuxwiki, except the 2016-12 Helm
//   (notice 23117: top 10,000, the notice wins); the monthly notices give only the featured prizes and the top 2,500 / 10,000 /
//   100,000 edges, all equal to the wiki brackets. Ids
//   REWARD_BASE + (rankingId - 4016) x REWARD_BLOCK so they stay in 30000-39999 (the original 4021 range 40000-40007 does not).
//   Thresholds: 2016-08 = the curve through that month's footage (the recorded August 2016 ranking, 110 finite rounds:
//   64 / 76 / 93 / 105 / 134 / 159 / 175 / 216); 2016-09 / 10 the same structure (110 rounds), so the same values; 2016-11 ..
//   2017-04 the curve shifted to their 120 finite rounds (+10: 74 / 86 / 103 / 115 / 144 / 169 / 185 / 226), label «interpolated».
//   The top brackets lie in the endless tier, as on the August 2016 footage (the Top 10 at Tier 10 147-184/999).
//
// Coliseum Part 3 (plan docs/superpowers/plans/2026-11-26-coliseum-part3.md, Task 1): the eleven WW seasons 2017-05 .. 2018-03 =
// ReLux rows 2100 .. 3100 (rankingId 4022 .. 4032), and every tier row inside head..term for every relux season (user 26-11):
// players reached the 999-round tiers after the first one (Top 1,000 in Tier 16 in 2017-11, private PART3_AUDIT.md §0), so
// 2017-01 .. 2017-03 serve 15 tiers, 2017-04 21, 2017-05 .. 2018-03 22 (AP 0 on every tier, tier coins to Tier 12, from Tier 13
// the medals 6★ Cid / 6★ Moogle / Magic Mirror only, ReLux medal ids = ours: checked by name); the trailing 0-round end-marker
// row stays out; the 1.1.3 seasons 2016-04 .. 2016-10 are unchanged. The 999-round tiers keep arrivalStageCount 999 as served
// (Part 2 ruling); a save past the old last tier keeps its tier / round (the starts of the tiers do not move) and goes on into
// the next tier. Thresholds shift by the rounds before the FIRST 999-round tier (rankedOf), so 2016-11 .. 2017-04 keep theirs.
// Stage sets: 2017-05 the JP set 20161001, 2017-06 .. 12 generated (GEN_STAGE_IDS 2117MMNN), 2018-01 .. 03 the JP sets of the rows.
// A relux season without its RELUX_RANKING entry stops the run (seasonRows), never served without its Rewards rows.
//
// Coliseum Part 3 Task 5: ranking prizes and thresholds of 2017-05 .. 2018-03. ReLux has no reward rows for these months, so
// RELUX_RANKING holds the khuxwiki monthly tables (private PART3_AUDIT.md §6; the monthly notices name the same skill and the same
// top 10,000 / 100,000 edges): eight brackets, the featured skill on 6★ Scrooge x3 / x2 / x1 / x1 to rank 10,000, its id looked up
// BY NAME in our skill.json (the ReLux skill ids are another numbering), the month's avatar parts to rank 100,000 (2017-05 / 06 /
// 07 / 09 / 11), 2017-09 also Defense Boost I Max on 5★ Scrooge to rank 100,000, 2017-12 the Santa Spirit parts (type 33, petParts:
// Hat 402007 to rank 2,500, Beard 411002 to 50,000, Brows 401004 to 100,000; notice 34668 calls them Spirit parts, the wiki
// «avatar»). Thresholds: one era curve ERA17 for the eleven seasons, replaced by a month curve where the month has data (below) (all with the same tiers: 570 rounds, then nine 999-round tiers,
// 9,561 rounds served), fitted on the recorded border ranks of the era (private CUTOFFS_2017.md: 23 season-end points, r/KingdomHearts
// border posts of 2017 and a community member's border-rank posts for 2017-10 / 11 / 12; global round = rounds before the tier + round): least squares
//   log10(round) = a + b x log10(rank),  a = 3.5122, b = -0.1509  (ERA17.a / .b, computed from ERA17.points)
// every fit point within x / ÷ 2.85 of the curve (ERA17.tolerance; worst 2017-11 rank 1,000: 3,222 recorded, 1,147 on the curve).
// The months differ a lot (10,000th: 313 in 2017-05, 2,158 in 2017-11: new medals and Boosters), the curve is the era's middle.
//   100 -> 1,624 | 1,000 -> 1,147 | 2,500 -> 999 | 10,000 -> 811   (label «interpolated» since Part 4: a month on the era curve has no point of its own)
//   50,000 -> 245   (label «interpolated»: log-linear in the rank from 10,000 / 811 to the era's player count 100,000 / 1 round)
//   100,000 / 250,000 / 500,000 -> 1 round   (label «interpolated»: ~100,000 players a month (92,115 / 103,017 / 100,723 at the
//   ends of 2017-10 / 11 / 12), so every ranked player was inside rank ~100,000)
// No value of 2018-01 .. 03 is on record beyond loose statements (CUTOFFS_2017.md context rows, all inside the tolerance).
// Per-month calibration (controller ruling 26-11, ERA17.months): a month with its own season-end points gets its own curve of the
// same form, fitted on its points only: both a and b when they span at least one decade of rank, else the era slope b with its own
// intercept (the mean of its points); the same tail (10,000 -> 1 round at 100,000). Every month point within x / ÷ 1.15 of its
// month curve (ERA17.monthTolerance; worst a 2017-10 point, x 1.11). «fitted» = an edge
// inside the ranks of the month's points, else «interpolated». Guard (re-review 26-11): outside the rank span of the month's own
// points its own fit is not extrapolated; the era slope goes on from the month curve's value at the nearest point's rank (only
// 2017-07 rank 100 changes: 1,527 -> 1,131). Thresholds 100 / 1,000 / 2,500 / 10,000 / 50,000 (then 1, 1, 1):
//   2017-05 own fit (ranks 99 .. 10,200; 6e01rg, 6f291y; a 3.3200 b -0.2059): 810 / 504 / 417 / 314 / 95
//   2017-06 era slope, own intercept (ranks 459, 1,000; 6o1ra2):                893 / 631 / 550 / 446 / 135
//   2017-07 own fit (ranks 991 .. 10,000; 6qhit7; a 3.7471 b -0.2817):         1,131 / 798 / 617 / 417 / 126 (100: guard)
//   2017-09 era slope, own intercept (rank 100; 73i23q):                         1,578 / 1,115 / 971 / 788 / 238
//   2017-10 own fit (ranks 100 .. 10,000; 7aafnf; a 3.6808 b -0.1986):         1,921 / 1,216 / 1,014 / 770 / 232
//   2017-11 own fit (ranks 100 .. 10,000; 7gtzkx; a 3.9387 b -0.1495):         4,363 / 3,092 / 2,696 / 2,192 / 661
//   2017-12 own fit (ranks 100 .. 10,000; 7p6gif; a 3.7343 b -0.1388):         2,863 / 2,079 / 1,831 / 1,511 / 456
//   2017-08, 2018-01, 2018-02, 2018-03: no season-end point, the era curve above (1,624 / 1,147 / 999 / 811 / 245).
// Note 2017-05: its 10,000 point (313) was taken two days before the end, a lower bound.
//
// Coliseum Part 3b (plan docs/superpowers/plans/2026-11-26-coliseum-part-2018.md, Task 1): the thirteen WW seasons 2018-04 .. 2019-04 =
// ReLux rows 3200 .. 4400 (rankingId 4033 .. 4045), the lump-sum era: finite T1-T15 = 1,570 rounds, then 999-round tiers (22 tiers in
// 2018-04 / 05, 23 from 2018-06); the 0-round end marker inside head..term (2018-08 .. 2019-04) is never served. Tier coins are the
// rows' own lump sums (2018-04 9,000, then 8,100); per-round coins to 2018-11, none from 2018-12 (validStageReward 0, stageReward*
// zeroed by tierRow). The ReLux medal ids of the tier rewards 90135 / 90136 are Magic Broom 300948 / Fantasia Mickey B 300913
// (RELUX_MEDAL); with the medal master known (src.masterMedalIds) any other id missing from it stops the build. T15 = Moon Gem
// (reward type 5, id 52).
//
// Coliseum Part 3b Task 5: ranking prizes and thresholds of 2018-04 .. 2019-04 (every one of the 37 seasons is in the default build now).
// Prizes: khuxwiki monthly tables (private PART3_AUDIT.md §6, PART4_AUDIT.md §5; ReLux = khuxwiki for these months, only its item types and
// counts read, every skill id looked up BY NAME in skill.json, none taken from ReLux). Each RELUX_RANKING entry now carries its own edges
// (`edges`; BRACKETS8 for 2016-06 .. 2018-11 and 2019-01 / 02, so the Part 2-3 rows are byte-identical, BRACKETS9 for 2018-12, BRACKETS12
// for 2019-03 / 04). 2018-04 .. 11: the eight brackets, the month's skill on 6★ Scrooge x3 / x2 / x1 / x1 to rank 10,000, no avatar part:
// 04 ATK Boost VI & Lux+, 05 Defense Boost V, 06 ATK B VI Max & Lux+, 07 ATK B VII Max & GA 2, 08 ATK B VII Max & Lux+, 09 Attack Boost
// VIII, 10 ATK B VIII & Lux+, 11 ATK B VIII Max & GA 2. 2018-12 (ATK B VIII Max & Lux+): nine brackets, P / S / M Gems (type 5, materials
// 48 / 49 / 50) 50 / 45 / 40 / 35 / 20 to rank 15,000, the values after the 27-12-2018 increase (notice 47137; khuxwiki and ReLux equal).
// 2019-01 Attack Boost IX / 2019-02 ATK B IX & Lux+: eight brackets, Dual Meow Wow [SAB LV 9 / 8 / 7] (ours 301684 / 301683 / 301682)
// x15 / 25 / 35 on top, then 10 / 20 / 30, 5 / 15 / 25, 15 / 20 (rank 10,000). 2019-03 ATK B IX Max & GA 2 / 2019-04 ATK B IX Max & Lux+: the
// twelve brackets, Dual Meow Wow x15 / 25 / 30 on top; the featured skill x3 and the previous month's skill of the same line x1 on top, a
// ladder of the earlier months (VIII, VII, VI, V, IV) below. khuxwiki lists only the top bracket; the other eleven are the ReLux rows
// (both sources agree where both exist; ladder: ReLux skill names ATK B VIII .. IV Max & GA 2 / Lux+, matched by name).
// Thresholds: ERA18 (same interface as ERA17), fitted on the recorded border ranks of the era (private CUTOFFS_2018.md, 34 scattered
// rows: the 2017 border-rank posters stopped after 2017-12 and nobody took over). Global round = enemy level = 1,570 + the round of the
// 999-round tier. Controller ruling: only season-end / late-month points calibrate; the six used (ERA18_POINTS, r/KingdomHearts border
// posts): 2018-04 rank 4,068 at 1,840 (T16 R~270, told after the month); 2018-06 rank 10,000 at
// 2,120 (T16 5xx, season-end upper bound, midpoint) and 2,070 (T16 midway, 06-28), rank 1,395 at 3,396 (T17 R827, reset day), rank ~230
// at 4,567 (about to start T19, 06-28); 2019-04 rank ~100 at 4,575 (T19 R5 .. 12, 04-25). Listed, NOT fitted (mid-month, day-1..10 or
// context rows, mostly one-sided): 2018-04 ranks 100 / ~385 / ~2,100 / ~2,000 (days 2-10, lower bounds: a player climbs on, the
// fitted month curve lies above them), 2018-05 ~7,000 on day 3 and T16 R670, 2018-06 the 06-16 / 06-26 / 06-25 posts and the reset jump
// (8,700 -> 15,000), 2018-07 rank ~150 on day 1 and the stuck-round posts, 2018-10 .. 2019-03 rank-only or round-only posts (rank 1,749 /
// ~10,000 / 800 / ~2,700 / 714, rounds 2,560 .. 3,920), 2019-04 rank 102 (T19 R5, day 10) and 972 (day 10), the stuck-round posts.
// So 2018-07 .. 2019-03 have no calibrating point of their own: the era curve gives them (the real 2018-07 retune lowered the rounds
// reached by the top 150 .. 1,000 to T17-T18, ~2,600-3,300, which this curve reproduces at rank 1,000-2,500: 3,138 / 2,616).
// Method as Part 3: least squares log10(round) = a + b x log10(rank), a = 4.0928, b = -0.1987 (ERA18.a / .b), every fit point within
// x / ÷ 1.30 of it (ERA18.tolerance; worst 2018-04 rank 4,068: 1,840 recorded, 2,374 on the era curve); a per-month curve of the same
// form where the month has calibrating points (ERA18.months): 2018-06 own fit (ranks 230 .. 10,000; a 4.1698, b -0.2107; every point within
// x / ÷ 1.06, ERA18.monthTolerance 1.15), 2018-04 and 2019-04 one point each, so the era slope with their own intercept (exactly through
// the point); outside a month's own rank span the era slope goes on from the nearest point (the guard: 2018-06 rank 100). Beyond rank
// 10,000 log-linear to 1 round at rank 100,000 (every ranked player inside); the 9 / 12-bracket seasons read the same curve at their own
// edges. Thresholds 100 / 1,000 / 2,500 / 10,000 / 50,000 (then 1, 1, 1; label «fitted» inside a month's rank span, else «interpolated»):
//   2018-04 own intercept (rank 4,068):    3,843 / 2,432 / 2,027 / 1,539 / 464
//   2018-06 own fit (ranks 230 .. 10,000):         5,546 / 3,448 / 2,843 / 2,123 / 640
//   2019-04 own intercept (rank 100; bhctoi):      4,575 / 2,895 / 2,413 / 1,832 / 552
//   2018-05, 2018-07 .. 2019-03: the era curve:    4,959 / 3,138 / 2,616 / 1,986 / 599 (2018-12 edge 7,000: 2,132; 15,000: 1,636;
//                                                  2019-03 / 04 edges 17,500 / 25,000 / 45,000: 1,504 / 1,196 / 689)
// The values at rank 100 are lower bounds read off 4,500 .. 5,500 (T19 starts at 4,567): the top is open-ended, and the top brackets lie in
// the endless tiers as in the earlier eras. Private sources are named by their public evidence only.
//
// Coliseum Part 4 (plan docs/superpowers/plans/2026-11-27-coliseum-part4.md, Task 1): the 26 revamp seasons 2019-05 .. 2021-06 = ReLux rows
// 4500 .. 7000 (rankingId 4046 .. 4071). Tiers: T1-T18 are served (T1 200 rounds, T2-T7 400, T8 300, T9 200, T10-T18 100 = 4,000 rounds in
// all); the ReLux T19 (1,000 rounds, AP 99) is a designer wall and is NOT served (user 27-11; the rule: from REVAMP_FIRST a tier row with
// ap > 0 is cut), so the last tier is FINITE and the season ends after round 4,000 (colosseum-rules.js total). AP 0 everywhere, per-round
// coins from Tier 5 (10) and Tier 8 (30), tier coins 100 / 300 / 500 / 700, the T10 reward a title (type 7, id 17079 + the months since
// 2019-05, title.json «<Month YYYY> Victor»). From 2020-01 a season has 9 stages (validStage 9). 2019-07 is a generated stage set (GEN_STAGE_IDS
// 21190701 .. 10 from the khuxwiki lineup; its 13 enemies are raw ReLux 6xxxx rows). A season with `pending` is skipped whole by seasonRows
// and listed in out.pending (no season carries it any more).
// Part 4 Task 6: every revamp season has its RELUX_RANKING entry, the default build serves all 63 seasons (a relux season without its entry
// stops the run, seasonRows). Ranking prizes (private PART4_AUDIT.md §5; khuxwiki = the ReLux rows = the notices where both exist; only the
// item types and counts read from ReLux, every skill and medal BY NAME in our skill.json / medal.json, none taken by its ReLux id):
// - 2019-05 .. 09: BRACKETS12 (to rank 100,000); 2019-10 .. 2020-10: BRACKETS12RX, the ReLux edges (user 27-11, Q7: the first eight of
//   BRACKETS12, then 10,001-15,000 / 15,001-20,000 / 20,001-35,000 / 35,001-80,000; khuxwiki keeps the 2019-09 edges). Dual Meow Wow SAB 9 / 8 / 7
//   on top, the featured skill on 6★ Scrooge (x3 / x2 / x1 in 2019-05 / 06, x4 / x3 / x2 from 2019-07) and the five earlier rungs of its line
//   below (twelve(); from 2019-08 Dual Meow Wow 9 x5 / x3 in brackets 5 / 6).
// - 2020-11 .. 2021-04: BRACKETS16 (sixteen(); notice «Ranking Rewards Renewal»): Rainbow Gem (odd months) / Brilliant Gem (even) to rank 500,
//   P / S / M Gems 30 .. 1 to rank 6,500, Sun Gem to 750, Moon Gem to 1,000 (materials 47 .. 53, reward type 5), the skills, SP Chip & Dale
//   (90346) to rank 3,000, 6★ Chip / Dale to 10,000, Avatar Coins (reward type 14, «ac:<n>») 100 .. 10 to rank 80,000.
// - 2021-05 / 06: BRACKETS2, Moogle 3★ (90013) to rank 40,000, Moogle 1★ (90011) to 80,000.
// Featured skills: 05 Attack Boost X, 06 ATK B X Max & Lux+, 07 ATK B X Max & GA 2, 08 Attack Boost XI, 09 Attack Boost XI Max, 10 / 11 / 12
// ATK B XI Max & GA 2 / 1 / 0, 2020-01 Attack Boost XII Max, 02 .. 04 ATK B XII Max & GA 2 / 1 / 0, 05 ATK Boost XIII Max, 06 .. 08 ATK B XIII
// Max & GA 2 / 1 / 0, 09 ATK Boost XIV Max, 10 .. 12 ATK B XIV Max & GA 2 / 1 / 0, 2021-01 Attack Boost XV Max, 02 ATK B XV Max & GA 2, 03 ATK B
// XI Max & Lux++, 04 Attack Boost XV Max. «ATK B XV Max & GA 2» is not in the wiki list our skill table is built from: make-skill-table.js adds
// it as a ladder row (skillLadderRow, id 1271: the donated row has the layout of «ATK B XIV Max & GA 2» with the next ladder value, attackUp
// 40000), so the 2021-02 prizes need a master built after it.
// Thresholds (Part 4 Task 6, private CUTOFFS_2019.md, controller rulings 27-11). Global round = enemy level = the rounds before the tier + the
// round (T11 R1 = 3,201). After the revamp nearly every serious player walls inside Tier 11: rank 300 .. 1,885 span only T11 R74 .. R45 at the
// end of 2019-12, so the log-log form of ERA17 / 18 degenerates (slope ~ -0.005); the revamp eras use the semi-log form round = a + b x
// log10(rank) (makeEra form 'semilog'; ERA17 / ERA18 keep the log-log form, their scores byte-identical). Only season-end / late points
// calibrate (r/KHUx; the early-month rows of the research are checks: lower bounds for the end of the month). Labels: «fitted» only inside a
// month's own point span, every era-curve or assumed value «interpolated» (Part 3b final review #11, also re-pinned for ERA17 / ERA18).
// - ERA19 = 2019-05 .. 2020-04. The era curve = the 2019-12 own fit on its four season-end points (ei0c5c: rank <300 at T11 R74 = 3,274
//   (fcmvg24), ~500 at R72 = 3,272 (fcmsnlh), ~1,000 at R54 = 3,254 (fcnu3h5), 1,885 at R45 = 3,245 (fcnbxa9)): a 3,374.1, b -39.4, every
//   point within 5 rounds (monthTolerance x / ÷ 1.01). 2019-07 (late: rank ~1,700 at T11 R1 = 3,201, cinl15/evch8n1): the era slope with its
//   own intercept (a 3,328.4; the era curve misses it by x 1.014, tolerance 1.02). Every other month the era curve. No threshold of a rank
//   <= 1,000 below 3,201 (everyone in the top 1,000 cleared into Tier 11 in every 2019 month with data). Values 100 / 1,000 / 2,000:
//   3,295 / 3,256 / 3,244 (2019-07: 3,250 / 3,210 / 3,198).
// - ERA20 = 2020-05 .. 2021-06 (thin: one late point). Slope -106 / decade (2020-11 rank 100 ~ 3,650, a day-2 forecast jm7pp4/gavody1, and
//   2020-12 rank ~2,600 at level ~3,500, kmnckz, late), the era curve through the 2020-12 point (a 3,862): 100 / 1,000 / 2,000 -> 3,650 /
//   3,544 / 3,512 (2020-11 and 2020-12). Assumed months (the research's wall evidence, never «fitted»): 2020-05 .. 08 rank 1,000 at 3,285
//   (T11 R62 walls, gswg62; «100K STR to even get into tier 12»), 2020-09 / 10 at 3,365 (T12 walls ism9tc, first T14 j9swlc), 2021-01 .. 04
//   the era curve + 250 (T17 R29 on day 2 of 2021-02, l9h5i6): 3,900 / 3,794 / 3,762.
// - Low end: log-linear from the curve at rank 2,000 (ERA19) / 2,600 (ERA20, its point) down to 1 round at the month's ranked players N, and
//   1 round for every edge >= N (those brackets held nobody): N = 32,000 in ERA19 (~28,400 on day 7 of 2019-08, cn6fwi; ~30,000 by 11-26,
//   e20ls8), ERA20_PLAYERS for 2020-05 .. 2021-04 (assumed: 24,000 / 18,000 / 13,000 in 2020-05 / 10 / 2021-01, log-linear between), 9,000 in
//   2021-05 / 06 (no3sn8: «less than 9,000 players»), so both of their brackets are 1 round. Rank 10,000: 1,361 (ERA19) .. 1 (2021-04).
// Every threshold inside 1 .. 4,000 (maxRound), never down toward the top. Private sources named by their public post ids only.
//
// Wired in make-game-tables.js after make-events / make-campaigns, before the avatar boards. KHUX_COLOSSEUM=0 turns it off.
//   node server/make-colosseum.js [master folder]
'use strict';

const fs = require('fs');
const path = require('path');

// the 1.1.3 data folder when neither the command line (argv[3]) nor KHUX_COLOSSEUM_SRC names one: the local default of the other
// generators (make-raid.js DEFAULT_2016, the same folder); a missing folder only skips the Coliseum rows
const DEFAULT_2016 = 'D:\\Progetto_Restauro_KH_UX\\external\\thethiny_2026-10-13\\KHUx-Server\\data';
// the cleaned ReLux season extract (private, outside the repo) when KHUX_COLOSSEUM_RELUX names none
const DEFAULT_RELUX = 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\coliseum_seasons.json';
// the raw ReLux enemy table (the donor's server_master, private, outside the repo; Coliseum Part 3) when KHUX_COLOSSEUM_RELUX_ENEMY
// names none. The cleaned extract coliseum_enemies.json is not used any more: its 20xxx rows are the 2019 revamp (VERIFY.md §1)
const DEFAULT_RELUX_ENEMY = 'D:\\Progetto_Restauro_KH_UX\\Reddit Donators\\ReLux Team\\KHUX_pacchetto_18_11_2026\\pkg\\server_master\\enemy.json';
const START = '2015-01-01 00:00:00', END = '2030-12-31 23:59:59';
// source: '113' = the 1.1.3 master rows, 'relux' = the cleaned ReLux extract; genStages: the stage set is GEN_STAGE_IDS(month)
const SEASONS = [
  { month: '2016-04', colosseumStageId: 800, source: '113' },
  { month: '2016-05', colosseumStageId: 900, source: '113' },
  { month: '2016-06', colosseumStageId: 1000, source: '113' },
  { month: '2016-07', colosseumStageId: 1100, source: '113' },
  { month: '2016-08', colosseumStageId: 1200, source: '113', genStages: true },
  { month: '2016-09', colosseumStageId: 1300, source: '113', genStages: true },
  { month: '2016-10', colosseumStageId: 1400, source: '113', genStages: true },
  { month: '2016-11', colosseumStageId: 1500, source: 'relux', genStages: true },
  { month: '2016-12', colosseumStageId: 1600, source: 'relux' },
  { month: '2017-01', colosseumStageId: 1700, source: 'relux' },
  { month: '2017-02', colosseumStageId: 1800, source: 'relux' },
  { month: '2017-03', colosseumStageId: 1900, source: 'relux' },
  { month: '2017-04', colosseumStageId: 2000, source: 'relux' },
  // Coliseum Part 3: 2017-05 = the JP 4.3.1 set 20161001; 2017-06 .. 2017-12 generated (their JP sets 20161101 .. 20170501 are not on
  // disk); 2018-01 .. 2018-03 = the JP sets 20170601 / 0701 / 0801 of the ReLux rows
  { month: '2017-05', colosseumStageId: 2100, source: 'relux' },
  { month: '2017-06', colosseumStageId: 2200, source: 'relux', genStages: true },
  { month: '2017-07', colosseumStageId: 2300, source: 'relux', genStages: true },
  { month: '2017-08', colosseumStageId: 2400, source: 'relux', genStages: true },
  { month: '2017-09', colosseumStageId: 2500, source: 'relux', genStages: true },
  { month: '2017-10', colosseumStageId: 2600, source: 'relux', genStages: true },
  { month: '2017-11', colosseumStageId: 2700, source: 'relux', genStages: true },
  { month: '2017-12', colosseumStageId: 2800, source: 'relux', genStages: true },
  { month: '2018-01', colosseumStageId: 2900, source: 'relux' },
  { month: '2018-02', colosseumStageId: 3000, source: 'relux' },
  { month: '2018-03', colosseumStageId: 3100, source: 'relux' },
  // Coliseum Part 3b (ReLux rows 3200 .. 4400, rankingId 4033 .. 4045): the lump-sum era. Their stage sets are the JP 4.3.1 sets of
  // the rows; every season has its RELUX_RANKING entry (a missing one stops the run, seasonRows)
  { month: '2018-04', colosseumStageId: 3200, source: 'relux' },
  { month: '2018-05', colosseumStageId: 3300, source: 'relux' },
  { month: '2018-06', colosseumStageId: 3400, source: 'relux' },
  { month: '2018-07', colosseumStageId: 3500, source: 'relux' },
  { month: '2018-08', colosseumStageId: 3600, source: 'relux' },
  { month: '2018-09', colosseumStageId: 3700, source: 'relux' },
  { month: '2018-10', colosseumStageId: 3800, source: 'relux' },
  { month: '2018-11', colosseumStageId: 3900, source: 'relux' },
  { month: '2018-12', colosseumStageId: 4000, source: 'relux' },
  { month: '2019-01', colosseumStageId: 4100, source: 'relux' },
  { month: '2019-02', colosseumStageId: 4200, source: 'relux' },
  { month: '2019-03', colosseumStageId: 4300, source: 'relux' },
  { month: '2019-04', colosseumStageId: 4400, source: 'relux' },
  // Coliseum Part 4 (ReLux rows 4500 .. 7000, rankingId 4046 .. 4071): the revamp seasons
  { month: '2019-05', colosseumStageId: 4500, source: 'relux' },
  { month: '2019-06', colosseumStageId: 4600, source: 'relux' },
  { month: '2019-07', colosseumStageId: 4700, source: 'relux', genStages: true },
  { month: '2019-08', colosseumStageId: 4800, source: 'relux' },
  { month: '2019-09', colosseumStageId: 4900, source: 'relux' },
  { month: '2019-10', colosseumStageId: 5000, source: 'relux' },
  { month: '2019-11', colosseumStageId: 5100, source: 'relux' },
  { month: '2019-12', colosseumStageId: 5200, source: 'relux' },
  { month: '2020-01', colosseumStageId: 5300, source: 'relux' },
  { month: '2020-02', colosseumStageId: 5400, source: 'relux' },
  { month: '2020-03', colosseumStageId: 5500, source: 'relux' },
  { month: '2020-04', colosseumStageId: 5600, source: 'relux' },
  { month: '2020-05', colosseumStageId: 5700, source: 'relux' },
  { month: '2020-06', colosseumStageId: 5800, source: 'relux' },
  { month: '2020-07', colosseumStageId: 5900, source: 'relux' },
  { month: '2020-08', colosseumStageId: 6000, source: 'relux' },
  { month: '2020-09', colosseumStageId: 6100, source: 'relux' },
  { month: '2020-10', colosseumStageId: 6200, source: 'relux' },
  { month: '2020-11', colosseumStageId: 6300, source: 'relux' },
  { month: '2020-12', colosseumStageId: 6400, source: 'relux' },
  { month: '2021-01', colosseumStageId: 6500, source: 'relux' },
  { month: '2021-02', colosseumStageId: 6600, source: 'relux' },
  { month: '2021-03', colosseumStageId: 6700, source: 'relux' },
  { month: '2021-04', colosseumStageId: 6800, source: 'relux' },
  { month: '2021-05', colosseumStageId: 6900, source: 'relux' },
  { month: '2021-06', colosseumStageId: 7000, source: 'relux' },
];
// the first colosseumStageId of the revamp (2019-05): its stage of round n follows the global round (colosseum-rules.js)
const REVAMP_FIRST = require('./colosseum-rules').REVAMP_FIRST;
// ReLux medal ids of the tier rewards that are not ours -> ours (Part 3b, proven slot for slot RX = khuxwiki): 90135 = Magic Broom,
// 90136 = Fantasia Mickey B. Every other ReLux medal id must be in our medal master (the build stops otherwise). Both medals exist
// in the master only when it is built with KHUX_MEDALS_ALL=1 (the regen recipe).
const RELUX_MEDAL = { 90135: 300948, 90136: 300913 };
// generated stage sets (Task 2 writes cl_stg<id>.bin): 21YYMMNN, YY = 16 / 17 / 19 the year of the WW month, MM its month, NN = 01..10;
// never a JP id, and the 2017 ids never those of the served 2016 sets (2017-08 .. 11 share their months with 2016-08 .. 11)
const GEN_MONTHS = ['2016-08', '2016-09', '2016-10', '2016-11', '2017-06', '2017-07', '2017-08', '2017-09', '2017-10', '2017-11', '2017-12', '2019-07'];
function GEN_STAGE_IDS(month) {
  if (!GEN_MONTHS.includes(month)) throw new Error(`colosseum: ${month} has no generated stage set`);
  return Array.from({ length: 10 }, (_, i) => 21000000 + Number(month.slice(2, 4)) * 10000 + Number(month.slice(5, 7)) * 100 + i + 1);
}
// whole-stage copies (Coliseum Part 4): the JP stage set of 2020-01 is the JP 2020-05 set (20200501 .. 09) and the 2020-10 rounds are nine
// whole JP stages (user 27-11): served under 21YYMMNN ids (never a JP id), recon/tools/import_colosseum_stages.py --copy <served>=<jp>
const COPY_STAGES = {
  '2020-01': Array.from({ length: 9 }, (_, i) => 20200501 + i),
  '2020-10': [20200501, 20210102, 20200703, 20200504, 20210105, 20200506, 20200507, 20200405, 20200409],
};
function COPY_STAGE_IDS(month) {
  if (!COPY_STAGES[month]) throw new Error(`colosseum: ${month} has no copied stage set`);
  return COPY_STAGES[month].map((_, i) => 21000000 + Number(month.slice(2, 4)) * 10000 + Number(month.slice(5, 7)) * 100 + i + 1);
}
// ['21200101=20200501', ...]: the --copy arguments of the stage import, in season order
function copyPairs() {
  return Object.keys(COPY_STAGES).flatMap((m) => COPY_STAGE_IDS(m).map((id, i) => `${id}=${COPY_STAGES[m][i]}`));
}
const ENDLESS = 999; // rounds of the endless tier
const COIN_MAX = 10000; // a type-17 tier reward above it is the ReLux x100 artefact
// reward ids of the relux seasons (see the comment block): REWARD_BASE + (rankingId - 4016) x REWARD_BLOCK
const REWARD_BASE = 35000, REWARD_BLOCK = 50, REWARD_FIRST_RANKING = 4016;
// the 1.1.3 season whose stage rows are the template of the relux seasons' stage rows (no source has those rows)
const STAGE_TEMPLATE = 1400;
// the constant fields of the 1.1.3 Coliseum ranking rows 4009-4016 (category 4 = Coliseum)
const RANKING_ROW = { category: 4, unionStartRank: [1, 1, 1, 1, 1], unionEndRank: [1, 1, 1, 1, 1], validReward: 1 };
// Ranking rewards of the relux seasons (Task 5), one list per bracket (the entry's edges: BRACKETS8 for every month 2016-06 .. 2018-11 and
// 2019-01 / 02, BRACKETS9 2018-12, BRACKETS12 2019-03 / 04), in the order of the source. An item: «g:<materialId>x<n>» (a material, type 5:
// the P / S / M Gems 48 / 49 / 50) or «<medal>[:<skillId>][x<num>]» (MEDAL ids of our master; a skill rides on a Scrooge medal, skillType
// 3, at the skill's maxLv as in all 86 skill medals of the 1.1.3 rankingReward rows) or «p<type>:<avatarPartsId>» (types as the
// 2016-08 .. 2016-10 1.1.3 rows pay avatar parts: 19 the head parts, styles and hats, 20 the other accessories; the server pays both
// the same) or «p33:<petPartsId>» (a Spirit part, Part 3: 2017-12). Names -> ids: medal.json, skill.json, avatarParts.json,
// petParts.json (test-make-colosseum.js checks every id and level).
const MEDAL = { scrooge3: 90123, scrooge5: 90125, scrooge6: 90126, chip5: 90055, chip6: 90056, dale5: 90065, dale6: 90066, cid: 90076, mirror: 90156,
  dmw7: 301682, dmw8: 301683, dmw9: 301684, // Dual Meow Wow [SAB LV 7 / 8 / 9] (Part 3b: 2019-01 .. 2019-04)
  spcd: 90346, moogle3: 90013, moogle1: 90011 }; // Part 4: SP Chip & Dale (2020-11 .. 2021-04), Moogle 3★ / 1★ (2021-05 / 06)
const SKILL_LV = { 1112: 10, 1113: 15, 1114: 20, 1119: 20, 1124: 20, 1127: 20, 1180: 20, 1230: 20, // skill.json maxLv
  // Part 3: Second Chance II / III / IV, Attack Boost IV Max, ATK B IV Max & GA 2, ATK Boost IV & Lux+, Defense Boost II Max,
  // Defense Boost I Max, Attack Boost V, ATK B V & Lux+, Defense Boost III Max, ATK B V Max & Lux+
  1226: 20, 1227: 20, 1228: 20, 1136: 20, 1232: 20, 1188: 20, 1152: 20, 1151: 15, 1128: 20, 1189: 20, 1153: 20, 1198: 20,
  // Part 3b, by name: ATK Boost VI & Lux+, Defense Boost V, ATK B VI Max & Lux+, ATK B VII Max & GA 2, ATK B VII Max & Lux+, Attack Boost
  // VIII, ATK B VIII & Lux+, ATK B VIII Max & GA 2, ATK B VIII Max & Lux+, Attack Boost IX, ATK B IX & Lux+, ATK B IX Max & GA 2,
  // ATK B IX Max & Lux+; the 2019-03 / 04 ladder adds ATK B VI Max & GA 2, ATK B V Max & GA 2, ATK Boost IV Max & Lux+
  1190: 20, 1149: 20, 1200: 20, 1241: 20, 1202: 20, 1131: 20, 1192: 20, 1244: 20, 1204: 20, 1132: 20, 1193: 20, 1247: 20, 1206: 20,
  1238: 20, 1235: 20, 1196: 20,
  // Part 4, by name (PART4_AUDIT §5: the featured skills and their ladders 2019-05 .. 2021-04): Attack Boost VI .. VII / X .. XI, Attack Boost VI
  // .. XII Max, ATK Boost XIII / XIV Max, Attack Boost XV Max, ATK B VI .. XI Max & Lux++, ATK B X Max & Lux+, ATK B VI .. XIV Max & GA 2 / 1 / 0,
  // ATK B XV Max & GA 2 (1271, the make-skill-table.js ladder row)
  1129: 20, 1130: 20, 1133: 20, 1134: 20, 1138: 20, 1139: 20, 1140: 20, 1141: 20, 1142: 20, 1143: 20, 1144: 20, 1145: 20, 1146: 20, 1147: 20,
  1201: 20, 1203: 20, 1205: 20, 1207: 20, 1208: 20, 1209: 20, 1211: 20, 1239: 20, 1240: 20, 1242: 20, 1243: 20, 1245: 20, 1246: 20,
  ...Object.fromEntries(Array.from({ length: 17 }, (_, i) => [1248 + i, 20])), 1271: 20 };
const BRACKETS8 = [[1, 100], [101, 1000], [1001, 2500], [2501, 10000], [10001, 50000], [50001, 100000], [100001, 250000], [250001, 500000]];
// 2018-12: nine brackets (2,501-7,000 / 7,001-15,000 instead of 2,501-10,000); 2019-03 / 04: twelve (Part 3b)
const BRACKETS9 = [[1, 100], [101, 1000], [1001, 2500], [2501, 7000], [7001, 15000], [15001, 50000], [50001, 100000], [100001, 250000], [250001, 500000]];
const BRACKETS12 = [[1, 100], [101, 500], [501, 1000], [1001, 2000], [2001, 3000], [3001, 5000], [5001, 7500], [7501, 10000], [10001, 17500], [17501, 25000], [25001, 45000], [45001, 100000]];
// Part 4: 2019-10 .. 2020-10 the ReLux edges (user 27-11, Q7: the first eight of BRACKETS12, then to rank 80,000); 2020-11 .. 2021-04 sixteen;
// 2021-05 / 06 two (khuxwiki = ReLux)
const BRACKETS12RX = [...BRACKETS12.slice(0, 8), [10001, 15000], [15001, 20000], [20001, 35000], [35001, 80000]];
const BRACKETS16 = [[1, 100], [101, 250], [251, 500], [501, 750], [751, 1000], [1001, 2000], [2001, 3000], [3001, 4000], [4001, 5000], [5001, 6500],
  [6501, 8000], [8001, 10000], [10001, 15000], [15001, 20000], [20001, 30000], [30001, 80000]];
const BRACKETS2 = [[1, 40000], [40001, 80000]];
// 2017-01 .. 2017-04 (khuxwiki): one featured skill on 6★ Scrooge (x3 / x2 / x1 to rank 10,000), the month's avatar part ♂ / ♀ to
// rank 100,000, Chip / Dale / Cid / Magic Mirror
const wiki2017 = (skill, m, f) => [
  [`scrooge6:${skill}x3`, m, f, 'chip6x5', 'dale6x5', 'cidx5', 'mirrorx5'],
  [`scrooge6:${skill}x2`, m, f, 'chip6x3', 'dale6x3', 'cidx3', 'mirrorx4'],
  [`scrooge6:${skill}`, m, f, 'chip6x2', 'dale6x2', 'cidx3', 'mirrorx4'],
  [`scrooge6:${skill}`, m, f, 'chip6x2', 'dale6x2', 'cidx2', 'mirrorx3'],
  [m, f, 'chip6', 'dale6', 'cid', 'mirror'],
  [m, f, 'chip5x3', 'dale5x3'],
  ['chip5x2', 'dale5x2'],
  ['chip5', 'dale5'],
];
// 2017-05 .. 2018-03 (Part 3): the same table, the avatar parts only in the months that have them
const wikiP3 = (skill, m, f) => wiki2017(skill, m, f).map((b) => b.filter(Boolean));
// 2018-12: P / S / M Gems (materials 48 / 49 / 50); one of each without the «x1»
const gems = (n) => [48, 49, 50].map((m) => `g:${m}${n > 1 ? `x${n}` : ''}`);
// 2019-01 / 02: Dual Meow Wow SAB LV 9 / 8 / 7 on top (RX counts: 15 / 25 / 35, 10 / 20 / 30, 5 / 15 / 25, then 15 / 20 to rank 10,000)
const dmw8 = (skill) => [
  ['dmw9x15', 'dmw8x25', 'dmw7x35', `scrooge6:${skill}x3`, 'chip6x5', 'dale6x5', 'cidx5', 'mirrorx5'],
  ['dmw9x10', 'dmw8x20', 'dmw7x30', `scrooge6:${skill}x2`, 'chip6x3', 'dale6x3', 'cidx3', 'mirrorx4'],
  ['dmw9x5', 'dmw8x15', 'dmw7x25', `scrooge6:${skill}`, 'chip6x2', 'dale6x2', 'cidx3', 'mirrorx4'],
  ['dmw8x15', 'dmw7x20', `scrooge6:${skill}`, 'chip6x2', 'dale6x2', 'cidx2', 'mirrorx3'],
  ['chip6', 'dale6', 'cid', 'mirror'], ['chip5x3', 'dale5x3'], ['chip5x2', 'dale5x2'], ['chip5', 'dale5']];
// 2019-03 / 04: twelve brackets; ladder[0] = the featured skill, ladder[k] the skill of k months before on the same line. Part 4 (the ReLux rows): from 2019-07
// the featured skill x4 / x3 / x2 in the top three brackets (top), from 2019-08 Dual Meow Wow 9 x5 / x3 in brackets 5 / 6 (d9)
const twelve = (ladder, { top = [3, 2, 1], d9 = [3, 2] } = {}) => {
  const sk = (k, n) => `scrooge6:${ladder[k]}${n > 1 ? `x${n}` : ''}`;
  return [
    ['dmw9x15', 'dmw8x25', 'dmw7x30', sk(0, top[0]), sk(1, 1)], ['dmw9x13', 'dmw8x23', 'dmw7x25', sk(0, top[1]), sk(1, 1)], ['dmw9x10', 'dmw8x20', 'dmw7x23', sk(0, top[2]), sk(1, 2)],
    ['dmw9x8', 'dmw8x18', 'dmw7x20', sk(0, 1), sk(1, 1), sk(2, 1)], [`dmw9x${d9[0]}`, 'dmw8x15', 'dmw7x18', sk(0, 1), sk(2, 2)], [`dmw9x${d9[1]}`, 'dmw8x13', 'dmw7x15', sk(0, 1), sk(2, 1), sk(3, 1)],
    ['dmw9x1', 'dmw8x10', 'dmw7x13', sk(0, 1), sk(3, 2)], ['dmw8x8', 'dmw7x10', sk(0, 1), sk(3, 1)], ['dmw7x8', sk(3, 2)], [sk(3, 1), sk(4, 1)], [sk(4, 1), sk(5, 1)], [sk(5, 1)]];
};
// Part 4 2020-11 .. 2021-04 (notice «Ranking Rewards Renewal», khuxwiki = ReLux): sixteen brackets; topGem = Rainbow 47 (odd months) / Brilliant 53
// (even) to rank 500, P / S / M Gems 30 .. 1 to rank 6,500, Sun 51 to 750, Moon 52 to 1,000, the featured skill and its ladder on 6★ Scrooge,
// SP Chip & Dale to rank 3,000, then 6★ Chip / Dale to 10,000, Avatar Coins (type 14) 100 .. 10 to rank 80,000
const sixteen = (ladder, topGem) => {
  const sk = (k, n) => `scrooge6:${ladder[k]}${n > 1 ? `x${n}` : ''}`, psm = (n) => (n ? gems(n) : []);
  const cd = (n) => [`chip6${n > 1 ? `x${n}` : ''}`, `dale6${n > 1 ? `x${n}` : ''}`];
  return [
    [`g:${topGem}`, ...psm(30), 'g:51', 'g:52', sk(0, 4), sk(1, 1), 'spcdx3', 'ac:100'], [`g:${topGem}`, ...psm(30), 'g:51', 'g:52', sk(0, 3), sk(1, 1), 'spcdx3', 'ac:100'],
    [`g:${topGem}`, ...psm(25), 'g:51', 'g:52', sk(0, 3), sk(1, 1), 'spcdx3', 'ac:100'], [...psm(25), 'g:51', 'g:52', sk(0, 2), sk(1, 2), 'spcdx2', 'ac:90'],
    [...psm(20), 'g:52', sk(0, 2), sk(1, 2), 'spcdx2', 'ac:80'], [...psm(15), sk(0, 1), sk(1, 1), sk(2, 1), 'spcd', 'ac:70'], [...psm(10), sk(0, 1), sk(2, 2), 'spcd', 'ac:60'],
    [...psm(5), sk(0, 1), sk(2, 1), sk(3, 1), ...cd(5), 'ac:50'], [...psm(3), sk(0, 1), sk(2, 1), sk(3, 1), ...cd(4), 'ac:40'], [...psm(1), sk(0, 1), sk(3, 2), ...cd(3), 'ac:30'],
    [sk(0, 1), sk(3, 2), ...cd(2), 'ac:20'], [sk(0, 1), sk(3, 1), ...cd(1), 'ac:10'], [sk(3, 2), 'ac:10'], [sk(3, 1), sk(4, 1), 'ac:10'], [sk(4, 1), sk(5, 1), 'ac:10'], [sk(5, 1), 'ac:10']];
};
const RELUX_RANKING = {
  // 2016-11, notice 22105 «November Coliseum Update!» (the wiki table is the same): Defense Boost III / II / I on 6★ / 5★ / 3★
  // Scrooge, Timothy Mouse: Hat ♂ / ♀ (101215 / 101216) to rank 250,000, Timothy Mouse: Earrings ♂ / ♀ (103215 / 103216) to 10,000
  1500: { source: 'notice 22105', brackets: [
    ['scrooge6:1119', 'scrooge5:1113x2', 'scrooge3:1112x3', 'p19:101215', 'p19:101216', 'p20:103215', 'p20:103216', 'chip6x5', 'dale6x5', 'cidx5'],
    ['scrooge6:1119', 'scrooge5:1113x2', 'scrooge3:1112x3', 'p19:101215', 'p19:101216', 'p20:103215', 'p20:103216', 'chip6x2', 'dale6x2', 'cidx2'],
    ['scrooge6:1119', 'scrooge5:1113x2', 'scrooge3:1112x3', 'p19:101215', 'p19:101216', 'p20:103215', 'p20:103216', 'chip6', 'dale6', 'cid'],
    ['scrooge5:1113', 'scrooge3:1112x2', 'p19:101215', 'p19:101216', 'p20:103215', 'p20:103216', 'chip6', 'dale6', 'cid'],
    ['scrooge3:1112x2', 'p19:101215', 'p19:101216', 'chip6', 'dale6', 'cid'],
    ['scrooge3:1112', 'p19:101215', 'p19:101216', 'chip5x3', 'dale5x3'],
    ['p19:101215', 'p19:101216', 'chip5x2', 'dale5x2'],
    ['chip5', 'dale5']] },
  // 2016-12, khuxwiki: ATK Boost II & Lux Plus (1114) on 6★ Scrooge; Pegasus Knight: Tail ♂ / ♀ (107291 / 107292) to rank 2,500 (notice
  // 23117: top 2,500); Pegasus Knight: Helm ♂ / ♀ (101291 / 101292) to rank 10,000 as notice 23117 says («Rank in the top 10,000 and
  // get the Pegasus Knight: Helm»): the worldwide notice wins over the wiki, which lists the Helm down to rank 250,000
  1600: { source: 'khuxwiki', brackets: [
    ['scrooge6:1114x3', 'p20:107291', 'p19:101291', 'p20:107292', 'p19:101292', 'chip6x5', 'dale6x5', 'cidx5', 'mirrorx5'],
    ['scrooge6:1114x2', 'p20:107291', 'p19:101291', 'p20:107292', 'p19:101292', 'chip6x3', 'dale6x3', 'cidx3', 'mirrorx4'],
    ['scrooge6:1114', 'p20:107291', 'p19:101291', 'p20:107292', 'p19:101292', 'chip6x2', 'dale6x2', 'cidx2', 'mirrorx3'],
    ['scrooge6:1114', 'p19:101291', 'p19:101292', 'chip6x2', 'dale6x2', 'cidx2', 'mirrorx3'],
    ['chip6', 'dale6', 'cid', 'mirror'],
    ['chip5x3', 'dale5x3'],
    ['chip5x2', 'dale5x2'],
    ['chip5', 'dale5']] },
  // 2017-01 SP Attack Gauge I (1124), Armored Terra: Mask / Armored Aqua: Mask (notice 23796: top 100,000)
  1700: { source: 'khuxwiki', brackets: wiki2017(1124, 'p19:101297', 'p19:101298') },
  // 2017-02 ATK Boost III & ATK Prize+ (1180), Cowboy Goth: Hat / Cowgirl Goth: Hat
  1800: { source: 'khuxwiki', brackets: wiki2017(1180, 'p19:101303', 'p19:101304') },
  // 2017-03 Attack Boost IV (1127), Royal Knight: Cape ♂ / ♀
  1900: { source: 'khuxwiki', brackets: wiki2017(1127, 'p20:108309', 'p20:108310') },
  // 2017-04 ATK B III Max & SP GA 2 (1230), Ninja / Kunoichi: Toy Katana
  2000: { source: 'khuxwiki', brackets: wiki2017(1230, 'p20:108171', 'p20:108172') },
  // Part 3 Task 5 (khuxwiki monthly tables, private PART3_AUDIT.md §6; skill ids by name in skill.json, part types as the 1.1.3 rows:
  // glasses / masks 20, hats / headbands / hairstyles 19)
  2100: { source: 'khuxwiki', brackets: wikiP3(1226, 'p20:102087', 'p20:102088') }, // 2017-05 Second Chance II, KH Dale: Glasses ♂ / ♀
  2200: { source: 'khuxwiki', brackets: wikiP3(1136, 'p19:101183', 'p19:101184') }, // 2017-06 Attack Boost IV Max, Hydrangea Prep: Hat / Formal: Crown
  2300: { source: 'khuxwiki', brackets: wikiP3(1232, 'p19:101231', 'p19:101232') }, // 2017-07 ATK B IV Max & GA 2, Mango Prep: Hat / Sweetie: Headband
  2400: { source: 'khuxwiki', brackets: wikiP3(1188) }, // 2017-08 ATK Boost IV & Lux+, no avatar part
  // 2017-09 Defense Boost II Max, Illusionist: Mask ♂ / ♀, + Defense Boost I Max (1151) on 5★ Scrooge x3 / x2 / x1 to rank 100,000
  2500: { source: 'khuxwiki', brackets: wikiP3(1152, 'p20:102227', 'p20:102228').map((b, i) => {
    const n = [3, 2, 1, 1, 1, 1, 0, 0][i], tok = `scrooge5:1151${n > 1 ? `x${n}` : ''}`;
    return !n ? b : i < 4 ? [b[0], tok, ...b.slice(1)] : [tok, ...b];
  }) },
  2600: { source: 'khuxwiki', brackets: wikiP3(1128) }, // 2017-10 Attack Boost V
  2700: { source: 'khuxwiki', brackets: wikiP3(1227, 'p19:40069', 'p19:41069') }, // 2017-11 Second Chance III, Natural / Long Side Tails
  // 2017-12 ATK B V & Lux+; Santa Hat / Beard / Brows = Spirit parts (notice 34668), by bracket: Hat to 2,500, Beard to 50,000, Brows to 100,000
  2800: { source: 'khuxwiki + notice 34668', brackets: wikiP3(1189).map((b, i) =>
    [...['p33:402007', 'p33:411002', 'p33:401004'].filter((_, k) => i < [3, 5, 6][k]), ...b]) },
  2900: { source: 'khuxwiki', brackets: wikiP3(1153) }, // 2018-01 Defense Boost III Max
  3000: { source: 'khuxwiki', brackets: wikiP3(1198) }, // 2018-02 ATK B V Max & Lux+
  3100: { source: 'khuxwiki', brackets: wikiP3(1228) }, // 2018-03 Second Chance IV
  // Part 3b (PART3_AUDIT §6, PART4_AUDIT §5; RX = khuxwiki for these months, only the item types and counts read from RX, every skill
  // by NAME in skill.json). 2018-04 .. 11: the eight brackets, the featured skill on 6★ Scrooge x3 / x2 / x1 / x1, no avatar part
  3200: { source: 'khuxwiki', brackets: wikiP3(1190) }, // 2018-04 ATK Boost VI & Lux+
  3300: { source: 'khuxwiki', brackets: wikiP3(1149) }, // 2018-05 Defense Boost V
  3400: { source: 'khuxwiki', brackets: wikiP3(1200) }, // 2018-06 ATK B VI Max & Lux+
  3500: { source: 'khuxwiki', brackets: wikiP3(1241) }, // 2018-07 ATK B VII Max & GA 2
  3600: { source: 'khuxwiki', brackets: wikiP3(1202) }, // 2018-08 ATK B VII Max & Lux+
  3700: { source: 'khuxwiki', brackets: wikiP3(1131) }, // 2018-09 Attack Boost VIII
  3800: { source: 'khuxwiki', brackets: wikiP3(1192) }, // 2018-10 ATK B VIII & Lux+
  3900: { source: 'khuxwiki', brackets: wikiP3(1244) }, // 2018-11 ATK B VIII Max & GA 2
  // 2018-12 ATK B VIII Max & Lux+: nine brackets, P / S / M Gems (materials 48 / 49 / 50) 50 / 45 / 40 / 35 / 20 to rank 15,000 (the
  // values after the 27-12-2018 increase, notice 47137)
  4000: { source: 'khuxwiki', edges: BRACKETS9, brackets: [
    [...gems(50), 'scrooge6:1204x3', 'chip6x5', 'dale6x5', 'cidx5', 'mirrorx5'],
    [...gems(45), 'scrooge6:1204x2', 'chip6x3', 'dale6x3', 'cidx3', 'mirrorx4'],
    [...gems(40), 'scrooge6:1204', 'chip6x2', 'dale6x2', 'cidx3', 'mirrorx4'],
    [...gems(35), 'scrooge6:1204', 'chip6x2', 'dale6x2', 'cidx2', 'mirrorx3'],
    [...gems(20), 'scrooge6:1204', 'chip6', 'dale6', 'cid', 'mirrorx2'],
    ['chip6', 'dale6', 'cid', 'mirror'], ['chip5x3', 'dale5x3'], ['chip5x2', 'dale5x2'], ['chip5', 'dale5']] },
  // 2019-01 Attack Boost IX / 2019-02 ATK B IX & Lux+: Dual Meow Wow [SAB LV 9 / 8 / 7] x15 / 25 / 35 on top, eight brackets
  4100: { source: 'khuxwiki + relux', brackets: dmw8(1132) },
  4200: { source: 'khuxwiki + relux', brackets: dmw8(1193) },
  // 2019-03 ATK B IX Max & GA 2 (the previous GA 2 skills VIII .. IV Max below it) / 2019-04 ATK B IX Max & Lux+ (VIII .. IV Max Lux+): twelve
  // brackets. khuxwiki lists the top bracket (featured x3 + the previous skill x1); the lower brackets are the ReLux rows (types / counts)
  4300: { source: 'khuxwiki + relux', edges: BRACKETS12, brackets: twelve([1247, 1244, 1241, 1238, 1235, 1232]) },
  4400: { source: 'khuxwiki + relux', edges: BRACKETS12, brackets: twelve([1206, 1204, 1202, 1200, 1198, 1196]) },
  // Part 4 (PART4_AUDIT §5; ReLux = khuxwiki = the notices for the top prizes, the lower brackets the ReLux rows, item types and counts only;
  // every skill BY NAME in skill.json, the six of a month = the featured skill and the five earlier rungs of its line)
  4500: { source: 'khuxwiki + relux', edges: BRACKETS12, brackets: twelve([1133, 1132, 1131, 1130, 1129, 1128]) }, // 2019-05 Attack Boost X .. V
  4600: { source: 'khuxwiki + relux', edges: BRACKETS12, brackets: twelve([1208, 1206, 1204, 1202, 1200, 1198]) }, // 2019-06 ATK B X .. V Max & Lux+
  4700: { source: 'khuxwiki + relux', edges: BRACKETS12, brackets: twelve([1250, 1247, 1244, 1241, 1238, 1235], { top: [4, 3, 2] }) }, // 2019-07 ATK B X .. V Max & GA 2
  ...Object.fromEntries([
    [4800, [1134, 1133, 1132, 1131, 1130, 1129]], // 2019-08 Attack Boost XI .. VI
    [4900, [1143, 1142, 1141, 1140, 1139, 1138]], // 2019-09 Attack Boost XI .. VI Max
    [5000, [1253, 1250, 1247, 1244, 1241, 1238]], // 2019-10 ATK B XI .. VI Max & GA 2
    [5100, [1254, 1251, 1248, 1245, 1242, 1239]], // 2019-11 ATK B XI .. VI Max & GA 1
    [5200, [1255, 1252, 1249, 1246, 1243, 1240]], // 2019-12 ATK B XI .. VI Max & GA 0
    [5300, [1144, 1143, 1142, 1141, 1140, 1139]], // 2020-01 Attack Boost XII .. VII Max
    [5400, [1256, 1253, 1250, 1247, 1244, 1241]], // 2020-02 ATK B XII .. VII Max & GA 2
    [5500, [1257, 1254, 1251, 1248, 1245, 1242]], // 2020-03 ATK B XII .. VII Max & GA 1
    [5600, [1258, 1255, 1252, 1249, 1246, 1243]], // 2020-04 ATK B XII .. VII Max & GA 0
    [5700, [1145, 1144, 1143, 1142, 1141, 1140]], // 2020-05 ATK Boost XIII Max, Attack Boost XII .. VIII Max
    [5800, [1259, 1256, 1253, 1250, 1247, 1244]], // 2020-06 ATK B XIII .. VIII Max & GA 2
    [5900, [1260, 1257, 1254, 1251, 1248, 1245]], // 2020-07 ATK B XIII .. VIII Max & GA 1
    [6000, [1261, 1258, 1255, 1252, 1249, 1246]], // 2020-08 ATK B XIII .. VIII Max & GA 0
    [6100, [1146, 1145, 1144, 1143, 1142, 1141]], // 2020-09 ATK Boost XIV / XIII Max, Attack Boost XII .. IX Max
    [6200, [1262, 1259, 1256, 1253, 1250, 1247]], // 2020-10 ATK B XIV .. IX Max & GA 2
  ].map(([sid, ladder]) => [sid, { source: 'khuxwiki + relux', edges: sid <= 4900 ? BRACKETS12 : BRACKETS12RX, brackets: twelve(ladder, { top: [4, 3, 2], d9: [5, 3] }) }])),
  ...Object.fromEntries([
    [6300, [1263, 1260, 1257, 1254, 1251, 1248], 47], // 2020-11 ATK B XIV .. IX Max & GA 1, Rainbow Gem
    [6400, [1264, 1261, 1258, 1255, 1252, 1249], 53], // 2020-12 ATK B XIV .. IX Max & GA 0, Brilliant Gem
    [6500, [1147, 1146, 1145, 1144, 1143, 1142], 47], // 2021-01 Attack Boost XV Max, ATK Boost XIV / XIII Max, Attack Boost XII .. X Max
    [6600, [1271, 1262, 1259, 1256, 1253, 1250], 53], // 2021-02 ATK B XV (1271, the ladder row of make-skill-table.js) .. X Max & GA 2
    [6700, [1211, 1209, 1207, 1205, 1203, 1201], 47], // 2021-03 ATK B XI .. VI Max & Lux++ (ReLux = khuxwiki)
    [6800, [1147, 1146, 1145, 1144, 1143, 1142], 53], // 2021-04 Attack Boost XV Max again (ReLux = khuxwiki)
  ].map(([sid, ladder, top]) => [sid, { source: 'khuxwiki + relux', edges: BRACKETS16, brackets: sixteen(ladder, top) }])),
  // 2021-05 / 06: two brackets, Moogle 3★ to rank 40,000, Moogle 1★ to 80,000
  6900: { source: 'khuxwiki + relux', edges: BRACKETS2, brackets: [['moogle3'], ['moogle1']] },
  7000: { source: 'khuxwiki + relux', edges: BRACKETS2, brackets: [['moogle3'], ['moogle1']] },
};
for (const spec of Object.values(RELUX_RANKING)) spec.edges = spec.edges || BRACKETS8; // Part 2-3: the eight brackets
const GEM_IDS = [47, 48, 49, 50, 51, 52, 53];
// one item of RELUX_RANKING -> {type, id, skillType, skillId, skillLv, num}
function rankItem(tok) {
  // «g:<materialId>x<n>»: a material (type 5; 48 / 49 / 50 = Power / Speed / Magic Gem as in our master; Part 4: 47 Rainbow, 51 Sun, 52 Moon,
  // 53 Brilliant Gem)
  const g = /^g:(\d+)(?:x(\d+))?$/.exec(tok);
  if (g) {
    if (!GEM_IDS.includes(Number(g[1]))) throw new Error(`colosseum: ranking reward item «${tok}» unknown (materials ${GEM_IDS.join(' / ')})`);
    return { type: 5, id: Number(g[1]), skillType: 1, skillId: 0, skillLv: 1, num: g[2] ? Number(g[2]) : 1 };
  }
  // «ac:<n>»: Avatar Coins (type 14, id 0 as the ReLux rows; server.js grantItem adds them to spherePoint), Part 4 2020-11 .. 2021-04
  const ac = /^ac:([1-9]\d*)$/.exec(tok);
  if (ac) return { type: 14, id: 0, skillType: 1, skillId: 0, skillLv: 1, num: Number(ac[1]) };
  if (/^ac:/.test(tok)) throw new Error(`colosseum: ranking reward item «${tok}» unknown`);
  const p = /^p(19|20|33):(\d+)$/.exec(tok);
  if (p) return { type: Number(p[1]), id: Number(p[2]), skillType: 1, skillId: 0, skillLv: 1, num: 1 };
  const m = /^([a-z]+?\d?)(?::(\d+))?(?:x(\d+))?$/.exec(tok);
  if (!m || !MEDAL[m[1]]) throw new Error(`colosseum: ranking reward item «${tok}» unknown`);
  const skill = m[2] ? Number(m[2]) : 0;
  if (skill && !SKILL_LV[skill]) throw new Error(`colosseum: ranking reward item «${tok}»: no level for skill ${skill}`);
  return { type: 3, id: MEDAL[m[1]], skillType: skill ? 3 : 1, skillId: skill, skillLv: skill ? SKILL_LV[skill] : 1, num: m[3] ? Number(m[3]) : 1 };
}
// the rankingReward rows of a relux season (RELUX_RANKING), ids from base
function reluxRewardRows(colosseumStageId, base) {
  const spec = RELUX_RANKING[colosseumStageId];
  if (!spec || spec.brackets.length !== spec.edges.length) throw new Error(`colosseum: season ${colosseumStageId} has no ranking rewards (RELUX_RANKING)`);
  return spec.brackets.map((items, i) => {
    if (!items.length || items.length > 10) throw new Error(`colosseum: season ${colosseumStageId} bracket ${i + 1}: ${items.length} rewards (1-10)`);
    const it = items.map(rankItem), col = (k) => it.map((x) => x[k]);
    return schemaRow('rankingReward', { rankingRewardId: base + i, startRank: spec.edges[i][0], endRank: spec.edges[i][1], validReward: it.length,
      type: col('type'), id: col('id'), skillType: col('skillType'), skillId: col('skillId'), skillLv: col('skillLv'), burstUpperNumber: it.map(() => 0), num: col('num') });
  });
}
// type-3 boards of each season, = the wiki board list of the month (6★ Cid 04/16; 6★ Scrooge + Tier 10 Bonus 3390 05/16;
// KH Chip M/F + Tier 10 Bonus 3090 06/16; Moogle M/F + Tier 10 Bonus 07/16; Part 2 Task 4: avatar M/F (19 nodes, 1100 coins) +
// Tier 10 Bonus (3090, proven on video) every month 08/16 .. 04/17, + Tier 11 Bonus (3390) from 02/17). Rows: the 1.1.3 sphere rows
// for the '113' seasons (their startDatetime month, checked), the cleaned ReLux board extract (readRelux, coliseum_boards.json,
// no dates: the month of each id is the private research BOARD_IMAGES.md month column, by id order and board counts per month
// checked against the khuxwiki months) for the 'relux' seasons. Every grid has START at row 4 column 0 and nothing in the
// top-left 2 x 2 (the board picture covers it, raid-boards.js IMAGE_CORNER): checked, a row that breaks it stops the run.
const SEASON_BOARDS = {
  800: [2200001], 900: [2200002, 2200023], 1000: [2210029, 2210030, 2210031], 1100: [2210033, 2210034, 2210035],
  1200: [2210037, 2210038, 2210039], // Summer Mickey, Summer Minnie, Tier 10 Bonus (2016-08)
  1300: [2210040, 2210041, 2210042], // Mushroom Hunt M / F, Tier 10 Bonus
  1400: [2210043, 2210044, 2210045], // Vampire M / F, Tier 10 Bonus
  1500: [2210046, 2210047, 2210048], // Timothy Mouse M / F, Tier 10 Bonus
  1600: [2210049, 2210050, 2210051], // Pegasus Knight M / F, Tier 10 Bonus
  1700: [2210052, 2210053, 2210054], // Armored Terra, Armored Aqua, Tier 10 Bonus
  1800: [2210055, 2210056, 2210057, 2210058], // Cowboy Goth, Cowgirl Goth, Tier 10 Bonus, Tier 11 Bonus
  1900: [2210059, 2210060, 2210061, 2210062], // Royal Knight M / F, Tier 10 Bonus, Tier 11 Bonus
  2000: [2210063, 2210064, 2210065, 2210066], // Ninja, Kunoichi, Tier 10 Bonus, Tier 11 Bonus (2017-04)
  // Part 3 Task 4: the ReLux boards 2210067 .. 2210106 (month by id order and per-month counts, private PART3_AUDIT.md §5):
  // avatar M / F (19 nodes, 1100) + Tier 10 Bonus (3090) + Tier 11 Bonus (3390) to 2017-11; from 2017-12 one both-gender board
  // (kindId 0, 19 nodes, 3500) + the two Bonus boards. 2018-01: the khuxwiki «Puppy Medium» / «Puppy Bob» boards were JP only
  // (no ReLux row, khuxwiki marks them JP: private PUPPY_BOARDS.md), not served.
  2100: [2210067, 2210068, 2210069, 2210070], // KH Dale M / F, Tier 10 Bonus, Tier 11 Bonus (2017-05)
  2200: [2210071, 2210072, 2210073, 2210074], // Hydrangea Prep (M), Hydrangea Formal (F), Tier 10 / 11 Bonus
  2300: [2210075, 2210076, 2210077, 2210078], // Mango Sweetie M / F, Tier 10 / 11 Bonus
  2400: [2210079, 2210080, 2210081, 2210082], // Buzz Cut M / F, Tier 10 / 11 Bonus
  2500: [2210083, 2210084, 2210085, 2210086], // Illusionist M / F, Tier 10 / 11 Bonus
  2600: [2210087, 2210088, 2210089, 2210090], // Trick or Treat II M / F, Tier 10 / 11 Bonus
  2700: [2210091, 2210092, 2210093, 2210094], // Natural (M), Long Side Tails (F), Tier 10 / 11 Bonus
  2800: [2210095, 2210096, 2210097], // Blue Reinstar (Spirit parts, cells of type 33), Tier 10 / 11 Bonus
  2900: [2210098, 2210099, 2210100], // Puppy Ears (Shag) & (Bob), Tier 10 / 11 Bonus
  3000: [2210101, 2210102, 2210103], // Heart-Shaped Balloon, Tier 10 / 11 Bonus
  3100: [2210104, 2210105, 2210106], // Mushroom Cut & Kitty Ears, Tier 10 / 11 Bonus (2018-03)
  // Part 3b Task 4: the ReLux boards 2210107 .. 2210150, in id order (private research; the board names and counts per month
  // checked against khuxwiki): 2018-04 .. 11 one both-gender 3500-coin board + Tier 10 / 11 Bonus; 2018-12 .. 2019-04 a Coliseum
  // Board (1230) + Tier 11 / 12 / 13 Bonus (1470 / 1900 / 3500), 8,100 coins = the tier coins
  3200: [2210107, 2210108, 2210109], 3300: [2210110, 2210111, 2210112], 3400: [2210113, 2210114, 2210115], 3500: [2210116, 2210117, 2210118],
  3600: [2210119, 2210120, 2210121], 3700: [2210122, 2210123, 2210124], 3800: [2210125, 2210126, 2210127], 3900: [2210128, 2210129, 2210130],
  4000: [2210131, 2210132, 2210133, 2210134], 4100: [2210135, 2210136, 2210137, 2210138], 4200: [2210139, 2210140, 2210141, 2210142],
  4300: [2210143, 2210144, 2210145, 2210146], 4400: [2210147, 2210148, 2210149, 2210150],
  // Part 4 Task 5: the revamp boards, five a month in id order (private research PART4_AUDIT 4b): the avatar board N (18 cells,
  // 4,900 coins), Huey & Dewey & Louie N + 1, Chip N + 2, Dale N + 3 (8,580 coins each) and the Scrooge-skill «Coliseum Board» N + 4
  // (9 cells, 260). N = 2210151 + 5 x (months since 2019-05) to 2021-02, then 2310163 / 168 / 173 / 178 (2021-03 .. 06). None of
  // them is tier-gated (user 27-11, no BONUS_TIER entry). A pending season (2019-07) keeps its entry and serves none of its boards.
  ...Object.fromEntries(Array.from({ length: 26 }, (_, i) => {
    const n = i < 22 ? 2210151 + 5 * i : 2310163 + 5 * (i - 22);
    return [4500 + 100 * i, [n, n + 1, n + 2, n + 3, n + 4]];
  })),
};
// the «Tier N Bonus» boards (boardName): unlocked on reaching Tier N of their season (client text «Unlocked a Coliseum Board!»;
// routes-colosseum-boards.js hands them out from then on). test-colosseum-boards.js checks it against the board names
const BONUS_TIER = {
  2200023: 10, 2210031: 10, 2210035: 10, 2210039: 10, 2210042: 10, 2210045: 10, 2210048: 10, 2210051: 10, 2210054: 10,
  2210057: 10, 2210058: 11, 2210061: 10, 2210062: 11, 2210065: 10, 2210066: 11,
  // Part 3: the last two boards of every month 2017-05 .. 2018-03
  ...Object.fromEntries([2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900, 3000, 3100, 3200, 3300, 3400, 3500, 3600, 3700, 3800, 3900].flatMap((sid) => SEASON_BOARDS[sid].slice(-2).map((id, i) => [id, 10 + i]))),
  // Part 3b: 2018-12 .. 2019-04 the last three boards are the Tier 11 / 12 / 13 Bonus
  ...Object.fromEntries([4000, 4100, 4200, 4300, 4400].flatMap((sid) => SEASON_BOARDS[sid].slice(-3).map((id, i) => [id, 11 + i]))),
};
const CORNER_FREE = (a) => [a.spCol0[0], a.spCol0[1], a.spCol1[0], a.spCol1[1]].every((v) => !v);
// Board card pictures img/sphere_incentive/<sphereBoardId>.png (client Select_Base layer, docs/notes/coliseum.md «Board card
// pictures»): b16 = the worldwide 2016 file of the same id (6★ Cid); every other served board = the khuxwiki «Preview - <board>»
// picture placed on the 306x306 card where the original board screenshot draws it (native size, no resampling; private files
// in --loc img/sphere_incentive_coli/). The 2016 bundle 2200002 (Scrooge alone) is not what the worldwide board showed: the
// screenshot has Scrooge with Cid, Chip and Dale, so 2200002 uses the wiki picture too. Written to game_data/colosseum_board_art.tsv
// for the served boards, imported by build-resources.ps1 like the raid / event board cards.
// Part 2 (Task 4, recon/tools/coliseum_board_cards.py, the method as a tool): jp:<file> = the JP 4.3.1 card of the same avatar set
// when it fits the worldwide board screenshot AND the wiki preview is a cut of it (difference 0.00: the same picture); the four
// JP twins are Summer Mickey / Minnie and Mushroom Hunt M / F. Vampire M / F (JP 2200045 / 2200046: no bat wings on the JP
// cards), Ninja and Kunoichi (JP 2200025 / 2200026: other pictures) and every board without a JP candidate: loc (the wiki
// preview at native size, placed as the screenshot shows it). A board missing here is loc.
// Part 3 Task 4: the cards prepared ahead with the same method (private board_art_all.json): JP twins KH Dale M / F (accepted by the
// user 26-11), Buzz Cut, Trick or Treat II, Natural / Long Side Tails, Blue Reinstar; every other Part 3 board loc. PENDING_ART =
// boards whose card waits for the user's review (no fitting picture yet): no line in the art list, so the client keeps the default
// card slot and the Catalog its placeholder; give the board a BOARD_ART value and drop it from PENDING_ART once approved.
const BOARD_ART = { 2200001: 'b16', 2210037: 'jp:2200037.png', 2210038: 'jp:2200038.png', 2210040: 'jp:2200041.png', 2210041: 'jp:2200042.png',
  2210067: 'jp:2200017.png', 2210068: 'jp:2200018.png', 2210079: 'jp:2200095.png', 2210080: 'jp:2200096.png', 2210087: 'jp:2200105.png',
  2210088: 'jp:2200106.png', 2210091: 'jp:2200110.png', 2210092: 'jp:2200111.png', 2210095: 'jp:2200115.png',
  ...Object.fromEntries([2210069, 2210070, 2210071, 2210072, 2210073, 2210074, 2210075, 2210076, 2210077, 2210078, 2210081, 2210082, 2210083, 2210084, 2210085, 2210086, 2210089,
    2210090, 2210093, 2210094, 2210096, 2210097, 2210098, 2210099, 2210100, 2210101, 2210102, 2210103, 2210104, 2210105, 2210106].map((id) => [id, 'loc'])),
  // Part 3b Task 4 (user-approved cards, private board_art_all.json): 2210107 .. 127 loc (the wiki preview placed as on the board
  // screenshot), 2210128 .. 150 the JP cards of the same pictures; Tier 11 / 12 / 13 Bonus = JP 2200169 / 170 / 171
  ...Object.fromEntries(Array.from({ length: 21 }, (_, i) => [2210107 + i, 'loc'])),
  2210128: 'jp:2200168.png', 2210129: 'jp:2200169.png', 2210130: 'jp:2200170.png', 2210131: 'jp:2200172.png', 2210135: 'jp:2200176.png',
  2210139: 'jp:2200180.png', 2210143: 'jp:2200184.png', 2210147: 'jp:2200188.png',
  ...Object.fromEntries([2210132, 2210136, 2210140, 2210144, 2210148].flatMap((b) => [[b, 'jp:2200169.png'], [b + 1, 'jp:2200170.png'], [b + 2, 'jp:2200171.png']])),
  // Part 4 Task 5 (private board_art_all.json, PART4_AUDIT 4b): the avatar board = the JP card of the same month's block (fit 3.7 .. 7.0
  // on the board screenshots, wiki preview = the same picture), 2019-07 / 2020-10 the wiki preview (no JP block: loc), 2020-01 the
  // hand-made card (loc, approved 26-11); 2021-03 .. 06 the JP cards 2200302 / 307 / 312 / 317 (fit 3.81 / 4.49 on layouts 30 / 31,
  // as good as the twins above). Chip / Dale / the skill board: the fixed JP 2200194 / 195 / 196; Huey & Dewey & Louie: loc (the
  // wiki preview, as the user-approved list board_art_all.json has it for all 26 months).
  ...Object.fromEntries(Object.entries(SEASON_BOARDS).filter(([sid]) => sid >= 4500).flatMap(([sid, [av, hdl, chip, dale, skill]], i) => {
    const jp = { 4500: 2200192, 4600: 2200197, 4800: 2200207, 4900: 2200212, 5000: 2200217, 5100: 2200222, 5200: 2200227, 5400: 2200237, 5500: 2200242, 5600: 2200247,
      5700: 2200252, 5800: 2200257, 5900: 2200262, 6000: 2200267, 6100: 2200272, 6300: 2200282, 6400: 2200287, 6500: 2200292, 6600: 2200297, 6700: 2200302,
      6800: 2200307, 6900: 2200312, 7000: 2200317 }[sid];
    return [[av, jp ? `jp:${jp}.png` : 'loc'], [hdl, 'loc'], [chip, 'jp:2200194.png'], [dale, 'jp:2200195.png'], [skill, 'jp:2200196.png']];
  })) };
// Mango Sweetie M / F 2210075 / 076 and Illusionist M / F 2210083 / 084: loc cards rebuilt from the small (144 px) wiki picture,
// approved by the user 26-11; no board waits for its card now
const PENDING_ART = new Set();
function artLines(boardIds) {
  const head = ['# Coliseum Board card pictures, written by server/make-colosseum.js (BOARD_ART).',
    '# Columns as in originals.tsv. b16 = the worldwide 2016 file of the same id; jp = the JP 4.3.1 card of the same picture (another id);'
    + ' loc = the khuxwiki card picture placed as on the original board screenshot.'];
  const line = (id) => {
    const art = BOARD_ART[id] || 'loc';
    if (art === 'b16') return `img/sphere_incentive/${id}.png\tb16`;
    if (art.startsWith('jp:')) return `img/sphere_incentive/${id}.png\tjp\timg/sphere_incentive/${art.slice(3)}`;
    return `img/sphere_incentive/${id}.png\tloc\t=img/sphere_incentive_coli/${id}.png`;
  };
  return [...head, ...boardIds.filter((id) => !PENDING_ART.has(id)).map(line)].join('\n') + '\n';
}
// Coliseum Catalog banner (Task 6; user 25-11: the first catalog banner of the Events tab): evStage CATALOG_EV, eventType 0,
// Details -> CATALOG_URL (colosseum-pages.js), a tap opens the Training Grounds quest CATALOG_STAGE of make-special (the stage of
// the Raid and Event Catalog banners too); the card game_data/colosseum_img/6000.png (recon/tools/make_special_banners.py
// --section colosseum). After a change of the cards bump COLOSSEUM_IMG_VERSION, then the master revision.
// CATALOG_IMG: the banner's file colosseum_img/<CATALOG_IMG>.png (make_special_banners.py COLOSSEUM_CATALOG_IMG), not <CATALOG_EV>.png:
// the season cards are <colosseumStageId>.png and the 2020-08 season is 6000 (its card overwrote the banner until 06-12; version 4)
const CATALOG_EV = 6000, CATALOG_STAGE = 970000, CATALOG_URL = '/web/colosseum/catalog', COLOSSEUM_IMG_VERSION = 4, CATALOG_IMG = 'catalog';
const RANGES = {
  colosseumStage: ['colosseumStageId', 1, 9999], colosseum: ['colosseumId', 1, 99999],
  stage: ['id', 81001, 81999], // stageKind 3, stageId YYYYMMNN
  ranking: ['rankingId', 4000, 4099], rankingReward: ['rankingRewardId', 30000, 39999],
  sphere: ['sphereBoardId', 2200001, 2399999], sphereArray: ['arryId', 2200001, 2399999], sphereMasu: ['masuId', 2200001, 2399999], // 2310163 .. 182 = 2021-03 .. 06
};
// Coliseum enemy ids: the variants (20000 + base id, later 21xxx/22xxx) and the revamp's own 6xxxx ids (Part 4: 60000-62999)
const ENEMY_RANGES = [[20000, 29999], [60000, 62999]];
const TABLES = ['colosseumStage', 'colosseum', 'stage', 'enemy', 'ranking', 'rankingReward', 'sphere', 'sphereArray', 'sphereMasu'];

// threshold curve (see the comment block above)
const TOP_RANK = 10, TOP_ROUND = 257, BORDER_RANK = 38080, BORDER_ROUND = 110, CURVE_FINITE = 110;
const SLOPE = (TOP_ROUND - BORDER_ROUND) / (Math.log10(BORDER_RANK) - Math.log10(TOP_RANK));
const cutoffRound = (rank, finiteRounds) =>
  Math.max(1, Math.round(TOP_ROUND - SLOPE * (Math.log10(rank) - Math.log10(TOP_RANK)) - (CURVE_FINITE - finiteRounds)));
// the 2017 era curve (Part 3 Task 5, see the comment block): the season-end points of private CUTOFFS_2017.md (its «fit» rows, same
// order), [month, rank, global round, reddit id]; a least-squares fit of log10(round) on log10(rank)
const ERA17_POINTS = [
  ['2017-05', 10200, 313, '6e01rg'], ['2017-05', 99, 788, '6f291y'], ['2017-05', 101, 842, '6f291y'], ['2017-05', 196, 695, '6f291y'],
  ['2017-06', 1000, 655, '6o1ra2'], ['2017-06', 459, 684, '6o1ra2'],
  ['2017-07', 991, 796, '6qhit7'], ['2017-07', 10000, 410, '6qhit7'], ['2017-07', 5500, 503, '6qhit7'], ['2017-07', 8200, 443, '6qhit7'],
  ['2017-09', 100, 1578, '73i23q'],
  ['2017-10', 100, 1814, '7aafnf'], ['2017-10', 1000, 1351, '7aafnf'], ['2017-10', 2500, 1031, '7aafnf'], ['2017-10', 10000, 722, '7aafnf'],
  ['2017-11', 100, 4283, '7gtzkx'], ['2017-11', 1000, 3222, '7gtzkx'], ['2017-11', 2500, 2677, '7gtzkx'], ['2017-11', 10000, 2158, '7gtzkx'],
  ['2017-12', 100, 2716, '7p6gif'], ['2017-12', 1000, 2222, '7p6gif'], ['2017-12', 2500, 1953, '7p6gif'], ['2017-12', 10000, 1397, '7p6gif'],
];
// least squares of log10(round) on log10(rank) over points (form 'semilog', Part 4: of round on log10(rank)); slope b fixed when given
// (then only the intercept: the mean)
function logFit(points, fixedB, form = 'loglog') {
  const xs = points.map((p) => Math.log10(p[1])), ys = points.map((p) => (form === 'semilog' ? p[2] : Math.log10(p[2]))), n = xs.length;
  const mx = xs.reduce((s, v) => s + v, 0) / n, my = ys.reduce((s, v) => s + v, 0) / n;
  const b = fixedB !== undefined ? fixedB : xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  return { a: my - b * mx, b };
}
// a threshold curve: round(rank) on the fit to fitRank, log-linear from there to 1 round at players (every ranked player inside), at most
// maxRound (the revamp: 4,000 rounds served, no endless tier), at least floor[1] for a rank <= floor[0] (ERA19: everyone in the top 1,000
// cleared into Tier 11); label «fitted» for a rank inside [lo, hi] (the ranks of the month's own points behind it), else «interpolated»; an
// era curve given to a month without points, or an assumed month curve (fitted false), is «interpolated» everywhere (Part 3b final review #11)
// ERA17_FIT_RANK = the last bracket edge of the fitted range (the era points reach 10,200); ERA17_PLAYERS = ranked players a month: the
// defaults of makeEra
const ERA17_FIT_RANK = 10000, ERA17_PLAYERS = 100000;
// guardB (a month curve: the era slope): outside [lo, hi] the month's own fit is not extrapolated; the curve goes on with the era
// slope from the fitted value at the nearest edge (re-review 26-11: 2017-07's own slope -0.28 from ranks 991 .. 10,000 gave 1,527
// at rank 100, the guard gives ~1,130); inside [lo, hi] the own fit is unchanged. form 'semilog': round = a + b x log10(rank)
function eraCurve(a, b, lo, hi, guardB, { fitRank = ERA17_FIT_RANK, players = ERA17_PLAYERS, maxRound = Infinity, fitted = true, form = 'loglog', floor = null } = {}) {
  const semi = form === 'semilog';
  const fit = (rank) => (semi ? a + b * Math.log10(rank) : 10 ** (a + b * Math.log10(rank)));
  const from = (edge, rank) => (semi ? fit(edge) + guardB * Math.log10(rank / edge) : fit(edge) * (rank / edge) ** guardB);
  const curve = guardB === undefined ? fit : (rank) => (rank < lo ? from(lo, rank) : rank > hi ? from(hi, rank) : fit(rank));
  const top = Math.round(curve(fitRank));
  const raw = (rank) => (rank >= players ? 1 : rank <= fitRank ? Math.round(curve(rank))
    : Math.max(1, Math.round(top - (top - 1) * Math.log10(rank / fitRank) / Math.log10(players / fitRank))));
  const round = (rank) => Math.min(maxRound, floor && rank <= floor[0] ? Math.max(floor[1], raw(rank)) : raw(rank));
  return { a, b, curve, round, label: (rank) => (fitted && rank >= lo && rank <= hi ? 'fitted' : 'interpolated') };
}
// per-month calibration (controller ruling 26-11): a month with its own season-end points gets its own curve; both parameters when
// its points span at least monthSpan decades of rank (default 1), else the era slope and its own intercept; the other months the era curve
const ERA17_MONTH_SPAN = 1;
// the era object of a points table: the era curve (least squares over all points) and a month curve for every month that has points;
// `of(colosseumStageId)` = the month's curve, else an assumed curve, else the era curve, null outside the era's seasons [lo, hi]. Options
// (Part 3b final review #9): tolerance / monthTolerance (the stated fit tolerances, x / ÷), fitRank (the end of the fitted range, 10,000),
// players (1 round at this rank: a number, or month -> number), monthSpan (decades of rank for an own slope, 1), maxRound (the most rounds a
// season serves, no cap by default). Part 4: form ('loglog' default, 'semilog' round = a + b x log10(rank)), slope (a stated era slope instead of
// the least-squares one), eraMonth (the era curve = that month's own fit instead of the fit over all points), floor ([rank, round]: no
// threshold of a rank <= rank below round), assumed ({month: {rank, round} | {shift}}: a month without points of its own on the era slope
// through an assumed value, or the era curve shifted by `shift` rounds; always «interpolated»)
function makeEra(points, lo, hi, { tolerance, monthTolerance, fitRank = ERA17_FIT_RANK, players = ERA17_PLAYERS, monthSpan = ERA17_MONTH_SPAN, maxRound = Infinity,
  form = 'loglog', slope, eraMonth, floor = null, assumed = {} } = {}) {
  const seasons = new Map(SEASONS.filter((s) => s.colosseumStageId >= lo && s.colosseumStageId <= hi).map((s) => [s.colosseumStageId, s.month]));
  const playersOf = typeof players === 'function' ? players : () => players;
  const opts = (month) => ({ fitRank, players: playersOf(month), maxRound, form, floor });
  const ofMonth = (m) => points.filter((p) => p[0] === m);
  const { a, b } = eraMonth ? logFit(ofMonth(eraMonth), undefined, form) : logFit(points, slope, form);
  const lo0 = Math.min(...points.map((p) => p[1]));
  const eraFor = (month) => eraCurve(a, b, lo0, fitRank, undefined, { ...opts(month), fitted: false });
  const first = [...seasons.values()][0], era = eraFor(first);
  const eras = new Map([...seasons.values()].map((m) => [m, playersOf(m) === playersOf(first) ? era : eraFor(m)]));
  const months = {};
  for (const m of [...new Set(points.map((p) => p[0]))]) {
    const pts = ofMonth(m), ranks = pts.map((p) => p[1]);
    const both = Math.log10(Math.max(...ranks) / Math.min(...ranks)) >= monthSpan;
    const f = logFit(pts, both ? undefined : b, form);
    months[m] = { ...eraCurve(f.a, f.b, Math.min(...ranks), Math.max(...ranks), b, opts(m)), method: both ? 'own fit' : 'era slope, own intercept', points: pts };
  }
  const assumedCurves = Object.fromEntries(Object.entries(assumed).map(([m, v]) => {
    const ia = v.shift !== undefined ? a + v.shift : form === 'semilog' ? v.round - b * Math.log10(v.rank) : Math.log10(v.round) - b * Math.log10(v.rank);
    return [m, { ...eraCurve(ia, b, lo0, fitRank, undefined, { ...opts(m), fitted: false }), method: v.shift !== undefined ? `era curve ${v.shift > 0 ? '+' : ''}${v.shift}` : `era slope through rank ${v.rank} / ${v.round}`, assumed: v }];
  }));
  return { seasons, points, a, b, form, curve: era.curve, round: era.round, label: era.label, tolerance, months, assumed: assumedCurves, monthTolerance,
    of: (colosseumStageId) => (seasons.has(colosseumStageId) ? months[seasons.get(colosseumStageId)] || assumedCurves[seasons.get(colosseumStageId)] || eras.get(seasons.get(colosseumStageId)) : null) };
}
const ERA17 = makeEra(ERA17_POINTS, 2100, 3100, { tolerance: 2.85, monthTolerance: 1.15 });
// the 2018-04 .. 2019-04 era (Part 3b Task 5, private CUTOFFS_2018.md): [month, rank, global round, reddit id]; only the season-end /
// late-month points (the module comment lists which of the 34 recorded rows are fitted and why); global round = 1,570 + the round of
// the 999-round tier stated (the rounds before T16)
const ERA18_POINTS = [
  ['2018-04', 4068, 1840, '8g8ebk'],
  ['2018-06', 10000, 2120, '8vj3yy'], ['2018-06', 10000, 2070, '8un0ma'], ['2018-06', 1395, 3396, '8uyc6n'], ['2018-06', 230, 4567, '8un0ma'],
  ['2019-04', 100, 4575, 'bhctoi'],
];
const ERA18 = makeEra(ERA18_POINTS, 3200, 4400, { tolerance: 1.3, monthTolerance: 1.15 });
// the revamp eras (Part 4 Task 6, private CUTOFFS_2019.md; see the module comment): [month, rank, global round, reddit post/comment id];
// season-end / late points only, global round = enemy level = the rounds before the tier + the round (T11 R1 = 3,201)
const ERA19_POINTS = [
  ['2019-07', 1700, 3201, 'cinl15/evch8n1'],
  ['2019-12', 300, 3274, 'ei0c5c/fcmvg24'], ['2019-12', 500, 3272, 'ei0c5c/fcmsnlh'], ['2019-12', 1000, 3254, 'ei0c5c/fcnu3h5'], ['2019-12', 1885, 3245, 'ei0c5c/fcnbxa9'],
];
const ERA19 = makeEra(ERA19_POINTS, 4500, 5600, { tolerance: 1.02, monthTolerance: 1.01, form: 'semilog', eraMonth: '2019-12', monthSpan: 0.5,
  fitRank: 2000, players: 32000, maxRound: 4000, floor: [1000, 3201] });
// 2020-05 .. 2021-06: ranked players a month, assumed (CUTOFFS_2019.md: 24,000 / 18,000 / 13,000 in 2020-05 / 10 / 2021-01, log-linear between,
// the last step carried on to 2021-04, under 9,000 in 2021-05 / 06 (no3sn8)), rounded to 100
const ERA20_PLAYERS = { '2020-05': 24000, '2020-06': 22700, '2020-07': 21400, '2020-08': 20200, '2020-09': 19100, '2020-10': 18000, '2020-11': 16200,
  '2020-12': 14500, '2021-01': 13000, '2021-02': 11700, '2021-03': 10500, '2021-04': 9400, '2021-05': 9000, '2021-06': 9000 };
const ERA20_POINTS = [['2020-12', 2600, 3500, 'kmnckz']];
const ERA20 = makeEra(ERA20_POINTS, 5700, 7000, { tolerance: 1.01, monthTolerance: 1.01, form: 'semilog', slope: -106, fitRank: 2600,
  players: (m) => ERA20_PLAYERS[m], maxRound: 4000, assumed: {
    ...Object.fromEntries(['2020-05', '2020-06', '2020-07', '2020-08'].map((m) => [m, { rank: 1000, round: 3285 }])),
    ...Object.fromEntries(['2020-09', '2020-10'].map((m) => [m, { rank: 1000, round: 3365 }])),
    ...Object.fromEntries(['2021-01', '2021-02', '2021-03', '2021-04'].map((m) => [m, { shift: 250 }])) } });
// the era registry (Part 3b final review #8): the curve of a season = the curve of the first era that holds it
const ERAS = [ERA17, ERA18, ERA19, ERA20];
const eraOf = (colosseumStageId) => ERAS.map((e) => e.of(colosseumStageId)).find(Boolean);

let schemaCache = null;
const schema = () => schemaCache || (schemaCache = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'recon', 'out', 'master_types_ww431.json'), 'utf8')));

// a row of the 4.3.1 schema from a 1.1.3 row: arrays cut at their valid count (valid: {field: n}) and padded to the
// schema length with 0 / '', fields missing from the 1.1.3 row from dflt or 0 / ''
function schemaRow(table, r, valid = {}, dflt = {}) {
  const out = {};
  for (const [f, t] of schema()[table]) {
    const arr = /\[(\d+)\]$/.exec(t), str = t.startsWith('string'), zero = str ? '' : 0;
    if (arr) {
      const n = +arr[1], keep = valid[f] === undefined ? n : valid[f], src = Array.isArray(r[f]) ? r[f] : [];
      out[f] = Array.from({ length: n }, (_, i) => (i < keep && i < src.length ? src[i] : zero));
    } else out[f] = r[f] !== undefined ? r[f] : dflt[f] !== undefined ? dflt[f] : zero;
  }
  return out;
}
const validFor = (fields, n) => Object.fromEntries(fields.map((f) => [f, n || 0]));

const REWARD4 = ['rewardType', 'rewardId', 'rewardAssignType', 'rewardSkillId', 'rewardSkillLv', 'rewardNum'];
const STAGE_REWARD = ['stageRewardType', 'stageRewardId', 'stageRewardAssignType', 'stageRewardSkillId', 'stageRewardSkillLv', 'stageRewardNum'];
const RANK_REWARD = ['type', 'id', 'skillType', 'skillId', 'skillLv', 'burstUpperNumber', 'num'];
const STAGE_VALID = [
  ['validBeforeDrama', ['beforeDramaId', 'beforeDramaType']], ['validAfterDrama', ['afterDramaId', 'afterDramaType']],
  ['validClearGetItem', ['clearGetItemType', 'clearGetItemId', 'clearGetAssignSkillType', 'clearGetAssignSkillId', 'clearGetAssignSkillLv', 'clearGetItemNum']],
  ['validSubmission', ['submissionRequire', 'submissionName', 'submissionDataType', 'submissionIdType', 'submissionId', 'submissionNum', 'submissionRewardType',
    'submissionItemId', 'submissionSkillType', 'submissionSkillId', 'submissionSkillLv', 'submissionItemNum']],
];
const ENEMY_VALID = [
  ['validGrowth', ['baseLv', 'hp', 'attack', 'defense', 'exp', 'money', 'raidPoint', 'lux', 'score']],
  ['validUrgency', ['urgency', 'urgencyValue', 'urgencyFrequency', 'urgencySkillId']],
  ['validSkill', ['skillId', 'skillRequire', 'skillRequireArg', 'skillOdds']],
];
const validMap = (r, spec) => Object.assign({}, ...spec.map(([k, fields]) => validFor(fields, r[k])));
// fields the 1.1.3 stage rows lack, as our other stage rows have them
const STAGE_DEFAULTS = { hardmodeName: 'strDummy', hardmodeComparison: 1 };

const byKey = (key) => (a, b) => a[key] - b[key];

// a ReLux tier row with its type-3 reward ids mapped to ours (RELUX_MEDAL); with masterMedalIds (our medal master) an id that is
// neither mapped nor in it stops the build
// the same mapping for a board's cells (sphereMasu: rewardSelect 3 = medal, rewardId the medal): 90135 -> Magic Broom 300948
function reluxCellMedals(m, masterMedalIds, boardId) {
  const r = { ...m, rewardId: [...m.rewardId] };
  m.rewardSelect.forEach((sel, i) => {
    if (sel !== 3) return;
    if (!RELUX_MEDAL[m.rewardId[i]]) {
      if (masterMedalIds && !masterMedalIds.has(m.rewardId[i])) throw new Error(`colosseum: board ${boardId} cell ${i} pays medal ${m.rewardId[i]}, not in our medal master and not mapped (RELUX_MEDAL)`);
      return;
    }
    r.rewardId[i] = RELUX_MEDAL[m.rewardId[i]];
    if (masterMedalIds && !masterMedalIds.has(r.rewardId[i])) throw new Error(`colosseum: board ${boardId} cell ${i} pays medal ${r.rewardId[i]} (mapped), not in our medal master (build it with KHUX_MEDALS_ALL=1)`);
  });
  return r;
}
function reluxMedals(t, masterMedalIds, month) {
  if (!(t.validReward > 0)) return t;
  const r = { ...t, rewardId: [...t.rewardId] };
  for (let i = 0; i < t.validReward; i++) {
    if (t.rewardType[i] !== 3) continue;
    const id = t.rewardId[i];
    if (RELUX_MEDAL[id]) r.rewardId[i] = RELUX_MEDAL[id];
    else if (masterMedalIds && !masterMedalIds.has(id)) throw new Error(`colosseum: ${month}: tier ${t.colosseumId} pays medal ${id}, not in our medal master and not mapped (RELUX_MEDAL)`);
  }
  if (masterMedalIds) for (let i = 0; i < t.validReward; i++) {
    if (r.rewardType[i] === 3 && !masterMedalIds.has(r.rewardId[i])) throw new Error(`colosseum: ${month}: tier ${t.colosseumId} pays medal ${r.rewardId[i]} (mapped), not in our medal master (build it with KHUX_MEDALS_ALL=1)`);
  }
  return r;
}

function tierRow(r) {
  const row = schemaRow('colosseum', r, validFor(REWARD4, r.validReward));
  if (!row.validStageReward) for (const f of STAGE_REWARD) row[f] = 0;
  return row;
}

// brackets lowest first (ranked-rewards.js order), rewards cut at validReward
function bracketsOf(rewardRows) {
  return [...rewardRows].sort((a, b) => b.startRank - a.startRank).map((r) => ({
    startRank: r.startRank, endRank: r.endRank,
    rewards: Array.from({ length: r.validReward }, (_, i) => ({ type: r.type[i], id: r.id[i], num: r.num[i], skillType: r.skillType[i], skillId: r.skillId[i], skillLv: r.skillLv[i] })),
  }));
}
// thresholds of a season (finiteRounds = rounds before its first endless tier), one per bracket, lowest first
// a bracket reaching EVERYONE (2016-05: ranks to 5,000,000 and 10,000,000) was open to every ranked player: one round
const EVERYONE = 1000000;
// colosseumStageId of an era season (ERAS): its own curve (Part 3 Task 5, Part 3b Task 5, Part 4 Task 6), the finite-round shift does not apply
const thresholdsOf = (brackets, finiteRounds, colosseumStageId, c = eraOf(colosseumStageId)) => brackets.map((b) => (c
  ? { startRank: b.startRank, endRank: b.endRank, score: c.round(b.endRank), label: c.label(b.endRank) }
  : { startRank: b.startRank, endRank: b.endRank, score: b.endRank >= EVERYONE ? 1 : cutoffRound(b.endRank, finiteRounds), label: 'interpolated' }));
// {brackets, thresholds} of a season from its tier rows and the rankingReward rows of its ranking (master or 1.1.3); the era from
// the tier rows' colosseumStageId
function rankedOf(tierRows, rewardRows) {
  const tiers = [...tierRows].sort(byKey('round'));
  // the rounds before the first endless (999-round) tier (Part 3: the later 999-round tiers served too do not move the curve)
  const endless = tiers.findIndex((t) => t.arrivalStageCount >= ENDLESS);
  const finite = tiers.slice(0, endless < 0 ? tiers.length : endless).reduce((n, t) => n + t.arrivalStageCount, 0);
  const brackets = bracketsOf(rewardRows);
  return { brackets, thresholds: thresholdsOf(brackets, finite, tiers.length ? tiers[0].colosseumStageId : 0) };
}

// Pure: src = the 1.1.3 tables {colosseumStage, colosseum, stage, enemy, ranking, rankingReward, sphere, sphereArray,
// sphereMasu} + masterEnemyIds (ids already in our master) + relux (readRelux, for the 'relux' seasons). -> rows per table +
// ranked {colosseumStageId: {brackets, thresholds}}.
function seasonRows(src, seasons = SEASONS) {
  const out = Object.fromEntries(TABLES.map((t) => [t, []]));
  out.ranked = {};
  out.pending = []; // seasons skipped whole (SEASONS pending: the enemies are not settled yet): {month, colosseumStageId, pending}
  const findIn = (from, label) => (table, key, id, what) => {
    const r = ((from || {})[table] || []).find((x) => x[key] === id);
    if (!r) throw new Error(`colosseum: ${what}: ${label} ${table} ${id} missing`);
    return r;
  };
  const find = findIn(src, '1.1.3');
  const clone = (r) => JSON.parse(JSON.stringify(r));
  // the next free stage id: after the 1.1.3 Coliseum stage rows (stage rows the sources lack, see the comment block)
  let nextStageId = Math.max(RANGES.stage[1] - 1, ...(src.stage || []).filter((r) => r.stageKind === 3 && r.id >= RANGES.stage[1] && r.id <= RANGES.stage[2]).map((r) => r.id)) + 1;
  // the template stage row at set position i (STAGE_TEMPLATE, see the comment block)
  const templateStage = (i, what) => {
    const t = (src.colosseumStage || []).find((x) => x.colosseumStageId === STAGE_TEMPLATE);
    const st = t && i < t.validStage && (src.stage || []).find((x) => x.stageId === t.stageId[i] && x.stageKind === 3);
    if (!st) throw new Error(`colosseum: ${what}: no 1.1.3 stage row of season ${STAGE_TEMPLATE} at position ${i + 1} (stage template)`);
    return schemaRow('stage', st, validMap(st, STAGE_VALID), STAGE_DEFAULTS);
  };
  for (const s of seasons) {
    if (s.pending) { out.pending.push({ month: s.month, colosseumStageId: s.colosseumStageId, pending: s.pending }); continue; }
    const id = s.colosseumStageId, relux = s.source === 'relux';
    if (relux && !src.relux) throw new Error(`colosseum: ${s.month}: the ReLux season extract is not loaded`);
    const from = relux ? findIn(src.relux, 'ReLux') : find;
    const cs = from('colosseumStage', 'colosseumStageId', id, s.month);
    const all = ((relux ? src.relux : src).colosseum || []).filter((t) => t.colosseumStageId === id && t.colosseumId >= cs.headColosseumId && t.colosseumId <= cs.termColosseumId)
      .sort(byKey('colosseumId'));
    if (all.length !== cs.termColosseumId - cs.headColosseumId + 1) throw new Error(`colosseum: ${s.month}: tier rows ${cs.headColosseumId}-${cs.termColosseumId} incomplete`);
    // the tiers served (user 26-11, Coliseum Part 3): every row inside head..term of a relux season, the 999-round tiers after the
    // first one too (each with its own rewards, as the source); the 1.1.3 seasons keep their rows up to the first endless tier
    // (= head..term on every 1.1.3 row served)
    const endless = all.findIndex((t) => t.arrivalStageCount >= ENDLESS);
    // a 0-round row inside head..term is the end marker of the source (2018-08 .. 2019-04): never served (Part 3b)
    // the revamp (Part 4): a tier row with AP > 0 is not served (the designer wall T19), the last tier served is finite
    const tiers = relux ? all.filter((t) => t.arrivalStageCount > 0 && !(id >= REVAMP_FIRST && t.ap > 0)) : endless < 0 ? all : all.slice(0, endless + 1);
    if (!tiers.length) throw new Error(`colosseum: ${s.month}: no tier with rounds`);
    for (const t of tiers) {
      for (let i = 0; i < (t.validReward || 0); i++) {
        if (t.rewardType[i] === 17 && t.rewardNum[i] > COIN_MAX) throw new Error(`colosseum: ${s.month}: tier ${t.colosseumId} pays ${t.rewardNum[i]} coins (an x100 artefact?)`);
      }
    }
    const row = schemaRow('colosseumStage', cs, { stageId: cs.validStage });
    Object.assign(row, { openDate: START, closeDate: END, rankingCloseDate: END, termColosseumId: tiers[tiers.length - 1].colosseumId });
    if (s.genStages) {
      const gen = GEN_STAGE_IDS(s.month);
      if (cs.validStage !== gen.length) throw new Error(`colosseum: ${s.month}: ${cs.validStage} stages, the generated set has ${gen.length}`);
      row.stageId = row.stageId.map((v, i) => (i < gen.length ? gen[i] : v));
    }
    if (COPY_STAGES[s.month]) {
      const cp = COPY_STAGE_IDS(s.month);
      if (cs.validStage !== cp.length) throw new Error(`colosseum: ${s.month}: ${cs.validStage} stages, the copied set has ${cp.length}`);
      row.stageId = row.stageId.map((v, i) => (i < cp.length ? cp[i] : v));
    }
    out.colosseumStage.push(row);
    const tierRows = tiers.map((t) => tierRow(relux ? reluxMedals(t, src.masterMedalIds, s.month) : t));
    out.colosseum.push(...tierRows);
    const stages = [];
    for (let i = 0; i < cs.validStage; i++) {
      const st = (src.stage || []).find((x) => x.stageId === cs.stageId[i]); // the 1.1.3 row of the original stage
      let r;
      if (st) {
        if (st.stageKind !== 3) throw new Error(`colosseum: ${s.month}: stage ${cs.stageId[i]} is not a Coliseum stage`);
        r = schemaRow('stage', st, validMap(st, STAGE_VALID), STAGE_DEFAULTS);
      } else if (relux) {
        r = Object.assign(templateStage(i, s.month), { id: nextStageId++, name: 'strDummy' });
      } else throw new Error(`colosseum: ${s.month}: 1.1.3 stage ${cs.stageId[i]} missing`);
      r.stageId = row.stageId[i];
      stages.push(r);
    }
    out.stage.push(...stages);
    let rkRow, rewards;
    if (!relux) {
      const rk = find('ranking', 'rankingId', cs.rankingId, s.month);
      rkRow = Object.assign(schemaRow('ranking', rk), { startDatetime: START, endDatetime: END });
      rewards = (src.rankingReward || []).filter((r) => r.rankingRewardId >= rk.startRank && r.rankingRewardId <= rk.endRank)
        .map((r) => schemaRow('rankingReward', r, validFor(RANK_REWARD, r.validReward)));
      if (!rewards.length) throw new Error(`colosseum: ${s.month}: ranking ${rk.rankingId} has no rankingReward rows (the client's Rewards button would crash)`);
    } else {
      // own ranking row (RANKING_ROW) and the rewards of RELUX_RANKING, ids in the season's block
      const base = REWARD_BASE + (cs.rankingId - REWARD_FIRST_RANKING) * REWARD_BLOCK, n = (RELUX_RANKING[id] || { edges: BRACKETS8 }).edges.length;
      if (cs.rankingId < REWARD_FIRST_RANKING || n > REWARD_BLOCK || base + n - 1 > RANGES.rankingReward[2]) throw new Error(`colosseum: ${s.month}: no reward id block for ranking ${cs.rankingId}`);
      rkRow = schemaRow('ranking', { ...clone(RANKING_ROW), rankingId: cs.rankingId, startRank: base, endRank: base + n - 1, startDatetime: START, endDatetime: END });
      rewards = reluxRewardRows(id, base);
    }
    out.ranking.push(rkRow);
    out.rankingReward.push(...rewards);
    out.ranked[id] = rankedOf(tierRows, rewards);
    // the boards: the 1.1.3 rows (dated: the month checked) or the ReLux board extract (undated: the month is SEASON_BOARDS)
    for (const boardId of SEASON_BOARDS[id] || []) {
      const b = from('sphere', 'sphereBoardId', boardId, s.month);
      if (b.type !== 3 || (!relux && String(b.startDatetime).slice(0, 7) !== s.month)) throw new Error(`colosseum: board ${boardId} (type ${b.type}, ${b.startDatetime}) is not a Coliseum board of ${s.month}`);
      const arr = from('sphereArray', 'arryId', b.arryId, `board ${boardId}`), masu = reluxCellMedals(from('sphereMasu', 'masuId', b.masuId, `board ${boardId}`), relux ? src.masterMedalIds : null, boardId);
      const grid = Object.assign(schemaRow('sphereArray', arr), { arryId: boardId });
      if (grid.spCol4[0] !== 1000) throw new Error(`colosseum: board ${boardId}: START is not at row 4 column 0`);
      if (!CORNER_FREE(grid)) throw new Error(`colosseum: board ${boardId}: a cell in the top-left 2 x 2 corner (under the board picture)`);
      out.sphere.push(Object.assign(schemaRow('sphere', b), { arryId: boardId, masuId: boardId, detailUrl: '', startDatetime: START, endDatetime: END }));
      out.sphereArray.push(grid);
      out.sphereMasu.push(Object.assign(schemaRow('sphereMasu', masu), { masuId: boardId, sphereBoardId: boardId }));
    }
  }
  for (const [t, keys] of [['stage', ['id', 'stageId']], ['ranking', ['rankingId']], ['rankingReward', ['rankingRewardId']]]) {
    for (const k of keys) {
      const seen = new Set();
      for (const r of out[t]) { if (seen.has(r[k])) throw new Error(`colosseum: ${t} ${k} ${r[k]} served twice`); seen.add(r[k]); }
    }
  }
  enemyRows(src, out);
  for (const [t, [key]] of Object.entries(RANGES)) out[t].sort(byKey(key));
  return out;
}

// HP of a Coliseum variant at LV 300 = 3 x its base, at LV 999 = 40/11 x its own LV 300 (the variant rule, see enemyRows)
const RULE_HP300 = 3, RULE_HP999 = 40 / 11;
// the variant row of `id` from its base row (id - 20000) by the variant rule, null when the base has no LV 300 and LV 999 knots or
// a knot between them (the rule is proven on knots 1/35/100/300/999 only)
// base ids whose rows of OUR master (not 1.1.3 / raw ReLux) the user approved as the base of a variant rule row; empty on purpose
const MASTER_BASE_APPROVED = [];
function ruleRow(id, base) {
  const n = base.validGrowth || 0, keep = [];
  for (let i = 0; i < n; i++) if (base.baseLv[i] <= 999) keep.push(i);
  const lv = keep.map((i) => base.baseLv[i]);
  if (!lv.includes(300) || !lv.includes(999) || lv.some((l) => l > 300 && l < 999)) return null;
  const pick = (f) => keep.map((i) => (Array.isArray(base[f]) ? base[f][i] : 0));
  const hp = pick('hp').map((v, k) => (lv[k] === 300 ? v * RULE_HP300 : v));
  hp[lv.indexOf(999)] = Math.round(hp[lv.indexOf(300)] * RULE_HP999);
  const r = { ...base, enemyId: id, validGrowth: keep.length, baseLv: lv, hp, attack: pick('attack'), defense: pick('defense'), exp: pick('exp'),
    money: keep.map(() => 0), raidPoint: keep.map(() => 0), lux: pick('lux'), score: pick('score') };
  return schemaRow('enemy', r, validMap(r, ENEMY_VALID));
}

// Enemy rows (Coliseum Part 2 Task 3, Part 3 Task 3). Every Coliseum variant of the 1.1.3 master missing from ours (as in Part 1),
// then every id the served stages use (src.stageEnemies {stageId: [enemyId]}, readStageEnemies) missing from our master, from the
// first source that has it (plan 2026-11-26-coliseum-part3.md, Global Constraints):
// 1. the 1.1.3 row of the id ('113');
// 2. the raw ReLux row of the id (src.reluxEnemies, the donor's whole enemy table, 'relux') when reluxShape calls it 'old' (the
//    1.1.3 knots 1/35/100/300/999(/9999) or the 2017 month curve 1/100/300/600/9999/99999); a 2019-revamp row (knots
//    1/1400/2600/3100/3200/9999, VERIFY.md §1: the live master overwrote the 20xxx ids with the 2019 values) or a corrupt one
//    (placeholder knots, the rest binary padding: 161020099 / 126 / 153 / 154) is never used;
// 2b. MONTH_COPY_OF: an explicit month copy of a raw old-shape row of another id (21546 = 180911546), 'monthCopy', else a stop;
// 3. a month id (monthBase: YYMM + a Coliseum id, 161020007 = 2016-10 copy of 20007, or 1 + a Coliseum id, 120097) takes the row
//    of its base Coliseum id (our master's row, else the one this run derives for it) with the new id, the base's displayId kept
//    ('monthCopy');
// 4. the variant rule ('rule', docs/notes/coliseum.md «Enemy variant rule»: same level knots up to LV 999, same ATK / DEF / EXP /
//    lux / score, same HP below LV 300, HP x3 at LV 300, 40/11 x that at LV 999, no munny or raid points; the rest of the row as
//    the base, though the originals also differ in score / CP / skills, which no rule gives) against the base id - 20000: the
//    1.1.3 row of the base, else its raw ReLux row of the old shape (originals), else our master's row (baseSource 'master':
//    for the gap ids our master's row may be our own clone, reported, never silent).
// Original Coliseum ids only: 20000-29999 (ENEMY_RANGE) and the month ids of the served stage lists. No source at all stops the
// build (docs/notes/coliseum.md «Enemy rows of the served stages»): the stats of such an enemy are decided per enemy as for the
// raids and added as a source here; 'estimate' is a reserved label for those rows, never a silent path. Rows of our master are
// never written again. out.colosseumEnemies = [{enemyId, source, label, stages, base?, baseSource?, reluxShape?, nameInferred?}]:
// base = the row a monthCopy / rule row comes from, baseSource its source ('113' / 'relux' / 'master', rule rows), reluxShape why
// the id's own raw ReLux row was refused, nameInferred when no source holds a row of the id at all (21557: the name is the base
// model's, «The Good Boy»). Labels colosseumEnemy<source> (the notice labels colosseumEnemyRelux / MonthCopy / Rule / Estimate for
// the non-1.1.3 values). out.enemyCheck = {checked, reason, unchecked: [stageId]}: checked false when the stage enemy lists are
// missing or do not cover every served stage (a clean machine before its first resource build: make-game-tables runs before
// gen_colosseum_stages / import_colosseum_stages, so a hard stop there would break the build; the stage import still refuses a
// missing enemy).
// the enemy rows the Part 3 seasons add (raw ReLux old shape 12, month copies 6, variant rule 30; test-make-colosseum.js checks that
// a build on a master without them adds exactly these): original rows with their own counters and status attacks, so the
// master-wide checks of our story rows (test-enemy-attack / test-enemy-mechanics) and the event name lookups (make-events.js) treat
// them apart. The master carries no label, and a second regen adds none (the rows are already there): hence the explicit list.
const PART3_ENEMY_IDS = new Set([20057, 20097, 20114, 20161, 20240, 20251, 20255, 21500, 21502, 21503, 21504, 21505, 21506, 21508, 21509, 21510, 21515, 21517,
  21521, 21525, 21527, 21530, 21534, 22500, 22501, 22502, 22503, 22506, 22507, 22508, 22510, 120097, 161020007, 161020011, 161020015,
  161020022, 161020033, 161020036, 161020059, 161020092, 161020093, 161020099, 161020110, 161020116, 161020126, 161020137, 161020153, 161020154]);
// the enemy rows the Part 3b seasons add (2018-04 .. 2019-04: raw ReLux old shape 31 = 170920091 + the 30 1710xxxxx of 2018-05, variant
// rule 29, month copy 1 = 21546); the same reason for the explicit list as PART3_ENEMY_IDS
const PART3B_ENEMY_IDS = new Set([20020, 20095, 20096, 20129, 20199, 20227, 20249, 20271, 21026, 21031, 21520, 21522, 21523, 21524, 21529, 21531, 21535,
  21536, 21537, 21539, 21540, 21542, 21545, 21546, 21549, 21552, 21563, 21581, 22504, 22505, 170920091, 171020007, 171020011, 171020017, 171020019,
  171020021, 171020022, 171020023, 171020026, 171020033, 171020042, 171020043, 171020059, 171020067, 171020075, 171020097, 171020116, 171020172,
  171020176, 171021506, 171021521, 171021534, 171021548, 171022503, 171022506, 171022508, 171022510, 171028043, 171028172, 171029043, 171029172]);
// an explicit month copy whose source id is not the monthBase of the target (user decision 26-11): 21546 Jewel Sorceress (WW 2018-06 and
// 2019-04; its base 1546 exists nowhere and its own raw ReLux row is 2019 shape) = the JP Coliseum row 180911546 (September 2018, old
// shape) under the id 21546, label colosseumEnemyMonthCopy; the source row must be of the old shape, else the build stops
// the enemy rows the Part 4 revamp seasons add (2019-05 .. 2021-06: the 97 ids missing from the master, all raw ReLux rows of the 2019
// shape: 63 of 60000-62999, 32 of 20000-29999, 121565 / 121566; 11 of the 63 are the generated 2019-07 set, Task 3); the same reason for the explicit list as PART3_ENEMY_IDS
const PART4_ENEMY_IDS = new Set([
  20233, 20242, 20257, 20261, 21025, 21027, 21028, 21034, 21543, 21547, 21548, 21562, 21565, 21566, 21568, 21569, 21570, 21576, 21577, 21587, 21588,
  21590, 21591, 21617, 21621, 21627, 21630, 21639, 21640, 21643, 21644, 22509, 60007, 60010, 60029, 60033, 60094, 60095, 60097, 60109, 60111, 60116,
  60118, 60126, 60129, 60137, 60138, 60170, 60175, 60176, 60227, 60233, 60242, 60249, 60251, 60255, 60261, 60266, 61020, 61024, 61025, 61026, 61027,
  61028, 61032, 61033, 61034, 61503, 61520, 61523, 61524, 61525, 61527, 61529, 61530, 61535, 61536, 61537, 61538, 61539, 61540, 61541, 61542, 61545,
  61546, 61548, 61549, 61552, 61562, 61588, 61590, 61592, 62503, 62505, 62510, 121565, 121566]);
const MONTH_COPY_OF = { 21546: 180911546 };
const ENEMY_LABEL = { 113: 'colosseumEnemy113', rule: 'colosseumEnemyRule', relux: 'colosseumEnemyRelux', monthCopy: 'colosseumEnemyMonthCopy',
  estimate: 'colosseumEnemyEstimate' };
const variantId = (id) => ENEMY_RANGES.some(([lo, hi]) => id >= lo && id <= hi);
// the raw ReLux shape an id may take from the seasons that need it (Part 4): the 2019 revamp shape only when EVERY needing season is a
// revamp one (>= REVAMP_FIRST); an id of both eras (or of none) takes the old rule, the pre-revamp sources only
const acceptedShape = (seasonIds) => (seasonIds.length && seasonIds.every((id) => id >= REVAMP_FIRST) ? '2019' : 'old');
// the base Coliseum id of a month id (YYMM + 20xxx, 1 + 20xxx), null for any other id
function monthBase(id) {
  if (!Number.isSafeInteger(id) || id < 100000) return null;
  const base = id % 100000, prefix = Math.floor(id / 100000);
  if (!variantId(base)) return null;
  if (prefix === 1) return base;
  const mm = prefix % 100;
  return prefix >= 1000 && prefix <= 9999 && mm >= 1 && mm <= 12 ? base : null;
}
// the shape of a raw ReLux enemy row: 'old' (the 1.1.3 knots or the 2017 month curve), '2019' (the 2019 Coliseum revamp: its
// knots, or the revamp's ATK cap 2,100,000,000), 'corrupt' (anything else: placeholder knots, values past the safe integers,
// a missing row). Only the first validGrowth values count (the rest is binary padding in every donor row).
const OLD_KNOTS = [[1, 35, 100, 300, 999, 9999], [1, 35, 100, 300, 999], [1, 100, 300, 600, 9999, 99999]].map(String);
const KNOTS_2019 = String([1, 1400, 2600, 3100, 3200, 9999]);
const ATK_CAP_2019 = 2100000000;
// the HP scale of the old Coliseum curve (Part 3b Task 3, the Part 3 follow-up): HP at LV 300 / HP at LV 100 of the genuine old rows
// = 0.80 .. 11.83 (the 125 Coliseum variants of the 1.1.3 master), 2.06 .. 10.12 (the 12 Part 3 raw rows), at most 10.71 (the Coliseum
// rows 1710xxxxx); the raw table's placeholder rows with the old knots sit at 20x, 25x, 180x. A band of 0.5 .. 12 keeps every genuine
// row and refuses those. The 2019 curve is 1.19 at its two middle knots (constant over the 473 rows), so the ratio cannot tell it
// apart: its HP at LV 300 (6.6e9 and up) is over the revamp's 2.1e9 cap, the same cap as the ATK check, and calls the row '2019'.
const HP_RATIO_BAND = [0.5, 12];
function reluxShape(r) {
  const n = r && r.validGrowth;
  if (!n || n > 6) return 'corrupt';
  const cut = (f) => (Array.isArray(r[f]) ? r[f].slice(0, n) : []);
  const lv = cut('baseLv');
  if (['baseLv', 'hp', 'attack', 'defense'].some((f) => cut(f).length !== n || cut(f).some((v) => !Number.isSafeInteger(v) || v < 0))) return 'corrupt';
  if (lv[0] !== 1 || lv.some((l, i) => i && l <= lv[i - 1])) return 'corrupt';
  if (String(lv) === KNOTS_2019 || cut('attack').some((v) => v >= ATK_CAP_2019)) return '2019';
  if (!OLD_KNOTS.includes(String(lv))) return 'corrupt';
  const hp = cut('hp'), hp100 = hp[lv.indexOf(100)], hp300 = hp[lv.indexOf(300)];
  if (hp300 >= ATK_CAP_2019) return '2019';
  return hp100 > 0 && hp300 / hp100 >= HP_RATIO_BAND[0] && hp300 / hp100 <= HP_RATIO_BAND[1] ? 'old' : 'corrupt';
}
// a row of the 4.3.1 enemy schema, arrays cut at their valid counts
const enemySchemaRow = (r) => schemaRow('enemy', r, validMap(r, ENEMY_VALID));
const schemaRowOf = (table, r) => (table === 'enemy' ? enemySchemaRow(r) : schemaRow(table, r));
function enemyRows(src, out) {
  const masterRows = src.masterEnemies || [];
  const have = new Set([...(src.masterEnemyIds || []), ...masterRows.map((r) => r.enemyId)]);
  const added = new Map(); // enemyId -> report entry
  const add = (id, row, source, stages, extra = {}) => {
    have.add(id);
    out.enemy.push(row);
    added.set(id, { enemyId: id, source, label: ENEMY_LABEL[source], stages, ...extra });
  };
  const row113 = new Map((src.enemy || []).map((e) => [e.enemyId, e]));
  for (const e of [...(src.enemy || [])].sort(byKey('enemyId'))) {
    if (!variantId(e.enemyId) || have.has(e.enemyId)) continue;
    add(e.enemyId, enemySchemaRow(e), '113', []);
  }
  const served = out.colosseumStage.flatMap((cs) => cs.stageId.slice(0, cs.validStage));
  out.enemyCheck = { checked: false, reason: 'no stage enemy lists', unchecked: served };
  out.sharedOldRows = [];
  if (src.stageEnemies) {
    const need = new Map(); // enemyId -> [stageId]
    const needBy = new Map(); // enemyId -> [colosseumStageId] (the seasons that need it: the shape its raw row may have)
    const unchecked = [];
    for (const cs of out.colosseumStage) {
      for (const sid of cs.stageId.slice(0, cs.validStage)) {
        const ids = src.stageEnemies[sid];
        if (!ids || !ids.length) { unchecked.push(sid); continue; }
        for (const id of ids) {
          if (!need.has(id)) { need.set(id, []); needBy.set(id, []); }
          if (!need.get(id).includes(sid)) need.get(id).push(sid);
          if (!needBy.get(id).includes(cs.colosseumStageId)) needBy.get(id).push(cs.colosseumStageId);
        }
      }
    }
    const master = new Map(masterRows.map((r) => [r.enemyId, r]));
    const relux = new Map((src.reluxEnemies || []).map((r) => [r.enemyId, r]));
    const rows = new Map(out.enemy.map((r) => [r.enemyId, r])); // the rows of this run, by id
    // the row of a base: our master's, else one this run derived (resolved on demand, also when no stage needs the base itself)
    const rev19 = new Set(); // the ids this run took in the 2019 shape
    const derived = new Map(); // `${id}:${shape}` -> {row, source, extra} or null
    // a variant-rule row needs an ORIGINAL base (1.1.3 or an old-shape raw row); our master's row may be one of our own clones: stop
    // `want` = the raw shape the needing seasons accept (acceptedShape); a row taken in the 2019 shape reports reluxShape '2019'
    const resolve = (id, want = 'old') => {
      const key = `${id}:${want}`;
      if (derived.has(key)) return derived.get(key);
      derived.set(key, null); // a loop has no source
      const e113 = row113.get(id), rx = relux.get(id), shape = rx ? reluxShape(rx) : undefined, mb = monthBase(id);
      const refused = rx && shape !== want ? { reluxShape: shape } : {};
      const taken = want === '2019' ? { reluxShape: '2019' } : {};
      const named = rx || e113 ? {} : { nameInferred: true };
      let res = null;
      if (e113) res = { row: enemySchemaRow(e113), source: '113', extra: {} };
      else if (rx && shape === want) res = { row: enemySchemaRow(rx), source: 'relux', extra: taken };
      else if (MONTH_COPY_OF[id] !== undefined) {
        const sid = MONTH_COPY_OF[id], srx = relux.get(sid);
        if (srx && reluxShape(srx) === want) res = { row: { ...enemySchemaRow(srx), enemyId: id }, source: 'monthCopy', extra: { base: sid, baseSource: 'relux', ...refused, ...named } };
      } else if (mb !== null) {
        const b = baseRow(mb, want);
        if (b) res = { row: { ...enemySchemaRow(b), enemyId: id }, source: 'monthCopy', extra: { base: mb, ...refused, ...named, ...(want === '2019' && reluxShape(b) === '2019' ? taken : {}) } };
      } else if (variantId(id) && id < ENEMY_RANGES[1][0] && want === 'old') { // never the variant rule for a revamp row
        const bid = id - 20000, b113 = row113.get(bid), brx = relux.get(bid), bm = master.get(bid);
        const [b, baseSource] = b113 ? [b113, '113'] : brx && reluxShape(brx) === 'old' ? [enemySchemaRow(brx), 'relux'] : bm && MASTER_BASE_APPROVED.includes(bid) ? [bm, 'master'] : [null, null];
        const rule = b && ruleRow(id, b);
        if (!b && bm && ruleRow(id, bm)) throw new Error(`colosseum: variant rule row ${id} has no original base (the base ${bid} exists only as a row of our master, possibly one of our own clones); `
          + 'approve it by adding the base id to MASTER_BASE_APPROVED (user decision) or find an original row');
        if (rule) res = { row: rule, source: 'rule', extra: { base: bid, baseSource, ...refused, ...named } };
      }
      derived.set(key, res);
      return res;
    };
    const baseRow = (id, want) => master.get(id) || rows.get(id) || (resolve(id, want) || {}).row || null;
    for (const [id, stages] of [...need].sort((a, b) => a[0] - b[0])) {
      if (added.has(id)) { added.get(id).stages = stages; continue; }
      if (have.has(id)) continue;
      const where = `enemy ${id} of stage ${stages.join(', ')}`;
      if (!variantId(id) && monthBase(id) === null) throw new Error(`colosseum: ${where} is missing from the master and is not a Coliseum variant id (20000-29999, 60000-62999) nor a month id (YYMM / 1 + one)`);
      const want = acceptedShape(needBy.get(id));
      const res = resolve(id, want);
      if (!res) {
        const base = want === '2019' ? `no 2019-shape row of its own or of its base${monthBase(id) !== null ? ` ${monthBase(id)}` : ''} (the variant rule is never used for a revamp row)`
          : MONTH_COPY_OF[id] !== undefined ? `no old-shape row ${MONTH_COPY_OF[id]} to copy` : monthBase(id) !== null ? `no row for its base ${monthBase(id)}` : `no base ${id - 20000} for the variant rule`;
        throw new Error(`colosseum: ${where} has no source (no 1.1.3 row, no ReLux row of the ${want} shape, ${base}): `
          + 'its stats are decided per enemy as for the raids (label colosseumEnemyEstimate), see docs/notes/coliseum.md «Enemy rows of the served stages»');
      }
      add(id, res.row, res.source, stages, res.extra);
      rows.set(id, res.row);
      if (want === '2019' && reluxShape(res.row) === '2019') rev19.add(id); // the label follows the row served, not the era asked for
    }
    // the ids a revamp season needs that keep a pre-revamp row (our master's, or this run's old-shape row of an id of both eras): the
    // user's rule «ids already in the master keep their row» (27-11), declared in the notice
    const rev = (id) => (needBy.get(id) || []).some((s) => s >= REVAMP_FIRST);
    out.sharedOldRows = [...need.keys()].filter((id) => rev(id) && (variantId(id) || monthBase(id) !== null)
      && !rev19.has(id) && !(master.has(id) && reluxShape(master.get(id)) === '2019'))
      .sort((a, b) => a - b);
    out.enemyCheck = unchecked.length ? { checked: false, reason: `${unchecked.length} served stages without an enemy list`, unchecked } : { checked: true, reason: '', unchecked: [] };
  }
  out.enemy.sort(byKey('enemyId'));
  out.colosseumEnemies = out.enemy.map((r) => added.get(r.enemyId));
}

const rowsOf = (text) => { const r = JSON.parse(text); return Array.isArray(r) ? r : Object.values(r)[0]; };
// the 1.1.3 tables of a folder, null when one is not readable
function readSource(dir) {
  try { return Object.fromEntries(TABLES.map((t) => [t, rowsOf(fs.readFileSync(path.join(dir, `${t}.json`), 'utf8'))])); } catch { return null; }
}
// the cleaned ReLux season extract ({seasons: [{colosseumStage, colosseum[]}]}) and its board extract (boardsFile, default
// coliseum_boards.json next to it: {boards: [{sphere, sphereArray, sphereMasu}]}) as {colosseumStage[], colosseum[], sphere[],
// sphereArray[], sphereMasu[]}, null when either is not readable (the ReLux seasons are then left out whole)
function readRelux(file, boardsFile = path.join(path.dirname(file), 'coliseum_boards.json')) {
  let j, b;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); b = JSON.parse(fs.readFileSync(boardsFile, 'utf8')); } catch { return null; }
  const seasons = Array.isArray(j && j.seasons) ? j.seasons : [];
  const boards = Array.isArray(b && b.boards) ? b.boards : [];
  return { colosseumStage: seasons.map((s) => s.colosseumStage), colosseum: seasons.flatMap((s) => s.colosseum || []),
    sphere: boards.map((x) => x.sphere), sphereArray: boards.map((x) => x.sphereArray), sphereMasu: boards.map((x) => x.sphereMasu) };
}
// the ReLux enemy rows: the raw donor table (an array or {enemy: [...]}, full-length arrays with binary padding past the valid
// counts, cut by enemyRows) or a {rows: [...]} extract; null when not readable
function readReluxEnemies(file) {
  let j;
  try { j = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  if (Array.isArray(j)) return j;
  const rows = j && (Array.isArray(j.rows) ? j.rows : Array.isArray(j.enemy) ? j.enemy : null);
  return rows || null;
}
// The enemy lists of the stages, local files outside the repo (env names them, else the local defaults), the first one holding a
// stage wins: the stage import report (import_colosseum_stages.py: the files actually served; an entry's enemy list is read from the
// served file, so it counts whatever its status, also «skipped» for an enemy not yet in the master, else that enemy would never be
// added and the import would keep skipping the stage), the generated stages report (gen_colosseum_stages.py), the JP 4.3.1 stage
// parse (cl_stages_jp431.json).
const ROOT = 'D:\\Progetto_Restauro_KH_UX';
const stageEnemyFiles = () => [
  process.env.KHUX_COLOSSEUM_STAGE_REPORT || path.join(ROOT, 'stage_gen', 'colosseum_stages.json'),
  process.env.KHUX_COLOSSEUM_GEN_REPORT || path.join(ROOT, 'stage_gen', 'colosseum_gen', 'report.json'),
  process.env.KHUX_COLOSSEUM_CL_PARSE || path.join(ROOT, 'private', 'events', 'sources', 'coliseum', 'cl_stages_jp431.json'),
];
// {stageId: [enemyId, sorted, unique]} from those files (unreadable ones skipped), null when none is readable
function readStageEnemies(files) {
  const out = {};
  let any = false;
  const put = (sid, ids) => { if (!(sid in out)) out[sid] = [...new Set(ids)].sort((a, b) => a - b); };
  for (const f of files) {
    let j;
    try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    any = true;
    if (Array.isArray(j && j.stages)) {
      for (const s of j.stages) {
        if (Array.isArray(s.enemyIds)) put(s.stageId, s.enemyIds); // generated report
        else if (Array.isArray(s.enemies)) put(s.stageId, s.enemies); // import report (any status)
      }
    } else {
      for (const [sid, st] of Object.entries(j || {})) {
        if (st && st.parts) put(Number(sid), Object.values(st.parts).flatMap((p) => (p.enemies || []).map((e) => e.enemyId)));
      }
    }
  }
  return any ? out : null;
}
// a missing master table is empty; a corrupt one stops the run (it would be rewritten with our rows only)
function readMaster(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  try { return JSON.parse(text); } catch (e) { throw new Error(`colosseum: ${file} is corrupt: ${e.message}`); }
}

// the Coliseum Catalog banner row of evStage (make-raid.js evStageRow, as the Raid / Event Catalog banners), null without the
// Training Grounds stage in the master
function catalogEvStage(masterStage) {
  if (!(masterStage || []).some((r) => r.stageId === CATALOG_STAGE)) return null;
  const { evStageRow } = require('./make-raid');
  const row = evStageRow(CATALOG_EV, [CATALOG_STAGE], { eventType: 0, detailUrl: CATALOG_URL });
  row.bannerUrl = `/web/colosseum/img/v${COLOSSEUM_IMG_VERSION}/${CATALOG_IMG}.png`;
  return row;
}

// Drops our previous rows (everything inside RANGES; a stage row there must be a Coliseum one), appends the season rows.
// opts: dir (the 1.1.3 data folder; else KHUX_COLOSSEUM_SRC, else DEFAULT_2016), src (the 1.1.3 tables, tests), seasons. Returns the
// seasonRows output, null when off or without the 1.1.3 data.
function patch(masterDir, opts = {}) {
  if (process.env.KHUX_COLOSSEUM === '0') { console.log('colosseum: off (KHUX_COLOSSEUM=0)'); return null; }
  const dir = opts.dir || process.env.KHUX_COLOSSEUM_SRC || DEFAULT_2016;
  const src = opts.src || readSource(dir);
  if (!src) { console.warn(`colosseum: skipped, the 1.1.3 master under ${dir} is not readable: no Coliseum rows`); return null; }
  const master = Object.fromEntries(TABLES.map((t) => [t, readMaster(path.join(masterDir, `${t}.json`))]));
  for (const [t, [key, lo, hi]] of Object.entries(RANGES)) {
    master[t] = master[t].filter((r) => {
      const mine = r[key] >= lo && r[key] <= hi;
      if (mine && t === 'stage' && r.stageKind !== 3) throw new Error(`colosseum: stage row id ${r[key]} (stageKind ${r.stageKind}) is inside our id range ${lo}-${hi} and is not ours`);
      return !mine;
    });
  }
  // the ReLux seasons need the extract (opts.relux, src.relux, else KHUX_COLOSSEUM_RELUX / DEFAULT_RELUX); without it they are left out
  let seasons = opts.seasons || SEASONS;
  let relux = opts.relux || src.relux || null;
  if (!relux && seasons.some((s) => s.source === 'relux')) {
    const file = process.env.KHUX_COLOSSEUM_RELUX || DEFAULT_RELUX;
    relux = readRelux(file);
    if (!relux) {
      console.warn(`colosseum: the ReLux season extract ${file} (or coliseum_boards.json next to it) is not readable: ${seasons.filter((s) => s.source === 'relux').map((s) => s.month).join(', ')} left out`);
      seasons = seasons.filter((s) => s.source !== 'relux');
    }
  }
  // the enemy lists of the served stages (opts.stageEnemies, else readStageEnemies) and the raw ReLux enemy table (opts.reluxEnemies,
  // else KHUX_COLOSSEUM_RELUX_ENEMY / DEFAULT_RELUX_ENEMY); without the lists only the 1.1.3 variants are checked (the stage import
  // still refuses a stage with an enemy missing from the master); without the table an id that needs it stops the run (enemyRows).
  // With opts.src (tests) the local files are never read.
  const stageEnemies = opts.stageEnemies || (opts.src ? null : readStageEnemies(stageEnemyFiles()));
  const reluxEnemyFile = process.env.KHUX_COLOSSEUM_RELUX_ENEMY || DEFAULT_RELUX_ENEMY;
  const reluxEnemies = opts.reluxEnemies || (opts.src ? [] : readReluxEnemies(reluxEnemyFile));
  if (!reluxEnemies) console.warn(`colosseum: the raw ReLux enemy table ${reluxEnemyFile} is not readable: the ids that need it stop the run`);
  const medals = readMaster(path.join(masterDir, 'medal.json')).map((r) => r.medalId);
  // without a medal master the medal stops of the ReLux seasons are off: say so (a warning, not a stop: test masters have no medal.json)
  if (!medals.length && seasons.some((x) => x.source === 'relux')) {
    console.warn('colosseum: no medal master, ReLux medal ids unchecked');
    console.warn(`colosseum: medal.json is missing or empty in ${masterDir}: build the master with KHUX_MEDALS_ALL=1 to check the medal stops of the ReLux seasons`);
  }
  const out = seasonRows({ ...src, relux, masterMedalIds: medals.length ? new Set(medals) : null, masterEnemyIds: master.enemy.map((r) => r.enemyId), masterEnemies: master.enemy, stageEnemies, reluxEnemies }, seasons);
  if (out.pending.length) console.warn(`colosseum: ${out.pending.map((p) => `${p.month} (${p.pending})`).join(', ')} pending: skipped, no rows`);
  // the flag of an unchecked run (out.enemyCheck); make-game-tables prints it as a banner. Not a stop: on a clean machine the
  // stage files come after this run (build-resources.ps1), the stage import then refuses a missing enemy
  if (!out.enemyCheck.checked && !opts.src) {
    console.warn(`colosseum: WARNING stage enemies NOT checked: ${out.enemyCheck.reason} (${stageEnemyFiles().join(', ')}); run build-resources, then rebuild the master`);
  }
  const stageIds = new Set(out.stage.map((r) => r.stageId));
  const clash = master.stage.find((r) => stageIds.has(r.stageId));
  if (clash) throw new Error(`colosseum: stageId ${clash.stageId} already in the master (id ${clash.id})`);
  for (const t of TABLES) fs.writeFileSync(path.join(masterDir, `${t}.json`), JSON.stringify([...master[t], ...out[t]]));
  // evStage: our banner row replaced (none without the Training Grounds stage), the other rows kept
  const ev = readMaster(path.join(masterDir, 'evStage.json')).filter((r) => r.eventStageId !== CATALOG_EV);
  const banner = catalogEvStage(master.stage);
  fs.writeFileSync(path.join(masterDir, 'evStage.json'), JSON.stringify(banner ? [...ev, banner] : ev));
  if (opts.artFile) fs.writeFileSync(opts.artFile, artLines(out.sphere.map((r) => r.sphereBoardId)));
  if (!banner) console.warn(`colosseum: no Coliseum Catalog banner: the Training Grounds stage ${CATALOG_STAGE} is not in the master (make-special first)`);
  console.log(`colosseum: ${out.colosseumStage.length} seasons (${seasons.filter((s) => !s.pending).map((s) => s.month).join(', ')}): +${out.colosseum.length} tiers, +${out.stage.length} stages, `
    + `+${out.enemy.length} enemies (${['113', 'relux', 'monthCopy', 'rule'].map((k) => `${k} ${out.colosseumEnemies.filter((e) => e.source === k).length}`).join(', ')}), +${out.ranking.length} rankings / ${out.rankingReward.length} brackets, +${out.sphere.length} boards`);
  return out;
}

// node make-colosseum.js [master_dir] [1.1.3 data folder]
if (require.main === module) patch(process.argv[2] || path.join(__dirname, 'master_data'), { dir: process.argv[3] || undefined });

module.exports = { schemaRow, REVAMP_FIRST, MASTER_BASE_APPROVED, RELUX_MEDAL, SEASONS, GEN_STAGE_IDS, COPY_STAGES, COPY_STAGE_IDS, copyPairs, DEFAULT_RELUX, readRelux, DEFAULT_RELUX_ENEMY, readReluxEnemies, reluxShape, monthBase, schemaRowOf, stageEnemyFiles, readStageEnemies, ruleRow, SEASON_BOARDS, BONUS_TIER, BOARD_ART, PENDING_ART, artLines, CATALOG_EV, CATALOG_STAGE, CATALOG_URL, COLOSSEUM_IMG_VERSION, CATALOG_IMG, catalogEvStage, RANGES, DEFAULT_2016, START, END, seasonRows, patch, readSource, cutoffRound, bracketsOf, thresholdsOf, rankedOf,
  PART3_ENEMY_IDS, PART3B_ENEMY_IDS, PART4_ENEMY_IDS, MONTH_COPY_OF, ENEMY_RANGES, acceptedShape, enemyRows, STAGE_TEMPLATE, MEDAL, SKILL_LV, BRACKETS8, BRACKETS9, BRACKETS12, BRACKETS12RX, BRACKETS16, BRACKETS2, RELUX_RANKING, rankItem, ENDLESS, ERA17, ERA18, ERA19, ERA20, ERA20_PLAYERS, ERAS, eraOf, makeEra, reluxRewardRows, REWARD_BASE, REWARD_BLOCK, REWARD_FIRST_RANKING };
