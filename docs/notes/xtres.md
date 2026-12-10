# x3 [ex tres] (I-391 / I-327)

The title button «x3 [ex tres]» opens the x3 top: Classic Kingdom (five mini-games), the Limited-Time Challenge,
Community (rooms and chat), Settings, links, Home. Single player here.

## Server (`server/routes-xtres.js`, tests `server/test-xtres.js`)

| Action | Request | Answer |
|---|---|---|
| 235 | GET /xtres/top | `tickerText` (our line), `keybladeChallenge {isValid 1, isOpen 0, endDate 2099-12-31 23:59:59}` |
| 226 | GET /board/notice | `newApplicationUsers []`, `newFollowRooms []` (Community badges) |
| 218 | GET /lsi/game | `lsiGames [{lsiGameId, lsiGroupId, lsiName, lsiGameModeName, lsiTargetScore, lsiTotalScore, lsiHighScores [3], lsiIsClear}]`, `lsiIsAllClear` |
| 219 | POST /lsi/game/start {lsiGameId} | `seed` (any random integer) |
| 220 | POST /lsi/game/clear {lsiGameId, lsiGetScore, st} | `lsiTotalScore`, `lsiHighScores`, `lsiIsFirstClear` + the 218 body |
| 221-223 | GET /ranking/lsi, /own, /party | `lsiRanking {rankingDatas, rankingStatus 2, rankingTermStart, rankingTermEnd}`: the player alone (best play), party empty |
| 238 / 239 | GET / POST /lsi/code | `platform 0`, `productCode ""` (never issued) |
| 156 | GET /system/serverstatus | `ret.isCommunicationMaintenance true`: Community shows its maintenance popup; Home ignores it |

Every listed key is required by the client («200 ERROR :<action>» otherwise).

Scores (original notice «Requirements Halved», January 2019): a game's total = the sum of all plays; the first time it
reaches the target the player gets xtresMisc 2001 Jewels (600) in the Presents; the 3 best plays are the high scores.
State: `player.lsi[gameId] = {total, highs, clear}`.

`isOpen 0`: the original challenge issued a product code for a KINGDOM HEARTS III Keyblade (PS4 / Xbox One); here the
button shows «The product code will be added in a later update.».

## Master (`server/make-xtres.js`, from `make-game-tables.js`)

- `lsiGame`: the rows of the last game data (a local reference file, `KHUX_LSI_SRC`); `helpUrl` points to
  `/web/xtres/help/classic_XX.html` on the game server, which serves the archived text of the original help pages
  (a local reference copy, never versioned; pictures and style sheets were not archived).
- The game ends on the console screen: QUIT opens the high score popup (Give Up goes back to the select).
- The x3 «Home» button goes to the KHUX home (WW client behaviour, label «Home»), not to the title.
- `xtresMisc`: rows 1 (ticker scroll time), 2000 (days of the «Issue within» label), 2001 (Jewels per first clear, 600).
  The client reads them without a check: a missing row crashes.

## Client resources

The Classic Kingdom select and games are in the WW resources. The x3 top, its settings, the challenge start-up and
screens and the Classic Kingdom rankings are the JP 4.3.1 originals (`recon/tools/jp_coco_layouts.txt`, section x3,
`patch=xtres_bg` for the two backgrounds loaded by path). Their pictures hold no text; the client writes the labels.
