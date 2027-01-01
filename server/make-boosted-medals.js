#!/usr/bin/env node
// Righe boosted del master medal (medal-boost.js, docs/notes/medaglie.md#boosted) dalle voci
// banner.enhance.boosted del catalogo (server/game_data/gacha_catalog.json, versione 3). Si applica da
// sola (idempotente) a server/master_data, ed e' chiamata in fondo a make-game-tables.js, che riscrive
// medal.json. Una riga per ogni coppia distinta (medaglia normale, str/def); una coppia chiesta da piu'
// famiglie conta come nuova nella prima che la chiede. Candidate: righe d'attacco
// (type 1) non boosted, tutte le stelle, per famiglia di voce:
// - names: le righe col nome (normalizzato come nel catalogo);
// - slots: i nomi delle riserve a lista dello slot; per gli slot Tier/trait/senza riserva il pool del
//   banner alla stella dello slot (gacha-data.expandPool), col Tier per gli slot «tier»;
// - star: il pool del banner a quella stella;
// - tier (on.tierMin, decisione 8): tutte le righe della stella (o di ogni stella) nel Tier, senza
//   Prime se excludePrime; senza date: l'estrazione (Task 5) sceglie solo fra le medaglie del pool.
// Dopo: alzare la revisione del master (KHUX_REVISION).
//
//   node server/make-boosted-medals.js [cartella master] [catalogo]
'use strict';

const fs = require('fs');
const path = require('path');
const mb = require('./medal-boost');

const familyOf = (on) => (on.tierMin !== undefined ? 'tier' : on.names ? 'names' : on.slots ? 'slots' : 'star');

// The donated WW master (ReLux Team, mid-2021 medal table; private, KHUX_DONOR_MEDAL, user 02-12 «as in the original»): its boosted
// copies are the rows id = normal + 100000 with the same name and rarity and more STR (as origBoostedBase). Indexed by
// «name|rare|str:def» (the bonus over the normal): their Cost/minCost, and the boosted copy their Evolve leads to (a boosted 6★
// evolves into the boosted 7★, 123186 -> 123187 Classic Donald). Without the file: the rule of medal-boost.boostedRow, normal Evolve.
const DONOR_MEDAL = process.env.KHUX_DONOR_MEDAL
  || path.join('D:', path.sep, 'Progetto_Restauro_KH_UX', 'Reddit Donators', 'ReLux Team', 'KHUX_pacchetto_18_11_2026', 'pkg', 'server_master', 'medal.json');
