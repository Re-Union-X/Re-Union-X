// PvP opponents (Part 3 Task 2; plan docs/superpowers/plans/2026-11-30-pvp-part3.md, spec docs/superpowers/specs/2026-11-30-pvp-design.md
// «Opponents»). Pure: the caller passes a snapshot of the player (server.js pvp() dep playerSnapshot):
//   {element, kbIds, setups {userKeybladeId: userMedalId[]}, userKeyblades [row], userMedals [element], userSkills [element],
//    power {userMedalId: {attack, defense}}, userAvatar}
// Part 3: the MIRROR opponent, a copy of the player's own PvP setups under synthetic ids. Part 4 adds the generator behind the same
// output shape. Synthetic ids never equal a player id: vsUserId VS_BASE + 1..count, medals / skills / traits MEDAL_BASE + n, decks
// pvpDeckId (9000000 + userKeybladeId, the Part 2 PvP ids). The opponent's Keyblade rows are the player's rows re-pointed to those
// decks (userKeybladeId unchanged, as benched by ReLux 11-11).
'use strict';
const { pvpDeckId } = require('./pvp-rules');

const VS_BASE = 100000;
const MEDAL_BASE = 8000000;
// invented names, never an original character or Union leader
const NAMES = ['Corvin', 'Lysa', 'Aldren', 'Mirel', 'Tobin', 'Seren', 'Kael', 'Vessa', 'Orrin', 'Talia', 'Brann', 'Ilvy', 'Dorian',
  'Nessa', 'Quill', 'Rowan', 'Elara', 'Fenn'];

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function vsList(snapshot, { seed = 0, count = 3 } = {}) {
  const rnd = mulberry32(Number(seed) || 0);
  const pool = NAMES.slice();
  return Array.from({ length: count }, (_, i) => {
    const name = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
    return { vsUserId: VS_BASE + i + 1, name, tier: 1 };
  });
}

function mirrorOpponent(snapshot, opponent) {
  const medalsById = new Map(snapshot.userMedals.map((m) => [m.userMedalId, m]));
  const skillsById = new Map(snapshot.userSkills.map((s) => [s.userSkillId, s]));
  const kbIds = snapshot.kbIds.slice();
  // filled medals of each setup, in order (zeros moved to the tail: the battle never meets an empty slot in the middle)
  const filled = (kb) => (snapshot.setups[kb] || []).map(Number).filter((id) => id > 0 && medalsById.has(id));
  const firstFull = kbIds.map(filled).find((l) => l.length) || [];
  let n = 0;
  const next = () => MEDAL_BASE + ++n;
  // a medal element (and its skills / traits) under new synthetic ids, pushed onto medalsOut / skillsOut; returns its new id
  function copyMedal(m, medalsOut, skillsOut) {
    const id = next();
    const skills = (m.userSkills || []).map((sid) => {
      const s = skillsById.get(sid);
      if (!s) return null;
      const nid = next();
      skillsOut.push({ ...s, userSkillId: nid, userMedalId: id });
      return nid;
    }).filter(Boolean);
    const traits = (m.userShuffleSkills || []).map((t) => ({ ...t, userShuffleSkillId: next(), userMedalId: id }));
    medalsOut.push({ ...m, userMedalId: id, userSkills: skills, userShuffleSkills: traits, lock: 0 });
    return id;
  }
  const userMedals = [], userSkills = [], userDecks = [], userKeyblades = [];
  const totals = [];
  for (const kb of kbIds) {
    const len = Math.max(1, (snapshot.setups[kb] || []).length);
    const src = (filled(kb).length ? filled(kb) : firstFull).slice(0, len);
    let attack = 0, defense = 0;
    const ids = src.map((oldId) => {
      const id = copyMedal(medalsById.get(oldId), userMedals, userSkills);
      const p = (snapshot.power || {})[oldId] || {};
      attack += p.attack || 0; defense += p.defense || 0;
      return id;
    });
    const deckMedals = [...ids, ...Array(len - ids.length).fill(0)];
    userDecks.push({ userDeckId: pvpDeckId(kb), userKeybladeId: kb, deckMedals, petBaseSlotMedal: 0 });
    const row = snapshot.userKeyblades.find((k) => k.userKeybladeId === kb);
    if (row) userKeyblades.push({ ...row, userDeckId: pvpDeckId(kb), deckMedals: deckMedals.slice(), totalAttack: attack, totalDefense: defense });
    totals.push({ attack, defense });
  }
  const avg = (k) => Math.round(totals.reduce((a, t) => a + t[k], 0) / Math.max(1, totals.length));
  const out = {
    element: { ...snapshot.element, supportUserId: opponent.vsUserId, userName: opponent.name, partyId: 0, isParty: 0 },
    keybladeIds: kbIds, userKeyblades, userDecks, userMedals, userSkills,
    userAvatar: snapshot.userAvatar, attackAverage: avg('attack'), defenceAverage: avg('defense'),
  };
  // the pet (snapshot.pet = the /pet/profile object): its Gear medals under their own synthetic ids, their skills in
  // pet.userSkills (the client resolves the opponent's pet skills there, bench 01-12), the subslot list re-pointed (final review I3)
  if (snapshot.pet) {
    const p = snapshot.pet, petMedals = [], petSkills = [], map = new Map();
    for (const m of p.userMedals || []) map.set(m.userMedalId, copyMedal(m, petMedals, petSkills));
    const sub = p.petSubslot || {};
    out.pet = { ...p, userMedals: petMedals, userSkills: petSkills,
      petSubslot: { ...sub, subslotUserMedalIds: (sub.subslotUserMedalIds || []).map((id) => map.get(id)).filter(Boolean) } };
  }
  return out;
}

module.exports = { VS_BASE, MEDAL_BASE, NAMES, vsList, mirrorOpponent };
