// PvP opponents (Part 3 Task 2; plan docs/superpowers/plans/2026-11-30-pvp-part3.md, spec docs/superpowers/specs/2026-11-30-pvp-design.md
// «Opponents»). Pure: the caller passes a snapshot of the player (server.js pvp() dep playerSnapshot):
//   {element, kbIds, setups {userKeybladeId: userMedalId[]}, userKeyblades [row], userMedals [element], userSkills [element],
//    power {userMedalId: {attack, defense}}, userAvatar, pet, pets {userKeybladeId: userMedalId in the Spirit's slot, 0 = empty}}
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

// synthetic ids MEDAL_BASE + n for medals, skills and traits. copyMedal re-points a medal element (and its skills / traits),
// pushed onto medalsOut / skillsOut, and returns its new id; copyPet re-points the pet (snapshot.pet = the /pet/profile
// object): its Gear medals under their own ids, their skills in pet.userSkills (the client resolves the opponent's pet skills
// there, bench 01-12), the subslot list re-pointed (Part 3 final review I3)
function copier(snapshot) {
  const skillsById = new Map((snapshot.userSkills || []).map((s) => [s.userSkillId, s]));
  let n = 0;
  const next = () => MEDAL_BASE + ++n;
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
  function copyPet(p) {
    const petMedals = [], petSkills = [], map = new Map();
    for (const m of p.userMedals || []) map.set(m.userMedalId, copyMedal(m, petMedals, petSkills));
    const sub = p.petSubslot || {};
    return { ...p, userMedals: petMedals, userSkills: petSkills,
      petSubslot: { ...sub, subslotUserMedalIds: (sub.subslotUserMedalIds || []).map((id) => map.get(id)).filter(Boolean) } };
  }
  return { next, copyMedal, copyPet };
}

function mirrorOpponent(snapshot, opponent) {
  const medalsById = new Map(snapshot.userMedals.map((m) => [m.userMedalId, m]));
  const kbIds = snapshot.kbIds.slice();
  // filled medals of each setup, in order (zeros moved to the tail: the battle never meets an empty slot in the middle)
  const filled = (kb) => (snapshot.setups[kb] || []).map(Number).filter((id) => id > 0 && medalsById.has(id));
  const firstFull = kbIds.map(filled).find((l) => l.length) || [];
  const { copyMedal, copyPet } = copier(snapshot);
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
  // I-544: the Medal of the Spirit's slot, outside deckMedals and the AVERAGE as in the player's own setup; copied after the decks,
  // whose ids stay the same
  if (snapshot.pet) {
    for (const d of userDecks) {
      const m = medalsById.get(Number((snapshot.pets || {})[d.userKeybladeId]) || 0);
      if (m) d.petBaseSlotMedal = copyMedal(m, userMedals, userSkills);
    }
  }
  const avg = (k) => Math.round(totals.reduce((a, t) => a + t[k], 0) / Math.max(1, totals.length));
  const out = {
    element: { ...snapshot.element, supportUserId: opponent.vsUserId, userName: opponent.name, partyId: 0, isParty: 0 },
    keybladeIds: kbIds, userKeyblades, userDecks, userMedals, userSkills,
    userAvatar: snapshot.userAvatar, attackAverage: avg('attack'), defenceAverage: avg('defense'),
  };
  if (snapshot.pet) out.pet = copyPet(snapshot.pet);
  return out;
}

