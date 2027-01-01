// «Raise your equipment's total power»: the mission counts the STR of the Equipment screen (Abcras, 01-01-2027)
//   node server/test-deck-power.js
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { deckPower, slotMult } = require('./deck-power');
const row = (attribute, darklight) => ({ attribute, darklight });
// Bad Guy Breaker +4 with 120 Subslots, read on the bench: STR 2,073,553
const bgb = { attribute: [1, 2, 3, 2, 1], darklight: [3, 3, 3, 3, 3], accord: [14000, 20000, 14000, 18000, 22500], dlaccord: [0, 10000, 10000, 10000, 10000], partnerRate: 18000 };
const five = [[54589, 1, 1], [54423, 2, 1], [54988, 3, 2], [54688, 2, 1], [54688, 1, 2]].map(([str, a, d]) => ({ str, row: row(a, d) }));
assert.equal(deckPower(bgb, five, 42000, { str: 54523, magnification: 39000 }), 2073553);
// Starlight +25, the two pictures of the report (250 of the client apart): same Medal, slot 1 without and slot 2 with its attribute
const sl = { attribute: [3, 2, 1, 2, 3], darklight: [1, 1, 2, 1, 1], accord: [16000, 16000, 16000, 16000, 16000], dlaccord: [23500, 20000, 23000, 23000, 21000], partnerRate: 17260 };
const seph = { str: 11274, row: row(2, 2) };
assert.equal(deckPower(sl, [seph, null, null, null, null]), 11524 - 250);
assert.equal(deckPower(sl, [null, seph, null, null, null]), 18288 - 250);
assert.equal(slotMult(sl, 1, row(2, 1)), 20000, 'attribute and Upright');
assert.equal(deckPower(sl, []), 0);

// the real server on a temporary save: boosts, traits and slot multiplier enter the mission
process.env.KHUX_SAVE = path.join(os.tmpdir(), `khux-test-deck-power-${process.pid}.json`);
const log = console.log;
const quiet = (fn) => { console.log = () => {}; try { return fn(); } finally { console.log = log; } };
const { _test: t } = quiet(() => require('./server'));
try {
  const p = t.player, id = 900001;
  const medal = require('./master_data/medal.json').find((r) => r.medalId === 42016);
  p.medals = [...(p.medals || []), { userMedalId: id, medalId: medal.medalId, getDatetime: 1 }];
  p.medalState = { ...(p.medalState || {}), [id]: { level: 1 } };
  const fav = t.favoriteKeybladeId();
  p.deck = [id]; p.keybladeDecks = { ...(p.keybladeDecks || {}), [fav]: [id] };
  const kb = require('./master_data/keyblade.json').find((r) => r.keybladeId === t.ownedKeyblades().find((k) => k.userKeybladeId === fav).keybladeId);
  const mult = slotMult(kb, 0, medal);
  const power = () => quiet(() => t.keybladePower(fav));
  assert.equal(power(), Math.floor((medal.attack * mult) / 10000));
  p.medalState[id].attackUpperNumber = 1000;
  p.medalTraits = { ...(p.medalTraits || {}), [id]: [{ userShuffleSkillId: 1, shuffleSkillId: 6, type: 0 }] };
  assert.equal(power(), Math.floor(((medal.attack + 1000 + 1500) * mult) / 10000), 'boost and trait');
  assert.equal(quiet(() => t.missionProgressOf(1006)), power(), 'the mission counts it');
} finally { try { fs.unlinkSync(process.env.KHUX_SAVE); } catch { /* none */ } }
log('OK: deck power');
