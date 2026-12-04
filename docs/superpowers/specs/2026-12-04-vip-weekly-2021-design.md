# I-348 part 4: weekly VIP quests Dec. 2020 - Feb. 2021 from the 2021 master (design)

Date 2026-12-04. Issue I-348 (non-event WW content found by the I-344 audit). User choice 04-12: approach B.

## Intent

From the week of 2020-12-21 to the week of 2021-02-22, serve the weekly «VIP!» Special quests the way the 2021 WW
live master (ReLux donation) has them: the original set of quests of each week and their original objective
rewards. Today those weeks come from the khuxwiki tables (catalogue `vip_recurring_weekly`) and miss about 27 quests
(two «VIP! Gems» a week, four «VIP! Draw Ticket Quest», three «VIP! Moogle Points Quest»). Same rule as I-379: the
original data wins over the wiki.

## What exists today

- `server/make-special.js` `weeklyEntries`: one «week version» per catalogue row of a recurring set (vip-medal,
  vip-gems, vip-skill, vip-jewels-avatar, vip-draw-ticket ...), evStage ids frozen in `special_periods.json`
  `weekly.versions`, quest look (world, room, target, level, objective texts) from the set's catalogue quest, rewards
  from the row's three texts.
- The seven «Materials» quests (Chip & Dale, Cid, Gems, Huey & Dewey & Louie, Magic Broom, Munny Moogle, Subslot)
  are the permanent entries vip-materials / vip-materials-2: not in scope.
- Donor rows (`pkg/server_master/evStage.json` cat 1 rows 8-73, stages 40845-40992): one stage each, map
  `stg70000`, 0 AP, three objectives «Complete without having to continue» with their rewards
  (`submissionRewardType/ItemId/ItemNum`). The donor has no rows for the week of 2020-12-14 and only one Gems quest
  for 2020-12-07.

## Approaches

- A: add only the missing quests from the donor, keep the wiki weeks as they are. Smallest, but the served weeks keep
  wiki rewards next to original ones.
- **B (chosen):** for the weeks 2020-12-21 .. 2021-02-22 the donor decides the set and the rewards of every weekly VIP
  single quest; weeks the donor lacks (2020-12-07, 2020-12-14) stay on the catalogue.
- C: also take the donor's map stg70000 and its enemies for every VIP quest. Left out: our VIP quests already have their
  maps and quest look, and the visible difference for the player is the rewards.

## Design

1. Private extract (outside the repo, like the other ReLux extracts):
   `private/donations/relux_2026-11/verified/vip_weekly_2021.json`: per donor row {week start, quest name, three
   rewards as (type, id, num)}, with a provenance header. Read by make-special.js through `KHUX_VIP_WEEKLY_2021`;
   without it the catalogue weeks stay (as today).
2. `weeklyEntries`: inside the donor window the catalogue rows are replaced by the donor rows, mapped to our sets by
   name («VIP! Draw Ticket Quest» = vip-draw-ticket; «VIP! Gems» x2 = key @week and @week#2). Rewards are built from
   the donor ids directly (no text parsing); a reward the 4.3.1 master lacks is reported and gets the set filler, as today.
3. «VIP! Moogle Points Quest» is new: a new recurring set entry in `special_periods.json` (quest look from its
   catalogue quest if the catalogue has it, otherwise the closest VIP quest look; to settle when building), periods of
   Feb. 2021.
4. Existing evStage ids stay frozen; new versions take the next free ids. A comparison report (served rewards before /
   after, per week) is produced before the regen and kept in `tmp/i348p4/`.
5. Regen, revision bump, bench: a Feb. 2021 week (Gems x2 + Moogle Points) and a Dec. 2020 week, clear one quest and
   check the three rewards in Presents. Notices: the Special notice gets one line (weeks Dec. 2020 - Feb. 2021 from the
   original 2021 data).

## Left to the builder

The exact names of the catalogue quests to use for new sets, the Moogle Points reward type mapping (check the donor
type id against the master), test updates in test-make-special.js.
