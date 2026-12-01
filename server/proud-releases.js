// Proud Mode release schedule (I-354, docs/notes/mappe_storia.md#proud-mode): the WW batches of Proud quests from
// proud_releases.json (date of the official notice, last quest released). The server opens Proud Mode by the player's
// Story date, like the events: before 2017-01-26 nothing is released.
'use strict';
const BATCHES = Object.freeze(require('./proud_releases.json').batches.map((b) => Object.freeze({ ...b })));

// highest Proud quest released on `day` (ISO date, 'YYYY-MM-DD...'); 0 = Proud Mode not released yet
function releasedUpTo(day, batches = BATCHES) {
  const d = String(day || '').slice(0, 10);
  let last = 0;
  for (const b of batches) if (b.date <= d && b.last > last) last = b.last;
  return last;
}

module.exports = { BATCHES, releasedUpTo };
