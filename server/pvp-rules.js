// PvP rules (PvP Part 1 Task 2; plan docs/superpowers/plans/2026-11-30-pvp.md, spec docs/superpowers/specs/2026-11-30-pvp-design.md).
// Pure: the caller passes the player's PvP state (player.pvp, created by newState) and the clock indexes.
// - pickWeek: one original week per game week (clock.weekIndex). A week qualifies when the player owns every series of
//   holdKeyblade[0 .. validHoldKeyblade-1] and its startTime date is not later than the story content date (spec decisions 1 and
//   11). The next qualifying week after the last one picked, in startTime order, cycling round; stored per game week, so it never
//   changes inside one (a Keyblade gained or a story step mid-week counts from the next game week).
// - Tries: TRIES_PER_DAY per fake-clock day (clock.dayIndex), +VIP_TRIES_BONUS while the VIP benefit is active (spec decision 12:
//   the VIP benefit stands for the Weekly Jewels Extravaganza pass, which gave +5 tries). VIP is read at each call.
// - Battle (Part 3, plan docs/superpowers/plans/2026-11-30-pvp-part3.md): startBattle uses a try and records state.battle;
//   clearBattle closes it once (a second clear, or one with no battle, counts nothing and answers state.lastClear). Points
//   (WIN_POINTS / OTHER_POINTS) and wins count to the game week the battle STARTED in. scoreRowsDue pays each point row once per
//   game week (state.paid).
'use strict';

const TRIES_PER_DAY = 5;
const KEEP = 8; // game weeks / days kept in the state
const NO_WEEK = 0; // state.weeks value of a game week with no playable week
const VIP_TRIES_BONUS = 5;
const WIN_POINTS = 100, OTHER_POINTS = 10; // win: the original «100 Obtained points!» (user 01-12); loss / draw ours

const newState = () => ({ weeks: {}, lastPvpId: 0, days: {}, wins: {}, points: {}, decks: {}, pets: {}, played: {}, paid: {}, battle: null, battleSeq: 0, lastClear: null });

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

const triesPerDay = (vip) => TRIES_PER_DAY + (vip ? VIP_TRIES_BONUS : 0);
const triesLeft = (state, dayIndex, vip = false) => Math.max(0, triesPerDay(vip) - (state.days[dayIndex] || 0));

function useTry(state, dayIndex, vip = false) {
  if (triesLeft(state, dayIndex, vip) <= 0) return false;
  state.days[dayIndex] = (state.days[dayIndex] || 0) + 1;
  prune(state.days, dayIndex - KEEP + 1);
  return true;
}

// ---- Battle (Part 3) ----
function startBattle(state, { dayIndex, weekIndex, vsUserId, pvpId, vip = false }) {
  if (!useTry(state, dayIndex, vip)) return { ok: false, why: `no tries left on day ${dayIndex}` };
  // a pending battle never cleared is replaced: its try stays used (leaving a battle costs the try, as in the original)
  state.battleSeq = (state.battleSeq || 0) + 1;
  state.battle = { weekIndex, pvpId, vsUserId, n: state.battleSeq };
  return { ok: true };
}

const NO_CLEAR = Object.freeze({ counted: false, status: 2, weekIndex: -1, points: 0, wins: 0, gained: 0 });
function clearBattle(state, resultType) {
  const b = state.battle;
  if (!b) return { ...(state.lastClear || NO_CLEAR), counted: false };
  const rt = Number(resultType);
  const status = rt === 1 ? 1 : rt === 2 ? 2 : 3;
  const gained = status === 1 ? WIN_POINTS : OTHER_POINTS;
  const w = b.weekIndex;
  for (const k of ['points', 'wins', 'played']) state[k] ||= {};
  state.points[w] = (state.points[w] || 0) + gained;
  if (status === 1) state.wins[w] = (state.wins[w] || 0) + 1;
  state.played[w] = (state.played[w] || 0) + 1;
  for (const k of ['points', 'wins', 'played']) prune(state[k], w - KEEP + 1);
  const out = { counted: true, status, weekIndex: w, points: state.points[w], wins: state.wins[w] || 0, gained };
  state.lastClear = out;
  state.battle = null;
  return { ...out };
}

