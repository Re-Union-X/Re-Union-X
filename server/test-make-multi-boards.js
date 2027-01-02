// Cross Boards generator (make-multi-boards.js, Union Cross Part 2 Task 2): a synthetic table, then the real private files
// read-only when present (no file is written).
//   node server/test-make-multi-boards.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { buildMultiBoards, ID_MIN, ID_MAX } = require('./make-multi-boards');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

const N = 23;
const arr = (cells) => { const a = Array(N).fill(0); for (const [i, v] of Object.entries(cells)) a[i] = v; return a; };
// one donor board: id, cells {index: [cost, sel, rewardId, value]}
function board(id, cells, extra = {}) {
  const sphere = Object.assign({ sphereBoardId: id, boardName: `Board ${id}`, kindId: 0, boardId: 9, arryId: id + 1000000, masuId: id + 2000000,
    type: 9, openId: 3, openParam: 0, price: 0, detailUrl: '', startDatetime: '2015-01-01 08:00:00', endDatetime: '2099-12-31 23:59:59' }, extra);
  const pick = (k) => arr(Object.fromEntries(Object.entries(cells).map(([i, c]) => [i, c[k]])));
  const masu = { masuId: sphere.masuId, sphereBoardId: id, spherePoint: pick(0), rewardSelect: pick(1), medalCategory: arr({}), rewardId: pick(2),
    rewardExpand: arr({}), rewardExpandId: arr({}), rewardValue: pick(3), burstUpperNumber: arr({}) };
  const array = { arryId: sphere.arryId, spCol4: [1000, 1002, 1, 0, 0, 0, 0, 0, 0], spCol3: Array(9).fill(0), spCol2: Array(9).fill(0), spCol1: Array(9).fill(0), spCol0: Array(9).fill(0) };
  return { sphere, masu, array };
}
const rowsOf = (boards) => ({ sphere: boards.map((b) => b.sphere), sphereArray: boards.map((b) => b.array), sphereMasu: boards.map((b) => b.masu) });
const master = () => ({
  medal: [{ medalId: 90016, name: 'Magic Mirror', rare: 5 }, { medalId: 301495, name: 'Blue Fairy [SA Bonus LV 1]', rare: 6 }],
  material: [{ materialId: 50 }], title: [{ titleId: 12132 }], avatarParts: [{ avatarPartsId: 202042 }, { avatarPartsId: 71 }],
  multiTalk: [{ talkId: 337 }], petParts: [{ petPartsId: 402098 }], sphere: [], sphereArray: [], sphereMasu: [],
});
const boosters = { byId: { 1804001: { name: 'Booster [X] +5%' } }, byName: { 'Booster [X] +5%': [1804001] } };
const table = (coins, extra = {}) => Object.assign({ coins, weekCoin: { '2020-01-02': 17 }, eventCoin: { abc: 17 } }, extra);

const plain = () => board(2910001, {
  0: [0, 0, 0, 0], 1: [200, 2, 0, 10], 2: [250, 3, 90016, 0], 3: [100, 5, 50, 3], 4: [120, 7, 12132, 0], 5: [130, 20, 202042, 0],
  6: [140, 23, 71, 0], 7: [150, 31, 337, 0], 8: [160, 33, 402098, 0], 9: [170, 34, 1804001, 0], 10: [180, 40, 40, 1], 11: [190, 41, 0, 10],
  22: [0, 3, 90016, 0],
});

run('rows_copied_unchanged', () => {
  const b = plain();
  const r = buildMultiBoards({ table: table({ 17: [2910001] }), rows: rowsOf([b]), master: master(), boosters });
  const m = r.sphereMasu[0];
  assert.deepStrictEqual(m.spherePoint, b.masu.spherePoint);
  // the one change: the Draw Ticket under the old Platinum code 40 is written as 41 id 0 (I-595)
  const was40 = b.masu.rewardSelect.indexOf(40);
  assert.ok(was40 > 0);
  assert.deepStrictEqual(m.rewardSelect, b.masu.rewardSelect.map((x, i) => (i === was40 ? 41 : x)));
  assert.deepStrictEqual(m.rewardId, b.masu.rewardId.map((x, i) => (i === was40 ? 0 : x)));
  assert.deepStrictEqual(m.rewardValue, b.masu.rewardValue);
  assert.deepStrictEqual(r.sphereArray[0], b.array);
  assert.deepStrictEqual(r.sphere[0], { ...b.sphere, detailUrl: '', price: 0 });
  assert.deepStrictEqual(r.labels, {});
});

