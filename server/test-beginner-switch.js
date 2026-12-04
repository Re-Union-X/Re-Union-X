// Beginner Missions «Proud Quest» -> «Tutorial» (I-348 part 5, user ruling 04-12-2026; notice 25826 update of 2019-09-19):
//   node server/test-beginner-switch.js
// - beginner-switch.js (pure): which rows a Story day shows, the event counters, the state carried to the new rows;
// - server.js on a fixture event index: a clear of a Proud+ quest counts conditionId 38, of a Tutorial quest conditionId 45 (only
//   once the new rows are shown), of another event quest neither; before 2019-09-19 the «Proud Quest» rows 1013 / 1014 are listed,
//   from that Story day the «Tutorial» rows 1035 / 1036 in their place, flagged as completed when the old row was.
// Does not touch server/save nor the master: KHUX_SAVE / KHUX_EVENT_INDEX are temporary, the stage rows and the generated Beginner
// rows are put into the master tables as read (as test-event-routes.js).
'use strict';
const assert = require('assert');
const fs = require('fs'), os = require('os'), path = require('path');
const bs = require('./beginner-switch');
const { ROWS_OUT } = require('./make-beginner-missions');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${e.stack}`); } };

run('generated_rows', () => {
  const byId = new Map(ROWS_OUT.map((r) => [r.id, r]));
  assert.strictEqual(ROWS_OUT.length, 36, '34 rows + the two «Tutorial» rows');
  assert.deepStrictEqual([1013, 1014].map((id) => [byId.get(id).conditionId, byId.get(id).missionName, byId.get(id).targetNum[0]]),
    [[38, 'Complete event "Proud Quest" of all attributes x 1', 1], [38, 'Complete event "Proud Quest" of all attributes x 10', 10]]);
  assert.deepStrictEqual([1035, 1036].map((id) => [byId.get(id).conditionId, byId.get(id).missionName, byId.get(id).targetNum[0], byId.get(id).itemNum]),
    [[45, 'Complete event "Tutorial" x 1', 1, 50], [45, 'Complete event "Tutorial" x 6', 6, 50]], 'the notice 25826 wording, the same reward');
  assert.deepStrictEqual([1035, 1036].map((id) => byId.get(id).sortId), [byId.get(1013).sortId, byId.get(1014).sortId], 'in the place of the rows they replace');
});

run('shown_by_story_day', () => {
  assert.strictEqual(bs.SWITCH_DAY, '2019-09-19');
  for (const day of [null, undefined, '2016-04-07', '2019-09-18']) {
    assert.ok(bs.shownOn(1013, day) && bs.shownOn(1014, day) && !bs.shownOn(1035, day) && !bs.shownOn(1036, day), String(day));
  }
  for (const day of ['2019-09-19', '2021-06-29']) assert.ok(!bs.shownOn(1013, day) && !bs.shownOn(1014, day) && bs.shownOn(1035, day) && bs.shownOn(1036, day), day);
  assert.ok(bs.shownOn(1001, '2019-09-19') && bs.shownOn(1001, null), 'every other row always');
});

run('event_counters', () => {
  for (const id of ['EV-1517', 'EV-1518', 'EV-1519']) assert.strictEqual(bs.counterOf(id), 'proudEvent', id);
  assert.strictEqual(bs.counterOf('EV-1523'), 'tutorialEvent');
  for (const id of ['EV-1540', 'EV-0001', null, undefined]) assert.strictEqual(bs.counterOf(id), null, String(id));
  assert.deepStrictEqual(bs.MISSION_COUNTERS, { 38: 'proudEvent', 45: 'tutorialEvent' });
});

run('carried_state', () => {
  const goal = (id) => ({ 1013: 1, 1014: 10, 1035: 1, 1036: 6 })[id];
  // «Players that have completed the missions before the adjustment will not have to re-do them»
  assert.deepStrictEqual(bs.carried(1035, { 1013: { count: 1, received: true } }, goal), { reached: true, received: true });
  assert.deepStrictEqual(bs.carried(1035, { 1013: { count: 1, received: false } }, goal), { reached: true, received: false }, 'reached, not received: still to collect');
  assert.deepStrictEqual(bs.carried(1036, { 1014: { count: 9, received: false } }, goal), { reached: false, received: false }, '9 of 10: not completed');
  assert.deepStrictEqual(bs.carried(1036, {}, goal), { reached: false, received: false });
  assert.strictEqual(bs.carried(1001, { 1013: { count: 1, received: true } }, goal), null, 'not a replacing row');
});

// ---- server.js on a fixture event index ----
function wiring() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-beginner-switch-'));
  process.env.KHUX_SAVE = path.join(dir, 'save.json');
  process.env.KHUX_EVENT_INDEX = path.join(dir, 'events.json');
  delete process.env.KHUX_REAL_NOW; delete process.env.KHUX_SERVER_TIME;
  const SP = 4009991, ST = 4009992, SO = 4009993; // inside the event quest range (event_config.json stageBase .. stageMax)
  const quest = (stageId) => ({ stageId, served: true, name: `Quest ${stageId}`, ap: 0 });
  const entry = (censusId, evStageId, stageId) => ({ censusId, evStageId, name: censusId, start: '2015-01-01', end: '2099-12-31', stageIds: [stageId], available: true, quests: [quest(stageId)] });
  fs.writeFileSync(process.env.KHUX_EVENT_INDEX, JSON.stringify({ catalog: { evStageId: 20000, stageIds: [970000], useAp: [0] },
    entries: [entry('EV-1518', 29911, SP), entry('EV-1523', 29912, ST), entry('E-X', 29913, SO)], reasons: {} }));
  const stageRow = (stageId) => ({ stageId, stageBinId: 1010, id: stageId, name: `Quest ${stageId}`, mapName: 'Room', useAp: 0, chapterId: 4999, worldId: 1, thumbId: 0, onlyDrama: 0,
    stageKind: 2, showIcon: 0, hideIcon: 0, noPartner: 0, validStopStage: 0, validBeforeDrama: 0, beforeDramaId: [], beforeDramaType: [], validAfterDrama: 0, afterDramaId: [],
    afterDramaType: [], branchType: 0, disableContinue: 0, addLevel: 0, holdKeyblade: 0, hardmodeRequire: 0, hardmodeName: 'strDummy', hardmodeComparison: 1, hardmodeNum: 0,
    validClearGetTitle: 0, clearGetTitle: 0, validClearGetSphere: 0, clearGetSphere: 0, resetClearGet: 0, validClearGetItem: 0, clearGetItemType: [], clearGetItemId: [],
    clearGetAssignSkillType: [], clearGetAssignSkillId: [], clearGetAssignSkillLv: [], clearGetItemNum: [], resetSubMission: 0, validSubmission: 0, submissionRequire: [],
    submissionName: [], submissionDataType: [], submissionIdType: [], submissionId: [], submissionNum: [], submissionRewardType: [], submissionItemId: [], submissionSkillType: [],
    submissionSkillId: [], submissionSkillLv: [], submissionItemNum: [], combinedSubmissionFlag: 0, raidBoss: 0, bgmField: 0, bgmBattle: 0, bgmBoss: 0 });
  const readFile = fs.readFileSync;
  fs.readFileSync = (f, ...a) => {
    const out = readFile(f, ...a);
    const name = path.basename(String(f));
    if (!String(f).includes('master_data')) return out;
    if (name === 'stage.json') return JSON.stringify([...JSON.parse(out), stageRow(SP), stageRow(ST), stageRow(SO)]);
    if (name === 'mission.json') return JSON.stringify([...JSON.parse(out).filter((r) => r.missionType !== 1), ...ROWS_OUT]); // the regenerated master
    return out;
  };
  const realDateNow = Date.now;
  Date.now = () => Date.parse('2026-12-03T15:00:00Z');
  const log = console.log, warn = console.warn;
  const quiet = (fn) => { console.log = () => {}; console.warn = () => {}; try { return fn(); } finally { console.log = log; console.warn = warn; } };
  try {
    const { _test: t } = quiet(() => require('./server'));
    const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
    const p = t.player;
    call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
    assert.strictEqual(t.MISSION_COUNTER[38], 'proudEvent');
    assert.strictEqual(t.MISSION_COUNTER[45], 'tutorialEvent');
    const st = (id) => quiet(() => t.missionsData()).find((m) => m.id === id);
    const clear = (stageId) => {
      p.ap = 500;
      call(t.respondStageStart, { stageId, userKeybladeId: 0 });
      call(t.respondStageClear, { getEnemyDropItems: [], getMaterials: [], clearMissionIds: [], getPoint: { lux: 0 } });
    };
    // before 2019-09-19: the «Proud Quest» rows
    t.forceBeginnerStoryDay('2017-03-01');
    assert.ok(st(1013) && st(1014) && !st(1035) && !st(1036), 'Proud Quest rows listed, Tutorial rows not');
    clear(SO);
    assert.strictEqual(st(1013).numUpper, 0, 'another event quest does not count');
    clear(ST);
    assert.strictEqual(st(1013).numUpper, 0, 'a Tutorial quest does not count for the Proud rows');
    clear(SP);
    assert.deepStrictEqual([st(1013).numUpper, st(1013).status, st(1014).numUpper, st(1014).status], [1, 1, 1, 0], 'one Proud+ clear: x1 reached, x10 at 1');
    clear(SP);
    assert.strictEqual(st(1014).numUpper, 2, 'every clear counts');
    const stone = p.freeStone || 0;
    call(t.respondMissionReceive, { receiveMissionIds: [1013] });
    assert.strictEqual(p.freeStone, stone + 50, '50 Jewels');
    // from 2019-09-19: the «Tutorial» rows in their place
    t.forceBeginnerStoryDay('2019-09-19');
    assert.ok(!st(1013) && !st(1014) && st(1035) && st(1036), 'Tutorial rows listed, Proud Quest rows not');
    assert.deepStrictEqual([st(1035).status, st(1035).numUpper], [2, 1], 'x1 flagged as completed (received before the change)');
    assert.deepStrictEqual([st(1036).status, st(1036).numUpper], [0, 0], 'x6 from zero (the x10 was not completed)');
    call(t.respondMissionReceive, { receiveMissionIds: [1035] });
    assert.strictEqual(p.freeStone, stone + 50, 'a row flagged as completed pays nothing more');
    clear(SP);
    assert.strictEqual(st(1036).numUpper, 0, 'a Proud+ clear no longer counts');
    clear(ST);
    assert.deepStrictEqual([st(1036).numUpper, st(1036).status], [1, 0], 'a Tutorial clear counts');
    // back before the day (a save of an earlier Story): the old rows again, with their state
    t.forceBeginnerStoryDay('2018-01-01');
    assert.deepStrictEqual([st(1013).status, st(1014).numUpper], [2, 2], 'the x10 kept its 2 (the clear after the change did not count)');
    t.forceBeginnerStoryDay(undefined);
  } finally {
    fs.readFileSync = readFile;
    Date.now = realDateNow;
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* temp */ }
  }
}
run('wiring', wiring);

if (failed) { console.error(`test-beginner-switch: ${failed} FAIL`); process.exit(1); }
console.log('test-beginner-switch: OK');
process.exit(0);
