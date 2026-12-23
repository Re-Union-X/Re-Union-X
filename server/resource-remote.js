// Resource pieces from a GitHub release (optional, KHUX_RESOURCE_REMOTE). The local data folder may hold no resource
// data, only resources/<N>/data.txt («format 1», then «<name> <bytes> <md5> <asset>» per piece).
// The server lists the pieces from it and streams each one from the release to the game while it arrives, without
// keeping it; when GitHub drops in the middle it asks again with Range from the byte it reached and goes on with the
// same answer to the game (the game checks the MD5).
//   KHUX_RESOURCE_REMOTE=<owner>/<repo>@<tag>   KHUX_GITHUB_TOKEN=<read-only token>   KHUX_GITHUB_API (tests)
// Asset API with the token -> redirect followed WITHOUT the token. The token is never
// logged.
// «format 2» (21-12-2026, GitHub's request limit): a line may end with «<bundle> <offset>»: the piece is also inside a
// big bundle asset at that offset. The server then reads it with a Range of the bundle, and keeps the bundle's
// signed download address while it is valid (~5 minutes), so a whole install costs a few API requests instead of one
// per piece. If the bundle is missing or ignores the Range, the piece's own asset is used.
// «format 3» (22-12-2026, I-453): a line may be one slice of a big piece: «<name>.<NNN> <bytes> <md5> <asset> <bundle or ->
// <offset in the bundle> <offset in the asset>». The game keeps every piece it downloads in memory until it is written,
// so a piece of almost 1 GB closes a 32-bit game; it joins the pieces in list order, so slices give the same file.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

const TRIES = 5;

function config() {
  const r = process.env.KHUX_RESOURCE_REMOTE;
  if (!r) return null;
  const at = r.indexOf('@');
  return {
    repo: at < 0 ? r : r.slice(0, at),
    tag: at < 0 ? 'pkg' : r.slice(at + 1),
    token: process.env.KHUX_GITHUB_TOKEN || '',
    api: (process.env.KHUX_GITHUB_API || 'https://api.github.com').replace(/\/$/, ''),
    // 21-12-2026: the asset address broker (a small web service that asks GitHub for each signed address once every
    // few minutes for every player, package.env KHUX_ASSET_BROKER); without it, or when it fails, GitHub directly
    broker: (process.env.KHUX_ASSET_BROKER || '').replace(/\/$/, ''),
  };
}

