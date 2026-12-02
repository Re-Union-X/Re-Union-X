// Event calendar (Events Part 1, plan docs/superpowers/plans/2026-11-06-events-part1-framework.md Task 4, spec
// docs/superpowers/specs/2026-11-06-events-design.md): which event quests of game_data/events.json (make-events.js) are listed in
// the player's Shop week. Pure: the week is storyCtx() of server.js (shopFrom / shopTo), the rotation of the Shop, Special and
// raids, so there is no counter of its own.
// Rules (docs/notes/events.md, «Calendar»):
// - only entries with an evStage row (available: at least one served quest) are listed, and only their served quests;
// - every entry whose dates [start, end] overlap the Shop week is listed, all of them (unlike the weekly raids, no largest
//   overlap): an event that ran three weeks is listed in each of the three real weeks;
// - a short-window event (entry.days, a donor window under 12 h, make-events.js) is open its whole original day: listed on the
//   real weekday (Pacific) of a day of `days` that falls in the Shop week (calendar-util.weekDateAt), all day, closed the day
//   after; a quest with days of its own opens only on them. Without a real clock (nowMs) a short-window event is never listed;
// - a daily event (one quest per original day, 24 h windows, no `days`) is listed for its whole period with every served quest:
//   no weekday restriction (ruling of 06-11, «whole original period unless the record says otherwise»);
// - one card per original evStage row of an entry (Part 2 Task 5, currentCards): a row is listed in the weeks its own dates overlap;
// - an entry marked alwaysListed (make-events.js from event_config.json alwaysListed: the Tutorial Quests and the Training Stage,
//   user ruling 02-12-2026) is listed in every Shop week, before its start and after its end (the end of service), each built row.
'use strict';
const { weekTo, weekDateAt } = require('./calendar-util');
const timeWindows = require('./event-time-windows');

const served = (q) => q && q.served;
const listable = (e) => !!(e && e.available && e.evStageId && (e.stageIds || []).length);

// The served quests of an entry open now: a quest (or its entry) with `days` only on the Shop week's date of the real weekday.
// A quest with openFrom (Part 5 fix round 1: the Pt. 2 quests of EV-0929, dated from its Pt. 1 line) only in the Shop weeks that
// reach that date
function openQuests(entry, week = {}, nowMs) {
  // Events Part 10c: «open» time windows inside the day (event-time-windows.js): outside them nothing is listed
  if (entry && entry.timeWindows && !timeWindows.openNow(entry.timeWindows, nowMs)) return [];
  const to = week.shopFrom ? weekTo(week) : null;
  const quests = ((entry && entry.quests) || []).filter(served).filter((q) => !q.openFrom || !to || q.openFrom <= to);
  const hasDays = (x) => Array.isArray(x.days) && x.days.length;
  if (!hasDays(entry) && !quests.some(hasDays)) return quests;
  const today = weekDateAt(week, nowMs);
  if (!today) return [];
  if (hasDays(entry) && !entry.days.includes(today)) return [];
  return quests.filter((q) => !hasDays(q) || q.days.includes(today));
}

// One card per original evStage row (Part 2 Task 5, make-events.js entry `rows`): the built rows of an entry, each with its own
// dates, days and served quests; an entry without rows (an index before Task 5) is one row, the entry itself.
const builtRows = (e) => (Array.isArray(e.rows) && e.rows.length
  ? e.rows.filter((r) => r.available && (r.stageIds || []).length)
  : [{ evStageId: e.evStageId, start: e.start, end: e.end, days: e.days, eventType: e.eventType, stageIds: e.stageIds || [] }]);
// the served quests of one row of the entry open now (its days, then the quests' own days, as openQuests)
function rowQuests(entry, row, week = {}, nowMs) {
  const ids = new Set(row.stageIds || []);
  return openQuests({ days: row.days, timeWindows: entry && entry.timeWindows, quests: ((entry && entry.quests) || []).filter((q) => ids.has(q.stageId)) }, week, nowMs);
}

// The cards listed in the Shop week {shopFrom, shopTo} at the real moment nowMs, in index and row order: [{entry, row, quests}]
// for every built row whose dates overlap the week with an open quest
function currentCards(index, week = {}, nowMs) {
  const { shopFrom } = week;
  if (!shopFrom) return [];
  const to = weekTo(week), out = [];
  for (const e of ((index && index.entries) || []).filter(listable)) {
    const mine = [];
    for (const row of builtRows(e)) {
      const start = row.start || e.start, end = row.end || row.start || e.end || e.start;
      // Task B (user ruling 02-12-2026): an alwaysListed entry (the beginner events) is listed in every Shop week, its dates aside
      if (!e.alwaysListed && (!start || start > to || end < shopFrom)) continue;
      const quests = rowQuests(e, row, week, nowMs);
      if (quests.length) mine.push({ entry: e, row, quests });
    }
    // cumulative day rows (I-344 Part B, EV-0728): a row whose quests a later row of the week also lists is left out
    out.push(...(e.cumulativeRows ? cumulativeCards(mine) : mine));
  }
  return out;
}

// The cards of a cumulativeRows entry (in row order) that no later card covers: a card is dropped only when its quests are a subset
// of a later card's (I-344 Part E ruling R-E8). EV-0728's day rows (each lists every quest of the rows before it) keep the last one;
// EV-1300's Round 1 row and the first Round 2 row of the same week (other quests) are both kept.
function cumulativeCards(cards) {
  const ids = (c) => (c.quests || []).map((q) => q.stageId);
  return cards.filter((c, i) => !cards.slice(i + 1).some((d) => { const later = new Set(ids(d)); return ids(c).every((s) => later.has(s)); }));
}

// The entries listed in the Shop week {shopFrom, shopTo} at the real moment nowMs (one card or more), in index order
function currentEntries(index, week = {}, nowMs) {
  const seen = new Set();
  return currentCards(index, week, nowMs).map((c) => c.entry).filter((e) => !seen.has(e) && seen.add(e));
}

module.exports = { currentEntries, currentCards, cumulativeCards, openQuests, rowQuests, builtRows, listable };