run('board_array_masu_rows_exist', () => {
  const a = plain(), b = board(2910002, { 1: [10, 2, 0, 5], 22: [0, 3, 90016, 0] }), c = board(2910003, { 1: [10, 2, 0, 5], 22: [0, 2, 0, 5] });
  const r = buildMultiBoards({ table: table({ 17: [2910001, 2910002] }), rows: rowsOf([a, b, c]), master: master(), boosters });
  assert.deepStrictEqual(r.sphere.map((x) => x.sphereBoardId), [2910001, 2910002]); // 2910003 is in no coin: no row
  for (const s of r.sphere) {
    assert.strictEqual(r.sphereArray.filter((x) => x.arryId === s.arryId).length, 1);
    assert.strictEqual(r.sphereMasu.filter((x) => x.masuId === s.masuId).length, 1);
  }
  assert.deepStrictEqual(r.coins, { 17: [2910001, 2910002] });
  assert.deepStrictEqual(r.weekCoin, { '2020-01-02': 17 });
  assert.deepStrictEqual(r.eventCoin, { abc: 17 });
  assert.deepStrictEqual(r.report.notInCoins, [2910003]);
});

run('shared_rows_written_once', () => {
  // two boards on one layout and one set of cells (as 83 / 88 groups of the original): one array row, one masu row, both labelled
  const a = board(2910010, { 1: [10, 3, 90206, 0], 22: [0, 2, 0, 5] });
  const b = board(2910011, { 1: [10, 3, 90206, 0], 22: [0, 2, 0, 5] }, { arryId: a.sphere.arryId, masuId: a.sphere.masuId });
  const donorMedals = [{ medalId: 90206, name: 'Blue Fairy [SA Bonus LV 1]', rare: 6 }];
  const r = buildMultiBoards({ table: table({ 17: [2910010], 18: [2910011] }), rows: { ...rowsOf([a, b]), sphereArray: [a.array], sphereMasu: [a.masu] },
    master: master(), boosters, donorMedals });
  assert.deepStrictEqual([r.sphere.length, r.sphereArray.length, r.sphereMasu.length], [2, 1, 1]);
  assert.deepStrictEqual(r.labels, { 2910010: ['medalByName'], 2910011: ['medalByName'] });
  assert.strictEqual(r.sphereMasu[0].rewardId[1], 301495);
  // a shared masu with ticket cells under two board names that name different tickets stops
  const c = board(2910012, { 1: [10, 41, 41, 1], 22: [0, 2, 0, 5] }, { boardName: 'Spooky Cookie' });
  const d = board(2910013, {}, { boardName: 'Draw Ticket', arryId: c.sphere.arryId, masuId: c.sphere.masuId });
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910012, 2910013] }), rows: { ...rowsOf([c, d]), sphereArray: [c.array], sphereMasu: [c.masu] },
    master: master(), boosters }), /shares masu/);
});

run('unresolved_reward_stops', () => {
  const b = board(2910004, { 1: [10, 3, 777, 0], 22: [0, 2, 0, 5] });
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910004] }), rows: rowsOf([b]), master: master(), boosters }),
    (e) => /2910004/.test(e.message) && /cell 1\b/.test(e.message) && /777/.test(e.message));
  const t = board(2910005, { 1: [10, 31, 999, 0], 22: [0, 2, 0, 5] });
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910005] }), rows: rowsOf([t]), master: master(), boosters }), /2910005 cell 1/);
  // a coin that names a board missing from the source stops too
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910099] }), rows: rowsOf([]), master: master(), boosters }), /2910099/);
});

