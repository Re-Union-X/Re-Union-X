# Coliseum PvP (I-120)

Spec `docs/superpowers/specs/2026-11-30-pvp-design.md`, plan `docs/superpowers/plans/2026-11-30-pvp.md`. Request formats:
[server](server.md#pvp) and the header of `server/routes-pvp.js`.

## Part 1 (30-11): master rows, week rotation, the PVP card

- **Master** (`server/make-pvp.js`, private week record `KHUX_PVP_SRC`): 158 `pvp` / `rankingPvp` rows (2018-05 .. 2021-05),
  419 `pvpScoreReward` rows (original thresholds since 01-12: the Deluxe rescale to 600 / 750 / 900 dropped when a win became 100 points; 2019+ medal prizes remapped to our ids, Part 5), the PvP `rankingReward` brackets and
  stage 78610 / 78620. Revision 421, then 422.
- **Week** (`server/pvp-rules.js`): one original week per game week, among those whose required Keyblades the player owns
  (by series = `keyblade.category`) and whose date is not after the story date; stored per game week.
  I-575 (01-01-2027): a game week stored as «off» (0) is looked at again at every login (`reopenWeek`, called by `startSession`): when a
  week is playable now it opens and `player.pvpOpenRev` raises the served revision, so the client reads the pvp masters again.
- **Served dates** (`routes-pvp.js servedRows`): the client shows «Ends in %s» from `pvp.endTime`. With the original dates it
  read «Ends in 0 minutes»; the live week's `pvp` / `rankingPvp` row now runs over the current game week (fake time), every
  other row lies in 2015.
- **Card on / off** (client research 30-11): the «Select a mode.» popup reads only the last `/stage/achievements`
  `pvpRanking.rankingStatus` and `userDetail.isPet`. 5 = card grey with «No event is being held.», 3 = grey with «Gathering
  ranking data...», any other value with a Spirit = enabled; without a Spirit (`isPet` 0) = grey with «You cannot participate
  yet.». The master dates do not matter. The server sends 5 when no week can be played, 2 when a week is live
  (`routes-pvp.js achievementsRanking`). A tap on a grey card does nothing.
- **Layouts**: 9 JP 4.3.1 roots (`recon/tools/jp_coco_layouts.txt`, PvP section). The JP PvP titles are already drawn in English;
  `PvP_vsPlay_titil3.png` (opponent card title, absent from the JP dump) is served as its 160x20 twin «VS PLAYER»
  (`import_jp_coco.py JP_TWIN`).

### Bench 30-11 (resources 220)

| Save | Story | Result |
|---|---|---|
| pvp1c (copy of evolvetest) | quest 979, 2021-06 | panel: «Ends in 6 days», «Daily tries: 5», Rank 100th, «Current: 100th Goal: 10th», avatar on the ladder |
| pvp1a (copy of colip3may) | 2017-05 (before PvP) | «Select a mode.»: PVP card grey, «No event is being held.» |

Open for Part 2+: the yellow tag «3,000 Jewel pack = +5 tries» under Daily tries (the pack is not sold here: Notice or hide),
«Goal» reads the rank brackets (Part 5 maps them to wins), Begin / decks / opponents (Parts 2-4).

## Part 2 (30-11): PvP decks

- **`/pvp/keyblade`** (196/197) is routed to `routes-pvp.js` (until Part 1 it went to the generic answer). Answer
  `pvp {keybladeIds: userKeybladeId[], userDecks: [{userDeckId: 9000000 + userKeybladeId, userKeybladeId, deckMedals, petBaseSlotMedal}]}`,
  never empty. The POST (on «Confirm» of the deck screen) carries `{userDecks [{userDeckId, medals, petBaseSlotMedal}], keybladeIds}`.
- **Setups** (`pvp-rules.js deckSetups / saveSetups`): first use copies the normal active deck; a medal already in an earlier
  setup is replaced by the best free one; no normal deck = strongest free medals; saved setups are kept; unowned medals are dropped
  and refilled; one medal per setup is checked among the Keyblades in play. Preremove (236) lists the PvP slots in `removePvpDecks`.
- **Begin crash (SIGSEGV 0x2c, client research 30-11):** the deck screen loads `img/ui/PvP_Keybtn_on/_off/_Disable.png` by path
  into the 9-slice `KB_Button`; none was served. Now served from JP 4.3.1 (`import_jp_coco.py` PATCHES `pvp_keybtn`), with
  `img/ui/PvP_PlayerISelect_Panel2/2b/2c.png` for the opponent cards (`pvp_select`). Resources 221.

### Bench 30-11 (resources 221, save pvp1c)

| Step | Result |
|---|---|
| Login (the client fetches `/pvp/keyblade` at login) | home loads |
| PVP → Begin | «Select Keyblade order.»: Three Wishes +15, Sleeping Lion +35.1, Darkgnaw +35 (the week's Keyblades), medals, Daily tries 5 |
| Equipment → Swap Medals → one medal swapped | STR 352026 → 346385 on the PvP setup |
| Confirm | `POST /pvp/keyblade` with the three setups (ids 9000005/7/11), saved; «Select an opponent and begin the battle.» opens (empty until Part 3) |
| Story quest 16 with the normal deck | normal Three Wishes deck unchanged (Mickey, STR 352026), battle starts (the 14-10 check) |

Not benched: the preremove list (sell confirmation). ~~The posted `petBaseSlotMedal` is not stored~~ **I-369 (02-12):** the
posted 6th (pet) slot is stored per Keyblade in `player.pvp.pets` and sent back; the normal deck's pet slot is only the default
before the first Confirm. The preremove list still names only the five deck slots (`isRemovePetBaseSlot` 0): a sold pet-slot
medal is dropped from the answer by the ownership check.

## Part 3 (01-12): battle loop (mirror opponent)

Plan `docs/superpowers/plans/2026-11-30-pvp-part3.md`, ledger `.superpowers/sdd/2026-11-30-pvp-part3/progress.md`.

- **Rules** (`pvp-rules.js`): `startBattle` uses a try (5 a day, 10 with the VIP benefit: spec decision 12), `clearBattle` counts
  once per started battle (a second clear, or one with no battle, changes nothing), points 30 win / 10 loss or draw and wins
  count to the game week the battle started in, `scoreRowsDue` pays each `pvpScoreReward` row once per week (Presents, text
  «PvP: N points»), mission counter 28 +1 per clear.
- **Opponent** (`pvp-opponents.js`): three opponents (invented names, vsUserId 100001..100003), each a mirror of the player's PvP
  setups under synthetic ids (medals / skills / traits 8000000+, decks 9000000 + userKeybladeId). Part 4 adds the generator.
- **Formats verified on the bench:**
  - `vs_list` element `{supportUser, attackAverage, defenceAverage, pvpRank, pointRatio, userPetCoordinate}` (int, int, uint64,
    int, object or absent). **«Points x%01.1f» = pointRatio / 10000** (client FUN_0097df14, constant 10000.0): 10000 = x1.0.
    100 (ReLux's value) reads x0.0. `userPetCoordinate` is an object (type 3) when present.
  - `/pvp/start` answered as in the plan (no statusMsg, full userData, userMedals / userSkills, `pet` with isPet); the opponent's
    `pet.userSkills` carries its Gear medals' skills (trick names of the opponent's Spirit; to confirm on the bench).
  - `/pvp/clear` = the `/stage/clear` body (`stageClearInventory`, same key order: userPvpRanking / status / getLux sit mid-body)
    with status 1 / 2 / 3.
  - Request order: `POST /pvp/entry` (204) right after the PVP card tap, then `DELETE /pvp/lock`, `GET /pvp`.
- **Assets the battle loads by path, none served by WW** (each one a SIGSEGV until served; found with armtrace, ARM stack
  strings and Ghidra):
  - `stage/cl_stg00078610.bin` + `_00` (and 78620): JP originals via `import_colosseum_stages.py` (room OC_0001_00_00);
  - `ActionMapPvP_*` (11 layouts) + armature `ActionMapPvPAnimation` (JP_ARM slot ActMapTreasureBoxAnim0), `PvP_Prize02` twin
    `ScorePrize02`;
  - avatar motions `pvp_*` and `bwait_lost(2)` / `bwait_emerge(2)` (round change), headings `battle_pvp_*` / `pvp_*`;
  - `lwf/battleresult/Result_lose` (+ `CO_RankUp`, `Rank_Result_Rewards`), `DeckMedalNumUI_pvp_*`, `Result_PvPRank_*`.
- **armtrace** (private) works again: the adb shell is no longer root, the scripts now go through `ShRoot`.

### Bench 01-12 (save pvp1c, resources 225)

| Step | Result |
|---|---|
| PVP → Begin → Confirm | 3 opponent cards, AVERAGE, «Points x1.0», rank 100th |
| Begin | PvP arena, HUD (ABILITY, SCORE, turn emblem, round marks), both Spirits, power badges |
| AUTO to the end | rounds change (Three Wishes → Sleeping Lion → Darkgnaw), no crash; `/pvp/clear` resultType 2 → status 2, +10 |
| Result | «RESULT», «10 Obtained points!», back to the panel: Daily tries 4, Points 20 |

Open (user 01-12, next parts): the PvP battle music is wrong; the opponent's appear / disappear between rounds should look like
the Data Organization XIII bosses'; the last letter of «RESULT» shows as a «p» (a Result_lose texture); the opponent Spirit's
trick panels showed empty (fix to bench); a win and the rank result scene not seen yet (the mirror opponent wins on AUTO).
Later on 01-12: music fixed (oc_bgm_000002, rev 423), «RESULT» E/T rebuilt (resources 226); appear / vanish / round change of the
avatar and the Spirit served from the JP LWFs with rebuilt textures (private pvp_appear_recon, pvp_pet_appear_recon; the textures were
lost from every dump, MAPPING.md there), resources 228: the user saw start, round change and match end correct on the bench.

### Bench 01-12 afternoon: final review fixes (save pvp1c, resources 225, rev 422)

| Check | Result |
|---|---|
| Clear reaching 300 points (week 201805) | Present Box «Bronze Ticket / PvP: 300 points» (ticket icon), Collect → «Received Bronze Ticket!», save `drawTicket1` 1, no «non gestito»; row 20180501 paid only after delivery |
| Daily missions | «Participate in the Coliseum (PVP)» 1 / 2 / 3 times COMPLETE (2 earlier clears + 1) |
| Story quest 16 after PvP | normal Three Wishes deck unchanged (Mickey, STR 352026 / DEF 74902), quest starts |
| VIP (`relogin -Vip 1`) | Daily tries 9 (10 − 1 used), the yellow «3,000 Jewel pack = +5 tries» tag is gone |
| Setup with fewer medals than slots (Sleeping Lion `[358,0,2199,0,0]`) | deck panel shows the 2 medals in slots 1-2, slots 3-5 empty; full match, no crash |
| Opponent pet re-pointed (synthetic ids) | battle starts and ends, no crash; **the opponent's Spirit trick panel is still EMPTY** (orange bar + cat icon, no name; the player's show «P Attack Boost II»): not an id clash, cause still unknown (client research) |
| **WIN** (resultType 1) | «RESULTS / You've boosted your rank!», 100th → 97th RANK UP!, «30 Obtained points!», Points 330, TAP SCREEN |
| Loss result | «RESULT» (last letter «p»), «10 Obtained points!», Points 300, nothing else: the user finds it wrong, compare with the original (research 01-12) |

### Bench 01-12 late morning (resources 226)

- **Original loss screen** (3 videos, stills and sources in `reference\pvp_result`, private): the same purple panel as ours,
  singular «RESULT» with no stars, «Obtained points!», the Points bar, «Tap Screen»; no rank row (a win shows «RESULTS / You've boosted your rank!» with the rank row, as served).
- **«E» and «T» of the loss title**: every dump holds only R S U L of `Result_lose`; the import filled 2/6 from
  `Result_Reward` (the «D» of REWARD = «RESULp»). Rebuilt from the win letters in the loss style (user approval 01-12),
  kept privately (`private
esult_lose_recon`, README), served by `import_jp_coco.py` LWF_RECON. Bench: «RESULT» right,
  «Tap Screen» shown (blinking). The light orb of one video is the game's touch effect under the player's finger (absent from the other WW and the JP loss, and from the layouts / Result_lose): not part of the screen.
- **Opponent name panels**: the client already places the opponent's trick / ability name label at x −128; the JP
  armature's bones `PetSkillPanel3` / `SkillPanel03` (scaleX −1) mirrored it off screen. Served at scaleX +1
  (`ARM_BONE_SCALE`): the opponent's Spirit trick names now show (bench + user 01-12). The server's `pvp.pet` was right.

## Part 4 (01-12): generated opponents

Plan `docs/superpowers/plans/2026-12-01-pvp-part4.md`, ledger `.superpowers/sdd/2026-12-01-pvp-part4/progress.md` (rulings).

- **Generator** (`pvp-opponents.js` `generate`, pure, seeded; context from `server.js` `pvpOpponentCtx`): the week's Keyblade
  series (keyblade `category`) at a level by tier, decks that fit the slots (attribute 4 / darklight 3 = any), an attack and a
  buff / debuff medal in each deck, no medal twice, tiers 1..8 = 1 + floor(wins / 4) (rarity, level, traits, SA Bonus).
- **Medal pool**: combat medals (`type` 1, `burstId` > 0, not boosted copies) released by the week's date (gacha catalog dates);
  **when they cannot reach the band, the medals released up to the story date** (user 01-12: SN++ setups against a 2018-05 week
  capped every card at ~35.8k; the 2018-05 pool tops at 8,453 attack).
- **Power band**: 70 %..120 % of the player's PvP setup power (the mirror's card average). A card the band has to move goes to
  80 / 95 / 110 % (easier / even / harder); the three cards are **listed from the easiest to the hardest**.
- **Look**: random gender; hair / face / skin / hair colour of that gender; bodies (Avatar Board `rewardSelect` 23) and
  accessories (`rewardSelect` 20) only from Avatar Board rewards; the body's `setCloth`, plus at most one more accessory.
- **Spirit**: the player's pet re-pointed (Part 3) with a **random outfit from the served `petParts`** (one series for ears /
  head / legs / body / tail, up to two accessories); the card's `userPetCoordinate` is the same object (user 01-12: every card
  showed the pink default).
