// Prova delle righe boosted del master medal (medal-boost.js, make-boosted-medals.js):
//   node server/test-medal-boost.js
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const mb = require('./medal-boost');
const { patch } = require('./make-boosted-medals');
const errors = [];
const check = (ok, msg) => { if (!ok) errors.push(msg); };

// riga normale (SN++ - Master Eraqus, video LFJ5: Cost 46 -> 36 sulla boosted)
const N = { medalId: 301993, name: 'SN++ - Master Eraqus', displayId: 300, attack: 44011, maxAttack: 44011, defense: 16591, maxDefense: 16591,
  cost: 46, minCost: 26, groupId: 0, validPack: 0, evolveId: 0, imageId: 301993, sortId: 1861 };
const r = mb.boostedRow(N, 1000, 1000);
check(r.medalId === 2301993 && r.displayId === 301 && r.groupId === 301993, 'id, badge, gruppo');
check(r.attack === 45011 && r.maxAttack === 45011 && r.defense === 17591 && r.maxDefense === 17591 && r.cost === 36 && r.minCost === 16, 'statistiche (video: Cost 36)');
check(r.imageId === N.imageId && r.name === N.name && r.validPack === 0 && r.evolveId === N.evolveId, 'stesse immagini, cella propria, stesso Evolve');
check(mb.boostedRow({ ...N, displayId: 31013 }, 1000, 0).displayId === 1 && mb.boostedRow({ ...N, displayId: 31013 }, 1000, 0).defense === 16591, 'senza badge, solo STR');
check(mb.boostedRow({ ...N, displayId: 1300 }, 1000, 1000).displayId === 1301, 'variante R');
check(mb.boostedIndex([N, r]).get('301993:1000:1000') === 2301993, 'indice');

// varianti e altri campi
check(mb.boostedId(301993, 1000, 0) === 1301993 && mb.boostedId(301993, 2000, 2000) === 3301993, 'id delle varianti');
// Cost (user 02-12, «as in the original»): the donated WW master keeps the normal Cost on a plain boosted copy and cuts 10 on
// the Supernova forms (310 of 318 rows); the donor row itself wins where it exists (make-boosted-medals.js)
{
  const plain = mb.boostedRow({ ...N, name: 'Classic Donald', displayId: 0 }, 1000, 0);
  check(plain.cost === 46 && plain.minCost === 26, `plain boosted copy keeps the normal Cost (${plain.cost}/${plain.minCost})`);
  check(mb.boostedRow(N, 1000, 0, { cost: 46, minCost: 26 }).cost === 46, 'donor Cost wins over the Supernova cut');
}
check(mb.boostedRow({ ...N, cost: 5, minCost: 3 }, 1000, 1000).cost === 0 && mb.boostedRow({ ...N, cost: 5, minCost: 3 }, 1000, 1000).minCost === 0, 'costo minimo 0');
check(mb.boostedRow({ ...N, validPack: 1 }, 1000, 1000).validPack === 0, 'validPack 0 anche se la normale e\' impilabile');
const arr = { ...N, evolveNeedId: [1, 2, 0, 0, 0] };
const ra = mb.boostedRow(arr, 1000, 1000);
ra.evolveNeedId[0] = 9;
check(arr.evolveNeedId[0] === 1, 'copia profonda (gli array della normale restano)');
check(mb.isBoosted(r) && !mb.isBoosted(N), 'isBoosted');
let threw = false;
try { mb.boostedId(301993, 500, 500); } catch { threw = true; }
check(threw, 'variante sconosciuta = eccezione');

// patch(): cartella temporanea con medal.json = [N] e un catalogo con boosted per nome
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-boost-'));
const master = path.join(tmp, 'master'), catFile = path.join(tmp, 'gacha_catalog.json');
fs.mkdirSync(master);
fs.writeFileSync(path.join(master, 'medal.json'), JSON.stringify([{ ...N, type: 1, rare: 7, guiltValue: 10 }]));
const cat = { version: 3, medals: {}, subsets: {}, firstRarity: {}, banners: [{ rowId: 'B9999', start: '2019-01-01', end: null, flags: [], rarityMix: [[7, 1]], lotCount: 1,
  pool: { mode: 'sets', sets: [] }, guarantee: { slots: [] },
  enhance: { boosted: [{ on: { names: ['sn++ - master eraqus', 'medaglia assente'] }, str: 1000, def: 1000, chance: 'small' }] } }] };
