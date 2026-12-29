'use strict';
const { Worker, MessageChannel } = require('node:worker_threads');
const { settings, address, lifetime } = require('./hosted-loopback');
let active = false;

async function start(options = {}) {
  if (active) throw Error('The game host is already running');
  const ports = settings(options, true), group = lifetime(), log = options.log || console.log;
  const env = require('./hosted-profiles')(options);
  active = true;
  group.closed.then(() => {
    active = false;
    log('[hosted] closed players=0 handlers=0 connections=0');
  });
  try {
    const raids = require('./raid-store').hosted(options.profiles);
    const udp = require('node:dgram').createSocket('udp4');
    ports.photon = await group.bind(udp, ports.photon);
    const record = line => { if (require('./hosted-record').safe(line)) log(line); };
    const game = require('./hosted-game')(env[0].KHUX_PARTY_DIR, ports.photon, record);
    group.add(game.close);
    const shares = new MessageChannel(), standings = new MessageChannel();
    const battles = new MessageChannel();
    function context(player, i) {
      const arena = i ? battles.port2 : battles.port1;
      const ranking = i ? standings.port2 : standings.port1;
      const support = i ? shares.port2 : shares.port1;
      const { port1, port2 } = new MessageChannel();
      const worker = new Worker(require.resolve('./hosted-player'), {
        env: { ...process.env, ...player, KHUX_PHOTON_PORT: String(ports.photon) },
        workerData: { hostedPlayer: true, raids, bridge: port2, ports, support, ranking, arena }, transferList: [port2, support, ranking, arena],
        stdout: true, stderr: true,
      });
      worker.stdout.resume();
      worker.stderr.resume();
      const failed = () => group.close('player-failed');
      worker.on('error', failed).on('exit', failed);
      // Let accepted game sockets finish closing before stopping the worker.
      let done;
      const drained = new Promise(resolve => { done = resolve; });
      worker.once('exit', done);
      group.add(async () => {
        worker.postMessage({ stop: true });
        const deadline = setTimeout(done, 2000);
        await drained;
        clearTimeout(deadline);
        await worker.terminate();
      });
      const receive = game.attach(String(i), port1, (id, data) => {
        if (!group.stopped) i ? worker.postMessage({ id, data }) : udp.send(data, id, address);
      });
      if (!i) udp.on('message', (b, from) => { if (from.address === address) receive(from.port, b); });
      return new Promise(resolve => worker.on('message', m => {
        if (m.calendar) return require('./hosted-calendar').serve(m.calendar);
        if (m.closed) done();
        if (group.stopped) return;
        if (m.closed) group.close(m.closed);
        else if (m.receipt) record(m.receipt);
        else if (m.ready) resolve(m.ready);
        else if (i && m.data) receive(m.id, m.data);
        else if (Number.isInteger(m.count)) log('[hosted] connections=' + m.count);
      }));
    }
    const timeout = setTimeout(() => group.close('startup-timeout'), 30000);
    group.add(() => clearTimeout(timeout));
    const bound = await Promise.race([Promise.all(env.map(context)), group.closed]);
    clearTimeout(timeout);
    if (group.stopped) throw Error('Player startup failed');
    Object.assign(ports, ...bound);
    log('[hosted] ready players=2 handlers=1');
    return { ports, close: group.close, closed: group.closed };
  } catch {
    await group.close();
    throw Error('Game host unavailable. Check both game services and loopback ports.');
  }
}
module.exports = { start };
if (require.main === module) require('./hosted-loopback').run(start, true);
