'use strict';
const { config } = require('./party-waiting');

// A separate port keeps private game state off the thread's log channel. Both
// request handlers are synchronous, so drain queued messages at their entry points.
module.exports = (seats, close) => {
  const links = new Map();
  function link(c) {
    const pipe = links.get(c.slot);
    return pipe?.directory === c.directory ? pipe : null;
  }
  function attach(port, game = true, context) {
    const c = config(context);
    if (!c) { port.close(); return; }
    port.unref();
    links.set(c.slot, { directory: c.directory, game, port });
  }
  function select(c, ticket, sample) {
    const pipe = link(c);
    if (pipe && !pipe.game) pipe.port.postMessage({ slot: c.slot, ticket, sample });
  }
  function spawn(Worker, file, workerData) {
    const c = config();
    if (!c) return new Worker(file, { workerData });
    const { MessageChannel } = require('node:worker_threads');
    const { port1, port2 } = new MessageChannel();
    const w = new Worker(file, { workerData: { ...workerData, partyPort: port2 }, transferList: [port2] });
    const previous = link(c), seat = seats.get(c.slot);
    if (previous) { drain(c); previous.port.close(); close(seat); }
    attach(port1, false);
    if (!previous && seat?.c.directory === c.directory && !seat.closed && !seat.session) select(c, seat.ticket, seat.sample);
    w.once('exit', () => {
      if (link(c)?.port !== port1) return;
      drain(c);
      links.delete(c.slot);
      port1.close();
      close(seats.get(c.slot));
    });
    return w;
  }
  function handoff(a) {
    const pipe = link(a.c);
    if (!pipe?.game) return;
    const { id, attempts } = a.ticket;
    pipe.port.postMessage({ slot: a.c.slot, id, attempts, session: a.session, owner: a.owner, guest: a.guest });
  }
  function drain(c) {
    const pipe = c && link(c);
    if (!pipe) return;
    const { receiveMessageOnPort } = require('node:worker_threads');
    for (;;) {
      const next = receiveMessageOnPort(pipe.port);
      if (!next) return;
      const m = next.message, a = seats.get(c.slot);
      if (m.slot !== c.slot) continue;
      if (pipe.game) {
        close(a);
        if (m.ticket) seats.set(c.slot, { ticket: m.ticket, c, sample: m.sample, actor: Number(c.slot) + 1 });
        else seats.delete(c.slot);
      } else if (a && !a.closed && !a.guest && (!a.session || a.session === m.session) && m.id === a.ticket.id &&
          a.ticket.attempts.every((v, i) => v === m.attempts[i]) &&
          m.owner === (c.slot === '0' ? m.session : m.guest)) {
        a.session = m.session;
        a.owner = m.owner;
        a.guest = m.guest;
      }
    }
  }
  return { attach, select, spawn, handoff, drain };
};
