// Buff / debuff stacking cap by Story (user 03-12-2026, fully original): the client reads it from master misc 312 (one symmetric cap for
// every buff type, clamped to [-v, +v]; read once per app process). Worldwide history: ±3 at launch (notice 19085), ±7 from version
// 2.0.0 of 2017-04-06 (notice 27489; story quests 571-600 came out that day), ±15 from version 3.1.0 of 2018-12-06 (notice 47831;
// story quests 811-815 the same day).
'use strict';
const MISC_ID = 312;
const STEPS = [[811, 15], [571, 7], [1, 3]];
// the cap for the player's highest story quest cleared (0 = none: the launch cap)
const capFor = (storyQuest) => (STEPS.find(([q]) => (Number(storyQuest) || 0) >= q) || STEPS[STEPS.length - 1])[1];
// the served misc rows with row 312 set to the cap
const servedMisc = (rows, storyQuest) => rows.map((r) => (r.miscId === MISC_ID ? { ...r, value: capFor(storyQuest) } : r));
module.exports = { MISC_ID, STEPS, capFor, servedMisc };
