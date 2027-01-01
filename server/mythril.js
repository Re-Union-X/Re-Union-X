// I-587: Mythril Stones, Gems and Crystals have no use in this version. Update 2.6.0 (25 May 2018) took them out of the game and gave
// Moogle and Louie Medals in their slots, with the same numbers and odds (khuxwiki Behemoth, Trickmaster, Darkside: raid tables before and
// after 2.6.0; the 2021 master has the same Medals in the story prizes). Here the prizes built from older rows give those Medals whatever
// the Story date (user decision 01-01-2027). The Mythril Shard (1) stays: Keyblade upgrades need it and the Moogle Shop sold it in 2019.
'use strict';

const MEDAL_OF_MYTHRIL = new Map([[3, 90013], [5, 90015], [7, 90036]]); // Stone: Moogle 3★, Gem: Moogle 5★, Crystal: Louie 6★
function withoutMythril(row) {
  const medal = (row.type || []).map((t, i) => (t === 5 ? MEDAL_OF_MYTHRIL.get(row.id[i]) : undefined));
  return medal.some(Boolean) ? { ...row, type: row.type.map((t, i) => (medal[i] ? 3 : t)), id: row.id.map((v, i) => medal[i] || v) } : row;
}

module.exports = { withoutMythril };
