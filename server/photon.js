// Photon emulator (UDP, ExitGames "reliable UDP") for the Union Cross. Origin: the ReLux Team's photon.js (donated and
// authorized for reuse), ported here with English comments and a socket-free packet handler for tests.
// STAGE 1: handshake + acknowledgements + Protocol16 decoding of everything the client sends, written to the log;
// operations are answered as they are discovered (RESPONDERS). Format (known from Photon clients and public parsers):
//   packet:  peerId(2) crcEnabled(1) commandCount(1) sentTime(4) challenge(4) + commands
//   command: type(1) channel(1) flags(1) reserved(1) length(4, header included) reliableSeq(4) + payload
//   type: 1 ack, 2 connect, 3 verifyConnect, 4 disconnect, 5 ping, 6 reliable, 7 unreliable, 8 fragment
//   message (reliable/unreliable): 0xF3, type (2 request, 3 response, 4 event), then Protocol16
'use strict';

const dgram = require('dgram');
const partyWaiting = require('./party-waiting');
const partyMatch = require('./party-match');
const partyEvents = require('./party-events');
const partyLaunch = require('./party-launch');

const T = { ACK: 1, CONNECT: 2, VERIFY: 3, DISCONNECT: 4, PING: 5, RELIABLE: 6, UNRELIABLE: 7, FRAGMENT: 8 };
const NAMES = Object.fromEntries(Object.entries(T).map(([k, v]) => [v, k]));

// ---- Protocol16 -----------------------------------------------------------------------------------------------------
function readValue(b, o, type) {
  if (type === undefined) { type = b[o.p++]; }
  switch (type) {
    case 0x2a: case 0: return null;
    case 0x62: return b[o.p++];                                                    // byte
    case 0x6f: return !!b[o.p++];                                                  // bool
    case 0x6b: { const v = b.readInt16BE(o.p); o.p += 2; return v; }              // short
    case 0x69: { const v = b.readInt32BE(o.p); o.p += 4; return v; }              // int
    case 0x6c: { const v = b.readBigInt64BE(o.p); o.p += 8; return Number(v); }   // long
    case 0x66: { const v = b.readFloatBE(o.p); o.p += 4; return v; }
    case 0x64: { const v = b.readDoubleBE(o.p); o.p += 8; return v; }
    case 0x73: { const n = b.readUInt16BE(o.p); o.p += 2; const v = b.toString('utf8', o.p, o.p + n); o.p += n; return v; }
    case 0x78: { const n = b.readInt32BE(o.p); o.p += 4; const v = b.subarray(o.p, o.p + n); o.p += n; return { bytes: v.toString('hex') }; }
    case 0x6e: { const n = b.readInt32BE(o.p); o.p += 4; const a = []; for (let i = 0; i < n; i++) { a.push(b.readInt32BE(o.p)); o.p += 4; } return a; }
    case 0x61: { const n = b.readUInt16BE(o.p); o.p += 2; const a = []; for (let i = 0; i < n; i++) a.push(readValue(b, o, 0x73)); return a; }
    case 0x7a: { const n = b.readUInt16BE(o.p); o.p += 2; const a = []; for (let i = 0; i < n; i++) a.push(readValue(b, o)); return a; }
    case 0x79: { const n = b.readUInt16BE(o.p); o.p += 2; const t = b[o.p++]; const a = []; for (let i = 0; i < n; i++) a.push(readValue(b, o, t)); return a; }
    case 0x68: { const n = b.readUInt16BE(o.p); o.p += 2; const m = {}; for (let i = 0; i < n; i++) { const k = readValue(b, o); m[String(k)] = readValue(b, o); } return m; }
    case 0x44: { const kt = b[o.p++], vt = b[o.p++]; const n = b.readUInt16BE(o.p); o.p += 2; const m = {};
      for (let i = 0; i < n; i++) { const k = readValue(b, o, kt || undefined); m[String(k)] = readValue(b, o, vt || undefined); } return m; }
    case 0x63: { const code = b[o.p++]; const n = b.readUInt16BE(o.p); o.p += 2; const v = b.subarray(o.p, o.p + n); o.p += n; return { custom: code, bytes: v.toString('hex') }; }
    default: throw new Error('Protocol16 type 0x' + type.toString(16) + ' at ' + (o.p - 1));
  }
}
function readParams(b, o) {
  const n = b.readUInt16BE(o.p); o.p += 2;
  const m = {};
  for (let i = 0; i < n; i++) { const k = b[o.p++]; m[k] = readValue(b, o); }
  return m;
}
// raw parameters: key -> Buffer (type byte + data), to send the client values identical to the ones received
function readParamsRaw(b, o) {
  const n = b.readUInt16BE(o.p); o.p += 2;
  const m = {};
  for (let i = 0; i < n; i++) { const k = b[o.p++]; const st = o.p; readValue(b, o); m[k] = b.subarray(st, o.p); }
  return m;
}
// raw hashtable (0x68 + count) -> [{key: Buffer, val: Buffer, k: decoded value}]
function hashEntriesRaw(raw) {
  const o = { p: 1 }; const n = raw.readUInt16BE(o.p); o.p += 2; const out = [];
  for (let i = 0; i < n; i++) {
    let st = o.p; const k = readValue(raw, o); const key = raw.subarray(st, o.p);
    st = o.p; readValue(raw, o); out.push({ key, k, val: raw.subarray(st, o.p) });
  }
  return out;
}
const rawHash = (entries) => { const h = Buffer.alloc(3); h[0] = 0x68; h.writeUInt16BE(entries.length, 1); return Buffer.concat([h, ...entries.flatMap((e) => [e.key, e.val])]); };
const rawInt = (n) => { const b = Buffer.alloc(5); b[0] = 0x69; b.writeInt32BE(n, 1); return b; };
const rawByteKey = (n) => Buffer.from([0x62, n]);
const stockIntArray = (a) => { const b = Buffer.alloc(5 + 4 * a.length); b[0] = 0x6e; b.writeInt32BE(a.length, 1); a.forEach((v, i) => b.writeInt32BE(v, 5 + 4 * i)); return b; };
// Build 223 reads the pair as a typed array with one shared integer tag.
const rawIntArray = actors => actors.length === 2
  ? Buffer.concat([Buffer.from([0x79, 0, 2, 0x69]), ...actors.map(id => rawInt(id).subarray(1))])
  : stockIntArray(actors);
