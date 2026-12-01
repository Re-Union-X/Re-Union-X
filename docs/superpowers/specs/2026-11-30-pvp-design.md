# Coliseum PvP (I-120): design

Status: **approved by the user, 30-11-2026.**
Research: private `tmp\pvp\PVP_RESEARCH.md` (client requests and formats, ReLux's implementation, original rules from the Notices).

## Intent

PvP is the last Coliseum mode that does not work. Today the «Select a mode.» PVP card crashes the client after GET /pvp (I-120).
In the original game PvP was played against other players' saved setups. Each week fixed which Keyblades could be used, and the prizes
came from a ranking.

This server has a single player. There are no other players to fight, and a ranking has no value. The user's idea:

- a **weekly rotation**, as in the original;
- prizes by the **number of wins** of the week, not by ranking;
- opponents are **copies of the player** with randomly generated but **sensible** Keyblade and medal setups,
  **weak at first and stronger as the player wins**;
- opponents wear **random avatar board outfits**, so they look different from each other.

PvP also unblocks two items that wait for it:

- I-126, the Blue Fairy medal source: the 2018 tickets pay the Ticket Draw for 7★ Evolve Medals, and from 2019 the
  PvP prizes are Blue Fairy medals;
- I-142, the Blue Fairy Deal.

## Goals

- The PVP card opens the PvP screens. The player can set up a PvP deck, pick one of three opponents, fight, and see the
  win or lose result and the rank result scene, all on the unmodified WW 4.3.1 client.
- One original PvP week per game week, chosen among the weeks the player can play (see Rotation).
- 5 tries a day, counted down; 10 while the VIP benefit is active (decision 12).
- Points per battle and the week's original point prizes.
- Weekly prizes by number of wins, mapped onto the original prize brackets of that week.
- Generated opponents that are sensible and scale with the week's wins (see Opponents).
- Every deviation from the original is explained in the in-game Notices; the main one is marked IMPORTANT.

## Non-goals

- Online play against other people, or uploading the player's setup anywhere.
- A real ranking among players. Rank numbers are shown only because the screens need them.
- The «Darkgnaw Challenge» PvE event (I-344 G02). It is a separate event-quest build and can be served on its own later.

## Anti-goals (a failure even if it technically works)

- Opponents with nonsense setups: medals that do not fit the Keyblade, all supports and no attacks, impossible levels,
  or medals from a later version than the week's.
- Opponents the player cannot beat early, or can never lose to later.
- A PvP deck that overwrites or corrupts the player's normal decks. The 14-10 crash happened this way: sending `userDecks`
  with normal ids replaced the normal decks.
- Any crash on entering the PvP card, including the weeks no Keyblade is owned for.
- Using donated code as is. The ReLux implementation is a reference only (see Approaches).

## Constraints

- Client WW 4.3.1, unmodified. The formats of /pvp/start and /pvp/clear are known only from the automatic schema
  plus ReLux's Frida trace and bench (11-11). Everything must be verified on our bench.
- Known client traps, from the ReLux findings:
  - an empty `pvp.userDecks` crashes the deck-edit scene (bad_alloc);
  - any `statusMsg` string in /pvp/start is shown as a server error;
  - `pvp.userDecks` with the normal deck ids replaces the normal decks;
  - the `pvp` master row is read without a check, so a missing row is a crash.
- Master data changes need a revision bump in the four session scripts. New layouts and textures need a resources build.
- Legal rules: no SE files in the public repo. Donated material is untrusted and local only. The ReLux tables are already
  verified (private `donations\relux_2026-11\verified\pvp.json`, VERIFY.md §5) and are used through the private records path,
  like the event records.
- Our fake clock defines game weeks (Monday 08:00 UTC, `clock.weekIndex`).

## Approaches

| | Approach | Trade-off |
|---|---|---|
| A | Port ReLux's PvP code into our server and extend it | Fastest to a first match, and already benched on the client. But it is donated code written inside one big `server.js`, outside our generated-master, test and Notice pipeline, and the source of their layouts is unknown. |
| **B (chosen)** | **Our own PvP module in our style, ReLux used as a reference** for the client formats and the known crashes | Fits the rest of the server and the rules on donated material. More work than A, but ReLux has already shown where the traps are. |
| C | Like B, but shipped piece by piece to the testers (fixed opponent, then rotation, then prizes, then outfits) | Each step benched, but several tester packages for one feature. |

**The user chose B (30-11).** The work is still benched part by part, as usual. ReLux Team is credited in the
Notices and the docs, as for the rest of their donations.

## Decided by the user (30-11)

1. **Rotation: option 2.** Each game week the server picks one of the 158 original weeks (2018-05 .. 2021-05) among those whose
   required Keyblades (`holdKeyblade`) the player owns. The dates follow our calendar, not the original ones.
2. **Prizes by wins.** This follows the 10-11 ruling «rank rewards become per-event score thresholds calibrated on the original
   cutoffs». The weekly prizes are the original prize table of the chosen week (tickets 2018, Blue Fairy medals 2019, Gems 2020-21),
   paid by wins thresholds instead of rank brackets.
3. **Opponent strength: option 3.** A fixed ladder of strength tiers that rises with the wins of the week. Each opponent is kept
   inside a band around the player's own strength, so it is never far below or far above.
   The count resets every week, with the wins.
4. **Opponents have random Keyblades and random avatar board outfits.** They are drawn only from Keyblades and parts whose art
   is in the served pack. Outfits come from all avatar board parts, not only the parts the player owns. ReLux reused the player's
   own Keyblades and owned parts.
5. **5 tries a day**, as in the original (10 with VIP, decision 12). ReLux never counts them down.
6. **Approach B.**
7. **Ticket Draw for 7★ Evolve Medals in scope**, as a part of its own. It is made payable with the Bronze / Silver / Gold Tickets
   of the 2018 weeks. It stays open for good, with no 31-03-2019 expiry, because the rotation comes back to the 2018 weeks.
   This is declared in a Notice. It unblocks I-126 and I-142.
8. **Deluxe point prizes ~~rescaled~~ original** (amended 01-12, user: a win gives the original 100 points, footage «100 Obtained
   points!»). Every week keeps its original `pvpScoreReward` thresholds (300 / 500, Deluxe also 1,000 / 1,500 / 2,000 = 20 wins
   at most of 35 battles); the earlier rescale to 600 / 750 / 900 is dropped.
9. **Opponents use the week's required Keyblades** with random configurations (level, sub-slots, medals). Fully random Keyblades
   are not used: they would break the week's Keyblade rule.
10. **Weekly Limited PvP missions in scope.** Their rewards follow the period of the chosen week's original date:
    - Silver Tickets from 2018-09;
    - from 2019-03, Blue Fairy [SA Bonus LV 8] for 15 participations and a Platinum Ticket for 30;
    - none after 2020-10.

    This is declared in a Notice.
11. **Rotation also follows the story.** Only weeks whose original date is not later than the content version of the player's
    story progress can be picked. If none can be picked, the PVP card is greyed out with «No event is being held.» (user 30-11).
12. **VIP gives +5 tries a day (user 30-11).** In the original, the Weekly Jewels Extravaganza pass gave +5 PvP tries a day
    (text 106140124 «3,000 Jewel pack = +%d tries»). On this server that pass is the VIP benefit earned with the weekly missions
    (I-134, `vip-benefit.js`), so while VIP is active the player has 10 tries a day. This is declared in a Notice.

## The design

### Rotation and the week

- A private PvP record, built from the verified ReLux tables, gives for each of the 158 weeks:
  - the required Keyblades;
  - `battleTimeout`;
  - Deluxe or regular;
  - the point prize rows;
  - the prize bracket table;
  - the real dates.

  The real dates are used for medal versions and for the Notice, not for scheduling.
- At each game week (`clock.weekIndex`) the server takes the next week, in original date order, that meets two conditions:
  - the player owns its required Keyblades;
  - its original date is not later than the content version of the player's story progress (the same version rule the events use).

  It cycles round when it reaches the end.
  - The choice is stored in the save, so the week does not change if the player gets a Keyblade mid-week.
  - Owning a Keyblade is checked by series, as ReLux does.
- If no week qualifies, the card is greyed out with `Txt_PvP_off` 106140105 «No event is being held.» (user 30-11): the client
  reads `/stage/achievements` `pvpRanking.rankingStatus` 5 (client research 30-11, docs/notes/pvp.md). Nothing crashes.
- Master rows `pvp`, `pvpScoreReward`, `rankingPvp`, the PvP `rankingReward` brackets and stage rows 78610 / 78620 are generated
  by `make-game-tables.js` from the record, with the revision bump.

### Battle loop

- Order of the requests: `DELETE /pvp/lock`, `/pvp`, `/pvp/keyblade`, `/pvp/vs_list`, panel. Then `/pvp/start {vsUserId}`,
  the battle (run by the client), and `/pvp/clear {resultType, maximumDamage, guiltBurstMaximumDamage}`.
- **PvP decks** have their own ids: one deck per required Keyblade, with ids apart from the normal decks.
  - They are stored in the save and are never empty (the client crashes on an empty one).
  - **First use of a Keyblade (user OK 30-11):** the PvP deck is filled with the medals the player has on that Keyblade in
    the normal deck.
    - If a medal would end up in two PvP setups, it stays in the first, and the other setup gets the best free medal that fits.
    - If the Keyblade has no normal deck, the PvP deck is filled like the client's «Optimize Medals»: the player's best medals
      that fit the Keyblade.
  - **Later weeks:** a Keyblade already used in PvP keeps its saved PvP setup; it is not copied again.
  - The player edits PvP decks freely («Equipment» / «Optimize Medals»). Normal decks are never touched.
  - A medal can't be in two PvP setups (original rule). This is checked on POST `/pvp/keyblade`.
  - `removePvpDecks` in preremove (I-038) is filled with the known element format.
- **Tries:** `playNumber` counts down on `/pvp/start` and is reset at the day boundary of the fake clock.
- **Result:** 1 win, 2 loss, anything else a draw. Over time counts as a loss, as in the original; the client already reports it so.
- **Points:** 100 for a win (original, amended 01-12), 10 for a loss or a draw (ours: no original value found), declared in a Notice.
  The «Points x» multiplier stays at x1.0.
- **Point prizes:** the week's `pvpScoreReward` thresholds, paid when they are reached. Regular weeks use 300 / 500.
  Deluxe weeks are rescaled (decision 8).
- **Weekly Limited missions** (decision 10): a weekly participation counter, reset with the week. The mission rows and rewards
  follow the period of the chosen week.

### Ticket Draw for 7★ Evolve Medals (decision 7)

- Serve the permanent Ticket Draw, paid with Bronze / Silver / Gold Tickets (types 37/38/39, payType 4/5/6). The medal levels
  follow the original notice N40755:
  - Gold: LV 5-8;
  - Silver: LV 4-8;
  - Bronze: LV 1-3.
- `docs/notes/shop.md#gold-ticket` describes the current Catalog plate and the currency-icon slot problem. Solving that is part
  of this work, benched on its own.
- The Platinum Ticket (type 40) pays the existing Platinum Ticket Draw.
- Check the Blue Fairy Deal (I-142) once Blue Fairy medals exist.
- The `/pvp/clear` response answers `status` 1/2/3 and `userPvpRanking`. It also counts the existing PvP Daily Challenge
  missions (mission counter 28).

### Wins, rank and prizes

- The only thing that drives progress is the **number of wins in the week**.
- **Prize thresholds:** a number of wins maps onto one bracket of the week's original prize table. The cutoffs are calibrated so
  that the top bracket needs a full week of play (5 tries × 7 days = 35 battles) won almost entirely. The exact cutoffs are left
  to the builder and listed in the Notice.
  - The prize is paid to the Present Box at the week change. If the game was not opened, it is paid on the first login after it.
- **Class and rank** shown on the screens are derived from the wins: class 1..8 by wins thresholds, and a rank among 100 virtual
  players that improves with wins. The ranking screens (199-202) list the generated opponents of the week, so they are not empty.

### Opponents

- **Count and list:** `/pvp/vs_list` gives three opponents, as the original panel shows. The list is re-rolled after every
  battle and on reopening the panel.
- **Base:** a copy of the player element with:
  - its own id;
  - a KH-style name;
  - a level and union that fit the strength tier.
- **Keyblades:** the week's required Keyblades (decision 9). Each opponent gets a random configuration of them: level and
  sub-slots according to the tier, and medals placed in sensible slots. The opponent's Keyblade rows use synthetic ids, so they
  never clash with the player's cached rows.
- **Medals, a sensible build:**
  - they fit the slot and the Keyblade's Upright / Reversed attribute;
  - each deck has attack medals plus at least one buff or debuff;
  - skills fit the medals;
  - no medal repeats across the opponent's decks;
  - only medals that existed at the chosen week's original date;
  - levels, traits and SA Bonus follow the tier.
- **Strength ladder (option 3):** tiers 1..8 rise with the week's wins. Tier 1 is mostly 3-4★ medals at low level; tier 8 is
  6-7★ medals near max level with traits. The tier is then clamped so that the opponent's power stays inside a band around the
  player's own PvP setup power (proposed 70 % .. 120 %). Power is the attack / defence average the opponent card already shows.
  The three candidates spread slightly around the tier: one easier, one even, one harder. Their «Points x» stays x1.0.
- **Look:** random gender with matching avatar parts, drawn from all avatar board parts whose art is in the served pack, plus
  a random accessory. A pet is copied from the player's pet as ReLux does, with a random pet outfit if one is available.

### Screens and assets

- Import from JP 4.3.1, with our pipeline:
  - the 11+ missing PvP layouts;
  - the 15 `ActionMapPvP_*` battle HUD layouts;
  - the textures;
  - the avatar and pet `pvp_*` motions;
  - the headings.
- Japanese text drawn into textures is rebuilt in English, in the I-345 style. The user approves each one in game (rendered review).
- Regenerate `catalog\missing_layouts.txt` and attach what is left to PvP or Union Cross.

### Notices and docs

- An IMPORTANT Notice «PvP on this server»:
  - opponents are generated, not other players;
  - weeks are picked among the ones you can play;
  - prizes are by wins (the thresholds are listed);
  - the points per battle are ours;
  - the opponents' outfits are random;
  - the Deluxe thresholds are rescaled;
  - the Ticket Draw has no expiry;
  - VIP gives +5 tries a day (decision 12).
- Entries in Differences in detail. Credit to ReLux Team.
- `docs/notes/pvp.md` (new) holds the formats verified on the bench. Also update I-120, I-126, I-142, I-038, README, the site and HANDOFF.

## Left to the builder

- Exact wins cutoffs for class and prize brackets, tier boundaries and the power band, within the rules above.
- Opponent name list, deck generator details and the attack / defence average formula.
- How the PvP record is stored (private records path) and the module layout (`routes-pvp.js` or similar), tests.
- Where `/pvp/entry` (204) sits in the flow and what it needs, and the GET /pvp switch for «You cannot participate yet»
  (bench work).
- The order of the parts: master rows and a crash-free card, then layouts, then the battle loop, then opponents,
  then prizes and missions, then the Ticket Draw, then Notices. Each part is benched.

## Calls made by Claude (to check)

- Points: 100 for a win (original), 10 for a loss or a draw (ours). «Points x» stays x1.0 (amended 01-12).
- Three opponents per list, spread around the tier (easier / even / harder), re-rolled after each battle.
- Power band proposed at 70 % .. 120 % of the player's PvP setup power.
- The top prize bracket needs almost every battle of the week won.
- Weekly prize paid to the Present Box at the week change, or on the first login after it.
- Class and rank derived from wins (100 virtual players). The ranking screens list the generated opponents.
- PvP decks: own ids. The one-medal-per-setup rule is checked on save. The starting content was confirmed by the user (see
  Battle loop).
- The opponent's pet is copied from the player's pet, with a random pet outfit when one is available.
- Random gender for the opponents, with matching avatar parts.
- The Darkgnaw Challenge is left out (separate event).
