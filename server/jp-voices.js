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
// + 100000: the Medal detail voices (10-12-2026) change the served medal table too
const SIGNATURE = 1 + REMAP.size * 1000 + EXCLUDED.size * 10 + MOTIONS.length + 100000;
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

// Medal detail voice (user 10-12-2026: in JP the Medal detail played the medal's voice line when it opened; benched: the
// worldwide client plays medal.voice, an audio id, the same way). The voice of a JP animation is its own sound
// audio/5030xxxx7.akb (JP motion 1xxxx6 -> 5030xxxx7; JP-only 31086 -> 503031087), in the resources with the copies.
// Only the 1xxxx6 / 31086 animations have that own voice file (matched by audio with Roboloid's voice box); 10655, 10656 and
// 10686 cite a single unidentified sound: no detail voice (null).
const NO_DETAIL_VOICE = new Set([10655, 10656, 10686]);
const voiceOf = (m) => (NO_DETAIL_VOICE.has(m) ? null : 503000000 + (m < 20000 ? m - 10000 : m) + 1);

/** medal rows as served: on -> a medal whose special plays a JP voice gets that voice as its detail voice; off -> same array.
 *  burstRows: the master burst rows (as stored, before servedBurstRows) */
function servedMedalRows(rows, burstRows, on) {
  if (!on) return rows;
  const byBurst = new Map();
  for (const b of burstRows) {
    const m = servedMotion(b);
    const v = m !== b.motionId ? voiceOf(m - JP_VOICE_OFFSET) : null;
    if (v) byBurst.set(b.burstId, v);
  }
  return rows.map((r) => (byBurst.has(r.burstId) && !r.voice ? { ...r, voice: byBurst.get(r.burstId) } : r));
}

module.exports = { JP_VOICE_OFFSET, MOTIONS, EXCLUDED, REMAP, REMAP_MOTIONS, COPIED, SIGNATURE, copyId, voiceOf, servedBurstRows, servedMedalRows };
