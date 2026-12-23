// Resource pieces from GitHub (KHUX_RESOURCE_REMOTE): the local data folder has no resource data, only
// resources/<N>/data.txt (name, bytes, md5, asset). The server lists the pieces from it and streams each one from the
// GitHub release to the game, resuming with Range when GitHub drops. A fake GitHub runs here.
//   node server/test-resource-remote.js
'use strict';
const fs = require('fs'); const os = require('os'); const path = require('path'); const http = require('http');
const crypto = require('crypto');
const { execFile } = require('child_process');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-remote-'));
const errors = [];
const md5 = (b) => crypto.createHash('md5').update(b).digest('hex');
const pieces = { d0000: Buffer.alloc(300000, 7), d0001: crypto.randomBytes(500000) };
const assets = { 'd0000.aaaaaaaaaaaa': { id: 1, body: pieces.d0000 }, 'd0001.bbbbbbbbbbbb': { id: 2, body: pieces.d0001 },
  'resbundle1.cccccccccccc': { id: 3, body: Buffer.concat([Buffer.alloc(1000, 9), pieces.d0000, pieces.d0001]) } };
let tagAssets = false;       // the release answer lists its assets (GitHub does)
let assetHits = 0;           // asset API requests (each one counts against GitHub's limit)
let locSerial = 0, locMin = 0;   // redirect addresses below locMin have expired (403)
let ignoreRange = false;
let rateLimited = false;
let tagHits = 0;            // requests for the release answer
let brokerHits = 0;     // the API answers 403 with no requests left     // the blob host answers 200 with the whole body
let dropNext = 0;            // asset id whose next blob answers stop early
let drops = 0, dropBytes = 100000;   // how many answers stop, and after how many bytes
let apiDown = false;         // the API answers 503 (offline after a first success)
let tokenLeak = false;
let listHits = 0;            // requests for the asset list
const ranges = [];

const gh = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/down') { apiDown = true; res.writeHead(200); return res.end(); }
  const bk = /^\/broker\/a\/(.+)$/.exec(u.pathname);
  if (bk) {                  // the asset address broker: the same signed addresses, no token
    brokerHits++;
    const name = decodeURIComponent(bk[1]);
    const a = name === 'latest.txt' ? { id: 99 } : assets[name];
    if (!a) { res.writeHead(404); return res.end('{}'); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ url: 'http://127.0.0.1:' + gh.address().port + '/blob/' + a.id + '?n=' + (++locSerial), until: Date.now() + 240000 }));
  }
  if (u.pathname === '/expire') { locMin = locSerial + 1; res.writeHead(200); return res.end(); }
  if (apiDown && u.pathname.startsWith('/repos/')) { res.writeHead(503); return res.end(); }
  if (rateLimited && u.pathname.startsWith('/repos/')) {
    res.writeHead(403, { 'X-RateLimit-Remaining': '0', 'X-RateLimit-Reset': '1797840000' }); return res.end();
  }
  if (u.pathname === '/repos/K/D/releases/tags/pkg') {
    tagHits++;
    if (req.headers.authorization !== 'Bearer secret') { res.writeHead(401); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(tagAssets ? { id: 7, assets: Object.entries(assets).map(([name, a]) => ({ name, id: a.id })) } : { id: 7 }));
  }
  if (u.pathname === '/repos/K/D/releases/7/assets') {
    listHits++;
    const list = u.searchParams.get('page') === '1' ? Object.entries(assets).map(([name, a]) => ({ name, id: a.id })) : [];
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(list));
  }
  const m = /^\/repos\/K\/D\/releases\/assets\/(\d+)$/.exec(u.pathname);
  if (m) {
    if (req.headers.authorization !== 'Bearer secret' || req.headers.accept !== 'application/octet-stream') { res.writeHead(403); return res.end(); }
    assetHits++;
    res.writeHead(302, { Location: 'http://127.0.0.1:' + gh.address().port + '/blob/' + m[1] + '?n=' + (++locSerial) }); return res.end();
  }
  const b = /^\/blob\/(\d+)$/.exec(u.pathname);
  if (b) {
    if (req.headers.authorization) tokenLeak = true;
    if (Number(u.searchParams.get('n')) < locMin) { res.writeHead(403); return res.end(); }
    const a = Object.values(assets).find((x) => x.id === Number(b[1]));
    const r = ignoreRange ? null : /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const from = r ? Number(r[1]) : 0;
    ranges.push(b[1] + ':' + from);
    const body = a.body.subarray(from, r && r[2] ? Number(r[2]) + 1 : undefined);
    res.writeHead(r ? 206 : 200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length });
    if (dropNext === a.id && drops > 0) {
      if (--drops === 0) dropNext = 0;
      res.write(body.subarray(0, dropBytes));
      return setTimeout(() => res.destroy(), 50);
    }
    return res.end(body);
  }
  res.writeHead(404); res.end();
});

