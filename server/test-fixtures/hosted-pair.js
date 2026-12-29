'use strict';
const fs = require('node:fs'), path = require('node:path');
const wt = require('node:worker_threads'), { Worker } = wt;
wt.Worker = require('./hosted-fixture-worker');
const photon = require('../photon'), create = photon.createHandler;
const handlers = [];
photon.createHandler = (...args) => { const h = create(...args); handlers.push(h); return h; };
require('../hosted-game');
photon.createHandler = create;
const host = require('../hosted');
wt.Worker = Worker;
module.exports = async run => {
  const root = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'uc-pair-'));
  const state = path.join(root, 'state'), profiles = [0, 1].map(i => path.join(root, 'p' + i));
  profiles.forEach((f, i) => fs.writeFileSync(f, JSON.stringify({ points: 90 + i, multiRoomSeq: 6 + i * 5 })));
  let h, g;
  const log = [], local = { http: 0, https: 0, photon: 0 };
  try {
    h = await host.start({ state, profiles, ...local, ingress: 0, log: line => log.push(line) });
    require('./lobby-party')(path.join(state, 'party'))('maples', 5);
    g = await require('../hosted-client').connect({ ...local, ingress: h.ports.ingress });
    await run({ h, g, profiles, state, log, handlers });
  } finally {
    await g?.close();
    await h?.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
};