/** pieces of resources/<version>/data.txt: [{name, size, md5, asset, bundle?, offset?, assetOffset?}], [] if missing or broken */
function remoteEntries(resourceDir, version) {
  let text;
  try { text = fs.readFileSync(path.join(resourceDir, String(version), 'data.txt'), 'utf8'); } catch { return []; }
  const lines = text.split('\n');
  const format = lines[0].trim();
  if (!['format 1', 'format 2', 'format 3'].includes(format)) return [];
  const out = [];
  for (const l of lines.slice(1)) {
    const w = l.trim().split(' ');
    const slice = format === 'format 3' && w.length === 7 && /^\d+$/.test(w[5]) && /^\d+$/.test(w[6]);
    const bundled = slice ? w[4] !== '-' : format !== 'format 1' && w.length === 6 && /^\d+$/.test(w[5]);
    if ((w.length !== 4 && !bundled && !slice) || !/^\d+$/.test(w[1]) || !/^[0-9a-f]{32}$/.test(w[2])) continue;
    const e = { name: w[0], size: Number(w[1]), md5: w[2], asset: w[3] };
    if (bundled) { e.bundle = w[4]; e.offset = Number(w[5]); }
    if (slice) e.assetOffset = Number(w[6]);
    out.push(e);
  }
  return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function get(url, headers, timeoutMs) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https:') ? https : http;
    const req = mod.get(url, { headers: { 'User-Agent': 'ReUnionX-server', ...headers } }, resolve);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

function apiHeaders(cfg, accept) {
  return { Authorization: 'Bearer ' + cfg.token, Accept: accept, 'X-GitHub-Api-Version': '2022-11-28' };
}

/** 403 / 429 because GitHub's request limit is used up (shared by every player): when it lifts (ms), else null */
function limitedUntil(res) {
  const code = res.statusCode, h = res.headers;
  if (code !== 403 && code !== 429) return null;
  const now = Date.now();
  if (/^\d+$/.test(h['retry-after'] || '')) return now + Number(h['retry-after']) * 1000;
  if (h['x-ratelimit-remaining'] === '0') return /^\d+$/.test(h['x-ratelimit-reset'] || '') ? Number(h['x-ratelimit-reset']) * 1000 : now + 3600000;
  return code === 429 ? now + 60000 : null;
}

async function json(cfg, p) {
  const res = await get(cfg.api + p, apiHeaders(cfg, 'application/vnd.github+json'), 15000);
  const parts = [];
  for await (const c of res) parts.push(c);
  if (res.statusCode !== 200) {
    const e = new Error('GitHub ' + res.statusCode + ' for ' + p.split('?')[0]);
    e.status = res.statusCode;
    e.limitedUntil = limitedUntil(res);
    throw e;
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

let ids = null;          // asset name -> id, once per server process (read again if an asset is not in it)
const reading = {};      // the list being read (normal / fresh): requests at the same time wait for the same one
function assetIds(cfg, fresh) {
  if (ids && !fresh) return Promise.resolve(ids);
  const k = fresh ? 'fresh' : 'normal';
  if (!reading[k]) {
    reading[k] = (async () => {
      const rel = await json(cfg, `/repos/${cfg.repo}/releases/tags/${encodeURIComponent(cfg.tag)}`);
      const m = new Map();
      // the release answer already lists its assets: one request instead of one per 100 assets (a fresh read, for an
      // asset not found there, goes through the pages)
      if (!fresh && Array.isArray(rel.assets) && rel.assets.length) {
        for (const a of rel.assets) m.set(a.name, a.id);
        ids = m;
        return ids;
      }
      for (let page = 1; ; page++) {
        const list = await json(cfg, `/repos/${cfg.repo}/releases/${rel.id}/assets?per_page=100&page=${page}`);
        for (const a of list) m.set(a.name, a.id);
        if (list.length < 100) break;
      }
      ids = m;
      return ids;
    })().finally(() => { reading[k] = null; });
  }
  return reading[k];
}

// asset id -> {url, until}: GitHub's signed download address, valid ~5 minutes (jwt exp / se in the address)
const locs = new Map();
function validUntil(url) {
  const now = Date.now();
  let until = now + 240000;
  try {
    const q = new URL(url).searchParams;
    const jwt = q.get('jwt');
    if (jwt) {
      const p = JSON.parse(Buffer.from(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
      if (p.exp) until = p.exp * 1000;
    } else if (q.get('se')) {
      const t = Date.parse(q.get('se'));
      if (t) until = t;
    }
  } catch { /* default */ }
  return Math.min(until - 30000, now + 600000);
}

/**
 * Can the pieces come from GitHub now? A real request every time, never the cache. 'ok'; 'limited' when GitHub's
 * request limit is used up (reachable.until = when it lifts, ms); 'denied' when GitHub answers but refuses (token
 * revoked or expired, release gone: 401/403/404); 'offline' when it does not answer in timeoutMs.
 */
// 20 s each (21-12-2026, was 8): an old PC running an emulator took longer than 8 s to open a TLS connection (WayToTheDawn,
// game requests 12-25 s apart), so a reachable GitHub was called offline and the server left. The check does not hold the
// game's requests: a truly offline phone only waits a little longer for the message.
async function reachable(cfg, timeoutMs = Number(process.env.KHUX_REACH_TIMEOUT_MS) || 20000) {
  if (cfg.broker) {               // the broker answers for GitHub: no request of this player to GitHub's API
    try {
      const r = await Promise.race([brokerAddress(cfg, 'latest.txt'),
        new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs))]);
      blocs.set('latest.txt', r);
      return 'ok';
    } catch (e) {
      console.log('[risorse] broker: ' + e.message + (cfg.token ? ', controllo GitHub' : ''));
      if (!cfg.token) {           // 23-12-2026: without a token the broker is the only way
        if (e.limitedUntil) { reachable.until = e.limitedUntil; return 'limited'; }
        return e instanceof NoAsset ? 'denied' : 'offline';
      }
    }
  }
  try {
    const p = json(cfg, `/repos/${cfg.repo}/releases/tags/${encodeURIComponent(cfg.tag)}`);
    const rel = await Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeoutMs))]);
    // the same answer lists the assets: keep them, so the first piece does not ask GitHub again (21-12-2026: on the
    // day of a new resource version every player costs one request less)
    if (rel && Array.isArray(rel.assets) && rel.assets.length) {
      const m = new Map();
      for (const a of rel.assets) m.set(a.name, a.id);
      ids = m;
    }
    return 'ok';
  } catch (e) {
    console.log('[risorse] GitHub: ' + e.message);
    if (e.limitedUntil) { reachable.until = e.limitedUntil; return 'limited'; }
    return [401, 403, 404].includes(e.status) ? 'denied' : 'offline';
  }
}

