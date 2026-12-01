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
  deluxe_scores_rescaled() {
    const out = pvp.weekRows([REG, DLX], { stageTemplate: TEMPLATE });
    const of = (w) => out.pvpScoreReward.filter((s) => s.scoreRewardId >= w.pvp.scoreStartReward && s.scoreRewardId <= w.pvp.scoreEndReward).map((s) => s.score);
    assert.deepStrictEqual(of(DLX), [300, 500, 600, 750, 900]);
    assert.deepStrictEqual(of(REG), [300, 500]);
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
