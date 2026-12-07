// Union Cross schedule (I-056): shownRow / pickStage of server/multi-schedule.js.
//   node server/test-multi-schedule.js
'use strict';
const assert = require('assert');
const { shownRow, pickStage } = require('./multi-schedule');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const row = (id, start, end, extra) => Object.assign({ multiId: id, start, end, stageStartId: [1], stageEndId: [3], weight: [10000], useAp: 0, coinId: 0 }, extra || {});
const ev = (key, rows) => ({ eventKey: key, banner: key, rows, from: rows[0].start.slice(0, 10), to: rows[rows.length - 1].end.slice(0, 10) });

// 2017-07-24 is a Monday
const A = row(1, '2017-07-24 07:00:00', '2017-07-25 01:59:59');
const B = row(2, '2017-07-25 02:00:00', '2017-07-25 02:29:59');
const E1 = ev('e1', [A, B]);
const C = row(3, '2017-07-31 12:00:00', '2017-07-31 12:59:59');
const D = row(4, '2017-08-01 20:00:00', '2017-08-01 20:59:59');
const E2 = ev('e2', [C, D]);
const events = [E1, E2];

run('story_week_window', () => {
  // day 07-25: A (07-24 07:00 -> 07-25 01:59), B 02:00-02:29, A again from 07:00
  const A2 = row(11, '2017-07-25 07:00:00', '2017-07-26 01:59:59');
  const evs = [ev('w', [A, B, A2])];
  assert.strictEqual(shownRow(evs, { storyDay: '2017-07-25', minuteOfDay: 120, keptKey: null }).row.multiId, 2);
  assert.strictEqual(shownRow(evs, { storyDay: '2017-07-25', minuteOfDay: 600, keptKey: null }).row.multiId, 11);
  assert.strictEqual(shownRow(evs, { storyDay: '2017-07-25', minuteOfDay: 60, keptKey: null }).row.multiId, 1);
});

run('gap_nearest', () => {
  // 2017-07-25 minute 180 (03:00): after B ended 02:29:59 -> B is nearest
  const r = shownRow(events, { storyDay: '2017-07-25', minuteOfDay: 180, keptKey: null });
  assert.strictEqual(r.row.multiId, 2);
  assert.strictEqual(r.event.eventKey, 'e1');
  // 2017-07-31 minute 0: C starts 12:00 the same day -> C (nearest in the week, not A/B)
  assert.strictEqual(shownRow(events, { storyDay: '2017-07-31', minuteOfDay: 0, keptKey: null }).row.multiId, 3);
});

run('before_first', () => {
  const r = shownRow(events, { storyDay: '2016-05-02', minuteOfDay: 500, keptKey: null });
  assert.strictEqual(r.event.eventKey, 'e1');
  assert.strictEqual(r.row.multiId, 1);
});

run('after_last', () => {
  const r = shownRow(events, { storyDay: '2019-01-01', minuteOfDay: 500, keptKey: null });
  assert.strictEqual(r.event.eventKey, 'e2');
  assert.strictEqual(r.row.multiId, 4);
});

run('between_events_nearest_time', () => {
  const r = shownRow(events, { storyDay: '2017-08-15', minuteOfDay: 0, keptKey: null });
  assert.strictEqual(r.row.multiId, 4); // 08-01 is the nearest (after-last as well)
  const e3 = ev('e3', [row(9, '2017-09-20 10:00:00', '2017-09-20 10:59:59')]);
  const r2 = shownRow([E1, E2, e3], { storyDay: '2017-09-05', minuteOfDay: 0, keptKey: null });
  assert.strictEqual(r2.row.multiId, 9); // 09-20 is 15 days away, 08-01 is 35
});

run('kept_wins', () => {
  const r = shownRow(events, { storyDay: '2017-07-25', minuteOfDay: 125, keptKey: 'e2' });
  assert.strictEqual(r.event.eventKey, 'e2');
  // minute 12:30 -> C (12:00-12:59) by time of day
  assert.strictEqual(shownRow(events, { storyDay: '2017-07-25', minuteOfDay: 750, keptKey: 'e2' }).row.multiId, 3);
  // minute 20:30 -> D
  assert.strictEqual(shownRow(events, { storyDay: '2017-07-25', minuteOfDay: 1230, keptKey: 'e2' }).row.multiId, 4);
  // minute 01:00: no window contains it; nearest by time of day is C (12:00) 660 away vs D (20:59) 240 away circular -> D
  assert.strictEqual(shownRow(events, { storyDay: '2017-07-25', minuteOfDay: 60, keptKey: 'e2' }).row.multiId, 4);
});

run('kept_unplayable', () => {
  const r = shownRow(events, { storyDay: '2017-07-25', minuteOfDay: 120, keptKey: 'nope' });
  assert.strictEqual(r.row.multiId, 2);
  assert.ok(r.event && r.row);
});

