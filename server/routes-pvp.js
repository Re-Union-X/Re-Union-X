// Coliseum PvP routes (PvP Part 1 Task 3; plan docs/superpowers/plans/2026-11-30-pvp.md, spec
// docs/superpowers/specs/2026-11-30-pvp-design.md, client formats docs/notes/server.md#pvp and docs/notes/pvp.md).
// Every listed key is mandatory (a missing one = «200 ERROR :<action>»):
// - GET /pvp (195): pvp {pvpId, playNumber, pvpPoint, pvpClass, pvpRank uint; openRankingId uint64; numParticipant uint}.
//   pvpId = a row of the master pvp table, used by the client without a check (a missing row = crash). The live week comes from
//   pvp-rules.js pickWeek (one original week per game week, among those the player can play); playNumber = tries left today.
//   No week qualifies: offAnswer (the «You cannot participate yet.» state; exact form settled on the bench, docs/notes/pvp.md).
// - GET/POST /pvp/keyblade (196/197): only ret until Part 2 (a pvp.userDecks with the normal deck ids replaced the normal decks
//   and crashed every battle, bench 14-10); the POSTed keybladeIds are kept in player.pvpKeybladeIds.
// - GET /pvp/vs_list (198) vsUsers []; GET /ranking/pvpParade (199); GET /ranking/pvp, /own, /border (200-202) {rankingDatas [],
//   rankingStatus 2, rankingTermStart, rankingTermEnd}; GET /pvp/rewardlist (203) {pvpPoint, scoreRewardId []};
//   POST /pvp/entry (204), DELETE /pvp/lock (205), POST /pvp/clear (194): only ret. Parts 3-5 replace these.
// Panel sequence: DELETE /pvp/lock -> /pvp -> /pvp/keyblade -> /pvp/vs_list.
'use strict';
const rules = require('./pvp-rules');

const NUM_PARTICIPANT = 100;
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
      return ok({ pvp: { pvpId: w.pvp.pvpId, playNumber: rules.triesLeft(s, clock.dayIndex(realNow())), pvpPoint: s.points[wi] || 0, pvpClass: 1,
        pvpRank: NUM_PARTICIPANT, openRankingId: w.pvp.rankingId, numParticipant: NUM_PARTICIPANT } });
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
    if (p === '/pvp/vs_list') return ok({ vsUsers: [] });
    if (p === '/ranking/pvpParade') return ok({ pvpParade: { pvpClass: 1, rankingPvpTopRanker: [] } });
    if (RANKING_KEYS[p]) {
      const s = season();
      return ok({ [RANKING_KEYS[p]]: { rankingDatas: [], rankingStatus: 2, rankingTermStart: s.start, rankingTermEnd: s.end } });
    }
    if (p === '/pvp/rewardlist') return ok({ pvpPoint: 0, scoreRewardId: [] });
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