fs.writeFileSync(catFile, JSON.stringify(cat));
const log = console.log;
console.log = () => {};
let p1, p2, p3;
try {
  p1 = patch(master, catFile, null);
  p2 = patch(master, catFile, null);
} finally { console.log = log; }
const rows = JSON.parse(fs.readFileSync(path.join(master, 'medal.json'), 'utf8'));
check(p1 && p1.added === 1, `prima chiamata: 1 aggiunta (${JSON.stringify(p1)})`);
check(p2 && p2.added === 0 && p2.kept === 1, `seconda chiamata: idempotente (${JSON.stringify(p2)})`);
check(p1 && p1.missing === 1, 'nome assente contato');
check(rows.length === 2 && rows[0].groupId === 0 && rows[1].medalId === 2301993 && rows[1].groupId === 301993, 'la normale resta groupId 0');

// famiglie per Tier e per slot
cat.banners[0].enhance.boosted = [
  { on: { star: 7, tierMin: 10, tierMax: null, excludePrime: true }, str: 2000, def: 2000, chance: 'small' },
  { on: { star: 7, tierMin: 11, tierMax: null }, str: 1000, def: 0, chance: 'small' },
];
fs.writeFileSync(catFile, JSON.stringify(cat));
console.log = () => {};
try { p3 = patch(master, catFile, null); } finally { console.log = log; }
const rows3 = JSON.parse(fs.readFileSync(path.join(master, 'medal.json'), 'utf8'));
check(p3 && p3.added === 1 && rows3.some((x) => x.medalId === 3301993) && !rows3.some((x) => x.medalId === 1301993), `per Tier (${JSON.stringify(p3)})`);
check(p3 && p3.families && p3.families.tier && p3.families.tier.added === 1, 'conteggio per famiglia');

// slot a lista: i nomi della riserva
// slotOf = gacha-data.reservationOf: slotsUsed (conflitti) rispettato
const SU = { guarantee: { slots: [{ kind: 'list', slot: 0, count: 2, star: 7, names: ['c'], conflict: true, slotsUsed: [3, 5] }] } };
check(mb.slotOf(SU, 5)?.names[0] === 'c' && !mb.slotOf(SU, 0) && mb.resolveNames({ on: { slots: [3] } }, SU, {}).join() === 'c', 'slotOf: slotsUsed rispettato');
check(mb.resolveNames({ on: { slots: [1] } }, { guarantee: { slots: [{ kind: 'list', slot: 1, count: 1, star: 7, names: ['a', 'b'] }] } }, {}).join() === 'a,b', 'slot a lista -> nomi della riserva');
// slot non a lista: il pool del banner alla stella dello slot (con il Tier)
const cat2 = { firstRarity: {}, subsets: { s: { date: '2019-01-01', names: ['x', 'y'] } },
  medals: { x: { ids: [[11, 7, '2019-01-01', 5]] }, y: { ids: [[12, 7, '2019-01-01', 3], [13, 6, '2019-01-01', 3]] } } };
const b2 = { start: '2019-02-01', flags: [], rarityMix: [[7, 1], [6, 1]], lotCount: 2, pool: { mode: 'sets', sets: ['s'] },
  guarantee: { slots: [{ kind: 'tier', slot: 0, count: 1, star: 7, names: [], tierMin: 4, tierMax: null }] } };
const ids2 = mb.resolveIds({ on: { slots: [0] } }, b2, cat2, new Map([[11, { guiltValue: 5 }], [12, { guiltValue: 3 }], [13, { guiltValue: 3 }]]));
check(ids2.join() === '11', `slot Tier -> pool della stella con il Tier (${ids2})`);
const ids3 = mb.resolveIds({ on: { star: 7 } }, b2, cat2, new Map());
check(ids3.join() === '11,12', `{star} -> pool della stella (${ids3})`);
fs.rmSync(tmp, { recursive: true, force: true });

