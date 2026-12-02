// Swiftstriker Championships (I-352, user rulings 02-12-2026; research docs/notes/events.md «I-352: Swiftstriker time ranking»).
// One player: the original time ranking (the fastest clear of all players) becomes time thresholds (server/ranked-rewards.js with
// lower is better), read from the `timeTrial` block of the event's index entry (make-events.js from server/time_trials.json:
// {run, name, stageIds, brackets, thresholds} lowest bracket -> top, times in hundredths of a second going down).
// The clear time is /stage/clear conditions["37_0"]: (int)(the battle clock in seconds x 100), the client's own MM'SS''cc counter.
// A ticket-skipped clear (no battle) and a value outside 1..360000 (the client caps its clock at 3600 s) never count.
// State: player.swift = { [censusId]: { best, paidIndex } } (absent = never played). A kept (Event Catalog) or later play of the
// same event counts for the same record. Delivery (ruling 4): each newly reached bracket pays the difference from the bracket
// already paid (rewardsDue) into the Presents, text «Swiftstriker Championship #n: <bracket>», once per event. No Rankings screen and
// no result popup: the client has none for times; the event's Details page shows the best time and the thresholds (event-pages.js).
'use strict';
const ranked = require('./ranked-rewards');
const { bracketText } = require('./routes-hsc');

const TIME_KEY = '37_0';
const TIME_MAX = 360000;
const OPTS = { lower: true, field: 'time' };

// the clear time of a /stage/clear conditions object, in hundredths, or null when it is missing or out of range
function clearTime(conditions) {
  const v = conditions && typeof conditions === 'object' ? conditions[TIME_KEY] : undefined;
  const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  return Number.isFinite(n) && n > 0 && n <= TIME_MAX ? Math.round(n) : null;
}
// hundredths -> the client's clock text: 1'40''77, 25''47 (minutes only when there are some)
function timeText(h) {
  const n = Math.max(0, Math.round(Number(h) || 0)), m = Math.floor(n / 6000), s = Math.floor((n % 6000) / 100), c = n % 100;
  const p2 = (x) => String(x).padStart(2, '0');
  return `${m ? `${m}'${p2(s)}` : String(s)}''${p2(c)}`;
}

function routesSwift({ player, entryOfStage, addPresent, log = console.log }) {
  // the time-trial entry of a stage: an index entry with a timeTrial block that lists this stage, else null
  const trialOf = (stageId) => {
    const e = entryOfStage(Number(stageId)), t = e && e.timeTrial;
    return t && (t.thresholds || []).length && (t.brackets || []).length === t.thresholds.length && (t.stageIds || []).includes(Number(stageId)) ? e : null;
  };
  const pay = (r, text) => addPresent(r.type, r.id || 0, r.num, text, r.skillId || undefined, r.skillLv || undefined);

  // /stage/clear of an event quest: -> {best, paidIndex, due} when the clear counted, null otherwise. The caller saves.
  function onClear(stageId, conditions, skipped = false) {
    const e = trialOf(stageId);
    if (!e || skipped) return null;
    const time = clearTime(conditions);
    if (time === null) { log(`[swift] ${e.censusId}: clear time ${JSON.stringify(conditions && conditions[TIME_KEY])} out of range: not counted`); return null; }
    const cid = e.censusId, t = e.timeTrial, cur = ((player.swift || {})[cid]) || null;
    const tmp = { [cid]: cur ? { best: cur.best, paidIndex: cur.paidIndex } : { best: Infinity, paidIndex: -1 } };
    const r = ranked.record(tmp, cid, time, { thresholds: t.thresholds, brackets: t.brackets, ...OPTS });
    (player.swift ||= {})[cid] = { best: r.best, paidIndex: r.paidIndex };
    if (r.paidIndex > (cur ? cur.paidIndex : -1)) {
      const text = `${t.name || `Swiftstriker Championship #${t.run}`}: ${bracketText(t.brackets[r.paidIndex])}`;
      for (const x of r.due) pay(x, text);
      log(`[swift] ${cid}: time ${timeText(time)}, best ${timeText(r.best)}: bracket ${bracketText(t.brackets[r.paidIndex])} paid (${r.due.map((x) => `type ${x.type} id ${x.id || 0} x${x.num}`).join(', ') || 'nothing new'})`);
    } else log(`[swift] ${cid}: time ${timeText(time)}, best ${timeText(r.best)}`);
    return r;
  }
  // the best time of an event (censusId) in hundredths, or null
  const bestOf = (cid) => { const x = (player.swift || {})[cid]; return x && Number.isFinite(x.best) ? x.best : null; };

  return { onClear, bestOf, isTimeTrialStage: (id) => !!trialOf(id) };
}

module.exports = routesSwift;
module.exports.clearTime = clearTime;
module.exports.timeText = timeText;
module.exports.TIME_MAX = TIME_MAX;
module.exports.OPTS = OPTS;