// rows: the week's pvpScoreReward rows; returns the reached ones not paid yet (score order). The caller records each row with
// markPaid once its presents are delivered (final review I2: a failed delivery is retried at the next clear, never lost)
function scoreRowsDue(state, weekIndex, rows) {
  const paid = (state.paid || {})[weekIndex] || [];
  const pts = (state.points || {})[weekIndex] || 0;
  return rows.filter((r) => r.score <= pts && !paid.includes(r.scoreRewardId)).sort((a, b) => a.score - b.score);
}
function markPaid(state, weekIndex, scoreRewardId) {
  state.paid ||= {};
  const paid = (state.paid[weekIndex] ||= []);
  if (!paid.includes(scoreRewardId)) paid.push(scoreRewardId);
  prune(state.paid, weekIndex - KEEP + 1);
}

// ---- rank and prize bracket (Part 5) ----
// WW ran one ladder of absolute ranks (rules notice N40727: a win swaps ranks with a higher opponent) and paid the week's prize
// brackets by rank down to 100,000. Single player: one virtual rank from the week's wins, the same number on the screens and
// for the prize. Geometric like the brackets (1 / 10 / 100 / 1,000 ...), from 100,000th at 0 wins to the end of the week's top
// bracket at 33 wins of 35 battles (spec: the top prize needs almost every battle won), still improving after it.
const NUM_PARTICIPANT = 100000;
const TOP_WINS = 33;
function rankOf(wins, top = 1) {
  const f = (wins || 0) / TOP_WINS;
  return Math.min(NUM_PARTICIPANT, Math.max(1, Math.ceil(top ** f * NUM_PARTICIPANT ** (1 - f))));
}
// finished game weeks still to pay (Part 5 Task 3): before `current`, from state.settledBefore on (weeks settle in order, so one
// number marks them; a battle cleared late counts to a week already paid and never pays it again), with a battle played and a
// PvP week picked. Old saves without settledBefore pay every week they still hold.
function weeksToSettle(state, current) {
  const from = Number.isInteger(state.settledBefore) ? state.settledBefore : -Infinity;
  return Object.keys(state.played || {}).map(Number)
    .filter((w) => w >= from && w < current && state.played[w] > 0 && state.weeks[w] && state.weeks[w] !== NO_WEEK)
    .sort((a, b) => a - b);
}
// ---- PvP missions by period (Part 5 Task 5) ----
// the mission ids shown with a live PvP week of that original start (null: no week = the Daily 2001-2003 as before):
// Daily 1 / 2 / 3 times = 30 Jewels each until 2020-10-12, then one Daily 1 time = 100 Jewels (N70277); weekly Limited
// 15 / 30 times = Silver Ticket each from 2018-09-18 (N44735), Blue Fairy LV 8 / Platinum Ticket from 2019-03-12 (N51102),
// deleted on 2020-10-13 (N70278). Rows written by make-pvp missionRows.
const OLD_DAILY = [2001, 2002, 2003];
const PVP_MISSIONS = new Set([...OLD_DAILY, 2901, 4901, 4902, 4903, 4904]);
const PVP_WEEKLY = new Set([4901, 4902, 4903, 4904]);
function pvpMissionIds(weekStart) {
  const d = weekStart ? String(weekStart).slice(0, 10) : null;
  if (!d) return new Set(OLD_DAILY);
  if (d >= '2020-10-12') return new Set([2901]);
  if (d >= '2019-03-12') return new Set([...OLD_DAILY, 4903, 4904]);
  if (d >= '2018-09-18') return new Set([...OLD_DAILY, 4901, 4902]);
  return new Set(OLD_DAILY);
}
// end rank of the week's top bracket (the one from 1st); 1 without brackets
const topEnd = (brackets) => (brackets.find((b) => b.startRank === 1) || { endRank: 1 }).endRank;
// the week's bracket holding a rank (rankingReward rows {startRank, endRank}); null past the last one
const bracketOf = (brackets, rank) => brackets.find((b) => b.startRank <= rank && rank <= b.endRank) || null;
// fewest wins reaching each bracket, from the lowest prize up (for the Notice); a bracket no wins count lands in is left out
function cutoffs(brackets) {
  const top = topEnd(brackets), out = [];
  for (const b of brackets.slice().sort((x, y) => y.startRank - x.startRank)) {
    for (let w = 0; w <= TOP_WINS; w++) {
      const r = rankOf(w, top);
      if (r <= b.endRank) { if (r >= b.startRank) out.push({ rankingRewardId: b.rankingRewardId, startRank: b.startRank, endRank: b.endRank, wins: w }); break; }
    }
  }
  return out;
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
      // I-499: not the Medal the player has just unequipped (an emptied setup took its strongest Medal, the same one, back)
      const out1 = Number((state.unequipped || {})[kb]) || 0;
      const pick = ranked.find((id) => !used.has(id) && id !== out1) ?? ranked.find((id) => !used.has(id));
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
  // the pet 6th slot (petBaseSlotMedal of the POST, I-369): owned, never a medal of a setup nor another Keyblade's pet slot
  const pets = {};
  const petSeen = new Set([...seen, ...others.map((kb) => Number((state.pets || {})[kb]) || 0).filter((x) => x > 0)]);
  for (const p of posted) {
    if (p.pet === undefined || p.pet === null) continue;
    const id = Number(p.pet) || 0;
    // a bad pet slot never blocks the medals: it is stored empty
    const ok = id > 0 && owned.has(id) && !petSeen.has(id);
    if (ok) petSeen.add(id);
    pets[Number(p.kbId)] = ok ? id : 0;
  }
  Object.assign(state.decks, next);
  state.pets = Object.assign(state.pets || {}, pets);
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
    // the PvP pet 6th slot (I-038: the popup shows slot 5 when isRemovePetBaseSlot is set; slotNumber 6 is ours)
    if (gone.has(Number((state.pets || {})[kb]) || 0)) out.push({ userKeybladeId: kb, slotNumber: 6, isRemovePetBaseSlot: 1 });
  }
  return out;
}

