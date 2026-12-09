# I-164 resource balance: Moogle Shop and fixes (design)

Date: 9 December 2026. Issue: I-164 (docs/ISSUES.md). Related: I-412, I-122, I-102, I-330.

## Intent

Every game mode is now served, so the economy is checked as a whole (user request 19-10). The user's frame (09-12):

- A player who wants everything at once can set their Jewels themselves: that is the original «whale» and is out of scope.
- The reference player is the **free player with VIP** (VIP is free for everyone on this server). The question is whether the
  restored game gives that player every resource the original gave, and how the Moogle Shop should look.

An economy inventory (private study, 09-12) found that the free player with VIP lacks nothing: one-off rewards pay about
950,000 Jewels over the whole story, weekly income is about 3,000 Jewels early and 6,100 late, and every Keyblade can reach
its maximum (gems beyond +35 bought with the Jewels earned, as in the original). Several sources repeat without limit
(I-234 campaigns that never close, Limited campaigns every 6 real weeks, weekly PvP prizes, a kept Free Deal's daily pull):
**the user keeps them as they are**.

## Goals

1. **Moogle Shop opening as the original.** The Moogle Shop came with Ver. 3.4.0 on 19 September 2019 (notices 57832, 58013).
   It opens when the player's story date reaches that day: story quest **881** cleared (quests 881-885 are dated 2019-09-19
   in the story calendar, `gacha_catalog.json` `story`). Before that it lists nothing.
2. **Original prices, limits and periods.** The reference is the original sources already used by `server/make-moogleshop.js`
   (khuxwiki, the WW screenshot `reference\moogle_shop\moogle_shop_01.png`, notices). The donated 2021 `moogleshop` table is
   **not** a source: its private verification calls it inconsistent (every price 100, dates rewritten, 28 of 35 items
   disagree with the khuxwiki).
3. **Trait Medals on the story calendar.** The original sold Trait Medals in the Moogle Shop at given times
   (`docs/notes/moogle_shop.md` «Trait Medals in the Moogle Shop»): #155 x30 for 300 Jewels once (2019-10, notice 59270),
   Black Friday daily line-up (2019-11, notice 60076, numbers not written), 12 Trait Medals x15 for 800 Jewels one week each
   (February 2020, notices 63137/63138), 35 rows x10 for 1,000 Jewels with no limit (2020-12-07 .. 2021-03-07, khuxwiki),
   #189-#313 in their deal windows (khuxwiki «Moogle Shop from X to Y», price and quantity unknown for March-November 2020).
   Each offer shows in the story weeks of its original window (the same story-week rotation as the draw Shop).
4. **Universal Trait Medal (ours, not original; user 03-12 / 09-12).** One medal that gives a trait to **any** medal.
   Picture: the Illustrated Moogle medal (301445) in Trait Medal greyscale (user 09-12; it matches no existing Trait Medal).
   Sold in the Moogle Shop: **100 Jewels each, no limit** (user 09-12, second decision; was 5 a week at 1,000), **only after the story** (story quest 979 cleared; user 09-12:
   the player then uses it freely on whatever they want). It does **everything** a Trait Medal does on its own medal (user 09-12):
   +1 random trait and +1 dot, and with the dots full it unlocks or re-rolls the guilt like an identical copy, on **any** medal.
5. **After the story (user 09-12, choice 1).** The story calendar stops at the last story week (quest 979, 2021-06-09). The
   Moogle Shop then shows the permanent rows and, from then on, the universal Trait Medal; past calendar offers do not come back.
6. **Fixes found by the study:**
   - Continue (user 09-12: verify first): bench what the client does with fewer than 100 Jewels. If it has its own «not enough
     Jewels» path, the server refuses below 100 as the original; if it always sends the request, keep today's behaviour (the
     balance drops to 0; rare case) and report it: no client patch without a new user decision.
   - **Outcome 09-12:** the 100-Jewel traits ARE original (khuxwiki Traits Standard 02/25/21-05/30/21; VIP Exclusive weeks
     12/2020-02/2021); they keep that window only (story quests 961-978). The shop follows four original periods
     (2019-09-19 video list, 2020-10-01 Munny traits, 2020-10-12 renewal, 2021-02-25 list): `server/moogleshop_source.json`.
   - **Row prices (user 09-12):** the trait rows at 100 Jewels with no limit (Ground/Aerial Enemy DEF -70%, Extra Attack 50%,
     STR +1500, Damage in Raids +50%) are suspected ReLux Team choices, not original values (they would make the universal
     Trait Medal and the other traits pointless). Every row's price, limit and window is verified on original data (notices
     incl. the WJE «Moogle Shop Sale» lines, khuxwiki history, WW screenshots); a value with no original source is reported to
     the user before it is served.
   - Riku & Moogle (90296, sells for 500 Jewels; user 09-12: verify the original first): check whether the original free 5★
     deals (B0417/B0437/B0496) could drop it (notices, Details / Draw Odds, banner art). Original -> keep it (like the other
     repeating sources the user kept); our error only -> take it out of those pools.
   - I-412 (done before this plan, 09-12): sell-0 materials can no longer be sold; the Keyblade Materials quests get the map
     material spots of their original khuxwiki totals.
