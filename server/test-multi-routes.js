// Union Cross routes 158-166 on the schedule (I-056, plan 2026-12-04-union-cross-part1 Task 4): /multi/status shows one event of
// the Story week (multi-schedule.js), /multi/create opens a room on a stage picked from the shown row, the room keeps its stage.
// Stub ctx; the last part wires the real server (skipped without server/master_data).
//   node server/test-multi-routes.js
'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');

delete process.env.KHUX_PHOTON_PORT;
const { makeMulti, routeMulti } = require('./multi');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

// ---- fixture: two events, the first with two rows of the same day, stages 501-504 served, 509 not ----
const EVENTS = {
  first: '2018-01-01',
  events: [
    { eventKey: 'evA', banner: 'evA', rows: [
      { multiId: 11, start: '2018-01-01 07:00:00', end: '2018-01-02 01:59:59', stageStartId: [501], stageEndId: [502], weight: [100], useAp: 0, coinId: 0 },
      { multiId: 12, start: '2018-01-02 03:00:00', end: '2018-01-02 05:59:59', stageStartId: [509], stageEndId: [509], weight: [100], useAp: 5, coinId: 11 },
    ] },
    { eventKey: 'evB', banner: 'evB', rows: [
      { multiId: 21, start: '2018-03-05 07:00:00', end: '2018-03-11 23:59:59', stageStartId: [503, 504], stageEndId: [503, 504], weight: [0, 10], useAp: 0, coinId: 0 },
    ] },
  ],
};
const MULTI = [
  { multiId: 11, useAp: 0, valid: 1, bannerUrl: 'https://x/img/A', stageStartId: [501], stageEndId: [502], weight: [100] },
  { multiId: 12, useAp: 5, valid: 1, bannerUrl: 'https://x/img/A2', stageStartId: [509], stageEndId: [509], weight: [100] },
  { multiId: 21, useAp: 0, valid: 1, bannerUrl: 'https://x/img/B', stageStartId: [503, 504], stageEndId: [503, 504], weight: [0, 10] },
];
const STAGES = [501, 502, 503, 504].map((id) => ({
  multiStageId: id, validTimemission: 2, timemissionStartId: [id * 10 + 1, id * 10 + 5, 0, 0], timemissionEndId: [id * 10 + 3, id * 10 + 6, 0, 0],
}));
const TMS = [];
for (const s of STAGES) {
  for (let k = 1; k <= 3; k++) TMS.push({ timemissionId: s.multiStageId * 10 + k, weight1: k === 2 ? 30 : 0, weight2: 0 });   // slot 1: only id ...2 weighs
  for (let k = 5; k <= 6; k++) TMS.push({ timemissionId: s.multiStageId * 10 + k, weight1: 0, weight2: 30 });
}

function rig({ schedule = EVENTS, multi = MULTI, stages = STAGES, rnd = () => 0, realNow = null } = {}) {
  const st = { day: '2018-01-01', time: '2021-05-15 10:30:00', saves: 0, out: null };
  const player = {};
  const ctx = {
    ret: () => ({ code: 0 }), send: (res, code, body) => { st.out = body; }, serverTime: () => st.time,
    masterRows: (t) => ({ multi, multiStage: stages, multiTimemission: TMS, multiTalk: [] }[t] || []),
    userPointData: () => ({ multiPoint: 0 }), userKeybladesData: () => [], schemaResponse: () => null,
    player, savePlayer: () => { st.saves++; }, publicHost: () => '10.0.0.5',
    schedule: () => schedule, storyDay: () => st.day, keptKey: () => player.multiKept || null, keptBanner: () => player.multiKeptBanner || null, endTime: () => '2021-05-17 08:00:00',
    stageTreasures: (id) => [{ uniqueTreasureId: id - 500, dropItemTypeIds: [3] }], rnd,
    absUrl: (u) => (String(u).startsWith('/') ? `http://10.0.0.5:8080${u}` : u),
    ...(realNow ? { realNow } : {}),
  };
  const m = makeMulti(ctx);
  const call = (kind, body) => { st.out = null; m.respond(kind, {}, body); return st.out; };
  return { st, player, m, call };
}

run('routes', () => {
  assert.strictEqual(routeMulti('/multi/status'), 'multistatus');
  assert.strictEqual(routeMulti('/multi/recreate'), 'multicreate');
  assert.strictEqual(routeMulti('/multi/matching/member/list'), 'multimembers');
});

