// Coliseum PvP routes (PvP Part 1 Task 3; plan docs/superpowers/plans/2026-11-30-pvp.md, spec
// docs/superpowers/specs/2026-11-30-pvp-design.md, client formats docs/notes/server.md#pvp and docs/notes/pvp.md).
// Every listed key is mandatory (a missing one = «200 ERROR :<action>»):
// - GET /pvp (195): pvp {pvpId, playNumber, pvpPoint, pvpClass, pvpRank uint; openRankingId uint64; numParticipant uint}.
//   pvpId = a row of the master pvp table, used by the client without a check (a missing row = crash). The live week comes from
//   pvp-rules.js pickWeek (one original week per game week, among those the player can play); playNumber = tries left today.
//   No week qualifies: offAnswer (the «You cannot participate yet.» state; exact form settled on the bench, docs/notes/pvp.md).
// - GET/POST /pvp/keyblade (196/197): only ret until Part 2 (a pvp.userDecks with the normal deck ids replaced the normal decks
//   and crashed every battle, bench 14-10); the POSTed keybladeIds are kept in player.pvpKeybladeIds.
// - GET /pvp/vs_list (198) vsUsers [{supportUser (player element), attackAverage, defenceAverage, pvpRank, pointRatio 10000,
//   userPetCoordinate 0}]; pointRatio / 10000 = the «Points x» shown; three opponents (pvp-opponents.js; Part 3 = mirror of the player's PvP setups), a new list every call.
// - POST /pvp/start (193) {vsUserId}: pvp {keybladeIds, guiltBurstLv, memberCount, userData {user, userPoint, userDetail,
//   stageResumption, medalResumption}, userKeyblades, userDecks, userAvatar, emblemIds, userMedals, userSkills, [pet]}. NO statusMsg
//   (a string there is shown as a server error). Uses a try; refused (bare ret) without a live week, a listed vsUserId or a try.
// - POST /pvp/clear (194) {resultType 1 win / 2 loss / other draw}: the /stage/clear body (deps.clearBody, same key order) with
//   userPvpRanking {rank, class, point}, status 1/2/3 (drives the result scene) and getLux 0. Counted once per started battle;
//   the week's newly reached pvpScoreReward rows go to the Presents, mission counter 28 (pvp) +1.
// - GET /pvp/rewardlist (203) {pvpPoint, scoreRewardId [] paid this week}.
// - GET /ranking/pvpParade (199); GET /ranking/pvp, /own, /border (200-202) {rankingDatas [], rankingStatus 2, rankingTermStart,
//   rankingTermEnd}; POST /pvp/entry (204), DELETE /pvp/lock (205): only ret (Part 5 fills the rankings).
// Panel sequence: DELETE /pvp/lock -> /pvp -> /pvp/keyblade -> /pvp/vs_list.
'use strict';
const rules = require('./pvp-rules');
const opponents = require('./pvp-opponents');

const NUM_PARTICIPANT = rules.NUM_PARTICIPANT; // the virtual ladder of pvp-rules (Part 5)
// «Points x%01.1f» on the opponent card = pointRatio / 10000 (client FUN_0097df14, constant DAT_01763f00 = 10000.0; bench
// 01-12: 100, 10 and 1 all read x0.0): 10000 = x1.0, the spec's fixed multiplier
const POINT_RATIO = 10000;
// card ranks as a share of the player's rank: near / middle / far band above the player (original lists, research 01-12)
const CARD_RANK = [0.92, 0.7, 0.5];
const RANKING_KEYS = { '/ranking/pvp': 'pvpRanking', '/ranking/pvp/own': 'pvpRankingOwn', '/ranking/pvp/border': 'pvpRankingBorder' };

// GET /pvp when no week qualifies: a served row (the client reads it without a check), no tries, no ranking
function offAnswer(rows) {
  const first = rows.slice().sort((a, b) => a.startTime.localeCompare(b.startTime))[0];
  return { pvpId: first ? first.pvpId : 0, playNumber: 0, pvpPoint: 0, pvpClass: 1, pvpRank: 0, openRankingId: 0, numParticipant: 0 };
}

