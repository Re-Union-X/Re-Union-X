// Cross Boards (sphere type 9; Union Cross Part 2 Task 3, spec docs/superpowers/specs/2026-12-06-union-cross-part2-cross-boards-design.md):
// routes-multi-boards.js on synthetic type-9 rows and a synthetic multi_boards.json, then server.js on the local master_data
// (grantSphereReward 31 / 40 / 34 with the board id; GET /user/sphere and the check without game_data/multi_boards.json).
//   node server/test-multi-boards.js
'use strict';
const assert = require('assert');
const fs = require('fs'); const os = require('os'); const path = require('path');
const multiBoardRoutes = require('./routes-multi-boards');
const { shownCoinOf } = multiBoardRoutes;
const rb = require('./raid-boards');

const HOME = { checkTypes: [1, 2], boardTypes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] };
const CLOSE = { checkTypes: [3], boardTypes: [1] };

const masu = (id, cells, done, boardId = id) => {
  const m = { masuId: id, sphereBoardId: boardId };
  for (const k of ['spherePoint', 'rewardSelect', 'medalCategory', 'rewardId', 'rewardExpand', 'rewardExpandId', 'rewardValue', 'burstUpperNumber']) m[k] = Array(23).fill(0);
  cells.forEach(([cost, sel, rid, val], i) => { m.spherePoint[i] = cost; m.rewardSelect[i] = sel; m.rewardId[i] = rid; m.rewardValue[i] = val; });
  [m.rewardSelect[22], m.rewardId[22], m.rewardValue[22]] = done;
  return m;
};
const row = (id, name, o = {}) => ({ sphereBoardId: id, boardName: name, kindId: 0, boardId: 9, arryId: id, masuId: id, type: 9, openId: 3, openParam: 0,
  price: 0, detailUrl: '', startDatetime: '2015-01-01 00:00:00', endDatetime: '2030-12-31 23:59:59', ...o });

// coin A 17001: A1 (medal 10, jewels 20; completion title), A2 (opens when A1 is complete); coin B 17002: B1 shares A1's array and
// masu rows (the masu row names A1), B2 a Booster cell; the Global Festival coin «event:oTSUNaweb»: G1 (a chat phrase, a Draw Ticket)
const A1 = 2900001, A2 = 2900002, B1 = 2900003, B2 = 2900004, G1 = 2900005, X = 2900006;
const TABLES = () => ({
  sphere: [row(A1, 'Cross A'), row(A2, 'Cross A 2', { openId: 5, openParam: A1 }), row(B1, 'Cross B', { arryId: A1, masuId: A1 }), row(B2, 'Cross B Booster'),
    row(G1, 'Festival'), row(X, 'No masu'), { ...row(4999001, 'Event'), type: 4 }],
  sphereArray: [rb.gridRow(A1, 2), rb.gridRow(A2, 1), rb.gridRow(B2, 1), rb.gridRow(G1, 2), rb.gridRow(X, 1), rb.gridRow(4999001, 1)],
  sphereMasu: [masu(A1, [[10, 3, 90035, 0], [20, 2, 0, 5]], [7, 17001, 0]), masu(A2, [[5, 2, 0, 1]], [2, 0, 1]), masu(B2, [[30, 34, 700001, 1]], [2, 0, 1]),
    masu(G1, [[1, 31, 120, 1], [1, 40, 0, 2]], [2, 0, 1]), masu(4999001, [[1, 2, 0, 1]], [2, 0, 1])],
});
const BOARDS = () => ({
  coins: { 17001: [A1, A2], 17002: [B1, B2], 'event:oTSUNaweb': [G1, X] },
  weekCoin: { '2017-05-01': 17002 },
  eventCoin: { gfest: 'event:oTSUNaweb' },
  openAfter: { [A2]: A1 },
  labels: {},
});
const ev = (key, coinId) => ({ eventKey: key, rows: [{ multiId: 1, coinId }, { multiId: 2, coinId }] });

