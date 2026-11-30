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
  });
  return { r, player };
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
    assert.deepStrictEqual(r.respond('/pvp/keyblade', 'GET', null).body, { ret: { code: 0 } });
    assert.deepStrictEqual(r.respond('/pvp/vs_list', 'GET', null).body, { ret: { code: 0 }, vsUsers: [] });
    assert.deepStrictEqual(r.respond('/pvp/rewardlist', 'GET', null).body, { ret: { code: 0 }, pvpPoint: 0, scoreRewardId: [] });
    const rk = r.respond('/ranking/pvp/own', 'GET', null).body.pvpRankingOwn;
    assert.strictEqual(rk.rankingStatus, 2);
    assert.deepStrictEqual(rk.rankingDatas, []);
    assert.deepStrictEqual(r.respond('/pvp/lock', 'DELETE', null).body, { ret: { code: 0 } });
  },
  keyblade_post_keeps_ids() {
    const { r, player } = server();
    r.respond('/pvp/keyblade', 'POST', { keybladeIds: [5, 'x', 7] });
    assert.deepStrictEqual(player.pvpKeybladeIds, [5, 7]);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