run('status_one_event', () => {
  const r = rig();
  const s = r.call('multistatus');
  assert.strictEqual(s.serverAddress, '10.0.0.5:5055');
  assert.strictEqual(s.multiEvents.length, 1, JSON.stringify(s.multiEvents));
  const e = s.multiEvents[0];
  assert.deepStrictEqual(Object.keys(e).sort(), ['bannerUrl', 'endTime', 'multiId', 'useAp']);
  assert.strictEqual(e.multiId, 11); assert.strictEqual(e.useAp, 0); assert.strictEqual(e.bannerUrl, 'https://x/img/A');
  assert.strictEqual(e.endTime, '2021-05-17 08:00:00');
  assert.deepStrictEqual(s.multiUsers, []);
  // another Story week: the other event
  r.st.day = '2018-03-07';
  assert.strictEqual(r.call('multistatus').multiEvents[0].multiId, 21);
});

run('status_banner_absolute', () => {
  // make-multi.js writes the card path (/web/multi/img/...): the client needs an absolute address (ctx.absUrl, server.js WEB_BASE)
  const multi = MULTI.map((r) => ({ ...r, bannerUrl: `/web/multi/img/v2/${r.multiId}.png` }));
  const r = rig({ multi });
  const ctxAbs = r.call('multistatus').multiEvents[0].bannerUrl;
  assert.strictEqual(ctxAbs, 'http://10.0.0.5:8080/web/multi/img/v2/11.png');
});

// user 07-12: a kept event replays its original week on the REAL clock (UTC weekday and minute), not on the Story week's Monday
// (storyDay) nor on the game clock (restarts at 2021-05-15): a 2017 daily banner event shows Wednesday's banner on a real Wednesday
run('kept_replay_on_real_clock', () => {
  const D = { first: '2017-07-24', events: [{ eventKey: 'evD', banner: 'evD', banners: ['evD', 'evW'], rows: [
    { multiId: 31, banner: 'evD', start: '2017-07-24 07:00:00', end: '2017-07-25 06:59:59', stageStartId: [501], stageEndId: [501], weight: [100], useAp: 0, coinId: 7 },
    { multiId: 32, banner: 'evW', start: '2017-07-26 07:00:00', end: '2017-07-27 06:59:59', stageStartId: [502], stageEndId: [502], weight: [100], useAp: 0, coinId: 7 },
  ] }] };
  const wed = Date.parse('2026-12-09T12:00:00Z'); // a real Wednesday, noon UTC
  const r = rig({ schedule: D, realNow: () => wed });
  r.st.day = '2026-12-07'; // the Story week's Monday
  r.st.time = '2021-05-15 03:00:00'; // the game clock (a Saturday, 03:00)
  r.player.multiKept = 'evD';
  const cur = r.m.current();
  assert.strictEqual(cur && cur.row.multiId, 32, 'Wednesday -> the Wednesday banner');
  assert.deepStrictEqual(r.m.realOpts(), { storyDay: '2026-12-09', minuteOfDay: 720 }, 'weekday and minute of the real moment (UTC)');
  // a real Monday 08:00 UTC -> Monday's banner, whatever the Story day says
  const r2 = rig({ schedule: D, realNow: () => Date.parse('2026-12-07T08:00:00Z') });
  r2.st.day = '2026-12-09'; r2.player.multiKept = 'evD';
  assert.strictEqual(r2.m.current().row.multiId, 31, 'Monday -> the Monday banner');
});
// user 07-12: a kept banner is shown on any day (multi.js forwards keptBanner to shownRow)
run('kept_banner_any_day', () => {
  const D = { first: '2017-07-24', events: [{ eventKey: 'evD', banner: 'evD', banners: ['evD', 'evW'], rows: [
    { multiId: 31, banner: 'evD', start: '2017-07-24 07:00:00', end: '2017-07-25 06:59:59', stageStartId: [501], stageEndId: [501], weight: [100], useAp: 0, coinId: 7 },
    { multiId: 32, banner: 'evW', start: '2017-07-26 07:00:00', end: '2017-07-27 06:59:59', stageStartId: [502], stageEndId: [502], weight: [100], useAp: 0, coinId: 7 },
  ] }] };
  const r = rig({ schedule: D, realNow: () => Date.parse('2026-12-07T08:00:00Z') }); // a real Monday
  r.player.multiKept = 'evD'; r.player.multiKeptBanner = 'evW';
  assert.strictEqual(r.m.current().row.multiId, 32, 'Monday, kept Wednesday banner -> Wednesday banner');
});