7. **Notices**: the Moogle Shop opening date, the calendar offers, the universal Trait Medal (not original, IMPORTANT tag not
   needed: INFORMATION), and the Keyblade Materials spots (rebuilt positions).

## Non-goals

- No change to the repeating sources listed in Intent (user decision).
- No new weekly gem deal: the Moogle Shop gems (2019: P/S/M x20 for 3,500; from 2021-02-25 all seven at 10 Jewels each, original) and the Gem Boards cover the Keyblades.
- No Moogle Shop rotation of past offers after the story (choice 1).
- Developer compensation Presents, special login campaigns, JP-only raid rewards and the Spirit slot rules stay for a later
  I-164 part (still listed in the I-164 row).

## Anti-goals

- The shop must never sell something the free player could not get in the original at that story point (no cheap gems before
  quest 881).
- No forced master re-download each week (the reason approach B was dropped).

## Constraints

- The client lists `GET /moogleshop/list` rows `{moogleshopId, limitCount}`; an empty list shows «No items available.»
  (moogle_shop.md «Data and API»). Rows are the master table `moogleshop` (make-moogleshop.js).
- Timed rows (`display` 1) already get `endDate` = next Monday 08:00 fake time and a weekly reset of exchanges
  (`moogleshopBought` / `moogleshopWeek`, server.js).
- Trait Medals are type 9 medals tied to one medal (medaglie.md «Trait Medal (I-084)»): fused on their medal they add a trait
  and a dot. The client accepts as «dot» material any medal of **type 8**; the trait itself is decided by the server
  (`afterEnhanceUserMedal.userShuffleSkills`).
- Story date: last cleared story quest -> its tranche date (`storyTranche`, `gachaData.shopWindow`); inside a tranche the
  weeks rotate one per real week; the last tranche (979) has one week.
- New pictures go to the resources (originals.tsv / generated pack), never to the public repo (legal rules).

## Approaches

- **A (chosen by the user 09-12): the server filters the list.** The `moogleshop` table holds every row with its original
  window (story dates); `GET /moogleshop/list` returns the rows valid for the player's story week, nothing before quest 881.
  Same mechanism as the draw Shop and the events; no master change per week.
- B: one `moogleshop` master per story tranche, re-downloaded by the client at each tranche change. Rejected: a download at
  every change, and the closed shop before 881 would need another trick.

## Design

1. **Rows with windows.** make-moogleshop.js gives each row `startDate` / `endDate` = its original window in story dates
   (permanent rows: from 2019-09-19; Trait Medal offers: their notice / khuxwiki windows). The served list keeps a row when
   the player's story week (shopWindow from..to) overlaps the window and quest 881 is cleared.
2. **Calendar Trait Medal rows.** Item rows (type 2) with `itemType` 3 (medal) and the Trait Medal id, quantity, price and
   `count` (exchange limit) of the original offer; `display` 1 with the weekly reset where the original offer was weekly.
   Unknown price / quantity (March-November 2020): the format of the nearest known offer, declared in the Notices.
3. **Universal Trait Medal.** A new medal row (type 8, 6★ Trait-style: STR/DEF 1, cost 999, own medalId and Album entry,
   name «Universal Trait Medal», flavor explaining it), picture = Illustrated Moogle greyscale (Medal_L / Medal_S, private
   files `tmp\universal_tm\final\`, served through originals.tsv `loc`). Fusion: on any medal it adds one random trait and one
   dot, and with the dots full the guilt (unlock / re-roll), as a Trait Medal on its own medal. Refused targets: none decided by
   the user beyond what the client itself refuses (support medals type 9/10 and Trait Medals cannot take traits). Moogle Shop
   row: x1, 100 Jewels, no limit, from quest 979 cleared (user 09-12).
4. **After the story** (user 09-12): the last original list stays open (rows on sale at the end of service, 2021-05-30, extend to
   2099-12-31); the five 100-Jewel traits stay at **1,000 Jewels**, no limit (user 09-12, second thought: not removed after one
   quest, priced so the universal Trait Medal still makes sense), plus the universal Trait Medal.
5. **Continue / Riku & Moogle**: as Goals 6, with tests.
6. **Notices**: one Moogle Shop notice section; the Keyblade Materials line in the Special notice.

## Left to the builder

- Exact original windows of each existing row (gems, support medals, traits) from the khuxwiki / notices; when no date is
  known, from the opening (2019-09-19).
- Whether the Black Friday line-up (2019-11) can be rebuilt (numbers not written) or is left out (declared).
- The medalId and Album placement of the universal Trait Medal, and how fusion recognises it (type 8 path).
- Bench plan (resources build for the picture, master revision bump after the resources are installed).