// I-571: the donor copy is found by its stats too. Two ranks of one Medal share the name («SN++ - KH III Terra», Tier 10 and 11), and a
// family with a +2000 copy keeps it at id + 100000 and the +1000 one at id + 200000 (KH II Naminé)
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-boost-rank-')), f = path.join(dir, 'medal.json'), c = path.join(dir, 'cat.json'), dn = path.join(dir, 'donor.json');
  fs.writeFileSync(c, JSON.stringify({ ...cat, banners: [] }));
  const row = (o) => ({ rare: 7, cost: 46, minCost: 26, validEvolve: 0, evolveId: 0, groupId: 0, ...o });
  const up = (r, id, k, o) => ({ ...r, medalId: id, attack: r.attack + k, defense: r.defense + k, ...o });
  const t10 = row({ medalId: 301941, name: 'SN++ - T', attack: 32693, defense: 13388, displayId: 1300, validEvolve: 1, evolveId: 302008 });
  const t11 = row({ medalId: 302008, name: 'SN++ - T', attack: 41193, defense: 16440, displayId: 1300 });
  const n6 = row({ medalId: 301398, name: 'N', rare: 6, attack: 5727, defense: 5703, displayId: 301398, validEvolve: 1, evolveId: 301399 });
  const n7 = row({ medalId: 301399, name: 'N', attack: 8932, defense: 8904, displayId: 301399 });
  const ours = [t10, t11, n6, n7, up(t10, 2301941, 1000, { groupId: 301941, displayId: 1301, cost: 36 }), up(t11, 2302008, 1000, { groupId: 302008, displayId: 1301, cost: 36 }),
    up(n6, 2301398, 1000, { groupId: 301398, displayId: 1 }), up(n7, 2301399, 1000, { groupId: 301399, displayId: 1 }), up(n6, 3301398, 2000, { groupId: 301398, displayId: 1 }), up(n7, 3301399, 2000, { groupId: 301399, displayId: 1 })];
  const D10 = { ...t10, medalId: 351427, evolveId: 551427 }, D11 = { ...t11, medalId: 551427 }, d6 = { ...n6, medalId: 43336, evolveId: 43337 }, d7 = { ...n7, medalId: 43337 };
  const donorRows = [up(D11, 651427, 1000, { displayId: 1301, cost: 36 }), D10, up(D10, 451427, 1000, { displayId: 1301, cost: 36, evolveId: 651427 }), D11, // the Tier 11 copy comes first
    up(d6, 243336, 1000, { displayId: 1, evolveId: 243337 }), d7, d6, up(d7, 243337, 1000, { displayId: 1 }), up(d7, 143337, 2000, { displayId: 1 }), up(d6, 143336, 2000, { displayId: 1, evolveId: 143337 })];
  fs.writeFileSync(f, JSON.stringify(ours));
  fs.writeFileSync(dn, JSON.stringify(donorRows));
  let again;
  console.log = () => {};
  try { patch(dir, c, null, dn); again = patch(dir, c, null, dn); } finally { console.log = log; }
  const out = JSON.parse(fs.readFileSync(f, 'utf8')), ev = (id) => out.find((r) => r.medalId === id).evolveId;
  check(ev(2301941) === 2302008, `boosted Tier 10 evolves into the boosted Tier 11 of the same name (${ev(2301941)})`);
  check(ev(2301398) === 2301399 && ev(3301398) === 3301399, `each bonus evolves into its own copy (${ev(2301398)}, ${ev(3301398)})`);
  check(ev(301941) === 302008 && ev(301398) === 301399 && out.length === ours.length, 'the normal Evolve and the rows stay');
  check(again.donor.evolve === 0 && again.donor.cost === 0 && again.donor.made === 0, 'same-name ranks: idempotent');
  fs.rmSync(dir, { recursive: true, force: true });
}

