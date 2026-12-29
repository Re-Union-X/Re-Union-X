'use strict';
const { config, files, clear, currentRoom } = require('./party-waiting');
const { reserve, consume, reservedRoom } = require('./party-selection');

const seats = new Map();
const bridge = require('./party-bridge')(seats, close);
function local(c = config()) {
  bridge.drain(c);
  const a = c && seats.get(c.slot);
  return a && a.c.directory === c.directory ? a : null;
}
function close(a) {
  if (!a || a.closed) return;
  a.closed = true;
  a.stream?.stop();
  try { clear(a.c, a.owner); consume(a); }
  catch { report(a, 'cleanup-failed'); }
}
function report(a, phase) {
  const { scope, choice } = a.ticket;
  require('./hosted-record').print('[party-stage] %s actor=%d multi=%d room=%d stage=%d missions=%s',
    phase, a.actor, scope.multiId, choice.roomId, choice.multiStageId, choice.timeMissionIds.join(','));
}
function select(current, requested, choice, masterRows, rollPartyEnemies) {
  const c = config();
  if (!c) return choice;
  try {
    const ticket = reserve(c, current, requested, choice, masterRows, rollPartyEnemies);
    if (ticket === false) return null;
    close(local(c));
    seats.delete(c.slot);
    const sample = require('./party-sync').take(c, ticket);
    bridge.select(c, ticket, sample);
    if (!ticket) return choice;
    const a = { ticket, c, sample, actor: Number(c.slot) + 1 };
    seats.set(c.slot, a);
    report(a, 'create');
    return { ...ticket.choice, paired: true };
  } catch { return null; }
}
function connected(a) {
  if (!a?.session || a.closed || local(a.c) !== a) return false;
  const h = currentRoom(a.c), g = files.read(files.file(a.c, 'party-room-guest-1.json'));
  return h?.session === a.session && h.launch === a.ticket.id && g?.session === a.session &&
    g.owner === a.guest && !!a.guest;
}
function start(body, room) {
  const a = local();
  if (!a) return !reservedRoom(config(), room);
  const { choice, scope } = a.ticket;
  if (!connected(a) || !room || room.cleared ||
      Number(body?.multiRoomId) !== choice.roomId || room.roomId !== choice.roomId ||
      Number(body?.multiId) !== scope.multiId || room.multiId !== scope.multiId ||
      Number(body?.multiStageId) !== choice.multiStageId || room.multiStageId !== choice.multiStageId) return false;
  consume(a);
  room.partyActor = a.actor;
  report(a, 'start');
  return true;
}
function retire(body, room) {
  if (!require('./hosted-record').hosted) return;
  const a = local();
  if (!a || a.closed || !room) return;
  const { choice, scope } = a.ticket;
  if (room.roomId !== choice.roomId || room.multiStageId !== choice.multiStageId || room.multiId !== scope.multiId) return;
  const expected = { multiRoomId: room.roomId, multiStageId: room.multiStageId, multiId: room.multiId };
  for (const [key, value] of Object.entries(expected)) {
    if (body?.[key] !== undefined && Number(body[key]) !== value) return;
  }
  close(a);
}
// Keep reliable property retries separate from the admission history.
function repeatedRequest(peer, operation, channel, sequence, body) {
  const a = local();
  if (!a || a.closed || (operation === 252 && peer.partyRound !== a)) return false;
  const history = operation === 252 ? (a.updates ??= new WeakMap()) : (a.joins ??= new WeakMap());
  if (!history.has(peer)) history.set(peer, new Set());
  const seen = history.get(peer);
  const hash = require('node:crypto').createHash('sha256').update(body).digest('hex');
  const key = [operation, channel, sequence, hash].join('/');
  if (seen.has(key)) return true;
  if (seen.size >= 16) seen.delete(seen.values().next().value);
  seen.add(key);
  return false;
}
module.exports = { local, close, select, start, retire, connected, bridge, repeatedRequest };
