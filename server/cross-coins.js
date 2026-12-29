'use strict';

// Stock grantItem amount coercion and type-32 balance mutation, with the player explicit.
function grantCrossCoins(player, amount) {
  const num = Number(amount) || 0;
  if (num) player.multiPoint = (player.multiPoint || 0) + num;
}
module.exports = {grantCrossCoins};