// Fix A: l'album non elenca le boosted (allMedalCount, voci), ma la riga si trova per id e la copia
// boosted posseduta conta per la normale
const { albumData } = require('./routes-info-album');
const O = { ...N, medalId: 11021, name: 'Goofy A', displayId: 11021, guiltValue: 3 };
const B = mb.boostedRow({ ...N, guiltValue: 10 }, 1000, 1000);
const master3 = [{ ...N, medalId: 1 }, { ...N, guiltValue: 10 }, O, B];
const album = albumData([{ medalId: B.medalId, guiltFactor: 100 }], master3, () => 32000).userAlbum;
check(album.allMedalCount === 2, `album: boosted fuori dal conteggio (${album.allMedalCount})`);
check(JSON.stringify(album.albumMedals) === JSON.stringify([{ medalId: 301993, guiltStatus: 1 }]), `album: la boosted conta per la normale (${JSON.stringify(album.albumMedals)})`);
check(new Map(master3.map((x) => [x.medalId, x])).get(2301993) === B, 'ricerca per id: la boosted si trova');
check(master3.filter((x) => !mb.isBoosted(x)).length === 3, 'enumerazione filtrata');

// rare originali SE (2c/G4, 19-10): id + 100000, stesso nome e stella, STR piu' alta -> boosted della normale
const X = { medalId: 31196, name: 'Xaldin A', rare: 6, attack: 5529, defense: 5421, groupId: 0 };
const XR = { ...X, medalId: 131196, attack: 6529 };
const orig = new Map([[X.medalId, X], [XR.medalId, XR]]);
check(mb.origBoostedBase(XR, orig) === 31196 && mb.origBoostedBase(X, orig) === 0, 'rara originale: base');
check(mb.origBoostedBase({ ...XR, name: 'Altro' }, orig) === 0, 'rara originale: nome diverso = no');
check(mb.boostedIndex([X, { ...XR, groupId: 31196 }]).get('31196:1000:0') === 131196, 'indice: rara originale per differenza di STR');
// I-567: the client shows the BOOSTED band by displayId; the 1.1.3 rows carried the one of the normal Medal, the donated WW table has 1
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-boost-orig-')), f = path.join(dir, 'medal.json'), c = path.join(dir, 'cat.json');
  const alias = { ...X, medalId: 131999, groupId: 31196, displayId: 31196 }; // a cut-in alias (same STR): not a boosted copy
  fs.writeFileSync(f, JSON.stringify([{ ...X, displayId: 31196 }, { ...XR, displayId: 31196, groupId: 31196 }, alias]));
  fs.writeFileSync(c, JSON.stringify({ ...cat, banners: [] }));
  console.log = () => {};
  let again;
  try { patch(dir, c, null, ''); again = patch(dir, c, null, ''); } finally { console.log = log; }
  const got = new Map(JSON.parse(fs.readFileSync(f, 'utf8')).map((r) => [r.medalId, r.displayId]));
  check(got.get(131196) === 1 && got.get(31196) === 31196 && got.get(131999) === 31196, `original rare copy marked as boosted (${JSON.stringify([...got])})`);
  check(again.regrouped === 0, 'original rare copies: nothing left at the second run');
  // I-568: they take the Cost of the donor row too (SP Axel 141026, Illustrated Ventus 142046: 36 / 16)
  // I-570: and evolve into the boosted copy of our 7★, made when missing, as the donor row does (141026 -> 141027)
  const S = { ...X, medalId: 41026, name: 'SP Axel', displayId: 41026, type: 1, cost: 46, minCost: 26, validEvolve: 1, evolveId: 300549 };
  const SR = { ...S, medalId: 141026, attack: 6529 }, S7 = { ...S, medalId: 300549, rare: 7, attack: 9000, validEvolve: 0, evolveId: 0 };
  const dn = path.join(dir, 'donor.json'), d7 = { ...S7, medalId: 41027 };
  fs.writeFileSync(f, JSON.stringify([S, SR, S7]));
  fs.writeFileSync(dn, JSON.stringify([S, { ...SR, cost: 36, minCost: 16, evolveId: 141027 }, d7, { ...d7, medalId: 141027, attack: 10000 }]));
  console.log = () => {};
  try { patch(dir, c, null, dn); again = patch(dir, c, null, dn); } finally { console.log = log; }
  const s = new Map(JSON.parse(fs.readFileSync(f, 'utf8')).map((r) => [r.medalId, [r.cost, r.minCost, r.evolveId].join()]));
  check(s.get(141026) === '36,16,1300549' && s.get(41026) === '46,26,300549' && s.size === 4, `original rare copy: donor Cost and boosted Evolve (${JSON.stringify([...s])})`);
  const t7 = JSON.parse(fs.readFileSync(f, 'utf8')).find((r) => r.medalId === 1300549);
  check(t7 && t7.attack === 10000 && t7.groupId === 300549 && t7.displayId === 1 && t7.cost === 46, `boosted 7★ of an original rare copy (${JSON.stringify(t7)})`);
  check(again.donor.cost === 0 && again.donor.evolve === 0 && again.donor.made === 0, 'original rare copies: Cost and Evolve idempotent');
  // I-569: found by id and stats, the donor name may differ («Illustrated Aqua A»); other stats on the same id = another Medal, no change
  const cost = (over) => {
    fs.writeFileSync(f, JSON.stringify([S, SR, S7]));
    fs.writeFileSync(dn, JSON.stringify([S, { ...SR, name: 'SP Axel A', cost: 36, minCost: 16, ...over }]));
    console.log = () => {};
    try { patch(dir, c, null, dn); } finally { console.log = log; }
    return JSON.parse(fs.readFileSync(f, 'utf8')).find((r) => r.medalId === 141026).cost;
  };
  check(cost({}) === 36, 'original rare copy: donor Cost under another name');
  check(!JSON.parse(fs.readFileSync(f, 'utf8')).some((r) => r.medalId > 1000000), 'no donor boosted 7★: normal Evolve kept');
  { // the donor 7★ has other stats than ours: another Medal, normal Evolve kept
    fs.writeFileSync(f, JSON.stringify([S, SR, S7]));
    fs.writeFileSync(dn, JSON.stringify([S, { ...SR, evolveId: 141027 }, { ...d7, defense: 1 }, { ...d7, defense: 1, medalId: 141027, attack: 10000 }]));
    console.log = () => {};
    try { patch(dir, c, null, dn); } finally { console.log = log; }
    check(JSON.parse(fs.readFileSync(f, 'utf8')).find((r) => r.medalId === 141026).evolveId === 300549, 'donor 7★ with other stats: normal Evolve kept');
  }
  check(cost({ attack: 7000 }) === 46, 'original rare copy: other stats on the same id, Cost kept');
  fs.rmSync(dir, { recursive: true, force: true });
}

