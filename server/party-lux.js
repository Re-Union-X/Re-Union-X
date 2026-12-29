'use strict';
const pair = require('./party-pair-view');

// A member keeps their own earned credits. Approval belongs to the current
// session, while a surviving leader's creation date is stable across restarts.
function credit(player, week, amount, id = pair.localUserId(), joined = pair.view()) {
  const leader = player.party ? id : 1;
  const createdAt = player.party ? player.party.createDate : joined?.createdAt;
  if (!Number.isSafeInteger(createdAt) || !Number.isSafeInteger(amount) || amount <= 0) return;
  if (player.partyLux?.period !== week) {
    if (player.partyLux?.period === week - 1) player.previousPartyLux = player.partyLux;
    player.partyLux = { period: week, credits: {} };
  }
  const credits = player.partyLux.credits;
  if (credits[leader]?.createdAt !== createdAt) credits[leader] = { createdAt, lux: 0 };
  credits[leader].lux += amount;
}

// The former rival still counts toward a continuing Party's previous place.
// Remember only the group that existed at the week boundary.
function disband({ player, clock, realNow }) {
  const period = clock.weekIndex(realNow()) - 1, createdAt = player.party.createDate;
  if (clock.weekIndex(createdAt) <= period) player.endedParty = { period, createdAt };
}

function project(deps) {
  const { player } = deps, pt = player.party, id = pair.localUserId();
  const result = { contributions: player.partyLux, previousContributions: player.previousPartyLux };
  if (player.endedParty) result.ended = { ...player.endedParty, party: { leaderUserId: id } };
  if (!pt) return result;
  const date = deps.outTime(pt.createDate);
  result.group = { createdAt: pt.createDate, partyLeader: deps.selfElement(deps.serverTime(), id),
    party: { partyId: id, unionId: player.unionId, rank: 1, name: pt.name, playStyle: pt.playStyle,
      agreeType: pt.agreeType, message: pt.message, leaderUserId: id, adminUserIds: [],
      leaderAppointDate: date, newcomerDate: date, chatId: 0, chatEndpointUrl: '' } };
  return result;
}

function rows(players, week, joined, historical = false) {
  const groups = players.flatMap(p => {
    if (historical && p?.ended?.period === week) return [p.ended];
    return p?.group ? [p.group] : [];
  });
  const result = [];
  for (const { createdAt, party, partyLeader } of groups) {
    let lux = 0;
    for (const p of players) {
      const total = historical && p?.contributions?.period !== week ? p?.previousContributions : p?.contributions;
      if (total?.period !== week) continue;
      const entry = total.credits?.[party.leaderUserId];
      if (entry?.createdAt === createdAt && Number.isSafeInteger(entry?.lux) && entry.lux > 0) lux += entry.lux;
    }
    const memberCount = joined?.createdAt === createdAt && party.leaderUserId === 1 ? 2 : 1;
    if (lux > 0) result.push({ party: { ...party, memberCount }, partyLeader, lux });
  }
  return result;
}

module.exports = { credit, disband, project, rows };
