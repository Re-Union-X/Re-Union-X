'use strict';
// Time status 4 shows the victory by another Party member (raid.md, bench observations).
const PARTY_WIN = 4;
const fight = require('./raid-fight');

// The results screen reports damage, including overkill. Eligibility and
// rank depend on applied HP loss instead. Native counts can be decimal strings.
function displayDamage(value, fallback) {
  if (typeof value !== 'number' && !(typeof value === 'string' && /^\d+$/.test(value))) return fallback;
  const raw = Number(value);
  return Number.isSafeInteger(raw) && raw >= 0 ? raw : fallback;
}

function firstHit(boss, parts) {
  return boss.parts.reduce((sum, before) => {
    const sent = findPart(parts, before);
    if (!sent) return sum;
    const removed = Math.max(0, before.hp - Number(sent.hp));
    return sum + displayDamage(sent.damage, removed);
  }, 0);
}

function findPart(parts, part) {
  return parts.find(p => Number(p.partsId) === part.partsId) ||
    parts.find(p => Number(p.raidEnemyId) === part.raidEnemyId);
}

function enter(session, row, state, now) {
  const { id, key } = session;
  const { boss, people } = row;
  row.characters[id] = key;
  const person = people[id] ||= { user: session.user(), damage: 0 };
  person.playing = true;
  fight.startFight(boss, now);
  state.attempt = { raidId: boss.raidId, parts: boss.parts.map(({ hp, downAt }) => ({ hp, downAt })) };
}

function top(row) {
  const order = Object.keys(row.people);
  return Number(order.sort((a, b) => (row.people[b].main || 0) - (row.people[a].main || 0) ||
    row.people[a].reached - row.people[b].reached)[0]);
}

// The entry timer closes the list. The last admitted attempt still
// decides the outcome, even if it finishes after the timer.
function unresolved(row, now) {
  return !!row && !row.won && now >= row.boss.endsAt &&
    Object.values(row.people).some(person => person.playing);
}

// Convert the individual's final HP into a delta against the exact snapshot
// served to them. A recovered point belongs to a new generation.
function finish(row, id, attempt, parts, now) {
  const { boss, people } = row;
  const person = people[id];
  person.playing = false;
  const changes = [];
  boss.parts.forEach((part, index) => {
    const sent = findPart(parts, part);
    const before = attempt.parts[index];
    if (!sent || !before || !Number.isSafeInteger(Number(sent.hp))) return;
    const damage = Math.max(0, before.hp - Number(sent.hp));
    if (!damage) return;
    // Both clients may have attacked this part before either reported.
    // Its personal result survives a peer break, even across recovery.
    person.damage += displayDamage(sent.damage, damage);
    if (part.downAt !== before.downAt && !row.won) return;
    const applied = row.won ? damage : Math.min(part.hp, damage);
    if (!row.won && !index && applied) {
      person.main = (person.main || 0) + applied;
      person.reached = row.turn = (row.turn || 0) + 1;
    }
    person.applied = (person.applied || 0) + applied;
    if (applied && !row.won) changes.push({ partsId: part.partsId, hp: part.hp - applied });
  });
  if (row.won) return { victory: true, allPoints: row.all, raidTimeStatus: PARTY_WIN };
  const result = fight.clearFight(boss, changes, now);
  if (result.victory && !row.won) {
    row.won = now;
    row.mvp = top(row);
    row.all = result.allPoints;
  }
  if (unresolved(row, now)) result.raidTimeStatus = fight.RAID_TIME_GIVE_UP;
  return result;
}
module.exports = { enter, finish, top, firstHit, unresolved };
