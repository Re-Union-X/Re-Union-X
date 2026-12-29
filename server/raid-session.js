'use strict';
const { randomUUID } = require('node:crypto');
const fight = require('./raid-fight');

// Raid IDs must survive a restart, distinguish simultaneous spawns, and fit
// the native uint64 field without losing precision in JSON.
function allocate(db, now) {
  db.sequence = Math.max(now, db.sequence + 1);
  return db.sequence;
}

function session(db, options, state, user, now, eligible) {
  const { id, view, run } = options, peer = 3 - id;
  const key = state.character ||= randomUUID();
  db.profiles[id] = key;
  if (options.characters) db.profiles[peer] = options.characters[peer - 1];
  const party = view();
  const application = party?.users?.[1]?.partyApplicantId;
  const records = Object.values(db.raids);
  function authorized(row) {
    if (row.owner === id) {
      if (row.characters[id] !== key) return false;
      // On first refresh after reboot the helper may still be offline.
      // The host has checked both save identities before opening either slot.
      if (row.run !== run && party && row.party === party.createdAt &&
          row.characters[peer] && row.characters[peer] === db.profiles[peer]) renew(row);
      return true;
    }
    if (!party || row.party !== party.createdAt || row.characters[peer] !== db.profiles[peer]) return false;
    if (row.generation !== party.generation || row.application !== application) {
      // Reopening the hosted pair requires a new, approved membership.
      if (row.run === run || row.characters[id] !== key) return false;
      row.run = run;
      row.generation = party.generation;
      row.application = application;
    }
    return !row.characters[id] || row.characters[id] === key;
  }
  function published(row) {
    return !!party && row?.generation === party.generation &&
      row.application === application && row.party === party.createdAt;
  }
  // A fresh application invalidates the old invitation. Only another owner
  // battle can renew it, and only for the same two characters in this Party.
  function renew(row) {
    if (!party || row.owner !== id || row.party !== party.createdAt ||
        row.won || row.boss.endsAt <= now || published(row)) return false;
    if (!row.characters[peer] || row.characters[peer] !== db.profiles[peer]) return false;
    row.run = run;
    row.generation = party.generation;
    row.application = application;
    return true;
  }
  function visible(row) {
    return row && !row.won && now < row.boss.endsAt && authorized(row) &&
      (row.owner === id || eligible(row.boss));
  }
  function closed(raidId) {
    const row = db.raids[raidId];
    return !!row && (row.won || now >= row.boss.endsAt) && authorized(row);
  }
  function lookup(raidId) {
    const row = db.raids[raidId];
    return visible(row) ? row : null;
  }
  function publish(boss) {
    if (!party || boss.endsAt <= now || !boss.parts[0].hp) return null;
    // The first battle predates the public request. The main body never
    // recovers, so the lost HP is its exact contribution even after Give Up.
    const main = boss.parts[0].maxHp - boss.parts[0].hp;
    const applied = boss.parts.reduce((sum, p) => sum + p.maxHp - p.hp, 0);
    const row = { boss, owner: id, party: party.createdAt, application, run, generation: party.generation,
      characters: { ...db.profiles }, people: { [id]: { user: user(), damage: boss.damage ?? applied, applied, main, reached: 0 } } };
    db.raids[boss.raidId] = row;
    return row;
  }
  function requests(fmt) {
    return records.filter(row => row.owner === peer && visible(row))
      .sort((a, b) => a.boss.endsAt - b.boss.endsAt)
      .map(({ boss, people }) => ({ raid: fight.listView(boss, now, fmt).raid,
        discoverer: people[peer].user, isRelief: 1, isEntry: Number(!!people[id]) }));
  }
  // Keep every live battle and unsettled participant. After that, preserve
  // only encounters the two clients can still reference from their saved
  // state, visible deck or last batch of reward popups. No timer for claims.
  function retain(reply) {
    const views = db.views ||= {};
    const view = views[id] ||= {};
    const ids = items => items.map(item => item.raidId);
    view.held = [state.boss?.raidId, state.attempt?.raidId, state.lastFight?.raidId,
      ...ids(state.pending || [])].filter(Boolean);
    if (reply?.raids) view.menu = ids(reply.raids.map(r => r.raid));
    if (reply?.raidRewards?.length) view.results = ids(reply.raidRewards);
    const retained = new Set(Object.values(views).flatMap(v => [...v.held, ...v.menu || [], ...v.results || []]));
    for (const [raidId, row] of Object.entries(db.raids)) {
      if (retained.has(Number(raidId)) || (!row.won && row.boss.endsAt > now)) continue;
      const waiting = Object.values(row.people).some(p => p.playing || (row.won && !p.paid));
      if (!waiting) delete db.raids[raidId];
    }
  }
  const saved = state.boss && db.raids[state.boss.raidId];
  const own = saved?.owner === id && authorized(saved) ? saved : null;
  return { id, key, party, db, published, publish, renew, requests, lookup, closed, own, retain, user };
}
module.exports = { session, allocate };
