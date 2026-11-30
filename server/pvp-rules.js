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

// ---- PvP setups (Part 2; spec «Battle loop», start rule user OK 30-11) ----
// state.decks[userKeybladeId] = userMedalId[] (0 = empty slot), separate from the normal decks. One medal per setup counts among the
// setups in play (kbIds: the week's selected Keyblades): an old week's setup of another Keyblade never locks a medal.
const PVP_DECK_BASE = 9000000;
const pvpDeckId = (userKeybladeId) => PVP_DECK_BASE + userKeybladeId;
// strongest first (attack), ties to the lower userMedalId
const byStrength = (medals) => medals.slice().sort((a, b) => b.attack - a.attack || a.userMedalId - b.userMedalId).map((m) => m.userMedalId);

function deckSetups(state, kbIds, { medals, normalDeck, slots }) {
  const owned = new Set(medals.map((m) => m.userMedalId));
  const ranked = byStrength(medals);
  const used = new Set();
  const out = {};
  for (const kb of kbIds) {
    const n = Math.max(1, slots(kb));
    const stored = Array.isArray(state.decks[kb]) ? state.decks[kb] : null;
    const fresh = !stored;
    const playerSaved = !!(state.saved && state.saved[kb]); // a 0 the player posted, not one the server filled (final review I1)
    const base = (fresh ? normalDeck(kb) : stored).slice(0, n).map(Number);
    const deck = Array.from({ length: n }, (_, i) => {
      const id = base[i] || 0;
      return id > 0 && owned.has(id) && !used.has(id) ? id : 0;
    });
    deck.forEach((id) => id && used.add(id));
    // refill: every dead or empty slot of a stored setup (a medal sold or used elsewhere), every slot of a fresh copy;
    // stored empty slots the player left empty stay empty only when the slot was 0 in the stored setup and is not the first
    for (let i = 0; i < n; i++) {
      if (deck[i]) continue;
      const wasEmpty = playerSaved && i < stored.length && !(base[i] > 0); // slots added by an evolve are filled
      if (wasEmpty && deck.some((x) => x)) continue;
      const pick = ranked.find((id) => !used.has(id));
      if (pick === undefined) break;
      deck[i] = pick; used.add(pick);
    }
    // filled slots first, zeros trailing (the client plays one turn per entry and never skips)
    const filled = deck.filter((x) => x);
    out[kb] = [...filled, ...Array(n - filled.length).fill(0)];
    state.decks[kb] = out[kb];
  }
  return out;
}

function saveSetups(state, posted, { medals, kbIds, slots }) {
  const owned = new Set(medals.map((m) => m.userMedalId));
  // only the Keyblades in play (final review I4); at most the Keyblade's slots (M1)
  posted = posted.filter((p) => !kbIds || kbIds.includes(Number(p.kbId)));
  const postedKb = new Set(posted.map((p) => Number(p.kbId)));
  const others = (kbIds || Object.keys(state.decks).map(Number)).filter((kb) => !postedKb.has(kb));
  const seen = new Set(others.flatMap((kb) => (state.decks[kb] || []).filter((x) => x > 0)));
  const next = {};
  for (const p of posted) {
    const ids = (p.medals || []).map(Number).slice(0, slots ? Math.max(1, slots(Number(p.kbId))) : 5);
    for (const id of ids) {
      if (!(id > 0)) continue;
      if (!owned.has(id)) return { ok: false, error: `medal ${id} not owned` };
      if (seen.has(id)) return { ok: false, error: `medal ${id} in two PvP setups` };
      seen.add(id);
    }
    next[Number(p.kbId)] = ids.map((id) => (id > 0 ? id : 0));
  }
  Object.assign(state.decks, next);
  state.saved ||= {};
  for (const kb of Object.keys(next)) state.saved[kb] = true;
  return { ok: true };
}

// kbIds: the setups the client was sent (final review I4); omitted = every stored setup
function removalsOf(state, userMedalIds, kbIds) {
  const gone = new Set(userMedalIds.map(Number));
  const out = [];
  for (const kb of Object.keys(state.decks).map(Number).filter((k) => !kbIds || kbIds.includes(k)).sort((a, b) => a - b)) {
    (state.decks[kb] || []).forEach((id, i) => { if (gone.has(id)) out.push({ userKeybladeId: kb, slotNumber: i + 1, isRemovePetBaseSlot: 0 }); });
  }
  return out;
}

module.exports = { TRIES_PER_DAY, newState, pickWeek, triesLeft, useTry, PVP_DECK_BASE, pvpDeckId, deckSetups, saveSetups, removalsOf };