- **Medal of the Spirit's slot** (I-544, 29-12-2026): `userDecks[].petBaseSlotMedal`, one Medal per Keyblade of the tier's rarity,
  never one of the decks, at the mean level of its deck, with Traits and SA Bonus of the tier. It has its own random series, so the
  decks, the look and the AVERAGE did not change; it is not in the AVERAGE, as for the player. No Spirit: 0. The mirror copies the
  player's own slot (`snapshot.pets`).
- **Ids**: opponent Keyblades `KB_BASE` 7000000 + n (the synthetic ids work in battle), decks `pvpDeckId`, medals / traits
  8000000 + n. Without the context the mirror is served (`[pvp] generator off: <why>` when the dep fails).

### Bench 01-12 afternoon (save pvp1c, resources 226)

| Check | Result |
|---|---|
| Wins 0 / 1 | three cards with different looks, unions and Spirits; a full match won against a generated opponent (no crash) |
| Wins 28 (tier 8), week 2018-05, SN++ setups | before the wider pool: every card capped at ~35.8k; after: 69,670 / 84,136 / 72,703 (now listed sorted), later medals used |
| Tier 8 match | full match to the end against Orrin (84k), lost, +10, no crash |

Save pvp1c now: week 465 at 380 points and 28 wins (reset `pvp.wins` for low tiers).

