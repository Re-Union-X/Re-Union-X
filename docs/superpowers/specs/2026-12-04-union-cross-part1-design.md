# Union Cross, Part 1: playable solo rooms (I-056) — design

Date: 2026-12-04. Status: draft for the user's approval.

## Intent

Bring back **Union Cross**, the multiplayer quest mode of the original game (2017-2021), as it was when a host
started a room and **nobody joined**: the player alone in a room, the boss battle, the original stage rewards and
the Cross Coins. Every game mode must be playable in the restoration; Union Cross is the last big mode still
missing (today the panel opens, the deck screen works, then the client waits for a Photon server, times out and
shows its connection error).

## Goals

1. Quest > Union Cross opens a room with the player alone, starts the battle, and ends with the result screen
   (clear, give up, continue), with no crash and no connection error.
2. The events and stages are the **original ones** of the donated 2021 worldwide master (`multi` 13,490 event
   rows, `multiStage` 1,106 stages, `multiTimemission` 3,930, `multiTalk` 280), on their **original maps** (JP
   4.3.1 `multi_stage/mp_stg<id>*.bin`, 4,160 files in our local JP data).
3. The event shown follows the player's **Story week**, as the other event modes do.
4. A **Union Cross Catalog** in the **Game Catalog** (Events tab banner, «Details: all catalogs»), like the
   Event, Raid, Coliseum and Avatar Board catalogs: one card per original event with its banner, **Keep** one past
   event, the KEPT tab on the left, filters.
