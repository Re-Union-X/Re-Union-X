#!/usr/bin/env node
// PvP Part 3 Task 2 (plan docs/superpowers/plans/2026-11-30-pvp-part3.md): the mirror opponent (pvp-opponents.js).
'use strict';
const assert = require('assert');
const opp = require('./pvp-opponents');

const medal = (id) => ({ userMedalId: id, medalId: 900 + id, level: 10, userSkills: id === 12 ? [501] : [],
  userShuffleSkills: id === 13 ? [{ userShuffleSkillId: 701, shuffleSkillId: 3, type: 1, userMedalId: 13 }] : [] });
function snapshot(setups = { 5: [11, 12, 0], 7: [13, 0, 0] }) {
  return {
    element: { supportUserId: 1, userName: 'Player', partyId: 2, isParty: 1, userMedal: { userMedalId: 11 } },
    kbIds: [5, 7],
    setups,
    userKeyblades: [5, 7, 9].map((k) => ({ userKeybladeId: k, userDeckId: 1000 + k, keybladeId: 3000 + k, deckMedals: [1, 2, 3], totalAttack: 1, totalDefense: 1 })),
    userMedals: [11, 12, 13, 14].map(medal),
    userSkills: [{ userSkillId: 501, skillId: 40, level: 3, exp: 0, userMedalId: 12 }],
    power: { 11: { attack: 100, defense: 50 }, 12: { attack: 200, defense: 60 }, 13: { attack: 300, defense: 70 }, 14: { attack: 1, defense: 1 } },
    userAvatar: { gender: 1, hairPartsId: 5 },
  };
}
const PLAYER_IDS = new Set([11, 12, 13, 14, 501, 701]);
const OPP = { vsUserId: 100002, name: 'Corvin', tier: 1 };