### After the bench (01-12)

- Cards: «AVERAGE» is fixed text 106140133 (client FUN_00983610) and the original always showed «Points x1.0» (66 cards in 6
  videos): both kept. Each card's `pvpRank` shows its difficulty as the original did (every opponent ranked above the player):
  0.92 / 0.7 / 0.5 of the player's rank (min 1); cards stay sorted from the easiest (user 01-12).
- Music: the original PvP stage rows use 501000420 (`oc_bgm_000002`) in `bgmField` / `bgmBattle` / `bgmBoss` (ReLux device master;
  footage utsHosNN5Sg audio-matched); our template's `bgmBoss` 501000130 was the story boss theme. Fixed in `make-pvp.js`,
  master revision 423, confirmed by the user.
- Appear / vanish (open): original = a «data» effect (cubes, wireframe cage, digits, beam) at the battle start and the match end,
  only the Keyblade streak at a round change; motions `pvp_start`, `pvp_total_*`, `bwait_*`, all textures missing from the JP dump
  (research tmp\pvp	ask6). Original win = «100 Obtained points!» (ours 30): Part 5.

## Part 5 (01-12): points, prizes by wins, rank, rankings, Limited missions

Plan `docs/superpowers/plans/2026-12-01-pvp-part5.md` (ledger `.superpowers/sdd/2026-12-01-pvp-part5/progress.md`, rulings there).
Research (private): `tmp\pvp\part5\RESEARCH.md` (client shapes from the decompile), `NOTICES_RESEARCH.md` (original notices).

