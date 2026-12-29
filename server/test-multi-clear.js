// Union Cross clear rewards (I-056, plan 2026-12-04-union-cross-part1 Task 5): completion mission, time missions done, damage MVP
// rank 1 and «No Support Needed» per clear; Cross Coins (type 32) into one balance (player.multiPoint = userPoint.multiPoint), other
// prizes with their skill; paid once per room; the Union Cross missions (conditions 12 and 44) count the clear.
//   node server/test-multi-clear.js [master folder]   (KHUX_SAVE is a temporary file)
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { clearRewards, reportedTimeMissionIds } = require('./multi-rewards');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

// ---- pure: clearRewards ----
const STAGE = {
  multiStageId: 999001,
  clearmissionRewardType: 32, clearmissionItemId: 0, clearmissionItemNum: 100, clearmissionSkillId: 0, clearmissionSkillLv: 0,
  validDamagemvp: 3, damagemvpRewardType: [32, 32, 32], damagemvpItemId: [0, 0, 0], damagemvpItemNum: [150, 100, 50],
  damagemvpSkillId: [0, 0, 0], damagemvpSkillLv: [0, 0, 0],
  validHelpmvp: 3, helpmvpRewardType: [32, 32, 32], helpmvpItemId: [0, 0, 0], helpmvpItemNum: [150, 100, 50],
  nohelpmvpRewardType: 32, nohelpmvpItemId: 0, nohelpmvpItemNum: 100, nohelpmvpSkillId: 0, nohelpmvpSkillLv: 0,
};

run('rewards_alone', () => {
  const r = clearRewards(STAGE, [{ timemissionId: 7, rewardType: 32, itemId: 0, itemNum: 75, skillId: 0, skillLv: 0 }], {});
  assert.strictEqual(r.coins, 425); // 100 completion + 150 damage MVP rank 1 + 100 No Support Needed + 75 time mission
  assert.deepStrictEqual(r.items, []);
});

run('non_coin_items_paid', () => {
  const st = { ...STAGE, damagemvpRewardType: [3, 3, 3], damagemvpItemId: [90123, 90124, 90125], damagemvpItemNum: [1, 1, 1],
    damagemvpSkillId: [1100, 0, 0], damagemvpSkillLv: [10, 0, 0] };
  const r = clearRewards(st, [], {});
  assert.strictEqual(r.coins, 200);
  assert.deepStrictEqual(r.items, [{ type: 3, id: 90123, num: 1, skillId: 1100, skillLv: 10 }]);
});

run('reported_time_missions', () => {
  assert.deepStrictEqual(reportedTimeMissionIds({ timeMissions: [{ id: 5 }, { id: 6 }], clearTimeMissionIds: [6, 7] }), [5, 6, 7]);
  assert.deepStrictEqual(reportedTimeMissionIds({}), []);
});

run('paired_damage_ranks_and_rewards', () => {
  const { damageRank, forRank } = require('./paired-rewards');
  const stage = Object.freeze({
    validDamagemvp: 2, damagemvpRewardType: [32, 3], damagemvpItemId: [0, 123],
    damagemvpItemNum: [90, 2], damagemvpSkillId: [0, 45], damagemvpSkillLv: [0, 7],
    nohelpmvpRewardType: 32, nohelpmvpItemNum: 5,
  });
  const room = { partyActor: 2, roomId: 3, multiId: 42, multiStageId: 444 };
  const rank = (damage, other = 90) => damageRank(room, {
    memberList: [{ userId: 2, totalDamage: damage }, { userId: 1, totalDamage: other }],
  }, 2);
  assert.strictEqual(rank(20), 2);
  assert.strictEqual(rank(100), 1);
  assert.strictEqual(rank(90), 1);
  for (const bad of [null, -1, 0.5, Infinity, '2', 2 ** 53]) {
    assert.strictEqual(rank(bad), null);
    assert.strictEqual(rank(3, bad), null);
  }
  assert.strictEqual(damageRank({ partyActor: 0 }, {}, 1), null);
  assert.strictEqual(damageRank({}, {}, 1), 1);
  assert.strictEqual(forRank(stage, 1), stage);
  assert.deepStrictEqual(clearRewards(forRank(stage, rank(20))), {
    coins: 5, items: [{ type: 3, id: 123, num: 2, skillId: 45, skillLv: 7 }],
  });
  assert.deepStrictEqual(clearRewards(forRank({ ...stage, validDamagemvp: 1 }, 2)), { coins: 5, items: [] });
  assert.deepStrictEqual(clearRewards(forRank(undefined, 2)), { coins: 0, items: [] });
  assert.deepStrictEqual(clearRewards(stage), { coins: 95, items: [] });
});