// one child process (a fresh server module): runs `script`, prints JSON on stdout; exit code returned too
function child(script, env) {
  const code = 'console.log=()=>{};const t=require(' + JSON.stringify(path.join(__dirname, 'server')) + ')._test;' +
    'const {PassThrough}=require("stream");const out={};' +
    'const fetchPiece=(name)=>new Promise((ok)=>{const r=new PassThrough();const parts=[];let head=null;' +
    'r.writeHead=(c,h)=>{head={c,h}};r.on("data",(d)=>parts.push(d));r.on("finish",()=>ok({head,body:Buffer.concat(parts)}));' +
    'r.on("close",()=>ok({head,body:Buffer.concat(parts),closed:true}));t.respondResourceFile({url:"/resource/112/data/"+name},r);});' +
    '(async()=>{' + script + '})().then(()=>{process.stdout.write(JSON.stringify(out));process.exit(0)},(e)=>{process.stdout.write(JSON.stringify({err:String(e)}));process.exit(1)})';
  return new Promise((resolve) => execFile(process.execPath, ['-e', code], { env, maxBuffer: 1 << 24 },
    (err, stdout) => { let o = {}; try { o = JSON.parse(stdout); } catch { o = { raw: stdout }; } resolve({ code: err ? err.code : 0, out: o }); }));
}

