// I-164 (plan Task 6): Continue below 100 Jewels. The client refuses by itself («You don't have enough Jewels», bench 09-12,
// no request sent); the server refuses too (plain ret, nothing charged, no new life) for a client that sends it anyway.
//   node server/test-stage-continue.js
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-continue-${process.pid}.json`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, setHeader() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

run('continue_with_100', () => {
  t.player.freeStone = 150;
  const r = call(t.respondStageContinue, '/stage/continue', {});
  assert.strictEqual(t.player.freeStone, 50);
  assert.ok(r.userKeyblades, 'answer with the keyblades');
});
run('continue_below_100_refused', () => {
  t.player.freeStone = 50;
  const r = call(t.respondStageContinue, '/stage/continue', {});
  assert.strictEqual(t.player.freeStone, 50);
  assert.ok(r && r.ret !== undefined && !r.userKeyblades, JSON.stringify(r).slice(0, 120));
});
run('retire_below_100', () => {
  t.player.freeStone = 0;
  const r = call(t.respondStageContinue, '/stage/retire', {});
  assert.ok(r.userKeyblades && r.userData);
});

try { fs.unlinkSync(process.env.KHUX_SAVE); } catch { /* none */ }
if (failed) { console.log(`${failed} FAIL`); process.exit(1); }
console.log('all ok');
