const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
// A hosted game callback and its timers belong to the same fixed player.
const role = new (require('node:async_hooks').AsyncLocalStorage)();
function config(env = {}) {
  const seat = role.getStore();
  const directory = env.directory || seat?.directory || process.env.KHUX_PARTY_DIR;
  const slot = env.slot ?? seat?.slot ?? process.env.KHUX_PARTY_SLOT;
  return directory && (slot === '0' || slot === '1') ? { directory, slot } : null;
}
function file(c, name) { return path.join(c.directory, name); }
function read(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }
function write(p, value) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.${process.pid}.${randomUUID()}.tmp`;
  try { fs.writeFileSync(tmp, JSON.stringify(value), { flag: 'wx' }); fs.renameSync(tmp, p); }
  finally { try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
}
function remove(p) { try { fs.unlinkSync(p); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
function eligible(c) {
  const host = read(file(c, 'party-0.json'));
  const guestParty = read(file(c, 'party-1.json'));
  const approval = read(file(c, 'party-approval-1.json'));
  const request = read(file(c, 'party-request-1.json'));
  if (!host?.generation || guestParty?.party || approval?.generation !== host.generation ||
      approval.hostSlot !== '0' || request?.generation !== host.generation || request.hostSlot !== '0')
    return null;
  return { generation: host.generation, application: request.user?.partyApplicantId };
}
function currentRoom(c) {
  const pair = eligible(c), room = read(file(c, 'party-room-0.json'));
  return pair && room?.session && room.generation === pair.generation &&
    room.application === pair.application ? room : null;
}
function publishHost(env, room) {
  const c = config(env);
  const pair = c && eligible(c);
  if (!c || c.slot !== '0' || !pair || !room?.room || !Buffer.isBuffer(room.playerProps)) return null;
  // The same Party can open the same name repeatedly. This key stays in local server state.
  const session = randomUUID();
  write(file(c, 'party-room-0.json'), { ...pair, session, room: room.room, launch: room.launch,
    event: room.event, roomProps: room.roomProps?.toString('base64'),
    playerProps: room.playerProps.toString('base64'), at: Date.now() });
  return session;
}
function matchGuest(env, event, launch) {
  const c = config(env);
  if (!c || c.slot !== '1') return null;
  const room = currentRoom(c);
  if (room?.launch !== launch || (launch && (room.event !== event || Date.now() - room.at > 10000))) return null;
  const eventId = (value) => String(value || '').split(':').at(-1);
  if (!room || Date.now() - room.at > 15000 ||
      (event && room.event && eventId(event) !== eventId(room.event))) return null;
  return { generation: room.generation, session: room.session, room: room.room, event: room.event, launch,
    roomProps: Buffer.from(room.roomProps || '', 'base64'),
    playerProps: Buffer.from(room.playerProps || '', 'base64') };
}
function publishGuest(env, match, playerProps) {
  const c = config(env);
  if (!c || c.slot !== '1' || !match || !Buffer.isBuffer(playerProps)) return false;
  const room = currentRoom(c);
  if (!room || room.session !== match.session || room.generation !== match.generation || room.launch !== match.launch ||
      room.room !== match.room || Date.now() - room.at > 15000) return false;
  const owner = randomUUID();
  write(file(c, 'party-room-guest-1.json'), { session: room.session, owner,
    playerProps: playerProps.toString('base64'), at: Date.now() });
  return owner;
}
function readGuest(env, session) {
  const c = config(env), guest = c && read(file(c, 'party-room-guest-1.json'));
  if (!c || c.slot !== '0' || !session || guest?.session !== session ||
      currentRoom(c)?.session !== session || Date.now() - guest.at > 15000) return null;
  return { owner: guest.owner, playerProps: Buffer.from(guest.playerProps, 'base64') };
}
function currentHost(env, session, room) {
  const c = config(env), host = c && currentRoom(c);
  return !!(c && c.slot === '0' && session && host?.session === session && host.room === room);
}
function clear(env, owner) {
  const c = config(env);
  if (!c || !owner) return;
  const host = c.slot === '0';
  const target = file(c, host ? 'party-room-0.json' : 'party-room-guest-1.json');
  if (read(target)?.[host ? 'session' : 'owner'] === owner) remove(target);
}
module.exports = { role, publishHost, matchGuest, publishGuest, readGuest, currentHost, currentRoom, clear, config };
module.exports.files = { file, read, write, remove };
