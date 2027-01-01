// Total power of a Keyblade: the STR of the client's Equipment screen (conditionId 31, «Raise your equipment's total power to N»).
// Every Medal of the deck: (STR at its level + the STR of its boosts + the STR of its traits) x (slot multiplier + Subslot bonus), truncated;
// the Medal of the Spirit slot: x (the multiplier of the Spirit's Gear + Subslot bonus), without the partnerRate of the Keyblade. Bench 01-01-2027 (Bad Guy
// Breaker +4, 120 Subslots, Spirit included): 2,073,553, equal to the unit. The client also adds a small amount on some Keyblades (250
// on a player's Starlight +25) whose source is not known: left out.
'use strict';

// slot multiplier (x10000): accord with the same attribute, dlaccord with the same attribute and Upright/Reversed
// (darklight 3 = none); attribute 4 = any (make-keyblade-levels.js)
function slotMult(kb, i, row) {
  const a = kb.attribute[i], d = kb.darklight[i];
  if (a !== 4 && a !== row.attribute) return 10000;
  if (d !== 3 && d === row.darklight && kb.dlaccord[i] > 0) return Math.max(kb.accord[i], kb.dlaccord[i]);
  return kb.accord[i] || 10000;
}

// medals: one {row, str} per slot of the deck (null = empty); spirit: {str, magnification} or null
function deckPower(kb, medals, subslotRate = 0, spirit = null) {
  const part = (str, mult) => Math.floor((str * (mult + subslotRate)) / 10000);
  return medals.reduce((n, m, i) => n + (m ? part(m.str, slotMult(kb, i, m.row)) : 0), 0)
    + (spirit ? part(spirit.str, spirit.magnification) : 0);
}

module.exports = { slotMult, deckPower };