run('declared_unresolved_labelled', () => {
  const b = board(2910006, { 1: [10, 34, 1712001, 0], 2: [20, 2, 0, 5], 22: [0, 2, 0, 5] });
  const config = { standIn: { '34:1712001': { sel: 34, id: 1804001, value: 1, why: 'Booster [Darkside] +25% not built' } } };
  const r = buildMultiBoards({ table: table({ 17: [2910006] }), rows: rowsOf([b]), master: master(), boosters, config });
  const m = r.sphereMasu[0];
  assert.strictEqual(m.rewardSelect[1], 34);
  assert.strictEqual(m.rewardId[1], 1804001);
  assert.deepStrictEqual(r.labels, { 2910006: ['boardStandIn'] });
  assert.strictEqual(r.report.standIn.length, 1);
  assert.deepStrictEqual(r.report.standIn[0], { board: 2910006, cell: 1, from: '34:1712001', to: '34:1804001', why: 'Booster [Darkside] +25% not built' });
  // a stand-in that does not resolve itself stops the build
  const bad = { standIn: { '34:1712001': { sel: 3, id: 5555, why: 'x' } } };
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910006] }), rows: rowsOf([b]), master: master(), boosters, config: bad }), /stand-in/);
});

run('resolved_by_name_labelled', () => {
  // a donor medal id our master lacks, matched by name + rarity (donor medal table); a Booster copy by name; a seasonal ticket by
  // the board name
  const b = board(2910007, { 1: [10, 3, 90206, 0], 2: [10, 34, 1804006, 0], 3: [10, 41, 41, 10], 22: [0, 2, 0, 5] }, { boardName: 'Spooky Cookie' });
  const donorMedals = [{ medalId: 90206, name: 'Blue Fairy [SA Bonus LV 1]', rare: 6 }];
  const donorBoosters = [{ emblemId: 1804006, name: 'Booster [X] +5%' }];
  const r = buildMultiBoards({ table: table({ 17: [2910007] }), rows: rowsOf([b]), master: master(), boosters, donorMedals, donorBoosters });
  const m = r.sphereMasu[0];
  assert.deepStrictEqual([m.rewardId[1], m.rewardId[2], m.rewardId[3]], [301495, 1804001, 2]);
  assert.deepStrictEqual(r.labels, { 2910007: ['boosterIdByName', 'medalByName', 'ticketByBoardName'] });
});

// ticketByBoard (06-12): a board whose name does not say its currency («Completion Rewards», Feb 2021: Moogle Points by the notices);
// boards sharing the masu row must agree, else stop (an override never changes another board's cell silently)
run('ticket_by_board_override', () => {
  let k = 0;
  const at = (f, re) => { k++; try { assert.throws(f, re); } catch (e) { throw new Error(`throw #${k}: ${e.message}`); } };
  const cells = { 1: [10, 5, 50, 1], 2: [10, 41, 41, 50], 22: [0, 2, 0, 5] };
  const a = board(2911064, cells, { boardName: 'Completion Rewards' });
  const b = board(2911085, cells, { boardName: 'Completion Rewards', masuId: a.sphere.masuId, arryId: a.sphere.arryId });
  const c = board(2911053, { 1: [10, 41, 41, 10], 22: [0, 2, 0, 5] }, { boardName: 'Completion Rewards' });
  const why = 'notice: 50 Moogle Points';
  const config = { ticketByBoard: { 2911064: { ticket: 3, why }, 2911085: { ticket: 3, why } } };
  const r = buildMultiBoards({ table: table({ 17: [2911053, 2911064, 2911085] }), rows: rowsOf([a, b, c]), master: master(), boosters, config });
  const masu = (id) => r.sphereMasu.find((x) => x.masuId === r.sphere.find((y) => y.sphereBoardId === id).masuId);
  assert.deepStrictEqual([masu(2911064).rewardSelect[2], masu(2911064).rewardId[2], masu(2911064).rewardValue[2]], [41, 3, 50]);
  assert.strictEqual(masu(2911085), masu(2911064)); // one shared row
  assert.strictEqual(masu(2911053).rewardId[1], 0);  // no override: the name, Draw Ticket
  assert.deepStrictEqual(r.labels, { 2911053: ['ticketByBoardName'], 2911064: ['ticketByBoard'], 2911085: ['ticketByBoard'] });
  assert.deepStrictEqual(r.report.ticketByBoard, [{ board: 2911064, cell: 2, from: '41:41', to: '41:3' }]);
  // an override on one board only of a shared masu row: stop
  const one = { ticketByBoard: { 2911064: { ticket: 3, why } } };
  at(() => buildMultiBoards({ table: table({ 17: [2911064, 2911085] }), rows: rowsOf([a, b]), master: master(), boosters, config: one }), /2911085: shares masu/);
  // a board not handed out, a ticket out of range, a board without a ticket cell: stop
  at(() => buildMultiBoards({ table: table({ 17: [2911053] }), rows: rowsOf([c]), master: master(), boosters, config: one }), /2911064: in ticketByBoard but not handed out/);
  at(() => buildMultiBoards({ table: table({ 17: [2911053] }), rows: rowsOf([c]), master: master(), boosters, config: { ticketByBoard: { 2911053: { ticket: 4 } } } }), /ticket 4 is not 0\.\.3/);
  const d = board(2910002, { 1: [10, 2, 0, 5], 22: [0, 2, 0, 5] });
  at(() => buildMultiBoards({ table: table({ 17: [2910002] }), rows: rowsOf([d]), master: master(), boosters, config: { ticketByBoard: { 2910002: { ticket: 3 } } } }), /no ticket \(41\) cell/);
});