// ---- look (Part 4 Task 3) ----
// parts: gender -> partsType -> avatarParts rows (2 body, 3 hair, 4 face, 5 skin, 6 hair colour, 7 accessories); bodies and
// accessories are Avatar Board rewards only (the server builds the lists). A body with validSetCloth brings its setCloth
// accessories; then at most one more accessory, on a free position.
const MAX_ACCESSORIES = 5;
function pickLook(rng, parts) {
  const pick = (list) => (list && list.length ? list[Math.floor(rng() * list.length)] : null);
  const genders = [1, 2].filter((g) => parts[g] && (parts[g][2] || []).length);
  const gender = pick(genders);
  const p = parts[gender];
  const id = (type) => (pick(p[type]) || { avatarPartsId: 0 }).avatarPartsId;
  const body = pick(p[2]);
  const accessories = body.validSetCloth ? (body.setCloth || []).slice() : [];
  const acc = p[7] || [];
  const posOf = (aid) => (acc.find((r) => r.avatarPartsId === aid) || {}).position;
  const taken = new Set(accessories.map(posOf));
  // at most MAX_ACCESSORIES (5): an opponent with 6 (a 5-piece set body such as Pirate + the extra one) makes the 4.3.1 client reject
  // /ranking/pvpParade with «200 ERROR :199» (phone 07-12, reproduced on the companion 08-12-2026; 5 shows, 6 fails)
  if (rng() < 0.5 && accessories.length < MAX_ACCESSORIES) {
    const extra = pick(acc.filter((r) => !taken.has(r.position) && !accessories.includes(r.avatarPartsId)));
    if (extra) accessories.push(extra.avatarPartsId);
  }
  return { gender, hairPartsId: id(3), hairColorPartsId: id(6), facePartsId: id(4), bodyPartsId: body.avatarPartsId,
    skinPartsId: id(5), accessoriesPartsIds: accessories.slice(0, MAX_ACCESSORIES) };
}

// the Spirit's outfit (the /pet/coordinate element): one series (petPartsId 3TTNNN, NNN = species + colour) for ears 3, head 4,
// legs 6, body 8 and tail 9, then up to two accessories (4TTNNN) of different types; parts with combinationFlag 1 left out
const PET_BODY = { earPartsId: 3, facePartsId: 4, legPartsId: 6, bodyPartsId: 8, tailPartsId: 9 };
const PET_ACC = { accessoryMask: 1, accessoryHat: 2, accessoryNecklace: 5, accessoryBackpack: 7, accessorySpecial: 10, accessoryMouth: 11 };
function pickPetLook(rng, petParts, base = {}) {
  const ok = petParts.filter((r) => !r.combinationFlag);
  const byType = (t) => ok.filter((r) => r.partsType === t);
  const types = Object.values(PET_BODY);
  const seriesOf = (r) => r.petPartsId % 1000;
  const full = [...new Set(byType(3).map(seriesOf))].filter((s) => types.every((t) => byType(t).some((r) => seriesOf(r) === s && r.petPartsId < 400000)));
  if (!full.length) return base;
  const series = full[Math.floor(rng() * full.length)];
  const out = { ...base };
  for (const [k, t] of Object.entries(PET_BODY)) out[k] = byType(t).find((r) => seriesOf(r) === series && r.petPartsId < 400000).petPartsId;
  for (const k of Object.keys(PET_ACC)) out[k] = 0;
  const accTypes = Object.entries(PET_ACC).filter(([, t]) => byType(t).length);
  const n = Math.min(accTypes.length, Math.floor(rng() * 3));
  for (let i = 0; i < n; i++) {
    const [k, t] = accTypes.splice(Math.floor(rng() * accTypes.length), 1)[0];
    const list = byType(t);
    out[k] = list[Math.floor(rng() * list.length)].petPartsId;
  }
  return out;
}

// ---- generate (Part 4 Task 2) ----
const KB_BASE = 7000000;
// where the power band puts a moved card of the list: easier, even, harder (bench 01-12: the three cards looked alike)
const SLOT_POWER = [0.8, 0.95, 1.1];
const { statsAt } = require('./medal-level'); // the client's growth (I-476)
const atkAt = (m, lv) => statsAt(m, lv).attack, defAt = (m, lv) => statsAt(m, lv).defense;
// decks: [[{m: poolMedal, level}]] -> per-Keyblade totals and their averages (the card's AVERAGE)
function powerOf(decks) {
  const totals = decks.map((d) => d.reduce((a, x) => ({ attack: a.attack + atkAt(x.m, x.level), defense: a.defense + defAt(x.m, x.level) }),
    { attack: 0, defense: 0 }));
  const avg = (k) => Math.round(totals.reduce((a, t) => a + t[k], 0) / Math.max(1, totals.length));
  return { attack: avg('attack'), defense: avg('defense'), totals };
}
const rowForTier = (rows, tier) => rows[Math.round((tier - 1) / 7 * (rows.length - 1))];