class NoAsset extends Error {}
class NoRange extends Error {}

/**
 * the asset from byte `from` (to byte `end` included, for a piece inside a bundle): a readable response with exactly
 * the bytes from there (skips them if Range is ignored; with `end` an ignored Range is a NoRange)
 */
// the broker's addresses by asset name, and a pause after it failed (GitHub directly meanwhile)
const blocs = new Map();
let brokerOffUntil = 0;

async function brokerAddress(cfg, asset) {
  const res = await get(cfg.broker + '/a/' + encodeURIComponent(asset), { Accept: 'application/json' }, 10000);
  const parts = [];
  for await (const c of res) parts.push(c);
  if (res.statusCode === 404) throw new NoAsset('the release has no ' + asset);
  if (res.statusCode !== 200) {
    const e = new Error('broker ' + res.statusCode);
    const text = Buffer.concat(parts).toString('utf8');
    try { e.limitedUntil = Number(JSON.parse(text).limited_until) || null; } catch {
      // Cloudflare's own page «error code: 1027»: the broker's daily limit, reset at 00:00 UTC (the app knows it by that)
      if (text.includes('1027')) e.limitedUntil = (Math.floor(Date.now() / 86400000) + 1) * 86400000;
    }
    if (!e.limitedUntil) e.limitedUntil = limitedUntil(res);
    throw e;
  }
  const j = JSON.parse(Buffer.concat(parts).toString('utf8'));
  if (typeof j.url !== 'string' || !/^https?:\/\//.test(j.url)) throw new Error('broker: no address');
  return { url: j.url, until: Math.min(Number(j.until) || 0, Date.now() + 600000) };
}

/** through the broker: the response, or null when the broker cannot help now (then GitHub directly) */
async function openViaBroker(cfg, asset, range, end, from) {
  for (let fresh = false; ; fresh = true) {
    const c = blocs.get(asset);
    let url = !fresh && c && c.until > Date.now() ? c.url : null;
    const cached = !!url;
    if (!url) {
      try {
        const a = await brokerAddress(cfg, asset);
        url = a.url;
        blocs.set(asset, a);
      } catch (e) {
        if (e instanceof NoAsset || !cfg.token) throw e;       // no token: the caller tries the broker again
        console.log('[risorse] broker: ' + e.message + ', uso GitHub');
        brokerOffUntil = Date.now() + 120000;
        return null;
      }
    }
    const res = await get(url, { Accept: 'application/octet-stream', ...range }, 30000);
    if ([400, 401, 403, 404, 410].includes(res.statusCode)) {    // expired address: ask the broker again, once
      res.resume();
      blocs.delete(asset);
      if (cached && !fresh) continue;
      if (!cfg.token) throw new Error('GitHub ' + res.statusCode + ' for ' + asset);
      brokerOffUntil = Date.now() + 120000;
      return null;
    }
    if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); throw new Error('GitHub ' + res.statusCode + ' for ' + asset); }
    if (end != null && res.statusCode !== 206) { res.destroy(); throw new NoRange(asset + ' ignored the Range'); }
    return { stream: res, skip: res.statusCode === 200 ? from : 0 };
  }
}

