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
      if (method === 'POST' && Array.isArray(body?.keybladeIds)) {
        player.pvpKeybladeIds = body.keybladeIds.map(Number).filter((n) => Number.isSafeInteger(n) && n >= 0);
        savePlayer();
      }
      return ok();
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

  return { respond, liveWeek, servedRows, achievementsRanking };
}
const PAST = ['2015-01-01 00:00:00', '2015-01-07 23:59:59'];
const STATUS_LIVE = 2, STATUS_NO_EVENT = 5;

module.exports = routesPvp;
module.exports.offAnswer = offAnswer;
module.exports.NUM_PARTICIPANT = NUM_PARTICIPANT;
