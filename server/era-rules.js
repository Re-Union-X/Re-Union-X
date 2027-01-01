// I-588, bonus for a beaten enemy of a High Score Challenge (docs/notes/events.md «Kill bonus»): the constants battleMisc 131 / 132
// changed between 5 October and 2 November 2018. The table is one for the whole game, so the challenge that is open decides: the kept
// one, else the one of the Story week.
'use strict';

const KILL_BONUS_END = '2018-11-02';
const EARLY_KILL_BONUS = new Map([[131, 1000], [132, 20000]]); // the 2016 master

// open: [{start, kept}] of the High Score Challenges listed now
function earlyKillBonus(open) {
  const one = open.find((e) => e.kept) || open[0];
  return !!one && String(one.start).slice(0, 10) < KILL_BONUS_END;
}
const battleMiscRows = (rows) => rows.map((r) => (EARLY_KILL_BONUS.has(r.battleMiscId) ? { ...r, value: EARLY_KILL_BONUS.get(r.battleMiscId) } : r));

module.exports = { earlyKillBonus, battleMiscRows, KILL_BONUS_END };
