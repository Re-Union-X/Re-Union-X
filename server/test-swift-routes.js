// Swiftstriker Championships (I-352, server/routes-swift.js): the clear time of /stage/clear conditions["37_0"] (hundredths of a
// second) against the time thresholds of the entry's timeTrial block (lower is better), the bracket difference into the Presents,
// skipped and out-of-range clears never counted, the re-clear idempotent; then the wiring of server.js on a fixture index.
// Synthetic fixtures only. Dates: 2026-11-03 is a Tuesday, 20:00 UTC = 12:00 PST.
//   node server/test-swift-routes.js
'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const routesEvents = require('./routes-events');
const routesSwift = require('./routes-swift');

const TUE = Date.parse('2026-11-03T20:00:00Z');
const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
const S1 = 4009901, ST = 4009921, SH = 4009922;
const stageRow = (stageId, extra = {}) => ({ stageId, stageKind: 2, useAp: 5, stageBinId: 0, validSubmission: 1, submissionRewardType: [4, 0, 0], submissionItemId: [0, 0, 0],
  submissionItemNum: [10, 0, 0], submissionSkillId: [0, 0, 0], validClearGetItem: 0, clearGetItemType: [], clearGetItemId: [], clearGetItemNum: [], ...extra });
const quest = (stageId, extra = {}) => ({ stageId, ap: 5, served: true, status: 'served', ...extra });
// the timeTrial block as make-events.js writes it: brackets and thresholds lowest bracket -> top, times going down; SH is a quest of
// the same event that is not a time trial (EV-0931: the Hades Cup rounds beside the Swiftstrike Time Trial)
const ttBlock = () => ({ run: 4, name: 'Swiftstriker Championship #4', source: 'test', stageIds: [ST],
  brackets: [{ startRank: 1001, endRank: 5000, rewards: [{ type: 2, id: 0, num: 300 }] }, { startRank: 101, endRank: 1000, rewards: [{ type: 2, id: 0, num: 500 }] },
    { startRank: 1, endRank: 1, rewards: [{ type: 7, id: 12430, num: 1, name: 'Title: Swiftstrike 4 Ace' }, { type: 2, id: 0, num: 500 }] }],
  thresholds: [{ startRank: 1001, endRank: 5000, time: 7039, label: 'original', originalTime: 7039 }, { startRank: 101, endRank: 1000, time: 6948, label: 'interpolated', originalTime: 6308 },
    { startRank: 1, endRank: 1, time: 6308, label: 'scaled', originalTime: 3010 }] });
const INDEX = () => ({ entries: [
  { censusId: 'E-1', evStageId: 29901, name: 'Plain Event', start: '2019-04-01', end: '2019-04-14', stageIds: [S1], available: true, quests: [quest(S1)] },
  { censusId: 'T-4', evStageId: 29921, name: 'Swiftstriker Championship! #4', start: '2019-04-08', end: '2019-04-14', stageIds: [SH, ST], available: true, quests: [quest(SH), quest(ST)], timeTrial: ttBlock() },
] });

function world() {
  const w = { presents: [], logs: [], player: { name: 'Prova' } };
  const ev = routesEvents({ player: w.player, savePlayer() {}, masterRows: () => [], realNow: () => TUE, serverTimeAt: fmt, clock: { weekEnd: (ms) => ms + 7000, dayEnd: (ms) => ms + 1000 },
    log: (m) => w.logs.push(m), eventIndex: () => INDEX(), storyWeek: () => ({ shopFrom: '2019-04-08', shopTo: '2019-04-14' }), webBase: 'http://x',
    stageState: () => ({ score: 0, playStatus: 0 }), grantItem() {}, grantObjective() {} });
  w.s = routesSwift({ player: w.player, entryOfStage: (id) => ev.entryOfStage(id), log: (m) => w.logs.push(m),
    addPresent: (type, id, num, comment) => w.presents.push({ type, id, num, comment }) });
  return w;
}
const c37 = (v) => ({ '36_0': 2040, '37_0': v });