const roomCount = (raw, count) => rawHash(hashEntriesRaw(raw).map((e) =>
  e.k === 252 ? { ...e, val: Buffer.from([0x62, count]) } : e));
function wParamsRaw(params) {     // params: key -> raw Buffer
  const ents = Object.entries(params); const h = Buffer.alloc(2); h.writeUInt16BE(ents.length);
  return Buffer.concat([h, ...ents.flatMap(([k, v]) => [Buffer.from([Number(k)]), v])]);
}

function decodeMessage(buf) {
  // buf starts with 0xF3
  if (buf[0] !== 0xf3) return { raw: buf.toString('hex') };
  const type = buf[1] & 0x7f, o = { p: 2 };
  if (type === 2) { const op = buf[o.p++]; return { kind: 'REQUEST', op, params: readParams(buf, o) }; }
  if (type === 3) { const op = buf[o.p++]; const rc = buf.readInt16BE(o.p); o.p += 2; const dbg = readValue(buf, o); return { kind: 'RESPONSE', op, rc, dbg, params: readParams(buf, o) }; }
  if (type === 4) { const code = buf[o.p++]; return { kind: 'EVENT', code, params: readParams(buf, o) }; }
  return { kind: 'TYPE' + type, raw: buf.toString('hex') };
}

// ---- writing -------------------------------------------------------------------------------------------------------
function wStr(s) { const t = Buffer.from(s, 'utf8'); const h = Buffer.alloc(2); h.writeUInt16BE(t.length); return Buffer.concat([h, t]); }
function wValue(v) {
  if (v === null || v === undefined) return Buffer.from([0x2a]);
  if (typeof v === 'boolean') return Buffer.from([0x6f, v ? 1 : 0]);
  if (typeof v === 'string') return Buffer.concat([Buffer.from([0x73]), wStr(v)]);
  if (typeof v === 'number') { const b = Buffer.alloc(5); b[0] = 0x69; b.writeInt32BE(v, 1); return b; }
  if (v && v.byte !== undefined) return Buffer.from([0x62, v.byte & 255]);
  if (v && v.short !== undefined) { const b = Buffer.alloc(3); b[0] = 0x6b; b.writeInt16BE(v.short, 1); return b; }
  if (v && v.bytes) { const d = Buffer.from(v.bytes, 'hex'); const h = Buffer.alloc(5); h[0] = 0x78; h.writeInt32BE(d.length, 1); return Buffer.concat([h, d]); }
  if (Array.isArray(v)) { const h = Buffer.alloc(3); h[0] = 0x7a; h.writeUInt16BE(v.length, 1); return Buffer.concat([h, ...v.map(wValue)]); }
  if (v && v.hash) {
    const ents = Object.entries(v.hash); const h = Buffer.alloc(3); h[0] = 0x68; h.writeUInt16BE(ents.length, 1);
    return Buffer.concat([h, ...ents.flatMap(([k, x]) => [wValue(/^\d+$/.test(k) ? { byte: Number(k) } : k), wValue(x)])]);
  }
  if (v && typeof v === 'object' && !v.hash) return wValue({ hash: v });   // plain object = hashtable
  throw new Error('value not writable');
}
function wParams(params) {
  const ents = Object.entries(params || {}); const h = Buffer.alloc(2); h.writeUInt16BE(ents.length);
  return Buffer.concat([h, ...ents.flatMap(([k, v]) => [Buffer.from([Number(k)]), wValue(v)])]);
}
function opResponse(op, rc, dbg, params, msgType = 3) {
  if (params === undefined && dbg !== null && typeof dbg === 'object') { params = dbg; dbg = null; }   // (op, rc, params) form
  const h = Buffer.alloc(5); h[0] = 0xf3; h[1] = msgType; h[2] = op; h.writeInt16BE(rc, 3);
  return Buffer.concat([h, wValue(dbg === undefined ? null : dbg), wParams(params)]);
}
function eventMsg(code, params) { return Buffer.concat([Buffer.from([0xf3, 4, code]), wParams(params)]); }

function cmd(type, channel, flags, seq, payload, reserved = 0) {
  const h = Buffer.alloc(12);
  h[0] = type; h[1] = channel; h[2] = flags; h[3] = reserved; h.writeUInt32BE(12 + payload.length, 4); h.writeUInt32BE(seq, 8);
  return Buffer.concat([h, payload]);
}

