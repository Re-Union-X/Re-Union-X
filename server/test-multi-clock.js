// I-130: the Union Cross panel must show an event on every fake date (multiEvents[0] is read without a check: an empty list
// crashed the Quest screen). Since I-056 Task 4 the event follows the Story week (multi-schedule.js) and the time of day of the
// fake clock: checked on the served master_data/multi*.json and game_data/multi_events.json, for Story days before, during and
// after the original events and fake times of every month 2026-2040. node server/test-multi-clock.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const clock = require('./clock');
const { makeMulti } = require('./multi');

const read = (f, dflt) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return dflt; } };
const MASTER = path.join(__dirname, 'master_data');
const tables = Object.fromEntries(['multi', 'multiStage', 'multiTimemission'].map((t) => [t, read(path.join(MASTER, `${t}.json`), [])]));
const schedule = read(path.join(__dirname, 'game_data', 'multi_events.json'), null);
const ids = new Set(tables.multi.map((r) => r.multiId));
let out = null, now = '', day = '';
const m = makeMulti({
  masterRows: (t) => tables[t] || [], player: {}, savePlayer: () => {}, ret: () => ({ code: 0 }),
  send: (res, code, body) => { out = body; }, serverTime: () => now, userPointData: () => ({}),
  userKeybladesData: () => [], publicHost: () => '127.0.0.1', schemaResponse: () => ({}),
  schedule: () => schedule, storyDay: () => day, keptKey: () => null, endTime: () => now,
});
const at = (realMs) => { now = clock.fakeString(realMs, clock.twinOffset(realMs)); m.respond('multistatus', {}, {}); return out; };

const days = ['2016-05-02', '2017-07-24', '2018-09-23', '2019-12-30', '2021-02-22', '2022-06-06'];
for (day of days) {
  for (let y = 2026; y <= 2040; y++) {
    for (let mo = 0; mo < 12; mo++) {
      { // one fake time per month (days 1 / 15 / 28 and hours 09 / 03 / 22 in turn): shownRow scans every row (~17 ms a call)
        const [d, h] = [[1, 9], [15, 3], [28, 22]][(y * 12 + mo) % 3];
        const s = at(Date.UTC(y, mo, d, h));
        assert.strictEqual(s.multiEvents.length, 1, `story ${day}, ${y}-${mo + 1}-${d} (fake ${now}): no Union Cross event`);
        if (ids.size) assert.ok(ids.has(s.multiEvents[0].multiId), `story ${day}, fake ${now}: multiId ${s.multiEvents[0].multiId} has no master row`);
      }
    }
  }
}
console.log('test-multi-clock: OK');