// Raid Board boosted medals (raid_config.json boards.boostedMedals, 2ac3b24): a +1,000 STR-only copy matched by name and rarity
const tmpR = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-boost-raid-'));
fs.writeFileSync(path.join(tmpR, 'medal.json'), JSON.stringify([{ ...N, type: 1, rare: 6, guiltValue: 10 }]));
const raidCfg = path.join(tmpR, 'raid_config.json');
fs.writeFileSync(raidCfg, JSON.stringify({ boards: { boostedMedals: [{ name: 'SN++ - Master Eraqus', rare: 6, str: 1000, def: 0 }, { name: 'Assente', rare: 6, str: 1000, def: 0 }] } }));
const catR = path.join(tmpR, 'gacha_catalog.json');
fs.writeFileSync(catR, JSON.stringify({ ...cat, banners: [] }));
let pr;
console.log = () => {};
try { pr = patch(tmpR, catR, raidCfg); } finally { console.log = log; }
const rowsR = JSON.parse(fs.readFileSync(path.join(tmpR, 'medal.json'), 'utf8'));
check(pr && pr.added === 1 && pr.missing === 1 && rowsR.some((x) => x.medalId === 1301993 && x.attack === 45011 && x.defense === 16591),
  `Raid Board boosted: +1,000 STR only (${JSON.stringify(pr)})`);
fs.rmSync(tmpR, { recursive: true, force: true });

// the Boosted Classic Donald of EV-0116 (notice 23804: 1,000 more attack; donor WW row 123186 = 6★, groupId 23186): Royal Magician title
{
  const real = JSON.parse(fs.readFileSync(path.join(__dirname, 'raid_config.json'), 'utf8')).boards.boostedMedals;
  check(real.some((m) => m.name === 'Classic Donald' && m.rare === 6 && m.str === 1000 && m.def === 0 && /23804/.test(m.source)), 'Boosted Classic Donald 6★ +1,000 STR in raid_config boostedMedals');
}