const tests = {
  ids_never_clash() {
    const m = opp.mirrorOpponent(snapshot(), OPP);
    const ids = [...m.userMedals.map((x) => x.userMedalId), ...m.userSkills.map((x) => x.userSkillId),
      ...m.userMedals.flatMap((x) => x.userShuffleSkills.map((t) => t.userShuffleSkillId))];
    assert.ok(ids.length >= 5);
    for (const id of ids) { assert.ok(!PLAYER_IDS.has(id), `clash ${id}`); assert.ok(id >= 8000001, `low id ${id}`); }
    assert.strictEqual(new Set(ids).size, ids.length, 'ids repeat');
  },
  deck_ids_are_pvp() {
    const m = opp.mirrorOpponent(snapshot(), OPP);
    assert.deepStrictEqual(m.userDecks.map((d) => d.userDeckId), [9000005, 9000007]);
    assert.deepStrictEqual(m.keybladeIds, [5, 7]);
    assert.deepStrictEqual(m.userKeyblades.map((k) => [k.userKeybladeId, k.userDeckId]), [[5, 9000005], [7, 9000007]]);
    for (const k of m.userKeyblades) assert.deepStrictEqual(k.deckMedals, m.userDecks.find((d) => d.userKeybladeId === k.userKeybladeId).deckMedals);
    assert.ok(m.userDecks.every((d) => d.petBaseSlotMedal === 0));
  },
  mirror_decks_compact() {
    const m = opp.mirrorOpponent(snapshot({ 5: [0, 11, 12], 7: [13, 0, 0] }), OPP);
    const [d5, d7] = m.userDecks.map((d) => d.deckMedals);
    assert.strictEqual(d5.length, 3); assert.ok(d5[0] > 0 && d5[1] > 0 && d5[2] === 0, `kb5 ${d5}`);
    assert.ok(d7[0] > 0 && d7[1] === 0 && d7[2] === 0, `kb7 ${d7}`);
    const e = opp.mirrorOpponent(snapshot({ 5: [11, 0, 0], 7: [0, 0, 0] }), OPP);
    assert.ok(e.userDecks[1].deckMedals[0] > 0, 'empty setup filled');
    assert.notStrictEqual(e.userDecks[1].deckMedals[0], e.userDecks[0].deckMedals[0], 'filled with a new id');
    // every deck medal has its element
    const have = new Set(e.userMedals.map((x) => x.userMedalId));
    for (const d of e.userDecks) for (const id of d.deckMedals) if (id) assert.ok(have.has(id), `no element ${id}`);
  },
  skills_follow_medals() {
    const m = opp.mirrorOpponent(snapshot(), OPP);
    const m12 = m.userMedals.find((x) => x.medalId === 912);
    assert.strictEqual(m.userSkills.length, 1);
    assert.strictEqual(m.userSkills[0].userMedalId, m12.userMedalId);
    assert.deepStrictEqual(m12.userSkills, [m.userSkills[0].userSkillId]);
    const m13 = m.userMedals.find((x) => x.medalId === 913);
    assert.strictEqual(m13.userShuffleSkills[0].userMedalId, m13.userMedalId);
  },
  averages_from_power() {
    const m = opp.mirrorOpponent(snapshot(), OPP);
    assert.deepStrictEqual(m.userKeyblades.map((k) => [k.totalAttack, k.totalDefense]), [[300, 110], [300, 70]]);
    assert.strictEqual(m.attackAverage, 300);
    assert.strictEqual(m.defenceAverage, 90);
  },
  vs_list_three_distinct() {
    const a = opp.vsList(snapshot(), { seed: 42 });
    assert.deepStrictEqual(a.map((o) => o.vsUserId), [100001, 100002, 100003]);
    assert.strictEqual(new Set(a.map((o) => o.name)).size, 3);
    assert.ok(a.every((o) => opp.NAMES.includes(o.name) && o.tier === 1));
    assert.deepStrictEqual(opp.vsList(snapshot(), { seed: 42 }), a);
    assert.ok(opp.NAMES.length >= 12);
  },
  // final review I3: the opponent's pet never carries the player's ids (its Gear medals, their skills and traits, the subslot list)
  pet_ids_repointed() {
    const s = snapshot();
    s.pet = { petSubslot: { subslotUserMedalIds: [12, 14], openSkillIds: [3], rank: 2, pt: 10, magnification: 100 }, petName: 'Chirithy',
      userPetCoordinate: { a: 1 }, initCoordinate: 1, userSkills: [], userMedals: [medal(12), medal(14)] };
    const before = JSON.stringify(s);
    const m = opp.mirrorOpponent(s, OPP);
    assert.ok(m.pet, 'no pet');
    const ids = [...m.pet.petSubslot.subslotUserMedalIds, ...m.pet.userMedals.map((x) => x.userMedalId), ...m.pet.userSkills.map((x) => x.userSkillId)];
    for (const id of ids) assert.ok(!PLAYER_IDS.has(id) && id >= 8000001, `pet clash ${id}`);
    const all = [...m.userMedals.map((x) => x.userMedalId), ...m.userSkills.map((x) => x.userSkillId)];
    for (const id of new Set([...m.pet.userMedals.map((x) => x.userMedalId), ...m.pet.userSkills.map((x) => x.userSkillId)])) assert.ok(!all.includes(id), `pet id ${id} reused by the decks`);
    assert.deepStrictEqual(m.pet.petSubslot.subslotUserMedalIds, m.pet.userMedals.map((x) => x.userMedalId), 'subslot follows the medals');
    const p12 = m.pet.userMedals.find((x) => x.medalId === 912);
    assert.strictEqual(m.pet.userSkills.length, 1, 'Gear skills travel with the pet');
    assert.strictEqual(m.pet.userSkills[0].userMedalId, p12.userMedalId);
    assert.deepStrictEqual(p12.userSkills, [m.pet.userSkills[0].userSkillId]);
    assert.deepStrictEqual([m.pet.petName, m.pet.petSubslot.rank, m.pet.petSubslot.openSkillIds], ['Chirithy', 2, [3]]);
    assert.strictEqual(JSON.stringify(s), before, 'snapshot mutated');
    assert.strictEqual(opp.mirrorOpponent(snapshot(), OPP).pet, undefined, 'no pet without one');
  },
  element_is_renamed() {
    const s = snapshot();
    const before = JSON.stringify(s);
    const m = opp.mirrorOpponent(s, OPP);
    assert.strictEqual(m.element.supportUserId, 100002);
    assert.strictEqual(m.element.userName, 'Corvin');
    assert.strictEqual(m.element.partyId, 0);
    assert.strictEqual(m.element.isParty, 0);
    assert.deepStrictEqual(m.userAvatar, s.userAvatar);
    assert.strictEqual(JSON.stringify(s), before, 'snapshot mutated');
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try { fn(); console.log(`ok ${name}`); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.message}`); }
}
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('all ok');
