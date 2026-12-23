// I-475: battleMisc 1410 (Subslot bonus of a Tier 10 Medal, 1/10000) = 350. The table we have repeats the Tier 9 value (300), but
// the live game gave +0.035: khuxwiki's table, and an original Equipment picture where 120 Subslots add +4.110 to a Keyblade of
// three attributes (0.030 each would stop at +3.600).
//   node server/make-subslot-tier.js [master folder]   (idempotent; also called by make-game-tables.js)
'use strict';
const fs = require('fs');
const path = require('path');
const TIER10 = { battleMiscId: 1410, value: 350 };

function patch(masterDir) {
  const file = path.join(masterDir, 'battleMisc.json');
  if (!fs.existsSync(file)) return false;
  const rows = JSON.parse(fs.readFileSync(file, 'utf8'));
  const row = rows.find((r) => r.battleMiscId === TIER10.battleMiscId);
  if (row?.value === TIER10.value) return false;
  if (row) row.value = TIER10.value; else rows.push({ ...TIER10 });
  fs.writeFileSync(file, JSON.stringify(rows));
  console.log(`battleMisc ${TIER10.battleMiscId} = ${TIER10.value}`);
  return true;
}
if (require.main === module) patch(path.resolve(process.argv[2] || path.join(__dirname, 'master_data')));
module.exports = { patch };
