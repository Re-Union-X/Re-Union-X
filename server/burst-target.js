// Target of the Special Attacks (burst.target: 1 single, 2 all, 3 random), bug report 22-12-2026 (Goofy Ver. B, Hercules and
// KH II Sora Ver. B hit every enemy): the rows built by make-game-tables.js copied the target of a template, and «Random» was
// served as «all». Source, in this order: the original burst row, then Roboloid's «Target» of the Medals that use the row (only
// when they agree). Runs before applyBurstBuffs, which reads the target for the enemy debuffs.
'use strict';

const CODE = { single: 1, all: 2, random: 3 };
const targetCode = (text) => CODE[String(text || '').trim().toLowerCase()] || 0;

function applyBurstTargets(medals, bursts, roboOf, origBursts) {
  const wanted = new Map();
  for (const m of medals) {
    if (!m.validBurst || !m.burstId) continue;
    const t = targetCode((roboOf(m) || {}).Target);
    if (!t) continue;
    if (!wanted.has(m.burstId)) wanted.set(m.burstId, new Set());
    wanted.get(m.burstId).add(t);
  }
  const stats = { orig: 0, robo: 0, split: [] };
  for (const b of bursts) {
    const orig = origBursts.get(b.burstId);
    const robo = wanted.get(b.burstId);
    let t = orig ? orig.target : 0;
    if (!t && robo) {
      if (robo.size > 1) { stats.split.push(b.burstId); continue; }
      [t] = robo;
    }
    if (!t || t === b.target) continue;
    b.target = t;
    stats[orig ? 'orig' : 'robo']++;
  }
  return stats;
}

module.exports = { targetCode, applyBurstTargets };
