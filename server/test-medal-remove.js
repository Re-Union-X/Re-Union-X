// I-038 (research 04-12, tmp\i038\report.md): POST /user/medal/remove (237) must take the medal out of EVERY place, as the
// «Remove all following Medals?» popup announces: decks (already), the Keyblade sub-slots and the PvP setups (incl. the PvP
// pet 6th slot). The client asks GET /pvp/keyblade right after the remove, so a medal left in state.decks came back.
//   node server/test-medal-remove.js [master folder]   (default server/master_data; KHUX_SAVE is a temporary file)
'use strict';
const os = require('os');
const path = require('path');
const assert = require('assert');
const rules = require('./pvp-rules');

let failed = 0;
const run = (name, fn) => { try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); } };

run('removeMedalFrom_clears_setups_and_pet', () => {
  const s = { decks: { 1: [11, 12, 13], 2: [14, 0] }, pets: { 1: 12, 2: 15 }, saved: {} };
  rules.removeMedalFrom(s, 12);
  assert.deepStrictEqual(s.decks[1], [11, 0, 13]);
  assert.strictEqual(s.saved[1], true, 'the touched setup counts as saved (no refill of the emptied slot)');
  assert.strictEqual(s.saved[2], undefined, 'an untouched setup keeps its state');
  assert.strictEqual(s.pets[1], 0);
  assert.strictEqual(s.pets[2], 15);
  // the next /pvp/keyblade does not bring 12 back
  const medals = [11, 12, 13, 14].map((id) => ({ userMedalId: id, attack: 100 - id }));
  const out = rules.deckSetups(s, [1], { medals, normalDeck: () => [], slots: () => 3 });
  assert.ok(!out[1].includes(12), `setup after remove ${out[1]}`);
});

run('removeMedalFrom_tolerates_empty_state', () => {
  const s = { decks: {} };
  rules.removeMedalFrom(s, 5);
  assert.deepStrictEqual(s.decks, {});
});

run('removalsOf_lists_the_pvp_pet_slot', () => {
  const s = { decks: { 1: [11, 0] }, pets: { 1: 12 } };
  assert.deepStrictEqual(rules.removalsOf(s, [12]), [{ userKeybladeId: 1, slotNumber: 6, isRemovePetBaseSlot: 1 }]);
});

// server level: the remove clears the Keyblade sub-slot and the PvP setup
process.env.KHUX_MASTER_DIR = path.resolve(process.argv[2] || path.join(__dirname, 'master_data'));
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-medalremove-${process.pid}.json`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));

run('remove_clears_subslot_and_pvp', () => {
  const p = t.player;
  const kb = quiet(() => t.ownedKeyblades())[0].userKeybladeId;
  p.medals = [{ userMedalId: 700, medalId: 90011, level: 1, getDatetime: t.realNow() }];
  p.medalState = {};
  p.deck = [700, 0, 0, 0, 0];
  p.keybladeSubslots = { [kb]: { 1: 700 } };
  p.pvp = { ...rules.newState(), decks: { [kb]: [700, 0] }, pets: { [kb]: 700 } };
  const res = { writeHead() {}, setHeader() {}, end() {}, write() {} };
  quiet(() => t.respondMedalRemove(res, { removeUserMedalId: 700 }));
  assert.ok(!p.deck.includes(700), 'deck');
  assert.strictEqual(Number(p.keybladeSubslots[kb][1]), 0, 'Keyblade sub-slot');
  assert.ok(!p.pvp.decks[kb].includes(700), `PvP setup ${p.pvp.decks[kb]}`);
  assert.strictEqual(p.pvp.pets[kb], 0, 'PvP pet slot');
});

// preremove (236): the popup lists the normal decks and the Keyblade sub-slots holding the medal (I-038)
run('preremove_lists_decks_and_subslots', () => {
  const p = t.player;
  const kb = quiet(() => t.ownedKeyblades())[0].userKeybladeId;
  const evo = t.kbEvo();
  p.medals = [{ userMedalId: 701, medalId: 90011, level: 1, getDatetime: t.realNow() }, { userMedalId: 702, medalId: 90011, level: 1, getDatetime: t.realNow() }];
  p.medalState = {};
  p.deck = [0, 701, 0, 0, 0];
  p.petBaseSlots = { [kb]: 702 };
  p.keybladeSubslots = { [kb]: { 1: 701 } };
  const d = quiet(() => t.deckRemovals(701));
  assert.ok(d.some((x) => x.userKeybladeId === kb && x.slotNumber === 2 && x.isRemovePetBaseSlot === 0 && x.userDeckId > 0), `deck ${JSON.stringify(d)}`);
  const none = quiet(() => t.deckRemovals(999));
  assert.deepStrictEqual(none, []);
  const s = quiet(() => evo.subslotRemovals(701));
  assert.strictEqual(s.length, 1, `subslots ${JSON.stringify(s)}`);
  assert.ok(s[0].userKeybladeId === kb && s[0].subslotNumber === 1 && s[0].updateSubslotRate <= s[0].subslotRate, JSON.stringify(s[0]));
  assert.deepStrictEqual(quiet(() => evo.subslotRemovals(999)), []);
});

if (failed) { console.log(`test-medal-remove: ${failed} FAIL`); process.exit(1); }
console.log('test-medal-remove: OK');