run('never_null', () => {
  for (const day of ['2010-01-01', '2017-07-26', '2017-08-20', '2040-01-01']) {
    for (const m of [0, 300, 1439]) {
      const r = shownRow(events, { storyDay: day, minuteOfDay: m, keptKey: null });
      assert.ok(r && r.event && r.row, `${day} ${m}`);
    }
  }
});

run('pick_weighted', () => {
  const r = row(5, 'x', 'y', { stageStartId: [10, 20], stageEndId: [12, 22], weight: [10000, 0] });
  const served = [10, 11, 12, 20, 21, 22];
  for (const v of [0, 0.5, 0.99]) {
    const id = pickStage(r, () => v, served);
    assert.ok([10, 11, 12].includes(id), `rnd ${v} -> ${id}`);
  }
  const r2 = row(6, 'x', 'y', { stageStartId: [10, 20], stageEndId: [12, 22], weight: [5000, 5000] });
  const id = pickStage(r2, () => 0.99, served);
  assert.ok([20, 21, 22].includes(id), `got ${id}`);
  assert.ok([10, 11, 12].includes(pickStage(r2, () => 0, served)));
});

run('pick_only_served_ids', () => {
  const r = row(7, 'x', 'y', { stageStartId: [10], stageEndId: [20], weight: [10000] });
  for (let i = 0; i < 20; i++) assert.ok([12, 15].includes(pickStage(r, () => i / 20, [12, 15, 99])));
});

// user 07-12: a kept merged event replays its original calendar on the Story day (same weekday and minute): the Expert banner in
// its Bonus Time half hour, each daily banner on its own day; a merged-away banner key still finds the event
run('kept_merged_event_by_calendar', () => {
  const N1 = row(11, '2018-03-05 01:00:00', '2018-03-05 02:59:59', { stageStartId: [200], stageEndId: [200] });   // Monday
  const X1 = row(12, '2018-03-05 03:00:00', '2018-03-05 03:29:59', { stageStartId: [250], stageEndId: [250] });   // Expert half hour
  const N2 = row(13, '2018-03-05 03:30:00', '2018-03-06 02:59:59', { stageStartId: [200], stageEndId: [200] });
  const D2 = row(14, '2018-03-06 07:00:00', '2018-03-07 01:59:59', { stageStartId: [300], stageEndId: [300] });   // Tuesday: day 2 banner
  const M = Object.assign(ev('NORM', [N1, X1, N2, D2]), { banners: ['NORM', 'EXP', 'DAY2'] });
  const at = (day, hh, mm, key = 'NORM') => shownRow([M], { storyDay: day, minuteOfDay: hh * 60 + mm, keptKey: key }).row.multiId;
  assert.strictEqual(at('2021-09-06', 3, 10), 12, 'a Monday 03:10: the Expert row');
  assert.strictEqual(at('2021-09-06', 4, 0), 13, 'a Monday 04:00: the normal row');
  assert.strictEqual(at('2021-09-07', 8, 0), 14, 'a Tuesday 08:00: the day-2 banner');
  assert.strictEqual(at('2021-09-06', 3, 10, 'EXP'), 12, 'the merged-away key keeps the event');
  // a minute the calendar never had (Sunday): the time-of-day match, still a row of the event
  assert.ok([11, 12, 13, 14].includes(at('2021-09-12', 5, 0)));
});

// user 07-12: one banner of the kept event kept on its own: always that banner, whatever the weekday and hour (also a banner the
// replayed week never reaches); an unknown banner or none -> the calendar replay
run('kept_banner_always_shown', () => {
  const r1 = row(51, '2017-07-24 07:00:00', '2017-07-25 06:59:59', { banner: 'mon' });
  const r2 = row(52, '2017-07-26 07:00:00', '2017-07-27 06:59:59', { banner: 'wed' });
  const r3 = row(53, '2017-08-02 07:00:00', '2017-08-03 06:59:59', { banner: 'wk2' }); // second week only
  const M = { eventKey: 'mon', banners: ['mon', 'wed', 'wk2'], rows: [r1, r2, r3], from: '2017-07-24', to: '2017-08-03' };
  const at = (day, minute, keptBanner) => shownRow([M], { storyDay: day, minuteOfDay: minute, keptKey: 'mon', keptBanner }).row.multiId;
  assert.strictEqual(at('2026-12-07', 600, 'wed'), 52, 'a Monday shows the kept Wednesday banner');
  assert.strictEqual(at('2026-12-09', 600, 'wk2'), 53, 'the second-week banner, reachable when kept on its own');
  assert.strictEqual(at('2026-12-07', 600, null), 51, 'the whole event: the calendar replay (Monday)');
  assert.strictEqual(at('2026-12-09', 600, 'nope'), 52, 'an unknown banner: the replay (Wednesday)');
});

if (failed) { console.log(`test-multi-schedule: ${failed} FAILED`); process.exit(1); }
console.log('test-multi-schedule: OK');
