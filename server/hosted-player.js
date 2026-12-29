'use strict';
const { workerData, parentPort: host } = require('node:worker_threads');
const group = require('./hosted-loopback').lifetime();
const post = value => host.postMessage(value);
async function player() {
  const { ports, bridge } = workerData;
  const slot = process.env.KHUX_PARTY_SLOT, web = {};
  if (!workerData.hostedPlayer || !['0', '1'].includes(slot)) throw Error('Missing player context');
  require('./party-launch').bridge.attach(bridge, false);
  require('./hosted-calendar').install();
  require('./server').start((kind, server) => { web[kind] = server; });
  if (!web.http || Boolean(web.https) !== (ports.https !== null))
    throw Error('The configured game services must be available');
  let guest;
  host.on('message', m => {
    if (m.stop) group.close();
    else guest?.send(m.id, m.data);
  });
  if (slot === '1') {
    guest = require('./hosted-ingress')(group, web, (id, data) => post({ id, data }), count => post({ count }));
    return { ingress: await group.bind(guest.listener, ports.ingress) };
  }
  const ready = {};
  for (const name of Object.keys(web)) {
    web[name].on('connection', socket => socket.on('close', group.add(() => socket.destroy())));
    ready[name] = await group.bind(web[name], ports[name]);
  }
  return ready;
}
group.closed.then(reason => post({ closed: reason }));
player().then(ready => post({ ready }), () => group.close('player-failed'));
