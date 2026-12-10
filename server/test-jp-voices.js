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
  assert.strictEqual(jv.EXCLUDED.size, 16);   // 17 on 09-12; HD Invi [EX+] back on its own voice 12586 on 10-12
  const dir = path.join(__dirname, 'master_data', 'burst.json');
  if (!fs.existsSync(dir)) return;
  const b = JSON.parse(fs.readFileSync(dir, 'utf8'));
  const byId = new Map((Array.isArray(b) ? b : Object.values(b)).map((x) => [x.burstId, x]));
  for (const id of jv.EXCLUDED) {
    assert.ok(byId.has(id), `${id} is a burst row`);
    assert.ok(jv.MOTIONS.includes(byId.get(id).motionId), `${id} uses a voiced motion`);
  }
});
run('remap_rows_take_the_jp_animation', () => {
  // SN++ - FF7R Cloud (3001966) is served Cross Slash EX (12456): with the option on, its own JP animation 13956
  // HD Aced [EX+] (3001597) is excluded from Invi's 12586 but remapped to 12706: the remap wins; HD Invi [EX+] keeps 12586
  const r = [{ burstId: 3001966, motionId: 12456 }, { burstId: 3001597, motionId: 12586 }, { burstId: 3001594, motionId: 12586 },
    { burstId: 3001664, motionId: 12236 }];
  assert.deepStrictEqual(jv.servedBurstRows(r, true).map((x) => x.motionId), [33956, 32706, 32586, 12236]);
  assert.strictEqual(jv.servedBurstRows(r, false), r, 'off: untouched');
});
run('remap_sane_against_master', () => {
  assert.ok(jv.REMAP.size >= 59, `remap rows ${jv.REMAP.size}`);
  assert.ok(jv.COPIED.includes(31086) && jv.COPIED.includes(11226), 'copied = voiced + remap motions');
  for (const m of jv.REMAP_MOTIONS) assert.ok(!jv.MOTIONS.includes(m), `${m} is not already a served voiced motion`);
  const dir = path.join(__dirname, 'master_data', 'burst.json');
  if (!fs.existsSync(dir)) return;
  const b = JSON.parse(fs.readFileSync(dir, 'utf8'));
  const rows = Array.isArray(b) ? b : Object.values(b);
  const byId = new Map(rows.map((x) => [x.burstId, x]));
  const served = new Set(rows.map((x) => x.motionId));
  for (const [id] of jv.REMAP) assert.ok(byId.has(id), `${id} is a burst row`);
  for (const m of jv.COPIED) assert.ok(!served.has(jv.copyId(m)), `copy ${jv.copyId(m)} is not a served motion`);
});
run('medal_detail_voice', () => {
  // SN++ FF7R Cloud (remap 13956 -> voice 503003957, benched 10-12), Illustrated Xemnas (voiced 11226 -> 503001227),
  // Antique Bomb (excluded borrowed row: no voice), Illustrated Kairi (JP-only 31086 -> 503031087), a plain medal
  const burst = [{ burstId: 3001966, motionId: 12456 }, { burstId: 3000763, motionId: 11226 }, { burstId: 3001630, motionId: 10656 },
    { burstId: 3000698, motionId: 15011 }, { burstId: 11, motionId: 10145 }];
  const medals = [3001966, 3000763, 3001630, 3000698, 11].map((b, i) => ({ medalId: i + 1, burstId: b, voice: 0 }));
  assert.deepStrictEqual(jv.servedMedalRows(medals, burst, true).map((m) => m.voice), [503003957, 503001227, 0, 503031087, 0]);
  assert.strictEqual(jv.servedMedalRows(medals, burst, false), medals, 'off: untouched');
  assert.strictEqual(medals[0].voice, 0, 'input not mutated');
});
run('detail_voices_are_in_the_resources', () => {
  const dir = 'D:/Progetto_Restauro_KH_UX/stage_gen/files/audio';
  if (!fs.existsSync(dir)) return;
  const have = new Set(fs.readdirSync(dir));
  const miss = jv.COPIED.map(jv.voiceOf).filter((v) => v && !have.has(`${v}.akb`));
  assert.strictEqual(jv.COPIED.map(jv.voiceOf).filter(Boolean).length, jv.COPIED.length - 3, 'all but 10655 / 10656 / 10686');
  assert.deepStrictEqual(miss, [], 'every voice AKB is in the generated resources');
});
run('signature_follows_the_list', () => {
  assert.ok(jv.SIGNATURE > 1, 'a list with a remap never signs like the 09-12 one (1)');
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
