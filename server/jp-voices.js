// Optional Japanese voices in special attacks (user 09-12-2026, docs/superpowers/specs/2026-12-09-jp-voices-option-design.md).
// The worldwide special attacks had no voice lines; 61 JP 4.3.1 animations have them (jp_voice_motions.json). The resources carry
// a JP copy of each under motionId + JP_VOICE_OFFSET (recon/tools/jp_voice_motions.py); with the option on, the served burst
// rows point at the copy. Off (default): the master rows as they are.
'use strict';
const JP_VOICE_OFFSET = 20000;
const LIST = require('./jp_voice_motions.json');
const MOTIONS = LIST.motions;
const VOICED = new Set(MOTIONS);
// rows of medals that borrow another character's voiced animation keep the worldwide motion (user 09-12-2026)
const EXCLUDED = new Set(LIST.excludedBursts || []);
const copyId = (m) => m + JP_VOICE_OFFSET;

/** burst rows as served: on -> the voiced motions on their JP copy (new row objects); off -> the same array */
function servedBurstRows(rows, on) {
  if (!on) return rows;
  return rows.map((r) => (VOICED.has(r.motionId) && !EXCLUDED.has(r.burstId) ? { ...r, motionId: copyId(r.motionId) } : r));
}

module.exports = { JP_VOICE_OFFSET, MOTIONS, EXCLUDED, copyId, servedBurstRows };