async function open(cfg, asset, from, end = null) {
  if (cfg.broker && (!cfg.token || Date.now() > brokerOffUntil)) {
    const range = end != null || from > 0 ? { Range: 'bytes=' + from + '-' + (end != null ? end : '') } : {};
    const s = await openViaBroker(cfg, asset, range, end, from);
    if (s) return s;
  }
  let id = (await assetIds(cfg)).get(asset);
  if (id == null) id = (await assetIds(cfg, true)).get(asset);
  if (id == null) throw new NoAsset('the release has no ' + asset);
  const ranged = end != null || from > 0;
  const range = ranged ? { Range: 'bytes=' + from + '-' + (end != null ? end : '') } : {};
  for (let fresh = false; ; fresh = true) {
    const c = locs.get(id);
    let res, url = !fresh && c && c.until > Date.now() ? c.url : null;
    const cached = !!url;
    if (!url) {
      const a = await get(`${cfg.api}/repos/${cfg.repo}/releases/assets/${id}`, apiHeaders(cfg, 'application/octet-stream'), 20000);
      if ([301, 302, 303, 307, 308].includes(a.statusCode)) {
        a.resume();
        url = a.headers.location;
        locs.set(id, { url, until: validUntil(url) });
      } else if (ranged) {
        a.destroy();
        throw new Error('no redirect for a resumed piece');
      } else res = a;
    }
    if (url) res = await get(url, { Accept: 'application/octet-stream', ...range }, 30000);   // no token here
    if (cached && [400, 401, 403, 404, 410].includes(res.statusCode)) {   // the kept address has expired: ask again
      res.resume();
      locs.delete(id);
      continue;
    }
    if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); throw new Error('GitHub ' + res.statusCode + ' for ' + asset); }
    if (end != null && res.statusCode !== 206) { res.destroy(); throw new NoRange(asset + ' ignored the Range'); }
    return { stream: res, skip: res.statusCode === 200 ? from : 0 };
  }
}

/**
 * Streams the piece to the game's response; done(ok) once at the end. The Content-Length is the piece's size, the
 * bytes go out in order; a drop from GitHub is resumed (up to TRIES) from the byte reached.
 */
function serveRemote(cfg, entry, res, done) {
  // the 200 goes out only once GitHub has answered: an asset missing from the release is a 404 at once, a GitHub that
  // never answers a 502, instead of a 200 that breaks later
  let sent = 0, tries = 0, lastSent = 0, finished = false, current = null, headers = false;
  let bundle = !!entry.bundle;   // inside a bundle: Range of the bundle; on trouble with it, the piece's own asset
  const finish = (ok, why, code) => {
    if (finished) return;
    finished = true;
    if (current) current.destroy();
    if (ok) res.end();
    else {
      console.log(`[risorse] ${entry.name} da GitHub: ${why}`);
      if (!headers && code) { res.writeHead(code); res.end(); } else res.destroy();
    }
    done(ok);
  };
  res.on('close', () => { if (!res.writableFinished) finish(false, 'the game closed the connection'); });
  const attempt = async () => {
    let s;
    try {
      s = bundle ? await open(cfg, entry.bundle, entry.offset + sent, entry.offset + entry.size - 1)
        : entry.assetOffset != null
          ? await open(cfg, entry.asset, entry.assetOffset + sent, entry.assetOffset + entry.size - 1)
          : await open(cfg, entry.asset, sent);
    } catch (e) {
      if (bundle && (e instanceof NoAsset || e instanceof NoRange)) {
        console.log(`[risorse] ${entry.name}: ${e.message}, uso il suo asset`);
        bundle = false;
        return attempt();
      }
      if (e instanceof NoAsset) return finish(false, e.message, 404);
      return retry(e.message);
    }
    if (finished) return s.stream.destroy();
    if (!headers) {
      headers = true;
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': entry.size });
    }
    current = s.stream;
    let skip = s.skip;
    s.stream.on('data', (chunk) => {
      if (skip > 0) { const k = Math.min(skip, chunk.length); skip -= k; chunk = chunk.subarray(k); }
      if (!chunk.length || finished) return;
      if (sent + chunk.length > entry.size) chunk = chunk.subarray(0, entry.size - sent);
      sent += chunk.length;
      if (!res.write(chunk)) { s.stream.pause(); res.once('drain', () => s.stream.resume()); }
    });
    s.stream.on('end', () => (sent >= entry.size ? finish(true) : retry('ended at ' + sent)));
    s.stream.on('error', (e) => retry(e.message));
    s.stream.on('aborted', () => retry('aborted at ' + sent));
  };
  const retry = (why) => {
    if (finished) return;
    if (current) { current.removeAllListeners(); current.on("error", () => {}); current.destroy(); current = null; }
    if (sent >= entry.size) return finish(true);           // dropped after the last byte: the piece is whole
    if (sent > lastSent) { tries = 0; lastSent = sent; }   // the attempt got somewhere: TRIES counts drops in a row
    if (++tries > TRIES) return finish(false, why, 502);
    console.log(`[risorse] ${entry.name} da GitHub: ${why}, riprendo da ${sent} (${tries}/${TRIES})`);
    setTimeout(attempt, 1000 * tries);
  };
  attempt();
}

module.exports = { config, remoteEntries, reachable, serveRemote };
