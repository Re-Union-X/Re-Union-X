#!/usr/bin/env node
// PvP Part 1 Task 1 (plan docs/superpowers/plans/2026-11-30-pvp.md): master rows from the private PvP week record.
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const pvp = require('./make-pvp');

const bracket = (id, s, e, n) => ({ rankingRewardId: id, startRank: s, endRank: e, validReward: 1, type: [5, 99], id: [48, 99], skillType: [1, 9], skillId: [0, 9], skillLv: [1, 9], burstUpperNumber: [0, 9], num: [n, 9] });
const score = (id, s) => ({ scoreRewardId: id, score: s, validReward: 1, type: [3, 77], id: [90206, 77], skillType: [1, 7], skillId: [0, 7], skillLv: [1, 7], num: [2, 7] });
const week = (pvpId, stageId, start, scores, brackets) => ({
  pvp: { pvpId, stageId, stageBinId: 0, dayCount: 5, benefitDayCount: 5, battleTimeout: 560, validHoldKeyblade: 2, holdKeyblade: [3000, 8000],
    validRank: 8, rankUpPer: [0, 16, 26, 36, 46, 36, 26, 16], rankDownPer: [16, 26, 36, 46, 36, 26, 16, 0], groupId: 1,
    scoreStartReward: scores[0].scoreRewardId, scoreEndReward: scores[scores.length - 1].scoreRewardId, rankingId: pvpId,
    startTime: `${start} 07:00:00`, endTime: `${start} 23:59:59`, detailNoticeId: 1 },
  rankingPvp: { rankingId: pvpId, startDatetime: `${start} 07:00:00`, endDatetime: `${start} 23:59:59`,
    pvpStartRank: [brackets[0].rankingRewardId], pvpEndRank: [brackets[brackets.length - 1].rankingRewardId], validReward: 1 },
  rankBrackets: brackets, scoreRewards: scores,
});
const REG = week(2019083, 78610, '2019-08-20', [score(201901, 300), score(201902, 500)], [bracket(185001, 1, 1000, 30), bracket(185002, 1001, 2000, 25)]);
const DLX = week(2018105, 78620, '2018-10-30', [300, 500, 1000, 1500, 2000].map((s, i) => score(201801 + i, s)), [bracket(184001, 1, 100, 50)]);
const TEMPLATE = JSON.parse(JSON.stringify(require('./master_data/stage.json').find((r) => r.stageKind === 3 && r.stageId !== 78610 && r.stageId !== 78620)));

