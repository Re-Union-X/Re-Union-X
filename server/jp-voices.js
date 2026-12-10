// Optional Japanese voices in special attacks (user 09-12-2026, docs/superpowers/specs/2026-12-09-jp-voices-option-design.md).
// The worldwide special attacks had no voice lines; 61 JP 4.3.1 animations have them (jp_voice_motions.json). The resources carry
// a JP copy of each under motionId + JP_VOICE_OFFSET (recon/tools/jp_voice_motions.py); with the option on, the served burst
// rows point at the copy. Off (default): the master rows as they are.
// remap (10-12-2026): medals whose JP special had a dedicated voiced animation the worldwide game never used (it served them
// another medal's animation) take the copy of that JP animation; the remap wins over the exclusions.
'use strict';
const JP_VOICE_OFFSET = 20000;
const LIST = require('./jp_voice_motions.json');
const MOTIONS = LIST.motions;
const VOICED = new Set(MOTIONS);
// rows of medals that borrow another character's voiced animation keep the worldwide motion (user 09-12-2026)
const EXCLUDED = new Set(LIST.excludedBursts || []);
// burstId -> JP voiced motion of the medal (user 10-12-2026)
const REMAP = new Map();
for (const e of LIST.remap || []) for (const b of e.bursts) REMAP.set(b, e.motion);
const REMAP_MOTIONS = [...new Set((LIST.remap || []).map((e) => e.motion))].sort((a, b) => a - b);
// every motion the resources carry a JP copy of
const COPIED = [...new Set([...MOTIONS, ...REMAP_MOTIONS])].sort((a, b) => a - b);
// changes whenever the served table with the option on changes (server.js jpVoiceSession: a new signature = new revision)
const SIGNATURE = 1 + REMAP.size * 1000 + EXCLUDED.size * 10 + MOTIONS.length;
const copyId = (m) => m + JP_VOICE_OFFSET;

function servedMotion(r) {
  if (REMAP.has(r.burstId)) return copyId(REMAP.get(r.burstId));
  if (VOICED.has(r.motionId) && !EXCLUDED.has(r.burstId)) return copyId(r.motionId);
  return r.motionId;
}

/** burst rows as served: on -> the voiced motions on their JP copy (new row objects); off -> the same array */
function servedBurstRows(rows, on) {
  if (!on) return rows;
  return rows.map((r) => {
    const m = servedMotion(r);
    return m === r.motionId ? r : { ...r, motionId: m };
  });
}

module.exports = { JP_VOICE_OFFSET, MOTIONS, EXCLUDED, REMAP, REMAP_MOTIONS, COPIED, SIGNATURE, copyId, servedBurstRows };