const tests = {
  // the unit: conditions["37_0"] = (int)(seconds x 100); the client's clock MM'SS''cc
  unit_conversion() {
    assert.strictEqual(routesSwift.clearTime(c37(1742)), 1742);
    assert.strictEqual(routesSwift.clearTime({ '37_0': '1742' }), 1742);
    assert.strictEqual(routesSwift.timeText(1742), "17''42");
    assert.strictEqual(routesSwift.timeText(10077), "1'40''77");
    assert.strictEqual(routesSwift.timeText(6308), "1'03''08");
    assert.strictEqual(routesSwift.timeText(360000), "60'00''00");
  },
  out_of_range_ignored() {
    for (const bad of [0, -5, 360001, 'many', null, undefined]) assert.strictEqual(routesSwift.clearTime(c37(bad)), null, String(bad));
    assert.strictEqual(routesSwift.clearTime({}), null);
    assert.strictEqual(routesSwift.clearTime(null), null);
    assert.strictEqual(routesSwift.clearTime(c37(360000)), 360000, 'the client cap itself counts');
    const w = world();
    assert.strictEqual(w.s.onClear(ST, c37(0)), null);
    assert.strictEqual(w.s.onClear(ST, c37(400000)), null);
    assert.strictEqual(w.s.onClear(ST, {}), null);
    assert.deepStrictEqual([w.player.swift, w.presents], [undefined, []]);
  },
  skip_not_counted() {
    const w = world();
    assert.strictEqual(w.s.onClear(ST, c37(5000), true), null);
    assert.deepStrictEqual([w.player.swift, w.presents], [undefined, []]);
  },
  only_time_trial_quests() {
    const w = world();
    assert.strictEqual(w.s.onClear(S1, c37(1000)), null, 'a plain event quest');
    assert.strictEqual(w.s.onClear(SH, c37(1000)), null, 'another quest of the same event');
    assert.strictEqual(w.s.onClear(1001, c37(1000)), null, 'a story quest');
    assert.deepStrictEqual([w.player.swift, w.presents], [undefined, []]);
    assert.strictEqual(w.s.isTimeTrialStage(ST), true);
    assert.strictEqual(w.s.isTimeTrialStage(SH), false);
  },
  // lower is better: each newly reached bracket pays the difference from the one already paid, labelled with the bracket
  payout_difference() {
    const w = world();
    assert.strictEqual(w.s.onClear(ST, c37(7100)).paidIndex, -1, 'slower than every threshold: nothing');
    assert.deepStrictEqual(w.player.swift['T-4'], { best: 7100, paidIndex: -1 });
    w.s.onClear(ST, c37(7039));
    assert.deepStrictEqual(w.presents, [{ type: 2, id: 0, num: 300, comment: 'Swiftstriker Championship #4: 1,001st - 5,000th' }]);
    w.presents.length = 0;
    w.s.onClear(ST, c37(6000));
    assert.deepStrictEqual(w.presents, [{ type: 7, id: 12430, num: 1, comment: 'Swiftstriker Championship #4: 1st' }, { type: 2, id: 0, num: 200, comment: 'Swiftstriker Championship #4: 1st' }],
      'the Ace title and only the 200 Jewels not paid yet (two brackets up at once)');
    assert.deepStrictEqual(w.player.swift['T-4'], { best: 6000, paidIndex: 2 });
    assert.strictEqual(w.s.bestOf('T-4'), 6000);
    assert.strictEqual(w.s.bestOf('E-1'), null);
  },
  idempotent_reclear() {
    const w = world();
    w.s.onClear(ST, c37(6900));
    const n = w.presents.length;
    w.s.onClear(ST, c37(6900));
    w.s.onClear(ST, c37(6950));
    assert.strictEqual(w.presents.length, n, 'the same or a slower time pays nothing');
    assert.deepStrictEqual(w.player.swift['T-4'], { best: 6900, paidIndex: 1 });
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${e.message}`); }
}

// ---- server.js on a fixture index: /stage/clear of the time trial pays into the Presents; a skipped clear does not count ----
function wiring() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-swift-routes-'));
  process.env.KHUX_SAVE = path.join(dir, 'save.json');
  process.env.KHUX_RAID_INDEX = path.join(dir, 'raids.json');
  process.env.KHUX_EVENT_INDEX = path.join(dir, 'events.json');
  delete process.env.KHUX_REAL_NOW;
  delete process.env.KHUX_SERVER_TIME;
  fs.writeFileSync(process.env.KHUX_RAID_INDEX, JSON.stringify({ entries: [], reasons: {} }));
  fs.writeFileSync(process.env.KHUX_EVENT_INDEX, JSON.stringify({ entries: INDEX().entries.map((e) => ({ ...e, start: '2015-01-01', end: '2099-12-31' })), reasons: {} }));
  const extra = { 'stage.json': [stageRow(S1, { stageBinId: 1010 }), stageRow(ST, { stageBinId: 1010 }), stageRow(SH, { stageBinId: 1010 })] };
  const readFile = fs.readFileSync;
  fs.readFileSync = (f, ...a) => {
    const out = readFile(f, ...a), b = path.basename(String(f));
    if (!extra[b] || !String(f).includes('master_data')) return out;
    return JSON.stringify([...JSON.parse(out), ...extra[b]]);
  };
  const realDateNow = Date.now;
  Date.now = () => TUE;
  const log = console.log, warn = console.warn;
  const quiet = (fn) => { console.log = () => {}; console.warn = () => {}; try { return fn(); } finally { console.log = log; console.warn = warn; } };
  try {
    const { _test: t } = quiet(() => require('./server'));
    const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
    const p = t.player;
    call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
    p.ap = 200; p.apTime = TUE;
    const clear = (time) => call(t.respondStageClear, { getEnemyDropItems: [], getMaterials: [], clearMissionIds: [], getPoint: { lux: 300 }, conditions: c37(time) });
    call(t.respondStageStart, { stageId: ST, userKeybladeId: 0, stageSkip: 1 });
    clear(5000);
    assert.strictEqual(p.swift, undefined, 'a ticket-skipped clear never counts');
    call(t.respondStageStart, { stageId: ST, userKeybladeId: 0 });
    const out = clear(6900);
    assert.strictEqual(out.getLux, 300, 'the clear answer unchanged');
    assert.deepStrictEqual(p.swift['T-4'], { best: 6900, paidIndex: 1 });
    assert.ok((p.presents || []).some((x) => x.comment === 'Swiftstriker Championship #4: 101st - 1,000th' && x.number === 500), JSON.stringify(p.presents));
    assert.strictEqual(p.stageScores[ST], 300, 'the Lux record of the quest unchanged');
    call(t.respondStageStart, { stageId: SH, userKeybladeId: 0 });
    clear(100);
    assert.deepStrictEqual(p.swift['T-4'], { best: 6900, paidIndex: 1 }, 'another quest of the event does not count');
    // the details page of the event: «Your best time»
    const html = (() => { let b = ''; quiet(() => t.respondEventWeb({ writeHead() {}, end(x) { b = String(x); } }, '/web/event/event/29921')); return b; })();
    assert.ok(html.includes('Your best time') && html.includes("1'09''00"), 'the best time on the details page');
    console.log('ok wiring_swift');
  } finally {
    fs.readFileSync = readFile;
    Date.now = realDateNow;
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ }
  }
}
try { wiring(); console.log('ok wiring'); } catch (e) { failed++; console.error(`FAIL wiring: ${e.stack}`); }

if (failed) { console.error(`test-swift-routes: ${failed} FAIL`); process.exit(1); }
console.log('test-swift-routes: OK');
process.exit(0);
