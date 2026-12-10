// Optional Japanese voices in special attacks (user 09-12-2026, docs/superpowers/specs/2026-12-09-jp-voices-option-design.md):
// with KHUX_JP_VOICES=1 the served burst rows of the voiced motions use the JP copy (motionId + 20000).
//   node server/test-jp-voices.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };
const jv = require('./jp-voices');

const rows = [{ burstId: 1, motionId: 11226 }, { burstId: 2, motionId: 10011 }, { burstId: 3, motionId: 0 }];
run('module_off_identity', () => {
  assert.strictEqual(jv.servedBurstRows(rows, false), rows);
});
run('module_on_remaps', () => {
  const out = jv.servedBurstRows(rows, true);
  assert.deepStrictEqual(out.map((r) => r.motionId), [31226, 10011, 0]);
  assert.strictEqual(rows[0].motionId, 11226, 'input not mutated');
  assert.strictEqual(out[1], rows[1], 'unlisted rows kept as they are');
});
run('module_on_keeps_excluded_rows', () => {
  // Antique Bomb +5 (Illustrated Timeless River Sora) borrows Mickey's voiced 10656: no voice
  const r = [{ burstId: 3001630, motionId: 10656 }, { burstId: 10656, motionId: 10656 }];
  const out = jv.servedBurstRows(r, true);
  assert.deepStrictEqual(out.map((x) => x.motionId), [10656, 30656]);
  assert.strictEqual(out[0], r[0]);
});
run('excluded_rows_are_voiced_motions', () => {
  assert.strictEqual(jv.EXCLUDED.size, 17);
  const dir = path.join(__dirname, 'master_data', 'burst.json');
  if (!fs.existsSync(dir)) return;
  const b = JSON.parse(fs.readFileSync(dir, 'utf8'));
  const byId = new Map((Array.isArray(b) ? b : Object.values(b)).map((x) => [x.burstId, x]));
  for (const id of jv.EXCLUDED) {
    assert.ok(byId.has(id), `${id} is a burst row`);
    assert.ok(jv.MOTIONS.includes(byId.get(id).motionId), `${id} uses a voiced motion`);
  }
});
run('list_sane', () => {
  const m = jv.MOTIONS;
  assert.strictEqual(jv.JP_VOICE_OFFSET, 20000);
  assert.strictEqual(m.length, 61);
  assert.deepStrictEqual([...m].sort((a, b) => a - b), m);
  assert.strictEqual(new Set(m).size, m.length);
  const dir = path.join(__dirname, 'master_data', 'burst.json');
  if (fs.existsSync(dir)) {
    const b = JSON.parse(fs.readFileSync(dir, 'utf8'));
    const all = new Set((Array.isArray(b) ? b : Object.values(b).find(Array.isArray)).map((r) => r.motionId));
    for (const id of m) {
      assert.ok(all.has(id), `${id} is a served motion`);
      assert.ok(!all.has(jv.copyId(id)), `copy ${jv.copyId(id)} is not a served motion`);
    }
  }
});
console.log(failed ? `${failed} FAIL` : 'all ok');
process.exitCode = failed ? 1 : 0;