run('status_skips_unplayable_row', () => {
  // 04:00 on 2018-01-02 is inside row 12, whose only stage (509) is not served: another row of the same event
  const r = rig(); r.st.day = '2018-01-02'; r.st.time = '2021-05-15 04:00:00';
  assert.strictEqual(r.call('multistatus').multiEvents[0].multiId, 11);
  // an event with no playable row at all: the nearest other event
  const bad = { first: '2018-01-01', events: [{ ...EVENTS.events[0], rows: [EVENTS.events[0].rows[1]] }, EVENTS.events[1]] };
  const r2 = rig({ schedule: bad }); r2.st.day = '2018-01-02';
  assert.strictEqual(r2.call('multistatus').multiEvents[0].multiId, 21);
});

run('status_kept', () => {
  const r = rig(); r.player.multiKept = 'evB';
  assert.strictEqual(r.call('multistatus').multiEvents[0].multiId, 21);
  // a kept event with no playable stage: the Story week's event
  const bad = { first: '2018-01-01', events: [EVENTS.events[0], { ...EVENTS.events[1], rows: [{ ...EVENTS.events[1].rows[0], stageStartId: [509], stageEndId: [509], weight: [1] }] }] };
  const r2 = rig({ schedule: bad }); r2.player.multiKept = 'evB';
  assert.strictEqual(r2.call('multistatus').multiEvents[0].multiId, 11);
});

run('status_never_empty', () => {
  for (const schedule of [null, { events: [], first: null }]) {
    const r = rig({ schedule });
    const s = r.call('multistatus');
    assert.strictEqual(s.multiEvents.length, 1, 'placeholder from the master');
    assert.strictEqual(s.multiEvents[0].multiId, 11);
  }
  const r = rig({ schedule: null, multi: [] });
  const s = r.call('multistatus');
  assert.strictEqual(s.multiEvents.length, 1, 'no master row either: still one entry');
  assert.strictEqual(rig({ schedule: undefined }).call('multistatus').multiEvents.length, 1);
});

run('create_room', () => {
  const r = rig();
  const c = r.call('multicreate', { multiId: 11 });
  assert.strictEqual(c.multiStageId, 501, 'pickStage with rnd 0: the first served id of the row');
  assert.deepStrictEqual(c.timeMissionIds, [5012, 5015], 'one per validTimemission slot, weighted by weight<slot>');
  assert.deepStrictEqual(c.userTreasures, [{ uniqueTreasureId: 1, dropItemTypeIds: [3] }]);
  for (const k of ['userRandomEnemies', 'userEnemyDropItems', 'userRandomEnemyLevel']) assert.ok(Array.isArray(c[k]), k);
  assert.strictEqual(c.multiRoomId, 1);
  const room = r.player.multiRoom;
  assert.strictEqual(room.roomId, 1); assert.strictEqual(room.multiId, 11); assert.strictEqual(room.multiStageId, 501);
  assert.strictEqual(room.eventKey, 'evA'); assert.strictEqual(room.cleared, false); assert.ok(room.created);
  assert.ok(r.st.saves >= 1, 'saved');
  const c2 = r.call('multicreate', { multiId: 11 });
  assert.strictEqual(c2.multiRoomId, 2, 'increasing');
  // the weighted slot: weight 0 never picked
  const rb = rig({ rnd: () => 0.99 }); rb.st.day = '2018-03-07';
  assert.strictEqual(rb.call('multicreate', { multiId: 21 }).multiStageId, 504);
  // rnd near 1: the last served id of the range
  const r5 = rig({ rnd: () => 0.99 });
  assert.strictEqual(r5.call('multicreate', { multiId: 11 }).multiStageId, 502);
});

run('recreate_replaces', () => {
  const r = rig();
  r.call('multicreate', { multiId: 11 });
  const c = r.call('multicreate', { multiId: 11, prevMultiRoomId: 1 });
  assert.strictEqual(c.multiRoomId, 2);
  assert.strictEqual(r.player.multiRoom.roomId, 2, 'new room');
  assert.ok(!JSON.stringify(r.player).includes('"roomId":1'), 'old room dropped');
});

run('room_keeps_stage', () => {
  const r = rig();
  r.call('multicreate', { multiId: 11 });
  r.st.day = '2018-03-07';
  assert.strictEqual(r.call('multistatus').multiEvents[0].multiId, 21);
  const s = r.call('multistart', { multiId: 11, multiStageId: 501, userKeybladeId: 7, multiRoomId: 1 });
  assert.strictEqual(s.userKeybladeId, 7); assert.deepStrictEqual(s.campaigns, []); assert.ok(s.userData.userPoint);
  assert.strictEqual(r.player.multiRoom.multiStageId, 501);
  assert.strictEqual(r.player.multiRoom.eventKey, 'evA');
});

