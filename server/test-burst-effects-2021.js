'use strict';
// Effects of the Special Attacks from the 2021 table (I-466)
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { applyEffects, SOURCE } = require('./burst-effects-2021');

const src = { 1: { description: 'A', fields: { penetrate: 3000, addBaseAttribute: 7, notOurs: 5 } }, 2: { description: 'B', fields: { penetrate: 3000 } } };
const rows = [{ burstId: 1, description: 'A', basePower: 9, penetrate: 0, addBaseAttribute: 0 }, { burstId: 2, description: 'B2', penetrate: 0 }, { burstId: 3, description: 'A', penetrate: 0 }];
const st = applyEffects(rows, src);
assert.deepStrictEqual(rows, [{ burstId: 1, description: 'A', basePower: 9, penetrate: 3000, addBaseAttribute: 0 }, { burstId: 2, description: 'B2', penetrate: 0 }, { burstId: 3, description: 'A', penetrate: 0 }]);
assert.deepStrictEqual([st.sameText, st.changed, st.fields], [1, 1, { penetrate: 1 }]);
assert.strictEqual(applyEffects(rows, src).changed, 0, 'idempotent');

if (fs.existsSync(SOURCE)) {
  const source = JSON.parse(fs.readFileSync(SOURCE, 'utf8'));
  const NEVER = /^(basePower|displayPower|displayMaxPower|sp[12]|gauge$|critical|damageType|specialPowerType|motionId|effectId|hitCount|maxEnhance|attributeChange|imitation)/;
  for (const o of Object.values(source)) for (const k of Object.keys(o.fields)) assert.ok(!NEVER.test(k), `source must not hold ${k}`);
  const bursts = JSON.parse(fs.readFileSync(path.join(__dirname, 'master_data', 'burst.json'), 'utf8'));
  const again = applyEffects(bursts.map((b) => ({ ...b })), source);
  assert.strictEqual(again.changed, 0, `master rows still incomplete: ${again.changed} ${JSON.stringify(again.fields)}`);
  assert.ok(again.sameText > 1800, `rows with the original text: ${again.sameText}`);
  const byId = new Map(bursts.map((b) => [b.burstId, b]));
  assert.strictEqual(byId.get(3002005).matchMagnification, 25000, '[Mastery] Icy Rampage +6');
  assert.strictEqual(byId.get(3001830).reflectionTurn, 1, 'Dark Magic Pulse +6 reflects');
  assert.strictEqual(byId.get(3000410).copyBufBase, 1, 'Mirror +6');
  assert.ok(byId.get(3001667).recovery < 0, 'Blastwave +6: gauge use +2');
}
console.log('test-burst-effects-2021 OK');