run('held_boards_left_out', () => {
  // a held board: no rows, out of coins (a coin left empty disappears), in report.held; its unresolved reward does not stop
  const a = plain(), h = board(2910020, { 1: [10, 34, 1802013, 0], 22: [0, 2, 0, 5] });
  const config = { heldBoards: { 2910020: 'group code unproven' } };
  const r = buildMultiBoards({ table: table({ 17: [2910001, 2910020], 18: [2910020] }), rows: rowsOf([a, h]), master: master(), boosters, config });
  assert.deepStrictEqual(r.sphere.map((x) => x.sphereBoardId), [2910001]);
  assert.deepStrictEqual(r.coins, { 17: [2910001] });
  assert.deepStrictEqual(r.report.held, [{ board: 2910020, coin: '17', why: 'group code unproven' }, { board: 2910020, coin: '18', why: 'group code unproven' }]);
  // a held id that is in no coin is a typo: stop
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910001] }), rows: rowsOf([a]), master: master(), boosters, config }), /2910020: in heldBoards but in no coin/);
});

run('attach_boards_to_served_coin', () => {
  // I-399 (user 07-12): boards of a week with no served event, appended after the own boards of the nearest event's coin
  const a = plain(), x = board(2910040, { 1: [10, 2, 0, 5], 22: [0, 2, 0, 5] }), y = board(2910041, { 1: [10, 2, 0, 5], 22: [0, 2, 0, 5] }, { openId: 5, openParam: 2910040 });
  const config = { attachBoards: [{ boards: [2910040, 2910041], toCoin: '17', eventKey: 'abc', eventName: 'Event A', fromCoin: '99', theme: 'Lost Week', from: '2019-03-09', to: '2019-03-18', why: 'test' }] };
  const r = buildMultiBoards({ table: table({ 17: [2910001] }), rows: rowsOf([a, x, y]), master: master(), boosters, config });
  assert.deepStrictEqual(r.coins, { 17: [2910001, 2910040, 2910041] }, 'after the own boards');
  assert.deepStrictEqual(r.sphere.map((b) => b.sphereBoardId), [2910001, 2910040, 2910041]);
  assert.deepStrictEqual(r.labels, { 2910040: ['attachedBoard'], 2910041: ['attachedBoard'] });
  assert.deepStrictEqual(r.openAfter, { 2910041: 2910040 }, 'chain inside the attached group');
  assert.deepStrictEqual(r.report.notInCoins, []);
  assert.deepStrictEqual(r.report.attached, [{ eventKey: 'abc', eventName: 'Event A', toCoin: '17', fromCoin: '99', theme: 'Lost Week', from: '2019-03-09', to: '2019-03-18', boards: 2 }]);
  // a board already in a coin, a coin not served, a board not in the source: stop
  const bad = (att, coins = { 17: [2910001, 2910040] }) => () => buildMultiBoards({ table: table(coins), rows: rowsOf([a, x, y]), master: master(), boosters, config: { attachBoards: [att] } });
  assert.throws(bad({ ...config.attachBoards[0], boards: [2910040] }), /2910040: in attachBoards but already in a coin/);
  assert.throws(bad({ ...config.attachBoards[0], toCoin: '55' }, { 17: [2910001] }), /toCoin 55 is not a served coin/);
  assert.throws(bad({ ...config.attachBoards[0], boards: [2910099] }, { 17: [2910001] }), /2910099: in attachBoards but not a type-9 row/);
});

