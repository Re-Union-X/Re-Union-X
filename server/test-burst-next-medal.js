'use strict';
// «Next Medal turns Speed» / «Next Medal: group attack» (I-464): burst.attributeChange
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { nextMedalChange } = require('./burst-next-medal');

const CASES = [
  ['3 turns: STR 7. Count +5. Fixed damage. Next Medal: group attack.', 8],
  ['Deals 3 hits. Damage+: 1 enemy or 0 parts left. Next Medal turns Power.', 1],
  ['Deals 3 hits. Damage+: 1 enemy or 0 parts left. Next Medal turns Speed.', 2],
  ['Pierces Defense Boost 30%. Next Medal turns Magic. 1 turn: reflects 100% Magic.', 3],
  ['Deals 2 hits. Inflicts more damage the more gauges required for the next Medal.', 0],
  ['Unleashes the same SP attack as the next Medal. Works only when set before a Medal.', 0],
  [undefined, 0],
];
for (const [text, want] of CASES) assert.strictEqual(nextMedalChange(text), want, String(text));
assert.throws(() => nextMedalChange('Next Medal turns Purple.'));
assert.throws(() => nextMedalChange('Next Medal: something else.'));

const bursts = JSON.parse(fs.readFileSync(path.join(__dirname, 'master_data', 'burst.json'), 'utf8'));
const rows = Array.isArray(bursts) ? bursts : Object.values(bursts).find(Array.isArray);
const seen = {};
for (const b of rows) {
  assert.strictEqual(b.attributeChange, nextMedalChange(b.description), `${b.burstId} ${b.name}`);
  if (b.attributeChange) seen[b.attributeChange] = (seen[b.attributeChange] || 0) + 1;
}
assert.strictEqual(seen[8], 4, 'group attack: Namine [EX+] (2 rows), Foxtrot EX, Fiery Rampage');
assert.ok(seen[1] && seen[2] && seen[3], 'Power, Speed and Magic rows');
console.log('test-burst-next-medal OK', JSON.stringify(seen));