// I-580: rows are compared by their MAXIMUM stats: in a full master run the LV 1 ones of our 7★ rows come later (medal-level.js), so a
// comparison by attack / defense found the copies only when this step ran again on a finished master
const top = (r, str = 0, def = 0) => `${(r.maxAttack ?? r.attack) + str}:${(r.maxDefense ?? r.defense) + def}`;
function donorIndex(file) {
  let rows;
  try { rows = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
  const byId = new Map(rows.map((r) => [r.medalId, r]));
  // I-571: where a family has a +2000 copy too, that one is id + 100000 and the +1000 one id + 200000 (KH II Naminé 143336 / 243336)
  const baseOf = (r) => [100000, 200000].map((k) => r && byId.get(r.medalId - k))
    .find((n) => n && n.name === r.name && n.rare === r.rare && mb.VARIANTS[`${r.attack - n.attack}:${r.defense - n.defense}`]) || null;
  const keyOf = (r, n) => `${mb.norm(r.name)}|${r.rare}|${r.attack - n.attack}:${r.defense - n.defense}`;
  // the exact stats first: two ranks of one Medal can share the name (I-571, «SN++ - KH III Terra» Tier 10 and 11)
  const exact = new Map();
  const find = (name, rare, bonus, max) => exact.get(`${mb.norm(name)}|${rare}|${bonus}|${max}`) || out.get(`${mb.norm(name)}|${rare}|${bonus}`);
  const out = Object.assign(new Map(), { byId, baseOf, find });
  for (const r of rows) {
    const n = baseOf(r);
    if (!n) continue;
    const full = `${keyOf(r, n)}|${top(r)}`;
    if (exact.has(full)) continue; // a repeated copy: the first row
    const t = r.validEvolve ? byId.get(r.evolveId) : null, tn = baseOf(t);
    exact.set(full, { cost: r.cost, minCost: r.minCost,
      evolve: tn ? { name: t.name, rare: t.rare, str: t.attack - tn.attack, def: t.defense - tn.defense } : null });
    if (!out.has(keyOf(r, n))) out.set(keyOf(r, n), exact.get(full)); // our stats differ from the donor's: by name only
  }
  return out;
}

// raidConfigFile: the raid_config.json with boards.boostedMedals (default server/raid_config.json; tests pass their own)
// donorFile: the donated WW medal table (default DONOR_MEDAL; tests pass their own)
function patch(masterDir, catalogFile, raidConfigFile = path.join(__dirname, 'raid_config.json'), donorFile = DONOR_MEDAL) {
  const medalFile = path.join(masterDir, 'medal.json');
  const medals = JSON.parse(fs.readFileSync(medalFile, 'utf8'));
  const catalog = require('./medal-renumber').mapCatalog(JSON.parse(fs.readFileSync(catalogFile, 'utf8'))); // I-225 ids
  // rare originali SE (id 1xxxxx, medal-boost.origBoostedBase): groupId = la normale, come nel client 1.1.3
  const allById = new Map(medals.map((r) => [r.medalId, r]));
  let regrouped = 0;
  for (const r of medals) {
    const base = mb.origBoostedBase(r, allById);
    if (!base) continue;
    // I-567: and the boosted displayId, as in the donated WW table (the 1.1.3 rows have the one of the normal Medal: no BOOSTED band)
    const displayId = mb.boostedDisplay(allById.get(base));
    if (r.groupId !== base || r.displayId !== displayId) { r.groupId = base; r.displayId = displayId; regrouped++; }
  }
  const normals =medals.filter((r) => r.type === 1 && !mb.isBoosted(r) && r.medalId < 1000000);
  const byId = new Map(normals.map((r) => [r.medalId, r]));
  const byName = new Map();
  for (const r of normals) {
    const n = mb.norm(r.name);
    if (!byName.has(n)) byName.set(n, []);
    byName.get(n).push(r);
  }
  const have = mb.boostedIndex(medals);
  const released = new Map(); // medalId -> data d'uscita del catalogo
  for (const v of Object.values(catalog.medals || {})) for (const [id, , d] of v.ids || []) if (d && !released.has(id)) released.set(id, d);
  const seen = new Set(), missingNames = new Set(), missingIds = new Set();
  const families = {}, variants = {};
  const added = [];
  let kept = 0;
  const want = (fam, row, str, def) => {
    const key = `${row.medalId}:${str}:${def}`;
    const f = (families[fam] ||= { pairs: 0, added: 0, keys: new Set() });
    if (!f.keys.has(key)) { f.keys.add(key); f.pairs++; }
    if (seen.has(key)) return;
    seen.add(key);
    if (have.has(key)) { kept++; return; }
    added.push(mb.boostedRow(row, str, def));
    f.added++;
    variants[`${str}:${def}`] = (variants[`${str}:${def}`] || 0) + 1;
  };
  for (const banner of catalog.banners || []) {
    for (const entry of banner.enhance?.boosted || []) {
      const on = entry.on || {}, fam = familyOf(on);
      if (fam === 'tier') {
        for (const r of normals) if (mb.tierMatch(on, r)) want(fam, r, entry.str, entry.def);
        continue;
      }
      // famiglia slots: solo la stella delle riserve con stella (B0046/B0047: le Organizzazione XIII 6★, non 5★/7★
      // inventate, 19-10)
      const stars = new Set(fam === 'slots' ? (on.slots || []).map((k) => mb.slotOf(banner, k)?.star).filter(Boolean) : []);
      // solo le varianti gia' uscite all'inizio del banner (date del catalogo): niente 7★ boosted per i banner del
      // 2016-17 (2c/G5, 19-10); un id fuori dal catalogo resta candidato
      const out = (r) => banner.start && released.has(r.medalId) && released.get(r.medalId) > banner.start;
      for (const n of mb.resolveNames(entry, banner)) {
        const rows = byName.get(mb.norm(n));
        if (!rows) { missingNames.add(n); continue; }
        for (const r of rows) if ((!stars.size || stars.has(r.rare)) && !out(r)) want(fam, r, entry.str, entry.def);
      }
      for (const id of mb.resolveIds(entry, banner, catalog, byId)) {
        const r = byId.get(id);
        if (r) want(fam, r, entry.str, entry.def); else missingIds.add(id);
      }
    }
  }
  // Raid Board boosted medals (raid_config.json boards.boostedMedals: notices 33888 / 34680): a boosted copy with a bonus no banner
  // uses (+1,000 STR only), so its row is made here, before make-raid.js matches the board cells
  const cfgFile = raidConfigFile;
  if (cfgFile && fs.existsSync(cfgFile)) {
    for (const e of (JSON.parse(fs.readFileSync(cfgFile, 'utf8')).boards || {}).boostedMedals || []) {
      const rows = (byName.get(mb.norm(e.name)) || []).filter((r) => r.rare === e.rare);
      if (!rows.length) missingNames.add(e.name);
      for (const r of rows) want('raid', r, e.str, e.def);
    }
  }
  // donor overlay (user 02-12): every generated copy (id >= 1,000,000) takes the donor row's Cost, and where the donor copy evolves
  // into a boosted copy ours evolves into the same copy of our next normal (made here when missing, then looked at in turn)
  const donor = donorIndex(donorFile);
  if (!donor) console.warn(`boosted: ${donorFile} not readable: Cost by rule, boosted copies evolve into normal rows`);
  const dz = { cost: 0, evolve: 0, made: 0 };
  let changed = false;
  if (donor) {
    const rowById = new Map(medals.concat(added).map((r) => [r.medalId, r]));
    // only the copies made here (id = variant digit x 10^6 + normal id): never a cut-in alias (make-cutin-alias.js, also groupId)
    const own = (r) => { const n = rowById.get(r.groupId); const v = n && mb.VARIANTS[`${r.attack - n.attack}:${r.defense - n.defense}`]; return v && r.medalId === v * 1000000 + n.medalId; };
    // I-568 / I-569: the original rare copies (id 1xxxxx) take the donor Cost too, from the row of the same id and stats (the donor
    // name may differ: «Illustrated Aqua A»). I-570: and where that row evolves into a boosted copy of our same next Medal, ours
    // evolves into that boosted copy, made here when missing (the ten of Organization XIII); the loop below gives it its Cost
    for (const r of medals) {
      const d = mb.origBoostedBase(r, allById) && donor.byId.get(r.medalId);
      if (!d || d.rare !== r.rare || d.attack !== r.attack || d.defense !== r.defense) continue;
      if (r.cost !== d.cost || r.minCost !== d.minCost) { r.cost = d.cost; r.minCost = d.minCost; dz.cost++; changed = true; }
      // our next Medal: the Evolve of the normal copy (the one of the rare copy may already be the boosted id)
      const nx = rowById.get(rowById.get(r.groupId)?.evolveId), t = d.validEvolve ? donor.byId.get(d.evolveId) : null, tn = donor.baseOf(t);
      if (!nx || !tn || tn.rare !== nx.rare || top(tn) !== top(nx)) continue;
      const str = t.attack - tn.attack, def = t.defense - tn.defense;
      if (!mb.VARIANTS[`${str}:${def}`]) continue;
      const tid = mb.boostedId(nx.medalId, str, def);
      if (!rowById.has(tid)) { const row = mb.boostedRow(nx, str, def, t); added.push(row); rowById.set(tid, row); dz.made++; }
      if (r.evolveId !== tid) { r.evolveId = tid; dz.evolve++; changed = true; }
    }
    const queue = medals.concat(added).filter((r) => r.medalId >= 1000000 && r.groupId && own(r));
    while (queue.length) {
      const b = queue.shift(), n = rowById.get(b.groupId);
      if (!n) continue;
      const d = donor.find(b.name, b.rare, `${b.attack - n.attack}:${b.defense - n.defense}`, top(b));
      if (!d) continue;
      if (b.cost !== d.cost || b.minCost !== d.minCost) { b.cost = d.cost; b.minCost = d.minCost; dz.cost++; changed = true; }
      const nx = d.evolve && n.validEvolve ? rowById.get(n.evolveId) : null;
      if (!nx || nx.name !== d.evolve.name || nx.rare !== d.evolve.rare || !mb.VARIANTS[`${d.evolve.str}:${d.evolve.def}`]) continue;
      const tid = mb.boostedId(nx.medalId, d.evolve.str, d.evolve.def);
      if (!rowById.has(tid)) {
        const td = donor.find(nx.name, nx.rare, `${d.evolve.str}:${d.evolve.def}`, top(nx, d.evolve.str, d.evolve.def));
        const t = mb.boostedRow(nx, d.evolve.str, d.evolve.def, td);
        added.push(t); rowById.set(tid, t); queue.push(t); dz.made++;
      }
      if (b.evolveId !== tid || !b.validEvolve) { b.evolveId = tid; b.validEvolve = 1; dz.evolve++; changed = true; }
    }
  }
  if (added.length || regrouped || changed) {
    added.sort((a, b) => a.medalId - b.medalId);
    fs.writeFileSync(medalFile, JSON.stringify(medals.concat(added)));
  }
  for (const f of Object.values(families)) delete f.keys;
  const res = { added: added.length, kept, regrouped, missing: missingNames.size, missingIds: missingIds.size, families, variants, donor: dz };
  console.log(`boosted: +${res.added} righe (${kept} gia' presenti, ${regrouped} rare originali con groupId), per variante ${JSON.stringify(variants)}, per famiglia (nuove/coppie) ` +
    Object.entries(families).map(([k, v]) => `${k} +${v.added}/${v.pairs}`).join(', ') +
    `; nomi assenti da medal.json ${missingNames.size}${missingNames.size ? ` (${[...missingNames].slice(0, 8).join('; ')}${missingNames.size > 8 ? '; ...' : ''})` : ''}` +
    `; id del pool assenti ${missingIds.size}; donor WW rows: Cost of ${dz.cost} copies, ${dz.evolve} copies evolve into a boosted copy (${dz.made} made)`);
  return res;
}

if (require.main === module) {
  const dir = process.argv[2] || process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
  const cat = process.argv[3] || path.join(__dirname, 'game_data', 'gacha_catalog.json');
  patch(dir, cat);
}

module.exports = { patch };
