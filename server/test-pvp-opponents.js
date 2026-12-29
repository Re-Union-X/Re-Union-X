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

// ---- Part 4 fixtures: synthetic master rows (no master files) ----
// medals: rarity 3..7 x attribute 1..3 x darklight 1..2, half support (burst 2xxx with a buff), released 2016-04-07
function poolRows({ released = '2016-04-07' } = {}) {
  const medals = [], bursts = [{ burstId: 1000, basePower: 100 }, { burstId: 2000, bufAttack: 1 }], dates = new Map();
  let id = 1;
  for (let rare = 3; rare <= 7; rare++) for (let attribute = 1; attribute <= 3; attribute++) for (let darklight = 1; darklight <= 2; darklight++) {
    for (const burstId of [1000, 2000]) {
      for (let k = 0; k < 2; k++) {
        medals.push({ medalId: id, type: 1, burstId, validPack: 0, rare, attribute, darklight, attack: 1000 * rare, maxAttack: 2000 * rare,
          defense: 500 * rare, maxDefense: 1000 * rare, maxLv: 100 });
        dates.set(id, released);
        id++;
      }
    }
  }
  return { medals, bursts, dates };
}
const kbRow = (keybladeId, category, lv, attribute = [1, 4, 3], darklight = [1, 3, 2], validConsist = 3) =>
  ({ keybladeId, category, lv, attribute, darklight, validConsist });