- **Points:** win 100 (original «100 Obtained points!», user 01-12), loss / draw 10 (ours). Every week keeps its original point
  thresholds (300 / 500, Deluxe also 1,000 / 1,500 / 2,000; the 600 / 750 / 900 rescale is gone).
- **Prize medal ids:** the week record's 2019+ medal prizes used the original server's ids (Blue Fairy 90206.., Dual Meow Wow
  90316.., Sora & Moogle B 90616), absent from our medal table: `make-pvp.js` PRIZE_MEDAL remaps them (an unknown id stops the run).
- **One class.** WW ran a single ladder of absolute ranks: rules notice N40727 (2019-03-01, JP 40706) describes only rank swaps
  («When you defeat your opponent, you and your opponent will swap ranks»); no notice mentions classes; the client's «Rank S..G»
  texts, `validRank` 8 and `rankUpPer` / `rankDownPer` were never switched on. `pvpClass` stays 1.
- **Rank from wins** (`pvp-rules.js` rankOf): geometric from 100,000th at 0 wins to the end of the week's top bracket at 33 wins of
  35 battles (per week: the 2021 top bracket «1-1,000» would otherwise be reached with 14 wins). `numParticipant` 100,000. The same
  number on /pvp, the cards, the clear and for the prize. Examples (fewest wins): 2018-07-10 1,001-3,000 = 17, 1-100 = 33;
  2019-04-02 501-1,000 = 14, 2-50 = 22, 1st = 33; 2021-03-09 7,001-10,000 = 17, 1-1,000 = 33.
