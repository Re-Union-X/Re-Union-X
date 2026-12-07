// Union Cross original data builder (make-multi.js, I-056): fixtures only, no files.
//   node server/test-make-multi.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { build, patch, wikiPeriods, mapKeyOf, STANDIN_BIN } = require('./make-multi');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

const pad = (a, n = 10, v = 999999999) => a.concat(Array(n - a.length).fill(v)); // donor junk padding
const stage = (id, extra = {}) => Object.assign({ multiStageId: id, stageBinId: 0, hpFactor: 100, validTimemission: 0,
  timemissionStartId: Array(10).fill(0), timemissionEndId: Array(10).fill(0) }, extra);
const row = (multiId, start, extra = {}) => Object.assign({ multiId, coinId: 5, useAp: 0, valid: 1,
  stageStartId: pad([100]), stageEndId: pad([100]), weight: pad([10000]), bannerUrl: 'https://x/img/AAA', detailUrl: '',
  startTime: start, endTime: start.replace(/\d\d:\d\d:\d\d$/, '23:59:59'), boardEndTime: '' }, extra);
const have = (keys, enemies = [], poi = null, extra = {}) => Object.assign({ mapKeys: new Set(keys), enemyIds: new Set(enemies), poi }, extra);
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

// donor `valid` = the number of stage slots: the 7 launch events of 2017 have 5..10 slots, every slot is read (report 06-12 §2);
// a stageEndId 0 = the start stage only (rows 17032301 / 17032302)
run('launch_rows_valid_5_to_10', () => {
  const ids = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
  const r = build(src([
    row(1, '2017-03-20 07:00:00', { valid: 10, coinId: 0, stageStartId: ids, stageEndId: ids.map(() => 0), weight: ids.map((_, i) => i + 1) }),
    row(2, '2017-04-28 07:00:00', { valid: 5, coinId: 0, stageStartId: pad(ids.slice(0, 5)), stageEndId: pad(ids.slice(0, 5)), weight: pad([5, 4, 3, 2, 1]), bannerUrl: 'https://x/img/BBB' }),
    row(3, '2017-05-01 07:00:00', { valid: 11, bannerUrl: 'https://x/img/CCC' }),
  ], ids.map((id) => stage(id))), have(ids));
  assert.deepStrictEqual(r.rows.multi.map((x) => x.multiId), [1, 2]);
  assert.deepStrictEqual(r.rows.multi[0].stageStartId, ids);
  assert.deepStrictEqual(r.rows.multi[0].weight, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepStrictEqual(r.rows.multi[1].stageStartId, ids.slice(0, 5).concat([0, 0, 0, 0, 0]));
  assert.deepStrictEqual(r.report.served, ids);
  assert.deepStrictEqual(r.events.map((e) => [e.eventKey, e.from, e.rows[0].coinId]), [['AAA', '2017-03-20', 0], ['BBB', '2017-04-24', 0]]);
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

// game_data/multi_poi.json is in the stage_poi.json format (import_multi_stages.py): enemies [{uid, enemyId, reward, map}]
const en = (enemyId, reward = 1) => ({ uid: 1, enemyId, reward, map: 0 });
run('stage_needs_enemies', () => {
  const poi = { 100: { enemies: [en(1), en(2)], chests: [] }, 101: { enemies: [en(1)], chests: [] } };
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

run('poi_key_unknown', () => {
  // once the map import ran (poi given), a map key it did not import (rooms not served, a part absent...) is not playable
  const poi = { 100: { enemies: [en(1)], chests: [] } };
  const m = row(1, '2018-03-05 10:00:00', { stageEndId: pad([101]) });
  const r = build(src([m], [stage(100), stage(101)]), have([100, 101], [1], poi));
  assert.deepStrictEqual(r.report.served, [100]);
  assert.deepStrictEqual(r.report.leftOut, [[101, 'map not imported']]);
  // without the import (poi null) the map file is enough
  const r2 = build(src([m], [stage(100), stage(101)]), have([100, 101], [1], null));
  assert.deepStrictEqual(r2.report.served, [100, 101]);
});

run('reward_rows_from_donor', () => {
  const poi = {
    100: { enemies: [en(1, 63100)], chests: [{ uid: 9, reward: 800001, kind: 1, map: 0 }] },
    101: { enemies: [en(1, 63000)], chests: [] },             // row in no table
    102: { enemies: [en(1, 63431)], chests: [] },             // donor row naming a medal we do not serve
    103: { enemies: [en(1, 1)], chests: [{ uid: 9, reward: 80, kind: 1, map: 0 }] }, // master rows only
  };
  const donor = new Map([
    [63100, { rewardId: 63100, validReward: 2, display: [2, 2, 7, 7], type: [32, 3, 99, 99], id: [0, 22525, 5, 5], assignSkillType: [1, 1, 9, 9],
      assignSkillId: [0, 0, 9, 9], assignSkillLv: [1, 1, 9, 9], num: [10, 1, 9, 9], odds: [10000, 2500, 0, 0] }],
    [800001, { rewardId: 800001, validReward: 1, display: [1], type: [32], id: [0], assignSkillType: [1], assignSkillId: [0], assignSkillLv: [1], num: [10], odds: [10000] }],
    [63431, { rewardId: 63431, validReward: 2, display: [2, 2], type: [32, 3], id: [0, 21494], assignSkillType: [1, 1], assignSkillId: [0, 0], assignSkillLv: [1, 1], num: [50, 1], odds: [10000, 800] }],
    [80, { rewardId: 80, validReward: 1, type: [8], id: [0], num: [1], odds: [1], display: [1], assignSkillType: [0], assignSkillId: [0], assignSkillLv: [0] }],
  ]);
  const m = row(1, '2018-03-05 10:00:00', { stageEndId: pad([103]) });
  const r = build(src([m], [100, 101, 102, 103].map((i) => stage(i))), have([100, 101, 102, 103], [1], poi,
    { rewardIds: new Set([1, 80]), donorRewards: donor, medalIds: new Set([22525]) }));
  assert.deepStrictEqual(r.report.served, [100, 103]);
  assert.deepStrictEqual(r.report.leftOut, [[101, 'reward rows missing: 63000'], [102, 'reward 63431: medal 21494 not served']]);
  // donor rows only for the served stages' ids the master lacks, arrays cut to validReward (the donor tails are junk)
  assert.deepStrictEqual(r.rewardRows.map((x) => x.rewardId), [63100, 800001]);
  assert.deepStrictEqual(r.rewardRows[0].type, [32, 3]);
  assert.deepStrictEqual(r.rewardRows[0].num, [10, 1]);
});

run('reward_medals_mapped_by_name', () => {
  // the donor rows name WW medal ids; ours differ (Roboloid ids): mapped by name and rarity as make-events.js does
  const { medalMapOf } = require('./make-multi');
  const map = medalMapOf(
    [{ medalId: 22525, name: 'Hayner B', rare: 5 }, { medalId: 21494, name: 'Winnie the Pooh B', rare: 4 }, { medalId: 777, name: 'Nobody', rare: 3 }],
    [{ medalId: 301047, imageId: 301047, name: 'Hayner B', rare: 5 }, { medalId: 301048, imageId: 301048, name: 'Hayner B', rare: 6 },
      { medalId: 301073, imageId: 301073, name: 'Winnie the Pooh B', rare: 4 }, { medalId: 1301073, imageId: 301073, name: 'Winnie the Pooh B', rare: 4, groupId: 301073 }]);
  assert.deepStrictEqual([...map.entries()].sort((a, b) => a[0] - b[0]), [[21494, 301073], [22525, 301047]]);
  const poi = { 100: { enemies: [en(1, 63100)], chests: [] }, 101: { enemies: [en(1, 63200)], chests: [] } };
  const donor = new Map([
    [63100, { rewardId: 63100, validReward: 2, display: [2, 2], type: [32, 3], id: [0, 22525], assignSkillType: [1, 1], assignSkillId: [0, 0], assignSkillLv: [1, 1], num: [10, 1], odds: [10000, 2500] }],
    [63200, { rewardId: 63200, validReward: 1, display: [2], type: [3], id: [777], assignSkillType: [1], assignSkillId: [0], assignSkillLv: [1], num: [1], odds: [100] }],
  ]);
  const m = row(1, '2018-03-05 10:00:00', { stageEndId: pad([101]) });
  const r = build(src([m], [stage(100), stage(101)]), have([100, 101], [1], poi, { rewardIds: new Set([1]), donorRewards: donor, medalOf: (id) => map.get(id) ?? null }));
  assert.deepStrictEqual(r.report.served, [100]);
  assert.deepStrictEqual(r.report.leftOut, [[101, 'reward 63200: medal 777 not served']]);
  assert.deepStrictEqual(r.rewardRows[0].id, [0, 301047]);
});

run('banner_url_is_our_card', () => {
  const r = build(src([row(1, '2018-03-05 10:00:00', { bannerUrl: 'https://gdl.example/img/98XAN9p8u ' })], [stage(100)]), have([100]));
  // the original host is never served: the panel banner is our card of the event (/web/multi/img, trimmed key)
  assert.ok(/^\/web\/multi\/img\/v\d+\/98XAN9p8u\.png$/.test(r.rows.multi[0].bannerUrl), r.rows.multi[0].bannerUrl);
  assert.strictEqual(r.events[0].eventKey, '98XAN9p8u ');
});

// user decision A 06-12-2026: the five ReLux stand-in stageBinIds (another stage's map) are ignored: the stage keeps its own key
// (multiStageId), which has no original map, so it is «no map» even though the stand-in map is served for its own stage
run('standin_stage_bin_left_out', () => {
  assert.deepStrictEqual([...STANDIN_BIN.keys()], [31008100, 31008200, 31008901, 31008902, 31009900]);
  assert.strictEqual(mapKeyOf({ multiStageId: 31008100, stageBinId: 31008600 }), 31008100);
  assert.strictEqual(mapKeyOf({ multiStageId: 31013800, stageBinId: 31009701 }), 31009701); // an original stageBinId stays
  assert.strictEqual(mapKeyOf({ multiStageId: 31008600, stageBinId: 0 }), 31008600);
  const ids = [31008100, 31008600, 31009900, 31013800];
  const m = row(1, '2019-06-03 10:00:00', { valid: 4, stageStartId: pad(ids), stageEndId: pad(ids), weight: pad([1, 1, 1, 1]) });
  const r = build(src([m], [stage(31008100, { stageBinId: 31008600 }), stage(31008600), stage(31009900, { stageBinId: 31004052 }),
    stage(31013800, { stageBinId: 31009701 })]), have([31008600, 31004052, 31009701]));
  assert.deepStrictEqual(r.report.served, [31008600, 31013800]);
  assert.deepStrictEqual(r.report.leftOut, [[31008100, 'no map'], [31009900, 'no map']]);
});

// the map keys are the JP folder (KHUX_MULTI_MAPS) plus the WW 2018 folder (KHUX_MULTI_WW): a key only WW holds is served, the
// stand-in stage stays out; counts in game_data/multi_report.json (the Notice reads them)
run('patch_counts_jp_plus_ww', () => {
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'mm-'));
  const env = { ...process.env };
  try {
    const dir = (n) => { const d = path.join(t, n); fs.mkdirSync(d, { recursive: true }); return d; };
    const S = dir('src'), JP = dir('jp'), WW = dir('ww'), M = dir('master'), G = dir('game');
    const ids = [100, 101, 102, 31008100];
    const w = (d, n, v) => fs.writeFileSync(path.join(d, n), JSON.stringify(v));
    w(S, 'multi.json', [row(1, '2018-03-05 10:00:00', { valid: 2, stageStartId: pad([100, 31008100]), stageEndId: pad([102, 31008100]), weight: pad([1, 1]) })]);
    w(S, 'multiStage.json', [stage(100), stage(101), stage(102), stage(31008100, { stageBinId: 31008600 })]);
    w(S, 'multiTimemission.json', []);
    w(S, 'multiTalk.json', []);
    for (const f of ['mp_stg00000100.bin', 'mp_stg31008600.bin']) fs.writeFileSync(path.join(JP, f), 'x');
    for (const f of ['mp_stg00000101.bin', 'mp_stg00000101.mwp', 'PROVENANCE.json']) fs.writeFileSync(path.join(WW, f), 'x');
    Object.assign(process.env, { KHUX_MULTI_SRC: S, KHUX_MULTI_MAPS: JP, KHUX_MULTI_WW: WW, KHUX_MULTI_WIKI: path.join(t, 'none.txt') });
    const log = console.log, warn = console.warn;
    console.log = console.warn = () => {};
    try { patch(M, G); } finally { console.log = log; console.warn = warn; }
    const rep = JSON.parse(fs.readFileSync(path.join(G, 'multi_report.json'), 'utf8'));
    assert.deepStrictEqual(rep.served, [100, 101]);
    assert.deepStrictEqual(rep.leftOut, [[102, 'no map'], [31008100, 'no map']]);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(M, 'multiStage.json'), 'utf8')).map((x) => x.multiStageId), [100, 101]);
  } finally {
    for (const k of ['KHUX_MULTI_SRC', 'KHUX_MULTI_MAPS', 'KHUX_MULTI_WW', 'KHUX_MULTI_WIKI']) { if (k in env) process.env[k] = env[k]; else delete process.env[k]; }
    fs.rmSync(t, { recursive: true, force: true });
  }
});