// Operation responders, by code: function(peer, params, raw) -> {rc, dbg, params, events} | null (log only).
// To be completed from captures: 230 Authenticate, 227 CreateGame, 226 JoinGame, 229 JoinLobby, 253 RaiseEvent...
const RESPONDERS = {
  // JoinGame on the GAME SERVER (226, role 'game'): response with player number, player list, room/player properties,
  // followed by the Join event (255). The properties the client sent are returned identical (raw bytes) plus the system keys.
  'game226': (peer, prm, raw) => {
    const partyOnly = Number(prm[248]?.T9fo) === 1;
    // The native Party panel crashes after a successful join. Close it before admitting either actor.
    if (prm[248]?.T9fo === 1 && prm[248].ubct === true && partyWaiting.config())
      return { rc: 32764, dbg: 'Use Details, then Begin Now.', params: {} };
    const native = partyMatch.enter(prm, raw);
    if (native === false) return partyMatch.closed();
    const candidate = native ? native.match : partyWaiting.config()?.slot === '1'
      ? partyWaiting.matchGuest({}, prm[248]?.uT8e) : null;
    peer.partyOwner = candidate && candidate.room === prm[255] && partyWaiting.publishGuest({}, candidate, raw[249]);
    if (native?.match && !peer.partyOwner) return partyMatch.closed();
    const guestMatch = peer.partyOwner ? candidate : null;
    const actor = guestMatch ? 2 : 1;
    const gp = hashEntriesRaw(raw[248] || Buffer.from([0x68, 0, 0]));
    if (process.env.KHUX_PHOTON_MAXP) gp.forEach((e) => { if (e.k === 255) e.val = Buffer.from([0x62, Number(process.env.KHUX_PHOTON_MAXP) || 1]); });   // MaxPlayers: test with 1 seat (the TARGET bar depends on the players)
    const have = new Set(gp.map((e) => (typeof e.k === 'number' ? e.k : -1)));
    const add = (k, val) => { if (!have.has(k)) gp.push({ key: rawByteKey(k), val }); };
    add(253, Buffer.from([0x6f, 1])); add(254, Buffer.from([0x6f, 1])); add(252, Buffer.from([0x62, 1])); add(248, rawInt(actor));
    const pp = raw[249] || Buffer.from([0x68, 0, 0]);
    const hostProps = guestMatch?.playerProps;
    const actors = guestMatch ? [1, 2] : [1];
    const actorProps = rawHash(guestMatch ? [{ key: rawInt(1), val: hostProps },
      { key: rawInt(2), val: pp }] : [{ key: rawInt(actor), val: pp }]);
    peer.room = { name: guestMatch?.room || prm[255], actors };
    const out = { raw: { 254: rawInt(actor), 252: rawIntArray(actors),
      248: guestMatch ? roomCount(guestMatch.roomProps, 2) : rawHash(gp), 249: actorProps }, rc: 0,
      events: [{ code: 255, raw: { 254: rawInt(actor), 252: rawIntArray(actors), 249: pp } }] };
    if (native?.a.actor === 1 || (partyOnly && partyWaiting.config()?.slot === '0'))
      out.defer = partyWaiting.publishHost({}, { room: prm[255], event: prm[248]?.uT8e,
        launch: native?.a.ticket.id, roomProps: out.raw[248], playerProps: pp });
    if (native) {
      const session = native.match?.session || out.defer;
      if (!session) return partyMatch.closed();
      partyMatch.attach(peer, native, session);
    }
    return out;
  },
  // Authenticate (230): the client sends {217 auth type, 220 version, 224 appId, 211 ?}; OK response with no extra parameters
  230: (peer, prm) => { if (prm[221]) { peer.role = 'game'; return { rc: 0, params: process.env.KHUX_PHOTON_V === '1' ? { 221: prm[221] } : {} }; } return { rc: 0, params: {} }; },   // 221 = token received from the master: connection to the game server
  // op 226 on the MASTER: redirect to the game server (255 room name, 230 address, 221 token); on the game server: see game226
  226: (peer, prm) => peer.role === 'game' ? null : ({ op: process.env.KHUX_PHOTON_OP226 === '226' ? 226 : 227, rc: 0, params: { 255: prm[255], 230: GAME_ADDRESS, 221: 'reluxtoken' } }),
  // SetProperties (252): the client also sends them with an expected comparison (231, CAS): OK response like a Photon server (one room, one player)
  252: (peer, prm, raw) => {
    if (peer.partyRound) return partyEvents.set(peer.partyRound, prm, raw);
    // room properties: cached, and the PropertiesChanged event (253) is sent back like a Photon server; KHUX_PHOTON_PCHG=0 turns it off
    const out = { rc: 0, params: {} };
    try {
      if (raw && raw[251] && raw[251][0] === 0x68) {
        peer.roomProps = peer.roomProps || {};
        for (const e of hashEntriesRaw(raw[251])) peer.roomProps[String(e.k)] = e.val;
        if (process.env.KHUX_PHOTON_PCHG !== '0' && prm[253] === undefined) {
          out.events = [{ code: 253, raw: { 253: rawInt(0), 254: rawInt(1), 251: raw[251] } }];
        }
      }
    } catch (e) { /* OK response anyway */ }
    return out;
  },
  253: (peer, prm, raw, ch, tick) => peer.partyRound ? partyEvents.raise(peer.partyRound, prm, raw, ch, tick) : null,
  // JoinRandomGame (225, {248: expected properties}): no room (32760 NoRandomMatchFound): the client goes on to CreateGame (227)
  225: (peer, prm) => {
    const native = partyMatch.find(prm[248]);
    if (native === false) return partyMatch.closed();
    const match = native !== undefined ? native :
      Number(prm[248]?.T9fo) === 1 && partyWaiting.matchGuest({}, prm[248]?.uT8e);
    return match ? { ...RESPONDERS[226](peer, { 255: match.room }), op: 225 }
      : { rc: 32760, dbg: 'No match found', params: {} };
  },
  // JoinLobby (229, {213: lobby name}): empty response + AppStats (226) and GameList (230, {222: game list}) events like the Photon master
  229: () => ({ rc: 0, params: {}, events: [
    { code: 226, params: { 228: 1, 229: 1, 227: 0 } },
    { code: 230, params: { 222: { hash: {} } } },
  ] }),
};


// ---- encryption (Diffie-Hellman Oakley 768 bit, generator 22; then AES-CBC with a key from the SHA-256 of the secret) --------------
const crypto = require('crypto');
const PRIME = BigInt('0x' + 'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74020BBEA63B139B22514A08798E3404DD'
  + 'EF9519B3CD3A431B302B0A6DF25F14374FE1356D6D51C245E485B576625E7EC6F44C42E9A63A3620FFFFFFFFFFFFFFFF');
