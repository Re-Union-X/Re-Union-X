'use strict';
// Imitation Medals (I-437): burst.imitation = position of the copied Medal in the deck, relative to this one
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { imitationOffset } = require('./burst-imitation');

const CASES = [
  ['Unleashes the same SP attack as the next Medal. Works only when set before a Medal.', 1],
  ['Unleashes the same special attack as the previous Medal. Works only when set after a Medal.', -1],
  ['Unleashes the same SP attack as 2 Medals before this one. If none, unleashes SP attack of this Medal.', -2],
  ['Unleashes the same SP attack as 3 Medals before this one. If none, unleashes SP attack of this Medal.', -3],
  ['Unleashes the same SP attack as 3 Medals after this one. If none, unleashes SP attack of this Medal.', 3],
  ['1 turn: Medal STR +2000. Critical hit chance: 30%. Unleashes the same SP attack as the next Medal. Works only when set before a Medal.', 1],
  ['[Fail to imitate SP attack of 3 Medals before] Deals 2 hits. 1 turn: Medal STR +10000, self [STR 15].', -3],
  ['Deals 5 hits. More damage the more turns have passed.', 0],
  [undefined, 0],
];
for (const [text, want] of CASES) assert.strictEqual(imitationOffset(text), want, String(text));

const bursts = JSON.parse(fs.readFileSync(path.join(__dirname, 'master_data', 'burst.json'), 'utf8'));
const rows = Array.isArray(bursts) ? bursts : Object.values(bursts).find(Array.isArray);
let n = 0;
for (const b of rows) {
  assert.strictEqual(b.imitation, imitationOffset(b.description), `${b.burstId} ${b.name}`);
  const named = /imitation/i.test(b.name) || /fail to imitate/i.test(b.description);
  assert.strictEqual(b.imitation !== 0, named, `${b.burstId} ${b.name}: imitation ${b.imitation}`);
  if (named) {
    n++;
    // the Imitation filter wants type 1; the one with a critical shows «x 9.13 - 10.50» and has type 40 in the 2021 table too (I-479)
    assert.strictEqual(b.specialPowerType, /critical hit chance/i.test(b.description) ? 40 : 1, `${b.burstId}: specialPowerType`);
    // bit 16 of effectDirectionFix: the Medal's own effects are applied too («1 turn: Medal STR +N. Unleashes ...»)
    assert.strictEqual((b.effectDirectionFix & 16) !== 0, /^\d+ turns?: Medal STR/.test(b.description), `${b.burstId} own effects`);
  }
}
assert.ok(n >= 40, `only ${n} Imitation rows`);
console.log(`test-burst-imitation OK (${n} rows)`);