run('booster_group_deduced_label', () => {
  // fix 2 (user 06-12): a Booster whose medal group is deduced (FINAL FANTASY, Organization XIII) labels its board
  const h = board(2910187, { 4: [10, 34, 1802013, 0], 22: [0, 2, 0, 5] });
  const b2 = { byId: { ...boosters.byId, 1802013: { name: 'Booster [FINAL FANTASY] +25%', labels: ['boosterEffect', 'boosterGroupDeduced'] } }, byName: boosters.byName };
  const r = buildMultiBoards({ table: table({ 17: [2910001, 2910187] }), rows: rowsOf([plain(), h]), master: master(), boosters: b2 });
  assert.deepStrictEqual(r.labels, { 2910187: ['boosterGroupDeduced'] });
  assert.deepStrictEqual(r.report.boosterGroupDeduced, [{ board: 2910187, cell: 4, from: '34:1802013', to: '34:1802013' }]);
  assert.strictEqual(r.sphereMasu.find((m) => m.masuId === h.masu.masuId).rewardId[4], 1802013, 'the id is unchanged');
});

run('talk_start_phrases_on_no_board', () => {
  // the starting set = the multiTalk phrases no type-9 board of the source pays, handed out or not
  const m = master();
  m.multiTalk = [1, 2, 337, 338, 339].map((talkId) => ({ talkId }));
  const other = board(2910030, { 1: [10, 31, 338, 0], 22: [0, 2, 0, 5] }); // in no coin: its phrase is still a board phrase
  const r = buildMultiBoards({ table: table({ 17: [2910001] }), rows: rowsOf([plain(), other]), master: m, boosters });
  assert.deepStrictEqual(r.talkStart, [1, 2, 339]);
  assert.deepStrictEqual(r.report.talk, { phrases: 5, start: 3, onServedBoards: 1, onlyOnBoardsNotServed: 1 });
});

run('open_after_from_openId5', () => {
  const a = plain(), b = board(2910008, { 1: [10, 2, 0, 5], 22: [0, 2, 0, 5] }, { openId: 5, openParam: 2910001 });
  const c = board(2910009, { 1: [10, 2, 0, 5], 22: [0, 2, 0, 5] }, { openId: 3, openParam: 2910001 }); // stray param: open at start
  const r = buildMultiBoards({ table: table({ 17: [2910001, 2910008, 2910009] }), rows: rowsOf([a, b, c]), master: master(), boosters });
  assert.deepStrictEqual(r.openAfter, { 2910008: 2910001 });
});

run('id_collision_stops', () => {
  const m = master();
  m.sphereArray = [{ arryId: 3910001 }];
  assert.throws(() => buildMultiBoards({ table: table({ 17: [2910001] }), rows: rowsOf([plain()]), master: m, boosters }), /3910001/);
});