run('members_empty', () => {
  const r = rig();
  assert.deepStrictEqual(r.call('multimembers').matchingMemberList, []);
  assert.deepStrictEqual(r.call('multiretire'), { ret: { code: 0 } });
  assert.deepStrictEqual(r.call('multicontinue').userKeyblades, []);
});

// ---- the real server: wiring of the ctx and the Cross Board button ----
const MASTER = process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
if (!fs.existsSync(path.join(MASTER, 'multi.json')) || !fs.existsSync(path.join(MASTER, 'sphere.json'))) {
  console.log('(server part skipped: no master_data)');
} else {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-multi-routes-'));
  process.env.KHUX_SAVE = path.join(dir, 'save.json');
  delete process.env.KHUX_REAL_NOW; delete process.env.KHUX_SERVER_TIME;
  const log = console.log, warn = console.warn;
  const quiet = (fn) => { console.log = () => {}; console.warn = () => {}; try { return fn(); } finally { console.log = log; console.warn = warn; } };
  const srv = quiet(() => require('./server'));
  const t = srv._test;
  const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
  call(t.respondUserCreate, { name: 'Prova', unionId: 1 });

  run('server_status', () => {
    const s = call((res) => srv.multi().respond('multistatus', res, undefined));
    assert.strictEqual(s.multiEvents.length, 1);
    assert.match(s.serverAddress, /:\d+$/);
    const rows = JSON.parse(fs.readFileSync(path.join(MASTER, 'multi.json'), 'utf8'));
    assert.ok(rows.some((x) => x.multiId === s.multiEvents[0].multiId), 'the shown multiId has a master row');
    const c = call((res) => srv.multi().respond('multicreate', res, { multiId: s.multiEvents[0].multiId }));
    const stages = JSON.parse(fs.readFileSync(path.join(MASTER, 'multiStage.json'), 'utf8'));
    assert.ok(stages.some((x) => x.multiStageId === c.multiStageId), `stage ${c.multiStageId} served`);
    assert.strictEqual(t.player.multiRoom.multiStageId, c.multiStageId);
  });

  // Button_Mu_Board («Cross Board»): the client request is not captured yet (bench, Task 9). The other board buttons of the same
  // layout family (Raid / Event Boards) send POST /user/sphere/reset {} then /user/sphere/check {checkTypes:[1,2], boardTypes:[n]}
  // (docs/notes/bacheche.md, events.md); for the Cross Boards n = 9. Part 1 served none; since Part 2 (make-multi-boards.js) the check
  // hands out Cross Boards: only boards of game_data/multi_boards.json coins (never a held or unlisted type-9 row).
  run('board_safe', () => {
    assert.strictEqual(t.route('/user/sphere/reset'), 'userpoint');
    assert.strictEqual(t.route('/user/sphere/check/170119'), 'spherecheck');
    const type9 = new Set(JSON.parse(fs.readFileSync(path.join(MASTER, 'sphere.json'), 'utf8')).filter((x) => x.type === 9).map((x) => x.sphereBoardId));
    let listed = new Set();
    try { listed = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'multi_boards.json'), 'utf8')).coins || {}).flat()); } catch { /* none: no Cross Board may be handed out */ }
    const stray = (d) => type9.has(d.sphereBoardId) && !listed.has(d.sphereBoardId);
    for (const body of [{ checkTypes: [3], boardTypes: [9] }, { checkTypes: [1, 2], boardTypes: [9] }]) {
      const a = call(t.respondSphereCheck, body);
      assert.ok(a && a.ret && Array.isArray(a.userSphere.userSphereDatas) && Array.isArray(a.closeEventSphereBoardIds), JSON.stringify(a));
      assert.ok(!a.userSphere.userSphereDatas.some(stray), 'no Cross Board outside multi_boards.json handed out');
    }
    const list = quiet(() => t.userSphereAll({ setSent: true })).userSphereDatas;
    assert.ok(!list.some(stray), 'GET /user/sphere: no Cross Board outside multi_boards.json');
  });
}

if (failed) { console.log(`test-multi-routes: ${failed} FAILED`); process.exit(1); }
console.log('test-multi-routes: OK');
