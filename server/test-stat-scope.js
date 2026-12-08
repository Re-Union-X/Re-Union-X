// Per-request file stat cache (08-12-2026, /stage/clear and /multi/clear ~1,300 statSync on a big save): inside a request scope a
// master is statted once; once the scope ends a rewritten master is read again (tests and admin tools rewrite masters).
//   node server/test-stat-scope.js
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-statscope-'));
fs.writeFileSync(path.join(dir, 'misc.json'), JSON.stringify([{ id: 1 }]));
process.env.KHUX_MASTER_DIR = dir;
process.env.KHUX_SAVE = path.join(dir, 'player.json');
const log = console.log; console.log = () => {};
const { _test: t } = require('./server');
console.log = log;
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const file = path.join(dir, 'misc.json');
const rewrite = (rows) => { fs.writeFileSync(file, JSON.stringify(rows)); const t2 = new Date(Date.now() + 5000); fs.utimesSync(file, t2, t2); };

run('outside_a_request_reads_the_new_file', () => {
  assert.deepStrictEqual(t.masterRows('misc'), [{ id: 1 }]);
  rewrite([{ id: 2 }, { id: 3 }]);
  assert.deepStrictEqual(t.masterRows('misc'), [{ id: 2 }, { id: 3 }]);
});
run('inside_a_request_one_stat_then_fresh_after', () => {
  t.beginStatScope();
  try {
    const a = t.fileStat(file), b = t.fileStat(file);
    assert.strictEqual(a, b, 'same stat object within the request');
  } finally { t.endStatScope(); }
  rewrite([{ id: 4 }]);
  assert.deepStrictEqual(t.masterRows('misc'), [{ id: 4 }], 'read again after the request');
});

fs.rmSync(dir, { recursive: true, force: true });
if (failed) { console.log(`test-stat-scope: ${failed} FAILED`); process.exit(1); }
console.log('test-stat-scope: OK');
