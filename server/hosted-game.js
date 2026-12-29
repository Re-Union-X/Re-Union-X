'use strict';
const { role } = require('./party-waiting');
const launch = require('./party-launch');
const { createHandler } = require('./photon');

// Only the host assigns these two seats. A game association is local to its seat.
module.exports = (directory, photon, log) => {
  const seats = new Map();
  let closed = false;
  const handler = createHandler((_, line) => log(line), (bytes, id, slot) => {
    if (!closed) seats.get(slot)?.send(id, bytes);
  }, '127.0.0.1:' + photon);
  function attach(slot, port, send) {
    if (closed || !['0', '1'].includes(slot) || seats.has(slot)) throw Error('Invalid game seat');
    const c = { directory, slot };
    launch.bridge.attach(port, true, c);
    seats.set(slot, { c, port, send });
    return (id, packet) => {
      if (closed || !Number.isInteger(id) || id < 1 || id > 65535) return;
      role.run(c, () => handler.onMessage(Buffer.from(packet), { address: slot, port: id }));
    };
  }
  function close() {
    if (closed) return;
    closed = true;
    for (const peer of handler.peers.values()) {
      clearInterval(peer.pendingPartyTimer);
      peer.closed = true;
      launch.close(peer.partyRound);
    }
    handler.peers.clear();
    for (const { c, port } of seats.values()) {
      launch.close(launch.local(c));
      port.close();
    }
    seats.clear();
  }
  return { attach, close };
};
