#!/usr/bin/env node
// PvP Part 1 Task 3 (plan docs/superpowers/plans/2026-11-30-pvp.md): routes-pvp.js against a stub server.
'use strict';
const assert = require('assert');
const routesPvp = require('./routes-pvp');

const rules = require('./pvp-rules');
const DAY = 86400000, DAY0 = Date.UTC(2018, 0, 1, 8);
const clock = { dayIndex: (r) => Math.floor((r - DAY0) / DAY), weekIndex: (r) => Math.floor((r - DAY0) / (7 * DAY)) };
const NOW = Date.parse('2026-11-30T10:00:00Z');
const row = (pvpId, start, hold) => ({ pvpId, stageId: 78610, validHoldKeyblade: hold.length, holdKeyblade: [...hold, 0, 0, 0, 0, 0, 0, 0].slice(0, 9),
  rankingId: pvpId, startTime: `${start} 07:00:00`, endTime: `${start} 23:59:59` });
const ROWS = [row(2018061, '2018-06-05', [3000]), row(2018062, '2018-06-12', [8000])];
const CATEGORY = { 3000: 301, 8000: 1101 };

function server({ owned = [301], storyDate = '2019-01-01' } = {}) {
  const player = {};
  const r = routesPvp({
    player, savePlayer: () => {}, masterRows: (n) => (n === 'pvp' ? ROWS : []), realNow: () => NOW, clock,
    serverTime: () => '2018-06-05 10:00:00', ret: () => ({ code: 0 }),
    storyDate: () => storyDate, ownedSeries: () => new Set(owned), seriesOf: (id) => CATEGORY[id],
    fakeWeek: () => ({ start: 'W-START', end: 'W-END' }),
  });
  return { r, player };
}
// Part 2 fixture: a week requiring Lady Luck (3000, series 301) and Sleeping Lion (8000, series 1101); owned kbs [userKeybladeId,
// keybladeId]; medals 11..15; normal decks recorded as read-only (writes stays empty)
// a week's prize brackets: 1..1,000 and 1,001..100,000 (Gems 48 x3 for the second)
const WEEK_BRACKETS = [{ rankingRewardId: 501, startRank: 1, endRank: 1000, validReward: 1, type: [5, 0], id: [49, 0], num: [9, 0], skillId: [0, 0], skillLv: [0, 0] },
  { rankingRewardId: 502, startRank: 1001, endRank: 100000, validReward: 1, type: [5, 0], id: [48, 0], num: [3, 0], skillId: [0, 0], skillLv: [0, 0] }];
// plays one battle per result type in the current week (tries: 5 a day)
function playWeek(r, results) {
  for (const rt of results) {
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    assert.ok(r.respond('/pvp/start', 'POST', { vsUserId: vs }).body.pvp, 'battle started');
    r.respond('/pvp/clear', 'POST', { resultType: rt });
  }
}
function deckServer({ kbs = [[5, 3000], [7, 8000]], storyDate = '2019-01-01', pet = () => 0, medalsThrow = false, vip = false, petProfile = null,
  presentThrows = false, oppCtx = undefined, brackets = [], now = () => NOW, fakeWeek = () => ({ start: 'W-START', end: 'W-END' }) } = {}) {
  const player = {};
  const rows = [{ ...row(2018070, '2018-07-03', [3000, 8000]), scoreStartReward: 1, scoreEndReward: 2 }];
  const scoreRows = [{ scoreRewardId: 1, score: 30, validReward: 1, type: [3, 0], id: [90206, 0], num: [2, 0], skillId: [0, 0], skillLv: [0, 0] },
    { scoreRewardId: 2, score: 500, validReward: 1, type: [5, 0], id: [48, 0], num: [1, 0], skillId: [0, 0], skillLv: [0, 0] },
    { scoreRewardId: 3, score: 10, validReward: 1, type: [5, 0], id: [49, 0], num: [1, 0], skillId: [0, 0], skillLv: [0, 0] },
    // a repeated row, as in the master before 10-12-2026 (weeks share their prize ids): paid once
    { scoreRewardId: 1, score: 30, validReward: 1, type: [3, 0], id: [90206, 0], num: [2, 0], skillId: [0, 0], skillLv: [0, 0] }];
  const calls = { presents: [], missions: [] };
  const snapshot = () => ({
    element: { supportUserId: 1, userName: 'Me', partyId: 0, isParty: 0 },
    userData: { user: { userName: 'Me' }, userPoint: {}, userDetail: { isPet: petProfile ? 1 : 0 }, stageResumption: {}, medalResumption: [] },
    userKeyblades: kbs.map(([userKeybladeId, keybladeId]) => ({ userKeybladeId, keybladeId, userDeckId: userKeybladeId * 10, deckMedals: [] })),
    userMedals: [11, 12, 13, 14, 15].map((userMedalId) => ({ userMedalId, medalId: 900 + userMedalId, userSkills: [], userShuffleSkills: [] })),
    userSkills: [{ userSkillId: 901, skillId: 7, userMedalId: 14 }, { userSkillId: 902, skillId: 8, userMedalId: 11 }],
    power: { 11: { attack: 10, defense: 5 } }, userAvatar: { gender: 1 }, emblemIds: [1], guiltBurstLv: 2, pet: petProfile,
  });
  const cat = { 3000: 301, 3010: 301, 8000: 1101 };
  const normalCalls = { writes: [] };
  const r = routesPvp({
    player, savePlayer: () => {}, masterRows: (n) => (n === 'pvp' ? rows : n === 'pvpScoreReward' ? scoreRows : n === 'rankingReward' ? brackets
      : n === 'rankingPvp' ? (brackets.length ? [{ rankingId: 2018070, pvpStartRank: Array(8).fill(brackets[0].rankingRewardId),
        pvpEndRank: Array(8).fill(brackets[brackets.length - 1].rankingRewardId) }] : []) : []), realNow: now, clock,
    serverTime: () => '2018-07-03 10:00:00', ret: () => ({ code: 0 }), storyDate: () => storyDate,
    ownedSeries: () => new Set(kbs.map(([, k]) => cat[k])), seriesOf: (id) => cat[id], fakeWeek,
    ownedKeyblades: () => kbs.map(([userKeybladeId, keybladeId]) => ({ userKeybladeId, keybladeId })),
    deckMedals: () => { if (medalsThrow) throw new Error('boom'); return [[11, 500], [12, 400], [13, 700], [14, 800], [15, 900]].map(([userMedalId, attack]) => ({ userMedalId, attack })); },
    normalDeck: (kb) => ({ 5: [11, 12, 0], 7: [13, 0, 0] }[kb] || [0, 0, 0]), slots: () => 3, petBaseSlot: pet,
    playerSnapshot: snapshot, vipActive: () => vip,
    // Part 4: the generator context (undefined = no dep, the mirror as in Part 3)
    ...(oppCtx ? { pvpOpponentCtx: (row, power) => { calls.ctx = [row.pvpId, power]; calls.ctxBuilds = (calls.ctxBuilds || 0) + 1; return oppCtx(row, power); } } : {}),
    // the /stage/clear body in its key order (userPvpRanking / status / getLux sit mid-body)
    clearBody: () => ({ userData: {}, stageRewardUserMedalIds: [], userPvpRanking: { rank: 0, class: 0, point: 0 }, status: 0,
      userMaterials: [], getLux: 7, userMedals: [] }),
    // presentThrows: true, or an object whose .fail switches the failure off later
    addPresent: (...a) => { if (presentThrows === true || presentThrows?.fail) throw new Error('present boom'); calls.presents.push(a); },
    missionCount: (...a) => calls.missions.push(a),
  });
  r.calls = calls;
  return { r, player, normalCalls };
}
// Part 4: a small generator context (pool of 3..7 stars, two series of 5 levels)
const opponents = require('./pvp-opponents');
function stubCtx() {
  const medals = [], dates = new Map();
  let id = 1;
  for (let rare = 3; rare <= 7; rare++) for (let attribute = 1; attribute <= 3; attribute++) for (const burstId of [1, 2]) for (let k = 0; k < 3; k++) {
    medals.push({ medalId: id, type: 1, burstId, validPack: 0, rare, attribute, darklight: 1 + (k % 2), attack: 1000 * rare,
      maxAttack: 2000 * rare, defense: 500 * rare, maxDefense: 1000 * rare, maxLv: 100 });
    dates.set(id++, '2016-04-07');
  }
  const ser = (base) => Array.from({ length: 5 }, (_, i) => ({ keybladeId: base + i, category: base, lv: i + 1, attribute: [4, 4, 4],
    darklight: [3, 3, 3], validConsist: 3 }));
  return (row, power) => ({ weekDate: '2018-07-03', keybladeRows: [ser(3000), ser(8000)],
    pool: opponents.buildMedalPool(medals, [{ burstId: 1, basePower: 1 }, { burstId: 2, bufAttack: 1 }], dates, '2018-07-03'),
    traits: [1, 2, 3], playerPower: power, now: '2018-07-03 10:00:00', parts: null, petCoordinates: [],
    keybladeElement: (row, userKeybladeId, userDeckId, deckMedals, totalAttack, totalDefense) =>
      ({ userKeybladeId, keybladeId: row.keybladeId, userDeckId, deckMedals, totalAttack, totalDefense }) });
}
const quietLog = (fn) => { const log = console.log, lines = []; console.log = (...a) => lines.push(a.join(' ')); try { fn(); } finally { console.log = log; } return lines; };
const KEYS = ['pvpId', 'playNumber', 'pvpPoint', 'pvpClass', 'pvpRank', 'openRankingId', 'numParticipant'];

