// Optional free AP refill (tester request 04-12, user: an option, off by default for the original experience):
// KHUX_FREE_AP_REFILL=1 -> POST /shop/ap/recover costs 0 Jewels and the served misc 112 (the price the popup shows) is 0.
// The served master changes with the option, so the revision rises (never falls) each time the option differs from the last
// session (player.apFreeSig / apFreeRev, like hscListRev).
//   node server/test-free-ap.js [master folder]   (KHUX_SAVE is a temporary file)
'use strict';
const os = require('os');
const path = require('path');
const assert = require('assert');

process.env.KHUX_MASTER_DIR = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-freeap-${process.pid}.json`);
process.env.KHUX_FREE_AP_REFILL = '1';
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const res = { writeHead() {}, setHeader() {}, end() {}, write() {} };

run('served_misc_price_is_0', () => {
  const row = quiet(() => t.servedMasterRows('misc', Date.now())).find((r) => r.miscId === 112);
  assert.strictEqual(row && row.value, 0, `misc 112 ${JSON.stringify(row)}`);
});

run('refill_with_no_jewels', () => {
  const p = t.player;
  p.created = p.created || Date.now();
  p.freeStone = 0;
  p.ap = 0;
  p.apTime = Date.now();
  quiet(() => t.respondApRecover(res));
  assert.strictEqual(p.freeStone, 0, 'no Jewels spent');
  assert.ok(p.ap > 0, `AP refilled (${p.ap})`);
});

run('revision_rises_on_each_toggle', () => {
  const p = t.player;
  p.created = p.created || Date.now();
  delete p.apFreeSig; delete p.apFreeRev;
  quiet(() => t.freeApSession(true));
  const r1 = p.apFreeRev || 0;
  assert.strictEqual(r1, 1, 'first session with the option on');
  quiet(() => t.freeApSession(true));
  assert.strictEqual(p.apFreeRev, 1, 'same option: no change');
  quiet(() => t.freeApSession(false));
  assert.strictEqual(p.apFreeRev, 2, 'option off: rises again (never falls)');
});

if (failed) { console.log(`test-free-ap: ${failed} FAIL`); process.exit(1); }
console.log('test-free-ap: OK');
