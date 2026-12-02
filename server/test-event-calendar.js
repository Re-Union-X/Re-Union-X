// Event calendar (Events Part 1, Task 4): which event quests of events.json are listed in the player's Shop week.
// Synthetic fixtures only. Real dates: 2026-11-04 is a Wednesday, 20:00 UTC = 12:00 PST.
//   node server/test-event-calendar.js
'use strict';
const assert = require('assert');
const cal = require('./event-calendar');

const WED = Date.parse('2026-11-04T20:00:00Z'), THU = Date.parse('2026-11-05T20:00:00Z'), TUE = Date.parse('2026-11-03T20:00:00Z');
const quest = (stageId, extra = {}) => ({ stageId, ap: 5, served: true, status: 'served', ...extra });
const entry = (censusId, start, end, extra = {}) => ({ censusId, evStageId: 20000 + Number(censusId.slice(2)), start, end, stageIds: [4000000 + Number(censusId.slice(2))],
  available: true, quests: [quest(4000000 + Number(censusId.slice(2)))], ...extra });
const ids = (list) => list.map((e) => e.censusId);
const week = (shopFrom, shopTo) => ({ shopFrom, shopTo });

const tests = {
  // an event of three weeks is listed in each of them (spec: «An event that ran three weeks stays three real weeks»), not only in
  // the week of largest overlap as the weekly raids
  week_overlap() {
    const idx = { entries: [entry('E-1', '2019-04-01', '2019-04-21'), entry('E-2', '2019-04-08', '2019-04-14')] };
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-01', '2019-04-07'), WED)), ['E-1']);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-08', '2019-04-14'), WED)), ['E-1', 'E-2']);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-15', '2019-04-21'), WED)), ['E-1']);
    // a Thursday-to-Wednesday Shop week touching the first and last days
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-03-28', '2019-04-03'), WED)), ['E-1']);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-18', '2019-04-24'), WED)), ['E-1']);
    // no real clock: a plain event is listed all the same
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-08', '2019-04-14'))), ['E-1', 'E-2']);
  },
  // Task B (user ruling 02-12-2026): an entry marked alwaysListed (make-events.js from event_config.json: the Tutorial Quests and the
  // Training Stage) is listed in every Shop week, before its start and after its end (the end of service), each built row of it;
  // still nothing without a Shop week, and never a row with no served quest
  always_listed_any_week() {
    const tut = entry('E-5', '2017-04-06', '2021-06-29', { alwaysListed: true,
      rows: [{ evStageId: 20005, start: '2017-04-06', end: '2021-06-29', available: true, stageIds: [4000005] }, { evStageId: 20015, start: '2018-01-01', end: '2018-01-07', available: false, stageIds: [] }] });
    const idx = { entries: [entry('E-1', '2016-05-01', '2016-05-07'), tut] };
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2016-05-01', '2016-05-07'), WED)), ['E-1', 'E-5'], 'before its start');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2016-07-01', '2016-07-07'), WED)), ['E-5']);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2022-01-01', '2022-01-07'), WED)), ['E-5'], 'after its end');
    assert.deepStrictEqual(cal.currentCards(idx, week('2016-07-01', '2016-07-07'), WED).map((c) => c.row.evStageId), [20005], 'its built row only');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week(null, null), WED)), [], 'no Shop week: none');
    const off = { entries: [{ ...tut, alwaysListed: false }] };
    assert.deepStrictEqual(ids(cal.currentEntries(off, week('2016-07-01', '2016-07-07'), WED)), [], 'without the mark: its dates');
    const unbuilt = { entries: [{ ...tut, available: false, stageIds: [] }] };
    assert.deepStrictEqual(ids(cal.currentEntries(unbuilt, week('2016-07-01', '2016-07-07'), WED)), []);
  },
  // nothing outside its dates; no evStage row (no served quest) is never listed; no Shop week (before the Story has one): none
  none_outside() {
    const idx = { entries: [entry('E-1', '2019-04-01', '2019-04-07'), { ...entry('E-3', '2019-04-01', '2019-04-07'), evStageId: undefined, stageIds: [], available: false, quests: [] }] };
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-03-25', '2019-03-31'), WED)), []);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-08', '2019-04-14'), WED)), []);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-04-01', '2019-04-07'), WED)), ['E-1']);
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week(null, null), WED)), []);
    assert.deepStrictEqual(ids(cal.currentEntries({}, week('2019-04-01', '2019-04-07'), WED)), []);
  },
  // a short-window event (entry.days, make-events.js) is open its whole original day: the real weekday (Pacific) of that day inside
  // the Shop week, all day long, and closed the day after (and the day before); without a real clock it is never listed
  whole_day() {
    const short = entry('E-4', '2019-04-03', '2019-04-03', { days: ['2019-04-03'] }); // a Wednesday
    const idx = { entries: [short] };
    const w = week('2019-04-01', '2019-04-07');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, w, WED)), ['E-4'], 'its day, at noon');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, w, Date.parse('2026-11-04T08:00:00Z'))), ['E-4'], 'its day, 00:00 PST');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, w, Date.parse('2026-11-05T07:59:00Z'))), ['E-4'], 'its day, 23:59 PST');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, w, THU)), [], 'the day after');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, w, TUE)), [], 'the day before');
    assert.deepStrictEqual(ids(cal.currentEntries(idx, w)), [], 'no real clock');
    // a Thursday-to-Wednesday Shop week: Wednesday is its last day, still 2019-04-03
    assert.deepStrictEqual(ids(cal.currentEntries(idx, week('2019-03-28', '2019-04-03'), WED)), ['E-4']);
    // per quest: a quest with days of its own opens only on them, the others of the entry on every day of the entry
    const two = entry('E-5', '2019-04-03', '2019-04-04', { days: ['2019-04-03', '2019-04-04'],
      quests: [quest(4000051, { days: ['2019-04-03'] }), quest(4000052, { days: ['2019-04-04'] }), quest(4000053, { served: false, status: 'not served yet' })] });
    assert.deepStrictEqual(cal.openQuests(two, w, WED).map((q) => q.stageId), [4000051]);
    assert.deepStrictEqual(cal.openQuests(two, w, THU).map((q) => q.stageId), [4000052]);
    assert.deepStrictEqual(cal.openQuests(two, w, TUE).map((q) => q.stageId), []);
  },
  // the short events as make-events.js writes them (Part 4 Task 7, dry index of 10-11): a Surprise event of one row whose census
  // end is the next day (EV-1055 «Surprise Event! (3/5)», 2020-03-05 a Thursday, end 2020-03-06), and Time Missions with one row
  // per original day (EV-1075, 18 quests on every day row): each row is open its whole day only, never on the census end day
  short_rows_generated_shape() {
    const THU0 = Date.parse('2026-11-05T08:00:00Z'), THU2359 = Date.parse('2026-11-06T07:59:00Z'), FRI = Date.parse('2026-11-06T20:00:00Z');
    const surprise = entry('E-1055', '2020-03-05', '2020-03-06', { evStageId: 20556, stageIds: [4003131], days: ['2020-03-05'], labels: ['wholeDay'],
      quests: [quest(4003131)], rows: [{ evStageId: 20556, start: '2020-03-05', end: '2020-03-06', days: ['2020-03-05'], stageIds: [4003131], available: true }] });
    const w = week('2020-03-05', '2020-03-11');
    const cards = (idx, now) => cal.currentCards(idx, w, now).map((c) => c.row.evStageId);
    assert.deepStrictEqual(cards({ entries: [surprise] }, WED), [], 'Wednesday is 2020-03-11: closed');
    assert.deepStrictEqual(cards({ entries: [surprise] }, THU0), [20556], 'its day, 00:00 PST');
    assert.deepStrictEqual(cards({ entries: [surprise] }, THU), [20556], 'its day, noon');
    assert.deepStrictEqual(cards({ entries: [surprise] }, THU2359), [20556], 'its day, 23:59 PST');
    assert.deepStrictEqual(cards({ entries: [surprise] }, FRI), [], 'the day after (2020-03-06, the census end): closed');
    assert.deepStrictEqual(cards({ entries: [surprise] }, TUE), [], 'another day of the week');
    // a week that does not hold 2020-03-05 but overlaps the census end: never listed
    assert.deepStrictEqual(cal.currentCards({ entries: [surprise] }, week('2020-03-06', '2020-03-12'), FRI), []);
    const ids18 = Array.from({ length: 18 }, (_, i) => 4003134 + i);
    const tm = entry('E-1075', '2020-03-26', '2020-04-07', { evStageId: 20559, stageIds: ids18, labels: ['wholeDay'],
      days: ['2020-03-26', '2020-03-27', '2020-03-28'], quests: ids18.map((id) => quest(id)),
      rows: [['2020-03-26', 20559], ['2020-03-27', 20632], ['2020-03-28', 20656]].map(([d, id]) => ({ evStageId: id, start: d, end: d, days: [d], stageIds: ids18, available: true })) });
    const tw = week('2020-03-26', '2020-04-01'); // Thursday 2020-03-26
    const tcards = (now) => cal.currentCards({ entries: [tm] }, tw, now).map((c) => [c.row.evStageId, c.quests.length]);
    assert.deepStrictEqual(tcards(THU), [[20559, 18]], 'Thursday: the 3/26 row with its 18 quests');
    assert.deepStrictEqual(tcards(FRI), [[20632, 18]], 'Friday: the 3/27 row only');
    assert.deepStrictEqual(tcards(TUE), [], 'Tuesday (2020-03-31): no row built for that day in this fixture');
  },
  // a daily event (one quest per day, 24 h windows, no `days`): listed with every served quest for its whole period (ruling 06-11)
  daily_whole_period() {
    const daily = entry('E-6', '2019-04-01', '2019-04-07', { quests: [1, 2, 3].map((n) => quest(4000060 + n, { window: [`2019-04-0${n} 07:00:00`, `2019-04-0${n + 1} 06:59:59`] })) });
    assert.deepStrictEqual(cal.openQuests(daily, week('2019-04-01', '2019-04-07'), TUE).map((q) => q.stageId), [4000061, 4000062, 4000063]);
  },
  // one card per original evStage row (Part 2 Task 5): each built row of an entry with its own dates, days and quests
  rows_own_cards() {
    const qs = [quest(4000071), quest(4000072), quest(4000073, { days: ['2019-04-10'] }), quest(4000074, { served: false })];
    const e = entry('E-7', '2019-04-01', '2019-04-14', { stageIds: [4000071, 4000072, 4000073], quests: qs, rows: [
      { evStageId: 20071, start: '2019-04-01', end: '2019-04-14', stageIds: [4000071], available: true },
      { evStageId: 20072, start: '2019-04-08', end: '2019-04-14', stageIds: [4000072], available: true },
      { evStageId: 20073, start: '2019-04-10', end: '2019-04-10', days: ['2019-04-10'], stageIds: [4000073], available: true },
      { evStageId: 20074, start: '2019-04-01', end: '2019-04-07', stageIds: [], available: false }] });
    const cards = (w, now) => cal.currentCards({ entries: [e] }, w, now).map((c) => [c.row.evStageId, c.quests.map((q) => q.stageId)]);
    assert.deepStrictEqual(cards(week('2019-04-01', '2019-04-07'), WED), [[20071, [4000071]]], 'first week: the long row only');
    assert.deepStrictEqual(cards(week('2019-04-08', '2019-04-14'), WED), [[20071, [4000071]], [20072, [4000072]], [20073, [4000073]]], 'its day (a Wednesday)');
    assert.deepStrictEqual(cards(week('2019-04-08', '2019-04-14'), THU), [[20071, [4000071]], [20072, [4000072]]], 'not on another day');
    assert.deepStrictEqual(ids(cal.currentEntries({ entries: [e] }, week('2019-04-01', '2019-04-07'), WED)), ['E-7']);
    // an entry without rows (an index before Task 5): one card, the entry itself
    assert.deepStrictEqual(cal.currentCards({ entries: [entry('E-1', '2019-04-01', '2019-04-07')] }, week('2019-04-01', '2019-04-07'), WED).map((c) => c.row.evStageId), [20001]);
  },
  // I-344 Part B Task B5 (ruling R2 (a)): day rows that list their stages cumulatively (EV-0728) give one card per Shop week, the
  // latest row overlapping it (its quests include the earlier rows'); without cumulativeRows every row is a card, as before
  cumulative_one_card_per_week() {
    const qs = [1, 2, 3, 4, 5, 6].map((n) => quest(4000080 + n));
    const rows = [{ evStageId: 20081, start: '2019-03-01', end: '2019-03-01', stageIds: [4000081, 4000082], available: true },
      { evStageId: 20082, start: '2019-03-02', end: '2019-03-02', stageIds: [4000081, 4000082, 4000083, 4000084], available: true },
      { evStageId: 20083, start: '2019-03-03', end: '2019-03-12', stageIds: qs.map((q) => q.stageId), available: true }];
    const mk = (flag) => entry('E-8', '2019-03-01', '2019-03-12', { stageIds: qs.map((q) => q.stageId), quests: qs, rows, ...(flag ? { cumulativeRows: true } : {}) });
    const cards = (e, w) => cal.currentCards({ entries: [e] }, w, WED).map((c) => [c.row.evStageId, c.quests.length]);
    assert.deepStrictEqual(cards(mk(true), week('2019-03-01', '2019-03-02')), [[20082, 4]], 'days 1-2: B');
    assert.deepStrictEqual(cards(mk(true), week('2019-03-01', '2019-03-07')), [[20083, 6]], 'days 1-7: C');
    assert.deepStrictEqual(cards(mk(true), week('2019-03-01', '2019-03-01')), [[20081, 2]], 'day 1: A');
    assert.deepStrictEqual(cards(mk(false), week('2019-03-01', '2019-03-07')), [[20081, 2], [20082, 4], [20083, 6]], 'no flag: every row');
  },
  // I-344 Part E ruling R-E8 (EV-1300 Chasm of Challenges): a cumulative row is dropped only when its quests are a subset of a later
  // row listed the same week: Round 1's row (8 quests, ends Wed) and the first Round 2 row (#1) of the same week are both cards
  cumulative_rows_subset() {
    const r1 = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => 4000100 + n), r2 = [4000201, 4000202, 4000203];
    const qs = [...r1, ...r2].map((id) => quest(id));
    const rows = [{ evStageId: 20091, start: '2019-01-24', end: '2019-09-04', stageIds: r1, available: true },
      { evStageId: 20092, start: '2019-09-05', end: '2019-10-02', stageIds: r2.slice(0, 1), available: true },
      { evStageId: 20093, start: '2019-10-03', end: '2019-11-03', stageIds: r2.slice(0, 2), available: true },
      { evStageId: 20094, start: '2019-11-04', end: '2019-12-02', stageIds: r2, available: true }];
    const e = entry('E-9', '2019-01-24', '2019-12-02', { stageIds: qs.map((q) => q.stageId), quests: qs, rows, cumulativeRows: true });
    const cards = (w) => cal.currentCards({ entries: [e] }, w, WED).map((x) => [x.row.evStageId, x.quests.length]);
    assert.deepStrictEqual(cards(week('2019-08-29', '2019-09-04')), [[20091, 8]], 'Round 1 only');
    assert.deepStrictEqual(cards(week('2019-09-04', '2019-09-10')), [[20091, 8], [20092, 1]], 'Round 1 ends Wed, Round 2 #1 starts Thu: both');
    assert.deepStrictEqual(cards(week('2019-10-31', '2019-11-06')), [[20094, 3]], 'cumulative rows: the later one only');
    assert.deepStrictEqual(cal.cumulativeCards([{ row: { evStageId: 1 }, quests: [quest(1), quest(2)] }, { row: { evStageId: 2 }, quests: [quest(2), quest(1), quest(3)] }])
      .map((x) => x.row.evStageId), [2], 'subset of a later card: dropped');
  },
  // Events Part 10c Task 5: an entry with «open» time windows (entry.timeWindows, Pacific HH:MM, both minutes inside) lists its quests
  // only inside one of them; a window across midnight (from > to) is open on both sides of it, never closed early
  time_window_open() {
    const e = entry('E-9', '2019-04-01', '2019-04-07', { timeWindows: [{ from: '12:00', to: '23:59', effect: 'open' }] });
    const w = week('2019-04-01', '2019-04-07');
    const at = (iso) => cal.openQuests(e, w, Date.parse(iso)).map((q) => q.stageId);
    assert.deepStrictEqual(at('2026-11-04T20:00:00Z'), [4000009], '12:00 PST: open');
    assert.deepStrictEqual(at('2026-11-05T07:59:00Z'), [4000009], '23:59 PST: open');
    assert.deepStrictEqual(at('2026-11-05T08:00:00Z'), [], '00:00 PST: closed');
    assert.deepStrictEqual(at('2026-11-04T19:59:00Z'), [], '11:59 PST: closed');
    // the card of each built row (rowQuests, the path of /stage/event) follows the entry's windows too
    const row = { evStageId: 20009, stageIds: [4000009] };
    assert.deepStrictEqual(cal.rowQuests(e, row, w, Date.parse('2026-11-05T08:00:00Z')), [], 'row: closed');
    assert.deepStrictEqual(cal.rowQuests(e, row, w, Date.parse('2026-11-04T20:00:00Z')).map((q) => q.stageId), [4000009], 'row: open');
    const night = entry('E-8', '2019-04-01', '2019-04-07', { timeWindows: [{ from: '20:00', to: '07:59', effect: 'open' }] });
    const at2 = (iso) => cal.openQuests(night, w, Date.parse(iso)).map((q) => q.stageId);
    assert.deepStrictEqual(at2('2026-11-05T07:30:00Z'), [4000008], '23:30 PST: open');
    assert.deepStrictEqual(at2('2026-11-05T09:00:00Z'), [4000008], '01:00 PST, after midnight: still open');
    assert.deepStrictEqual(at2('2026-11-05T15:59:00Z'), [4000008], '07:59 PST: open');
    assert.deepStrictEqual(at2('2026-11-05T16:00:00Z'), [], '08:00 PST: closed');
    // a drop-boost window never closes the quests; no clock: an entry with open windows is listed (as a plain event)
    const boost = entry('E-7', '2019-04-01', '2019-04-07', { timeWindows: [{ from: '12:00', to: '13:59', effect: 'dropBoost', factor: 2 }] });
    assert.deepStrictEqual(cal.openQuests(boost, w, Date.parse('2026-11-05T08:00:00Z')).map((q) => q.stageId), [4000007]);
    assert.deepStrictEqual(cal.openQuests(e, w).map((q) => q.stageId), [4000009]);
  },
  // Events Part 10c Task 5: inside a Goofy bonus hour the drop odds of the entry's quests are multiplied by the window factor
  time_window_drop_boost() {
    const tw = require('./event-time-windows');
    const ws = [{ from: '12:00', to: '13:59', effect: 'dropBoost', factor: 2 }, { from: '20:00', to: '21:59', effect: 'dropBoost', factor: 2 }];
    assert.strictEqual(tw.dropFactor(ws, Date.parse('2026-11-04T20:30:00Z')), 2, '12:30 PST');
    assert.strictEqual(tw.dropFactor(ws, Date.parse('2026-11-05T05:59:00Z')), 2, '21:59 PST');
    assert.strictEqual(tw.dropFactor(ws, Date.parse('2026-11-05T06:00:00Z')), 1, '22:00 PST');
    assert.strictEqual(tw.dropFactor([{ from: '00:00', to: '23:59', effect: 'open' }], Date.parse('2026-11-04T20:30:00Z')), 1, 'an open window is no boost');
    assert.strictEqual(tw.dropFactor(undefined, Date.parse('2026-11-04T20:30:00Z')), 1);
    assert.throws(() => tw.check([{ from: '12:00', to: '13:59', effect: 'dropBoost' }]), /factor/);
    assert.throws(() => tw.check([{ from: '24:00', to: '13:59', effect: 'open' }]), /HH:MM/);
    assert.throws(() => tw.check([{ from: '12:00', to: '13:59', effect: 'other' }]), /effect/);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.error(`test-event-calendar: ${failed} FAIL`); process.exit(1); }
console.log('test-event-calendar: OK');