const tests = {
  shared_ladder_and_weekly_settlement() {
    const ladder = rules.createSharedLadder();
    let day = 14;
    const event = { pvpId: 7, rankingId: 70, validHoldKeyblade: 1, holdKeyblade: [100], startTime: '2018-01-01 00:00:00', scoreStartReward: 1, scoreEndReward: 1 };
    const bracket = { rankingRewardId: 31, startRank: 1, endRank: 1, validReward: 1, type: [4], id: [123], num: [5] };
    const reward = { scoreRewardId: 1, score: 100, validReward: 1, type: [3], id: [901], num: [2] };
    function context(id, name, medalId, power, shared = ladder) {
      const player = {}, presents = [], missions = [];
      let inventory = medalId;
      const deps = {
        player, sharedPvp: shared, pvpPlayerId: id, savePlayer() {}, masterRows: n => ({pvp: [event], pvpScoreReward: [reward], rankingReward: [bracket], rankingPvp: [{ rankingId: 70, pvpStartRank: [31], pvpEndRank: [31] }]})[n] || [],
        realNow: () => day, clock: {dayIndex: d => d, weekIndex: d => Math.floor(d / 7)}, serverTime: () => '2026-12-21',
        storyDate: () => '2020-01-01', ownedSeries: () => new Set([100]), seriesOf: x => x, ret: () => ({ code: 0 }), petOn: () => false,
        ownedKeyblades: () => [{userKeybladeId: 5, keybladeId: 100}], deckMedals: () => [{userMedalId: 11, attack: power}],
        normalDeck: () => [11], slots: () => 1, clearBody: () => ({}), addPresent: (...a) => presents.push(a), missionCount: (...a) => missions.push(a),
        playerSnapshot: () => ({
          element: {supportUserId: id, userName: name}, userData: {user: {userId: id, userName: name}, userDetail: {}}, guiltBurstLv: 2,
          userKeyblades: [{userKeybladeId: 5, keybladeId: 100}], userMedals: [{userMedalId: 11, medalId: inventory}],
          power: {11: {attack: power, defense: power}}, userAvatar: {gender: id}, emblemIds: [],
        }),
      };
      const routesForContext = routesPvp(deps);
      return {player, presents, missions, settle: () => routesForContext.settleWeeks(), rewardCheck: () => routesForContext.rewardCheck(), setMedal: value => { inventory = value; }, call: (path, body) => routesForContext.respond(path, body === undefined ? 'GET' : 'POST', body).body};
    }

    const defender = context(2, 'Defender', 902, 250);
    const challenger = context(1, 'Challenger', 801, 100);
    const empty = context(3, 'Not entered', 803, 150);
    const solo = context(4, 'Offline', 804, 150, null);
    assert.strictEqual(empty.call('/pvp/vs_list').vsUsers.length, 3);
    assert.ok(solo.call('/pvp/vs_list').vsUsers.every(x => x.supportUser.userName !== 'Defender'));
    defender.call('/pvp/keyblade', {userDecks: [{userDeckId: rules.pvpDeckId(5), medals: [11]}]});
    defender.call('/pvp/entry', {userId: 1234});
    challenger.call('/pvp/entry', {});
    const readLadder = who => who.call('/ranking/pvp').pvpRanking.rankingDatas.map(x => [x.userData.user.userId, x.userPvpRanking.rank, x.userPvpRanking.point]);
    assert.deepStrictEqual(readLadder(challenger), [[2, 1, 0], [1, 2, 0]]);
    assert.ok(!defender.call('/pvp/vs_list').vsUsers.some(x => x.supportUser.userName === 'Defender'));
    const cards = challenger.call('/pvp/vs_list').vsUsers;
    const shared = cards.find(x => x.supportUser.userName === 'Defender');
    assert.strictEqual(cards.length, 3);
    assert.strictEqual(shared.pvpRank, 1);
    assert.strictEqual(shared.attackAverage, 250);
    defender.setMedal(903);
    defender.call('/pvp/entry', {});
    const begin = challenger.call('/pvp/start', {vsUserId: shared.supportUser.supportUserId}).pvp;
    assert.strictEqual(begin.userData.user.userId, 2);
    assert.strictEqual(begin.userMedals[0].medalId, 902, 'card pins immutable defender gear');
    assert.strictEqual(challenger.call('/pvp/clear', {resultType: 1}).userPvpRanking.rank, 1);
    assert.deepStrictEqual(readLadder(defender), [[1, 1, 100], [2, 2, 0]]);
    assert.deepStrictEqual(readLadder(challenger), readLadder(defender));
    assert.deepStrictEqual(ladder.results('2:7').map(r => [r.attackerId, r.defenderId, r.status]), [[1, 2, 1]]);
    assert.strictEqual(challenger.call('/pvp/clear', {resultType: 1}).userPvpRanking.rank, 1);
    assert.strictEqual(challenger.presents.length, 1);
    assert.strictEqual(challenger.missions.length, 1);
    assert.strictEqual(ladder.results('2:7').length, 1);
    assert.strictEqual(defender.presents.length, 0);
    assert.deepStrictEqual(challenger.call('/pvp/rewardlist').scoreRewardId, [1]);
    assert.strictEqual(challenger.call('/pvp').pvp.pvpRank, 1);
    assert.strictEqual(challenger.call('/ranking/pvp/own').pvpRankingOwn.rankingDatas[0].userData.user.userId, 1);
    const nextCard = challenger.call('/pvp/vs_list').vsUsers.find(x => x.supportUser.userName === 'Defender');
    assert.strictEqual(challenger.call('/pvp/start', {vsUserId: nextCard.supportUser.supportUserId}).pvp.userMedals[0].medalId, 903);
    challenger.call('/pvp/clear', {resultType: 2});
    assert.deepStrictEqual(readLadder(defender), [[1, 1, 110], [2, 2, 0]]);
    assert.strictEqual(challenger.presents.length, 1);
    day = 21;
    assert.strictEqual(challenger.settle(), 1);
    assert.strictEqual(challenger.settle(), 0);
    assert.strictEqual(challenger.presents.length, 2);
    assert.strictEqual(challenger.rewardCheck().lastRankingResults[0].lastRank, 1);
    assert.deepStrictEqual(challenger.rewardCheck().lastRankingResults, []);
    assert.strictEqual(challenger.call('/pvp/start', {vsUserId: nextCard.supportUser.supportUserId}).pvp, undefined);
    assert.strictEqual(ladder.results('3:7').length, 0);
    assert.strictEqual(challenger.call('/pvp/vs_list').vsUsers.some(x => x.supportUser.userName === 'Defender'), false);
    const generated = solo.call('/pvp/vs_list').vsUsers[0];
    assert.ok(solo.call('/pvp/start', {vsUserId: generated.supportUser.supportUserId}).pvp);
    assert.strictEqual(solo.call('/pvp/clear', {resultType: 1}).userPvpRanking.point, 100);
  },
  pvp_answer_for_live_week() {
    const { r } = server();
    const out = r.respond('/pvp', 'GET', null);
    assert.strictEqual(out.status, 200);
    assert.deepStrictEqual(Object.keys(out.body.pvp).sort(), KEYS.slice().sort());
    assert.strictEqual(out.body.pvp.pvpId, 2018061);
    assert.strictEqual(out.body.pvp.playNumber, 5);
    assert.strictEqual(out.body.pvp.openRankingId, 2018061);
    assert.strictEqual(out.body.pvp.numParticipant, 100000);
    assert.strictEqual(r.liveWeek(NOW).pvp.pvpId, 2018061);
  },
  pvp_answer_uses_series() {
    const { r } = server({ owned: [1101] });
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.pvpId, 2018062);
  },
  pvp_off_answer() {
    const { r } = server({ owned: [] });
    const out = r.respond('/pvp', 'GET', null);
    assert.deepStrictEqual(out.body.pvp, routesPvp.offAnswer(ROWS));
    assert.ok(ROWS.some((x) => x.pvpId === out.body.pvp.pvpId), 'pvpId must be a served row');
    assert.strictEqual(r.liveWeek(NOW), null);
  },
  other_actions_unchanged() {
    const { r } = server();
    assert.deepStrictEqual(r.respond('/pvp/rewardlist', 'GET', null).body, { ret: { code: 0 }, pvpPoint: 0, scoreRewardId: [] });
    const rk = r.respond('/ranking/pvp/own', 'GET', null).body.pvpRankingOwn;
    assert.strictEqual(rk.rankingStatus, 4, 'no battle this week: «You did not participate»');
    assert.deepStrictEqual(rk.rankingDatas, []);
    assert.deepStrictEqual(r.respond('/pvp/lock', 'DELETE', null).body, { ret: { code: 0 } });
  },
  served_rows_dates() {
    // the live week's row runs over the current game week (fake time); every other row lies in the past, so no stale original date
    // («Ends in 0 minutes») and no other week can look open
    const { r } = server();
    const pvpRows = r.servedRows('pvp', ROWS, NOW);
    const live = pvpRows.find((x) => x.pvpId === 2018061), other = pvpRows.find((x) => x.pvpId === 2018062);
    assert.strictEqual(live.startTime, 'W-START');
    assert.strictEqual(live.endTime, 'W-END');
    assert.ok(other.endTime < '2016-01-01', other.endTime);
    const rk = r.servedRows('rankingPvp', ROWS.map((x) => ({ rankingId: x.rankingId, startDatetime: x.startTime, endDatetime: x.endTime })), NOW);
    assert.strictEqual(rk.find((x) => x.rankingId === 2018061).endDatetime, 'W-END');
    assert.ok(rk.find((x) => x.rankingId === 2018062).endDatetime < '2016-01-01');
    assert.deepStrictEqual(r.servedRows('stage', [{ a: 1 }], NOW), [{ a: 1 }]);
  },
  served_rows_without_live_week() {
    const { r } = server({ owned: [] });
    for (const x of r.servedRows('pvp', ROWS, NOW)) assert.ok(x.endTime < '2016-01-01');
  },
  achievements_status_follows_live_week() {
    // client FUN_00db133c (PvP_SelectWindow): rankingStatus 5 -> PVP card disabled, «No event is being held.»; any other value
    // (with a Spirit) -> card enabled
    assert.strictEqual(server().r.achievementsRanking(NOW).rankingStatus, 2);
    const off = server({ owned: [] }).r.achievementsRanking(NOW);
    assert.strictEqual(off.rankingStatus, 5);
    assert.deepStrictEqual(Object.keys(off.userPvpRanking).sort(), ['class', 'point', 'rank']);
  },
  pvp_week_follows_session_week() {
    // the served masters are cut at login (session week); GET /pvp must answer the same week even after the fake Monday 08:00
    // passes with the game open, while the tries follow the real day
    const player = {};
    const WEEK = 7 * DAY, login = NOW, later = NOW + WEEK;
    const r = routesPvp({
      player, savePlayer: () => {}, masterRows: (n) => (n === 'pvp' ? ROWS : []), realNow: () => later, sessionRealMs: () => login, clock,
      serverTime: () => '2018-06-05 10:00:00', ret: () => ({ code: 0 }), storyDate: () => '2019-01-01',
      ownedSeries: () => new Set([301, 1101]), seriesOf: (id) => CATEGORY[id], fakeWeek: () => ({ start: 'W-START', end: 'W-END' }),
    });
    const atLogin = r.servedRows('pvp', ROWS, login).find((x) => x.endTime === 'W-END').pvpId;
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.pvpId, atLogin);
  },
  // ---- Part 2: /pvp/keyblade ----
  keyblade_get_returns_setups() {
    const { r } = deckServer();
    const pvp = r.respond('/pvp/keyblade', 'GET', null).body.pvp;
    assert.deepStrictEqual(pvp.keybladeIds, [5, 7]);
    assert.deepStrictEqual(pvp.userDecks.map((d) => d.userDeckId), [9000005, 9000007]);
    for (const d of pvp.userDecks) {
      assert.deepStrictEqual(Object.keys(d).sort(), ['deckMedals', 'petBaseSlotMedal', 'userDeckId', 'userKeybladeId']);
      assert.strictEqual(d.deckMedals.length, 3);
      assert.ok(d.deckMedals.some((x) => x > 0));
    }
  },
  selected_one_per_series() {
    const { r } = deckServer({ kbs: [[5, 3000], [6, 3010], [7, 8000]] });
    assert.deepStrictEqual(r.respond('/pvp/keyblade', 'GET', null).body.pvp.keybladeIds, [5, 7]);
  },
  stale_keyblade_ids_ignored() {
    const { r } = deckServer();
    r.respond('/pvp/keyblade', 'POST', { keybladeIds: [99, 5, 5] });
    assert.deepStrictEqual(r.respond('/pvp/keyblade', 'GET', null).body.pvp.keybladeIds, [5, 7]);
  },
  keyblade_post_saves_order_and_decks() {
    const { r } = deckServer();
    const out = r.respond('/pvp/keyblade', 'POST', { keybladeIds: [7, 5], userDecks: [{ userDeckId: 9000007, medals: [14, 0, 0] }] }).body.pvp;
    assert.deepStrictEqual(out.keybladeIds, [7, 5]);
    assert.deepStrictEqual(out.userDecks.find((d) => d.userKeybladeId === 7).deckMedals, [14, 0, 0]);
    assert.deepStrictEqual(r.respond('/pvp/keyblade', 'GET', null).body.pvp.keybladeIds, [7, 5]);
  },
  keyblade_post_shared_medal_refused() {
    const { r } = deckServer();
    const before = r.respond('/pvp/keyblade', 'GET', null).body.pvp.userDecks;
    const used = before[0].deckMedals[0];
    const out = r.respond('/pvp/keyblade', 'POST', { userDecks: [{ userDeckId: 9000007, medals: [used] }] }).body.pvp;
    assert.deepStrictEqual(out.userDecks, before);
  },
  normal_decks_untouched() {
    const { r, normalCalls } = deckServer();
    r.respond('/pvp/keyblade', 'POST', { keybladeIds: [5, 7], userDecks: [{ userDeckId: 9000005, medals: [13, 0, 0] }] });
    assert.deepStrictEqual(normalCalls.writes, []);
  },
  no_live_week_keyblade() {
    const { r } = deckServer({ storyDate: '2017-01-01' });
    const pvp = r.respond('/pvp/keyblade', 'GET', null).body.pvp;
    assert.deepStrictEqual(pvp.keybladeIds, []);
    assert.strictEqual(pvp.userDecks.length, 1);
    // I-499: no PvP week = an empty setup, so no Medal is marked as equipped in PvP (it was filled with the strongest ones)
    assert.ok(pvp.userDecks[0].deckMedals.length > 0 && pvp.userDecks[0].deckMedals.every((x) => x === 0));
    assert.strictEqual(pvp.userDecks[0].petBaseSlotMedal, 0);
  },
  pet_slot_not_duplicated() {
    // I3: a pet 6th-slot medal already in a PvP setup is sent as 0
    const { r } = deckServer({ pet: (kb) => (kb === 7 ? 11 : 0) });
    const decks = r.respond('/pvp/keyblade', 'GET', null).body.pvp.userDecks;
    assert.ok(decks[0].deckMedals.includes(11));
    assert.strictEqual(decks.find((d) => d.userKeybladeId === 7).petBaseSlotMedal, 0);
  },
  keyblade_answer_never_empty_on_error() {
    // I5: the login-time fetch must always get pvp.userDecks
    const { r } = deckServer({ medalsThrow: true });
    const pvp = r.respond('/pvp/keyblade', 'GET', null).body.pvp;
    assert.ok(Array.isArray(pvp.userDecks) && pvp.userDecks.length >= 1);
  },
  // I-369: the posted 6th (pet) slot is kept per Keyblade, also an emptied one; a medal of a setup is stored empty
  pet_slot_saved_from_post() {
    const { r, player } = deckServer({ pet: (kb) => (kb === 7 ? 11 : 0) });
    const get = () => Object.fromEntries(r.respond('/pvp/keyblade', 'GET', null).body.pvp.userDecks.map((d) => [d.userKeybladeId, d.petBaseSlotMedal]));
    r.respond('/pvp/keyblade', 'GET', null);
    r.respond('/pvp/keyblade', 'POST', { userDecks: [{ userDeckId: 9000005, medals: [11, 12, 15], petBaseSlotMedal: 0 },
      { userDeckId: 9000007, medals: [13, 0, 0], petBaseSlotMedal: 14 }] });
    assert.deepStrictEqual(player.pvp.decks[7], [13, 0, 0], 'medals saved');
    assert.deepStrictEqual(get(), { 5: 0, 7: 14 });
    r.respond('/pvp/keyblade', 'POST', { userDecks: [{ userDeckId: 9000007, medals: [13, 0, 0], petBaseSlotMedal: 0 }] });
    assert.deepStrictEqual(get(), { 5: 0, 7: 0 }, 'an emptied pet slot never falls back to the normal deck');
    r.respond('/pvp/keyblade', 'POST', { userDecks: [{ userDeckId: 9000007, medals: [13, 14, 0], petBaseSlotMedal: 14 }] });
    assert.deepStrictEqual(player.pvp.decks[7], [13, 14, 0], 'a bad pet slot never blocks the medals');
    assert.strictEqual(get()[7], 0);
  },
  keyblade_post_keeps_ids() {
    const { r, player } = deckServer();
    r.respond('/pvp/keyblade', 'POST', { keybladeIds: [5, 'x', 7] });
    assert.deepStrictEqual(player.pvp.keybladeIds, [5, 7]);
  },
  // ---- Part 3: battle loop ----
  vs_list_three_opponents() {
    const { r } = deckServer();
    const v = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
    assert.strictEqual(v.length, 3);
    for (const o of v) {
      assert.ok(o.supportUser.supportUserId >= 100001 && o.supportUser.supportUserId <= 100003);
      assert.strictEqual(o.pointRatio, 10000); // «Points x1.0» (client divides by 10000)
      assert.strictEqual(o.userPetCoordinate, 0);
      assert.strictEqual(typeof o.attackAverage, 'number');
      assert.strictEqual(typeof o.defenceAverage, 'number');
      assert.ok(o.pvpRank >= 1 && o.pvpRank < 100000, `rank ${o.pvpRank} above the player's 100,000th`); // cards_rank_by_difficulty
    }
  },
  vs_list_empty_without_week() {
    const { r } = deckServer({ storyDate: '2017-05-01' });
    assert.deepStrictEqual(r.respond('/pvp/vs_list', 'GET', null).body.vsUsers, []);
  },
  start_answers_snapshot() {
    const { r } = deckServer();
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser;
    const out = r.respond('/pvp/start', 'POST', { vsUserId: vs.supportUserId }).body;
    assert.ok(out.pvp, 'no pvp');
    assert.ok(!('statusMsg' in out) && !('statusMsg' in out.pvp), 'statusMsg present');
    assert.deepStrictEqual(Object.keys(out.pvp.userData).sort(), ['medalResumption', 'stageResumption', 'user', 'userDetail', 'userPoint']);
    assert.strictEqual(out.pvp.userData.user.userName, vs.userName);
    assert.ok(out.pvp.userDecks.length && out.pvp.userDecks.every((d) => d.userDeckId >= 9000000));
    assert.ok(out.pvp.userMedals.length && out.pvp.userMedals.every((m) => m.userMedalId >= 8000001));
    assert.strictEqual(out.pvp.memberCount, out.pvp.keybladeIds.length);
    assert.strictEqual(out.pvp.guiltBurstLv, 2);
    assert.deepStrictEqual(out.pvp.emblemIds, [1]);
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.playNumber, 4);
  },
  start_without_tries_refused() {
    const { r, player } = deckServer();
    for (let i = 0; i < 5; i++) {
      const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
      assert.ok(r.respond('/pvp/start', 'POST', { vsUserId: vs }).body.pvp);
    }
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    const before = JSON.stringify(player.pvp.battle);
    assert.deepStrictEqual(r.respond('/pvp/start', 'POST', { vsUserId: vs }).body, { ret: { code: 0 } });
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.playNumber, 0);
    assert.strictEqual(JSON.stringify(player.pvp.battle), before);
  },
  start_unknown_opponent_refused() {
    const { r } = deckServer();
    r.respond('/pvp/vs_list', 'GET', null);
    assert.deepStrictEqual(r.respond('/pvp/start', 'POST', { vsUserId: 123 }).body, { ret: { code: 0 } });
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.playNumber, 5);
  },
  vip_play_number_ten() {
    const { r } = deckServer({ vip: true });
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.playNumber, 10);
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs });
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.playNumber, 9);
  },
  start_pet_only_when_unlocked() {
    const a = deckServer();
    const va = a.r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    assert.ok(!('pet' in a.r.respond('/pvp/start', 'POST', { vsUserId: va }).body.pvp));
    const PET = { petSubslot: {}, userPetCoordinate: [], petName: 'X', userSkills: [], userMedals: [], initCoordinate: 1 };
    const b = deckServer({ petProfile: PET });
    const vb = b.r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    assert.deepStrictEqual(b.r.respond('/pvp/start', 'POST', { vsUserId: vb }).body.pvp.pet, { ...PET, petSubslot: { subslotUserMedalIds: [] }, userSkills: [] });
  },
  // the opponent's pet carries the skills of its Gear medals in pet.userSkills (the global list is the player's): the trick
  // panels of the opponent's Spirit showed empty (bench 01-12)
  start_pet_skills_of_gear() {
    const PET = { petSubslot: { subslotUserMedalIds: [14] }, userPetCoordinate: [], petName: 'X', userSkills: [],
      userMedals: [{ userMedalId: 14, userSkills: [901] }], initCoordinate: 1 };
    const { r } = deckServer({ petProfile: PET });
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    const pet = r.respond('/pvp/start', 'POST', { vsUserId: vs }).body.pvp.pet;
    // the Gear skill travels re-pointed (final review I3: never the player's own ids)
    assert.deepStrictEqual(pet.userSkills.map((x) => x.skillId), [7]);
    assert.ok(pet.userSkills[0].userSkillId >= 8000001, `skill id ${pet.userSkills[0].userSkillId}`);
    assert.strictEqual(pet.userSkills[0].userMedalId, pet.userMedals[0].userMedalId);
    assert.deepStrictEqual(pet.petSubslot.subslotUserMedalIds, [pet.userMedals[0].userMedalId]);
    assert.ok(pet.userMedals[0].userMedalId >= 8000001);
    assert.deepStrictEqual(PET.userSkills, [], 'snapshot pet mutated');
  },
  clear_route_pays_and_counts() {
    const { r } = deckServer();
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs });
    const out = r.respond('/pvp/clear', 'POST', { resultType: 1, maximumDamage: 5, guiltBurstMaximumDamage: 0 }).body;
    assert.strictEqual(out.status, 1);
    assert.deepStrictEqual(out.userPvpRanking, { rank: require('./pvp-rules').rankOf(1), class: 1, point: 100 });
    assert.strictEqual(out.getLux, 0);
    assert.deepStrictEqual(out.stageRewardUserMedalIds, []);
    // rows 1..2 of the week only (row 3 is outside scoreStartReward..scoreEndReward)
    assert.deepStrictEqual(r.calls.presents.map((a) => [a[0], a[1], a[2], a[3]]), [[3, 90206, 2, 'PvP: 30 points']]);
    assert.deepStrictEqual(r.calls.missions, [['pvp', 1]]);
    assert.deepStrictEqual(r.respond('/pvp/rewardlist', 'GET', null).body.scoreRewardId, [1]);
    assert.strictEqual(r.respond('/pvp/rewardlist', 'GET', null).body.pvpPoint, 100);
    const p = r.respond('/pvp', 'GET', null).body.pvp;
    assert.strictEqual(p.pvpPoint, 100);
    assert.strictEqual(p.pvpRank, require('./pvp-rules').rankOf(1));
  },
  clear_route_twice() {
    const { r } = deckServer();
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs });
    const a = r.respond('/pvp/clear', 'POST', { resultType: 1 }).body;
    const b = r.respond('/pvp/clear', 'POST', { resultType: 1 }).body;
    assert.strictEqual(r.calls.presents.length, 1);
    assert.strictEqual(r.calls.missions.length, 1);
    assert.strictEqual(b.status, a.status);
    assert.deepStrictEqual(b.userPvpRanking, a.userPvpRanking);
  },
  clear_route_without_start() {
    const { r } = deckServer();
    const out = r.respond('/pvp/clear', 'POST', { resultType: 1 }).body;
    assert.strictEqual(out.status, 2);
    for (const k of ['userData', 'stageRewardUserMedalIds', 'userMedals', 'userPvpRanking', 'getLux']) assert.ok(k in out, `missing ${k}`);
    assert.strictEqual(r.calls.presents.length + r.calls.missions.length, 0);
  },
  clear_survives_present_error() {
    const { r } = deckServer({ presentThrows: true });
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs });
    assert.strictEqual(r.respond('/pvp/clear', 'POST', { resultType: 1 }).body.status, 1);
    // final review I2: an undelivered row is not paid; the next counted clear delivers it
    assert.deepStrictEqual(r.respond('/pvp/rewardlist', 'GET', null).body.scoreRewardId, []);
    assert.deepStrictEqual(r.calls.missions, [['pvp', 1]], 'mission counted despite the present error');
  },
  clear_retries_undelivered_row() {
    const box = { fail: true };
    const { r } = deckServer({ presentThrows: box });
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs });
    r.respond('/pvp/clear', 'POST', { resultType: 1 });
    box.fail = false;
    const vs2 = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs2 });
    r.respond('/pvp/clear', 'POST', { resultType: 2 });
    assert.deepStrictEqual(r.calls.presents.map((a) => [a[0], a[1], a[2]]), [[3, 90206, 2]]);
    assert.deepStrictEqual(r.respond('/pvp/rewardlist', 'GET', null).body.scoreRewardId, [1]);
  },
  // ---- Part 4 Task 4 ----
  vs_list_three_tiers() {
    const { r, player } = deckServer({ oppCtx: stubCtx() });
    r.respond('/pvp', 'GET', null);
    player.pvp.wins[clock.weekIndex(NOW)] = 8;
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
    // the list is sorted by power (cards_sorted_by_power): tiers and slots as sets
    assert.deepStrictEqual(player.pvp.vs.list.map((o) => o.tier).sort(), [2, 3, 4]);
    assert.ok(player.pvp.vs.list.every((o) => Number.isFinite(o.seed)));
    assert.deepStrictEqual(player.pvp.vs.list.map((o) => o.slot).sort(), [0, 1, 2], 'easier / even / harder');
    assert.strictEqual(vs.length, 3);
    assert.ok(vs.every((v) => v.supportUser.userAvatar !== undefined && v.pointRatio === 10000));
    // generated, not the mirror: Keyblades with synthetic ids
    assert.deepStrictEqual(r.calls.ctx[0], 2018070);
  },
  // bench 01-12 (wins 28: 69670 / 84136 / 72703): the cards are listed from the easiest to the hardest, and each card still
  // starts the opponent it shows
  cards_sorted_by_power() {
    for (const wins of [0, 8, 28]) {
      const { r, player } = deckServer({ oppCtx: stubCtx() });
      r.respond('/pvp', 'GET', null);
      player.pvp.wins[clock.weekIndex(NOW)] = wins;
      const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
      const avg = vs.map((v) => v.attackAverage);
      assert.deepStrictEqual(avg, avg.slice().sort((a, b) => a - b), `wins ${wins}: ${avg}`);
      assert.deepStrictEqual(player.pvp.vs.list.map((o) => o.vsUserId), vs.map((v) => v.supportUser.supportUserId));
    }
  },
  // user 01-12: the cards show their difficulty by rank, as the original did (every opponent ranked above the player: near /
  // middle / far band; original lists ~0.86-0.97 / 0.6-0.92 / 0.4-0.55 of the player's rank): easiest card near, hardest far
  // Part 5: the rank follows the live week's top bracket (its end reached at 33 wins), on /pvp, the cards and the clear
  rank_follows_week_top_bracket() {
    const brackets = [{ rankingRewardId: 501, startRank: 1, endRank: 1000 }, { rankingRewardId: 502, startRank: 1001, endRank: 100000 }];
    const { r, player } = deckServer({ brackets });
    r.respond('/pvp', 'GET', null);
    player.pvp.wins[clock.weekIndex(NOW)] = 33;
    assert.strictEqual(r.respond('/pvp', 'GET', null).body.pvp.pvpRank, 1000);
    const cards = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers.map((v) => v.pvpRank);
    assert.ok(cards.every((x) => x < 1000), `cards ${cards}`);
  },
  // ---- Part 5 Task 3: the week-end prize ----
  prize_paid_once_at_week_change() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    playWeek(r, [1, 1, 2]);
    r.calls.presents.length = 0;
    assert.strictEqual(r.settleWeeks(), 0, 'nothing before the week ends');
    t.ms = NOW + 7 * DAY;
    assert.strictEqual(r.settleWeeks(), 1);
    assert.strictEqual(r.settleWeeks(), 0, 'paid once');
    const rank = rules.rankOf(2, 1000);
    assert.deepStrictEqual(r.calls.presents.map((a) => [a[0], a[1], a[2]]), [[5, 48, 3]]);
    assert.ok(r.calls.presents[0][3].includes('PvP'), r.calls.presents[0][3]);
    assert.ok(rank > 1000);
  },
  offline_weeks_pay_on_login() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    playWeek(r, [1]);
    t.ms = NOW + 7 * DAY; r.respond('/pvp', 'GET', null);              // week 2: no battles
    t.ms = NOW + 14 * DAY; playWeek(r, [1, 1]);
    r.calls.presents.length = 0;
    t.ms = NOW + 35 * DAY;                                              // back three weeks later
    assert.strictEqual(r.settleWeeks(), 2, 'the two weeks with battles');
    assert.strictEqual(r.calls.presents.length, 2);
    assert.strictEqual(r.settleWeeks(), 0);
  },
  no_battles_no_prize() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    r.respond('/pvp', 'GET', null);
    t.ms = NOW + 7 * DAY;
    assert.strictEqual(r.settleWeeks(), 0);
    assert.deepStrictEqual(r.calls.presents, []);
    assert.strictEqual(r.pendingResult(), false);
  },
  late_clear_after_payment() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    playWeek(r, [1]);
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].supportUser.supportUserId;
    r.respond('/pvp/start', 'POST', { vsUserId: vs });                 // started in week 1
    t.ms = NOW + 7 * DAY;
    assert.strictEqual(r.settleWeeks(), 1);
    r.calls.presents.length = 0;
    r.respond('/pvp/clear', 'POST', { resultType: 1 });                // cleared in week 2, counts to week 1
    assert.strictEqual(r.settleWeeks(), 0, 'week 1 is not paid again');
    assert.ok(r.calls.presents.every((a) => !String(a[3]).includes('week prize')));
  },
  result_popup_once() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    playWeek(r, [1, 1]);
    t.ms = NOW + 7 * DAY;
    r.settleWeeks();
    assert.strictEqual(r.pendingResult(), true);
    const body = r.rewardCheck();
    assert.strictEqual(body.lastRankingResults.length, 1);
    const x = body.lastRankingResults[0];
    assert.deepStrictEqual(Object.keys(x), ['lastRankingId', 'lastRank', 'lastUnionRank', 'pvpClass']);
    assert.strictEqual(x.lastRankingId, 2018070);
    assert.strictEqual(x.lastRank, rules.rankOf(2, 1000));
    assert.deepStrictEqual(body.rankingRewardIds, [502]);
    assert.strictEqual(r.pendingResult(), false);
    assert.deepStrictEqual(r.rewardCheck().lastRankingResults, []);
  },
  settle_survives_restart() {
    const t = { ms: NOW };
    const { r, player } = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    playWeek(r, [1]);
    t.ms = NOW + 7 * DAY;
    r.settleWeeks();
    const saved = JSON.parse(JSON.stringify(player));
    const again = deckServer({ brackets: WEEK_BRACKETS, now: () => t.ms });
    Object.assign(again.player, saved);
    assert.strictEqual(again.r.settleWeeks(), 0);
  },
  // ---- Part 5 Task 4: ranking screens 199-202 ----
  ranking_rows_complete() {
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx(), petProfile: { petSubslot: { subslotUserMedalIds: [] }, userPetCoordinate: { myCoordinateNo: 1 }, petName: 'X', userSkills: [], userMedals: [], initCoordinate: 1 } });
    const top = r.respond('/ranking/pvp', 'GET', null).body.pvpRanking;
    assert.strictEqual(top.rankingStatus, 2);
    assert.strictEqual(top.rankingTermStart, 'W-START');
    assert.strictEqual(top.rankingTermEnd, 'W-END');
    assert.deepStrictEqual(top.rankingDatas.map((x) => x.userPvpRanking.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const ids = new Set();
    for (const x of top.rankingDatas) {
      assert.deepStrictEqual(Object.keys(x).filter((k) => k !== 'pet'),
        ['userData', 'userAvatar', 'userKeyblades', 'userMedals', 'userSkills', 'emblemIds', 'pvp', 'userPvpRanking']);
      assert.ok(x.userData.user && x.userData.userDetail, 'userData.user / userDetail');
      assert.strictEqual(x.userData.userDetail.pvpClass, 1);
      assert.strictEqual(!!x.userData.userDetail.isPet, !!x.pet, 'isPet <=> pet');
      assert.ok(x.userKeyblades.length && x.pvp.keybladeIds.length && x.userMedals.length);
      // the client parses row.pvp with the /pvp/keyblade parser: userDecks is required (FUN_00792bf4; bench 01-12)
      assert.ok(Array.isArray(x.pvp.userDecks) && x.pvp.userDecks.length, 'pvp.userDecks');
      assert.strictEqual(x.userPvpRanking.class, 1);
      ids.add(x.userData.user.userId);
    }
    assert.strictEqual(ids.size, 10, 'distinct userIds');
  },
  own_row_is_player() {
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx() });
    playWeek(r, [1, 1]);
    const own = r.respond('/ranking/pvp/own', 'GET', null).body.pvpRankingOwn;
    assert.strictEqual(own.rankingStatus, 2);
    const ranks = own.rankingDatas.map((x) => x.userPvpRanking.rank);
    const mine = rules.rankOf(2, 1000);
    assert.deepStrictEqual(ranks, [mine - 1, mine, mine + 1]);
    const me = own.rankingDatas[1];
    assert.strictEqual(me.userData.user.userName, 'Me');
    assert.strictEqual(me.userPvpRanking.point, 200);
  },
  border_rows_match_brackets() {
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx() });
    const b = r.respond('/ranking/pvp/border', 'GET', null).body.pvpRankingBorder;
    assert.deepStrictEqual(b.rankingDatas.map((x) => x.userPvpRanking.rank), [1000, 100000]);
  },
  // ScenePvpParade (01-12): the client shows it at login whenever the answer has exactly 10 rankers (no memory of its own):
  // the finished week's top 10, once, at the first request after the week change; otherwise no ranker
  parade_ten_once_after_week_change() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx(), now: () => t.ms });
    playWeek(r, [1]);
    const parade = () => r.respond('/ranking/pvpParade', 'GET', null).body.pvpParade;
    assert.deepStrictEqual(parade().rankingPvpTopRanker, [], 'no parade inside the week');
    t.ms = NOW + 7 * DAY;
    const p = parade();
    assert.strictEqual(p.pvpClass, 1);
    assert.deepStrictEqual(p.rankingPvpTopRanker.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const x of p.rankingPvpTopRanker) {
      assert.deepStrictEqual(Object.keys(x), ['userData', 'userKeyblade', 'userAvatar', 'rank', 'point']);
      assert.deepStrictEqual(Object.keys(x.userData), ['user']);
      assert.ok(x.userKeyblade.userKeybladeId);
    }
    assert.deepStrictEqual(parade().rankingPvpTopRanker, [], 'shown once');
  },
  // bench 01-12: «Ilvy» at 4th and 8th of the Parade; a list never repeats a name
  ranking_names_distinct() {
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx() });
    for (let k = 0; k < 6; k++) {
      const names = r.respond('/ranking/pvp', 'GET', null).body.pvpRanking.rankingDatas.map((x) => x.userData.user.userName);
      assert.strictEqual(new Set(names).size, names.length, names.join(','));
      r.calls.ctxBuilds = 0;
    }
    const t = { ms: NOW };
    const b = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx(), now: () => t.ms });
    playWeek(b.r, [1]);
    t.ms = NOW + 7 * DAY;
    const names = b.r.respond('/ranking/pvpParade', 'GET', null).body.pvpParade.rankingPvpTopRanker.map((x) => x.userData.user.userName);
    assert.strictEqual(new Set(names).size, 10, names.join(','));
  },
  parade_needs_a_finished_week() {
    const t = { ms: NOW };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx(), now: () => t.ms });
    t.ms = NOW + 7 * DAY;                                       // no PvP week picked last week
    assert.deepStrictEqual(r.respond('/ranking/pvpParade', 'GET', null).body.pvpParade.rankingPvpTopRanker, []);
  },
  parade_has_the_player_in_the_top_ten() {
    const t = { ms: NOW };
    // a week whose top bracket is the 1st alone: 31 wins = a rank in the top 10
    const brackets = [{ ...WEEK_BRACKETS[0], startRank: 1, endRank: 1 }, { ...WEEK_BRACKETS[1], startRank: 2 }];
    const { r, player } = deckServer({ brackets, oppCtx: stubCtx(), now: () => t.ms });
    playWeek(r, [1]);
    player.pvp.wins[clock.weekIndex(NOW)] = 31;
    const mine = rules.rankOf(31, 1);
    assert.ok(mine > 1 && mine <= 10, `rank ${mine}`);
    t.ms = NOW + 7 * DAY;
    const p = r.respond('/ranking/pvpParade', 'GET', null).body.pvpParade.rankingPvpTopRanker;
    assert.strictEqual(p.length, 10);
    assert.strictEqual(p[mine - 1].userData.user.userName, 'Me');
    assert.strictEqual(p[mine - 1].rank, mine);
    assert.strictEqual(p.filter((x) => x.userData.user.userName === 'Me').length, 1);
  },
  ranking_failure_answers_empty() {
    const { r } = server();                                    // no playerSnapshot dep: the rows cannot be built
    const top = r.respond('/ranking/pvp', 'GET', null).body.pvpRanking;
    assert.deepStrictEqual(top.rankingDatas, []);
    assert.deepStrictEqual(r.respond('/ranking/pvpParade', 'GET', null).body.pvpParade, { pvpClass: 1, rankingPvpTopRanker: [] });
  },
  // bench 01-12: server.js fakeWeek(realMs) needs the time (without it «Invalid time value» on every ranking request)
  ranking_term_from_session_time() {
    const seen = [];
    const strict = (ms) => { if (!Number.isFinite(ms)) throw new Error('Invalid time value'); seen.push(ms); return { start: 'S', end: 'E' }; };
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx(), fakeWeek: strict });
    const top = r.respond('/ranking/pvp', 'GET', null).body.pvpRanking;
    assert.strictEqual(top.rankingTermStart, 'S');
    assert.ok(top.rankingDatas.length === 10, `rows ${top.rankingDatas.length}`);
    assert.ok(seen.length > 0);
  },
  // final review: the generator context (gacha scan, parts, pools) is built once per list, not once per row (phone-hosted server)
  ranking_builds_context_once() {
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx() });
    r.calls.ctxBuilds = 0;
    assert.strictEqual(r.respond('/ranking/pvp', 'GET', null).body.pvpRanking.rankingDatas.length, 10);
    assert.strictEqual(r.calls.ctxBuilds, 1);
  },
  same_week_same_rows() {
    const { r } = deckServer({ brackets: WEEK_BRACKETS, oppCtx: stubCtx() });
    const a = JSON.stringify(r.respond('/ranking/pvp', 'GET', null).body);
    r.respond('/pvp/vs_list', 'GET', null);
    assert.strictEqual(JSON.stringify(r.respond('/ranking/pvp', 'GET', null).body), a);
  },
  cards_rank_by_difficulty() {
    for (const wins of [0, 10, 33]) { const own = require('./pvp-rules').rankOf(wins);
      const { r, player } = deckServer({ oppCtx: stubCtx() });
      r.respond('/pvp', 'GET', null);
      player.pvp.wins[clock.weekIndex(NOW)] = wins;
      const ranks = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers.map((v) => v.pvpRank);
      const want = [0.92, 0.7, 0.5].map((f) => Math.max(1, Math.min(own - 1, Math.round(own * f))));
      assert.deepStrictEqual(ranks, want, `wins ${wins}: ${ranks}`);
    }
  },
  start_matches_card() {
    const { r } = deckServer({ oppCtx: stubCtx() });
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
    const card = vs[1];
    const pvp = r.respond('/pvp/start', 'POST', { vsUserId: card.supportUser.supportUserId }).body.pvp;
    const avg = Math.round(pvp.userKeyblades.reduce((a, k) => a + k.totalAttack, 0) / pvp.userKeyblades.length);
    assert.strictEqual(avg, card.attackAverage);
    assert.strictEqual(pvp.userData.user.userName, card.supportUser.userName);
    assert.ok(pvp.keybladeIds.every((id) => id > opponents.KB_BASE));
    assert.deepStrictEqual(pvp.userDecks.map((d) => d.userDeckId), pvp.keybladeIds.map((id) => 9000000 + id));
  },
  // the card shows the opponent's Spirit outfit, the same one it wears in the battle (user 01-12: the pink default on every card)
  card_shows_opponent_pet() {
    const PET = { petSubslot: { subslotUserMedalIds: [] }, userPetCoordinate: { myCoordinateNo: 1 }, petName: 'X', userSkills: [], userMedals: [], initCoordinate: 1 };
    const petParts = [3, 4, 6, 8, 9].flatMap((t) => [1, 2].map((s) => ({ petPartsId: 300000 + t * 1000 + s, partsType: t, combinationFlag: 0 })));
    const base = stubCtx();
    const { r } = deckServer({ petProfile: PET, oppCtx: (row, p) => ({ ...base(row, p), petParts }) });
    const card = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0];
    assert.strictEqual(typeof card.userPetCoordinate, 'object');
    assert.ok(card.userPetCoordinate.bodyPartsId >= 308001);
    const pvp = r.respond('/pvp/start', 'POST', { vsUserId: card.supportUser.supportUserId }).body.pvp;
    assert.deepStrictEqual(pvp.pet.userPetCoordinate, card.userPetCoordinate);
    // no pet: the Part 3 value
    const { r: r2 } = deckServer({ oppCtx: stubCtx() });
    assert.strictEqual(r2.respond('/pvp/vs_list', 'GET', null).body.vsUsers[0].userPetCoordinate, 0);
  },
  // final review I1: a throw inside generate itself (no Avatar Board bodies: pickLook) serves the mirror, the panel never breaks
  generate_throw_falls_back_to_mirror() {
    const base = stubCtx();
    const { r } = deckServer({ oppCtx: (row, p) => ({ ...base(row, p), parts: { 1: {}, 2: {} } }) });
    let vs, pvp;
    const lines = quietLog(() => {
      vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
      pvp = r.respond('/pvp/start', 'POST', { vsUserId: vs[0].supportUser.supportUserId }).body.pvp;
    });
    assert.strictEqual(vs.length, 3);
    assert.deepStrictEqual(pvp.keybladeIds, [5, 7], 'mirror');
    assert.ok(lines.some((l) => l.includes('[pvp] generator off:')), lines.join(' | '));
  },
  // final review I2: a degenerate opponent (no Keyblade, an empty deck) is not sent: the mirror is
  degenerate_opponent_falls_back_to_mirror() {
    const base = stubCtx();
    for (const bad of [{ keybladeRows: [] }, { pool: [] }]) {
      const { r } = deckServer({ oppCtx: (row, p) => ({ ...base(row, p), ...bad }) });
      let vs, pvp;
      quietLog(() => {
        vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
        pvp = r.respond('/pvp/start', 'POST', { vsUserId: vs[0].supportUser.supportUserId }).body.pvp;
      });
      assert.deepStrictEqual(pvp.keybladeIds, [5, 7], `mirror for ${Object.keys(bad)}`);
      assert.ok(pvp.userDecks.every((d) => d.deckMedals.some((x) => x > 0)));
    }
  },
  // final review M3 (re-graded): /pvp/start builds the opponent with the player's power of the list, not a recomputed one
  start_uses_list_power() {
    const { r, player } = deckServer({ oppCtx: stubCtx() });
    const vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers;
    assert.ok(Number.isFinite(player.pvp.vs.power));
    player.pvp.vs.power = 12345;
    r.respond('/pvp/start', 'POST', { vsUserId: vs[0].supportUser.supportUserId });
    assert.strictEqual(r.calls.ctx[1], 12345);
  },
  ctx_failure_falls_back_to_mirror() {
    const { r } = deckServer({ oppCtx: () => { throw new Error('no catalog'); } });
    let vs;
    const lines = quietLog(() => { vs = r.respond('/pvp/vs_list', 'GET', null).body.vsUsers; });
    assert.strictEqual(vs.length, 3);
    assert.ok(lines.some((l) => l.includes('[pvp] generator off: no catalog')), lines.join(' | '));
    // the mirror: the player's own Keyblade ids
    let pvp;
    quietLog(() => { pvp = r.respond('/pvp/start', 'POST', { vsUserId: vs[0].supportUser.supportUserId }).body.pvp; });
    assert.deepStrictEqual(pvp.keybladeIds, [5, 7]);
  },
  clear_key_order() {
    const { r } = deckServer();
    const keys = Object.keys(r.respond('/pvp/clear', 'POST', { resultType: 2 }).body);
    assert.deepStrictEqual(keys, ['ret', 'userData', 'stageRewardUserMedalIds', 'userPvpRanking', 'status', 'userMaterials', 'getLux', 'userMedals']);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