// donor overlay (user 02-12): Cost of the donor row, boosted 6★ evolves into the boosted 7★ the donor chains to (created when missing)
{
  const t = fs.mkdtempSync(path.join(os.tmpdir(), 'khux-boost-donor-'));
  const n6 = { ...N, medalId: 300793, name: 'Classic Donald', rare: 6, type: 1, displayId: 300793, attack: 6864, maxAttack: 6864, defense: 6988, maxDefense: 6988,
    validEvolve: 1, evolveId: 310795, imageId: 300793, guiltValue: 3 };
  const n7 = { ...n6, medalId: 310795, rare: 7, attack: 11559, maxAttack: 11559, defense: 11701, maxDefense: 11701, validEvolve: 0, evolveId: 0, imageId: 300794 };
  const p6 = { ...N, medalId: 300900, name: 'Plain Six', rare: 6, type: 1, displayId: 0, validEvolve: 1, evolveId: 300901 };
  const p7 = { ...p6, medalId: 300901, rare: 7, validEvolve: 0, evolveId: 0 };
  const sn = { ...N, medalId: 301995, name: 'SN++ - Nobody', rare: 7, type: 1, displayId: 300 };
  fs.writeFileSync(path.join(t, 'medal.json'), JSON.stringify([n6, n7, p6, p7, sn]));
  const cfg = path.join(t, 'raid_config.json');
  fs.writeFileSync(cfg, JSON.stringify({ boards: { boostedMedals: [{ name: 'Classic Donald', rare: 6, str: 1000, def: 0 }, { name: 'Plain Six', rare: 6, str: 1000, def: 0 },
    { name: 'SN++ - Nobody', rare: 7, str: 1000, def: 0 }] } }));
  const donor = path.join(t, 'donor_medal.json');
  const d6 = { medalId: 23186, name: 'Classic Donald', rare: 6, attack: 5290, defense: 5385, cost: 46, minCost: 26, validEvolve: 1, evolveId: 23187 };
  const d7 = { medalId: 23187, name: 'Classic Donald', rare: 7, attack: 8422, defense: 8533, cost: 46, minCost: 26, validEvolve: 0, evolveId: 0 };
  fs.writeFileSync(donor, JSON.stringify([d6, d7, { ...d6, medalId: 123186, attack: 6290, evolveId: 123187 }, { ...d7, medalId: 123187, attack: 9422, cost: 36, minCost: 16 }]));
  const catD = path.join(t, 'gacha_catalog.json');
  fs.writeFileSync(catD, JSON.stringify({ ...cat, banners: [] }));
  let pd;
  console.log = () => {};
  try { pd = patch(t, catD, cfg, donor); pd = patch(t, catD, cfg, donor); } finally { console.log = log; }
  const rows = new Map(JSON.parse(fs.readFileSync(path.join(t, 'medal.json'), 'utf8')).map((x) => [x.medalId, x]));
  const b6 = rows.get(1300793), b7 = rows.get(1310795);
  check(b6 && b6.evolveId === 1310795 && b6.cost === 46 && b6.minCost === 26, `boosted 6★ evolves into the boosted 7★, donor Cost (${JSON.stringify(b6 && [b6.evolveId, b6.cost])})`);
  check(b7 && b7.groupId === 310795 && b7.attack === 12559 && b7.defense === 11701 && b7.cost === 36 && b7.minCost === 16 && b7.imageId === 300794,
    `boosted 7★ made from the normal 7★ with the donor Cost (${JSON.stringify(b7 && [b7.groupId, b7.attack, b7.cost])})`);
  const bp = rows.get(1300900);
  check(bp && bp.evolveId === 300901 && bp.cost === 46 && !rows.has(1300901), 'no donor row: plain copy keeps the normal Cost and the normal Evolve');
  check(rows.get(1301995)?.cost === 36, 'no donor row: Supernova copy cut by 10');
  check(rows.size === 9, `idempotent (${rows.size} rows)`);
  fs.rmSync(t, { recursive: true, force: true });
}

if (errors.length) { console.log(`ERRORI (${errors.length})`); errors.forEach((e) => console.log(' -', e)); process.exit(1); }
console.log('OK: righe boosted (id, badge, statistiche, indice, patch idempotente, famiglie)');