function modPow(b, e, m) { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = (r * b) % m; b = (b * b) % m; e >>= 1n; } return r; }
const toBE = (n, len) => { let h = n.toString(16); if (h.length % 2) h = '0' + h; const b = Buffer.from(h, 'hex'); return len && b.length < len ? Buffer.concat([Buffer.alloc(len - b.length), b]) : b; };
function newDh() {
  const secret = BigInt('0x' + crypto.randomBytes(20).toString('hex'));
  return { secret, pub: toBE(modPow(22n, secret, PRIME), 96) };
}
// variants of the shared secret and of the cipher: each is tried on the encrypted messages, the one giving a valid message is kept
function secretForms(shared) {
  const be = toBE(shared), le = Buffer.from(be).reverse();
  return { 'be': be, 'be96': toBE(shared, 96), 'le': le, 'le+0': Buffer.concat([le, Buffer.from([0])]), 'be+0': Buffer.concat([Buffer.from([0]), be]) };
}
function cipherVariants(shared) {
  const out = [];
  for (const [fname, bytes] of Object.entries(secretForms(shared))) {
    const sha = crypto.createHash('sha256').update(bytes).digest();
    for (const [kname, key, alg] of [['k256', sha, 'aes-256-cbc'], ['k128a', sha.subarray(0, 16), 'aes-128-cbc'], ['k128b', sha.subarray(16), 'aes-128-cbc']]) {
      for (const iv of ['prefix', 'zero']) out.push({ name: `${fname}/${kname}/iv-${iv}`, key, alg, iv });
    }
  }
  return out;
}
function tryDecrypt(v, data) {
  for (const tail of [0, 32]) {                       // 32: with a trailing HMAC-SHA256
    let d = tail ? data.subarray(0, data.length - tail) : data, iv;
    if (v.iv === 'prefix') { iv = d.subarray(0, 16); d = d.subarray(16); } else iv = Buffer.alloc(16);
    if (d.length === 0 || d.length % 16) continue;
    try {
      const dec = crypto.createDecipheriv(v.alg, v.key, iv); dec.setAutoPadding(false);
      let pt = Buffer.concat([dec.update(d), dec.final()]);
      const pad = pt[pt.length - 1];
      if (pad < 1 || pad > 16 || !pt.subarray(pt.length - pad).every((x) => x === pad)) continue;
      pt = pt.subarray(0, pt.length - pad);
      return { pt, tail };
    } catch { /* invalid variant */ }
  }
  return null;
}
function validPlain(type, pt) {
  try {
    const o = { p: 0 };
    if (type === 2) { o.p = 1; readParams(pt, o); return o.p === pt.length; }
    return false;
  } catch { return false; }
}
function encryptWith(v, pt) {
  const iv = v.iv === 'prefix' ? crypto.randomBytes(16) : Buffer.alloc(16);
  const c = crypto.createCipheriv(v.alg, v.key, iv);
  const body = Buffer.concat([c.update(pt), c.final()]);
  return v.iv === 'prefix' ? Buffer.concat([iv, body]) : body;
}

let GAME_ADDRESS = '127.0.0.1:5055';
// limits on what a client can make the server hold: a reassembled message, its fragments, pending messages, peers
const MAX_MESSAGE = 1 << 20;          // 1 MB: the client's own messages are a few KB
const MAX_FRAGMENTS = 2048;
const MAX_PENDING = 8;                // messages being reassembled per peer
const FRAG_TTL = 30000;               // ms: a message whose fragments stop coming is dropped
const MAX_PEERS = 64;
const PEER_TTL = 10 * 60000;          // ms without a datagram: the peer is forgotten
// reliable message to the client: beyond ~1000 bytes it is split into SendFragment commands (the client receives 1200-byte MTU datagrams)
function relCmds(peer, ch, msg) {
  const MAX = 1000;
  if (msg.length <= MAX) { peer.outSeq[ch] = (peer.outSeq[ch] || 0) + 1; return [cmd(T.RELIABLE, ch, 1, peer.outSeq[ch], msg, 4)]; }
  const n = Math.ceil(msg.length / MAX), start = (peer.outSeq[ch] || 0) + 1, out = [];
  for (let i = 0; i < n; i++) {
    const h = Buffer.alloc(20);
    h.writeUInt32BE(start, 0); h.writeUInt32BE(n, 4); h.writeUInt32BE(i, 8); h.writeUInt32BE(msg.length, 12); h.writeUInt32BE(i * MAX, 16);
    out.push(cmd(T.FRAGMENT, ch, 1, start + i, Buffer.concat([h, msg.subarray(i * MAX, (i + 1) * MAX)]), 4));
  }
  peer.outSeq[ch] = start + n - 1;
  return out;
}

