#!/usr/bin/env node
// PvP Part 5 Task 5 (plan docs/superpowers/plans/2026-12-01-pvp-part5.md): the PvP missions follow the period of the live PvP
// week (pvp-rules pvpMissionIds), the weekly Limited ones reset with the game week, a medal reward repeats every week.
// Runs the server module (KHUX_SAVE on a temporary file, like test-limited.js).
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SAVE = path.join(os.tmpdir(), `khux-test-pvp-missions-${process.pid}.json`);
try { fs.unlinkSync(SAVE); } catch { /* new */ }
process.env.KHUX_MASTER_DIR = path.join(__dirname, 'master_data');
process.env.KHUX_SAVE = SAVE;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const clock = require('./clock');

function call(fn, ...args) {
  let body = null;
  const res = { writeHead() {}, end(b) { body = JSON.parse(b.toString('utf8')); } };
  quiet(() => fn(res, ...args));
  return body;
}
call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
const row = (id) => t.masterRows('mission').find((r) => r.id === id);
const listed = () => new Set(quiet(() => t.missionsData()).map((m) => m.id));
const NOW = Date.now();

const tests = {
  rows_served() {
    for (const id of [2001, 2901, 4901, 4902, 4903, 4904]) assert.ok(row(id), `mission ${id} in the master`);
  },
  listed_by_period() {
    t.forcePvpWeekStart('2019-04-02 07:00:00');
    let ids = listed();
    assert.ok(ids.has(4903) && ids.has(4904) && ids.has(2001), 'Blue Fairy period');
    assert.ok(!ids.has(4901) && !ids.has(2901));
    t.forcePvpWeekStart('2018-10-02 07:00:00');
    ids = listed();
    assert.ok(ids.has(4901) && ids.has(4902) && !ids.has(4903), 'Silver Ticket period');
    t.forcePvpWeekStart('2020-11-03 07:00:00');
    ids = listed();
    assert.ok(ids.has(2901) && !ids.has(2001) && !ids.has(4903), 'after 2020-10-13');
  },
  weekly_reset() {
    t.forcePvpWeekStart('2019-04-02 07:00:00');
    const r = row(4903);
    assert.strictEqual(t.missionPeriod(r, NOW), clock.weekIndex(NOW));
    assert.strictEqual(t.missionPeriod(r, NOW + 7 * 86400000), clock.weekIndex(NOW) + 1);
  },
  // bench 01-12: the weekly PvP Limited rows showed «28877 days left» (the master's 2099): they end with the game week
  weekly_rows_end_with_the_week() {
    const served = quiet(() => t.servedMasterRows('mission', NOW));
    const r = served.find((x) => x.id === 4903);
    assert.ok(r.endDate < '2099-01-01', `endDate ${r.endDate}`);
    assert.strictEqual(r.rewardEndTime, r.endDate);
    const daily = served.find((x) => x.id === 2001);
    assert.strictEqual(daily.endDate, row(2001).endDate, 'dailies untouched');
  },
  // final review: the live PvP week is looked up once, not once per PvP mission row (every list and every missionCount)
  week_lookup_once_per_minute() {
    t.forcePvpWeekStart(undefined);
    const before = t.pvpWeekLookups();
    quiet(() => t.missionsData());
    quiet(() => t.missionsData());
    assert.ok(t.pvpWeekLookups() - before <= 1, `lookups ${t.pvpWeekLookups() - before}`);
  },
  weekly_medal_mission_repeats() {
    const r = row(4903);
    assert.strictEqual(r.rewardType, 3);
    assert.strictEqual(t.limitedUnique(r), false, 'the weekly Blue Fairy is not claim-once');
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
try { fs.unlinkSync(SAVE); } catch { /* gone */ }
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
