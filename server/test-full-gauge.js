// Special attack gauges at their real maximum (bug report 22-12, Ultimis: «my starlight never seems to have 17/17 even
// after refill»): the refill filled only the Keyblade row's gauges, not the «Max Gauges +N» traits of the Medals in the
// deck nor the «SP ATK Gauge +1» level passives, which the game adds to the maximum it shows.
//
//   node server/test-full-gauge.js
'use strict';
const assert = require('assert');
const { makeKeybladeEvo } = require('./keyblade-evo');

const tables = {
  keyblade: [{ keybladeId: 1000, category: 1, name: 'Starlight +17', maxBurstGauge: 15 }, { keybladeId: 2000, category: 2, name: 'Treasure Trove +1', maxBurstGauge: 9 }],
  misc: [{ miscId: 120, value: 30 }],
  shuffleskill: [{ shuffleSkillId: 1, ability: 2 }, { shuffleSkillId: 2, ability: 0 }, { shuffleSkillId: 1019, ability: 3 }],
  passive: [{ passiveId: 8, abilitygauge: 1 }, { passiveId: 1, abilitygauge: 0 }],
  passiveSetting: [{ passiveSettingId: 10350, passiveConditions: 1, passiveValue1: 350, passiveId: 1 }, { passiveSettingId: 10555, passiveConditions: 1, passiveValue1: 555, passiveId: 8 }],
};
function world(level) {
  const player = { freeStone: 100, keybladeBurst: 0, keyblades: [{ userKeybladeId: 2, keybladeId: 2000, burst: 0 }],
    medalTraits: { 11: [{ shuffleSkillId: 1 }, { shuffleSkillId: 2 }], 12: [{ shuffleSkillId: 1019 }], 99: [{ shuffleSkillId: 1 }] } };
  const decks = { 1: [11, 0, 0, 0, 0], 2: [11, 12, 0] };
  const owned = () => [{ userKeybladeId: 1, keybladeId: 1000, burst: player.keybladeBurst }, ...player.keyblades];
  const evo = makeKeybladeEvo({ player, USER_KEYBLADE_ID: 1, masterRows: (t) => tables[t] || [], ownedKeyblades: owned, deckMedalIds: (id) => decks[id],
    userKeybladesData: owned, savePlayer() {}, send() {}, ret: () => ({}), luxLevel: () => level, serverTime: () => 0, userMedalList: () => [] });
  return { player, evo };
}

{ // the report: Starlight +17 (15 gauges) and one Medal of the deck with «Max Gauges +2» = 17
  const { player, evo } = world(36);
  assert.strictEqual(evo.fullGauge({ userKeybladeId: 1, keybladeId: 1000 }), 17 * 10000);
  evo.respondBurstMax({}, { userKeybladeId: 1 });
  assert.strictEqual(player.keybladeBurst, 17 * 10000);
  assert.strictEqual(player.freeStone, 70);
}
{ // traits add up; a Medal outside this deck (99) does not count
  const { player, evo } = world(36);
  evo.respondBurstMax({}, { userKeybladeId: 2 });
  assert.strictEqual(player.keyblades[0].burst, (9 + 2 + 3) * 10000);
}
{ // the level passive (LV 555) adds one gauge to every Keyblade
  const { evo } = world(600);
  assert.strictEqual(evo.fullGauge({ userKeybladeId: 1, keybladeId: 1000 }), 18 * 10000);
}
console.log('OK test-full-gauge');
