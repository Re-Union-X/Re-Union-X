// Beginner Missions of the Proud / Proud+ Quests (I-348 part 5, user ruling 04-12-2026). Pure; wired in server.js (missionActive,
// missionState, the event quest clear), rows from make-beginner-missions.js.
// The original (notice 25826, «[Updated 09/19] Proud+ Quests are Ending!»): «We adjusted the Beginner Missions in the following
// manner with the update on Sep. 19, 2019. [Before] Complete event "Proud Quest" of all attributes x 1 / x 10 [After] Complete
// event "Tutorial" x 1 / x 6. Players that have completed the missions before the adjustment will not have to re-do them as they
// will be flagged as completed.»
// - conditionId 38 («Proud Quest» rows 1013 / 1014): one per clear of a quest of the Power / Speed / Magic Proud+ Quests
//   (EV-1518 / 1519 / 1517); conditionId 45 (the «Tutorial» rows 1035 / 1036): one per clear of a Tutorial Quest (EV-1523).
// - the player's Story day (the first day of the Shop week, as the Limited missions) picks the rows: before SWITCH_DAY the «Proud
//   Quest» rows, from it the «Tutorial» rows in their place. No Story day yet (a new player): the «Proud Quest» rows.
// - a «Tutorial» row starts as its «Proud Quest» row ended: reached when that one was reached, received when it was received.
'use strict';

const SWITCH_DAY = '2019-09-19';
const PROUD = new Set(['EV-1517', 'EV-1518', 'EV-1519']);
const TUTORIAL = new Set(['EV-1523']);
// mission conditionId -> counter name (server.js MISSION_COUNTER)
const MISSION_COUNTERS = { 38: 'proudEvent', 45: 'tutorialEvent' };
// the «Proud Quest» row -> the «Tutorial» row that replaces it
const REPLACED_BY = new Map([[1013, 1035], [1014, 1036]]);
const REPLACES = new Map([...REPLACED_BY].map(([a, b]) => [b, a]));

// is the row shown on this Story day (YYYY-MM-DD, or null)
function shownOn(rowId, storyDay) {
  const after = typeof storyDay === 'string' && storyDay >= SWITCH_DAY;
  if (REPLACED_BY.has(rowId)) return !after;
  if (REPLACES.has(rowId)) return after;
  return true;
}

// the mission counter of a clear of a quest of this census id (null: none)
function counterOf(censusId) {
  if (PROUD.has(censusId)) return 'proudEvent';
  if (TUTORIAL.has(censusId)) return 'tutorialEvent';
  return null;
}

// the state a «Tutorial» row starts from: {reached, received} of the row it replaces (missions: player.missions, goalOf(id) its
// target); null for any other row
function carried(rowId, missions, goalOf) {
  const from = REPLACES.get(rowId);
  if (!from) return null;
  const s = (missions || {})[from];
  if (!s) return { reached: false, received: false };
  return { reached: !!s.received || (Number(s.count) || 0) >= goalOf(from), received: !!s.received };
}

module.exports = { SWITCH_DAY, MISSION_COUNTERS, REPLACED_BY, shownOn, counterOf, carried };