// the real private files, read-only
const { DEFAULT_SRC, DEFAULT_TABLE, loadInputs } = require('./make-multi-boards');
const SRC = process.env.KHUX_MULTI_BOARDS_SRC || DEFAULT_SRC, TABLE = process.env.KHUX_CROSS_BOARDS || DEFAULT_TABLE;
if (fs.existsSync(path.join(SRC, 'sphere.json')) && fs.existsSync(TABLE)) {
  run('real_files', () => {
    const inp = loadInputs({ masterDir: path.join(__dirname, 'master_data'), gameDir: path.join(__dirname, 'game_data'), src: SRC, tableFile: TABLE });
    // the Booster index make-game-tables writes just before this generator (make-emblems, from the private Booster records)
    const BOOSTERS = process.env.KHUX_BOOSTERS || 'D:/Progetto_Restauro_KH_UX/tmp/events/boosters/boosters.json';
    if (fs.existsSync(BOOSTERS)) inp.boosters = require('./make-emblems').makeEmblems(JSON.parse(fs.readFileSync(BOOSTERS, 'utf8'))).index;
    assert.strictEqual(inp.rows.sphere.filter((r) => r.type === 9).length, 1102);
    const r = buildMultiBoards(inp);
    const handed = Object.values(r.coins).flat();
    assert.strictEqual(r.sphere.length, handed.length);
    assert.strictEqual(new Set(r.sphereArray.map((x) => x.arryId)).size, r.sphereArray.length, 'a sphereArray row written twice');
    assert.strictEqual(new Set(r.sphereMasu.map((x) => x.masuId)).size, r.sphereMasu.length, 'a sphereMasu row written twice');
    for (const id of handed) {
      const s = r.sphere.find((x) => x.sphereBoardId === id);
      assert.ok(s, `board ${id} has no sphere row`);
      assert.ok(id >= ID_MIN && id <= ID_MAX, `board ${id} outside ${ID_MIN}..${ID_MAX}`);
      assert.strictEqual(r.sphereArray.filter((x) => x.arryId === s.arryId).length, 1, `board ${id}: sphereArray`);
      assert.strictEqual(r.sphereMasu.filter((x) => x.masuId === s.masuId).length, 1, `board ${id}: sphereMasu`);
    }
    // fix 2 (user 06-12): the FINAL FANTASY, 7★ R Booster and Organization XIII boards are served (Boosters built), none held
    if (inp.boosters && [1802013, 1807004, 1808001].every((id) => String(id) in inp.boosters.byId)) {
      assert.deepStrictEqual(r.report.held, []);
      for (const id of [2910187, 2910283, 2910290]) assert.ok(handed.includes(id), `board ${id} handed out`);
      assert.deepStrictEqual(r.labels[2910187], ['boosterGroupDeduced']);
      assert.deepStrictEqual(r.labels[2910290], ['boosterGroupDeduced']);
      assert.strictEqual(r.labels[2910283], undefined, '7★ R: group code 180702 of the donor, as Prime 7★');
    }
    // chat phrases: talkIds 1-20 and the 16 on no board are the starting set (research 06-12)
    if (inp.master.multiTalk.length === 280) {
      assert.deepStrictEqual(r.talkStart, [...Array.from({ length: 20 }, (_, i) => i + 1), 103, 104, 105, 106, 107, 108, 141, 142, 143, 144, 149, 150, 151, 152, 176, 204]);
    }
    // I-399 (user 07-12): the 55 boards of the weeks with no served event are attached (multi_boards_config.json attachBoards)
    if ((inp.config.attachBoards || []).length) {
      assert.deepStrictEqual(r.report.notInCoins, [], 'every source board handed out');
      assert.strictEqual(r.report.attached.reduce((n, a) => n + a.boards, 0), 55);
      assert.strictEqual(Object.values(r.labels).filter((l) => l.includes('attachedBoard')).length, 55);
      assert.strictEqual(r.report.talk.onlyOnBoardsNotServed, 0, 'no chat phrase left on a board not served');
    }
    console.log(`  real: talk ${JSON.stringify(r.report.talk)}, held ${r.report.held.length}`);
    console.log(`  real: ${r.sphere.length} boards, cells by rewardSelect ${JSON.stringify(r.report.cellsBySelect)}, labels ${JSON.stringify(r.report.labelCounts)}`);
  });
} else console.log('skip real_files (private source or cross_boards.json absent)');

run('patch_missing_warns_corrupt_throws', () => {
  const { patch } = require('./make-multi-boards');
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mmb-'));
  const old = process.env.KHUX_CROSS_BOARDS; const warn = console.warn; let warned = 0;
  try {
    console.warn = () => { warned++; };
    process.env.KHUX_CROSS_BOARDS = path.join(tmp, 'absent.json');
    assert.strictEqual(patch(tmp, path.join(tmp, 'g1')), null);
    assert.ok(warned > 0, 'warning');
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'g1', 'multi_boards.json'), 'utf8')).coins, {}, 'no rows');
    const bad = path.join(tmp, 'bad.json'); fs.writeFileSync(bad, '{not json');
    process.env.KHUX_CROSS_BOARDS = bad;
    assert.throws(() => patch(tmp, path.join(tmp, 'g2')), /JSON|position|Unexpected/i);
  } finally {
    console.warn = warn; if (old === undefined) delete process.env.KHUX_CROSS_BOARDS; else process.env.KHUX_CROSS_BOARDS = old;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

if (failed) { console.log(`${failed} FAILED`); process.exit(1); }
console.log('all ok');
