// I-169 (user 03-12): the Subslot Kyroo stack (validPack 1, ver 3.4.3), without a client:
//   node server/test-subslot-stack.js [master folder]   (default server/master_data)
// - the 24 type-10 rows are stackable;
// - a sub-slot holding a stack cell id still shows a cell of that medal after its head copy is gone (sold / spent) or locked apart,
//   and never more slots of one Keyblade per cell than the cell has copies; a non-stackable medal behaves as before (gone -> 0).
// Does not touch server/save: KHUX_SAVE points to a temporary file.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const MASTER = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
const SAVE = path.join(os.tmpdir(), `khux-test-subslotstack-${process.pid}.json`);
process.env.KHUX_MASTER_DIR = MASTER;
process.env.KHUX_SAVE = SAVE;
delete process.env.KHUX_SUBSLOT_MAX;
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
const medal = JSON.parse(fs.readFileSync(path.join(MASTER, 'medal.json'), 'utf8'));

const kyroo = medal.filter((r) => r.type === 10);
assert.equal(kyroo.length, 24, '24 Subslot Kyroo rows');
assert.ok(kyroo.every((r) => r.validPack === 1), 'every Kyroo stackable (validPack 1)');
log('ok kyroo_stackable');

const p = t.player;
const k = quiet(() => t.ownedKeyblades())[0];
assert.ok(k, 'a Keyblade');
const evo = t.kbEvo();
const slotsOf = () => evo.userKeybladeSubslotsData().find((s) => s.keybladeSubslotId === k.userKeybladeId).subslots;
const slots = slotsOf().map((s) => s.slotNumber);
assert.ok(slots.length >= 3, `the Keyblade has sub-slots (${slots.length})`);
const lord7 = kyroo.find((r) => r.guiltValue === 7);
const solo = medal.find((r) => !r.validPack && r.type === 1 && r.rare === 6);
p.medals = [];
p.medalState = {};
p.medalLocks = {};
for (let i = 0; i < 3; i++) p.medals.push({ userMedalId: 500 + i, medalId: lord7.medalId, level: 1, getDatetime: t.realNow() });
p.medals.push({ userMedalId: 600, medalId: solo.medalId, level: 1, getDatetime: t.realNow() });
const head = t.stackedMedalList().find((c) => c.medalId === lord7.medalId);
assert.equal(head.number, 3, 'one cell of 3 Kyroo');
// the client puts the cell id in two slots and the normal medal in a third
p.keybladeSubslots = { [k.userKeybladeId]: { [slots[0]]: 500, [slots[1]]: 500, [slots[2]]: 600 } };
let s = slotsOf();
assert.deepEqual([s[0].userMedalId, s[1].userMedalId, s[2].userMedalId], [500, 500, 600], 'as saved');
const rate = evo.userKeybladeSubslotsData().find((x) => x.keybladeSubslotId === k.userKeybladeId).subslotRate;
assert.ok(rate > 0, 'tier bonus counted');
// the head copy 500 is spent: the slots follow the cell (now headed by 501), still two copies for two slots
p.medalState[500] = { removed: true };
s = slotsOf();
assert.deepEqual([s[0].userMedalId, s[1].userMedalId], [501, 501], 'slots follow the stack to its new head');
assert.equal(evo.userKeybladeSubslotsData().find((x) => x.keybladeSubslotId === k.userKeybladeId).subslotRate, rate, 'same bonus');
// one copy left: only one slot keeps it
p.medalState[501] = { removed: true };
s = slotsOf();
assert.deepEqual([s[0].userMedalId, s[1].userMedalId], [502, 0], 'no more slots than copies');
// the normal medal sold: its slot empties as before
p.medalState[600] = { removed: true };
assert.equal(slotsOf()[2].userMedalId, 0, 'a gone normal medal leaves its slot empty');
log('ok slots_follow_stack');

try { fs.unlinkSync(SAVE); } catch { /* not written */ }
log('test-subslot-stack: OK');
