// Medal levels (I-476): STR/DEF at a level, the original LV 1 values and max levels, the save migration.
// make-game-tables.js built the rows missing from our first table with the maximum STR/DEF in both columns and LV 100 for 7★, so
// those Medals showed the same stats at LV 1 and at the maximum (player report 23-12). The mid-2021 WW table (private, not in the
// repository: KHUX_DONOR_MEDAL) has the real rows: 7★ = LV 120 with their own EXP curve (expType 4).
//   node server/medal-level.js [master folder]   (idempotent; also called by make-game-tables.js)
'use strict';
const fs = require('fs');
const path = require('path');

const DONOR_MEDAL = process.env.KHUX_DONOR_MEDAL
  || path.join('D:', path.sep, 'Progetto_Restauro_KH_UX', 'Reddit Donators', 'ReLux Team', 'KHUX_pacchetto_18_11_2026', 'pkg', 'server_master', 'medal.json');
// medalMisc 101..105 = exponent x 10000 of growthType 1..5
const GROWTH = { 1: 6000, 2: 10000, 3: 18000, 4: 10000, 5: 10000 };

// the client's formula (float32): min + (max - min) * ((lv - 1) / (maxLv - 1)) ^ exponent, truncated
function statsAt(row, level) {
  const f = Math.fround;
  const lv = Math.max(1, Math.min(row.maxLv || 1, level || 1));
  if (lv === 1) return { attack: row.attack || 0, defense: row.defense || 0 };
  const g = f(Math.pow(f((lv - 1) / (row.maxLv - 1)), f((GROWTH[row.growthType] || GROWTH[1]) / 10000)));
  const at = (min, max) => Math.trunc(f(f(min) + f(f(max - min) * g)));
  return { attack: at(row.attack, row.maxAttack), defense: at(row.defense, row.maxDefense) };
}

const flat = (r) => r.type === 1 && r.maxLv > 1 && (r.attack === r.maxAttack || r.defense === r.maxDefense);
const norm = (s) => String(s || '').toLowerCase().replace(/supernova/g, 'sn').replace(/[^a-z0-9+]/g, '');

function patch(masterDir, donorFile = DONOR_MEDAL) {
  const file = path.join(masterDir, 'medal.json');
  const medals = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = { exact: 0, copies: 0, near: [], left: [] };
  const todo = medals.filter(flat);
  if (!todo.length) { console.log('medal-level: nothing to do'); return out; }
  let donor;
  try { donor = JSON.parse(fs.readFileSync(donorFile, 'utf8')).filter((r) => r.type === 1 && r.maxLv > 1 && !flat(r)); }
  catch { console.warn(`medal-level: ${donorFile} not readable: LV 1 stats and max levels NOT updated`); return out; }
  const byId = new Map(medals.map((r) => [r.medalId, r]));
  const index = new Map();
  for (const d of donor) { const k = `${d.rare}|${d.sortId}`; if (!index.has(k)) index.set(k, []); index.get(k).push(d); }
  const nearest = (list, r) => list.reduce((a, d) => {
    const n = Math.abs(d.maxAttack - r.maxAttack) + Math.abs(d.maxDefense - r.maxDefense);
    return !a || n < a.n ? { n, d } : a;
  }, null)?.d;
  // the growth (max - min) of the original row; our maximum stays as it is
  const take = (r, d) => Object.assign(r, { attack: r.maxAttack - (d.maxAttack - d.attack), defense: r.maxDefense - (d.maxDefense - d.defense),
    maxLv: d.maxLv, expType: d.expType, growthType: d.growthType });
  const copyOf = (r) => { const n = byId.get(r.groupId); return n && n !== r && n.rare === r.rare && n.name === r.name ? n : null; };
  for (const r of todo.filter((x) => !copyOf(x)).concat(todo.filter(copyOf))) {
    const n = copyOf(r);
    if (n && !flat(n)) { take(r, n); out.copies++; continue; } // the boosted copy: same growth as its normal Medal
    const same = index.get(`${r.rare}|${r.sortId}`) || [];
    const exact = same.find((d) => d.maxAttack === r.maxAttack && d.maxDefense === r.maxDefense);
    if (exact) { take(r, exact); out.exact++; continue; }
    // our maximum differs a little from the original row: the same Medal's growth, else that of the closest Medal of the rarity
    const d = nearest(same.filter((x) => norm(x.name) === norm(r.name)), r) || nearest(donor.filter((x) => x.rare === r.rare), r);
    if (!d) { out.left.push(r.medalId); continue; }
    take(r, d);
    out.near.push(`${r.medalId} ${r.name} ${r.rare}★ ${r.maxAttack}/${r.maxDefense} (original ${d.name} ${d.maxAttack}/${d.maxDefense})`);
  }
  fs.writeFileSync(file, JSON.stringify(medals));
  console.log(`medal-level: ${out.exact} rows from the original table, ${out.copies} boosted copies, ${out.near.length} from the closest row, ${out.left.length} left`);
  return out;
}

// Saves made before: a Medal at the old maximum (7★ LV 100) goes to the new one, so nobody loses the maximum they had; the others
// keep their level. EXP becomes the threshold of the level on the new curve. expTo(row, lv) = EXP to pass that level.
// extra = Medals outside player.medals (the starting deck). -> Medals changed
function migrateSave(player, rowById, expTo, extra = []) {
  if (player.medalLevelVersion >= 1) return 0;
  const OLD_MAX = 100;
  const own = new Map([...extra, ...(player.medals || [])].map((m) => [String(m.userMedalId), m.medalId]));
  let n = 0;
  const fix = (o, medalId) => {
    const row = rowById.get(medalId);
    if (!row || row.type !== 1 || row.maxLv <= OLD_MAX || !(o.level > 1)) return;
    o.level = o.level >= OLD_MAX ? row.maxLv : o.level;
    o.exp = expTo(row, o.level - 1);
    n++;
  };
  for (const m of player.medals || []) fix(m, m.medalId);
  for (const [id, st] of Object.entries(player.medalState || {})) if (!st.removed) fix(st, st.medalId || own.get(id));
  player.medalLevelVersion = 1;
  return n;
}

if (require.main === module) {
  const out = patch(path.resolve(process.argv[2] || path.join(__dirname, 'master_data')));
  for (const l of out.near) console.log('  near:', l);
}
module.exports = { statsAt, patch, migrateSave };