run('names_from_wiki', () => {
  const text = [
    '|[[File:Union Cross - Get Moogle Avatar Parts! banner KHUX.png|300px]]||03/05/18 - 03/11/18||[[Moogle Doll]]||',
    '|[[File:Union Cross 4 banner KHUX.png|300px]]||rowspan="2"|03/12/18 - 03/18/18||x||',
    '|[[File:Union Cross - Vs Organization XIII\'s Larxene banner KHUX.png|300px]]||04/0218||[[Special Board]]||',
    '|[[File:Union Cross - Defeat Flame Core! banner KHUX.png|300px]]||05/07/18||[[Completion Rewards]]||',
  ].join('\n');
  const w = wikiPeriods(text);
  assert.deepStrictEqual(w.map((p) => [p.name, p.from, p.to]), [
    ['Get Moogle Avatar Parts!', '2018-03-05', '2018-03-11'],
    ['Union Cross 4', '2018-03-12', '2018-03-18'],
    ["Vs Organization XIII's Larxene", '2018-04-02', '2018-04-08'],   // one date: a week
    ['Defeat Flame Core!', '2018-05-07', '2018-05-13'],
  ]);
  const r = build(src([
    row(1, '2018-03-05 08:00:00'),                                   // 00:00 PT on 03-05
    row(2, '2018-03-13 10:00:00', { bannerUrl: 'https://x/img/BBB' }),
    row(3, '2018-06-04 10:00:00', { bannerUrl: 'https://x/img/CCC' }), // no wiki period
    row(4, '2018-05-07 07:00:00', { bannerUrl: 'https://x/img/DDD' }), // 07:00 UTC = midnight PDT: the Monday of the period
    // no period holds its start (the launch row 2017-03-20 vs «Union Cross β Ver» 04-06): the first period starting inside the row
    // (its own coin: with AAA's it would be one event, mergeBanners)
    row(5, '2018-02-20 07:00:00', { bannerUrl: 'https://x/img/EEE', endTime: '2018-03-12 06:59:59', coinId: 6 }),
  ], [stage(100)]), have([100], [], null, { wiki: w }));
  const byKey = Object.fromEntries(r.events.map((e) => [e.eventKey, e.name]));
  assert.deepStrictEqual(byKey, { AAA: 'Get Moogle Avatar Parts!', BBB: 'Union Cross 4', CCC: undefined, DDD: 'Defeat Flame Core!', EEE: 'Get Moogle Avatar Parts!' });
});