// ---- the real server (skipped without master_data) ----
const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
if (!fs.existsSync(path.join(MASTER, 'multiStage.json'))) {
  console.log('skip server tests: no multiStage.json in', MASTER);
} else {
  process.env.KHUX_MASTER_DIR = MASTER;
  process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-multiclear-${process.pid}.json`);
  const log = console.log;
  const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
  const { _test: t } = quiet(() => require('./server'));
  const p = t.player;
  // the answer as the client gets it (send -> res.end(JSON)); every clear, paid or not, must answer the /stage/clear shape
  const clear = (body) => {
    let raw = null;
    quiet(() => t.respondMultiClear({ writeHead() {}, end(x) { raw = x; } }, body));
    assert.ok(raw, 'an answer');
    const out = JSON.parse(String(raw));
    assert.ok(out.ret && out.userData?.userPoint, 'ret and userData.userPoint');
    assert.ok(Array.isArray(out.userMedals) && Array.isArray(out.clearMissionIds), 'the /stage/clear lists');
    return out;
  };
  const room = (multiStageId, extra = {}) => {
    p.multiRoomSeq = (p.multiRoomSeq || 0) + 1;
    p.multiRoom = { roomId: p.multiRoomSeq, multiId: 1, multiStageId, eventKey: null, created: Date.now(), cleared: false, ...extra };
  };
  // a served stage with a time mission (the served set follows the map import: 17040600 is left out with Heartless Tsum, I-056 Task 8)
  const tmRows = t.masterRows('multiTimemission');
  const tmOf = (st) => tmRows.find((r) => r.timemissionId >= st.timemissionStartId[0] && r.timemissionId <= st.timemissionEndId[0]);
  const coinStage = t.masterRows('multiStage').find((r) => r.validTimemission > 0 && tmOf(r));
  const tm = tmOf(coinStage);
  const SID = coinStage.multiStageId;

  run('server_clear_pays_coins', () => {
    p.multiPoint = 0;
    room(SID, { timeMissionIds: [tm.timemissionId] });
    clear({ timeMissions: [{ id: tm.timemissionId }, { id: 123456 }], getPoint: { lux: 0, money: 0 } });
    const want = coinStage.clearmissionItemNum + coinStage.damagemvpItemNum[0] + coinStage.nohelpmvpItemNum + tm.itemNum;
    assert.strictEqual(p.multiPoint, want);
    assert.strictEqual(p.multiRoom.cleared, true);
    assert.ok(!p.materials || !p.materials['0'], 'coins are not a material');
  });

  run('paid_once', () => {
    p.multiPoint = 0;
    room(SID, { timeMissionIds: [] });
    clear({ getPoint: { lux: 0, money: 50 } });
    const after = p.multiPoint;
    const money = p.money;
    assert.ok(after > 0);
    clear({ getPoint: { lux: 0, money: 50 } });
    assert.strictEqual(p.multiPoint, after, 'second clear of the same room pays no coins');
    assert.strictEqual(p.money, money, 'second clear pays no munny');
    // a new room pays again
    room(SID, { timeMissionIds: [] });
    clear({ getPoint: { lux: 0, money: 0 } });
    assert.strictEqual(p.multiPoint, after * 2);
  });

  run('time_mission_not_in_room_not_paid', () => {
    p.multiPoint = 0;
    room(SID, { timeMissionIds: [] });
    clear({ timeMissions: [{ id: tm.timemissionId }] });
    assert.strictEqual(p.multiPoint, coinStage.clearmissionItemNum + coinStage.damagemvpItemNum[0] + coinStage.nohelpmvpItemNum);
  });

  run('non_coin_items_granted_by_server', () => {
    // a served stage whose completion, damage MVP rank 1 and No Support Needed items are all medals (90xxx; it was 31009900, left
    // out since 06-12: its map was a stand-in, user decision A)
    const isMedal = (id) => id >= 90000 && id < 100000;
    const st = t.masterRows('multiStage').find((r) => [r.clearmissionItemId, r.damagemvpItemId[0], r.nohelpmvpItemId].every(isMedal));
    assert.ok(st, 'a served stage paying medals');
    const before = (p.medals || []).length;
    room(st.multiStageId, { timeMissionIds: [] });
    clear({});
    const got = (p.medals || []).slice(before).map((m) => m.medalId).sort();
    assert.deepStrictEqual(got, [st.clearmissionItemId, st.damagemvpItemId[0], st.nohelpmvpItemId].sort());
  });

  run('userpoint_multipoint', () => {
    p.multiPoint = 0;
    room(SID, { timeMissionIds: [] });
    clear({});
    const bal = p.multiPoint;
    assert.ok(bal > 0);
    const now = t.serverTime();
    assert.strictEqual(t.userPointData(now).multiPoint, bal);
    quiet(() => t.settleClock && t.settleClock());
    assert.strictEqual(t.userPointData(t.serverTime()).multiPoint, bal, 'a regen does not touch it');
    // Cross Coins of grantItem (enemy drops, boards) go into the same balance
    quiet(() => t.grantItem(32, 0, 5));
    assert.strictEqual(t.userPointData(now).multiPoint, bal + 5);
  });

  run('missions_count', () => {
    assert.strictEqual(t.MISSION_COUNTER[12], 'union');
    assert.strictEqual(t.MISSION_COUNTER[44], 'union');
    const rows = t.masterRows('mission').filter((r) => r.conditionId === 44 || r.conditionId === 12);
    const count = (id) => (p.missions?.[id]?.count || 0);
    const before = Object.fromEntries(rows.map((r) => [r.id, count(r.id)]));
    room(SID, { timeMissionIds: [] });
    clear({});
    const moved = rows.filter((r) => count(r.id) === before[r.id] + 1).map((r) => r.id);
    assert.ok(moved.includes(1034), `Beginner «Complete Union Cross quest x 10» advanced (moved ${moved})`);
    rows.forEach((r) => assert.ok(count(r.id) - before[r.id] <= 1, `row ${r.id} advanced by at most 1`));
    // the same room again: no count
    const mid = count(1034);
    clear({});
    assert.strictEqual(count(1034), mid);
  });

  run('chest_guard_multi_stage', () => {
    // the room's treasures were rolled for the multiStageId (stageTreasures at /multi/create): /multi/clear keeps that stage
    room(SID, { timeMissionIds: [] });
    p.chestDrops = { stageId: SID, types: { 1: [3] } };
    clear({ getTreasures: [1] });
    assert.strictEqual(p.chestDrops, null, 'the clear of the room\'s stage consumed its chest roll');
  });

  // bench 06-12 (res 253): the client opened three Cross Coin chests («Cross Coin x3» on the result) and the clear paid none of them;
  // the original Union Cross reward rows (800003-800030, type 32) are the enemy and chest drops of the multi maps
  const DROP_SID = 20000015;
  const dropPoi = t.masterRows('multiStage').some((r) => r.multiStageId === DROP_SID) && t.multiPoiFor(DROP_SID);
  const rowNums = (id) => t.rewardRowById(id).num;
  run('chest_and_enemy_cross_coins_paid', () => {
    if (!dropPoi) return console.log('  (no POI for 20000015: skipped)');
    const st = t.masterRows('multiStage').find((r) => r.multiStageId === DROP_SID);
    const chest = dropPoi.chests.find((c) => t.rewardRowById(c.reward)?.type.includes(32));
    const foe = dropPoi.enemies.find((e) => t.rewardRowById(e.reward)?.type.includes(32));
    p.multiPoint = 0;
    room(DROP_SID, { timeMissionIds: [] });
    p.chestDrops = { stageId: DROP_SID, types: { [chest.uid]: [32, 0, 32] } };
    p.enemyDrops = { stageId: DROP_SID, types: { [foe.uid]: [32] } };
    clear({ getTreasures: [chest.uid], getEnemyDropItems: [foe.uid] });
    const base = st.clearmissionItemNum + st.damagemvpItemNum[0] + st.nohelpmvpItemNum;
    const c = rowNums(chest.reward), e = rowNums(foe.reward);
    assert.strictEqual(p.multiPoint, base + c[0] + c[2] + e[0], 'clear rewards + rolled chest positions + the enemy bag');
    // a chest the client did not open and an enemy bag not rolled pay nothing
    p.multiPoint = 0;
    room(DROP_SID, { timeMissionIds: [] });
    p.chestDrops = { stageId: DROP_SID, types: { [chest.uid]: [32] } };
    p.enemyDrops = { stageId: DROP_SID, types: {} };
    clear({ getTreasures: [], getEnemyDropItems: [foe.uid] });
    assert.strictEqual(p.multiPoint, base);
  });

  run('room_sends_enemy_cross_coin_drops', () => {
    if (!dropPoi) return console.log('  (no POI for 20000015: skipped)');
    const drops = quiet(() => t.multiEnemyDrops(DROP_SID));
    assert.ok(drops.some((d) => d.dropItemTypeIds.includes(32)), 'some enemy rolls a Cross Coin bag');
    assert.strictEqual(p.enemyDrops.stageId, DROP_SID, 'kept for the clear');
  });

  try { fs.unlinkSync(process.env.KHUX_SAVE); } catch { /* none */ }
}

if (failed) { console.log(`test-multi-clear: ${failed} FAIL`); process.exit(1); }
console.log('test-multi-clear: OK');
