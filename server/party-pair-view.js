const fs = require('node:fs');
const path = require('node:path');
function view(env = {}) {
  const directory = env.directory || process.env.KHUX_PARTY_DIR;
  const slot = env.slot ?? process.env.KHUX_PARTY_SLOT;
  if (!directory || (slot !== '0' && slot !== '1')) return null;
  const read = (name) => { try { return JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8')); }
    catch { return null; } };
  const host = read('party-0.json'), guestParty = read('party-1.json');
  const request = read('party-request-1.json');
  const approval = read('party-approval-1.json');
  if (!host?.generation || guestParty?.party || request?.generation !== host.generation ||
      request.hostSlot !== '0' || approval?.generation !== host.generation ||
      approval.hostSlot !== '0' || !host.partyLeader || !request.user) return null;
  const users = [{ ...host.partyLeader, supportUserId: 1, userId: 1 },
    { ...request.user, supportUserId: 2, userId: 2 }];
  return { userId: slot === '0' ? 1 : 2, generation: host.generation, createdAt: host.createdAt,
    party: { ...host.party, memberCount: 2, leaderUserId: 1 }, users, leader: users[0] };
}
function others(env) {
  const pair = view(env);
  return pair ? pair.users.filter((u) => u.supportUserId !== pair.userId) : [];
}
function localUserId(env = {}) {
  const directory = env.directory || process.env.KHUX_PARTY_DIR;
  const slot = env.slot ?? process.env.KHUX_PARTY_SLOT;
  return directory && slot === '1' ? 2 : 1;
}
function localPartyId(player, env = {}) {
  const directory = env.directory || process.env.KHUX_PARTY_DIR;
  const slot = env.slot ?? process.env.KHUX_PARTY_SLOT;
  if (!directory || (slot !== '0' && slot !== '1')) return 0;
  if (player?.party) return require('node:worker_threads').workerData?.hostedPlayer ? localUserId(env) : 1;
  return view(env)?.party.partyId || 0;
}
module.exports = { view, others, localUserId, localPartyId };