// user 07-12: the name is the wiki period that overlaps the event's rows the most, not the one holding its first start day
// («Get Final Fantasy Booster» wiki 02-23, rows from 02-22 17:00 PT, was named after the period still open that day); a row
// ending 07:59:59 UTC (23:59 PST) stays on its Pacific day («Union Cross 17» 12-29..12-31 inside «Vs ... Xigbar» 12-28..01-03)
run('names_by_largest_overlap', () => {
  const w = [{ name: 'Heart-Shaped Sunglasses', from: '2018-02-12', to: '2018-02-22' }, { name: 'Get Final Fantasy Booster', from: '2018-02-23', to: '2018-03-08' },
    { name: "Vs Organization XIII's Xigbar", from: '2020-12-28', to: '2021-01-03' }, { name: 'Union Cross 17', from: '2020-12-29', to: '2020-12-31' }];
  const r = build(src([
    row(1, '2018-02-23 01:00:00', { bannerUrl: 'https://x/img/FFB', endTime: '2018-03-09 00:59:59' }),
    row(2, '2020-12-29 08:00:00', { bannerUrl: 'https://x/img/U17', endTime: '2021-01-01 07:59:59' }),
  ], [stage(100)]), have([100], [], null, { wiki: w }));
  const byKey = Object.fromEntries(r.events.map((e) => [e.eventKey, e.name]));
  assert.deepStrictEqual(byKey, { FFB: 'Get Final Fantasy Booster', U17: 'Union Cross 17' });
});