// POST /user/medal/remove (I-038): the medal leaves every PvP setup and pet slot; a touched setup counts as saved by the player,
// so deckSetups does not refill the emptied slot with the same medal at the next /pvp/keyblade (the client asks it right after)
function removeMedalFrom(state, userMedalId) {
  const id = Number(userMedalId);
  for (const kb of Object.keys(state.decks || {})) {
    const d = state.decks[kb] || [];
    if (!d.some((x) => Number(x) === id)) continue;
    state.decks[kb] = d.map((x) => (Number(x) === id ? 0 : x));
    (state.saved ||= {})[kb] = true;
    (state.unequipped ||= {})[kb] = id;
  }
  for (const kb of Object.keys(state.pets || {})) if (Number(state.pets[kb]) === id) state.pets[kb] = 0;
}

// Optional in-process weekly ladder. Membership and snapshots come from the calling player route, not the request body.
function createSharedLadder(weeks = new Map()) {
  const week = (key) => {
    if (!weeks.has(key)) weeks.set(key, { entries: new Map(), outcomes: new Map() });
    return weeks.get(key);
  };
  const get = (key, id) => week(key).entries.get(id);
  const ordered = (key) => [...week(key).entries.values()].sort((a, b) => a.rank - b.rank);
  return {
    enter(key, id, candidate) {
      const entries = week(key).entries, previous = entries.get(id);
      const row = { ...structuredClone(candidate), id, rank: previous?.rank ?? entries.size + 1, point: previous?.point ?? 0 };
      entries.set(id, row);
    },
    rows: (key) => structuredClone(ordered(key)),
    rank: (key, id) => get(key, id)?.rank,
    count: (key) => week(key).entries.size,
    record(key, attackerId, defenderId, seq, status, point) {
      const a = get(key, attackerId), d = defenderId === null ? null : get(key, defenderId);
      const outcomes = week(key).outcomes, resultKey = `${attackerId}:${seq}`;
      if (!a || (defenderId !== null && (!d || d === a)) || outcomes.has(resultKey)) return;
      if (status === 1 && d && d.rank < a.rank) [a.rank, d.rank] = [d.rank, a.rank];
      a.point = point;
      outcomes.set(resultKey, { attackerId, defenderId, status, point, rank: a.rank });
    },
    results: (key) => structuredClone([...week(key).outcomes.values()]),
  };
}

module.exports = { createSharedLadder, TRIES_PER_DAY, VIP_TRIES_BONUS, WIN_POINTS, OTHER_POINTS, newState, pickWeek, triesPerDay, triesLeft, useTry,
  startBattle, clearBattle, scoreRowsDue, markPaid, NUM_PARTICIPANT, rankOf, topEnd, bracketOf, cutoffs, weeksToSettle, PVP_MISSIONS, PVP_WEEKLY, pvpMissionIds, PVP_DECK_BASE, pvpDeckId, deckSetups, saveSetups, removalsOf, removeMedalFrom };