(async () => {
  await new Promise((ok) => gh.listen(0, '127.0.0.1', ok));
  const save = path.join(dir, 'save.json');
  fs.copyFileSync(path.join(__dirname, 'save', 'maxpower.json'), save);
  const res = path.join(dir, 'res');
  fs.mkdirSync(path.join(res, '112', 'index'), { recursive: true });
  fs.writeFileSync(path.join(res, '112', 'index', 'misc.png'), 'idx');
  fs.writeFileSync(path.join(res, '112', 'data.txt'), 'format 1\n' + Object.entries(pieces).map(([n, b]) =>
    `${n} ${b.length} ${md5(b)} ${Object.keys(assets).find((k) => k.startsWith(n))}\n`).join(''));
  const stateFile = path.join(dir, 'resource.state');
  const base = { ...process.env, KHUX_SAVE: save, KHUX_LOG_DIR: path.join(dir, 'logs'), KHUX_RESOURCE_DIR: res };
  delete base.KHUX_RESOURCE_STATE; delete base.KHUX_RESOURCE_REMOTE;
  const env = { ...base, KHUX_RESOURCE_STATE: stateFile, KHUX_RESOURCE_REMOTE: 'K/D@pkg', KHUX_GITHUB_TOKEN: 'secret',
    KHUX_GITHUB_API: 'http://127.0.0.1:' + gh.address().port };

  // listing from data.txt
  let r = await child('const f=t.resourceFiles(112,"data");out.list=f.map(x=>[x.url.split("/").pop(),x.size,x.md5]);', env);
  const want = Object.entries(pieces).map(([n, b]) => [n, b.length, md5(b)]);
  if (JSON.stringify(r.out.list) !== JSON.stringify(want)) errors.push('listing: ' + JSON.stringify(r.out));

  // a piece streamed whole, token not forwarded to the blob host
  r = await child('const p=await fetchPiece("d0000");out.len=p.body.length;out.md5=require("crypto").createHash("md5").update(p.body).digest("hex");out.cl=p.head&&p.head.h["Content-Length"];', env);
  if (r.out.md5 !== md5(pieces.d0000) || Number(r.out.cl) !== pieces.d0000.length) errors.push('piece: ' + JSON.stringify(r.out));
  if (tokenLeak) errors.push('token sent to the redirect host');

  // resume: GitHub drops after 100000 bytes, the server asks again from there
  dropNext = 2; drops = 1; dropBytes = 100000; ranges.length = 0;
  r = await child('const p=await fetchPiece("d0001");out.md5=require("crypto").createHash("md5").update(p.body).digest("hex");out.len=p.body.length;', env);
  if (r.out.md5 !== md5(pieces.d0001)) errors.push('resume: wrong bytes ' + JSON.stringify(r.out));
  if (!ranges.includes('2:100000')) errors.push('resume: no Range from 100000: ' + ranges.join(','));

  // many drops, each with progress (7 x 60000 bytes of 500000): still whole (tries reset on progress)
  dropNext = 2; drops = 7; dropBytes = 60000;
  r = await child('const p=await fetchPiece("d0001");out.md5=require("crypto").createHash("md5").update(p.body).digest("hex");', env);
  if (r.out.md5 !== md5(pieces.d0001)) errors.push('many drops with progress: ' + JSON.stringify(r.out));
  drops = 0; dropNext = 0;

  // listed in data.txt but missing from the release -> 404 at once, not a 200 that breaks later
  const brokenRes = path.join(dir, 'res-broken');
  fs.mkdirSync(path.join(brokenRes, '112', 'index'), { recursive: true });
  fs.writeFileSync(path.join(brokenRes, '112', 'index', 'misc.png'), 'idx');
  fs.writeFileSync(path.join(brokenRes, '112', 'data.txt'), 'format 1\nd0000 10 ' + md5(Buffer.from('x')) + ' d0000.ffffffffffff\n');
  const t0 = Date.now();
  r = await child('const p=await fetchPiece("d0000");out.code=p.head&&p.head.c;', { ...env, KHUX_RESOURCE_DIR: brokenRes });
  if (r.out.code !== 404) errors.push('asset missing from the release: ' + JSON.stringify(r.out));
  if (Date.now() - t0 > 8000) errors.push('asset missing from the release: slow answer');

  // reachable() asks GitHub every time: offline after a first success is seen
  r = await child('const c=require(' + JSON.stringify(path.join(__dirname, 'resource-remote')) + ');const cfg=c.config();' +
    'out.a=await c.reachable(cfg);await new Promise(o=>require("http").get(cfg.api+"/down",(x)=>{x.resume();x.on("end",o)}));out.b=await c.reachable(cfg);', env);
  apiDown = false;
  if (r.out.a !== 'ok' || r.out.b !== 'offline') errors.push('reachable cached: ' + JSON.stringify(r.out));

  // unknown piece -> 404
  r = await child('const p=await fetchPiece("d9999");out.code=p.head&&p.head.c;', env);
  if (r.out.code !== 404) errors.push('unknown piece: ' + JSON.stringify(r.out));

  // state: data available remotely is not "missing"
  r = await child('t.writeResourceState(0);out.s=JSON.parse(require("fs").readFileSync(' + JSON.stringify(stateFile) + ',"utf8"));', env);
  if (!r.out.s || r.out.s.dataMissing !== false) errors.push('state with remote data: ' + JSON.stringify(r.out));

  // last piece served whole -> download no longer pending -> home counts
  r = await child('t.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});t.noteGameAtHome();' +
    'const fsx=require("fs");out.a=JSON.parse(fsx.readFileSync(' + JSON.stringify(stateFile) + ',"utf8")).have;' +
    'await fetchPiece("d0000");await fetchPiece("d0001");await new Promise(o=>setTimeout(o,50));t.noteGameAtHome();' +
    'out.b=JSON.parse(fsx.readFileSync(' + JSON.stringify(stateFile) + ',"utf8")).have;', env);
  if (r.out.a !== 0 || r.out.b !== 112) errors.push('home after the remote download: ' + JSON.stringify(r.out));

  // offline: GitHub unreachable, the game is behind -> state offline, exit 3
  const off = { ...env, KHUX_GITHUB_API: 'http://127.0.0.1:1' };
  r = await child('t.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});await new Promise(o=>setTimeout(o,12000));', off);
  let s = {}; try { s = JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { /* none */ }
  if (r.code !== 3) errors.push('offline: exit ' + r.code);
  if (s.offline !== true) errors.push('offline: state ' + JSON.stringify(s));
  // the network drops for a moment (WayToTheDawn, 22-12-2026): the check asks again, the server stays
  apiDown = true;
  setTimeout(() => { apiDown = false; }, 2000);
  r = await child('t.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});' +
    't.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});await new Promise(o=>setTimeout(o,7000));',
    { ...env, KHUX_REACH_PAUSE_MS: '2000' });
  apiDown = false;
  if (r.code !== 0) errors.push('network back after a moment: exit ' + r.code);
  // online and behind: no exit
  r = await child('t.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});await new Promise(o=>setTimeout(o,3000));', env);
  if (r.code !== 0) errors.push('online: exit ' + r.code);
  s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  if (s.offline) errors.push('online: state offline');

  // a drop right after the last byte: the piece is whole, no Range from its end
  dropNext = 1; drops = 1; dropBytes = pieces.d0000.length; ranges.length = 0;
  r = await child('const p=await fetchPiece("d0000");out.md5=require("crypto").createHash("md5").update(p.body).digest("hex");', env);
  drops = 0; dropNext = 0;
  if (r.out.md5 !== md5(pieces.d0000)) errors.push('drop after the last byte: ' + JSON.stringify(r.out));
  if (ranges.includes('1:' + pieces.d0000.length)) errors.push('drop after the last byte: asked again from the end');

  // two first requests at once: one asset list
  listHits = 0;
  r = await child('await Promise.all([fetchPiece("d0000"),fetchPiece("d0001")]);', env);
  if (listHits !== 1) errors.push('asset list read ' + listHits + ' times for two requests at once');

  // pieces still on disk (an older package, or a release() cut halfway): served from there, the rest from GitHub
  fs.mkdirSync(path.join(res, '112', 'data'));
  fs.writeFileSync(path.join(res, '112', 'data', 'd0000'), pieces.d0000);
  ranges.length = 0;
  r = await child('const f=t.resourceFiles(112,"data");out.n=f.length;const a=await fetchPiece("d0000");const b=await fetchPiece("d0001");' +
    'const h=(x)=>require("crypto").createHash("md5").update(x).digest("hex");out.a=h(a.body);out.b=h(b.body);', env);
  if (r.out.n !== 2 || r.out.a !== md5(pieces.d0000) || r.out.b !== md5(pieces.d0001)) errors.push('mixed local/remote: ' + JSON.stringify(r.out));
  if (ranges.some((x) => x.startsWith('1:'))) errors.push('local piece fetched from GitHub');
  fs.rmSync(path.join(res, '112', 'data'), { recursive: true });

  // GitHub refuses the token (revoked): state «denied», not «offline»
  r = await child('t.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});await new Promise(o=>setTimeout(o,3000));', { ...env, KHUX_GITHUB_TOKEN: 'revoked' });
  s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  if (r.code !== 3 || s.denied !== true || s.offline) errors.push('token refused: exit ' + r.code + ' ' + JSON.stringify(s));

  // format 2: pieces inside a bundle, read with a Range of it; one asset request for both (address kept)
  const bres = path.join(dir, 'res-bundle');
  fs.mkdirSync(path.join(bres, '112', 'index'), { recursive: true });
  fs.writeFileSync(path.join(bres, '112', 'index', 'misc.png'), 'idx');
  const bundleLines = (bundle) => 'format 2\n' +
    `d0000 ${pieces.d0000.length} ${md5(pieces.d0000)} d0000.aaaaaaaaaaaa ${bundle} 1000\n` +
    `d0001 ${pieces.d0001.length} ${md5(pieces.d0001)} d0001.bbbbbbbbbbbb ${bundle} ${1000 + pieces.d0000.length}\n`;
  fs.writeFileSync(path.join(bres, '112', 'data.txt'), bundleLines('resbundle1.cccccccccccc'));
  const benv = { ...env, KHUX_RESOURCE_DIR: bres };
  const both = 'const a=await fetchPiece("d0000");const b=await fetchPiece("d0001");' +
    'const h=(x)=>require("crypto").createHash("md5").update(x).digest("hex");out.a=h(a.body);out.b=h(b.body);';
  const okBoth = (o) => o.a === md5(pieces.d0000) && o.b === md5(pieces.d0001);
  tagAssets = true; assetHits = 0; listHits = 0; ranges.length = 0;
  r = await child(both, benv);
  if (!okBoth(r.out)) errors.push('bundle: wrong bytes ' + JSON.stringify(r.out));
  if (assetHits !== 1) errors.push('bundle: ' + assetHits + ' asset requests for two pieces (want 1)');
  if (listHits !== 0) errors.push('bundle: asset pages read although the release lists its assets');
  if (ranges.some((x) => !x.startsWith('3:'))) errors.push('bundle: own assets used ' + ranges.join(','));
  // a drop inside a bundled piece resumes inside the bundle
  dropNext = 3; drops = 1; dropBytes = 50000; ranges.length = 0;
  r = await child(both, benv);
  drops = 0; dropNext = 0;
  if (!okBoth(r.out)) errors.push('bundle resume: wrong bytes ' + JSON.stringify(r.out));
  if (!ranges.includes('3:' + (1000 + 50000))) errors.push('bundle resume: no Range from 51000: ' + ranges.join(','));
  // the kept address expires: asked again, the piece is still whole
  r = await child('const a=await fetchPiece("d0000");' + 'await new Promise(o=>require("http").get(' + JSON.stringify('http://127.0.0.1:' + gh.address().port + '/expire') + ',(x)=>{x.resume();x.on("end",o)}));' +
    'const b=await fetchPiece("d0001");const h=(x)=>require("crypto").createHash("md5").update(x).digest("hex");out.a=h(a.body);out.b=h(b.body);', benv);
  if (!okBoth(r.out)) errors.push('expired address: ' + JSON.stringify(r.out));
  // bundle missing from the release, or a host that ignores the Range: the pieces' own assets
  fs.writeFileSync(path.join(bres, '112', 'data.txt'), bundleLines('resbundle9.ffffffffffff'));
  ranges.length = 0;
  r = await child(both, benv);
  if (!okBoth(r.out) || !ranges.includes('1:0') || !ranges.includes('2:0')) errors.push('missing bundle: ' + JSON.stringify(r.out) + ' ' + ranges.join(','));
  fs.writeFileSync(path.join(bres, '112', 'data.txt'), bundleLines('resbundle1.cccccccccccc'));
  ignoreRange = true; ranges.length = 0;
  r = await child(both, benv);
  ignoreRange = false;
  if (!okBoth(r.out)) errors.push('Range ignored: ' + JSON.stringify(r.out));
  // format 3: d0001 in three slices, listed in order; joined they are the piece; from the bundle, from the piece's own
  // asset (no bundle, or a missing one) and resumed inside the slice after a drop
  const cut = [200000, 200000, 100000];
  const sliceLines = (bundle) => {
    let at = 0;
    return 'format 3\n' + `d0000 ${pieces.d0000.length} ${md5(pieces.d0000)} d0000.aaaaaaaaaaaa\n` + cut.map((n, k) => {
      const l = `d0001.00${k} ${n} ${md5(pieces.d0001.subarray(at, at + n))} d0001.bbbbbbbbbbbb ${bundle} ${bundle === '-' ? 0 : 1000 + pieces.d0000.length + at} ${at}\n`;
      at += n;
      return l;
    }).join('');
  };
  const joined = 'out.names=t.resourceFiles(112,"data").map(x=>x.url.split("/").pop());const ps=[];' +
    'for(const n of ["d0001.000","d0001.001","d0001.002"])ps.push(await fetchPiece(n));' +
    'out.cl=ps.map(p=>Number(p.head.h["Content-Length"]));out.md5=require("crypto").createHash("md5").update(Buffer.concat(ps.map(p=>p.body))).digest("hex");';
  for (const [bundle, from, why] of [['resbundle1.cccccccccccc', '3:' + (1000 + pieces.d0000.length + 200000), 'bundle'],
    ['resbundle9.ffffffffffff', '2:200000', 'missing bundle'], ['-', '2:200000', 'own asset']]) {
    fs.writeFileSync(path.join(bres, '112', 'data.txt'), sliceLines(bundle));
    for (const drop of [false, true]) {
      if (drop) { dropNext = bundle.startsWith('resbundle1') ? 3 : 2; drops = 1; dropBytes = 50000; }
      ranges.length = 0;
      r = await child(joined, benv);
      drops = 0; dropNext = 0;
      if (r.out.md5 !== md5(pieces.d0001) || JSON.stringify(r.out.cl) !== JSON.stringify(cut)) errors.push('slices, ' + why + (drop ? ' + drop' : '') + ': ' + JSON.stringify(r.out));
      if (!ranges.includes(from)) errors.push('slices, ' + why + ': no Range ' + from + ': ' + ranges.join(','));
      if (JSON.stringify(r.out.names) !== '["d0000","d0001.000","d0001.001","d0001.002"]') errors.push('slices, order: ' + JSON.stringify(r.out.names));
    }
  }
  fs.writeFileSync(path.join(bres, '112', 'data.txt'), bundleLines('resbundle1.cccccccccccc'));
  tagAssets = false;

  // GitHub's request limit (403, X-RateLimit-Remaining 0): state «limited» with the reset time, not «denied»
  rateLimited = true;
  r = await child('t.respondResourceSize({writeHead(){},end(){}},{resourceRevision:0,masterRevision:0});await new Promise(o=>setTimeout(o,3000));', env);
  rateLimited = false;
  s = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  if (r.code !== 3 || s.limited !== 1797840000000 || s.denied || s.offline) errors.push('rate limit: exit ' + r.code + ' ' + JSON.stringify(s));

  // reachable() keeps the asset list of its answer: the piece after it asks GitHub only for the piece itself
  tagAssets = true; let tagHits0 = tagHits; assetHits = 0; listHits = 0;
  r = await child('const c=require(' + JSON.stringify(path.join(__dirname, 'resource-remote')) + ');out.a=await c.reachable(c.config());' +
    'const p=await fetchPiece("d0000");out.md5=require("crypto").createHash("md5").update(p.body).digest("hex");', env);
  tagAssets = false;
  if (r.out.a !== 'ok' || r.out.md5 !== md5(pieces.d0000)) errors.push('reachable then piece: ' + JSON.stringify(r.out));
  if (tagHits - tagHits0 !== 1 || listHits !== 0 || assetHits !== 1) errors.push('reachable then piece: ' + (tagHits - tagHits0) + ' release + ' + listHits + ' list + ' + assetHits + ' asset requests (want 1 + 0 + 1)');

  // the asset address broker: bundled pieces and the check before the download cost no GitHub API request
  const kenv = { ...benv, KHUX_ASSET_BROKER: 'http://127.0.0.1:' + gh.address().port + '/broker/' };
  let tag0 = tagHits; assetHits = 0; listHits = 0; brokerHits = 0; ranges.length = 0;
  r = await child('const c=require(' + JSON.stringify(path.join(__dirname, 'resource-remote')) + ');out.r=await c.reachable(c.config());' + both, kenv);
  if (r.out.r !== 'ok' || !okBoth(r.out)) errors.push('broker: ' + JSON.stringify(r.out));
  if (tagHits !== tag0 || assetHits !== 0 || listHits !== 0) errors.push('broker: GitHub API used (' + (tagHits - tag0) + ' release, ' + assetHits + ' asset, ' + listHits + ' list)');
  if (brokerHits !== 2) errors.push('broker: ' + brokerHits + ' broker requests (want 2: check + bundle)');
  // broker down: GitHub directly, still whole
  r = await child(both, { ...benv, KHUX_ASSET_BROKER: 'http://127.0.0.1:1' });
  if (!okBoth(r.out)) errors.push('broker down: ' + JSON.stringify(r.out));

  // no token (app 0.2.33): the broker is the only way; down = offline, asked to wait = limited, never GitHub's API
  tag0 = tagHits; assetHits = 0; listHits = 0;
  const reach = 'const c=require(' + JSON.stringify(path.join(__dirname, 'resource-remote')) + ');out.r=await c.reachable(c.config());out.u=c.reachable.until||0;';
  r = await child(reach + both, { ...kenv, KHUX_GITHUB_TOKEN: '' });
  if (r.out.r !== 'ok' || !okBoth(r.out)) errors.push('no token: ' + JSON.stringify(r.out));
  r = await child(reach, { ...kenv, KHUX_GITHUB_TOKEN: '', KHUX_ASSET_BROKER: 'http://127.0.0.1:1' });
  if (r.out.r !== 'offline') errors.push('no token, broker down: ' + JSON.stringify(r.out));
  let day = false;
  const busy = http.createServer((q, s) => {
    if (day) { s.writeHead(429, { 'Content-Type': 'text/plain' }); s.end('error code: 1027'); return; }
    s.writeHead(503, { 'Content-Type': 'application/json' }); s.end('{"limited_until":1797840000000}');
  });
  await new Promise((o) => busy.listen(0, '127.0.0.1', o));
  r = await child(reach, { ...kenv, KHUX_GITHUB_TOKEN: '', KHUX_ASSET_BROKER: 'http://127.0.0.1:' + busy.address().port });
  day = true;
  const r2 = await child(reach, { ...kenv, KHUX_GITHUB_TOKEN: '', KHUX_ASSET_BROKER: 'http://127.0.0.1:' + busy.address().port });
  if (r2.out.r !== 'limited' || r2.out.u % 86400000 !== 0 || r2.out.u <= Date.now() || r2.out.u > Date.now() + 86400000) errors.push('daily limit: ' + JSON.stringify(r2.out));
  busy.close();
  if (r.out.r !== 'limited' || r.out.u !== 1797840000000) errors.push('no token, broker limited: ' + JSON.stringify(r.out));
  if (tagHits !== tag0 || assetHits !== 0 || listHits !== 0) errors.push('no token: GitHub API used');

  // without KHUX_RESOURCE_REMOTE (PC): no listing from data.txt
  r = await child('out.n=t.resourceFiles(112,"data").length;', { ...base });
  if (r.out.n !== 0) errors.push('PC server listed remote pieces: ' + JSON.stringify(r.out));
})().catch((e) => errors.push(String(e && e.stack || e))).finally(() => {
  gh.close();
  fs.rmSync(dir, { recursive: true, force: true });
  if (errors.length) { console.error('FAIL\n  ' + errors.join('\n  ')); process.exit(1); }
  console.log('test-resource-remote: ok');
});
