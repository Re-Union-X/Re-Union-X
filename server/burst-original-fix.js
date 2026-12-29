// I-506 (I-545: and the text): special attacks whose cost or variable power is older than version 2.3.1 in our base table (thethiny): the values the game had
// afterwards, as read in the last WW table and confirmed one by one by the khuxwiki Medal pages (gauge / dmg* of InfoMedal; Yuffie:
// «2500 prior to Version 2.3.1»). RAX 6★ costs 0 gauges (player report, 23-12), SP Roxas 6★ 2, Goofy / Donald / Sora Ver. B 1.
//   node server/burst-original-fix.js [master folder]     corrects burst.json in place
'use strict';
const fs = require('fs');
const path = require('path');

const GAUGE = {
  0: [10476],
  1: [10353, 10354, 10355, 10356, 10393, 10394, 10395, 10396, 10453, 10454, 10455, 10456],
  2: [10296],
  3: [10263, 10264, 10265, 10266, 10633, 10634, 10635, 10636, 10876, 31115, 31116, 35015, 35016, 59015, 59016],
};
const ROWS = {
  10383: { displayPowerPerEnforce: [25200000, 1, 1, 1, 1], sp1PerEnforce: [4200000, 0, 0, 0, 0] }, // KH II Yuffie: 2520
  10384: { displayPower: 25200000, sp1: 4200000 },
  10496: { sp1: 18000, sp1PerEnforce: [18000, 18000, 18000, 18000, 18000] }, // Sephiroth: up to x3.58
  10513: { displayMaxPower: 31200, displayMaxPowerPerEnforce: [31550, 0, 0, 0, 0] }, // Hag: up to x3.61
  10514: { displayMaxPower: 31550, displayMaxPowerPerEnforce: [31900, 32600, 0, 0, 0] },
  10515: { displayMaxPower: 31900, displayMaxPowerPerEnforce: [32600, 33300, 34000, 0, 0] },
  10516: { displayMaxPower: 32600, displayMaxPowerPerEnforce: [33300, 34000, 34700, 35400, 36100] },
  10575: { sp1: 2400, sp1PerEnforce: [2400, 2400, 2400, 0, 0] }, // KH CoM Black Coat Riku
  10576: { sp1: 2400, sp1PerEnforce: [2400, 2400, 2400, 2400, 2400] },
  10676: { displayMaxPowerPerEnforce: [24200, 25000, 25800, 26600, 27400] }, // Pain & Panic: x2.74
  // I-545: the text said one hit where the attack gives more; khuxwiki on each of the four Medal pages (1★ and 2★): «"Deals a ...
  // hit" prior to Version 2.3.1»
  10081: { description: 'Deals 3 slightly powerful hits.' }, // Wakka, Blizzard Raid
  10082: { description: 'Deals 3 slightly powerful hits.' },
  10091: { description: 'Deals 2 moderately powerful hits.' }, // Goofy Ver. A, Thunder Raid
  10092: { description: 'Deals 2 moderately powerful hits.' },
  10121: { description: 'Deals 2 extremely powerful hits.' }, // Yuna, Firaga
  10122: { description: 'Deals 2 extremely powerful hits.' },
  10141: { description: 'Deals 2 moderately powerful hits.' }, // Donald Ver. A, Thundaga
  10142: { description: 'Deals 2 moderately powerful hits.' },
};

function originalFix(bursts) {
  const want = new Map(Object.entries(ROWS).map(([id, r]) => [Number(id), { ...r }]));
  for (const [g, ids] of Object.entries(GAUGE)) for (const id of ids) want.set(id, { ...want.get(id), gauge: Number(g) });
  const changed = [];
  for (const b of bursts) {
    const w = want.get(b.burstId);
    if (!w || Object.keys(w).every((k) => JSON.stringify(b[k]) === JSON.stringify(w[k]))) continue;
    Object.assign(b, JSON.parse(JSON.stringify(w)));
    changed.push(b.burstId);
  }
  return changed;
}

if (require.main === module) {
  const file = path.join(process.argv[2] || path.join(__dirname, 'master_data'), 'burst.json');
  const bursts = JSON.parse(fs.readFileSync(file, 'utf8'));
  const n = originalFix(bursts);
  if (n.length) fs.writeFileSync(file, JSON.stringify(bursts));
  console.log(`burst-original-fix: ${n.length} rows${n.length ? ' (raise KHUX_REVISION)' : ''}`);
}
module.exports = { originalFix, GAUGE, ROWS };
