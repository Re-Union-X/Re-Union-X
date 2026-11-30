#!/usr/bin/env node
// PvP Part 2 Task 3 (plan docs/superpowers/plans/2026-11-30-pvp-part2.md): GET /user/medal/preremove (236) lists the PvP setups
// holding the medal (removePvpDecks [{userKeybladeId, slotNumber, isRemovePetBaseSlot}], the element format of the client schema).
'use strict';
const assert = require('assert');
const { makePet } = require('./pet');

let sent = null;
const pet = makePet({
  ret: () => ({ code: 0 }), send: (res, status, body) => { sent = body; }, serverTime: () => '2019-01-01 10:00:00',
  masterRows: () => [], player: {}, savePlayer: () => {}, userMedalList: () => [{ userMedalId: 12, medalId: 1 }],
  userMedalElement: () => ({}), schemaResponse: () => null, realNow: () => Date.now(), outTime: (x) => x,
  pvpRemovals: (ids) => (ids.includes(12) ? [{ userKeybladeId: 5, slotNumber: 2, isRemovePetBaseSlot: 0 }] : []),
});

const tests = {
  preremove_lists_pvp_slots() {
    pet.respondPreremove({}, '/user/medal/preremove', { removeUserMedalId: 12 });
    assert.deepStrictEqual(sent.removePvpDecks, [{ userKeybladeId: 5, slotNumber: 2, isRemovePetBaseSlot: 0 }]);
    pet.respondPreremove({}, '/user/medal/preremove', { removeUserMedalId: 13 });
    assert.deepStrictEqual(sent.removePvpDecks, []);
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
