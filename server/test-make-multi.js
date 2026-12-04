// Union Cross original data builder (make-multi.js, I-056): fixtures only, no files.
//   node server/test-make-multi.js
'use strict';
const assert = require('assert');
const { build } = require('./make-multi');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

const pad = (a, n = 10, v = 999999999) => a.concat(Array(n - a.length).fill(v)); // donor junk padding
const stage = (id, extra = {}) => Object.assign({ multiStageId: id, stageBinId: 0, hpFactor: 100, validTimemission: 0,
  timemissionStartId: Array(10).fill(0), timemissionEndId: Array(10).fill(0) }, extra);
const row = (multiId, start, extra = {}) => Object.assign({ multiId, coinId: 5, useAp: 0, valid: 1,
  stageStartId: pad([100]), stageEndId: pad([100]), weight: pad([10000]), bannerUrl: 'https://x/img/AAA', detailUrl: '',
  startTime: start, endTime: start.replace(/\d\d:\d\d:\d\d$/, '23:59:59'), boardEndTime: '' }, extra);
const have = (keys, enemies = [], poi = {}) => ({ mapKeys: new Set(keys), enemyIds: new Set(enemies), poi });
const src = (multi, multiStage, multiTimemission = [], multiTalk = []) => ({ multi, multiStage, multiTimemission, multiTalk });

run('only_valid_2017_2021', () => {
  const r = build(src([
    row(1, '2018-03-05 10:00:00'),
    row(2, '2018-03-05 10:00:00', { valid: 0 }),
    row(3, '2037-01-01 00:00:00'),
    row(4, '2016-12-31 23:00:00'),
    row(5, '2020-03-02 10:00:00', { valid: 3 }),
    row(6, '2022-01-03 10:00:00'),
  ], [stage(100)]), have([100]));
  assert.deepStrictEqual(r.rows.multi.map((x) => x.multiId), [1, 5]);
});

run('stage_needs_map', () => {
  const m = row(1, '2018-03-05 10:00:00', { stageStartId: pad([100, 200]), stageEndId: pad([102, 200]), weight: pad([5, 7]) });
  const stages = [stage(100), stage(101, { stageBinId: 555 }), stage(102), stage(200)];
  const r = build(src([m], stages), have([100, 555, 200]));
  assert.deepStrictEqual(r.report.served, [100, 101, 200]);
  assert.deepStrictEqual(r.report.leftOut, [[102, 'no map']]);
  const out = r.rows.multi[0];
  assert.deepStrictEqual(out.stageStartId.slice(0, 3), [100, 200, 0]);
  assert.deepStrictEqual(out.stageEndId.slice(0, 3), [101, 200, 0]);
  assert.deepStrictEqual(out.weight.slice(0, 3), [5, 7, 0]);
  assert.strictEqual(out.stageStartId.length, 10);
  assert.deepStrictEqual(r.rows.multiStage.map((x) => x.multiStageId), [100, 101, 200]);
  // a row with no playable stage is dropped
  const r2 = build(src([row(1, '2018-03-05 10:00:00')], [stage(100)]), have([]));
  assert.strictEqual(r2.rows.multi.length, 0);
  assert.strictEqual(r2.events.length, 0);
  assert.deepStrictEqual(r2.report.leftOut, [[100, 'no map']]);
});

run('stage_needs_enemies', () => {
  const poi = { 100: { enemies: [{ id: 1 }, { id: 2 }], chests: [] }, 101: { enemies: [{ id: 1 }], chests: [] } };
  const m = row(1, '2018-03-05 10:00:00', { stageEndId: pad([101]) });
  const r = build(src([m], [stage(100), stage(101)]), have([100, 101], [1], poi));
  assert.deepStrictEqual(r.report.served, [101]);
  assert.deepStrictEqual(r.report.leftOut, [[100, 'enemy 2 missing']]);
});

