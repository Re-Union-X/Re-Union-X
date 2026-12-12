// Dark Road data download (I-327 phase 1). The WW 4.3.1 client keeps the Dark Road resources in two Google Play expansion
// files (main.60 / patch.69) indexed by the APK's own aliud.png; the APK cannot change and those files are lost. When the
// server declares a Dark resource revision other than the APK's (ret.darkVersionRes != 10) a new Dark player goes first to
// the Dark download screen, which runs on APK resources only, and downloads an index files/r/.misc.png and data
// files/r/.misc.mp4; afterwards the Dark side mounts r/.misc.png over [main.60, patch.69, r/.misc.mp4]. The expansion
// files only have to exist (the client checks their names, not their content), so they are empty and every offset of our
// index is an offset in r/.misc.mp4. Our pack holds the 5.0.1 records of the names the 4.3.1 Dark index lists.
// Dark master tables (5.0.1 offline data) come with the same download, in the KHUX master format.
//
// Files (not in the repository): <KHUX_DARK_RESOURCE_DIR>/<revision>/index/misc.png and .../data/*.mp4,
// <KHUX_DARK_MASTER_DIR>/<table>.json (JSON arrays).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const stream = require('stream');

const APK_REVISION = 10; // info/dark_resource of the 4.3.1 APK
const RES_DIR = process.env.KHUX_DARK_RESOURCE_DIR || path.join(__dirname, 'resource_dark');
const MASTER_DIR = process.env.KHUX_DARK_MASTER_DIR || path.join(__dirname, 'dark_master');

// the latest Dark resource revision on disk (a folder name > 10 with an index), else the APK's: nothing to download
function revision() {
  if (!fs.existsSync(RES_DIR)) return APK_REVISION;
  const revs = fs.readdirSync(RES_DIR).filter((n) => /^\d+$/.test(n) && Number(n) > APK_REVISION)
    .filter((n) => fs.existsSync(path.join(RES_DIR, n, 'index'))).map(Number).sort((a, b) => a - b);
  return revs.length ? revs[revs.length - 1] : APK_REVISION;
}

const md5Cache = new Map();
function fileMd5(file) {
  const st = fs.statSync(file);
  const key = `${file}:${st.size}:${st.mtimeMs}`;
  if (!md5Cache.has(key)) md5Cache.set(key, crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex'));
  return md5Cache.get(key);
}

function files(rev, kind, base) {
  const dir = path.join(RES_DIR, String(rev), kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((n) => !n.startsWith('.')).sort().map((name) => {
    const file = path.join(dir, name);
    return { url: `${base}/resource/dark/${rev}/${kind}/${encodeURIComponent(name)}`, md5: fileMd5(file), size: fs.statSync(file).size };
  });
}

// bytes still to download for a client at revision have (index + data), 0 when it has ours
function sizeFor(have, base) {
  const rev = revision();
  if (rev === APK_REVISION || Number(have) === rev) return 0;
  return [...files(rev, 'data', base), ...files(rev, 'index', base)].reduce((n, f) => n + f.size, 0);
}

// 257: one full version (mode 1), as the KHUX /system/resource
function resourceBody(base) {
  const rev = revision();
  if (rev === APK_REVISION) return { mode: 0, minVersion: 0, versions: [] };
  return { mode: 1, minVersion: rev, versions: [{ data: files(rev, 'data', base), index: files(rev, 'index', base) }] };
}

// GET /resource/dark/<rev>/<data|index>/<name>
function serveFile(req, res) {
  const parts = req.url.split('?')[0].split('/').slice(3).map(decodeURIComponent);
  const [rev, kind, name] = parts;
  const bad = parts.length !== 3 || !/^\d+$/.test(rev) || !['data', 'index'].includes(kind) || /[\\/]/.test(name) || name.startsWith('.');
  const file = bad ? null : path.join(RES_DIR, rev, kind, name);
  if (!file || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': fs.statSync(file).size });
  stream.pipeline(fs.createReadStream(file), res, (err) => {
    if (err && err.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.log(`[dark] ${rev}/${kind}/${name}: ${err.message}`);
  });
}

// Dark master tables: the KHUX master format (AES-256-CBC, zero IV, base64; key per table)
function masterTables() {
  if (!fs.existsSync(MASTER_DIR)) return [];
  return fs.readdirSync(MASTER_DIR).filter((f) => /^dark[A-Za-z0-9]+\.json$/.test(f)).map((f) => f.slice(0, -5)).sort();
}
const masterKey = (name) => crypto.createHash('sha256').update('khux-dark-master:' + name).digest('hex').slice(0, 32);
const bodyCache = new Map();
function masterBody(name) {
  const file = path.join(MASTER_DIR, name + '.json');
  if (!/^dark[A-Za-z0-9]+$/.test(name) || !fs.existsSync(file)) return null;
  const st = fs.statSync(file);
  const key = `${st.mtimeMs}:${st.size}`;
  const hit = bodyCache.get(name);
  if (hit && hit.key === key) return hit;
  const c = crypto.createCipheriv('aes-256-cbc', Buffer.from(masterKey(name), 'utf8'), Buffer.alloc(16));
  const body = Buffer.from(Buffer.concat([c.update(fs.readFileSync(file)), c.final()]).toString('base64'), 'utf8');
  const out = { key, body, md5: crypto.createHash('md5').update(body).digest('hex') };
  bodyCache.set(name, out);
  return out;
}
function masterIndex(rev, base) {
  const tables = masterTables();
  const out = { master: { revision: rev, commonRevision: rev, count: tables.length } };
  for (const name of tables) out[name] = { revision: rev, url: `${base}/darkmaster/${name}`, key: masterKey(name), md5: masterBody(name).md5 };
  return out;
}
// entries of the KHUX master index (/system/master) for the tables the Dark index serves: the same url, key and md5, so the
// client's copy stays the Dark one whichever index it downloads last (phone 12-12: the KHUX index listed them empty)
function sharedEntries(names, rev, base) {
  const dark = new Set(masterTables()), out = {};
  for (const name of names) if (dark.has(name)) out[name] = { revision: rev, url: `${base}/darkmaster/${name}`, key: masterKey(name), md5: masterBody(name).md5 };
  return out;
}
function serveMaster(req, res) {
  const m = masterBody(req.url.split('?')[0].split('/').pop());
  if (!m) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': m.body.length });
  res.end(m.body);
}

// rows of a Dark master table ([] when absent)
function masterRows(name) {
  const file = path.join(MASTER_DIR, name + '.json');
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return []; }
}

module.exports = { APK_REVISION, masterRows, revision, sizeFor, resourceBody, serveFile, masterTables, masterIndex, sharedEntries, serveMaster, masterKey };
