'use strict';

const {makeMulti} = require('./multi');
const {makeCoopRooms} = require('./coop-room');

// Internal gameplay composition only. The caller must already have resolved
// one player and opened a transaction that covers the player and room state.
// Neither routing nor player selection is derived from the gameplay payload.
function makeScopedMulti(scope) {
  if (!scope || !Number.isSafeInteger(scope.identity) || scope.identity <= 0
      || !scope.player || typeof scope.player !== 'object' || Array.isArray(scope.player)
      || !scope.context || typeof scope.context !== 'object'
      || !scope.roomState || !(scope.roomState.rooms instanceof Map)
      || !(scope.roomState.active instanceof Map)
      || typeof scope.savePlayer !== 'function'
      || typeof scope.settleCoopClear !== 'function') {
    throw new Error('invalid_union_cross_scope');
  }
  return makeMulti({
    ...scope.context,
    player: scope.player,
    coopPlayerId: scope.identity,
    coopRooms: makeCoopRooms(scope.roomState, scope.roomOptions),
    savePlayer: scope.savePlayer,
    settleCoopClear: scope.settleCoopClear,
  });
}

module.exports = {makeScopedMulti};