run('events_group_by_banner', () => {
  const r = build(src([
    row(1, '2018-03-07 10:00:00'),            // Wednesday, week of Monday 2018-03-05
    row(2, '2018-03-14 10:00:00'),            // next week
    row(3, '2018-03-21 10:00:00'),
    row(4, '2018-05-02 10:00:00'),            // gap: second run
    row(5, '2018-03-08 10:00:00', { bannerUrl: 'https://x/img/BBB' }),
  ], [stage(100)]), have([100]));
  const a = r.events.filter((e) => e.eventKey === 'AAA');
  assert.strictEqual(a.length, 2);
  assert.strictEqual(a[0].from, '2018-03-05');
  assert.strictEqual(a[0].to, '2018-03-25');
  assert.strictEqual(a[0].rows.length, 3);
  assert.strictEqual(a[0].banner, 'AAA');
  assert.strictEqual(a[1].from, '2018-04-30');
  assert.strictEqual(a[1].to, '2018-05-06');
  const b = r.events.filter((e) => e.eventKey === 'BBB');
  assert.strictEqual(b.length, 1);
  assert.deepStrictEqual(Object.keys(b[0].rows[0]).sort(),
    ['coinId', 'end', 'multiId', 'stageEndId', 'stageStartId', 'start', 'useAp', 'weight']);
});

run('talk_and_timemissions_copied', () => {
  const stages = [stage(100, { validTimemission: 1, timemissionStartId: pad([7001]), timemissionEndId: pad([7002]) }),
    stage(300, { validTimemission: 1, timemissionStartId: pad([7005]), timemissionEndId: pad([7005]) })];
  const tm = [7001, 7002, 7003, 7005].map((id) => ({ timemissionId: id }));
  const talk = [{ talkId: 1 }, { talkId: 2 }];
  const r = build(src([row(1, '2018-03-05 10:00:00')], stages, tm, talk), have([100, 300]));
  assert.deepStrictEqual(r.rows.multiTimemission.map((x) => x.timemissionId), [7001, 7002]);
  assert.deepStrictEqual(r.rows.multiTalk, talk);
});

run('row_slots_full', () => {
  // 12 stages with a map gap after each pair of weights: 11 non-touching runs of different weights
  const ids = [], st = [], ss = [], ee = [], ww = [];
  for (let i = 0; i < 11; i++) { ids.push(100 + 2 * i); ss.push(100 + 2 * i); ee.push(100 + 2 * i); ww.push(i + 1); }
  const stages = []; for (let i = 100; i <= 121; i++) stages.push(stage(i));
  const m = row(7, '2018-03-05 10:00:00', { stageStartId: ss.slice(0, 10), stageEndId: ee.slice(0, 10), weight: ww.slice(0, 10) });
  // 11 runs need 11 slots: build them from two rows' worth of ranges folded into one by a wide range with holes
  const wide = row(8, '2018-03-05 10:00:00', { stageStartId: [100], stageEndId: [121] });
  wide.stageStartId = pad([100]); wide.stageEndId = pad([121]);
  const keys = ids; // maps exist only for the even stages 100,102,...,120
  const r = build(src([wide], stages), have(keys));
  assert.deepStrictEqual(r.report.slotsFull, [8]);
  assert.strictEqual(r.rows.multi[0].stageStartId.filter(Boolean).length, 10);
  assert.deepStrictEqual(r.report.served, ids.slice(0, 10));
  assert.ok(r.report.leftOut.some((x) => x[0] === 120 && x[1] === 'row slots full'));
  // touching runs of equal weight in two slots merge into one
  const two = row(9, '2018-03-05 10:00:00', { stageStartId: pad([100, 101]), stageEndId: pad([100, 101]), weight: pad([5, 5]) });
  const r2 = build(src([two], [stage(100), stage(101)]), have([100, 101]));
  assert.deepStrictEqual(r2.rows.multi[0].stageStartId.slice(0, 2), [100, 0]);
  assert.deepStrictEqual(r2.rows.multi[0].stageEndId.slice(0, 2), [101, 0]);
});

run('event_to_uses_row_end_week', () => {
  const r = build(src([row(1, '2018-03-07 10:00:00', { endTime: '2018-03-14 09:00:00' })], [stage(100)]), have([100]));
  assert.strictEqual(r.events[0].from, '2018-03-05');
  assert.strictEqual(r.events[0].to, '2018-03-18');
});

console.log(failed ? `test-make-multi: ${failed} FAILED` : 'test-make-multi: OK');
process.exit(failed ? 1 : 0);
