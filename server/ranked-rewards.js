// Ranked rewards (spec docs/superpowers/specs/2026-11-10-ranked-rewards-design.md, Events Part 8 Task 4).
// Mode-independent threshold logic: leaderboard brackets become per-event score thresholds. Pure functions: no I/O, no save;
// the caller saves the state and pays `due`. Thresholds and brackets are ordered lowest bracket -> top, same length.
//   threshold: { startRank, endRank, score, label, originalScore? }   (originalScore: the original border, shown only)
//   bracket:   { startRank, endRank, rewards: [{ type, id, num, skillId?, skillLv? }] }
// Options (I-352, the Swiftstriker time trials): { lower: true } = lower is better (a clear time: a threshold is reached when the
// result is <= its value, the best is the minimum, the values go DOWN towards the top); { field } = the threshold key read
// ('score' by default, 'time' for the time trials). Without options: higher is better on `score`, as the High Score Challenges.
'use strict';

const valueOf = (t, o = {}) => t[o.field || 'score'];
const reaches = (result, t, o = {}) => (o.lower ? result <= valueOf(t, o) : result >= valueOf(t, o));

// index of the highest threshold reached, -1 when none
function bracketOf(thresholds, result, o = {}) {
  for (let i = thresholds.length - 1; i >= 0; i--) if (reaches(result, thresholds[i], o)) return i;
  return -1;
}

// spec 4.4: bracket reached -> its best rank; below the lowest -> its upper bound; 1 only above the top threshold (or at it, lower
// is better: no time beats «at or under» the top one)
function shownRank(thresholds, result, o = {}) {
  const top = thresholds[thresholds.length - 1];
  if (top && (o.lower ? result <= valueOf(top, o) : result > valueOf(top, o))) return 1;
  const i = bracketOf(thresholds, result, o);
  return i < 0 ? thresholds[0].endRank : thresholds[i].startRank;
}

const keyOf = r => `${r.type}:${r.id}:${r.skillId == null ? '' : r.skillId}:${r.skillLv == null ? '' : r.skillLv}`;

// rewards of bracket newIndex minus those already paid with bracket paidIndex, item by item, never negative
function rewardsDue(brackets, paidIndex, newIndex) {
  if (newIndex <= paidIndex || newIndex < 0) return [];
  const paid = new Map();
  if (paidIndex >= 0) for (const r of brackets[paidIndex].rewards) paid.set(keyOf(r), (paid.get(keyOf(r)) || 0) + r.num);
  const out = [];
  for (const r of brackets[newIndex].rewards) {
    const num = r.num - (paid.get(keyOf(r)) || 0);
    if (num > 0) out.push(Object.assign({}, r, { num }));
  }
  return out;
}

// updates state[eventId] = { best, paidIndex }; paidIndex only moves up. Needs { thresholds, brackets } (4th parameter) to find the
// bracket, plus the options above (lower, field)
function record(state, eventId, result, { thresholds, brackets, lower = false, field } = {}) {
  const o = { lower, field };
  const cur = state[eventId] || { best: lower ? Infinity : -Infinity, paidIndex: -1 };
  const best = lower ? Math.min(cur.best, result) : Math.max(cur.best, result);
  const idx = bracketOf(thresholds, best, o);
  const due = rewardsDue(brackets, cur.paidIndex, idx);
  const paidIndex = Math.max(cur.paidIndex, idx);
  state[eventId] = { best, paidIndex };
  return { best, paidIndex, due };
}

module.exports = { bracketOf, shownRank, rewardsDue, record };
