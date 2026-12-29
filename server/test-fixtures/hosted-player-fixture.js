'use strict';
// Two synthetic web adapters call the unmodified multi factory and Details actions.
// There is no title startup, account, TLS or protected request processing here.
const http = require('node:http'), fs = require('node:fs');
const web = require('../party-lobby-web'), { makeMulti, routeMulti } = require('../multi');
const file = process.env.KHUX_SAVE, player = JSON.parse(fs.readFileSync(file));
const i = Number(process.env.KHUX_PARTY_SLOT);
const row = { multiId: 7, start: '2020-01-01 00:00:00', end: '2020-01-07 23:00:00',
  stageStartId: [42], stageEndId: [43], weight: [1] };
const tables = {
  multiStage: [42, 43].map(id => ({ multiStageId: id, validTimemission: 1,
    timemissionStartId: [id * 10], timemissionEndId: [id * 10] })),
  multiTimemission: [420, 430].map(timemissionId => ({ timemissionId })),
};
function send(res, status, body) { res.writeHead(status); res.end(JSON.stringify(body)); }
const api = makeMulti({ player, send, ret: () => ({}), masterRows: t => tables[t] || [], rnd: () => i * 0.99,
  publicHost: () => '127.0.0.1', stageTreasures: stage => [{ stage, i }],
  userPointData: () => ({ count: player.points }), serverTime: () => '2020-01-03 12:00:00',
  schedule: () => ({ events: [{ eventKey: 'spring', rows: [row] }] }),
  savePlayer: () => fs.writeFileSync(file, JSON.stringify(player)) });
function handler(req, res) {
  if (req.url === '/web/multi') return res.end(web.detail(() => api, 'spring', '<body></body>'));
  if (req.url.startsWith('/web/multi/lobby/')) return web.respond(res, () => api, req.url, req.method === 'POST');
  let input = '';
  req.on('data', b => { input += b; }).on('end', () =>
    api.respond(routeMulti(req.url), res, JSON.parse(input || '{}')));
}
exports.start = attach => {
  console.log('fixture diagnostics must remain local');
  attach('http', http.createServer(handler));
  attach('https', http.createServer(handler));
};