// Part 4 Task 2: a generator context over the synthetic pool; three series of 10 levels each
const series = (base, n = 10, slots = 3) => Array.from({ length: n }, (_, i) => kbRow(base + i * 10, base, i + 1, [1, 4, 3], [1, 3, 2], slots));
function genCtx({ playerPower = 200000, weekDate = '2018-01-01', rows = [series(4000), series(8000), series(12000)], medals: m } = {}) {
  const { medals, bursts, dates } = m || poolRows();
  return {
    weekDate, keybladeRows: rows, pool: opp.buildMedalPool(medals, bursts, dates, weekDate),
    traits: [101, 102, 103, 104, 105], playerPower, now: '2018-01-02 10:00:00', parts: null, petCoordinates: [],
    keybladeElement: (row, userKeybladeId, userDeckId, deckMedals, totalAttack, totalDefense) =>
      ({ userKeybladeId, keybladeId: row.keybladeId, userDeckId, deckMedals, totalAttack, totalDefense }),
  };
}
// Part 4 Task 3: gender -> partsType -> avatarParts rows (2 body, 3 hair, 4 face, 5 skin, 6 hair colour, 7 accessories)
function partsFixture() {
  const out = {};
  for (const g of [1, 2]) {
    const row = (avatarPartsId, partsType, extra = {}) => ({ avatarPartsId, partsType, gender: g, position: 0, validSetCloth: 0, setCloth: [], ...extra });
    const b = g * 100000;
    out[g] = {
      2: [row(b + 1, 2, { validSetCloth: 1, setCloth: [b + 701] }), row(b + 2, 2), row(b + 3, 2), row(b + 4, 2, { validSetCloth: 1, setCloth: [b + 702] })],
      3: [row(b + 301, 3), row(b + 302, 3)], 4: [row(b + 401, 4)], 5: [row(b + 501, 5)], 6: [row(b + 601, 6), row(b + 602, 6)],
      7: [row(b + 701, 7, { position: 8 }), row(b + 702, 7, { position: 1 }), row(b + 703, 7, { position: 1 }), row(b + 704, 7, { position: 8 })],
    };
  }
  return out;
}
const GEN = (tier, seed = 7) => ({ vsUserId: 100001, name: 'Corvin', tier, seed });
const MEDAL_KEYS = ['userMedalId', 'medalId', 'number', 'level', 'exp', 'attackUpperNumber', 'defenseUpperNumber', 'burstUpperNumber',
  'lock', 'upperCost', 'guiltFactor', 'userSkills', 'userShuffleSkills', 'getDatetime'].sort();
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
    assert.ok(m.userDecks.every((d) => d.petBaseSlotMedal === 0), 'no Spirit: the slot is empty');
  },
  // I-544 (player report 29-12): the opponent's Spirit has a Medal in its slot, as the player's
  mirror_pet_slot() {
    const s = { ...snapshot(), pet: { petSubslot: {}, userMedals: [] }, pets: { 5: 14, 7: 0 } };
    const plain = opp.mirrorOpponent({ ...s, pets: {} }, OPP), m = opp.mirrorOpponent(s, OPP);
    const [d5, d7] = m.userDecks;
    assert.strictEqual(m.userMedals.find((x) => x.userMedalId === d5.petBaseSlotMedal).medalId, 914);
    assert.strictEqual(d7.petBaseSlotMedal, 0, 'an empty slot of the player stays empty');
    assert.ok(!PLAYER_IDS.has(d5.petBaseSlotMedal) && !m.userDecks.some((d) => d.deckMedals.includes(d5.petBaseSlotMedal)));
    assert.deepStrictEqual(m.userDecks.map((d) => d.deckMedals), plain.userDecks.map((d) => d.deckMedals));
    assert.deepStrictEqual([m.attackAverage, m.defenceAverage], [plain.attackAverage, plain.defenceAverage], 'not in the AVERAGE');
    assert.ok(opp.mirrorOpponent({ ...s, pet: null }, OPP).userDecks.every((d) => d.petBaseSlotMedal === 0));
  },
  generated_pet_slot() {
    const pet = { petSubslot: {}, userMedals: [] };
    for (let tier = 1; tier <= 8; tier++) for (const seed of [1, 7, 99]) {
      const none = opp.generate(snapshot(), GEN(tier, seed), genCtx()), m = opp.generate({ ...snapshot(), pet }, GEN(tier, seed), genCtx());
      assert.ok(none.userDecks.every((d) => d.petBaseSlotMedal === 0), 'no Spirit: the slot is empty');
      const byId = new Map(m.userMedals.map((x) => [x.userMedalId, x]));
      const slots = m.userDecks.map((d) => byId.get(d.petBaseSlotMedal));
      assert.ok(slots.every(Boolean), `tier ${tier}: a Medal in every Spirit slot`);
      const all = m.userMedals.map((x) => x.medalId);
      assert.strictEqual(new Set(all).size, all.length, 'no Medal twice');
      const decks = m.userDecks.flatMap((d) => d.deckMedals).map((id) => byId.get(id));
      assert.ok(slots.every((x) => x.level <= Math.max(...decks.map((y) => y.level)) && x.burstUpperNumber === decks[0].burstUpperNumber));
      for (const x of slots) assert.deepStrictEqual(Object.keys(x).sort(), MEDAL_KEYS);
      // the decks, the look and the power of the card do not change
      assert.deepStrictEqual(m.userDecks.map((d) => d.deckMedals), none.userDecks.map((d) => d.deckMedals));
      assert.deepStrictEqual(m.userMedals.slice(0, none.userMedals.length), none.userMedals);
      assert.deepStrictEqual([m.attackAverage, m.defenceAverage, m.element], [none.attackAverage, none.defenceAverage, none.element]);
    }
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
  // ---- Part 4 Task 1 ----
  tier_of_wins() {
    assert.deepStrictEqual([0, 3, 4, 28, 40].map(opp.tierOf), [1, 1, 2, 8, 8]);
    assert.strictEqual(opp.TIERS.length, 8);
  },
  pool_roles_and_dates() {
    const medals = [
      { medalId: 1, type: 1, burstId: 10, validPack: 0, rare: 5, attribute: 1, darklight: 1, attack: 1, maxAttack: 2, defense: 1, maxDefense: 2, maxLv: 50 },
      { medalId: 2, type: 1, burstId: 20, validPack: 0, rare: 5, attribute: 1, darklight: 1, attack: 1, maxAttack: 2, defense: 1, maxDefense: 2, maxLv: 50 },
      { medalId: 3, type: 1, burstId: 10, validPack: 0, rare: 5, attribute: 1, darklight: 1, attack: 1, maxAttack: 2, defense: 1, maxDefense: 2, maxLv: 50 },
      { medalId: 4, type: 9, burstId: 10, validPack: 0, rare: 5, attribute: 1, darklight: 1 },
      { medalId: 5, type: 1, burstId: 10, validPack: 1, rare: 5, attribute: 1, darklight: 1 },
      { medalId: 1000003, type: 1, burstId: 10, validPack: 0, rare: 5, attribute: 1, darklight: 1 },
      { medalId: 7, type: 1, burstId: 10, validPack: 0, rare: 5, attribute: 1, darklight: 1 },
      { medalId: 8, type: 1, burstId: 0, validPack: 0, rare: 5, attribute: 1, darklight: 1 },
      { medalId: 9, type: 1, burstId: 30, validPack: 0, rare: 5, attribute: 1, darklight: 1, attack: 1, maxAttack: 2, defense: 1, maxDefense: 2, maxLv: 50 },
    ];
    const bursts = [{ burstId: 10, basePower: 100 }, { burstId: 20, debufDefenseAll: 3 }, { burstId: 30, heal: 1000 }];
    const dates = new Map([[1, '2018-05-01'], [2, '2017-01-01'], [3, '2018-06-01'], [4, '2016-01-01'], [5, '2016-01-01'],
      [1000003, '2016-01-01'], [8, '2016-01-01'], [9, '2016-01-01']]);
    const early = opp.buildMedalPool(medals, bursts, dates, '2018-05-01');
    assert.deepStrictEqual(early.map((m) => m.medalId).sort((a, b) => a - b), [1, 2, 9]);
    assert.deepStrictEqual(Object.fromEntries(early.map((m) => [m.medalId, m.role])), { 1: 'attack', 2: 'support', 9: 'support' });
    assert.ok(opp.buildMedalPool(medals, bursts, dates, '2018-06-01').some((m) => m.medalId === 3), 'released that day');
    const m1 = early.find((m) => m.medalId === 1);
    assert.deepStrictEqual(Object.keys(m1).sort(), ['attack', 'attribute', 'darklight', 'defense', 'maxAttack', 'maxDefense', 'maxLv', 'medalId', 'rare', 'role'].sort());
  },
  medals_fit_slots() {
    const { medals, bursts, dates } = poolRows();
    const pool = opp.buildMedalPool(medals, bursts, dates, '2018-01-01');
    const row = kbRow(4000, 4, 1);
    for (let seed = 1; seed <= 30; seed++) {
      const [deck] = opp.buildDecks(opp.mulberry32(seed), pool, [row], 5);
      assert.strictEqual(deck.length, 3);
      deck.forEach((m, slot) => assert.ok(opp.slotFits(m, row, slot), `seed ${seed} slot ${slot} medal ${m.medalId}`));
    }
    assert.strictEqual(opp.slotFits({ attribute: 2, darklight: 2 }, row, 1), true, 'attribute 4 / darklight 3 = any');
    assert.strictEqual(opp.slotFits({ attribute: 2, darklight: 1 }, row, 0), false);
  },
  has_attack_and_support() {
    const { medals, bursts, dates } = poolRows();
    const pool = opp.buildMedalPool(medals, bursts, dates, '2018-01-01');
    const rows = [kbRow(4000, 4, 1), kbRow(8000, 8, 1, [2, 2, 4], [3, 3, 3], 5), kbRow(12000, 12, 1, [3, 3, 3], [2, 2, 2], 4)];
    for (let seed = 1; seed <= 50; seed++) {
      for (const deck of opp.buildDecks(opp.mulberry32(seed), pool, rows, 1 + (seed % 8))) {
        assert.ok(deck.some((m) => m.role === 'attack') && deck.some((m) => m.role === 'support'), `seed ${seed}`);
      }
    }
  },
  no_repeat_medals() {
    const { medals, bursts, dates } = poolRows();
    const pool = opp.buildMedalPool(medals, bursts, dates, '2018-01-01');
    const rows = [kbRow(4000, 4, 1), kbRow(8000, 8, 1, [2, 2, 4], [3, 3, 3], 5), kbRow(12000, 12, 1, [3, 3, 3], [2, 2, 2], 4)];
    for (let seed = 1; seed <= 50; seed++) {
      const ids = opp.buildDecks(opp.mulberry32(seed), pool, rows, 1 + (seed % 8)).flat().map((m) => m.medalId);
      assert.strictEqual(new Set(ids).size, ids.length, `seed ${seed}`);
      assert.strictEqual(ids.length, 12);
    }
  },
  no_medal_after_week() {
    const { medals, bursts, dates } = poolRows();
    medals.push({ ...medals[0], medalId: 9999 });
    dates.set(9999, '2019-01-01');
    const pool = opp.buildMedalPool(medals, bursts, dates, '2018-05-01');
    for (let seed = 1; seed <= 30; seed++) {
      const ids = opp.buildDecks(opp.mulberry32(seed), pool, [kbRow(4000, 4, 1)], 3).flat().map((m) => m.medalId);
      assert.ok(!ids.includes(9999));
    }
  },
  rarity_follows_tier() {
    const { medals, bursts, dates } = poolRows();
    const pool = opp.buildMedalPool(medals, bursts, dates, '2018-01-01');
    const rows = [kbRow(4000, 4, 1)];
    for (let seed = 1; seed <= 30; seed++) {
      for (const m of opp.buildDecks(opp.mulberry32(seed), pool, rows, 1).flat()) assert.ok([3, 4].includes(m.rare), `tier 1 rare ${m.rare}`);
      for (const m of opp.buildDecks(opp.mulberry32(seed), pool, rows, 8).flat()) assert.strictEqual(m.rare, 7);
    }
  },
  // ---- Part 4 Task 2 ----
  power_inside_band() {
    // the synthetic pool reaches 9000 .. 42000 per 3-slot deck: player powers inside that range
    for (const P of [15000, 25000, 35000]) {
      for (let tier = 1; tier <= 8; tier++) {
        const o = opp.generate(snapshot(), GEN(tier, tier * 31 + P), genCtx({ playerPower: P }));
        assert.ok(o.attackAverage >= 0.7 * P && o.attackAverage <= 1.2 * P, `P ${P} tier ${tier}: ${o.attackAverage}`);
      }
    }
  },
  generated_ids_never_clash() {
    const s = snapshot();
    const o = opp.generate(s, GEN(5), genCtx({ playerPower: 25000 }));
    const ids = [...o.userMedals.map((m) => m.userMedalId), ...o.userMedals.flatMap((m) => m.userShuffleSkills.map((t) => t.userShuffleSkillId))];
    for (const id of ids) assert.ok(id > opp.MEDAL_BASE && !PLAYER_IDS.has(id), `medal/trait ${id}`);
    assert.strictEqual(new Set(ids).size, ids.length);
    for (const k of o.userKeyblades) {
      assert.ok(k.userKeybladeId > opp.KB_BASE && k.userKeybladeId < opp.MEDAL_BASE, `kb ${k.userKeybladeId}`);
      assert.ok(![5, 7, 9].includes(k.userKeybladeId));
    }
    assert.deepStrictEqual(o.userDecks.map((d) => d.userDeckId), o.userKeyblades.map((k) => 9000000 + k.userKeybladeId));
    assert.deepStrictEqual(o.keybladeIds, o.userKeyblades.map((k) => k.userKeybladeId));
  },
  deterministic_seed() {
    const a = opp.generate(snapshot(), GEN(4, 99), genCtx());
    assert.deepStrictEqual(opp.generate(snapshot(), GEN(4, 99), genCtx()), a);
    assert.notDeepStrictEqual(opp.generate(snapshot(), GEN(4, 100), genCtx()).userMedals.map((m) => m.medalId), a.userMedals.map((m) => m.medalId));
  },
  keyblade_level_by_tier() {
    const lv = (tier) => opp.generate(snapshot(), GEN(tier), genCtx({ playerPower: 0 })).userKeyblades.map((k) => k.keybladeId);
    // playerPower 0 forces tier 1 (zero_player_power), so pass a reachable power for tier 8
    assert.deepStrictEqual(lv(1), [4000, 8000, 12000]);
    const t8 = opp.generate(snapshot(), GEN(8), genCtx({ playerPower: 40000 })).userKeyblades.map((k) => k.keybladeId);
    assert.deepStrictEqual(t8, [4090, 8090, 12090]);
  },
  early_week_pool_still_fills() {
    const { medals, bursts, dates } = poolRows();
    for (const m of medals) if (m.rare >= 6) dates.set(m.medalId, '2019-01-01'); // no 6-7 yet in 2018-05
    const o = opp.generate(snapshot(), GEN(8), genCtx({ weekDate: '2018-05-01', medals: { medals, bursts, dates }, playerPower: 30000 }));
    for (const d of o.userDecks) assert.ok(d.deckMedals.length === 3 && d.deckMedals.every((x) => x > 0), `deck ${d.deckMedals}`);
    const byId = new Map(medals.map((m) => [m.medalId, m]));
    for (const m of o.userMedals) assert.ok(byId.get(m.medalId).rare <= 5);
  },
  zero_player_power() {
    const o = opp.generate(snapshot(), GEN(8), genCtx({ playerPower: 0 }));
    const { medals } = poolRows();
    const byId = new Map(medals.map((m) => [m.medalId, m]));
    for (const m of o.userMedals) assert.ok([3, 4].includes(byId.get(m.medalId).rare), 'tier 1 medals');
  },
  single_row_series() {
    const o = opp.generate(snapshot(), GEN(8), genCtx({ rows: [[kbRow(4000, 4, 1)]], playerPower: 30000 }));
    assert.deepStrictEqual(o.userKeyblades.map((k) => k.keybladeId), [4000]);
  },
  elements_have_server_keys() {
    for (const tier of [1, 5, 8]) {
      const o = opp.generate(snapshot(), GEN(tier), genCtx({ playerPower: 30000 }));
      for (const m of o.userMedals) {
        assert.deepStrictEqual(Object.keys(m).sort(), MEDAL_KEYS);
        assert.ok(m.level >= 1 && m.number === 1 && m.lock === 0 && m.userSkills.length === 0);
        assert.ok(m.userShuffleSkills.length <= opp.TIERS[7].traits[1]);
        assert.strictEqual(new Set(m.userShuffleSkills.map((t) => t.shuffleSkillId)).size, m.userShuffleSkills.length);
        // the server's trait element (medalTraits in server.js): {userShuffleSkillId, shuffleSkillId, type, getDatetime, userMedalId}
        for (const t of m.userShuffleSkills) assert.deepStrictEqual(Object.keys(t).sort(), ['getDatetime', 'shuffleSkillId', 'type', 'userMedalId', 'userShuffleSkillId']);
      }
      assert.strictEqual(o.element.supportUserId, 100001);
      assert.strictEqual(o.element.userName, 'Corvin');
      assert.strictEqual(o.element.userMedal.userMedalId, o.userDecks[0].deckMedals[0]);
      assert.ok(o.element.level >= 30 && o.element.level <= 300);
    }
  },
  // ---- Part 4 Task 3 ----
  parts_are_served() {
    const parts = partsFixture();
    const served = new Set(Object.values(parts).flatMap((g) => Object.values(g).flat().map((r) => r.avatarPartsId)));
    for (let seed = 1; seed <= 100; seed++) {
      const a = opp.pickLook(opp.mulberry32(seed), parts);
      for (const id of [a.hairPartsId, a.hairColorPartsId, a.facePartsId, a.bodyPartsId, a.skinPartsId, ...a.accessoriesPartsIds]) {
        assert.ok(served.has(id), `seed ${seed}: part ${id} not served`);
      }
    }
  },
  gender_consistent() {
    const parts = partsFixture();
    const all = new Map(Object.values(parts).flatMap((g) => Object.values(g).flat()).map((r) => [r.avatarPartsId, r]));
    const genders = new Set();
    for (let seed = 1; seed <= 60; seed++) {
      const a = opp.pickLook(opp.mulberry32(seed), parts);
      genders.add(a.gender);
      for (const id of [a.hairPartsId, a.facePartsId, a.bodyPartsId, ...a.accessoriesPartsIds]) assert.strictEqual(all.get(id).gender, a.gender);
    }
    assert.deepStrictEqual([...genders].sort(), [1, 2]);
  },
  set_cloth_follows_body() {
    const parts = partsFixture();
    for (let seed = 1; seed <= 60; seed++) {
      const a = opp.pickLook(opp.mulberry32(seed), parts);
      const body = parts[a.gender][2].find((r) => r.avatarPartsId === a.bodyPartsId);
      for (const c of body.validSetCloth ? body.setCloth : []) assert.ok(a.accessoriesPartsIds.includes(c), `seed ${seed}`);
      const pos = a.accessoriesPartsIds.map((id) => parts[a.gender][7].find((r) => r.avatarPartsId === id).position);
      assert.strictEqual(new Set(pos).size, pos.length, 'one accessory per position');
    }
  },
  // PvP Parade (08-12-2026): 6 accessories make the client reject /ranking/pvpParade («200 ERROR :199»): a 5-piece set body never
  // gets the extra accessory
  at_most_five_accessories() {
    const parts = partsFixture();
    for (const g of [1, 2]) {
      const b = g * 100000, set = [b + 711, b + 712, b + 713, b + 714, b + 715];
      parts[g][2] = [{ avatarPartsId: b + 9, partsType: 2, gender: g, position: 0, validSetCloth: 1, setCloth: set }];
      set.forEach((id, k) => parts[g][7].push({ avatarPartsId: id, partsType: 7, gender: g, position: 20 + k, validSetCloth: 0, setCloth: [] }));
    }
    for (let seed = 1; seed <= 200; seed++) {
      const a = opp.pickLook(opp.mulberry32(seed), parts);
      assert.ok(a.accessoriesPartsIds.length <= 5, `seed ${seed}: ${a.accessoriesPartsIds.length} accessories`);
    }
  },
  three_different_looks() {
    const ctx = { ...genCtx({ playerPower: 25000 }), parts: partsFixture() };
    const bodies = [1, 2, 3].map((seed) => opp.generate(snapshot(), { ...GEN(3), seed }, ctx).userAvatar.bodyPartsId);
    assert.ok(new Set(bodies).size > 1, `bodies ${bodies}`);
    const o = opp.generate(snapshot(), GEN(3), ctx);
    assert.deepStrictEqual(o.element.userAvatar, o.userAvatar);
  },
  pet_coordinate_without_parts() {
    const s = snapshot();
    s.pet = { petSubslot: { subslotUserMedalIds: [] }, userPetCoordinate: { no: 0 }, petName: 'X', userSkills: [], userMedals: [], initCoordinate: 1 };
    assert.deepStrictEqual(opp.generate(s, GEN(2), genCtx({ playerPower: 20000 })).pet.userPetCoordinate, { no: 0 });
  },
  // ---- Part 4 bench 01-12 ----
  // the band keeps easier / even / harder apart: three tiers all below the band end up at increasing powers (bench: 35536,
  // 35586, 35692 with wins 0)
  band_keeps_tier_order() {
    const P = 35000;
    const avg = [1, 2, 3].map((tier) => opp.generate(snapshot(), GEN(tier, 40 + tier), genCtx({ playerPower: P })).attackAverage);
    assert.ok(avg[0] < avg[1] && avg[1] < avg[2], `${avg}`);
    for (const a of avg) assert.ok(a >= 0.7 * P && a <= 1.2 * P, `${a}`);
  },
  // bench 01-12 (wins 1: tiers 1, 1, 2 -> 36163 / 35901 / 36211): a card moved by the band goes to its slot's place,
  // easier 80 %, even 95 %, harder 110 % of the player's power
  cards_spread_by_slot() {
    const P = 35000;
    const avg = [0, 1, 2].map((slot) => opp.generate(snapshot(), { ...GEN(1, 60 + slot), slot }, genCtx({ playerPower: P })).attackAverage);
    for (const [i, f] of [0.8, 0.95, 1.1].entries()) assert.ok(Math.abs(avg[i] - f * P) <= 0.05 * P, `slot ${i}: ${avg[i]} vs ${f * P}`);
  },
  // user 01-12: the week's medals first; only when they cannot reach the band, the medals released up to the story date
  // (ctx.poolLate). Bench: SN++ setups (45k+ a medal) against a 2018-05 week capped every card at ~35.8k
  pool_widens_only_when_needed() {
    const { medals, bursts, dates } = poolRows();
    for (const m of medals) if (m.rare >= 6) dates.set(m.medalId, '2020-01-01');
    const late = opp.buildMedalPool(medals, bursts, dates, '2021-01-01');
    const strong = opp.generate(snapshot(), { ...GEN(8), slot: 2 }, { ...genCtx({ playerPower: 45000, weekDate: '2018-05-01', medals: { medals, bursts, dates } }), poolLate: late });
    const byId = new Map(medals.map((m) => [m.medalId, m]));
    assert.ok(strong.attackAverage >= 0.7 * 45000, `${strong.attackAverage}`);
    assert.ok(strong.userMedals.some((m) => byId.get(m.medalId).rare >= 6), 'late medals used');
    const weak = opp.generate(snapshot(), { ...GEN(1), slot: 0 }, { ...genCtx({ playerPower: 15000, weekDate: '2018-05-01', medals: { medals, bursts, dates } }), poolLate: late });
    assert.ok(weak.userMedals.every((m) => byId.get(m.medalId).rare <= 5), 'the week pool is enough: no late medal');
  },
  // the opponent's Spirit wears a random outfit from the served petParts (user 01-12: every card showed the pink default):
  // one series (species + colour) for ears / head / legs / body / tail, up to two accessories
  pet_look_from_parts() {
    const s = snapshot();
    s.pet = { petSubslot: { subslotUserMedalIds: [] }, userPetCoordinate: { myCoordinateNo: 1 }, petName: 'X', userSkills: [], userMedals: [], initCoordinate: 1 };
    const petParts = [];
    for (const series of [1, 2, 3]) for (const t of [3, 4, 6, 8, 9]) petParts.push({ petPartsId: 300000 + t * 1000 + series, partsType: t, combinationFlag: 0 });
    for (const t of [1, 2, 5, 7, 10, 11]) petParts.push({ petPartsId: 400000 + t * 1000 + 1, partsType: t, combinationFlag: 0 });
    petParts.push({ petPartsId: 402999, partsType: 2, combinationFlag: 1 });
    const FIELD = { earPartsId: 3, facePartsId: 4, legPartsId: 6, bodyPartsId: 8, tailPartsId: 9 };
    const ACC = { accessoryMask: 1, accessoryHat: 2, accessoryNecklace: 5, accessoryBackpack: 7, accessorySpecial: 10, accessoryMouth: 11 };
    const seriesSeen = new Set();
    for (let seed = 1; seed <= 40; seed++) {
      const c = opp.generate(s, { ...GEN(2), seed }, { ...genCtx({ playerPower: 20000 }), petParts }).pet.userPetCoordinate;
      const ser = new Set(Object.keys(FIELD).map((k) => c[k] % 1000));
      assert.strictEqual(ser.size, 1, `seed ${seed}: mixed series`);
      seriesSeen.add([...ser][0]);
      for (const [k, t] of Object.entries(FIELD)) assert.strictEqual(Math.floor(c[k] / 1000) % 100, t);
      const acc = Object.keys(ACC).filter((k) => c[k]);
      assert.ok(acc.length <= 2);
      for (const k of acc) assert.strictEqual(Math.floor(c[k] / 1000) % 100, ACC[k]);
      assert.notStrictEqual(c.accessoryHat, 402999, 'combinationFlag 1 excluded');
      assert.strictEqual(c.myCoordinateNo, 1);
    }
    assert.ok(seriesSeen.size > 1);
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
