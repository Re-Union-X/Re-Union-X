// I-384 / I-385 (tester reports 03-12), without a client:
//   node server/test-medal-lock-newest.js [master folder]   (default server/master_data)
// - I-384: a new medal is dated a whole second after the latest one the player owns, even when that one is in the future (phone
//   date moved ahead, bench -RealNow): equal dates mixed the new medals into the older ones in the Medal List «Newest» sort.
// - I-385: locking / unlocking a stack cell locks / unlocks every copy in it (one cell before and after), and a cell id that
//   vanishes (merged into another stack) is sent in deleteUserMedalIds.
// Does not touch server/save: KHUX_SAVE points to a temporary file.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const SAVE = path.join(os.tmpdir(), `khux-test-locknew-${process.pid}.json`);
process.env.KHUX_MASTER_DIR = MASTER;
process.env.KHUX_SAVE = SAVE;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const medal = JSON.parse(fs.readFileSync(path.join(MASTER, 'medal.json'), 'utf8'));
const call = (fn, ...a) => { let b = null; quiet(() => fn({ writeHead() {}, setHeader() {}, end(x) { b = JSON.parse(x.toString('utf8')); } }, ...a)); return b; };

const p = t.player;
Object.assign(p, { created: true, money: 0, medals: [], medalState: {}, medalLocks: {}, lastClearStageId: 0 });
const pack = medal.find((r) => r.validPack && r.medalId < 300000);
const solo = medal.find((r) => !r.validPack && r.type === 1 && r.rare === 6);
assert.ok(pack && solo, 'a stackable and a normal medal in the master');

// ---- I-384 -------------------------------------------------------------------------------------------------------------------
const future = t.realNow() + 6 * 86400000; // a week-ahead session (the tester's phone date, the bench -RealNow)
p.medals.push({ userMedalId: 101, medalId: solo.medalId, level: 1, getDatetime: future });
quiet(() => t.grantItem(3, solo.medalId, 2));
const fresh = p.medals.filter((m) => m.userMedalId > 101);
assert.equal(fresh.length, 2);
for (const m of fresh) assert.ok(m.getDatetime >= future + 1000, `new medal ${m.userMedalId} dated after the latest by a second`);
const sent = new Map(quiet(() => t.userMedalsData(t.serverTime())).map((m) => [m.userMedalId, m.getDatetime]));
assert.ok(sent.get(fresh[0].userMedalId) > sent.get(101), `client date of the new medal after the old one (${sent.get(fresh[0].userMedalId)} vs ${sent.get(101)})`);
// the real clock: plain now
p.medals = [{ userMedalId: 101, medalId: solo.medalId, level: 1, getDatetime: t.realNow() - 86400000 }];
const before = t.realNow();
quiet(() => t.grantItem(3, solo.medalId, 1));
assert.ok(p.medals[1].getDatetime >= before && p.medals[1].getDatetime <= t.realNow() + 1, 'with no later medal: realNow()');
log('ok newest_after_latest');

// ---- I-385 -------------------------------------------------------------------------------------------------------------------
p.medals = []; p.medalLocks = {};
for (let i = 0; i < 30; i++) p.medals.push({ userMedalId: 200 + i, medalId: pack.medalId, level: 1, getDatetime: t.realNow() });
const cells = () => t.stackedMedalList().filter((c) => c.medalId === pack.medalId);
assert.equal(cells().length, 1);
const head = cells()[0].userMedalId;
let r = call(t.respondMedalLock, { userMedalIds: [head], isLocks: [1] });
assert.equal(cells().length, 1, 'locking a stack keeps one cell');
assert.equal(cells()[0].number, 30, 'all 30 copies in the locked cell');
assert.ok(cells()[0].copies.every((id) => p.medalLocks[id]), 'every copy locked');
assert.deepEqual(r.deleteUserMedalIds, [], 'same cell id: nothing to delete');
const cell = r.userMedals.find((m) => m.userMedalId === head);
assert.equal(cell.lock, 1, 'the cell is sent locked');
// I-386: only the touched cell, not the whole list (a full save sent ~1 MB and the client froze ~10 s)
p.medals.push({ userMedalId: 900, medalId: solo.medalId, level: 1, getDatetime: t.realNow() });
r = call(t.respondMedalLock, { userMedalIds: [head], isLocks: [0] });
assert.deepEqual(r.userMedals.map((m) => m.userMedalId), [head], 'the answer carries only the unlocked cell');
r = call(t.respondMedalLock, { userMedalIds: [head], isLocks: [1] });
p.medals.pop();
r = call(t.respondMedalLock, { userMedalIds: [head], isLocks: [0] });
assert.equal(cells().length, 1, 'unlocking keeps one cell');
assert.ok(!Object.keys(p.medalLocks).length, 'no copy left locked');
// an unlocked stack and a locked one of the same medal: unlocking the locked one merges them, its cell id goes
p.medalLocks = {}; for (let i = 15; i < 30; i++) p.medalLocks[200 + i] = 1;
assert.equal(cells().length, 2);
r = call(t.respondMedalLock, { userMedalIds: [215], isLocks: [0] });
assert.equal(cells().length, 1, 'merged into one cell');
assert.deepEqual(r.deleteUserMedalIds, [215], 'the merged cell id is deleted on the client');
log('ok stack_lock_whole_cell');

try { fs.unlinkSync(SAVE); } catch { /* not written */ }
log('test-medal-lock-newest: OK');
