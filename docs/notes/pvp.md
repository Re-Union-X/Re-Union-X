# Coliseum PvP (I-120)

Spec `docs/superpowers/specs/2026-11-30-pvp-design.md`, plan `docs/superpowers/plans/2026-11-30-pvp.md`. Request formats:
[server](server.md#pvp) and the header of `server/routes-pvp.js`.

## Part 1 (30-11): master rows, week rotation, the PVP card

- **Master** (`server/make-pvp.js`, private week record `KHUX_PVP_SRC`): 158 `pvp` / `rankingPvp` rows (2018-05 .. 2021-05),
  419 `pvpScoreReward` rows (Deluxe 1,000 / 1,500 / 2,000 rescaled to 600 / 750 / 900), the PvP `rankingReward` brackets and
  stage 78610 / 78620. Revision 421, then 422.
- **Week** (`server/pvp-rules.js`): one original week per game week, among those whose required Keyblades the player owns
  (by series = `keyblade.category`) and whose date is not after the story date; stored per game week.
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