- **Week-end prize:** every finished week with battles pays its bracket to the Present Box once, on the first request after the
  week change (offline weeks included; `pvp.settledBefore`; a battle cleared after the change counts to its start week, never
  paid twice). Benched: week 465 (28 wins) → rank 41, bracket 11th-100th, Gold ×3, Silver ×2, Bronze ×3 Tickets.
- **Result popup** (/ranking/reward/check {type: 6}, `lastRankingResults`): shown in PvP → Rankings («Coliseum (PVP) Ranking
  Results», Your Rank, bracket, prizes; OK fine). **Not from the home:** the OK of Ranking_Result_PvP builds the PvP top scene,
  whose session context (session+0x930) exists only after entering Coliseum → PvP; at the home it is null and the client crashes
  (captured: pc G0x739718). So `/mypage rankingRewards.rankingPvp` stays 0.
- **Ranking screens 199-202:** generated players of the week (Top 10, one per bracket end, the player between the ranks just
  above and below; «You did not participate» without battles). A row is the full PvP player record (FUN_00787d54); its `pvp`
  object is read by the /pvp/keyblade parser, which needs `pvp.userDecks` (without it «200 ERROR :200»). The term is the live
  week (`fakeWeek(sessionMs)`). The Parade (199) keeps 3 rows: 10 crashed once at login (libtcb.so, not captured).
- **Missions by period** (`pvp-rules.js` pvpMissionIds, rows from `make-pvp.js` missionRows): Daily 1 / 2 / 3 times = 30 Jewels
  each until 2020-10-12, then 1 time = 100 Jewels (N70277, id 2901); weekly Limited 15 / 30 times = Silver Ticket ×1 each from
  2018-09-18 (N44735 + the WW Limited tab), Blue Fairy [SA Bonus LV 8] / Platinum Ticket from 2019-03-12 (N51102, ids 4903 /
  4904), deleted 2020-10-13 (N70278). They reset with the game week, count down to its end, the weekly Blue Fairy repeats.

### Bench 01-12 evening (master rev 426, resources 228, saves pvp1c / pvp5a)