function world(opts = {}) {
  const w = { grants: [], presents: [], logs: [], nextId: 100, medals: opts.medals || 0, cap: opts.cap || 300 };
  w.player = opts.player || { multiPoint: 0 };
  w.tables = TABLES();
  w.boards = opts.boards === undefined ? BOARDS() : opts.boards;
  // the panel: the event shown (multi().current().event) and the Story week start
  w.event = opts.event === undefined ? ev('a1', 17001) : opts.event;
  w.week = opts.week || '2017-04-24 00:00:00';
  w.mb = multiBoardRoutes({
    player: w.player, master: (t) => w.tables[t] || [], boards: () => w.boards,
    shownCoin: () => shownCoinOf({ event: w.event, boards: w.boards, weekStart: w.week }), now: () => 1234,
    grantSphereReward: (m, i, boardId) => { w.grants.push([m.masuId, i, boardId]); if (m.rewardSelect[i] === 3) w.medals++; },
    medalCount: () => w.medals, medalCap: () => w.cap, addPresent: (it, text) => w.presents.push({ ...it, text }),
    nextUserSphereId: () => ++w.nextId, log: (m) => w.logs.push(m),
  });
  return w;
}

const tests = {
  // ruling 06-12: the client does not filter gender boards; kindId 0 / 1 / 2 are all handed out
  gender_boards_all_handed_out() {
    const w = world();
    w.tables.sphere.find((r) => r.sphereBoardId === A1).kindId = 0;
    for (const [id, kindId] of [[2900007, 1], [2900008, 2]]) {
      w.tables.sphere.push(row(id, 'Cross A avatar ' + kindId, { kindId }));
      w.tables.sphereArray.push(rb.gridRow(id, 1)); w.tables.sphereMasu.push(masu(id, [[5, 2, 0, 1]], [2, 0, 1]));
    }
    w.boards.coins['17001'] = [A1, 2900007, 2900008];
    assert.deepStrictEqual(w.mb.list(), [A1, 2900007, 2900008], 'kindId 0, 1 and 2 are all listed');
  },
  // only the boards of the shown event's coin are listed (state made for good); A2 waits for A1
  list_shown_coin_only() {
    const w = world();
    assert.strictEqual(w.mb.TYPE, 9);
    assert.deepStrictEqual(w.mb.list({ setSent: true }), [A1]);
    assert.deepStrictEqual(Object.keys(w.player.multiSphere).map(Number), [A1]);
    assert.strictEqual(w.player.multiSphere[A1].id, 101);
    assert.strictEqual(w.player.multiSphere[A1].getDatetime, 1234);
    assert.strictEqual(w.mb.isMultiBoard(A1), true);
    assert.strictEqual(w.mb.isMultiBoard(4999001), false, 'a type-4 board is not a Cross Board');
    w.event = ev('gf', 0); w.boards.eventCoin.gf = 'event:oTSUNaweb';
    assert.deepStrictEqual(w.mb.list(), [G1], 'X (no masu row) is never handed out');
    assert.ok(w.logs.some((l) => /2900006/.test(l)), 'the unservable board is logged');
    w.event = ev('none', 0); w.week = '2016-01-04 00:00:00';
    assert.deepStrictEqual(w.mb.list(), [], 'no coin: no board');
  },
  // coin A -> B: the close check closes A's boards, the next check adds B's once
  check_switch_coin() {
    const w = world();
    assert.deepStrictEqual(w.mb.check(HOME), { add: [A1], close: [] });
    assert.deepStrictEqual(w.mb.check(HOME).add, [], 'once');
    w.event = ev('b1', 17002);
    const c = w.mb.check(CLOSE);
    assert.deepStrictEqual(c.close, [A1]);
    assert.ok(!c.close.includes(B1));
    assert.deepStrictEqual(w.mb.check(HOME).add, [B1, B2]);
    assert.deepStrictEqual(w.mb.check(HOME).add, []);
    assert.deepStrictEqual(w.mb.check({ checkTypes: [1], boardTypes: [4, 7] }).add, [], 'another board type asked');
    w.event = ev('a1', 17001);
    assert.deepStrictEqual(w.mb.check(CLOSE).close, [B1, B2]);
    assert.deepStrictEqual(w.mb.check(HOME).add, [A1], 'A comes back');
    assert.strictEqual(w.player.multiSphere[A1].id, 101, 'with its state');
  },
  // two keys of one coin (the 07:00 / 11:00 rows, or 2017 split events): nothing closes, nothing is added again
  same_coin_no_churn() {
    const w = world();
    w.mb.check(HOME);
    w.event = ev('a1-part2', 17001);
    assert.deepStrictEqual(w.mb.check(CLOSE), { add: [], close: [] });
    assert.deepStrictEqual(w.mb.check(HOME).add, []);
    assert.strictEqual(shownCoinOf({ event: ev('k1', 17001), boards: BOARDS(), weekStart: '2017-04-24' }),
      shownCoinOf({ event: { eventKey: 'k2', rows: [{ coinId: 0 }, { coinId: '17001' }] }, boards: BOARDS(), weekStart: '2017-04-24' }));
  },
  // a coinless event: eventCoin first, else the Story week's coin event, else null
  coinless_week_coin() {
    const B = BOARDS();
    assert.strictEqual(shownCoinOf({ event: ev('vs13', 0), boards: B, weekStart: '2017-05-01 00:00:00' }), '17002', 'week coin');
    assert.strictEqual(shownCoinOf({ event: ev('vs13', undefined), boards: B, weekStart: '2017-05-01' }), '17002');
    assert.strictEqual(shownCoinOf({ event: ev('gfest', 0), boards: B, weekStart: '2017-05-01' }), 'event:oTSUNaweb', 'eventCoin wins');
    // user 07-12: a merged event finds the eventCoin entry of one of its banners
    assert.strictEqual(shownCoinOf({ event: { ...ev('main', 0), banners: ['main', 'gfest'] }, boards: B, weekStart: '2017-05-08' }), 'event:oTSUNaweb', 'banner eventCoin');
    assert.strictEqual(shownCoinOf({ event: ev('x', 17001), boards: B, weekStart: '2017-05-01' }), '17001', 'its own coin wins');
    assert.strictEqual(shownCoinOf({ event: ev('vs13', 0), boards: B, weekStart: '2017-05-08' }), null);
    assert.strictEqual(shownCoinOf({ event: null, boards: B, weekStart: '2017-05-01' }), '17002', 'no event: the week coin');
    assert.strictEqual(shownCoinOf({ event: ev('x', 0), boards: null, weekStart: null }), null, 'no file');
    const w = world({ event: ev('vs13', 0), week: '2017-05-01 00:00:00' });
    assert.deepStrictEqual(w.mb.list(), [B1, B2]);
  },
  // update spends Cross Coins (costOf), pays each cell once, the completion node 23 once
  update_spends_multiPoint() {
    const w = world();
    w.player.multiPoint = 100;
    w.mb.list();
    let r = w.mb.update(A1, 1);
    assert.deepStrictEqual([r.ok, r.spent, r.completed], [true, 10, false]);
    assert.strictEqual(w.player.multiPoint, 90);
    assert.deepStrictEqual(w.grants, [[A1, 0, A1]]);
    r = w.mb.update(A1, 1);
    assert.deepStrictEqual([r.ok, r.why, w.player.multiPoint], [false, 'node', 90], 'already open: refused, nothing spent');
    r = w.mb.update(A1, 2);
    assert.deepStrictEqual([r.ok, r.spent, r.completed], [true, 20, true]);
    assert.strictEqual(w.player.multiPoint, 70);
    assert.deepStrictEqual(w.grants, [[A1, 0, A1], [A1, 1, A1], [A1, 22, A1]], 'completion once');
    assert.strictEqual(w.mb.update(A1, 0, true).ok, false, 'allOpen on a complete board');
    assert.strictEqual(w.grants.length, 3);
    assert.deepStrictEqual(w.mb.stateOf(A1).unlock, [1, 2]);
    // allOpen: every node at once
    w.event = ev('gf', 0); w.boards.eventCoin.gf = 'event:oTSUNaweb';
    r = w.mb.update(G1, 0, true);
    assert.deepStrictEqual([r.ok, r.spent, r.completed, w.player.multiPoint], [true, 2, true, 68]);
  },
  update_refused_without_coins() {
    const w = world();
    w.player.multiPoint = 5;
    const r = w.mb.update(A1, 1);
    assert.strictEqual(r.ok, false);
    assert.match(r.why, /coins 5 < 10/);
    assert.deepStrictEqual([w.player.multiPoint, w.grants.length, w.mb.stateOf(A1).unlock], [5, 0, []]);
    delete w.player.multiPoint;
    assert.strictEqual(w.mb.update(A1, 1).ok, false, 'no balance in the save');
  },
  update_refused_not_handed_out() {
    const w = world();
    w.player.multiPoint = 999;
    assert.deepStrictEqual(w.mb.update(B1, 1).why, 'not handed out', 'another coin');
    assert.deepStrictEqual(w.mb.update(A2, 1).why, 'not handed out', 'A2 waits for A1');
    assert.strictEqual(w.mb.update(4999001, 1).ok, false, 'not a Cross Board');
    assert.strictEqual(w.mb.update(9999999, 1).ok, false);
    assert.deepStrictEqual([w.player.multiPoint, w.grants.length], [999, 0]);
    assert.strictEqual(w.mb.stateOf(B1), undefined, 'no state for a board never handed out');
  },
  // openId 5: A2 opens once A1 is complete; the next check announces it
  open_chain() {
    const w = world();
    w.player.multiPoint = 100;
    w.mb.check(HOME);
    w.mb.update(A1, 0, true);
    assert.deepStrictEqual(w.mb.list(), [A1, A2]);
    assert.deepStrictEqual(w.mb.check(HOME).add, [A2]);
    assert.strictEqual(w.mb.update(A2, 1).ok, true);
    assert.strictEqual(w.player.multiPoint, 65);
  },
  // shared rows: B1's cells are the masu row named after A1, the reward goes out with B1's id (Booster key); the Booster cell of
  // B2 with B2; a chat phrase / Draw Ticket cell goes to grantSphereReward (31 recorded, 40 paid: server.js, wiring below)
  type31_recorded_type40_paid() {
    const w = world({ event: ev('b1', 17002) });
    w.player.multiPoint = 100;
    w.mb.update(B1, 1);
    assert.deepStrictEqual(w.grants, [[A1, 0, B1]], 'masu row of A1, board id B1');
    w.mb.update(B2, 1);
    assert.deepStrictEqual(w.grants.slice(1), [[B2, 0, B2], [B2, 22, B2]]);
    w.event = ev('gfest', 0);
    w.mb.update(G1, 1); w.mb.update(G1, 2);
    assert.deepStrictEqual(w.grants.slice(3).map(([, i]) => w.tables.sphereMasu.find((m) => m.masuId === G1).rewardSelect[i]), [31, 40, 2]);
  },
  // a medal that does not fit the medal storage goes to the Presents
  medal_full_to_presents() {
    const w = world({ medals: 300, cap: 300 });
    w.player.multiPoint = 10;
    assert.strictEqual(w.mb.update(A1, 1).ok, true);
    assert.deepStrictEqual(w.grants, []);
    assert.deepStrictEqual(w.presents.map((p) => [p.type, p.id, p.num]), [[3, 90035, 1]]);
  },
  // an old save (no multiSphere / multiSphereSent / multiPoint) and no multi_boards.json: nothing listed, nothing breaks
  old_save_and_empty() {
    for (const boards of [null, {}, { coins: {} }]) {
      const w = world({ boards, player: {} });
      assert.deepStrictEqual(w.mb.list({ setSent: true }), []);
      assert.deepStrictEqual(w.mb.check(HOME), { add: [], close: [] });
      assert.deepStrictEqual(w.mb.check(CLOSE), { add: [], close: [] });
      assert.strictEqual(w.mb.update(A1, 1).ok, false);
      assert.strictEqual(w.mb.stateOf(A1), undefined);
    }
    const w = world({ player: {} });
    assert.deepStrictEqual(w.mb.list(), [A1]);
    w.player.multiSphereSent = [String(A1)]; // a sent list of strings (hand-edited save)
    assert.deepStrictEqual(w.mb.check(HOME).add, []);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${e.stack}`); }
}

// ---- server.js on the local master_data, with KHUX_MULTI_BOARDS pointing at a missing file (whatever game_data holds) ----
// Synthetic board ids 2999001.. (outside the original type-9 range 2900001..2911102)
function wiring() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-test-multi-boards-'));
  process.env.KHUX_SAVE = path.join(dir, 'save.json');
  process.env.KHUX_MULTI_BOARDS = path.join(dir, 'missing-multi_boards.json');
  delete process.env.KHUX_REAL_NOW;
  delete process.env.KHUX_SERVER_TIME;
  const log = console.log, warn = console.warn;
  const quiet = (fn) => { console.log = () => {}; console.warn = () => {}; try { return fn(); } finally { console.log = log; console.warn = warn; } };
  const { _test: t } = quiet(() => require('./server'));
  const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };
  const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.error(`FAIL ${name}: ${e.stack}`); } };
  const p = t.player;
  call(t.respondUserCreate, { name: 'Prova', unionId: 1 });
  const type9 = new Set(t.masterRows('sphere').filter((r) => r.type === 9).map((r) => r.sphereBoardId));
  const cross = (list) => list.map((d) => d.sphereBoardId).filter((id) => type9.has(id) || (id >= 2999001 && id <= 2999999));

  run('wiring_type31_unlocked_type40_paid', () => {
    const m = masu(2999005, [[1, 31, 120, 1], [1, 40, 0, 2]], [2, 0, 1]);
    const tickets = p.limitedDrawTicket1 || 0;
    quiet(() => t.grantSphereReward(m, 0, 2999005));
    quiet(() => t.grantSphereReward(m, 0, 2999005));
    assert.deepStrictEqual(p.multiTalk, [120], 'chat phrase unlocked once (user 06-12)');
    quiet(() => t.grantSphereReward(m, 1, 2999005));
    assert.strictEqual(p.limitedDrawTicket1, tickets + 2, 'Draw Tickets paid');
  });
  run('wiring_booster_key_is_the_board', () => {
    let index = {};
    try { index = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'boosters.json'), 'utf8')); } catch { /* none */ }
    const id = Number(Object.keys(index.byId || {})[0]);
    if (!id) { console.log('  (skipped: no game_data/boosters.json)'); return; }
    const m = masu(2999001, [[1, 34, id, 1]], [2, 0, 1]); // a shared row: its own sphereBoardId names another board
    quiet(() => t.grantSphereReward(m, 0, 2999003));
    quiet(() => t.grantSphereReward(m, 0, 2999001));
    const from = (p.boosters || []).filter((b) => b.emblemId === id).map((b) => b.from.board);
    assert.deepStrictEqual(from.filter((b) => b === 2999003 || b === 2999001), [2999003, 2999001], 'one grant per board');
    p.boosters = [];
    quiet(() => t.grantSphereReward({ ...m, sphereBoardId: 4100001 }, 0));
    assert.strictEqual(p.boosters[0].from.board, 4100001, 'other boards: the masu row id as before');
  });
  run('wiring_no_file_no_crash', () => {
    p.multiSphere = { 2999001: { id: 9999, unlock: [1], getDatetime: 0 } }; p.multiSphereSent = [2999001];
    const all = quiet(() => t.userSphereAll({ setSent: true }));
    assert.ok(Array.isArray(all.userSphereDatas));
    assert.deepStrictEqual(cross(all.userSphereDatas), [], 'no Cross Board listed');
    const b = call(t.respondSphereCheck, CLOSE);
    assert.ok(Array.isArray(b.closeEventSphereBoardIds));
    assert.deepStrictEqual(cross(call(t.respondSphereCheck, HOME).userSphere.userSphereDatas), []);
    assert.strictEqual(t.multiBoards().isMultiBoard(2999001), false, 'a synthetic id has no master row');
    assert.deepStrictEqual(t.multiBoards().active(), [], 'no file: no board, whatever the Story week');
    assert.ok(call(t.respondSphereCheck, CLOSE).closeEventSphereBoardIds.includes(2999001), 'a board held from before is closed');
    assert.ok(Array.isArray(t.multiBoards().list()));
  });
  fs.rmSync(dir, { recursive: true, force: true });
}
try { wiring(); } catch (e) { failed++; console.error(`FAIL wiring: ${e.stack}`); }

if (failed) { console.error(`test-multi-boards: ${failed} FAIL`); process.exit(1); }
console.log('test-multi-boards: all passed');
process.exit(0);
