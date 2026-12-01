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

// ---- Part 4: generated opponents (plan docs/superpowers/plans/2026-12-01-pvp-part4.md) ----
// tiers 1..8 by the week's wins: medal rarity, level as a fraction of maxLv, traits per medal, SA Bonus (burstUpperNumber)
const TIERS = [
  { rare: [3, 4], lv: [0.10, 0.30], traits: [0, 0], sab: 0 },
  { rare: [4, 5], lv: [0.20, 0.40], traits: [0, 0], sab: 0 },
  { rare: [5], lv: [0.30, 0.50], traits: [0, 0], sab: 0 },
  { rare: [5, 6], lv: [0.40, 0.60], traits: [0, 1], sab: 0 },
  { rare: [6], lv: [0.50, 0.70], traits: [1, 1], sab: 1 },
  { rare: [6], lv: [0.60, 0.80], traits: [1, 2], sab: 2 },
  { rare: [6, 7], lv: [0.70, 0.90], traits: [2, 2], sab: 3 },
  { rare: [7], lv: [0.90, 1.00], traits: [2, 3], sab: 4 },
];
const tierOf = (wins) => Math.min(8, 1 + Math.floor((Number(wins) || 0) / 4));

const BUFF_KEY = /^(buf|debuf)/;
// combat medals released on or before weekDate ('YYYY-MM-DD'); role support = the burst buffs / debuffs or heals
function buildMedalPool(medalRows, burstRows, released, weekDate) {
  const bursts = new Map(burstRows.map((b) => [b.burstId, b]));
  const support = (b) => !!b && (Object.keys(b).some((k) => BUFF_KEY.test(k) && Number(b[k])) || Number(b.heal) > 0);
  return medalRows
    .filter((r) => r.type === 1 && r.burstId > 0 && !r.validPack && r.medalId < 1000000 && released.has(r.medalId) &&
      released.get(r.medalId) <= weekDate)
    .map((r) => ({ medalId: r.medalId, rare: r.rare, attribute: r.attribute, darklight: r.darklight, attack: r.attack,
      maxAttack: r.maxAttack, defense: r.defense, maxDefense: r.maxDefense, maxLv: r.maxLv,
      role: support(bursts.get(r.burstId)) ? 'support' : 'attack' }));
}

// keyblade slot attribute 1/2/3 = Power/Speed/Magic, 4 = any; darklight 1/2 = Upright/Reversed, 3 = any (accord 10000)
function slotFits(m, row, slot) {
  const a = (row.attribute || [])[slot], d = (row.darklight || [])[slot];
  return (a === 4 || a === undefined || a === m.attribute) && (d === 3 || d === undefined || d === m.darklight);
}

// rarities to try: the tier's, then lower ones, then higher ones
function rarityLevels(tier) {
  const own = TIERS[tier - 1].rare;
  const lower = [], higher = [];
  for (let r = Math.min(...own) - 1; r >= 1; r--) lower.push([r]);
  for (let r = Math.max(...own) + 1; r <= 7; r++) higher.push([r]);
  return [own, ...lower, ...higher];
}

// one deck per Keyblade row (validConsist slots, all filled), no medal twice, an attack and a support medal in each deck;
// fitting medals first, a non-fitting one only when none is left for the slot
function buildDecks(rng, pool, keybladeRows, tier) {
  const used = new Set();
  const levels = rarityLevels(tier);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  return keybladeRows.map((row) => {
    const n = Math.max(1, row.validConsist || 1);
    const deck = [];
    for (let slot = 0; slot < n; slot++) {
      const has = (role) => deck.some((m) => m.role === role);
      const need = n > 1 && slot === n - 1 ? (!has('attack') ? 'attack' : !has('support') ? 'support' : null) : null;
      let got = null;
      for (const role of need ? [need, null] : [null]) {
        for (const fit of [true, false]) {
          for (const rares of levels) {
            const c = pool.filter((m) => !used.has(m.medalId) && rares.includes(m.rare) && (!role || m.role === role) &&
              (!fit || slotFits(m, row, slot)));
            if (c.length) { got = pick(c); break; }
          }
          if (got) break;
        }
        if (got) break;
      }
      if (!got) break; // pool exhausted
      used.add(got.medalId);
      deck.push(got);
    }
    return deck;
  });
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

module.exports = { VS_BASE, MEDAL_BASE, NAMES, vsList, mirrorOpponent, mulberry32, TIERS, tierOf, buildMedalPool, slotFits,
  buildDecks };
