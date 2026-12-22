'use strict';
// Imitation Medals (I-437). The client copies the special attack of the Medal at (own deck position + burst.imitation):
// 1 = the next Medal, -1 = the previous one, -2 = two before, 3 = three after; 0 = no copy. Outside the deck, or on an
// empty slot, it unleashes the Medal's own attack. The «Imitation» filter of the Medal List also wants it different from 0.
// Read from the original description of the attack; checked on the 31 original rows of the 2021 WW table (29 + 2 «Fail to imitate»).
function imitationOffset(description) {
  const t = String(description || '');
  const fail = /fail to imitate sp attack of (\d+) medals (before|after)/i.exec(t);   // «[Fail to imitate ...] own attack»
  if (fail) return Number(fail[1]) * (fail[2].toLowerCase() === 'after' ? 1 : -1);
  if (!/unleashes the same (sp|special) attack as/i.test(t)) return 0;
  const far = /attack as (\d+) medals (before|after) this one/i.exec(t);
  if (far) return Number(far[1]) * (far[2].toLowerCase() === 'after' ? 1 : -1);
  if (/attack as the next medal/i.test(t)) return 1;
  if (/attack as the previous medal/i.test(t)) return -1;
  throw new Error('Imitation text not understood: ' + t);
}

module.exports = { imitationOffset };

// Alone it corrects server/master_data in place, as make-game-tables.js does (idempotent; then revision +1 and relogin.ps1):
//   node server/burst-imitation.js [master folder]
if (require.main === module) {
  const fs = require('fs');
  const path = require('path');
  const file = path.join(process.argv[2] || path.join(__dirname, 'master_data'), 'burst.json');
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  let changed = 0;
  for (const b of rows) {
    const want = imitationOffset(b.description);
    if (b.imitation !== want) { b.imitation = want; changed++; }
  }
  if (changed) fs.writeFileSync(file, JSON.stringify(rows));
  console.log(`burst-imitation: ${changed} rows changed in ${file}`);
}
