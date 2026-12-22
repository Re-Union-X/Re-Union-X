'use strict';
// Effects written in the text of a Special Attack but missing in its row (I-466): [Mastery], «Pierces Defense Boost», «Reflects»,
// removal of status effects, «Gauge use +N», «ignore target's attributes», ... The rows of the final worldwide table (2021)
// give the values, only where the description is the same as ours letter by letter. Never touched: powers, critical, damage
// type (the damage shown stays the same), animation, gauge cost (I-434), next Medal (I-464), Imitation (I-437).
//
// make-game-tables.js runs it after make-base-buff.js; alone it corrects server/master_data in place (idempotent):
//   node server/burst-effects-2021.js [master folder]
const fs = require('fs');
const path = require('path');

const SOURCE = process.env.KHUX_BURST_EFFECTS_2021
  || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\burst_effects_2021.json';

// addBaseAttribute: 7 (Power, Speed and Magic) in the original, 0 (every Medal) in ours: the same Medals (make-base-buff.js)
const same = (k, a, b) => a === b || (k === 'addBaseAttribute' && a === 0 && b === 7);

function applyEffects(bursts, source) {
  const stats = { sameText: 0, changed: 0, fields: {} };
  for (const b of bursts) {
    const o = source[b.burstId];
    if (!o || o.description !== b.description) continue;
    stats.sameText++;
    let n = 0;
    for (const [k, v] of Object.entries(o.fields)) {
      if (!(k in b) || typeof v !== 'number' || same(k, b[k], v)) continue;
      b[k] = v;
      stats.fields[k] = (stats.fields[k] || 0) + 1;
      n++;
    }
    if (n) stats.changed++;
  }
  return stats;
}

function patch(dir, sourceFile = SOURCE) {
  if (!fs.existsSync(sourceFile)) { console.warn(`burst-effects-2021: ${sourceFile} not found, effects stay as they are`); return null; }
  const file = path.join(dir, 'burst.json');
  const bursts = JSON.parse(fs.readFileSync(file, 'utf8'));
  const stats = applyEffects(bursts, JSON.parse(fs.readFileSync(sourceFile, 'utf8')));
  if (stats.changed) fs.writeFileSync(file, JSON.stringify(bursts));
  console.log(`burst-effects-2021: ${stats.sameText} rows with the original text, ${stats.changed} completed`);
  return stats;
}

module.exports = { applyEffects, patch, SOURCE };

if (require.main === module) patch(path.resolve(process.argv[2] || path.join(__dirname, 'master_data')));