const tests = {
  week_rows() {
    const out = pvp.weekRows([REG, DLX], { stageTemplate: TEMPLATE });
    assert.strictEqual(out.pvp.length, 2);
    const r = out.pvp.find((x) => x.pvpId === 2019083);
    assert.deepStrictEqual(r.holdKeyblade, [3000, 8000, 0, 0, 0, 0, 0, 0, 0]);
    assert.strictEqual(r.validHoldKeyblade, 2);
    assert.strictEqual(r.battleTimeout, 560);
    assert.strictEqual(r.startTime, '2019-08-20 07:00:00');
    assert.strictEqual(r.endTime, '2019-08-20 23:59:59');
    for (const w of out.pvp) {
      const ids = out.pvpScoreReward.filter((s) => s.scoreRewardId >= w.scoreStartReward && s.scoreRewardId <= w.scoreEndReward);
      assert.ok(ids.length >= 2, `score rows of ${w.pvpId}`);
    }
  },
  // 10-12-2026: weeks sharing their point prize ids write each row once (the server paid a reached row once per copy)
  shared_score_rows_once() {
    const A = week(2019084, 78610, '2019-08-27', [300, 500].map((s, i) => score(201901 + i, s)), [bracket(185002, 1, 100, 50)]);
    const out = pvp.weekRows([REG, A], { stageTemplate: TEMPLATE });
    const ids = out.pvpScoreReward.map((r) => r.scoreRewardId);
    assert.strictEqual(ids.length, new Set(ids).size, `one row per id: ${ids}`);
    const B = week(2019085, 78610, '2019-09-03', [700].map((s) => score(201901, s)), [bracket(185003, 1, 100, 50)]);
    assert.throws(() => pvp.weekRows([REG, B], { stageTemplate: TEMPLATE }), /201901/, 'same id, different row: stop');
  },
  // user 01-12: a win gives the original 100 points, so the week's original thresholds stand (no Deluxe rescale)
  deluxe_scores_original() {
    const out = pvp.weekRows([REG, DLX], { stageTemplate: TEMPLATE });
    const of = (w) => out.pvpScoreReward.filter((s) => s.scoreRewardId >= w.pvp.scoreStartReward && s.scoreRewardId <= w.pvp.scoreEndReward).map((s) => s.score);
    assert.deepStrictEqual(of(DLX), [300, 500, 1000, 1500, 2000]);
    assert.deepStrictEqual(of(REG), [300, 500]);
  },
  // the week record's medal prizes use the original server's ids (Blue Fairy LV n = 90206 + 10(n-1), ...): ours by name and LV
  prize_medals_remapped() {
    const s = (id, mid) => ({ ...score(id, 300), id: [mid, 77] });
    const b = (id, mid) => ({ ...bracket(id, 1, 1, 1), type: [3, 99], id: [mid, 99] });
    const w = week(2019101, 78610, '2019-04-02', [90206, 90276, 90316, 90326].map((m, i) => s(201911 + i, m)),
      [90336, 90616, 90246].map((m, i) => b(186001 + i, m)));
    const out = pvp.weekRows([w], { stageTemplate: TEMPLATE });
    assert.deepStrictEqual(out.pvpScoreReward.map((r) => r.id[0]), [301495, 301502, 301682, 301683]);
    assert.deepStrictEqual(out.rankingReward.map((r) => r.id[0]), [301684, 302016, 301499]);
  },
  // Part 6: type 41 id 41 is one currency the original renamed per event; type 40 = Platinum until 2020-10-20, then Draw Ticket
  prize_currency_by_week() {
    const r = (id, type, rid) => ({ ...bracket(id, 1, 1, 1), type: [type, 99], id: [rid, 99] });
    const cases = [['2020-09-08', 41, 41, 41, 0], ['2020-10-13', 41, 41, 41, 2], ['2020-12-22', 41, 41, 41, 1],
      ['2021-02-09', 41, 41, 41, 3], ['2020-11-03', 40, 40, 41, 0], ['2021-01-19', 40, 40, 41, 0]];
    cases.forEach(([d, type, rid, wantType, wantId], i) => {
      const w = week(2020200 + i, 78610, d, [score(202001 + i * 10, 300)], [r(187001 + i, type, rid)]);
      const out = pvp.weekRows([w], { stageTemplate: TEMPLATE }).rankingReward[0];
      assert.deepStrictEqual([out.type[0], out.id[0]], [wantType, wantId], d);
    });
  },
  platinum_kept_before_2020_10_20() {
    const w = week(2020099, 78610, '2020-10-06', [score(202099, 300)], [{ ...bracket(187099, 1, 1, 1), type: [40, 99], id: [40, 99] }]);
    const out = pvp.weekRows([w], { stageTemplate: TEMPLATE }).rankingReward[0];
    assert.deepStrictEqual([out.type[0], out.id[0]], [40, 40]);
  },
  unknown_prize_medal_stops() {
    const w = week(2019102, 78610, '2019-04-09', [{ ...score(201921, 300), id: [90999, 0] }], [bracket(186101, 1, 1, 1)]);
    assert.throws(() => pvp.weekRows([w], { stageTemplate: TEMPLATE }), /90999/);
  },
  every_prize_medal_exists() {
    const medals = new Set(require('./master_data/medal.json').map((m) => m.medalId));
    const md = path.join(__dirname, 'master_data');
    const pvpRows = require('./master_data/pvp.json');
    const rk = require('./master_data/rankingPvp.json');
    const ids = new Set(rk.flatMap((r) => { const out = []; for (let i = r.pvpStartRank[0]; i <= r.pvpEndRank[0]; i++) out.push(i); return out; }));
    const rows = [...JSON.parse(fs.readFileSync(path.join(md, 'pvpScoreReward.json'), 'utf8')),
      ...JSON.parse(fs.readFileSync(path.join(md, 'rankingReward.json'), 'utf8')).filter((r) => ids.has(r.rankingRewardId))];
    assert.ok(pvpRows.length > 100 && rows.length > 1000, 'served PvP tables');
    const missing = new Set();
    for (const r of rows) for (let i = 0; i < r.validReward; i++) if (r.type[i] === 3 && !medals.has(r.id[i])) missing.add(r.id[i]);
    assert.deepStrictEqual([...missing], []);
  },
  arrays_cut_to_valid() {
    const out = pvp.weekRows([REG], { stageTemplate: TEMPLATE });
    assert.deepStrictEqual(out.pvpScoreReward[0].type, [3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    assert.deepStrictEqual(out.rankingReward[0].num, [30, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  },
  ranking_rows() {
    const out = pvp.weekRows([REG, DLX], { stageTemplate: TEMPLATE });
    assert.strictEqual(out.rankingPvp.length, 2);
    const r = out.rankingPvp.find((x) => x.rankingId === 2019083);
    assert.deepStrictEqual(r.pvpStartRank, Array(8).fill(185001));
    assert.deepStrictEqual(r.pvpEndRank, Array(8).fill(185002));
    const ids = out.rankingReward.map((x) => x.rankingRewardId).filter((id) => id >= 185001 && id <= 185002);
    assert.deepStrictEqual(ids, [185001, 185002]);
  },
  stage_rows() {
    const out = pvp.weekRows([REG, DLX], { stageTemplate: TEMPLATE });
    assert.deepStrictEqual(out.stage.map((s) => s.stageId).sort(), [78610, 78620]);
    for (const s of out.stage) { assert.strictEqual(s.stageKind, 3); assert.strictEqual(s.id, s.stageId); assert.strictEqual(s.useAp, 0); }
    // the original PvP music (ReLux's device master rows 78610 / 78620; footage utsHosNN5Sg matched 501000420 through the match,
    // research 01-12): oc_bgm_000002 in all three fields, never the story boss theme 501000130 of the Coliseum PvE template
    for (const s of out.stage) assert.deepStrictEqual([s.bgmField, s.bgmBattle, s.bgmBoss], [501000420, 501000420, 501000420]);
  },
  load_sorts_by_start() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvp-'));
    const f = path.join(dir, 'pvp.json');
    fs.writeFileSync(f, JSON.stringify({ weeks: [REG, DLX] }));
    assert.deepStrictEqual(pvp.loadWeeks(f).map((w) => w.pvp.pvpId), [2018105, 2019083]);
  },
  patch_without_src_writes_nothing() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvp-'));
    assert.deepStrictEqual(pvp.patch(dir, {}), { weeks: 0 });
    assert.deepStrictEqual(fs.readdirSync(dir), []);
  },
  patch_is_idempotent() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvp-'));
    const src = path.join(dir, 'src.json');
    fs.writeFileSync(src, JSON.stringify({ weeks: [REG, DLX] }));
    const out = path.join(dir, 'm'); fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'stage.json'), JSON.stringify([TEMPLATE]));
    fs.writeFileSync(path.join(out, 'rankingReward.json'), JSON.stringify([bracket(30100, 1, 1, 1)]));
    for (const t of ['pvp', 'pvpScoreReward', 'rankingPvp']) fs.writeFileSync(path.join(out, `${t}.json`), '[]');
    assert.deepStrictEqual(pvp.patch(out, { src }), { weeks: 2 });
    const snap = () => Object.fromEntries(fs.readdirSync(out).map((f) => [f, fs.readFileSync(path.join(out, f), 'utf8')]));
    const first = snap();
    pvp.patch(out, { src });
    assert.deepStrictEqual(snap(), first);
    assert.strictEqual(JSON.parse(first['rankingReward.json']).length, 4);
    assert.strictEqual(JSON.parse(first['stage.json']).length, 3);
  },
  // a row this script wrote before the medal remap (original medal id) is ours: replaced, not refused
  patch_replaces_own_unmapped_row() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvp-'));
    const src = path.join(dir, 'src.json');
    const b = { ...bracket(185001, 1, 1000, 30), type: [3, 99], id: [90276, 99] };
    fs.writeFileSync(src, JSON.stringify({ weeks: [week(2019083, 78610, '2019-08-20', [score(201901, 300)], [b])] }));
    const out = path.join(dir, 'm'); fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'stage.json'), JSON.stringify([TEMPLATE]));
    const old = { ...b, type: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0], id: [90276, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
    const sch = pvp.weekRows([week(2019083, 78610, '2019-08-20', [score(201901, 300)], [b])], { stageTemplate: TEMPLATE }).rankingReward[0];
    fs.writeFileSync(path.join(out, 'rankingReward.json'), JSON.stringify([{ ...sch, id: old.id }]));
    pvp.patch(out, { src });
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(out, 'rankingReward.json'), 'utf8')).map((r) => r.id[0]), [301502]);
  },
  // Part 5 Task 5: the PvP missions of the original notices (our ids: no original rows exist), shaped on the Daily 2001
  pvp_mission_rows() {
    const base = { id: 2001, missionType: 2, sortId: 1, conditionId: 28, page: 24, missionName: 'Participate in the Coliseum (PVP) 1 times',
      validTarget: 1, targetType: [0], targetId: [0], targetNum: [1], rewardType: 2, itemId: 0, itemNum: 30, startDate: '2015-01-01 08:00:00',
      endDate: '2099-12-31 23:59:59', rewardEndTime: '2099-12-31 23:59:59' };
    const rows = pvp.missionRows(base);
    const pick = (r) => [r.id, r.missionType, r.missionName, r.targetNum[0], r.rewardType, r.itemId, r.itemNum, r.conditionId];
    assert.deepStrictEqual(rows.map(pick), [
      [2901, 2, 'Participate in the Coliseum (PVP) 1 times', 1, 2, 0, 100, 28],
      [4901, 4, 'Participate in the Coliseum (PVP) 15 times', 15, 38, 0, 1, 28],
      [4902, 4, 'Participate in the Coliseum (PVP) 30 times', 30, 38, 0, 1, 28],
      [4903, 4, 'Participate in the Coliseum (PVP) 15 times', 15, 3, 301502, 1, 28],
      [4904, 4, 'Participate in the Coliseum (PVP) 30 times', 30, 40, 0, 1, 28],
    ]);
    assert.ok(rows.every((r) => r.page === 24 && r.endDate === base.endDate));
  },
  patch_writes_pvp_missions() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvp-'));
    const src = path.join(dir, 'src.json');
    fs.writeFileSync(src, JSON.stringify({ weeks: [REG] }));
    const out = path.join(dir, 'm'); fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'stage.json'), JSON.stringify([TEMPLATE]));
    fs.writeFileSync(path.join(out, 'rankingReward.json'), '[]');
    const daily = require('./master_data/mission.json').find((r) => r.id === 2001);
    fs.writeFileSync(path.join(out, 'mission.json'), JSON.stringify([daily]));
    pvp.patch(out, { src });
    pvp.patch(out, { src });
    const ids = JSON.parse(fs.readFileSync(path.join(out, 'mission.json'), 'utf8')).map((r) => r.id);
    assert.deepStrictEqual(ids, [2001, 2901, 4901, 4902, 4903, 4904]);
  },
  patch_refuses_taken_reward_id() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pvp-'));
    const src = path.join(dir, 'src.json');
    fs.writeFileSync(src, JSON.stringify({ weeks: [REG] }));
    const out = path.join(dir, 'm'); fs.mkdirSync(out);
    fs.writeFileSync(path.join(out, 'stage.json'), JSON.stringify([TEMPLATE]));
    fs.writeFileSync(path.join(out, 'rankingReward.json'), JSON.stringify([bracket(185001, 1, 5, 9)]));
    assert.throws(() => pvp.patch(out, { src }), /185001/);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
