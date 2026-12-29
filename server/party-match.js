'use strict';
const waiting = require('./party-waiting');
const { local, connected, close, bridge } = require('./party-launch');
const { fresh } = require('./party-selection');
const closed = () => ({ rc: 32764, dbg: 'Both players must ready again in Details.', params: {} });
const available = a => !a.closed && !a.session && fresh(a);

// undefined selects the existing non-native path. false refuses a mismatched reservation.
function find(expected) {
  const a = local();
  if (!a) return undefined;
  const event = expected?.uT8e;
  if (!available(a) || expected?.ubct !== false || expected.Kf2K !== false ||
      (expected.T9fo !== undefined && expected.T9fo !== 0) ||
      typeof event !== 'string' || !/^\d+:\d+:\d+$/.test(event) ||
      event.split(':').at(-1) !== String(a.ticket.scope.multiId)) return false;
  if (a.actor === 1) {
    a.event = event;
    return null; // The host goes on to create the room.
  }
  const match = waiting.matchGuest(a.c, event, a.ticket.id);
  if (!match) return false;
  a.event = event;
  a.redirect = match.session;
  return match;
}
function enter(params, raw) {
  const a = local();
  if (!a) return undefined;
  const props = params[248];
  if (!available(a) || !a.event || !params[255] || !raw[249] ||
      (props?.T9fo !== undefined && props.T9fo !== 0) ||
      (props?.ubct !== undefined && props.ubct !== false) ||
      (props?.Kf2K !== undefined && props.Kf2K !== false) ||
      (props?.uT8e !== undefined && props.uT8e !== a.event)) return false;
  if (a.actor === 1) return props?.T9fo === 0 && props.ubct === false && props.uT8e === a.event ? { a } : false;
  // JoinRandomGame can omit all room properties at the game server.
  const match = waiting.matchGuest(a.c, a.event, a.ticket.id);
  if (!match || a.redirect !== match.session || params[255] !== match.room) return false;
  return { a, match };
}
function attach(peer, request, session) {
  const { a, match } = request;
  peer.partyRound = a;
  a.session = session;
  a.owner = match ? peer.partyOwner : session;
  if (match) a.guest = peer.partyOwner;
  // Hand off host ownership immediately so a worker exit can clear even a pending room.
  if (!match || connected(a)) bridge.handoff(a);
}
function pending(a, guest, since) {
  if (!a) return true;
  if (guest) {
    a.guest = guest.owner;
    if (connected(a)) { bridge.handoff(a); return true; }
  } else if (Date.now() - since <= 10000 && !a.closed) {
    // Check for a new guest every tick, but avoid rereading the whole party on every poll.
    if (Date.now() < a.nextCheck) return true;
    a.nextCheck = Date.now() + 100;
    if (fresh(a) && waiting.currentRoom(a.c)?.session === a.session) return true;
  }
  close(a);
  return false;
}
function clockEpoch(peer) {
  const a = local();
  if (!a || !available(a) || !Number.isSafeInteger(a.ticket.at)) return;
  if (peer) peer.correction = require('./party-sync').correction(a);
  return a.ticket.at;
}
module.exports = { find, enter, attach, pending, closed, clockEpoch };