// Socket-free core: onMessage(datagram, rinfo) handles one UDP datagram, transmit(buf, port, address) sends a reply.
// Nothing a client sends can make it throw: a malformed datagram is logged and dropped.
function createHandler(logOut, transmit, address) {
  const log = (...x) => logOut(new Date().toISOString().slice(11, 23), ...x);   // time (UTC) on every line
  if (address) GAME_ADDRESS = address;
  const peers = new Map();            // "ip:port" -> peer
  const timeAcks = new WeakMap();
  function reportTime(peer) {
    const a = peer.partyRound;
    if (a?.stream && !a.closed) log(`[party-time] actor=${a.actor} room=${a.ticket.choice.roomId} ` +
      `count=${peer.timeCount || 0} processMs=${peer.timeCost ?? 'none'}`);
  }
  let nextPeer = 1;
  const t0 = Date.now();
  const now = () => (Date.now() - t0) >>> 0;

  function send(peer, cmds, challenge) {
    const h = Buffer.alloc(12);
    const sentTime = peer.partyEpoch === undefined ? now() : (Date.now() - peer.partyEpoch + (peer.correction?.adjust || 0)) >>> 0;
    if (peer.clockLabel) {
      log(`[party-clock] ${peer.clockLabel} uptimeMs=${now()} sentMs=${sentTime}`);
      const { actor, ticket } = peer.partyRound;
      log(`[party-sync] actor=${actor} room=${ticket.choice.roomId} adjustMs=${peer.correction?.adjust || 0} ` +
        `radiusMs=${peer.correction?.radius ?? 'none'} reason=${peer.correction?.reason ?? 'no-sample'}`);
      peer.clockLabel = null;
    }
    h.writeUInt16BE(peer.id, 0); h[2] = 0; h[3] = cmds.length; h.writeUInt32BE(sentTime, 4); h.writeUInt32BE(challenge >>> 0, 8);
    // datagrams of at most ~1150 bytes: commands are grouped, one that alone is larger goes by itself
    const groups = []; let cur = [], size = 12;
    for (const c of cmds) { if (cur.length && size + c.length > 1150) { groups.push(cur); cur = []; size = 12; } cur.push(c); size += c.length; }
    if (cur.length) groups.push(cur);
    for (const g of groups) {
      const hh = Buffer.from(h); hh[3] = g.length;
      const out = Buffer.concat([hh, ...g]);
      if (process.env.KHUX_PHOTON_TX) log(`[photon] TX peer ${peer.id} (${now()} ms) ${out.toString('hex').slice(0, 400)}`);
      transmit(out, peer.port, peer.address);
      for (const c of g) if (timeAcks.has(c)) {
        peer.timeCount = (peer.timeCount || 0) + 1;
        peer.timeCost = Math.min(60000, Math.max(0, Date.now() - timeAcks.get(c)));
        reportTime(peer);
      }
      for (const c of g) if (movement.has(c)) {
        const serial = c.readUInt32BE(8), unreliable = c[0] === T.UNRELIABLE;
        const seq = unreliable ? c.readUInt32BE(12) : serial;
        log(`[party-channel] type=${c[0]} channel=${c[1]} barrier=${unreliable ? serial : 'none'} seq=${seq}`);
      }
    }
  }
  // peers that went quiet (or said goodbye) are forgotten; past MAX_PEERS the oldest goes
  function prunePeers() {
    const t = Date.now();
    for (const [k, p] of peers) if (t - (p.seen || p.hello || 0) > PEER_TTL || p.closed) peers.delete(k);
    while (peers.size >= MAX_PEERS) {
      let oldest = null;
      for (const [k, p] of peers) if (!oldest || (p.seen || 0) < oldest[1]) oldest = [k, p.seen || 0];
      peers.delete(oldest[0]);
    }
  }
  const ackFor = (c, pktTime) => { const p = Buffer.alloc(8); p.writeUInt32BE(c.seq, 0); p.writeUInt32BE(pktTime, 4); return cmd(T.ACK, c.channel, 0, 0, p); };

  const partyMessage = ev => Buffer.concat([Buffer.from([0xf3, 4, ev.code]), wParamsRaw(ev.raw)]);
  const movement = new WeakSet();
  function partyCommands(peer, fallback, ev, channel) {
    const msg = partyMessage(ev);
    if (ev.code !== 3) return relCmds(peer, fallback, msg);
    if (msg.length > 1000 || !Number.isInteger(channel) || channel < 0 || channel > 255) {
      const commands = relCmds(peer, fallback, msg);
      for (const c of commands) movement.add(c);
      return commands;
    }
    // Sequence against this recipient's reliable barrier, independently on each channel.
    const counters = peer.unreliable ??= [], prefix = Buffer.alloc(4);
    counters[channel] = ((counters[channel] || 0) + 1) >>> 0;
    prefix.writeUInt32BE(counters[channel]);
    const outgoing = cmd(T.UNRELIABLE, channel, 0, peer.outSeq[channel] || 0, Buffer.concat([prefix, msg]), 4);
    movement.add(outgoing);
    return [outgoing];
  }
  function openParty(peer, join, channel, challenge) {
    const { actor, ticket } = peer.partyRound;
    const base = peer.partyEpoch === undefined ? 'handler' : peer.partyEpoch === ticket.at ? 'ticket' : 'prior';
    peer.clockLabel = `actor=${actor} room=${ticket.choice.roomId} base=${base}`;
    const alive = () => !peer.closed && peers.get(peer.address + ':' + peer.port) === peer &&
      Date.now() - (peer.seen || peer.hello) <= PEER_TTL;
    const deliver = (ev, ch) => send(peer, partyCommands(peer, channel, ev, ch), challenge);
    partyEvents.open(peer.partyRound, join, { hashEntriesRaw, rawInt, alive, deliver, log });
    reportTime(peer);
  }
  function trackPartyAck(peer, channel, responseCmds) {
    const fragments = responseCmds.filter((c) => c[0] === T.FRAGMENT);
    if (fragments.length) peer.partyAck = { channel, total: fragments.length,
      remaining: new Set(fragments.map((c) => c.readUInt32BE(8))) };
  }

  function drainPendingParty(peer) {
    const p = peer?.pendingParty;
    if (!p) return [];
    const stop = () => { clearInterval(peer.pendingPartyTimer); peer.pendingPartyTimer = null; peer.pendingParty = null; };
    if (peer.closed || peers.get(`${peer.address}:${peer.port}`) !== peer) { stop(); return []; }
    const env = peer.partyRound?.c || {};
    const guest = partyWaiting.readGuest(env, p.session);
    if (!partyMatch.pending(peer.partyRound, guest, p.at)) {
      stop();
      peer.room = peer.partyOwner = null;
      const failure = partyMatch.closed();
      return relCmds(peer, p.channel, opResponse(226, failure.rc, failure.dbg, {}));
    }
    if (!peer.partyRound && !partyWaiting.currentHost(env, p.session, peer.room?.name)) { stop(); return []; }
    if (!guest && Date.now() - p.at <= 10000) return [];
    if (guest) {
      const hostProps = hashEntriesRaw(p.r.raw[249])[0].val;
      p.r.raw[252] = rawIntArray([1, 2]);
      p.r.raw[248] = roomCount(p.r.raw[248], 2);
      p.r.raw[249] = rawHash([{ key: rawInt(1), val: hostProps },
        { key: rawInt(2), val: guest.playerProps }]);
      p.r.events.push({ code: 255, raw: { 254: rawInt(2),
        252: rawIntArray([1, 2]), 249: guest.playerProps } });
      p.r.events[0].raw[252] = rawIntArray([1, 2]);
      peer.room.actors = [1, 2];
      p.open?.();
    } else partyWaiting.clear({}, p.session);
    const r = p.r, msg = Buffer.concat([Buffer.from([0xf3, 3, 226, 0, 0, 0x2a]), wParamsRaw(r.raw)]);
    const responseCmds = relCmds(peer, p.channel, msg), outgoing = [...responseCmds];
    if (guest) trackPartyAck(peer, p.channel, responseCmds);
    for (const ev of r.events) outgoing.push(...relCmds(peer, p.channel,
      Buffer.concat([Buffer.from([0xf3, 4, ev.code]), wParamsRaw(ev.raw)])));
    log(`[photon] deferred op 226: rc ${r.rc || 0}, actors ${peer.room.actors.length}, events ${r.events.length}`);
    stop();
    return outgoing;
  }

  function handle(msg, rinfo) {
    const arrival = Date.now();
    if (msg.length < 12) { log(`[photon] datagram of ${msg.length} bytes from ${rinfo.address}:${rinfo.port} ignored (too short)`); return; }
    const key = `${rinfo.address}:${rinfo.port}`;
    if (process.env.KHUX_PHOTON_TX) log(`[photon] RX ${key} (${now()} ms) ${msg.length} byte: ${msg.toString('hex').slice(0, 260)}`);
    const peerId = msg.readUInt16BE(0), count = msg[3], pktTime = msg.readUInt32BE(4), challenge = msg.readUInt32BE(8);
    let peer = peers.get(key);
    if (peer) peer.seen = Date.now();
    const cmds = [];
    let o = 12;
    for (let i = 0; i < count && o + 12 <= msg.length; i++) {
      const len = msg.readUInt32BE(o + 4);
      if (len < 12 || o + len > msg.length) break;
      cmds.push({ type: msg[o], channel: msg[o + 1], flags: msg[o + 2], reserved: msg[o + 3], seq: msg.readUInt32BE(o + 8), payload: msg.subarray(o + 12, o + len) });
      o += len;
    }
    const replies = [];
    for (const c of cmds) {
      if (c.type === T.CONNECT) {
        if (!peer || peer.connectSeq !== c.seq || !peer.verified) {
          if (!peer) { prunePeers(); peer = { id: nextPeer++, address: rinfo.address, port: rinfo.port, outSeq: {}, inSeq: {}, hello: Date.now(), seen: Date.now() }; }
          // Latch the shared launch time once. A retry must never rebase an existing peer.
          if (peer.connectSeq === undefined) peer.partyEpoch = partyMatch.clockEpoch(peer);
          peers.set(key, peer);
          peer.connectSeq = c.seq; peer.verified = true;
          log(`\x1b[35m[photon]\x1b[0m ${key} CONNECT: peer ${peer.id} (client peerId ${peerId.toString(16)}), payload ${c.payload.toString('hex')}`);
        }
        replies.push(ackFor(c, pktTime));
        // VerifyConnect: like the client's Connect, with the assigned peerId in the first 2 bytes
        const vp = Buffer.from(c.payload); vp.writeUInt16BE(peer.id, 0);
        replies.push(cmd(T.VERIFY, 0xff, 1, 1, vp, 4));
      } else if (!peer) {
        continue;
      } else if (c.type === T.ACK) {
        const tracking = peer.partyAck;
        if (tracking && c.channel === tracking.channel && c.payload.length >= 4 &&
            tracking.remaining.delete(c.payload.readUInt32BE(0))) {
          log(`[photon] paired op 226 fragment ACK ${tracking.total - tracking.remaining.size}/${tracking.total}`);
          if (!tracking.remaining.size) peer.partyAck = null;
        }
        if (process.env.KHUX_PHOTON_TX) log(`[photon] peer ${peer.id} ACK ch${c.channel} seq ${c.payload.length >= 4 ? c.payload.readUInt32BE(0) : '?'} (at ${now()} ms)`);
      } else if (c.type === 12) {   // EG_SERVERTIME: reliable request of the client (channel 20), to be confirmed with an ACK
        const ack = ackFor(c, pktTime);
        if (peer.partyEpoch !== undefined || peer.partyRound) timeAcks.set(ack, arrival);
        replies.push(ack);
      } else if (c.type === T.PING) {
        if (process.env.KHUX_PHOTON_TX) log(`[photon] peer ${peer.id} PING (at ${now()} ms)`);
        replies.push(ackFor(c, pktTime));
      } else if (c.type === T.DISCONNECT) {
        log(`[photon] peer ${peer.id} DISCONNECT flags ${c.flags} reserved ${c.reserved} payload ${c.payload.toString('hex')} (at ${now()} ms)`);
        replies.push(ackFor(c, pktTime));   // the client's DISCONNECT is reliable: without an ACK it repeats it until the timeout (1040) and the game flow stops
        peer.closed = true;
        if (peer.partyRound) partyLaunch.close(peer.partyRound);
        else partyWaiting.clear({}, peer.partyOwner);
        peer.partyOwner = null;
        clearInterval(peer.pendingPartyTimer);
        peer.pendingPartyTimer = null;
        peer.pendingParty = null;
        peer.partyAck = null;
      } else if (c.type === T.RELIABLE || c.type === T.UNRELIABLE || c.type === T.FRAGMENT) {
        if (c.flags & 1 || c.type === T.RELIABLE) replies.push(ackFor(c, pktTime));
        let body = c.payload;
        if (c.type === T.UNRELIABLE && body.length >= 4) c.serial = body.readUInt32BE(0);
        if (c.type === T.UNRELIABLE) body = body.subarray(4);
        if (c.type === T.FRAGMENT) {   // payload: startSeq(4) fragmentCount(4) fragmentNumber(4) totalLength(4) offset(4) data
          const ss = body.readUInt32BE(0), cnt = body.readUInt32BE(4), num = body.readUInt32BE(8), total = body.readUInt32BE(12), off = body.readUInt32BE(16);
          const data = body.subarray(20);
          if (total > MAX_MESSAGE || !cnt || cnt > MAX_FRAGMENTS || num >= cnt || off + data.length > total) {
            log(`[photon] peer ${peer.id} fragment ${num}/${cnt} of ${total} bytes at ${off} rejected (limits: ${MAX_MESSAGE} bytes, ${MAX_FRAGMENTS} fragments)`);
            continue;
          }
          peer.frags = peer.frags || {};
          const tNow = Date.now();
          for (const [k, x] of Object.entries(peer.frags)) if (tNow - x.at > FRAG_TTL) delete peer.frags[k];   // stale messages
          let f = peer.frags[ss];
          if (f && (f.total !== total || f.cnt !== cnt)) { delete peer.frags[ss]; f = null; }   // same start, another message
          if (!f) {
            const pending = Object.keys(peer.frags);
            if (pending.length >= MAX_PENDING) delete peer.frags[pending.sort((a, b) => peer.frags[a].at - peer.frags[b].at)[0]];
            f = peer.frags[ss] = { buf: Buffer.alloc(total), got: new Set(), cnt, total, at: tNow };
          }
          data.copy(f.buf, off); f.got.add(num);
          if (f.got.size < f.cnt) continue;
          delete peer.frags[ss];
          body = f.buf;
          log(`[photon] peer ${peer.id} message reassembled from ${cnt} fragments (${total} bytes)`);
        }
        let d;
        try { d = decodeMessage(body); } catch (e) { d = { error: e.message, raw: body.toString('hex').slice(0, 200) }; }
        log(`\x1b[35m[photon]\x1b[0m peer ${peer.id} ${NAMES[c.type]} ch${c.channel} #${c.seq}: ${JSON.stringify(d)}`);
        if (d.kind === 'TYPE6' && body[2] === 0) {   // InitEncryption: params {1: the client's public key}
          try {
            const o = { p: 3 }; const prm = readParams(body, o);
            const client = BigInt('0x' + prm[1].bytes);
            peer.dh = newDh();
            const shared = modPow(client, peer.dh.secret, PRIME);
            peer.variants = cipherVariants(shared);
            peer.outSeq[c.channel] = (peer.outSeq[c.channel] || 0) + 1;
            replies.push(cmd(T.RELIABLE, c.channel, 1, peer.outSeq[c.channel], opResponse(0, 0, null, { 1: { bytes: peer.dh.pub.toString('hex') } }, 7)));
            log(`[photon] peer ${peer.id}: key exchange (client ${prm[1].bytes.length / 2} bytes), replied with our key`);
          } catch (e) { log('[photon] key exchange error:', e.message); }
        }
        if ((body[1] & 0x80) && peer.variants) {     // encrypted message: every variant is tried
          const type = body[1] & 0x7f;
          let found = null;
          for (const v of (peer.cipher ? [peer.cipher, ...peer.variants] : peer.variants)) { const r = tryDecrypt(v, body.subarray(2)); if (r && validPlain(type, r.pt)) { found = { v, r }; break; } }
          if (found) {
            peer.cipher = found.v;
            const pt = found.r.pt, o = { p: 1 };
            const prm = readParams(pt, o);
            log(`[32m[photon][0m DECRYPTED (${found.v.name}): op ${pt[0]} params ${JSON.stringify(prm)}`);
            const resp = RESPONDERS[pt[0]] && RESPONDERS[pt[0]](peer, prm);
            if (resp) {
              const m = opResponse(pt[0], resp.rc || 0, resp.dbg, resp.params, 3);
              peer.outSeq[c.channel] = (peer.outSeq[c.channel] || 0) + 1;
              replies.push(cmd(T.RELIABLE, c.channel, 1, peer.outSeq[c.channel], Buffer.concat([Buffer.from([0xf3, 0x83]), encryptWith(peer.cipher, m.subarray(2))])));
              log(`[photon] encrypted response to op ${pt[0]}: rc ${resp.rc || 0} ${JSON.stringify(resp.params || {})}`);
            }
          } else {
            log(`[photon] encrypted message type ${type}, ${body.length - 2} bytes: no valid variant; hex: ${body.subarray(2, 60).toString('hex')}`);
          }
        }
        if (d.kind === 'TYPE0') {   // Init (F3 00 ...: protocol 1.6, 32-byte appId): InitResponse F3 01 00 00 reply
          peer.outSeq[c.channel] = (peer.outSeq[c.channel] || 0) + 1;
          replies.push(cmd(T.RELIABLE, c.channel, 1, peer.outSeq[c.channel], Buffer.from([0xf3, 0x01, 0x00, 0x00])));
          peer.inited = true;
        }
        const rkey = d.kind === 'REQUEST' && d.op === 226 && peer.role === 'game' ? 'game226' : d.op;
        if (d.kind === 'REQUEST' && RESPONDERS[rkey]) {
          // The ACK is already queued. Admit or update once per reliable command.
          if ([225, 226, 252].includes(d.op) && (c.type === T.RELIABLE || c.type === T.FRAGMENT)) {
            const sequence = c.type === T.FRAGMENT ? c.payload.readUInt32BE(0) : c.seq;
            if (partyLaunch.repeatedRequest(peer, rkey, c.channel, sequence, body)) {
              log('[party-retry] op=' + d.op + ' channel=' + c.channel + ' seq=' + sequence);
              continue;
            }
          }
          let raw = {};
          try { raw = readParamsRaw(body, { p: 3 }); } catch { /* only for the raw responders */ }
          const unreliable = c.type === T.UNRELIABLE ? c.channel : undefined;
          const a = peer.partyRound;
          if (c.serial != null && rkey === 253 && d.params[244] === 3 && a?.stream && !a.closed)
            log(`[party-input] actor=${a.actor} room=${a.ticket.choice.roomId} channel=${c.channel} seq=${c.serial}`);
          const r = RESPONDERS[rkey](peer, d.params, raw, unreliable, pktTime);
          if (r) {
            if (r.echo) { replies.push(...partyCommands(peer, c.channel, r.echo, unreliable)); continue; }
            const open = rkey === 'game226' && r.raw && peer.partyRound
              ? () => openParty(peer, r.raw, c.channel, challenge) : undefined;
            if (r.defer) { peer.pendingParty = { r, channel: c.channel, at: Date.now(), session: r.defer };
              peer.pendingParty.open = open;
              peer.partyOwner = r.defer;
              peer.partyAck = null;
              if (!peer.pendingPartyTimer) {
                peer.pendingPartyTimer = setInterval(() => {
                  const outgoing = drainPendingParty(peer);
                  if (outgoing.length) send(peer, outgoing, challenge);
                }, 15);
                peer.pendingPartyTimer.unref();
              }
              continue; }
            open?.();
            const msg = r.raw
              ? Buffer.concat([Buffer.from([0xf3, 3, d.op, (r.rc || 0) >> 8 & 255, (r.rc || 0) & 255, 0x2a]), wParamsRaw(r.raw)])
              : opResponse(r.op || d.op, r.rc || 0, r.dbg, r.params);
            const responseCmds = relCmds(peer, c.channel, msg);
            if (rkey === 'game226' && peer.room?.actors.length === 2) trackPartyAck(peer, c.channel, responseCmds);
            replies.push(...responseCmds);
            for (const ev of r.events || []) {
              replies.push(...relCmds(peer, c.channel, ev.raw ? Buffer.concat([Buffer.from([0xf3, 4, ev.code]), wParamsRaw(ev.raw)]) : eventMsg(ev.code, ev.params)));
            }
            log(`[photon] (${now()} ms) response to op ${d.op}: rc ${r.rc || 0}, ${(r.events || []).length} events`);
          }
        }
      }
    }
    replies.push(...drainPendingParty(peer));
    if (peer && replies.length) send(peer, replies, challenge);
  }

  function onMessage(msg, rinfo) {
    try { handle(msg, rinfo); } catch (e) { log(`[photon] datagram from ${rinfo && rinfo.address}:${rinfo && rinfo.port} dropped: ${e.message}`); }
  }
  return { onMessage, peers };
}

