'use strict';
const { randomUUID } = require('node:crypto');
const { isDeepStrictEqual } = require('node:util');
const { pickStage } = require('./multi-schedule');
const { files } = require('./party-waiting');
const lobby = require('./party-lobby');

function validChoice(masterRows, row, choice) {
  const { roomId, multiStageId: stage, timeMissionIds: ids } = choice;
  if (!Number.isSafeInteger(roomId) || roomId <= 0 || !Array.isArray(ids)) return false;
  const st = masterRows('multiStage').find(r => r.multiStageId === stage);
  if (!st || pickStage(row, () => 0, [stage]) !== stage) return false;
  const all = masterRows('multiTimemission'), slots = Math.min(st.validTimemission || 0, 10);
  if (!slots) return all.length ? ids.length === 1 && ids[0] === all[0].timemissionId : ids.length === 0;
  if (ids.length !== slots) return false;
  return ids.every((id, i) => {
    const possible = all.filter(r => r.timemissionId >= st.timemissionStartId[i] && r.timemissionId <= st.timemissionEndId[i]);
    const weights = possible.filter(r => r['weight' + (i + 1)] > 0);
    return (weights.length ? weights : possible).some(r => r.timemissionId === id);
  });
}

const record = (c, slot) => files.file(c, 'party-launch-' + slot + '.json');
function matches(ticket, ready) {
  const age = Date.now() - ticket?.at;
  return !!(ticket?.id && ready?.both && age >= -1000 && age < 12000 &&
    lobby.same(ready.scope, ticket.scope) && ready.attempts.every((v, i) => ticket.attempts?.[i] === v));
}
function fresh(a) {
  const { eventKey, multiId } = a.ticket.scope;
  const ready = lobby.state({ event: { eventKey }, row: { multiId } }, a.c);
  return matches(a.ticket, ready) && isDeepStrictEqual(files.read(record(a.c, '0')), a.ticket);
}

// One process owns each slot. Keep its last reservation across restarts to prevent repeat joins.
function reserve(c, current, requested, choice, masterRows, rollPartyEnemies) {
  const ready = lobby.state(current, c);
  if (!ready?.both) return null;
  const { scope, attempts } = ready, old = files.read(record(c, c.slot));
  if (scope.multiId !== requested || attempts.some((v, i) => v === old?.attempts?.[i])) return false;
  const ticket = c.slot === '0' ? { id: randomUUID(), at: Date.now(), scope, attempts, choice }
    : files.read(record(c, '0'));
  if (!matches(ticket, ready) || !ticket.choice || !validChoice(masterRows, current.row, ticket.choice)) return false;
  // Commit the host roll together with its launch. A guest never rolls a replacement.
  if (rollPartyEnemies) {
    if (c.slot === '0') ticket.choice.enemyDrops = rollPartyEnemies(choice.multiStageId);
    if (!Array.isArray(ticket.choice.enemyDrops)) return false;
  }
  files.write(record(c, c.slot), ticket);
  return ticket;
}
function consume(a) {
  const p = files.file(a.c, 'party-ready-' + a.c.slot + '.json');
  if (files.read(p)?.attempt === a.ticket.attempts[a.c.slot]) files.remove(p);
}
function reservedRoom(c, room) {
  const ticket = c && room && files.read(record(c, c.slot));
  return !!ticket && ticket.scope?.multiId === room.multiId && ticket.choice?.roomId === room.roomId;
}
module.exports = { reserve, fresh, consume, reservedRoom };