// decks at a tier (own rng per tier: the same seed and tier always give the same build) with levels in the tier's range
function buildAtTier(seed, ctx, tier) {
  const rng = mulberry32((Number(seed) || 0) * 31 + tier * 7919);
  const rows = ctx.keybladeRows.map((series) => rowForTier(series, tier));
  const [lo, hi] = TIERS[tier - 1].lv;
  const decks = buildDecks(rng, ctx.pool, rows, tier).map((d) => d.map((m) => ({ m,
    level: Math.max(1, Math.min(m.maxLv, Math.round((lo + rng() * (hi - lo)) * m.maxLv))) })));
  return { rng, rows, decks };
}

// move every medal's attack by the factor f through its level (1..maxLv)
function scaleLevels(decks, f) {
  for (const d of decks) for (const x of d) {
    const m = x.m;
    if (m.maxAttack === m.attack || m.maxLv <= 1) continue;
    const want = atkAt(m, x.level) * f;
    x.level = Math.max(1, Math.min(m.maxLv, Math.round(1 + (m.maxLv - 1) * Math.max(0, (want - m.attack) / (m.maxAttack - m.attack)) ** (1 / 0.6))));
  }
}

// a generated player: the week's Keyblades at the tier's level, a sensible build, power inside 70 %..120 % of the player's
// (ctx.playerPower; 0 = no clamp, tier 1). Same output shape as mirrorOpponent.
function generate(snapshot, opponent, ctx) {
  const out = generateFrom(snapshot, opponent, ctx);
  // user 01-12: the week's medals first; when they cannot reach the band (setups with medals released after the week), the
  // medals released up to the story date (ctx.poolLate)
  const P = Number(ctx.playerPower) || 0;
  if (P > 0 && out.attackAverage < 0.7 * P && (ctx.poolLate || []).length) return generateFrom(snapshot, opponent, { ...ctx, pool: ctx.poolLate });
  return out;
}