// user 07-12: one event per original event, not per banner. A normal banner and its Expert banner (Bonus Time half hours, stages
// ending in 50..99) with the same name and coin, interleaved in time, are one event keyed by the normal banner; daily banners that
// follow each other merge too; the same name with another coin, or far apart, stays apart; an unnamed event never merges
run('banners_merge_into_events', () => {
  const w = [{ name: 'Donut Cap', from: '2018-03-05', to: '2018-03-25' }, { name: 'Daily Medals', from: '2017-07-24', to: '2017-08-06' },
    { name: 'Two Runs', from: '2018-02-12', to: '2018-03-11' }];
  const st = [stage(31002200), stage(31002250), stage(21000001), stage(21000006), stage(41000000), stage(41000100)];
  const R = (id, start, end, banner, s, coin = 7) => row(id, start, { bannerUrl: `https://x/img/${banner}`, endTime: end, coinId: coin,
    stageStartId: pad([s]), stageEndId: pad([s]) });
  const r = build(src([
    R(1, '2018-03-09 01:00:00', '2018-03-09 02:59:59', 'NORM', 31002200, 0),   // first row of a run: coin 0
    R(2, '2018-03-09 03:00:00', '2018-03-09 03:29:59', 'EXP', 31002250),       // Expert half hour
    R(3, '2018-03-09 03:30:00', '2018-03-09 06:59:59', 'NORM', 31002200),
    R(4, '2017-07-24 07:00:00', '2017-07-25 01:59:59', 'DAY1', 21000001, 9),
    R(5, '2017-07-25 07:00:00', '2017-07-26 01:59:59', 'DAY2', 21000006, 9),
    R(6, '2018-02-12 08:00:00', '2018-02-12 11:59:59', 'RUN1', 41000000, 11),
    R(7, '2018-03-05 08:00:00', '2018-03-05 11:59:59', 'RUN2', 41000100, 12),  // same name, another coin, 3 weeks later
    R(8, '2016-01-01 00:00:00', '2016-01-01 01:00:00', 'NONAME', 41000000, 13),
  ], st), have(st.map((s) => s.multiStageId), [], null, { wiki: w }));
  const by = Object.fromEntries(r.events.map((e) => [e.eventKey, e]));
  assert.ok(by.NORM && !by.EXP, 'normal + Expert: one event keyed by the normal banner');
  assert.deepStrictEqual(by.NORM.banners, ['NORM', 'EXP']);
  assert.deepStrictEqual(by.NORM.expert, ['EXP']);
  assert.deepStrictEqual(by.NORM.rows.map((x) => x.multiId), [1, 2, 3], 'every row, by start');
  assert.ok(by.DAY1 && !by.DAY2 && by.DAY1.banners.join() === 'DAY1,DAY2', 'daily banners');
  assert.ok(by.RUN1 && by.RUN2 && !by.RUN1.banners && !by.RUN2.banners, 'another coin and weeks apart: two events');
  assert.ok(!r.events.some((e) => e.eventKey === 'NONAME' && e.banners), 'unnamed: alone');
});

console.log(failed ? `test-make-multi: ${failed} FAILED` : 'test-make-multi: OK');
process.exit(failed ? 1 : 0);