| Check | Result |
|---|---|
| Fake clock one week later (pvp5a) | week 465 settled: rank 41, Gold ×3 / Silver ×2 / Bronze ×3 in Presents |
| Home after the settle | no popup, no crash (the home path crashed before the fix) |
| PvP → Rankings | results popup, Top 10 (crowns, avatars, View Equipment), Border, Me 3053rd-3055th |
| Limited tab, 2019-04 week | «Participate in the Coliseum (PVP) 15 times», Blue Fairy [SA Bonus LV 8], «5 days left» |
| A win at +100 | not benched (unit tests; AUTO loses most matches) |

### PvP Parade «Congratulations!» (01-12 evening, resources 229)

- The client shows ScenePvpParade at login whenever /ranking/pvpParade has **exactly 10** rankers (FUN_00e0bbf0) and keeps no
  memory of it. It loads `cocostudio/publish/parade_10.json`, `lwf/parade/parade_ranking10` and `lwf/result/Parade_Congratulations`,
  all absent from WW (10 rankers crashed at login). Imported from JP (user approval 01-12, original art): Congratulations letters
  2 «o» / 7 «t» aliased to 13 / 11 (dropped duplicates), the effects from the WW Result_Reward fill, parade_ranking10's 224
  textures = the WW 2016 parade_ranking ones (same table), kept privately (pvp_parade_orig); the PVP badge is our English PVP.
- Server: the finished week's top 10 once, at the first request of a new game week (`pvp.paradeShown`); otherwise no ranker;
  the player stands at their own rank when it is in the top 10. Names never repeat inside a list.
- Benched (pvp5a, fake clock +1 week): the Parade with 10 real avatars, crowns, names, banner and PVP badge
  (`reference\pvp\ours_pvp_parade_bench.png` vs `pvp_parade_congratulations.jpg`); SKIP to the home, no crash.
- **«200 ERROR :199» after the login bonus (08-12-2026).**
  - Symptom: on Mondays the client rejected the Parade answer with «A server error has occurred. (200 ERROR :199)», skipped the scene and went home (phone 07-12; reproduced on the companion on emulator instance 1 by resetting `pvp.paradeShown`).
  - Cause: a generated opponent with **6 accessories**. `pickLook` gives a set body's setCloth pieces and sometimes one extra accessory; a 5-piece set (Pirate 262) plus the extra makes 6. The client accepts at most 5.
  - Bisected on the emulator: empty list OK, own avatar OK, generated 1-5 OK, the same 10 cut to 5 accessories OK. 2xxxxx accessories (202047) show fine.
  - 01-12 passed only because no ranker drew a 5-piece set plus an extra.
  - Fix: `pickLook` keeps at most `MAX_ACCESSORIES` = 5 (`test-pvp-opponents.js` `at_most_five_accessories`). Checked on the companion: the Parade shows all 10.

## Part 6 (01-12): Ticket Draws and the PvP prize currencies

Plan `docs/superpowers/plans/2026-12-01-pvp-part6.md`; research (private) `tmp\pvp\part6\RESEARCH.md`.

- **Prize currencies by week** (`make-pvp.js` ourCurrencies): type 41 id 41 was one currency the original renamed per event:
  Spooky Cookie 2020-10-13/20, Holiday Draw Ticket 2020-12-08..29, Moogle Point 2021-02-09..23, else Draw Ticket (our ids 2 / 1
  / 3 / 0); type 40 was the Platinum Ticket until its draw ended (2020-10-20), then the Draw Ticket.
- **Ticket Draws** (N40755; `gacha.js` withTicketDraws): Bronze B0309 LV 1-3, Silver B0392 LV 4-8, Gold B0311 LV 5-8, five Blue
  Fairy Evolve Medals for one ticket (payType 4/5/6 = userPoint.drawTicket1-3), listed in every week after their story unlock
  (750 / 790), uniform levels (user 01-12, declared in the Notice). B0312 (Silver LV 3-8, until 2018-09-13) stays off.
- **Platinum Ticket Draw** B0456 listed after its 2020-10-20 end. **Blue Fairy Deals** B0370 / B0418 (I-142) built from the
  medal ids with the notices' guaranteed first medal. Web Catalog: Bronze / Silver / Gold rows and filters with their icons.
- **Bench 01-12 (save pvp6a: Bronze 2, Silver 3, Gold 4, Draw Points 7, Platinum 5, master rev 427):** every plate shows its own
  balance; a Silver draw gave five Blue Fairy LV 7 / 6 / 5 / 7 / 4 and Silver 3 → 2, the others unchanged.