function generateFrom(snapshot, opponent, ctx) {
  const P = Number(ctx.playerPower) || 0;
  let tier = P > 0 ? Math.min(8, Math.max(1, opponent.tier || 1)) : 1;
  const lo = 0.7 * P, hi = 1.2 * P;
  let b = buildAtTier(opponent.seed, ctx, tier);
  // a card outside the band is moved to a target inside it: a list card (opponent.slot 0 / 1 / 2 = easier / even / harder) to
  // 80 / 95 / 110 % of the player's power (bench 01-12: the three cards looked alike), otherwise a point that rises with the
  // requested tier. Levels first, then a tier step toward the target, until the power is within 5 % of it.
  let target = null;
  for (let round = 0; P > 0 && round < 12; round++) {
    let pw = powerOf(b.decks).attack;
    if (target === null) {
      if (pw >= lo && pw <= hi) break;
      const rt = Math.min(8, Math.max(1, opponent.tier || 1));
      target = SLOT_POWER[opponent.slot] !== undefined ? SLOT_POWER[opponent.slot] * P
        : pw > hi ? hi * (0.97 - 0.04 * (8 - rt)) : lo * (1.03 + 0.04 * (rt - 1));
    }
    scaleLevels(b.decks, target / Math.max(1, pw));
    pw = powerOf(b.decks).attack;
    if (Math.abs(pw - target) <= 0.05 * target) break;
    const step = pw < target ? 1 : -1;
    if (tier + step < 1 || tier + step > 8) break;
    tier += step;
    b = buildAtTier(opponent.seed, ctx, tier);
  }
  if (target !== null) scaleLevels(b.decks, target / Math.max(1, powerOf(b.decks).attack)); // a rebuild at the round limit
  const { rng, rows, decks } = b;
  const t = TIERS[tier - 1];
  const { next, copyPet } = copier(snapshot);
  const userMedals = [], userDecks = [], userKeyblades = [];
  const traitPool = (ctx.traits || []).map((x) => (typeof x === 'number' ? { shuffleSkillId: x, type: 1 } : x));
  const { totals } = powerOf(decks);
  // a Medal of the opponent's box: Traits and SA Bonus of the tier
  const addMedal = (m, level, rnd) => {
    const id = next();
    const nTraits = Math.min(traitPool.length, t.traits[0] + Math.floor(rnd() * (t.traits[1] - t.traits[0] + 1)));
    const left = traitPool.slice(), traits = [];
    for (let k = 0; k < nTraits; k++) {
      const tr = left.splice(Math.floor(rnd() * left.length), 1)[0];
      traits.push({ userShuffleSkillId: next(), shuffleSkillId: tr.shuffleSkillId, type: tr.type, getDatetime: ctx.now, userMedalId: id });
    }
    userMedals.push({ userMedalId: id, medalId: m.medalId, number: 1, level, exp: 0, attackUpperNumber: 0, defenseUpperNumber: 0,
      burstUpperNumber: t.sab, lock: 0, upperCost: 0, guiltFactor: 0, userSkills: [], userShuffleSkills: traits, getDatetime: ctx.now });
    return id;
  };
  decks.forEach((deck, i) => {
    const kbId = KB_BASE + i + 1;
    const deckMedals = deck.map(({ m, level }) => addMedal(m, level, rng));
    userDecks.push({ userDeckId: pvpDeckId(kbId), userKeybladeId: kbId, deckMedals, petBaseSlotMedal: 0 });
    userKeyblades.push(ctx.keybladeElement(rows[i], kbId, pvpDeckId(kbId), deckMedals.slice(), totals[i].attack, totals[i].defense));
  });
  // I-544 (player report 29-12: the opponent's SPIRIT turn had no Medal): one more Medal per Keyblade for the Spirit's slot, of the
  // tier's rarity, not used in the decks, at the deck's mean level. Its own rng, after the decks: the cards (Medals, AVERAGE, look)
  // stay the same; the slot is outside the AVERAGE as for the player
  if (snapshot.pet) {
    const petRng = mulberry32((Number(opponent.seed) || 0) * 17 + tier * 104729);
    const used = new Set(decks.flat().map((x) => x.m.medalId));
    decks.forEach((deck, i) => {
      const c = rarityLevels(tier).map((rares) => ctx.pool.filter((m) => rares.includes(m.rare) && !used.has(m.medalId))).find((l) => l.length);
      if (!c || !deck.length) return;
      const m = c[Math.floor(petRng() * c.length)];
      used.add(m.medalId);
      const part = deck.reduce((a, x) => a + x.level / x.m.maxLv, 0) / deck.length;
      userDecks[i].petBaseSlotMedal = addMedal(m, Math.max(1, Math.min(m.maxLv, Math.round(part * m.maxLv))), petRng);
    });
  }
  const pw = powerOf(decks);
  const first = userMedals.find((m) => m.userMedalId === (userDecks[0] || {}).deckMedals?.[0]) || userMedals[0];
  // the look has its own rng (seeded only by the opponent): a tier change in the power clamp never changes the outfit
  const lookRng = mulberry32((Number(opponent.seed) || 0) * 13 + 5);
  const userAvatar = ctx.parts ? { ...snapshot.userAvatar, ...pickLook(lookRng, ctx.parts) } : snapshot.userAvatar;
  const out = {
    element: { ...snapshot.element, supportUserId: opponent.vsUserId, userName: opponent.name, partyId: 0, isParty: 0,
      level: Math.round(30 + (tier - 1) / 7 * 270), unionId: 1 + Math.floor(rng() * 5), userAvatar,
      keybladeId: rows[0] ? rows[0].keybladeId : snapshot.element.keybladeId, userMedal: first, userSkills: [] },
    keybladeIds: userKeyblades.map((k) => k.userKeybladeId), userKeyblades, userDecks, userMedals, userSkills: [],
    userAvatar, attackAverage: pw.attack, defenceAverage: pw.defense,
  };
  if (snapshot.pet) {
    out.pet = copyPet(snapshot.pet);
    // a random outfit from the served Spirit parts (user 01-12: every opponent showed the pink default)
    if ((ctx.petParts || []).length) out.pet.userPetCoordinate = pickPetLook(lookRng, ctx.petParts, snapshot.pet.userPetCoordinate || {});
  }
  return out;
}

module.exports = { VS_BASE, MEDAL_BASE, NAMES, vsList, mirrorOpponent, mulberry32, TIERS, tierOf, buildMedalPool, slotFits,
  buildDecks, KB_BASE, generate, powerOf, pickLook, pickPetLook };
