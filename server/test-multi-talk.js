// Union Cross chat phrases (GET /multi/talk, 159). I-299 (tester 22-11): an empty list softlocked «Select a chat phrase».
// User 06-12 «like the original»: the list is the phrases the player owns = the starting set (multi_boards.json talkStart: talkIds
// 1-20, never a reward, and the phrases on no Cross Board) and the phrases unlocked by buying their Cross Board cell (player.multiTalk).
// Older saves: player.multiTalk is built once from player.multiTalkCells and the type-31 cells of the boards already bought.
'use strict';
const assert = require('assert');
const { makeMulti, migrateTalk, unlockTalk, talkIdsOf } = require('./multi');

// 40 phrases: 1-20 the starting set, 21-36 on boards, 37-40 on no board (starting set too)
const talkRows = Array.from({ length: 40 }, (_, i) => ({ talkId: 40 - i, category: 1, talk: `t${40 - i}`, imageId: 0, motionId: 0 }));
const START = [...Array.from({ length: 20 }, (_, i) => i + 1), 37, 38, 39, 40];
// one Cross Board 2910050 (nodes 1-3, phrase 21 on node 2, phrase 22 as completion reward), one board of another type with a 31 cell
const N = 23, arr = (o) => { const a = Array(N).fill(0); for (const [k, v] of Object.entries(o)) a[k] = v; return a; };
const tables = {
  multiTalk: talkRows,
  sphere: [{ sphereBoardId: 2910050, type: 9, arryId: 1, masuId: 11 }, { sphereBoardId: 4100001, type: 4, arryId: 2, masuId: 12 }],
  sphereArray: [{ arryId: 1, spCol4: [1, 2, 3, 0, 0, 0, 0, 0, 0] }, { arryId: 2, spCol4: [1, 0, 0, 0, 0, 0, 0, 0, 0] }],
  sphereMasu: [{ masuId: 11, rewardSelect: arr({ 0: 2, 1: 31, 2: 2, 22: 31 }), rewardId: arr({ 1: 21, 22: 22 }) },
    { masuId: 12, rewardSelect: arr({ 0: 31 }), rewardId: arr({ 0: 30 }) }],
};
const master = (t) => tables[t] || [];

function harness(player, boards = { talkStart: START }) {
  let saves = 0, out = null;
  const m = makeMulti({
    masterRows: master, player, savePlayer: () => { saves++; }, ret: () => ({ code: 0 }), boards: () => boards,
    send: (res, code, body) => { out = body; }, serverTime: () => '2026-11-25 00:00:00', userPointData: () => ({}),
    userKeybladesData: () => [], publicHost: () => '127.0.0.1', schemaResponse: () => ({}),
  });
  return { talk: (body) => { m.respond('multitalk', {}, body); return out.multiTalkIds; }, saves: () => saves };
}

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack}`); } };

run('new_player_starting_set', () => {
  const p = {};
  const h = harness(p);
  assert.deepStrictEqual(h.talk(undefined), START, 'talkIds 1-20 and the phrases on no board');
  assert.deepStrictEqual(p.multiTalk, [], 'nothing unlocked yet');
  assert.deepStrictEqual(h.talk({ multiTalkIds: [25, 26] }), START, 'a body unlocks nothing');
});

run('bought_cell_unlocks_once', () => {
  const p = {};
  const h = harness(p);
  assert.strictEqual(unlockTalk(p, master, 25), true);
  assert.strictEqual(unlockTalk(p, master, 25), false, 'once');
  assert.deepStrictEqual(p.multiTalk, [25]);
  assert.deepStrictEqual(h.talk(), [...START.slice(0, 20), 25, 37, 38, 39, 40], 'offered in talkId order');
  unlockTalk(p, master, 999);
  assert.ok(!h.talk().includes(999), 'an id outside the table is never offered');
  assert.deepStrictEqual(talkIdsOf([1, 2, 3], [1], [3]), [1, 3]);
});

run('old_save_migration', () => {
  // a save of 06-12: multiTalkCells recorded (phrase 30), board 2910050 node 2 bought and the board complete (phrase 22 = completion)
  const p = { multiTalkCells: [30], multiSphere: { 2910050: { id: 1, unlock: [1, 2, 3], getDatetime: 0 }, 4100001: { id: 2, unlock: [1] } } };
  const h = harness(p);
  const ids = h.talk();
  assert.deepStrictEqual(p.multiTalk, [21, 22, 30], 'recorded cells + bought node + completion; the type-4 board is not a Cross Board');
  assert.deepStrictEqual(ids, [...START.slice(0, 20), 21, 22, 30, 37, 38, 39, 40]);
  assert.strictEqual(h.saves(), 1, 'the migration is saved');
  h.talk();
  assert.strictEqual(h.saves(), 1, 'once');
  // a board not complete: its node only
  const q = { multiSphere: { 2910050: { id: 1, unlock: [2] } } };
  migrateTalk(q, master);
  assert.deepStrictEqual(q.multiTalk, [21]);
  // the first unlock of an old save migrates it first
  const r = { multiTalkCells: [30] };
  unlockTalk(r, master, 23);
  assert.deepStrictEqual(r.multiTalk, [23, 30]);
});

run('no_board_index_every_phrase', () => {
  const p = {};
  const all = talkRows.map((r) => r.talkId).sort((a, b) => a - b);
  assert.deepStrictEqual(harness(p, null).talk(), all, 'no multi_boards.json: no board can unlock a phrase, so every one');
  assert.deepStrictEqual(harness({}, { coins: {} }).talk(), all, 'an index without talkStart (before the regen): every phrase');
  assert.deepStrictEqual(harness({}, { talkStart: [] }).talk(), all.slice(0, 20), 'never an empty list (I-299)');
});

if (failed) { console.log(`test-multi-talk: ${failed} FAILED`); process.exit(1); }
console.log('test-multi-talk: OK');
