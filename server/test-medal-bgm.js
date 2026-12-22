'use strict';
// Music of the BGM Medals (I-438): the sound ids of the original worldwide Medal table, on the rows the server gives
const assert = require('assert');
const path = require('path');
const medals = require(path.join(__dirname, 'master_data', 'medal.json'));

const WANT = {
  501002020: ['HD King Mickey [EX]'],
  501006001: ['HD Sora & Kairi [EX]'],
  501006002: ['HD King Mickey'],
  501006003: ['Illustrated Xion', 'Illustrated Xion [EX]', 'SN++ - Illustrated Xion'],
  501006004: ['Casual Roxas', 'SN - Casual Roxas', 'SN+ - Casual Roxas'],
  501006021: ['Sephiroth [EX]', 'Sephiroth [EX+]', 'Supernova - Sephiroth', 'Supernova+ - Sephiroth'],
  501006022: ['Roxas Art [EX]', 'SN++ - Roxas Art'],
  501006023: ['HD Xion [EX]', 'SN - HD Xion [EX]', 'SN+ - HD Xion [EX]'],
  501006028: ['Illustrated KH II Sora & Riku [EX]', 'SN - Illus. KH II Sora & Riku', 'SN+ - Illus. KH II Sora & Riku', 'SN++ - Ill. KH II Sora & Riku'],
  501006029: ['HD Aced [EX]', 'HD Ava [EX]', 'HD Gula [EX]', 'HD Invi [EX]', 'HD Ira [EX]'],
  501006032: ['Illustrated Kairi [EX]', 'SN++ - Illus. KH Kairi'],
  501006033: ['Dual Wield Roxas [EX]', 'SN - Dual Wield Roxas', 'SN+ - Dual Wield Roxas'],
  501006036: ['Master Xehanort [EX]', 'Master Xehanort [EX+]', 'SN++ - Master Xehanort B'],
  501006043: ['HD Vanitas [EX+]', 'SN++ - HD Vanitas'],
};
const by = new Map();
for (const m of medals) { if (!by.has(m.name)) by.set(m.name, new Set()); by.get(m.name).add(m.bgm); }
const bad = [];
for (const [id, names] of Object.entries(WANT)) for (const n of names) {
  const got = by.get(n);
  if (!got || got.size !== 1 || !got.has(Number(id))) bad.push(`${n}: ${got ? [...got] : 'no row'}, want ${id}`);
}
assert.deepStrictEqual(bad, []);
console.log('test-medal-bgm OK');
