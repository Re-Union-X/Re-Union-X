#!/usr/bin/env node
// PvP Part 1 Task 3 (plan docs/superpowers/plans/2026-11-30-pvp.md): routes-pvp.js against a stub server.
'use strict';
const assert = require('assert');
const routesPvp = require('./routes-pvp');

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
function deckServer({ kbs = [[5, 3000], [7, 8000]], storyDate = '2019-01-01', pet = () => 0, medalsThrow = false } = {}) {
  const player = {};
  const rows = [row(2018070, '2018-07-03', [3000, 8000])];
  const cat = { 3000: 301, 3010: 301, 8000: 1101 };
  const normalCalls = { writes: [] };
  const r = routesPvp({
    player, savePlayer: () => {}, masterRows: (n) => (n === 'pvp' ? rows : []), realNow: () => NOW, clock,
    serverTime: () => '2018-07-03 10:00:00', ret: () => ({ code: 0 }), storyDate: () => storyDate,
    ownedSeries: () => new Set(kbs.map(([, k]) => cat[k])), seriesOf: (id) => cat[id], fakeWeek: () => ({ start: 'W-START', end: 'W-END' }),
    ownedKeyblades: () => kbs.map(([userKeybladeId, keybladeId]) => ({ userKeybladeId, keybladeId })),
    deckMedals: () => { if (medalsThrow) throw new Error('boom'); return [[11, 500], [12, 400], [13, 700], [14, 800], [15, 900]].map(([userMedalId, attack]) => ({ userMedalId, attack })); },
    normalDeck: (kb) => ({ 5: [11, 12, 0], 7: [13, 0, 0] }[kb] || [0, 0, 0]), slots: () => 3, petBaseSlot: pet,
  });
  return { r, player, normalCalls };
}
const KEYS = ['pvpId', 'playNumber', 'pvpPoint', 'pvpClass', 'pvpRank', 'openRankingId', 'numParticipant'];

const tests = {
  pvp_answer_for_live_week() {
    const { r } = server();
    const out = r.respond('/pvp', 'GET', null);
    assert.strictEqual(out.status, 200);
    assert.deepStrictEqual(Object.keys(out.body.pvp).sort(), KEYS.slice().sort());
    assert.strictEqual(out.body.pvp.pvpId, 2018061);
    assert.strictEqual(out.body.pvp.playNumber, 5);
    assert.strictEqual(out.body.pvp.openRankingId, 2018061);
    assert.strictEqual(out.body.pvp.numParticipant, 100);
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
    assert.deepStrictEqual(r.respond('/pvp/vs_list', 'GET', null).body, { ret: { code: 0 }, vsUsers: [] });
    assert.deepStrictEqual(r.respond('/pvp/rewardlist', 'GET', null).body, { ret: { code: 0 }, pvpPoint: 0, scoreRewardId: [] });
    const rk = r.respond('/ranking/pvp/own', 'GET', null).body.pvpRankingOwn;
    assert.strictEqual(rk.rankingStatus, 2);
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
    assert.ok(pvp.userDecks[0].deckMedals.some((x) => x > 0));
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
  keyblade_post_keeps_ids() {
    const { r, player } = deckServer();
    r.respond('/pvp/keyblade', 'POST', { keybladeIds: [5, 'x', 7] });
    assert.deepStrictEqual(player.pvp.keybladeIds, [5, 7]);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