// transmit function of a socket: a failed send is logged as such (it used to surface as «not started»)
function sendLogged(sock, log) {
  return (buf, port, address) => sock.send(buf, port, address, (e) => { if (e) log(`[photon] send to ${address}:${port} failed: ${e.message}`); });
}

// The emulator runs in its own thread (worker_threads, Node >= 12; the companion has 18.20.4): a long HTTP answer of the server
// (/multi/clear took 3-5 s on phones, bench 08-12) must not hold the replies to the client's PINGs, or the client drops the room
// and reports 1040 connectionErrorReturn. The real Photon was a separate server too. KHUX_PHOTON_THREAD=0: in the server thread.
// Returns the Worker (or the socket when in the server thread); log lines are forwarded to logOut.
function startPhoton(port, logOut = console.log, address) {
  if (process.env.KHUX_PHOTON === '0') return null;
  if (process.env.KHUX_PHOTON_THREAD !== '0') {
    try {
      const { Worker } = require('worker_threads');
      const w = partyLaunch.bridge.spawn(Worker, __filename, { photonPort: port, photonAddress: address });
      w.on('message', (a) => logOut(...a));
      w.on('error', (e) => logOut(`[photon] thread error: ${e.message}`));
      w.unref();
      return w;
    } catch (e) {
      logOut(`[photon] own thread not started (${e.message}): running in the server thread`);
    }
  }
  return startSocket(port, logOut, address);
}

