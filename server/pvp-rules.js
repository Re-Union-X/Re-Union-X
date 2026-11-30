// PvP rules (PvP Part 1 Task 2; plan docs/superpowers/plans/2026-11-30-pvp.md, spec docs/superpowers/specs/2026-11-30-pvp-design.md).
// Pure: the caller passes the player's PvP state (player.pvp, created by newState) and the clock indexes.
// - pickWeek: one original week per game week (clock.weekIndex). A week qualifies when the player owns every series of
//   holdKeyblade[0 .. validHoldKeyblade-1] and its startTime date is not later than the story content date (spec decisions 1 and
//   11). The next qualifying week after the last one picked, in startTime order, cycling round; stored per game week, so it never
//   changes inside one (a Keyblade gained or a story step mid-week counts from the next game week).
// - Tries: TRIES_PER_DAY per fake-clock day (clock.dayIndex); no +5 pack (spec non-goal).
'use strict';

const TRIES_PER_DAY = 5;
const KEEP = 8; // game weeks / days kept in the state
const NO_WEEK = 0; // state.weeks value of a game week with no playable week

const newState = () => ({ weeks: {}, lastPvpId: 0, days: {}, wins: {}, points: {}, decks: {} });

const byStart = (a, b) => a.pvp.startTime.localeCompare(b.pvp.startTime) || a.pvp.pvpId - b.pvp.pvpId;
const required = (w) => w.pvp.holdKeyblade.slice(0, w.pvp.validHoldKeyblade);
const qualifies = (w, ownedSeries, storyDate, seriesOf) => w.pvp.startTime.slice(0, 10) <= storyDate && required(w).every((id) => ownedSeries.has(seriesOf(id)));

function prune(map, from) {
  for (const k of Object.keys(map)) if (Number(k) < from) delete map[k];
}

// seriesOf: holdKeyblade keybladeId -> series (keyblade.category); ownedSeries holds the series of the player's Keyblades
function pickWeek(weeks, state, { weekIndex, ownedSeries, storyDate, seriesOf = (id) => id }) {
  const sorted = weeks.slice().sort(byStart);
  const stored = state.weeks[weekIndex];
  if (stored === NO_WEEK) return null;                 // an «off» game week stays off (the client caches the masters per revision)
  if (stored !== undefined) {
    const w = sorted.find((x) => x.pvp.pvpId === stored);
    if (w) return w;
  }
  const ok = sorted.filter((w) => qualifies(w, ownedSeries, storyDate, seriesOf));
  if (!ok.length) {
    state.weeks[weekIndex] = NO_WEEK;
    prune(state.weeks, weekIndex - KEEP + 1);
    return null;
  }
  const lastPos = sorted.findIndex((w) => w.pvp.pvpId === state.lastPvpId);
  const next = ok.find((w) => sorted.indexOf(w) > lastPos) || ok[0];
  state.weeks[weekIndex] = next.pvp.pvpId;
  state.lastPvpId = next.pvp.pvpId;
  prune(state.weeks, weekIndex - KEEP + 1);
  return next;
}

const triesLeft = (state, dayIndex) => Math.max(0, TRIES_PER_DAY - (state.days[dayIndex] || 0));

function useTry(state, dayIndex) {
  if (triesLeft(state, dayIndex) <= 0) return false;
  state.days[dayIndex] = (state.days[dayIndex] || 0) + 1;
  prune(state.days, dayIndex - KEEP + 1);
  return true;
}

module.exports = { TRIES_PER_DAY, newState, pickWeek, triesLeft, useTry };
