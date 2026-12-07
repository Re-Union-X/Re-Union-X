// Union Cross schedule (I-056): which multi row the Story day shows, and which stage a played row picks.
// Pure module. Times are 'YYYY-MM-DD HH:MM:SS' of the original calendar, compared as given (no timezone conversion).
'use strict';

const DAY = 86400000;
const toMs = (s) => Date.parse(String(s).replace(' ', 'T').replace(/Z?$/, 'Z'));
const todMin = (s) => Number(s.slice(11, 13)) * 60 + Number(s.slice(14, 16));

const flat = (events) => {
  const out = [];
  for (const event of events) for (const row of event.rows || []) out.push({ event, row, s: toMs(row.start), e: toMs(row.end) });
  return out;
};
const gap = (x, t) => (t < x.s ? x.s - t : t > x.e ? t - x.e : 0);
const nearest = (list, t) => {
  let best = null; let bd = Infinity;
  for (const x of list) { const d = gap(x, t); if (d < bd) { bd = d; best = x; } }
  return best;
};

// time-of-day match inside one event: the row whose daily window holds the minute, else the circularly nearest edge
const byTimeOfDay = (event, minute) => {
  let best = null; let bd = Infinity;
  for (const row of event.rows) {
    const s = todMin(row.start); const e = todMin(row.end);
    const long = toMs(row.end) - toMs(row.start) >= DAY - 60000;
    const inside = long || (s <= e ? minute >= s && minute <= e : minute >= s || minute <= e);
    let d = 0;
    if (!inside) {
      const circ = (a, b) => { const x = Math.abs(a - b); return Math.min(x, 1440 - x); };
      d = Math.min(circ(minute, s), circ(minute, e));
    }
    if (d < bd) { bd = d; best = row; }
  }
  return best;
};

// A kept (past) event replayed on the Story day: the row its original calendar had at the same weekday and minute (user 07-12: one
// event = all its banners; the Expert banner only in its Bonus Time half hours, the 2017 daily banners each on their own day),
// trying each week of the event from the first; none (a gap) -> the time-of-day match
const byCalendar = (event, storyDay, minute) => {
  if (!storyDay) return null;
  const d0 = toMs(`${storyDay} 00:00:00`);
  if (!Number.isFinite(d0)) return null;
  const weekday = (new Date(d0).getUTCDay() + 6) % 7;
  const rows = event.rows.map((row) => ({ row, s: toMs(row.start), e: toMs(row.end) }));
  const first = Math.min(...rows.map((x) => x.s)), last = Math.max(...rows.map((x) => x.e));
  const monday0 = first - (((new Date(first).getUTCDay() + 6) % 7) * DAY) - (first % DAY);
  for (let mon = monday0; mon <= last; mon += 7 * DAY) {
    const t = mon + weekday * DAY + minute * 60000;
    const hit = rows.find((x) => x.s <= t && t <= x.e);
    if (hit) return hit.row;
  }
  return null;
};

// keptBanner (user 07-12, not original): one banner of the kept event kept on its own: the panel always shows that banner, whatever
// the day (its rows: row.banner, the event's key when untagged); several rows: the time-of-day match among them
const bannerRows = (event, banner) => (event.rows || []).filter((r) => (r.banner || event.eventKey) === banner);
function shownRow(events, { storyDay, minuteOfDay, keptKey, keptBanner }) {
  if (!events || !events.length) return null;
  if (keptKey) {
    // a merged event answers to any of its banner keys (a save that kept a banner before the merge)
    const kept = events.find((e) => (e.eventKey === keptKey || (e.banners || []).includes(keptKey)) && e.rows && e.rows.length);
    if (kept && keptBanner) {
      const rows = bannerRows(kept, keptBanner);
      if (rows.length) return { event: kept, row: rows.length === 1 ? rows[0] : byTimeOfDay({ rows }, minuteOfDay) };
    }
    if (kept) return { event: kept, row: byCalendar(kept, storyDay, minuteOfDay) || byTimeOfDay(kept, minuteOfDay) };
  }
  const hh = String(Math.floor(minuteOfDay / 60)).padStart(2, '0');
  const mm = String(minuteOfDay % 60).padStart(2, '0');
  const t = toMs(`${storyDay} ${hh}:${mm}:00`);
  const all = flat(events);
  const hit = all.find((x) => x.s <= t && t <= x.e);
  if (hit) return { event: hit.event, row: hit.row };
  // Story week Mon..Sun containing the day
  const d0 = toMs(`${storyDay} 00:00:00`);
  const monday = d0 - ((new Date(d0).getUTCDay() + 6) % 7) * DAY;
  const weekEnd = monday + 7 * DAY;
  const week = all.filter((x) => x.s < weekEnd && x.e >= monday);
  let pick = week.length ? nearest(week, t) : null;
  if (!pick) {
    const first = all.reduce((a, b) => (b.s < a.s ? b : a));
    const last = all.reduce((a, b) => (b.e > a.e ? b : a));
    pick = d0 < first.s ? first : d0 >= last.e ? last : nearest(all, t);
  }
  return { event: pick.event, row: pick.row };
}

// weight picks the slot (0 never); uniform among the served ids of its range
function pickStage(row, rnd, servedIds) {
  const slots = [];
  for (let i = 0; i < row.weight.length; i++) {
    const w = row.weight[i];
    if (!(w > 0)) continue;
    const ids = servedIds.filter((id) => id >= row.stageStartId[i] && id <= row.stageEndId[i]);
    if (ids.length) slots.push({ w, ids });
  }
  if (!slots.length) return null;
  const total = slots.reduce((a, s) => a + s.w, 0);
  let r = rnd() * total;
  let slot = slots[slots.length - 1];
  for (const s of slots) { if (r < s.w) { slot = s; break; } r -= s.w; }
  const k = Math.min(slot.ids.length - 1, Math.floor(rnd() * slot.ids.length));
  return slot.ids[k];
}

module.exports = { shownRow, pickStage, byCalendar, byTimeOfDay, bannerRows };
