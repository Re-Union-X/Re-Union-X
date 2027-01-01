#!/usr/bin/env node
// I-581: the 7★ Medals of an existing save get their maximum dots and Special Attack Bonus once. node server/test-seven-star-bonus.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const { maxSevenStars } = require('./medal-guilt');
const rows = new Map([[1, { medalId: 1, rare: 7, guiltValue: 4, validBurst: 1, burstId: 9 }], [2, { medalId: 2, rare: 6, guiltValue: 4, validBurst: 1, burstId: 9 }],
  [3, { medalId: 3, rare: 7, groupId: 1, validBurst: 1, burstId: 9 }], [4, { medalId: 4, rare: 7, guiltValue: 4 }]]);
const bursts = new Map([[9, { burstId: 9, maxEnhanceCount: 5 }]]), prob = [{ value: 4, factor: 8000 }, { value: 4, factor: 13000 }];
const u = (userMedalId, medalId) => ({ userMedalId, medalId, level: 1 });
const p = { medals: [u(1, 1), u(2, 2), u(3, 3), u(4, 1), u(5, 1), u(6, 2), u(7, 4), u(8, 1)],
  medalState: { 2: { guiltFactor: 8000 }, 4: { removed: true }, 5: { burstUpperNumber: 3, guiltFactor: 9000, lock: 1, level: 50 }, 6: { medalId: 1, burstUpperNumber: 5, guiltFactor: 13000 }, 8: { burstUpperNumber: 5, guiltFactor: 15000 } } };
assert.strictEqual(maxSevenStars(p, rows, bursts, prob), 3);
const s = p.medalState, full = { burstUpperNumber: 5, guiltFactor: 13000 };
assert.deepStrictEqual([s[1], s[3]], [full, full], 'a 7★, and a boosted one with the Tier of its normal Medal');
assert.deepStrictEqual(s[2], { guiltFactor: 8000 }, 'a 6★ stays');
assert.deepStrictEqual(s[4], { removed: true }, 'a removed Medal stays');
assert.deepStrictEqual(s[5], { burstUpperNumber: 5, guiltFactor: 13000, lock: 1, level: 50 }, 'the rest of the state stays');
assert.ok(!s[7], 'a material without special attack stays');
assert.strictEqual(s[8].guiltFactor, 15000, 'never lower');
p.medals.push(u(9, 1)); assert.strictEqual(maxSevenStars(p, rows, bursts, prob), 0, 'once'); assert.ok(!s[9]);

// the real server on a save file: only the 7★ change, no Nova popup waits, the second start changes nothing
const MASTER = path.join(__dirname, 'master_data');
if (fs.existsSync(path.join(MASTER, 'medal.json'))) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-seven-')), file = path.join(dir, 'player.json');
  const medals = JSON.parse(fs.readFileSync(path.join(MASTER, 'medal.json'), 'utf8'));
  const seven = medals.find((r) => r.rare === 7 && r.guiltValue && r.validBurst && r.medalId < 1000000), six = medals.find((r) => r.rare === 6 && r.guiltValue && r.medalId < 1000000);
  fs.writeFileSync(file, JSON.stringify({ created: true, name: 'T', medals: [{ userMedalId: 100, medalId: seven.medalId, level: 1 }, { userMedalId: 101, medalId: six.medalId, level: 1 }], medalState: {}, guiltBurst: { first: [], max: [] } }));
  const code = `const t=require(${JSON.stringify(path.join(__dirname, 'server.js'))})._test;console.log('OUT'+JSON.stringify(t.sevenStarProbe()));process.exit(0)`;
  const run = () => { const r = spawnSync(process.execPath, ['-e', code], { env: { ...process.env, KHUX_SAVE: file, KHUX_MASTER_DIR: MASTER }, encoding: 'utf8' }); const l = r.stdout.split('\n').find((x) => x.startsWith('OUT')); assert.ok(l, r.stderr || r.stdout); return [JSON.parse(l.slice(3)), r.stdout]; };
  const [a, log1] = run(), saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(/I-581: 1 7★/.test(log1), 'log'); assert.strictEqual(a.level, 6, 'Nova +1 +5'); assert.deepStrictEqual(a.lists, { guiltBurstFirstUserMedalIds: [], guiltBurstMaxUserMedalIds: [] });
  assert.ok(saved.medalState[100].guiltFactor > 0 && !saved.medalState[101]?.guiltFactor && saved.sevenStarBonus === 1);
  const [, log2] = run(); assert.ok(!/I-581/.test(log2), 'once');
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log('OK: seven-star bonus');