function startSocket(port, logOut, address) {
  const sock = dgram.createSocket('udp4');
  const log = (...x) => logOut(new Date().toISOString().slice(11, 23), ...x);
  const h = createHandler(logOut, sendLogged(sock, log), address);
  let bound = false;
  sock.on('message', h.onMessage);
  sock.on('error', (e) => log(bound ? `[photon] UDP error: ${e.message}` : `Photon UDP not started: ${e.message}`));
  const host = process.env.KHUX_BIND_HOST || '0.0.0.0';
  sock.bind(port, host, () => { bound = true; log(`listening on udp://${host}:${port} (Photon emulator, game server ${GAME_ADDRESS})`); });
  return sock;
}

// worker entry: started by startPhoton with workerData.photonPort
{
  let wt = null;
  try { wt = require('worker_threads'); } catch { /* no threads: startPhoton falls back */ }
  if (wt && !wt.isMainThread && wt.workerData?.partyPort) partyLaunch.bridge.attach(wt.workerData.partyPort);
  if (wt && !wt.isMainThread && wt.workerData && wt.workerData.photonPort) {
    startSocket(wt.workerData.photonPort, (...a) => wt.parentPort.postMessage(a.map((x) => (typeof x === 'string' ? x : String(x)))), wt.workerData.photonAddress);
  }
}

module.exports = { startPhoton, sendLogged, createHandler, MAX_MESSAGE, MAX_PEERS, decodeMessage, opResponse, eventMsg, wParams, RESPONDERS, newDh, modPow, PRIME, cipherVariants, tryDecrypt, encryptWith };
