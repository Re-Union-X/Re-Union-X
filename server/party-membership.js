const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, randomInt } = require('node:crypto');
function config(deps) {
  const directory = deps.partyDiscovery?.directory || process.env.KHUX_PARTY_DIR;
  const slot = deps.partyDiscovery?.slot ?? process.env.KHUX_PARTY_SLOT;
  return directory && (slot === '0' || slot === '1') ? { directory, slot, other: slot === '0' ? '1' : '0' } : null;
}
function read(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } }
function write(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  try { fs.writeFileSync(tmp, JSON.stringify(value), { flag: 'wx' }); fs.renameSync(tmp, file); }
  finally { try { fs.unlinkSync(tmp); } catch (e) { if (e.code !== 'ENOENT') throw e; } }
}
function paths(c) {
  return { self: path.join(c.directory, `party-${c.slot}.json`),
    host: path.join(c.directory, `party-${c.other}.json`),
    request: path.join(c.directory, `party-request-${c.slot}.json`),
    approval: path.join(c.directory, `party-approval-${c.slot}.json`),
    otherRequest: path.join(c.directory, `party-request-${c.other}.json`),
    otherApproval: path.join(c.directory, `party-approval-${c.other}.json`) };
}
function state(deps) {
  const c = config(deps);
  if (!c) return null;
  const p = paths(c);
  const own = read(p.self), host = read(p.host);
  const competing = c.slot === '0' ? host : own;
  const approval = read(p.approval);
  // Ignore any reverse applications written before the fixed roles were enforced.
  const request = c.slot === '0' ? read(p.otherRequest) : null;
  const ownRequest = c.slot === '1' ? read(p.request) : null;
  const joined = !deps.player.party && !competing && host?.generation && approval?.generation === host.generation &&
    approval.hostSlot === c.other && ownRequest?.generation === host.generation;
  if (request) request.user = normalize(request.user);
  if (ownRequest) ownRequest.user = normalize(ownRequest.user);
  return { c, p, own, host, competing, joined: !!joined, request, ownRequest,
    approval: read(p.otherApproval) };
}
function applicant(deps, now) {
  return { ...deps.selfElement(now, 1), userId: 2, supportUserId: 2,
    applicationDate: now, applicantDate: now, agreeDate: now, partyApplicantId: 1,
    status: 0, message: '',
    userKeyblade: deps.keyblade?.() || {}, userRanking: { lux: deps.weeklyLux?.() || 0, rank: 0 },
    lastStageId: deps.lastStoryQuest?.() || 0, comment: deps.player.comment || '', linkPlatformId: '',
    userColosseumRanking: 0, userPvpRanking: 0, raidHelpNumber: 0 };
}
function normalize(user) {
  if (!user) return user;
  const date = user.applicationDate || user.applicantDate;
  return { ...user, applicationDate: date, applicantDate: date,
    agreeDate: user.agreeDate || date, partyApplicantId: user.partyApplicantId || 1,
    status: user.status || 0 };
}
function apply(deps, body, now) {
  const s = state(deps);
  if (!s || s.c.slot !== '1' || deps.player.party || s.joined || !s.host?.generation ||
      Number(body?.partyId) !== s.host.party.partyId || s.host.party.unionId !== deps.player.unionId)
    return { failedStatus: 1 };
  if (s.ownRequest?.generation === s.host.generation)
    return { failedStatus: 0, partyApplicant: s.ownRequest.user };
  const user = { ...applicant(deps, now), partyApplicantId: randomInt(1, 0x7fffffff),
    message: String(body?.message || '') };
  write(s.p.request, { generation: s.host.generation, hostSlot: s.c.other, user });
  if (s.host.party.agreeType === 1)
    write(s.p.approval, { generation: s.host.generation, hostSlot: s.c.other });
  return { failedStatus: 0, partyApplicant: user };
}
function pending(deps) {
  const s = state(deps);
  return !!(s?.own?.generation && !s.competing && s.request?.generation === s.own.generation &&
    s.request.hostSlot === s.c.slot && !approved(deps));
}
function approved(deps) {
  const s = state(deps);
  return !!(s?.own?.generation && !s.competing && s.approval?.generation === s.own.generation &&
    s.approval.hostSlot === s.c.slot && s.request?.generation === s.own.generation);
}
function agree(deps, body) {
  const s = state(deps);
  if (!s?.own?.generation || !pending(deps) ||
      Number(body?.partyApplicantId) !== s.request.user.partyApplicantId) return { failedStatus: 1 };
  write(s.p.otherApproval, { generation: s.own.generation, hostSlot: s.c.slot });
  return { failedStatus: 0, partyApplicant: s.request.user, firstReward: 0 };
}
function leave(deps) {
  const s = state(deps);
  if (!s?.joined) return false;
  try { fs.unlinkSync(s.p.approval); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  try { fs.unlinkSync(s.p.request); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  return true;
}
function cancelOutgoing(deps) {
  const s = state(deps);
  if (!s || s.c.slot !== '1') return;
  for (const p of [s.p.request, s.p.approval]) {
    try { fs.unlinkSync(p); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
}
function member(deps) {
  const s = state(deps);
  if (!s) return null;
  if (s.joined) return { party: { ...s.host.party, memberCount: 2, leaderUserId: 1 }, leader: s.host.partyLeader,
    other: s.host.partyLeader, isLeader: false };
  if (deps.player.party && approved(deps)) return { party: { ...s.own.party, memberCount: 2 },
    leader: s.own.partyLeader, other: s.request.user, isLeader: true };
  return null;
}
module.exports = { apply, agree, leave, cancelOutgoing, member, pending, state };