function routesPvp(deps) {
  const { player, savePlayer, masterRows, realNow, clock, serverTime, ret, storyDate, ownedSeries, seriesOf } = deps;
  const state = () => (player.pvp ||= rules.newState());
  // the pet feature (KHUX_PET): off = the 6th slot is always 0
  const petOn = () => (deps.petOn ? !!deps.petOn() : true);
  const sessionMs = () => (deps.sessionRealMs ? deps.sessionRealMs() : realNow());
  const weeks = () => masterRows('pvp').map((pvp) => ({ pvp }));
  const shared = Number.isSafeInteger(deps.pvpPlayerId) && deps.pvpPlayerId > 0 ? deps.sharedPvp : null;
  const sharedKey = (wi, pvpId) => `${wi}:${pvpId}`;
  const myRank = (wi, pvpId, wins) => shared?.rank(sharedKey(wi, pvpId), deps.pvpPlayerId) ?? rankIn(pvpId, wins);
  const vip = () => !!(deps.vipActive && deps.vipActive());
  const today = () => clock.dayIndex(realNow());

  function liveWeek(realMs = sessionMs()) {
    const s = state();
    const before = JSON.stringify(s.weeks);
    const w = rules.pickWeek(weeks(), s, { weekIndex: clock.weekIndex(realMs), ownedSeries: ownedSeries(), storyDate: storyDate(), seriesOf });
    if (JSON.stringify(s.weeks) !== before) savePlayer();
    return w;
  }

  // the week's Keyblades in play: per required series (holdKeyblade order) the player's choice (POST keybladeIds, kept in order, one
  // per series, owned) else the first owned Keyblade of that series; no live week: none
  function selectedKeyblades() {
    const w = liveWeek();
    if (!w) return [];
    const owned = deps.ownedKeyblades();
    const series = (kb) => seriesOf(owned.find((k) => k.userKeybladeId === kb)?.keybladeId);
    const need = w.pvp.holdKeyblade.slice(0, w.pvp.validHoldKeyblade).map(seriesOf);
    const picked = [];
    for (const kb of state().keybladeIds || []) {
      const c = series(kb);
      if (c !== undefined && need.includes(c) && !picked.some((x) => series(x) === c)) picked.push(kb);
    }
    for (const c of need) {
      if (picked.some((x) => series(x) === c)) continue;
      const k = owned.slice().sort((a, b) => a.userKeybladeId - b.userKeybladeId).find((x) => seriesOf(x.keybladeId) === c);
      if (k) picked.push(k.userKeybladeId);
    }
    return picked;
  }

  // pvp {keybladeIds, userDecks}: userDecks never empty (an empty list crashes the deck-edit scene); with no live week one setup of
  // the first owned Keyblade answers the login-time fetch
  // the Keyblades whose setups the client is sent: the week's, or (no live week) the first owned one
  function answeredKeyblades() {
    const ids = selectedKeyblades();
    return { ids, kbs: ids.length ? ids : deps.ownedKeyblades().slice(0, 1).map((k) => k.userKeybladeId) };
  }
  function keybladeAnswer() {
    try {
      const { ids, kbs } = answeredKeyblades();
      // I-499: no PvP week running = nothing to equip: an empty setup, so no Medal is marked «PVP» (and kept from being sold) in a
      // mode the player cannot open. The stored setups stay for the next week.
      if (!ids.length) return { keybladeIds: [], userDecks: kbs.map((kb) => ({ userDeckId: rules.pvpDeckId(kb), userKeybladeId: kb,
        deckMedals: Array(Math.max(1, deps.slots(kb))).fill(0), petBaseSlotMedal: 0 })) };
      const setups = rules.deckSetups(state(), kbs, { medals: deps.deckMedals(), normalDeck: deps.normalDeck, slots: deps.slots });
      // the pet 6th slot never repeats a medal of a setup, nor another setup's pet slot (final review I3)
      const used = new Set(kbs.flatMap((kb) => setups[kb]).filter((x) => x > 0));
      const owned = new Set(deps.deckMedals().map((m) => m.userMedalId));
      return { keybladeIds: ids, userDecks: kbs.map((kb) => {
        // the setup's own pet slot once the player confirmed one (I-369), else the normal active deck's
        const stored = (state().pets || {})[kb];
        const pet = !petOn() ? 0 : stored !== undefined ? (owned.has(Number(stored)) ? Number(stored) : 0) : Number(deps.petBaseSlot(kb)) || 0;
        const petSlot = pet > 0 && !used.has(pet) ? pet : 0;
        if (petSlot) used.add(petSlot);
        return { userDeckId: rules.pvpDeckId(kb), userKeybladeId: kb, deckMedals: setups[kb], petBaseSlotMedal: petSlot };
      }) };
    } catch (e) {
      // the client fetches /pvp/keyblade at login: never an answer without pvp.userDecks (final review I5)
      console.log(`[pvp] /pvp/keyblade: ${e.message}`);
      const kb = (deps.ownedKeyblades()[0] || { userKeybladeId: 1 }).userKeybladeId;
      return { keybladeIds: [], userDecks: [{ userDeckId: rules.pvpDeckId(kb), userKeybladeId: kb, deckMedals: [0], petBaseSlotMedal: 0 }] };
    }
  }

  // GET /user/medal/preremove: the PvP slots of the medals, among the setups the client was sent (final review I4)
  function removals(userMedalIds) {
    return rules.removalsOf(state(), userMedalIds, answeredKeyblades().ids); // no week: none sent (I-499)
  }

  // POST /user/medal/remove (I-038): the removed medal leaves the PvP setups and pet slots
  function removeMedal(userMedalId) { rules.removeMedalFrom(state(), userMedalId); }

  // ---- battle loop (Part 3) ----
  // the player's snapshot with the setups in play (the ones /pvp/keyblade answers)
  function snapshot() {
    const snap = deps.playerSnapshot();
    const decks = keybladeAnswer();
    const setups = Object.fromEntries(decks.userDecks.map((d) => [d.userKeybladeId, d.deckMedals]));
    const petSlots = Object.fromEntries(decks.userDecks.map(d => [d.userKeybladeId, d.petBaseSlotMedal]));
    return { ...snap, kbIds: decks.keybladeIds, setups, petSlots };
  }

  // Part 4: the opponents are generated (pvp-opponents.js generate) from the server's context (deps.pvpOpponentCtx: medal pool,
  // the week's Keyblade series, traits, Avatar Board parts, pet outfits); the player's power is the mirror's card average.
  // Without the dep, or when it fails (logged), the Part 3 mirror is served: the panel never breaks.
  // power: the player's power when the list was built (s.vs.power), so /pvp/start builds exactly the card (final review M3)
  const playerPower = (snap) => opponents.mirrorOpponent(snap, { vsUserId: 0, name: '' }).attackAverage;
  function opponentBuilder(w, snap, power = playerPower(snap)) {
    const mirror = (o) => opponents.mirrorOpponent(snap, o);
    if (!deps.pvpOpponentCtx) return mirror;
    let ctx;
    try {
      ctx = deps.pvpOpponentCtx(w.pvp, power);
    } catch (e) {
      console.log(`[pvp] generator off: ${e.message}`);
      return mirror;
    }
    // per opponent: a throw inside generate, or an opponent with no Keyblade or an empty deck, serves the mirror (final review
    // I1 / I2: the panel never breaks and the client never gets a battle without medals)
    return (o) => {
      try {
        const m = opponents.generate(snap, o, ctx);
        if (!m.keybladeIds.length || m.userDecks.some((d) => !d.deckMedals.some((x) => x > 0))) throw new Error('no Keyblade or an empty deck');
        return m;
      } catch (e) {
        console.log(`[pvp] generator off: ${e.message}`);
        return mirror(o);
      }
    };
  }

  // Complete the client record at read time. The other worker only supplies public
  // gameplay fields. In particular, never persist a viewer profile in a defence.
  function renderDefence(snap, defence) {
    const local = snap.userData, team = defence.battleData;
    return {
      user: { ...local.user, ...team.user },
      userPoint: { ...local.userPoint, ...team.userPoint },
      userDetail: { ...local.userDetail, ...team.userDetail },
      stageResumption: { resumptionStatus: 0, stageId: 0, raidId: 0, colosseumStageId: 0 },
      medalResumption: { userShuffleSkills: [], resumptionStatus: 0 },
    };
  }

  // Capture only the normalized battle data and the public ranking row from this bound player context.
  function enterShared() {
    const w = liveWeek();
    if (!shared || !w) return;
    const snap = snapshot(), user = snap.userData.user;
    const m = opponents.mirrorOpponent(snap, { vsUserId: deps.pvpPlayerId, name: user.userName, savedTeam: true });
    if (!m.keybladeIds.length || m.userKeyblades.length !== m.keybladeIds.length
      || m.userDecks.some((d) => !d.deckMedals.some((x) => x > 0))) return;
    const pick = (obj, fields) => Object.fromEntries(fields.filter(k => obj?.[k] !== undefined).map(k => [k, obj[k]]));
    const battleData = {
      user: { userId: deps.pvpPlayerId, nativeUserId: deps.pvpPlayerId, userName: user.userName, ...pick(user, ['gender']) },
      userPoint: pick(snap.userData.userPoint, ['baseHp', 'hp', 'maxHp', 'attack', 'defense', 'guiltBurstLv']),
      userDetail: { ...pick(snap.userData.userDetail,
        ['level', 'luxRank', 'isGuilt', 'titleLeftId', 'titleRightId', 'titlePlateId', 'unionId']), isPet: m.pet ? 1 : 0 },
    };
    const publicSnap = { userData: battleData, emblemIds: snap.emblemIds.slice() };
    shared.enter(sharedKey(clock.weekIndex(sessionMs()), w.pvp.pvpId), deps.pvpPlayerId, {
      m, row: rankingRow(publicSnap, m, battleData.user, 0, 0), battleData,
      emblemIds: publicSnap.emblemIds, guiltBurstLv: snap.guiltBurstLv, name: user.userName,
    });
    if (shared.publish) { savePlayer(); shared.publish(); }
  }

  function vsUsers() {
    const w = liveWeek();
    if (!w) return [];
    const s = state(), wi = clock.weekIndex(sessionMs());
    const snap = snapshot();
    // a new list at every open (plan: «after every battle and every reopen»; final review m5)
    s.vsSeq = (s.vsSeq || 0) + 1;
    const seed = s.vsSeq * 7919 + wi;
    // tiers by the week's wins: easier, even, harder (Part 4); each card keeps its seed so /pvp/start builds the same opponent
    const t = opponents.tierOf((s.wins || {})[wi]);
    const drawn = opponents.vsList(snap, { seed }).map((o, i) => ({ ...o, tier: Math.min(8, Math.max(1, t - 1 + i)), slot: i, seed: seed * 3 + i + 1 }));
    const power = playerPower(snap);
    const build = opponentBuilder(w, snap, power);
    // listed from the easiest to the hardest (bench 01-12: inside the band the natural powers can cross); the stable sort
    // keeps the drawn order on equal powers
    const key = sharedKey(wi, w.pvp.pvpId);
    const defenders = shared?.rank(key, deps.pvpPlayerId)
      ? shared.rows(key).filter((d) => d.id !== deps.pvpPlayerId).slice(0, drawn.length) : [];
    const built = drawn.map((o, i) => {
      const d = defenders[i];
      if (!d) return { o, m: build(o) };
      const name = d.name;
      return { o: { ...o, name, defender: d }, m: { ...d.m, element: { ...d.m.element, supportUserId: o.vsUserId } } };
    }).sort((a, b) => a.m.attackAverage - b.m.attackAverage);
    const list = built.map((x) => x.o);
    s.vs = { weekIndex: wi, seed, list, power };
    savePlayer();
    // each card's rank shows its difficulty, as in the original (every opponent ranked above the player): the easiest card near,
    // the hardest far (user 01-12; the cards stay sorted from the easiest to the hardest). Part 5 replaces the rank itself.
    const own = rankIn(w.pvp.pvpId, s.wins[wi]);
    const rankOfCard = (i) => Math.max(1, Math.min(own - 1, Math.round(own * CARD_RANK[i])));
    return built.map(({ m, o }, i) => {
      return { supportUser: m.element, attackAverage: m.attackAverage, defenceAverage: m.defenceAverage,
        pvpRank: o.defender?.rank ?? rankOfCard(i), pointRatio: POINT_RATIO,
        // the opponent's Spirit outfit on the card (the /pet/coordinate object, as in the battle); no pet: 0 as benched in Part 3
        userPetCoordinate: m.pet && m.pet.userPetCoordinate ? m.pet.userPetCoordinate : 0 };
    });
  }

  function start(body, ok) {
    const refuse = (why) => { console.log(`[pvp] refused: ${why}`); return { status: 200, body: { ret: ret() } }; };
    const w = liveWeek();
    if (!w) return refuse('no live week');
    const s = state();
    if (shared && s.vs?.weekIndex !== clock.weekIndex(sessionMs())) return refuse('stale opponent list');
    const o = (s.vs?.list || []).find((x) => x.vsUserId === Number(body?.vsUserId));
    if (!o) return refuse(`vsUserId ${body?.vsUserId} not in the last list`);
    const snap = snapshot();
    const m = o.defender?.m ?? opponentBuilder(w, snap, Number.isFinite(s.vs.power) ? s.vs.power : undefined)(o);
    const res = rules.startBattle(s, { dayIndex: today(), weekIndex: clock.weekIndex(sessionMs()), vsUserId: o.vsUserId, pvpId: w.pvp.pvpId, vip: vip() });
    if (!res.ok) return refuse(res.why);
    if (shared) s.battle.defenderId = o.defender?.id ?? null;
    savePlayer();
    const pvp = {
      keybladeIds: m.keybladeIds, guiltBurstLv: o.defender?.guiltBurstLv ?? snap.guiltBurstLv, memberCount: m.keybladeIds.length,
      userData: o.defender ? renderDefence(snap, o.defender) : { ...snap.userData, user: { ...snap.userData.user, userName: o.name } },
      userKeyblades: m.userKeyblades, userDecks: m.userDecks, userAvatar: m.userAvatar, emblemIds: o.defender?.emblemIds ?? snap.emblemIds,
      userMedals: m.userMedals, userSkills: m.userSkills,
    };
    // the opponent's pet (mirrorOpponent): Gear medals under synthetic ids, their skills in pet.userSkills (the client resolves the
    // opponent's ids there: the Spirit trick panels showed empty, bench 01-12)
    if (m.pet) pvp.pet = m.pet;
    return ok({ pvp });
  }

  // a week's prize brackets: the rankingReward rows between its rankingPvp row's first and last id (one table for every class)
  function bracketsOf(pvpId) {
    const w = masterRows('pvp').find((r) => r.pvpId === pvpId);
    const rk = w && masterRows('rankingPvp').find((r) => r.rankingId === w.rankingId);
    if (!rk) return [];
    const a = rk.pvpStartRank[0], b = rk.pvpEndRank[0];
    return masterRows('rankingReward').filter((r) => r.rankingRewardId >= a && r.rankingRewardId <= b);
  }
  // the rank of a week's wins on that week's curve (pvp-rules rankOf: its top bracket's end at 33 wins)
  const rankIn = (pvpId, wins) => rules.rankOf(wins, rules.topEnd(bracketsOf(pvpId)));

  // ---- week-end prize (Part 5 Task 3) ----
  // Every finished week with battles pays its prize bracket (the rank of its wins) to the Present Box once, on the first request
  // after the week change (server.js runs it before every handler, so before any write prunes the week), and arms the end-of-week
  // popup Ranking_Result_PvP: /ranking/reward/check {type: 6} sends it once (lastRankingResults; WW shows the final rank only).
  function settleWeeks(realMs = sessionMs()) {
    const s = state(), cur = clock.weekIndex(realMs);
    if (Number.isInteger(s.settledBefore) && s.settledBefore >= cur) return 0;
    let n = 0;
    for (const w of rules.weeksToSettle(s, cur)) {
      const pvpId = s.weeks[w], br = bracketsOf(pvpId);
      const row = masterRows('pvp').find((r) => r.pvpId === pvpId);
      const rank = myRank(w, pvpId, s.wins[w]), b = rules.bracketOf(br, rank);
      try {
        for (let k = 0; b && k < (b.validReward || 0); k++) {
          deps.addPresent(b.type[k], b.id[k] || 0, b.num[k], `PvP week prize (rank ${rank})`, b.skillId?.[k] || undefined, b.skillLv?.[k] || undefined);
        }
      } catch (e) { if (deps.strictSettlement) throw e; console.log(`[pvp] week ${w} prize: ${e.message}; retried at the next request`); s.settledBefore = w; savePlayer(); return n; }
      (s.results ||= []).push({ rankingId: row ? row.rankingId : pvpId, rank, rankingRewardId: b ? b.rankingRewardId : 0 });
      s.settledBefore = w + 1;
      n++;
      console.log(`[pvp] week ${w} (pvp ${pvpId}) settled: ${s.wins[w] || 0} wins, rank ${rank}, bracket ${b ? b.rankingRewardId : 'none'}`);
    }
    s.settledBefore = cur;
    savePlayer();
    return n;
  }
  const pendingResult = () => (state().results || []).length > 0;
  // /ranking/reward/check {type: 6} (action 142): the HSC answer shape (routes-hsc.js), PvP results instead, sent once
  function rewardCheck() {
    const s = state(), res = s.results || [];
    const body = { lastRankingResults: [], rankingRewardIds: [], openRankingIds: [], rankingReward: [] };
    for (const x of res) {
      body.lastRankingResults.push({ lastRankingId: x.rankingId, lastRank: x.rank, lastUnionRank: 0, pvpClass: 1 });
      if (x.rankingRewardId) body.rankingRewardIds.push(x.rankingRewardId);
      body.openRankingIds.push(x.rankingId);
    }
    if (res.length) { s.results = []; savePlayer(); console.log(`[pvp] week results shown: ${res.length}`); }
    return body;
  }

  // ---- ranking screens 199-202 (Part 5 Task 4) ----
  // Rows are generated players of the live week (pvp-opponents generate, seeded by week and rank, the tier of the wins that
  // rank needs); each row is the full PvP player record the client reads (decompile FUN_00787d54: userData {user, userDetail},
  // userAvatar, userKeyblades, userMedals, userSkills, pet when isPet, emblemIds, pvp {keybladeIds}, userPvpRanking). One bad
  // row fails the whole answer, so a row that cannot be built is left out. Built once per game week and list (memo).
  const RANK_USER_BASE = 7000000;
  const rankMemo = new Map();
  // wins that give a rank on a week's curve (the inverse of rules.rankOf)
  const winsFor = (rank, top) => Math.max(0, Math.round(33 * Math.log(rules.NUM_PARTICIPANT / rank) / Math.log(rules.NUM_PARTICIPANT / Math.max(1, top))));
  const pointsFor = (wins) => wins * rules.WIN_POINTS + Math.max(0, 35 - wins) * rules.OTHER_POINTS;
  // pvp {keybladeIds, userDecks}: the row's pvp object goes through the /pvp/keyblade parser (FUN_0079a240 -> FUN_00792bf4),
  // which requires the userDecks array: without it every row failed and /ranking/pvp showed «200 ERROR :200» (bench 01-12)
  function rankingRow(snap, m, user, rank, point) {
    const row = {
      userData: { user, userDetail: { ...(snap.userData.userDetail || {}), pvpClass: 1, isPet: m.pet ? 1 : 0 } },
      userAvatar: m.userAvatar, userKeyblades: m.userKeyblades, userMedals: m.userMedals, userSkills: m.userSkills,
    };
    if (m.pet) row.pet = m.pet;
    return Object.assign(row, { emblemIds: snap.emblemIds || [], pvp: { keybladeIds: m.keybladeIds, userDecks: m.userDecks || [] }, userPvpRanking: { rank, class: 1, point } });
  }
  // used: the names already in this list (18 names, at most ~25 rows: a repeat only once all are used; bench 01-12)
  function generatedRow(build, snap, wi, rank, top, used = new Set()) {
    const wins = winsFor(rank, top);
    const seed = (wi * 100003 + rank) >>> 0;
    let name = opponents.vsList(snap, { seed, count: 1 })[0].name;
    if (used.has(name)) name = opponents.NAMES.find((n) => !used.has(n)) || name;
    used.add(name);
    const o = { vsUserId: RANK_USER_BASE + rank, name, tier: opponents.tierOf(wins), slot: 1, seed };
    const m = build(o);
    const id = RANK_USER_BASE + rank;
    return { m, row: rankingRow(snap, m, { ...snap.userData.user, userId: id, nativeUserId: id, userName: name }, rank, pointsFor(wins)) };
  }
  // the live week's rows, or another game week's (week = {pvp} row, wi its game week: the Parade shows the finished one)
  function generatedRows(list, ranks, week = null, weekIndex = null) {
    const w = week || liveWeek();
    if (!w) return [];
    const wi = weekIndex ?? clock.weekIndex(sessionMs()), top = rules.topEnd(bracketsOf(w.pvp.pvpId));
    const key = `${wi}:${w.pvp.pvpId}:${list}`;
    if (rankMemo.has(key)) return rankMemo.get(key);
    const snap = snapshot();
    // one generator context per list (final review: it scans the gacha catalogue, parts and pools; once per row was slow)
    const build = opponentBuilder(w, snap);
    const out = [], used = new Set();
    for (const rank of ranks) {
      try { out.push(generatedRow(build, snap, wi, rank, top, used)); } catch (e) { console.log(`[pvp] ranking row ${rank}: ${e.message}`); }
    }
    if (rankMemo.size > 16) rankMemo.clear();
    rankMemo.set(key, out);
    return out;
  }
  function rankingAnswer(p) {
    const w = liveWeek();
    const term = deps.fakeWeek ? deps.fakeWeek(sessionMs()) : season();
    const answer = (rows, status = 2) => ({ rankingDatas: rows, rankingStatus: status, rankingTermStart: term.start, rankingTermEnd: term.end });
    if (!w) return answer([]);
    const s = state(), wi = clock.weekIndex(sessionMs());
    const sharedRows = shared?.rows(sharedKey(wi, w.pvp.pvpId)) || [];
    const enrolled = sharedRows.some(({id}) => id === deps.pvpPlayerId);
    const viewer = enrolled ? snapshot() : null;
    const rows = (enrolled ? sharedRows : []).map(entry => {
      const { user, userDetail } = renderDefence(viewer, entry);
      return rankingRow({ userData: { userDetail }, emblemIds: entry.emblemIds }, entry.m, user, entry.rank, entry.point);
    });
    if (enrolled && p === '/ranking/pvp') return answer(rows.slice(0, 10));
    if (enrolled && p === '/ranking/pvp/own') {
      const i = sharedRows.findIndex(({id}) => id === deps.pvpPlayerId);
      return answer(rows.slice(Math.max(0, i - 1), i + 2));
    }
    if (p === '/ranking/pvp') return answer(generatedRows('top', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]).map((x) => x.row));
    if (p === '/ranking/pvp/border') {
      const ends = [...new Set(bracketsOf(w.pvp.pvpId).map((b) => b.endRank))].sort((a, b) => a - b);
      return answer(generatedRows('border', ends).map((x) => x.row));
    }
    // own: the player between the generated ranks just above and below; no battle this week = «You did not participate» (4)
    if (!((s.played || {})[wi] > 0)) return answer([], 4);
    const mine = rankIn(w.pvp.pvpId, s.wins[wi]);
    const snap = snapshot();
    const me = opponents.mirrorOpponent(snap, { vsUserId: 0, name: snap.userData.user.userName });
    const meRow = rankingRow(snap, me, snap.userData.user, mine, s.points[wi] || 0);
    const near = generatedRows(`own${mine}`, [mine - 1, mine + 1].filter((r) => r >= 1 && r <= rules.NUM_PARTICIPANT));
    const above = near.filter((x) => x.row.userPvpRanking.rank < mine).map((x) => x.row);
    const below = near.filter((x) => x.row.userPvpRanking.rank > mine).map((x) => x.row);
    return answer([...above, meRow, ...below]);
  }
  // /ranking/pvpParade (199): the client shows ScenePvpParade («Congratulations!», parade_10.json, lwf parade_ranking10 /
  // Parade_Congratulations) at login whenever the list has exactly 10 rankers, and keeps no memory of it (decompile
  // FUN_00e0bbf0, bench 01-12). So: the finished week's top 10, once, at the first request of a new game week (pvp.paradeShown);
  // otherwise no ranker. The player stands at their own rank when it is in the top 10.
  function paradeAnswer() {
    const none = { pvpClass: 1, rankingPvpTopRanker: [] };
    const s = state(), wi = clock.weekIndex(sessionMs()), prev = wi - 1;
    const pvpId = s.weeks[prev];
    if (s.paradeShown === wi || !pvpId) return none;
    s.paradeShown = wi;
    savePlayer();
    const row = masterRows('pvp').find((r) => r.pvpId === pvpId);
    if (!row) return none;
    const key = sharedKey(prev, pvpId);
    if (shared?.rank(key, deps.pvpPlayerId)) {
      const top = shared.rows(key).slice(0, 10);
      const played = new Set(shared.results(key).map(({attackerId}) => attackerId));
      // A partial shared ladder cannot fill the stock 10 slots. Never synthesize missing
      // rankers or promote lower ranks into vacancies; unplayed ranks remain unresolved.
      if (top.length !== 10 || top.some(({id, rank, m}, i) =>
        rank !== i + 1 || !played.has(id) || !m.userKeyblades[0])) return none;
      return { pvpClass: 1, rankingPvpTopRanker: top.map(({row: x, m, rank, point}) => ({
        userData: { user: x.userData.user }, userKeyblade: m.userKeyblades[0],
        userAvatar: m.userAvatar, rank, point,
      })) };
    }
    const week = { pvp: row };
    const ranked = generatedRows(`parade${prev}`, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], week, prev)
      .map(({ m, row: x }) => ({ userData: { user: x.userData.user }, userKeyblade: m.userKeyblades[0], userAvatar: m.userAvatar,
        rank: x.userPvpRanking.rank, point: x.userPvpRanking.point }));
    if (ranked.length !== 10) return none;                       // fewer than 10 never shows a half Parade
    const mine = (s.played || {})[prev] > 0 ? rankIn(pvpId, (s.wins || {})[prev]) : 0;
    if (mine >= 1 && mine <= 10) {
      const snap = snapshot(), me = opponents.mirrorOpponent(snap, { vsUserId: 0, name: snap.userData.user.userName });
      ranked[mine - 1] = { userData: { user: snap.userData.user }, userKeyblade: me.userKeyblades[0], userAvatar: me.userAvatar,
        rank: mine, point: (s.points || {})[prev] || 0 };
    }
    console.log(`[pvp] Parade of week ${prev} (pvp ${pvpId})${mine && mine <= 10 ? `, the player at ${mine}` : ''}`);
    return { pvpClass: 1, rankingPvpTopRanker: ranked };
  }

  // the battle week's pvpScoreReward rows (scoreStartReward..scoreEndReward of its pvp row)
  function scoreRowsOf(pvpId) {
    const w = masterRows('pvp').find((r) => r.pvpId === pvpId);
    if (!w) return [];
    // one row per id: a master with repeated rows (weeks share their prize ids) paid a reached row once per copy (10-12-2026)
    const seen = new Set();
    return masterRows('pvpScoreReward').filter((r) => r.scoreRewardId >= w.scoreStartReward && r.scoreRewardId <= w.scoreEndReward
      && !seen.has(r.scoreRewardId) && seen.add(r.scoreRewardId));
  }

  function clear(body) {
    const s = state();
    const b = s.battle;
    const c = rules.clearBattle(s, body?.resultType);
    const pvpId = b?.pvpId ?? s.lastClear?.pvpId;
    if (c.counted) {
      if (shared) {
        s.lastClear.pvpId = pvpId;
        if (typeof b.defenderId !== 'undefined' && c.weekIndex === clock.weekIndex(sessionMs())) {
          shared.record(sharedKey(c.weekIndex, pvpId), deps.pvpPlayerId, b.defenderId, b.n, c.status, c.points);
        }
        s.lastClear.sharedRank = myRank(c.weekIndex, pvpId, c.wins);
      }
      // each reached row is marked paid only once all its presents went out; a row that fails is retried at the next counted
      // clear and never stops the rows after it (final review I2)
      for (const r of rules.scoreRowsDue(s, c.weekIndex, scoreRowsOf(pvpId))) {
        try {
          for (let k = 0; k < (r.validReward || 0); k++) {
            deps.addPresent(r.type[k], r.id[k] || 0, r.num[k], `PvP: ${r.score} points`, r.skillId?.[k] || undefined, r.skillLv?.[k] || undefined);
          }
          rules.markPaid(s, c.weekIndex, r.scoreRewardId);
        } catch (e) { if (deps.strictSettlement) throw e; console.log(`[pvp] point prize row ${r.scoreRewardId}: ${e.message}`); }
      }
      try { deps.missionCount('pvp', 1); } catch (e) { if (deps.strictSettlement) throw e; console.log(`[pvp] mission count: ${e.message}`); }
      console.log(`[pvp] clear resultType ${body?.resultType}: status ${c.status}, +${c.gained} (week ${c.weekIndex}: ${c.points} points, ${c.wins} wins)`);
      savePlayer();
      shared?.publish?.();
    } else console.log(`[pvp] clear not counted (no battle started), status ${c.status}`);
    // assigning existing keys keeps their place: the client reads the /stage/clear keys in order
    const out = { ret: ret(), ...deps.clearBody() };
    out.userPvpRanking = { rank: (shared ? s.lastClear?.sharedRank : undefined) ?? myRank(c.weekIndex, pvpId, c.wins), class: 1, point: c.points };
    out.status = c.status;
    out.getLux = 0;
    return { status: 200, body: out };
  }

  function season() {
    const [y, m] = serverTime().slice(0, 7).split('-').map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const mm = String(m).padStart(2, '0');
    return { start: `${y}-${mm}-01 00:00:00`, end: `${y}-${mm}-${last} 23:59:59` };
  }

  function respond(p, method, body) {
    const ok = (extra = {}) => ({ status: 200, body: { ret: ret(), ...extra } });
    if (p === '/pvp') {
      // the week of the session (the served masters are cut at login: a fake Monday passing with the game open must not switch
      // pvpId), the tries of the real day
      const weekMs = sessionMs();
      const w = liveWeek(weekMs);
      if (!w) return ok({ pvp: offAnswer(masterRows('pvp')) });
      const s = state(), wi = clock.weekIndex(weekMs);
      return ok({ pvp: { pvpId: w.pvp.pvpId, playNumber: rules.triesLeft(s, today(), vip()), pvpPoint: s.points[wi] || 0, pvpClass: 1,
        pvpRank: myRank(wi, w.pvp.pvpId, s.wins[wi]), openRankingId: w.pvp.rankingId,
        numParticipant: shared?.rank(sharedKey(wi, w.pvp.pvpId), deps.pvpPlayerId) ? shared.count(sharedKey(wi, w.pvp.pvpId)) : NUM_PARTICIPANT } });
    }
    if (p === '/pvp/keyblade') {
      if (method === 'POST') {
        const s = state();
        if (Array.isArray(body?.keybladeIds)) s.keybladeIds = body.keybladeIds.map(Number).filter((n) => Number.isSafeInteger(n) && n >= 0);
        if (Array.isArray(body?.userDecks)) {
          const posted = body.userDecks.map((d) => ({ kbId: Number(d.userDeckId) - rules.PVP_DECK_BASE, medals: d.medals,
            pet: petOn() && d.petBaseSlotMedal !== undefined ? d.petBaseSlotMedal : undefined }))
            .filter((d) => d.kbId > 0);
          const res = rules.saveSetups(s, posted, { medals: deps.deckMedals(), kbIds: selectedKeyblades(), slots: deps.slots });
          if (!res.ok) console.log(`[pvp] setups not saved: ${res.error}`);
        }
        savePlayer();
        if (shared?.publish) enterShared();
      }
      return ok({ pvp: keybladeAnswer() });
    }
    if (p === '/pvp/entry' && method === 'POST' && shared) { enterShared(); return ok(); }
    if (p === '/pvp/vs_list') {
      if (shared?.publish) enterShared();
      return ok({ vsUsers: vsUsers() });
    }
    if (p === '/pvp/start') return start(body, ok);
    if (p === '/pvp/clear') return clear(body);
    // a failure never breaks the scene: empty lists (logged)
    if (p === '/ranking/pvpParade') {
      try { return ok({ pvpParade: paradeAnswer() }); } catch (e) { console.log(`[pvp] parade: ${e.message}`); return ok({ pvpParade: { pvpClass: 1, rankingPvpTopRanker: [] } }); }
    }
    if (RANKING_KEYS[p]) {
      try { return ok({ [RANKING_KEYS[p]]: rankingAnswer(p) }); } catch (e) {
        console.log(`[pvp] ${p}: ${e.message}`);
        const t = deps.fakeWeek ? deps.fakeWeek(sessionMs()) : season();
        return ok({ [RANKING_KEYS[p]]: { rankingDatas: [], rankingStatus: 2, rankingTermStart: t.start, rankingTermEnd: t.end } });
      }
    }
    if (p === '/pvp/rewardlist') {
      const s = state(), wi = clock.weekIndex(sessionMs());
      return ok({ pvpPoint: s.points[wi] || 0, scoreRewardId: ((s.paid || {})[wi] || []).slice() });
    }
    return ok();
  }

  // served master rows (server.js servedMasterRows): the live week's pvp / rankingPvp row runs over the current game week in fake
  // time (deps.fakeWeek: {start, end} strings); every other row is moved to PAST, so a stale original date never shows («Ends in
  // 0 minutes», bench 30-11) and no other week can look open
  function servedRows(name, rows, realMs = sessionMs()) {
    if (name !== 'pvp' && name !== 'rankingPvp') return rows;
    const w = liveWeek(realMs);
    const wk = w ? deps.fakeWeek(realMs) : null;
    const liveId = w ? (name === 'pvp' ? w.pvp.pvpId : w.pvp.rankingId) : null;
    return rows.map((r) => {
      const id = name === 'pvp' ? r.pvpId : r.rankingId;
      const [s, e] = id === liveId ? [wk.start, wk.end] : PAST;
      return name === 'pvp' ? { ...r, startTime: s, endTime: e } : { ...r, startDatetime: s, endDatetime: e };
    });
  }

  // /stage/achievements (action 169) pvpRanking: the «Select a mode.» popup (client FUN_00db133c, research 30-11, docs/notes/pvp.md)
  // reads only the last rankingStatus received and userDetail.isPet: 5 = PVP card disabled with «No event is being held.»
  // (106140105), 3 = disabled with «Gathering ranking data...», else (with a Spirit) enabled. 2 = a week is live.
  function achievementsRanking(realMs = sessionMs()) {
    const w = liveWeek(realMs);
    return { rankingStatus: w ? STATUS_LIVE : STATUS_NO_EVENT, userPvpRanking: { rank: 0, class: 0, point: 0 } };
  }

  return { respond, liveWeek, servedRows, achievementsRanking, removals, removeMedal, settleWeeks, pendingResult, rewardCheck };
}
const PAST = ['2015-01-01 00:00:00', '2015-01-07 23:59:59'];
const STATUS_LIVE = 2, STATUS_NO_EVENT = 5;

module.exports = routesPvp;
module.exports.offAnswer = offAnswer;
module.exports.NUM_PARTICIPANT = NUM_PARTICIPANT;
