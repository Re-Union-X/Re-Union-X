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
  const sessionMs = () => (deps.sessionRealMs ? deps.sessionRealMs() : realNow());
  const weeks = () => masterRows('pvp').map((pvp) => ({ pvp }));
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
      const setups = rules.deckSetups(state(), kbs, { medals: deps.deckMedals(), normalDeck: deps.normalDeck, slots: deps.slots });
      // the pet 6th slot never repeats a medal of a setup, nor another setup's pet slot (final review I3)
      const used = new Set(kbs.flatMap((kb) => setups[kb]).filter((x) => x > 0));
      return { keybladeIds: ids, userDecks: kbs.map((kb) => {
        const pet = Number(deps.petBaseSlot(kb)) || 0;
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
    return rules.removalsOf(state(), userMedalIds, answeredKeyblades().kbs);
  }

  // ---- battle loop (Part 3) ----
  // the player's snapshot with the setups in play (the ones /pvp/keyblade answers)
  function snapshot() {
    const snap = deps.playerSnapshot();
    const decks = keybladeAnswer();
    const setups = Object.fromEntries(decks.userDecks.map((d) => [d.userKeybladeId, d.deckMedals]));
    return { ...snap, kbIds: decks.keybladeIds, setups };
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
    const built = drawn.map((o) => ({ o, m: build(o) })).sort((a, b) => a.m.attackAverage - b.m.attackAverage);
    const list = built.map((x) => x.o);
    s.vs = { weekIndex: wi, seed, list, power };
    savePlayer();
    // each card's rank shows its difficulty, as in the original (every opponent ranked above the player): the easiest card near,
    // the hardest far (user 01-12; the cards stay sorted from the easiest to the hardest). Part 5 replaces the rank itself.
    const own = rankIn(w.pvp.pvpId, s.wins[wi]);
    const rankOfCard = (i) => Math.max(1, Math.min(own - 1, Math.round(own * CARD_RANK[i])));
    return built.map(({ m }, i) => {
      return { supportUser: m.element, attackAverage: m.attackAverage, defenceAverage: m.defenceAverage,
        pvpRank: rankOfCard(i), pointRatio: POINT_RATIO,
        // the opponent's Spirit outfit on the card (the /pet/coordinate object, as in the battle); no pet: 0 as benched in Part 3
        userPetCoordinate: m.pet && m.pet.userPetCoordinate ? m.pet.userPetCoordinate : 0 };
    });
  }

  function start(body, ok) {
    const refuse = (why) => { console.log(`[pvp] refused: ${why}`); return { status: 200, body: { ret: ret() } }; };
    const w = liveWeek();
    if (!w) return refuse('no live week');
    const s = state();
    const o = (s.vs?.list || []).find((x) => x.vsUserId === Number(body?.vsUserId));
    if (!o) return refuse(`vsUserId ${body?.vsUserId} not in the last list`);
    const snap = snapshot();
    const m = opponentBuilder(w, snap, Number.isFinite(s.vs.power) ? s.vs.power : undefined)(o);
    const res = rules.startBattle(s, { dayIndex: today(), weekIndex: clock.weekIndex(sessionMs()), vsUserId: o.vsUserId, pvpId: w.pvp.pvpId, vip: vip() });
    if (!res.ok) return refuse(res.why);
    savePlayer();
    const pvp = {
      keybladeIds: m.keybladeIds, guiltBurstLv: snap.guiltBurstLv, memberCount: m.keybladeIds.length,
      userData: { ...snap.userData, user: { ...snap.userData.user, userName: o.name } },
      userKeyblades: m.userKeyblades, userDecks: m.userDecks, userAvatar: m.userAvatar, emblemIds: snap.emblemIds,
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

  // the battle week's pvpScoreReward rows (scoreStartReward..scoreEndReward of its pvp row)
  function scoreRowsOf(pvpId) {
    const w = masterRows('pvp').find((r) => r.pvpId === pvpId);
    if (!w) return [];
    return masterRows('pvpScoreReward').filter((r) => r.scoreRewardId >= w.scoreStartReward && r.scoreRewardId <= w.scoreEndReward);
  }

  function clear(body) {
    const s = state();
    const pvpId = s.battle?.pvpId;
    const c = rules.clearBattle(s, body?.resultType);
    if (c.counted) {
      // each reached row is marked paid only once all its presents went out; a row that fails is retried at the next counted
      // clear and never stops the rows after it (final review I2)
      for (const r of rules.scoreRowsDue(s, c.weekIndex, scoreRowsOf(pvpId))) {
        try {
          for (let k = 0; k < (r.validReward || 0); k++) {
            deps.addPresent(r.type[k], r.id[k] || 0, r.num[k], `PvP: ${r.score} points`, r.skillId?.[k] || undefined, r.skillLv?.[k] || undefined);
          }
          rules.markPaid(s, c.weekIndex, r.scoreRewardId);
        } catch (e) { console.log(`[pvp] point prize row ${r.scoreRewardId}: ${e.message}`); }
      }
      try { deps.missionCount('pvp', 1); } catch (e) { console.log(`[pvp] mission count: ${e.message}`); }
      console.log(`[pvp] clear resultType ${body?.resultType}: status ${c.status}, +${c.gained} (week ${c.weekIndex}: ${c.points} points, ${c.wins} wins)`);
      savePlayer();
    } else console.log(`[pvp] clear not counted (no battle started), status ${c.status}`);
    // assigning existing keys keeps their place: the client reads the /stage/clear keys in order
    const out = { ret: ret(), ...deps.clearBody() };
    out.userPvpRanking = { rank: rankIn(s.weeks[c.weekIndex], c.wins), class: 1, point: c.points };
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
        pvpRank: rankIn(w.pvp.pvpId, s.wins[wi]), openRankingId: w.pvp.rankingId, numParticipant: NUM_PARTICIPANT } });
    }
    if (p === '/pvp/keyblade') {
      if (method === 'POST') {
        const s = state();
        if (Array.isArray(body?.keybladeIds)) s.keybladeIds = body.keybladeIds.map(Number).filter((n) => Number.isSafeInteger(n) && n >= 0);
        if (Array.isArray(body?.userDecks)) {
          const posted = body.userDecks.map((d) => ({ kbId: Number(d.userDeckId) - rules.PVP_DECK_BASE, medals: d.medals }))
            .filter((d) => d.kbId > 0);
          const res = rules.saveSetups(s, posted, { medals: deps.deckMedals(), kbIds: selectedKeyblades(), slots: deps.slots });
          if (!res.ok) console.log(`[pvp] setups not saved: ${res.error}`);
        }
        savePlayer();
      }
      return ok({ pvp: keybladeAnswer() });
    }
    if (p === '/pvp/vs_list') return ok({ vsUsers: vsUsers() });
    if (p === '/pvp/start') return start(body, ok);
    if (p === '/pvp/clear') return clear(body);
    if (p === '/ranking/pvpParade') return ok({ pvpParade: { pvpClass: 1, rankingPvpTopRanker: [] } });
    if (RANKING_KEYS[p]) {
      const s = season();
      return ok({ [RANKING_KEYS[p]]: { rankingDatas: [], rankingStatus: 2, rankingTermStart: s.start, rankingTermEnd: s.end } });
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

  return { respond, liveWeek, servedRows, achievementsRanking, removals };
}
const PAST = ['2015-01-01 00:00:00', '2015-01-07 23:59:59'];
const STATUS_LIVE = 2, STATUS_NO_EVENT = 5;

module.exports = routesPvp;
module.exports.offAnswer = offAnswer;
module.exports.NUM_PARTICIPANT = NUM_PARTICIPANT;