5. The original rewards of each stage are paid: completion mission, time missions, MVP rewards, and the
   **Cross Coins** (reward type 32) into **one balance** (the client's `userPoint.multiPoint`), never expiring.
6. The Union Cross missions (Beginner / Daily / Limited conditions that count Union Cross clears) count.
7. Every deviation from the original is explained in the Notices.

## Non-goals

- Play with other real players (LAN or online). Rooms always have one player.
- Companions controlled by the computer: the original never filled rooms with NPCs.
- **Cross Boards** (spending the Cross Coins): Part 2, after its own research (running: `tmp\uc_boards`).
- Stages with no original map: left out of Part 1; the research on the 62 missing stages (`tmp\uc_missing`)
  decides later whether they come back from another source or are rebuilt.

## Anti-goals (failure even if it «works»)

- A crash on any reachable screen (the known one: `PopupNormal_Continue_Multi`, 9-slice on the missing Plate21,
  I-049) or a soft lock in the room waiting for players.
- A stage served on a map that is not its own without saying so (no silent stand-ins).
- Rewards or coins paid twice, or a revision that goes down.
- Square Enix files, download sources or decompiled code in the public repo.

## Constraints

- **Base code: ReLux.** The ReLux Team authorized the reuse of their whole donated package (user, 04-12). Their
  server (`Reddit Donators\ReLux Team\KHUX_pacchetto_18_11_2026\pkg\server`) is a branch of ours and already
  has: `photon.js` (376 lines: Photon reliable UDP framing, Protocol16 encode/decode, Diffie-Hellman + AES
  encryption, responders for Authenticate 230, JoinLobby 229, JoinRandomGame 225, CreateGame/JoinGame 226/227 with
  a redirect from master to game server, SetProperties 252, RaiseEvent handling), `multi.js` (actions 158-166:
  status, talk, create/recreate with time missions and treasures, start, retire, continue, matching list) and in
  `server.js` the `/multi/clear` route through our `respondStageClear` with `multiClearCoins`. Their game_data
  files (`multi_playable`, `multi_alias`, `multi_poi`, `multi_stage_info`, `multi_theme`, `multi_pool`,
  `multi_events`) document which stages are playable and how shared maps are aliased. Their code is taken and
  adapted, with credit to ReLux (README, THIRD_PARTY_NOTICES, Notices, file headers).
- Our conventions: docs and code comments in English; master revision bump with every master change; resources
  built by `build-resources.ps1`; generated master rows from private sources at regen time (the donated master is
  read from its local path, never committed); tests first (`server/test-*.js`); every deviation in the Notices.
- The client 4.3.1 is unchanged unless a crash forces a layout or patch fix (existing mechanisms: `make_layouts.py`
  layout fixes, game patches).
- The Photon UDP port (5055 by default, `KHUX_PHOTON_PORT`) must work on the bench (LDPlayer) and on the phone
  (the server runs on the device; the client connects to the server's own address).

## Approaches considered

1. **Start from the ReLux code (chosen by the user).** Take `photon.js`, `multi.js` and the `/multi/clear` route,
   fit them to our server (Story calendar, catalogs, revisions, Notices, tests), verify on the bench up to the
   result screen. Fastest; they report the battles working.
2. Write our own Photon emulator with ReLux as a reference only: slower, no gain once their code is authorized.
3. Patch the client to skip Photon and run the battle as a normal quest: touches the client's network and battle
   logic; riskiest, unnecessary if the emulator works.

## How it works (the parts decided)

### Data

- A builder (e.g. `server/make-multi.js`, called by `make-game-tables.js`) writes the master tables `multi`,
  `multiStage`, `multiTimemission`, `multiTalk` from the donated 2021 master (local path, env override), replacing
  today's placeholder rows of `make-multi-tables.js` (multiId 1 on story stage 1010).
- Only **playable** stages are served: a stage is playable when all its map files exist in the JP data (directly or
  through its `stageBinId` alias). The builder writes a report (served / left out with the reason).
- The stage maps go into the resources (`build-resources.ps1`), like the event maps; their POI (enemies, chests,
  reward rows) into `game_data`, as `stage_poi.json` does for events.
- Event rows are grouped into **events** by banner (`bannerUrl`) and date; the many short windows of a row group
  (e.g. 30-minute windows) become one event period. How the original windows worked (bonus windows or the only
  playable times) is checked in the notices/wiki first; **user 04-12: the event is open all day during its period**;
  if the original windows were play-time limits, this is declared {not original}.

### Schedule and panel

- `/multi/status` returns **one** event (the client reads only `multiEvents[0]`): the kept event if there is
  one and it is playable; else the event of the Story week **by the original time-of-day rotation** (user 04-12,
  2a): the original rows rotate 2 to 8 banners a week in daily time windows (e.g. 07:00-01:59 then 30-minute
  windows); the row whose window holds the current time of day (server clock, the Story week's matching day) is
  shown, a gap between windows takes the nearest window, so an event is always open (the «open all day» rule);
  before the first event (2017-07-24) the **first event** is shown (user 04-12, 3a), explained in the Notices.
- The stage of a room is picked as the original did: weighted (`weight`) among the shown row's own
  `stageStartId..stageEndId`, playable stages only (my call: the banner belongs to that row, so banner and boss
  should match without ReLux's world/boss filter; if the bench shows mismatches, raise it with the user).

### Catalog

- **Union Cross Catalog** as a new catalog of the Game Catalog page, built like the others: one card per event with
  its original banner (`bannerUrl` images fetched into the reference banners, cards built by the existing banner
  tools), period, boss/world; **Keep** one past event (Keep replaces the previous one); KEPT tab top left; filters
  (year, world/boss, progress).

### Battle and result

- Photon: the ReLux emulator, one player per room, started with the server (`KHUX_PHOTON=0` turns it off).
- Rewards on `/multi/clear`: completion mission and time missions of the stage, and (**user 04-12**) the damage-MVP
  rank-1 reward and the «No Support Needed» reward, as for a host alone; Cross Coins
  into the one balance (`player.multiPoint`, sent as `userPoint.multiPoint`), never expiring; type 32 rewards never
  become another currency.
- Playable also needs the stage's enemies (my call): missing enemy rows/models are looked for in the 2021 master and
  the JP data and imported as for the event quests, never replaced by another enemy; a stage still missing one is
  left out and reported.
- The Cross Board button (`Button_Mu_Board`) must be safe in Part 1 (my call): an empty board or a message, no
  crash, checked on the bench; the boards come in Part 2.
- Union Cross mission conditions count clears (`missionCount('multi')` or the existing counter names).

### Notices

A «Union Cross» notice (IMPORTANT): solo rooms only, original maps and rewards from the 2021 data (credit ReLux
Team for the data and the room emulator), the schedule rule, the catalog and Keep, the Cross Coins kept for the
Cross Boards (coming), and any stage left out.

## Left to the builder

- The exact Photon gaps between the ReLux code and the 4.3.1 client on our bench (captures in the server log;
  RaiseEvent echo, leave/disconnect, continue).
- The event grouping rule details and ids; the catalog card layout within the existing catalog style.
- Which missing textures/layouts on the room and result screens need fixes (list in `docs/notes/union_cross.md`
  «Layouts and textures»).
- Test split (Photon framing/encryption round trips, `/multi/*` routes, builder, catalog pages, server wiring).

## User decisions (04-12)

- Solo rooms, as the original when nobody joined; base code from ReLux (authorized for full reuse).
- Union Cross Catalog inside the Game Catalog, with the others.
- Alone in a room: the damage-MVP rank-1 reward and «No Support Needed» are paid.
- Events open all day during their period.
- One Cross Coin balance, never expiring (Part 2 boards spend it). Confirmed again by the user after the board research
  (04-12): the original had one coin pool per event (`coinId` = the event's header `multiId`), usable only during that
  event (2017 notice); the single balance is a deviation declared in the Notices {not original}.
- Several events in a week: the original time-of-day rotation, gaps filled by the nearest window; Keep picks any.
- Story weeks before 2017-07-24: the first event is shown, with a Notice line.
