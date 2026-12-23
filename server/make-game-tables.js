#!/usr/bin/env node
// Genera in server/master_data/ le tabelle `medal` e `player`, che la 5.0.1 offline
// non ha piu' (vedi HANDOFF, «La prima battaglia»).
//
// medal: una riga per medaglia del file dei valori (es. D:\Progetto_Restauro_KH_UX\
//   wiki\medals.json, fuori dal repository: sono dati di gioco presi da khuxwiki).
//   Dal file vengono nome, attributo, verso, STR/DEF minimi e massimi del rango 1★,
//   attacco speciale (burstId della tabella burst). Gli altri campi dello schema
//   (recon/out/master_types_ww431.json) hanno valori nostri, scelti per il rango 1★:
//   costo 1, livello massimo 10 (khuxwiki, «Stats»), immagini = medalId
//   (img/medal/Medal_L_%d.png). Il significato di type, growthType ed expType non e'
//   ricavato: valgono 1.
// player: livelli 1..99 con HP, AP e costo segnaposto (KHUX_PLAYER_HP, default 3000):
//   la tabella vera non e' stata trovata.
//
//   node server/make-game-tables.js <valori medaglie.json>

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'recon', 'out', 'master_types_ww431.json'), 'utf8'));
const src = process.argv[2];
if (!src) {
  console.error('uso: node server/make-game-tables.js <valori medaglie.json>');
  process.exit(1);
}
// The master in use is built with KHUX_MEDALS_ALL=1 and KHUX_WORLDTOUR=0 (docs/notes/shop.md, «Variables of
// make-game-tables.js»). Without them the run writes a 522-medal master and then stops half way in make-special
// (the weekly VIP rewards name medals that only the full set has), leaving master_data half rebuilt (2 Nov).
// So both must be stated. KHUX_MEDALS_ALL: '1' for the master in use. KHUX_WORLDTOUR: '0' since 13 Nov 2026 (user: only
// the original quests in the list, the test tours 991001-991008 after Quest 979 are gone); '1' only for a bench test.
const unset = ['KHUX_MEDALS_ALL', 'KHUX_WORLDTOUR'].filter((k) => !['0', '1'].includes(process.env[k]));
if (unset.length) {
  console.error(`make-game-tables: set ${unset.join(' and ')} first (nothing written). Master in use:\n` +
    `  $env:KHUX_MEDALS_ALL='1'; $env:KHUX_WORLDTOUR='0'; node server\\make-game-tables.js ${src}\n` +
    `(KHUX_TOURS_V2 stays unset for the master in use; '0' = a deliberate reduced build)`);
  process.exit(1);
}
const values =JSON.parse(fs.readFileSync(src, 'utf8').replace(/^\uFEFF/, ''));

function blank(table) {
  const row = {};
  for (const [f, t] of schema[table]) {
    const arr = /\[(\d+)\]$/.exec(t);
    row[f] = arr ? [] : t.startsWith('string') ? '' : 0;
  }
  return row;
}

// Tabelle vere di una versione precedente, se disponibili: righe binarie di
// thethiny/KHUx-Server (data/<tabella>_raw.json), decodificate con
// recon/tools/raw_master.py (player, reward) o raw_master_old.py (stage, enemy, medal) in
// <tabella>_dec.json. Fuori dal repository.
const REAL_DIR = process.env.KHUX_REAL_MASTER_DIR || 'D:\\Progetto_Restauro_KH_UX\\external\\thethiny';
const realTable = (name) => {
  try { return JSON.parse(fs.readFileSync(path.join(REAL_DIR, name + '_dec.json'), 'utf8')); } catch { return null; }
};
// solo i campi dello schema 4.3.1 (le righe decodificate hanno anche unk_<offset>)
const fromReal = (table, r) => {
  const row = blank(table);
  for (const k of Object.keys(row)) if (r[k] !== undefined) row[k] = r[k];
  return row;
};

const medals = values.medals.map((m, i) => Object.assign(blank('medal'), {
  medalId: m.medalId,
  // imageId nel file dei valori: grafica sostitutiva per le medaglie senza immagine nelle
  // risorse (img/medal/Medal_L_<id>.png c'e' solo per 22 medaglie)
  imageId: m.imageId || m.medalId, thumbId: m.imageId || m.medalId, cutinId: m.imageId || m.medalId,
  artId: m.imageId || m.medalId, displayId: m.imageId || m.medalId,
  sortId: m.no, listSortId: m.no,
  name: m.name, flavor: m.flavor || '', advantage: m.advantage || '',
  type: 1,
  attribute: m.attribute,
  darklight: m.upright ? 1 : 2,
  rare: 1, skillSlot: 1,
  maxLv: 10, expType: 1, growthType: 1,
  cost: 1, minCost: 1,
  attack: m.attack, maxAttack: m.maxAttack,
  defense: m.defense, maxDefense: m.maxDefense,
  // medaglie EXP ed evoluzione (es. Dewey ★): nessun attacco speciale
  validBurst: m.burstId ? 1 : 0, burstId: m.burstId || 0,
  burstEnhanceCategory: [0, 0],
  groupId: 0, // nessun gruppo (con medalId: riga cercata e assente)
  sell: 10, materialExp: 10,
}));

// Medaglie vere (522, compresa la 1), al posto dei valori della wiki; le medaglie del file
// dei valori che mancano restano. Solo 21 medaglie hanno grafica nelle risorse servite
// (img/medal/Medal_L_<id>.png, indice delle risorse versione 4): le altre prendono quella
// di una medaglia dello stesso attributo (1 Power, 2 Speed, 3 Magic), o di Dewey ★.
const MEDAL_IMAGES = new Set([11012, 11021, 11031, 11041, 11052, 12011, 12022, 12031, 12041, 12051,
  13011, 13021, 13031, 13032, 13041, 13051, 33023, 33043, 90011, 90031, 90041]);
const IMAGE_BY_ATTRIBUTE = { 1: 11021, 2: 12011, 3: 13021 };
// grafica vera da Roboloid/khux (recon/tools/fetch_medal_images.py, pacchetto medal_gen):
// medalId -> id Roboloid; queste medaglie usano la propria immagine
const MEDAL_MAP_PATH = process.env.KHUX_MEDAL_MAP || 'D:\\Progetto_Restauro_KH_UX\\medal_gen\\medal_map.json';
if (fs.existsSync(MEDAL_MAP_PATH)) {
  for (const id of Object.keys(JSON.parse(fs.readFileSync(MEDAL_MAP_PATH, 'utf8')))) MEDAL_IMAGES.add(Number(id));
}
// Tier (SP Attack Bonus, «SAB Tier» della khuxwiki) = guiltValue: il dettaglio carica
// img/ui/guilt/MedalInfo_Guilt<guiltValue>.png (0 = icona nascosta),
// le icone delle schermate keyblade Guilt<n>_On/_Off/_Err, il filtro
// Filter_Guilt1..10. Fonte: campo Guilt di Roboloid (1-10, uguale alla khuxwiki: SN++ - MoM
// Kairi = 10); le medaglie di supporto non ne hanno (0). Le righe di thethiny (formato vecchio)
// hanno guiltValue 0: si prende quello della medaglia di Roboloid associata (medal_map.json).
const ROBO_DB = process.env.KHUX_ROBOLOID_DB || 'D:\\Progetto_Restauro_KH_UX\\external\\roboloid\\medal_db.json';
const ROBO = fs.existsSync(ROBO_DB) ? JSON.parse(fs.readFileSync(ROBO_DB, 'utf8')) : [];
const ROBO_BY_ID = new Map(ROBO.map((d) => [d.ID, d]));
const MEDAL_MAP = fs.existsSync(MEDAL_MAP_PATH) ? JSON.parse(fs.readFileSync(MEDAL_MAP_PATH, 'utf8')) : {};
// Organizzazione XIII: medal_map.json associa le 6★ SE (e le copie 1xxxxx) alle «X [+]» di Roboloid
// (Tier 8, deal di aprile 2018 - marzo 2019), ma le righe SE sono le «X A» 6★ (Tier 3, banner
// 2016-2017): verifica in D:\Progetto_Restauro_KH_UX\tmp\sp2b\g4\medal_mapping_audit.md. Con l'id
// giusto Tier, buff e set «mapped» (sotto) cambiano: sparisce il doppione 6★ «X A» 3004xx e nasce la
// 6★ [+] propria (301xxx, Tier 8, Evolve verso la 7★ [+])
const MEDAL_MAP_FIX = {
  31176: 443, 131176: 443, 31196: 483, 131196: 483, 31206: 486, 131206: 486, 31226: 638, // Lexaeus, Xaldin, Saïx, Xemnas
  32186: 446, 132186: 446, 32196: 449, 132196: 449, 32216: 489, 132216: 489, 32236: 641, // Marluxia, Larxene, Xigbar, Axel
  33176: 452, 133176: 452, 33186: 455, 133186: 455, 33206: 492, 133206: 492, // Vexen, Zexion, Demyx
  33216: 495, 133216: 495, 33236: 644, // Luxord, Roxas
};
Object.assign(MEDAL_MAP, MEDAL_MAP_FIX);
// Evolve delle 6★ SE verso la 7★ «X A» (300000 + id Roboloid della 7★): le righe di thethiny non
// l'hanno; si applica dopo le righe di Roboloid, prima di blue-fairy.js (5 Blue Fairy LV 3)
const EVOLVE_FIX = {
  31176: 300444, 131176: 300444, 31196: 300484, 131196: 300484, 31206: 300487, 131206: 300487, 31226: 300639,
  32186: 300447, 132186: 300447, 32196: 300450, 132196: 300450, 32216: 300490, 132216: 300490, 32236: 300642,
  33176: 300453, 133176: 300453, 33186: 300456, 133186: 300456, 33206: 300493, 133206: 300493,
  33216: 300496, 133216: 300496, 33236: 300645,
};
// Evolve of the other SE 6★ (I-162, tester 12-11: Pooh & Piglet cannot evolve): the 2021 live master (ReLux extract) evolves all 141
// 6★ we served without one (id -> id + 1); its 7★ matched to ours by name and attribute (300000 + Roboloid id), one target each,
// none already reached by another row. Applied like EVOLVE_FIX but without the «X A» renaming; blue-fairy.js adds the 5 Blue Fairy
const EVOLVE_FIX_2021 = {
  11016: 300007, 11026: 300014, 11036: 300021, 11046: 300028, 11056: 300035, 12016: 300042, 12026: 300049,
  12036: 300056, 12046: 300063, 12056: 300070, 13016: 300077, 13026: 300084, 13036: 300091, 13046: 300098,
  13056: 300105, 21016: 300110, 21026: 300115, 21036: 300120, 21046: 300339, 21056: 300125, 21066: 300130,
  21076: 300309, 22016: 300135, 22026: 300140, 22036: 300145, 22046: 300344, 22056: 300150, 22066: 300155,
  22076: 300160, 23016: 300165, 23026: 300170, 23036: 300175, 23046: 300349, 23056: 300180, 23066: 300185,
  23076: 300190, 31016: 300195, 31026: 300200, 31036: 300314, 31046: 300205, 31056: 300375, 31066: 300210,
  31076: 300407, 31086: 300215, 31096: 300354, 31106: 300537, 31116: 300502, 31126: 300220, 32016: 300225,
  32026: 300230, 32036: 300319, 32046: 300235, 32056: 300324, 32066: 300359, 32076: 300410, 32086: 300240,
  32096: 300378, 32106: 300381, 32116: 300397, 32126: 300245, 33016: 300329, 33026: 300250, 33036: 300669,
  33046: 300255, 33056: 300384, 33066: 300387, 33076: 300334, 33086: 300364, 33096: 300260, 33106: 300540,
  33116: 300413, 33126: 300265, 21096: 300652, 22096: 300657, 33136: 300545, 31136: 300390, 32136: 300543,
  21106: 300404, 32156: 300372, 31146: 300505, 32146: 300508, 33146: 300511, 31156: 300418, 32166: 300423,
  33156: 300428, 42016: 300430, 21116: 300561, 22106: 300499, 23106: 300604, 31166: 300433, 32176: 300436,
  33166: 300439, 41016: 300513, 43016: 300479, 41026: 300549, 31186: 300564, 32206: 300567, 33196: 300570,
  43026: 300481, 21126: 300529, 21136: 300534, 42026: 300553, 22116: 300580, 31216: 300620, 32226: 300623,
  33226: 300626, 41036: 300572, 22126: 300518, 43036: 300615, 21146: 300634, 21156: 300636, 31236: 300583,
  32246: 300586, 33246: 300589, 42036: 300576, 31246: 300607, 32256: 300610, 33256: 300613, 41046: 300647,
  23146: 300441, 31256: 300660, 32266: 300663, 33266: 300666, 42046: 300599, 22146: 300366, 21166: 300368,
  43046: 300649, 43056: 300595, 22166: 300631, 22176: 300521, 23176: 300477, 22226: 300593, 23226: 300558,
  21226: 300629, 141026: 300549, 143026: 300481, 143036: 300615, 141046: 300647, 142046: 300599, 143046: 300649,
  143056: 300595,
};
// slot dei trait (khuxwiki, «Special Attack Bonus», Trait Slots): tier 1-3 -> 1, 4-5 -> 2,
// 6-8 -> 3 (9-10 non elencati: 3); Supernova (SN, SN+, SN++, Supernova, Supernova+) e Prime 7★
// -> 5, Prime 6★ -> 3; supporto (EXP, evoluzione) -> 0. Non le «7★» di Roboloid senza prefisso
// (561, es. Wakka: rarita' non affidabile). La tabella delle eccezioni della wiki (alcune 6★)
// non e' applicata.
const traitSlots = (tier, rare, name, support) => {
  if (support) return 0;
  if (/^(SN\+*|Supernova\+*) - /.test(name || '')) return 5;
  if (/^Prime - /.test(name || '')) return rare >= 7 ? 5 : 3;
  return tier >= 6 ? 3 : tier >= 4 ? 2 : 1;
};
let tiersFromRobo = 0;
const realMedals = realTable('medal');
if (realMedals) {
  const byId = new Map(medals.map((m) => [m.medalId, m]));
  for (const r of realMedals) {
    const img = MEDAL_IMAGES.has(r.imageId) ? r.imageId : IMAGE_BY_ATTRIBUTE[r.attribute] || 90041;
    const rd = ROBO_BY_ID.get(MEDAL_MAP[r.medalId]);
    const tier = rd ? rd.Guilt || 0 : r.guiltValue || 0;
    if (rd && tier !== (r.guiltValue || 0)) tiersFromRobo++;
    byId.set(r.medalId, Object.assign(fromReal('medal', r), {
      guiltValue: tier,
      imageId: img, thumbId: img, cutinId: img, artId: img, displayId: img,
      listSortId: r.sortId, burstEnhanceCategory: [0, 0], groupId: 0,
      // unk_1116 (tra advantage e type nel formato vecchio) vale 1 esattamente sulle medaglie
      // di supporto (EXP, evoluzione): e' validPack, le medaglie che si impilano in una cella
      // con il numero di copie (badge rosso Minfo_Eco_Panel negli screenshot originali)
      validPack: r.unk_1116 ? 1 : 0,
      // slot dei trait (Moogle Shop, fusione): il formato vecchio non li ha; dal tier (sopra)
      shuffleskillSlot: traitSlots(tier, r.rare, r.name, r.unk_1116),
      // slot del trait speciale (khwiki: «Each Medal also has one Special Trait Slot»). La
      // griglia del popup «Select Medal» vela e disattiva
      // le medaglie con spShuffleskillSlot 0 e quelle di supporto (tipo 9/10)
      spShuffleskillSlot: r.unk_1116 ? 0 : 1,
    }));
  }
  medals.splice(0, medals.length, ...byId.values());
}

// Medaglie di Roboloid/khux (src/search.js, 2.100 righe con evoluzioni) che il master non ha:
// medalId = 300000 + id Roboloid. Ogni riga copia una medaglia vera con le stesse stelle e
// lo stesso attributo e ne cambia nome, verso, STR/DEF (valori al livello massimo:
// attack/maxAttack uguali), evoluzione (catena Reference) e attacco speciale (riga burst
// nuova: nome, gauge, bersaglio, potenza = moltiplicatore x 10000). Immagini:
// fetch_medal_images.py con --all. Si attivano con KHUX_MEDALS_ALL=1.
// burst.attribute (bench 21-12, owner): 5 = no attribute, neutral damage to every enemy (SE rows such as Blade of Seven
// «Deals a hit with no attributes»); 6 = «ignores targets' attributes», damage always effective against every attribute
// (a tester's precision 21-12, confirmed on the bench: Illus. KH III Sora Speed hits Power/Speed/Magic as effective). The
// rows built here copy a template with 0, so both rules did nothing (bug report 21-12). A «N% chance to ignore» is the
// Defense Boost rule and stays 0.
const NO_ATTRIBUTE = 5, IGNORE_ATTRIBUTES = 6;
const attributeRule = (text) => {
  const t = text || '';
  if (/\bignores? (?:the )?targets?'? attributes?\b/i.test(t) && !/chance to ignore targets?'? attributes?/i.test(t)) return IGNORE_ATTRIBUTES;
  if (/\bwith no attributes?\b/i.test(t)) return NO_ATTRIBUTE;
  return 0;
};
const newBursts = [];
let roboAdded = 0;
if (process.env.KHUX_MEDALS_ALL === '1' && ROBO.length) {
  const robo = ROBO;
  // id Roboloid gia' associati a una medaglia del master (le chiavi 300000+ sono le aggiunte)
  // (MEDAL_MAP, con le correzioni di MEDAL_MAP_FIX)
  const mapped = new Set(Object.entries(MEDAL_MAP).filter(([k]) => Number(k) < 300000).map(([, v]) => v));
  const ATTR = { Power: 1, Speed: 2, Magic: 3 };
  const tpl = (rare, attr) => medals.find((m) => m.rare === rare && m.attribute === attr && m.validBurst)
    || medals.find((m) => m.rare === Math.min(rare, 6) && m.validBurst) || medals.find((m) => m.validBurst);
  const robo2id = (rid) => 300000 + rid;
  for (const d of robo) {
    if (mapped.has(d.ID) || !ATTR[d.Attribute]) continue;
    const base = tpl(d.Rarity, ATTR[d.Attribute]);
    if (!base) continue;
    const id = robo2id(d.ID);
    // Reference = the tabs of one wiki page. For the Kyroo Subslot medals [SAB LV 7-10] each tab is a
    // separate reward medal that never evolved into the next tier (I-205, notice 55885): no chain there.
    const chain = /\[SAB LV \d+\]/.test(d.Name || '') ? [] : (d.Reference || []);
    const next = chain[chain.indexOf(d.ID) + 1];
    const burstId = 3000000 + d.ID;
    const ab = d.Ability || {};
    newBursts.push(Object.assign({ _tpl: base.burstId }, {
      burstId, name: ab.Name || 'Special Attack', description: ab.Text || '',
      // bug report 21-12 (SN+ - KH III Naminé): a 0-gauge special stays 0 («d.Gauge || 1» made it 1)
      gauge: Number.isFinite(Number(d.Gauge)) && d.Gauge !== '' && d.Gauge != null ? Number(d.Gauge) : 1,
      target: /single/i.test(d.Target || '') ? 1 : 2,
      ...(attributeRule(ab.Text) ? { attribute: attributeRule(ab.Text) } : {}),
      // speciali a danno variabile: il valore singolo e' il minimo LowMulti (il massimo lo mette variable-power.js)
      basePower: Math.round((d.Multi || d.LowMulti || 1) * 10000), maxEnhanceCount: 0,
    }));
    medals.push(Object.assign({}, base, {
      medalId: id, imageId: id, thumbId: id, cutinId: id, artId: id, displayId: id,
      sortId: d.AlbumNum, listSortId: d.AlbumNum, name: d.Name, flavor: ab.Text || '',
      attribute: ATTR[d.Attribute], darklight: d.Direction === 'Reversed' ? 2 : 1, rare: d.Rarity,
      // STR/DEF assenti su Roboloid per alcune medaglie (supporto): quelli del modello
      attack: d.STR ?? base.attack, maxAttack: d.STR ?? base.maxAttack, defense: d.DEF ?? base.defense,
      maxDefense: d.DEF ?? base.maxDefense,
      guiltValue: d.Guilt || 0, validBurst: 1, burstId,
      validEvolve: next ? 1 : 0, evolveId: next ? robo2id(next) : 0,
      validPack: 0, shuffleskillSlot: traitSlots(d.Guilt || 0, d.Rarity, d.Name, false), spShuffleskillSlot: 1,
    }));
    roboAdded++;
  }
}
// Evolve 6★ SE -> 7★ «X A» dell'Organizzazione XIII (EVOLVE_FIX, sopra), solo se la 7★ c'e'
let orgEvolve = 0;
for (const m of medals) {
  const to = EVOLVE_FIX[m.medalId];
  if (!to || !medals.some((x) => x.medalId === to)) continue;
  Object.assign(m, { validEvolve: 1, evolveId: to });
  orgEvolve++;
}
let evolve2021 = 0;
for (const m of medals) {
  const to = EVOLVE_FIX_2021[m.medalId];
  if (!to || m.validEvolve || !medals.some((x) => x.medalId === to)) continue;
  Object.assign(m, { validEvolve: 1, evolveId: to });
  evolve2021++;
}
console.log(`evolve: ${orgEvolve} Org XIII 6★ (EVOLVE_FIX), ${evolve2021} other 6★ from the 2021 master (EVOLVE_FIX_2021)`);
// nome «X A» sulle 5★ e 6★ SE: il master di thethiny (2017) le chiama solo «Lexaeus», nel 4.3.1 sono
// «Lexaeus A» dall'uscita delle «B»; il nome si prende dalla 7★ «X A» di arrivo dell'Evolve
const orgName = new Map(Object.entries(EVOLVE_FIX).map(([id, to]) => [Number(id) % 100000, medals.find((x) => x.medalId === to)?.name]));
for (const m of medals) {
  const name = m.medalId < 200000 && (orgName.get(m.medalId % 100000) || orgName.get(m.medalId % 100000 + 1));
  if (name && name.replace(/ A$/, '') === m.name) m.name = name;
}
// «Illustrated Sora A»/«Riku A» 6★ (41036, 42036): stesso suffisso delle 7★ (medal-name-fix.js)
const nameFixed = require('./medal-name-fix').applyNameFix(medals);

// Level Up con medaglie speciali (I-079/I-080, server/medal-guilt.js, docs/notes/guilt.md): le due
// medaglie di Roboloid senza attributo che il ciclo sopra scarta, Magic Broom (300948, materiale
// di Evolve) e Fantasia Mickey B (300913, type 8 = Mickey & Brooms, +1 pallino); Fantasia Mickey A
// (90085) diventa evolvibile con 5 Magic Broom. Solo con KHUX_MEDALS_ALL=1 (immagini --all).
const guilt = require('./medal-guilt');
let guiltExtra = 0;
if (process.env.KHUX_MEDALS_ALL === '1' && medals.some((m) => m.medalId === 90085) && medals.some((m) => m.medalId === 90156)) {
  const extra = guilt.extraMedalRows(medals);
  medals.push(...extra.rows);
  Object.assign(medals.find((m) => m.medalId === 90085), extra.mickeyAPatch);
  guiltExtra = extra.rows.length;
}
// medals that event rewards name and our master lacks (medal-restored.js, Events Part 2: SP Chip & Dale 6★ 90346; Events
// Part 3: Riku & Moogle 6★ 90296), a clone of a sibling row; only when their art is in the medal package (medal_gen\files
// next to medal_map.json)
if (require('./medal-restored').RESTORED.every((r) => medals.some((m) => m.medalId === r.sibling))) {
  const restored = require('./medal-restored').restoredMedalRows(medals, path.join(path.dirname(MEDAL_MAP_PATH), 'files'));
  medals.push(...restored.rows);
  console.log(`medal-restored: +${restored.rows.length} (${restored.rows.map((m) => m.medalId).join(', ') || '-'})`
    + (restored.skipped.length ? `; without art in the medal package, not added: ${restored.skipped.join(', ')}` : ''));
}
// Supernova (supernova.js): Dual Meow Wow [SAB LV 7/8/9] e Evolve verso SN/SN+/SN++ con le medaglie
// richieste della khuxwiki (5 copie della stessa 7★, o 5 Dual Meow Wow)
const supernova = require('./supernova');
let snEvolve = { applied: 0, missing: 0 };
let meowAdded = 0;
if (process.env.KHUX_MEDALS_ALL === '1') {
  const meow = supernova.meowRows(medals, guilt.BROOM_ID);
  medals.push(...meow);
  meowAdded = meow.length;
  try {
    const wiki = JSON.parse(fs.readFileSync(process.env.KHUX_WIKI_ALL || 'D:\\Progetto_Restauro_KH_UX\\wiki\\wiki_all.json', 'utf8'));
    snEvolve = supernova.applyEvolveRules(medals, supernova.evolveRules(wiki), ROBO);
  } catch { console.warn('wiki_all.json assente: Evolve delle Supernova senza medaglie richieste'); }
}
// Evolve 6★ -> 7★ con 5 Blue Fairy dello stesso tier (blue-fairy.js)
const blueFairy = require('./blue-fairy');
let fairyAdded = 0, fairyEvolve = 0;
if (process.env.KHUX_MEDALS_ALL === '1') {
  const fairies = blueFairy.blueFairyRows(medals, guilt.BROOM_ID);
  medals.push(...fairies);
  fairyAdded = fairies.length;
  fairyEvolve = blueFairy.applyBlueFairyEvolve(medals);
}
// Evolve with the required medals of the khuxwiki (I-205, evolve-wiki.js): Fantasia Mickey B upgrades (SN++),
// {{Evo}} combinations and copies, only on rows that already evolve; original SE materials stay
let wikiEvolve = { changes: [], report: [] };
if (process.env.KHUX_MEDALS_ALL === '1') {
  try {
    const wiki = JSON.parse(fs.readFileSync(process.env.KHUX_WIKI_ALL || 'D:\\Progetto_Restauro_KH_UX\\wiki\\wiki_all.json', 'utf8'));
    wikiEvolve = require('./evolve-wiki').applyWikiEvolve(medals, wiki);
  } catch { console.warn('wiki_all.json missing: Evolve without the khuxwiki required medals (I-205)'); }
}
// BGM Medals (medal_bgm.json): bgm = id del suono audio/<id>.akb, suonato nel dettaglio
// della medaglia; stesso nome = righe 6★ e 7★. Nomi della wiki «(EX)» = «[EX]» del master.
const MEDAL_BGM = JSON.parse(fs.readFileSync(path.join(__dirname, 'medal_bgm.json'), 'utf8')).medals;
const bgmKey = (s) => String(s).toLowerCase().replace(/\(ex(\+?)\)/, '[ex$1]').replace(/[^a-z0-9[\]+&]/g, '');
const bgmByName = new Map(Object.entries(MEDAL_BGM).map(([n, id]) => [bgmKey(n), id]));
// Supernova (SN/SN+/SN++ - X, Supernova - X): il brano della medaglia base X (decisione dell'utente 16-10; nell'originale
// e' documentata solo Supernova - Sephiroth)
let bgmRows = 0;
for (const m of medals) {
  const base = String(m.name).replace(/^(SN\+{0,2}|Supernova) - /, '');
  const id = bgmByName.get(bgmKey(m.name)) || bgmByName.get(bgmKey(base)) || bgmByName.get(bgmKey(base.replace(/ A$/, '')));
  if (id) { m.bgm = id; bgmRows++; }
}
// Cid: khuxwiki «max 20 riduzioni dalla 2.0.0»: le 6★/7★ d'attacco con cost - minCost = 10
// scendono di 20 (Cid 10 x2); upperCost di userMedal arriva fino a cost - minCost
for (const m of medals) if (m.type === 1 && m.rare >= 6 && m.cost - m.minCost === 10) m.minCost = m.cost - 20;
// Optimize del Level Up (I-090): il client sceglie i materiali solo tra le medaglie con
// autoEnhance != 0 e type 2/4/5 (maschera 0x34), poi le filtra per
// i parametri spuntati (materialExp, enhanceAttack/Defense/Cost/Guilt). Il formato vecchio non ha
// autoEnhance (tutte 0 = «No Medals» ovunque): vale 1 sulle medaglie di supporto impilabili
// (unk_1116 -> validPack) di quei tipi, cioe' Huey/Dewey/Louie e HDL (2), Chip/Dale/Magic Mirror
// (4), Cid/Cid 5/Cid 10 (5); restano fuori le Scrooge (type 2, unk_1116 0), come nell'originale
// (Reddit: Optimize non usa le Scrooge). Valori originali non disponibili: regola ricostruita.
for (const m of medals) m.autoEnhance = m.validPack && [2, 4, 5].includes(m.type) ? 1 : 0;

// Medaglia 1: il client, se non trova una medaglia, ripiega sulla medaglia 1;
// senza riga va in crash (es. «Begin» su una missione). Segnaposto:
// copia della prima medaglia del file dei valori, con medalId 1.
if (medals.length && !medals.some((m) => m.medalId === 1)) {
  medals.push(Object.assign({}, medals[0], { medalId: 1 }));
}
// La medaglia 1 («空き») e' la Stock Medal dell'originale: occupa gli slot vuoti del deck e
// gioca il turno (reference\empty_slot). Il 5.0.1 le da' l'immagine 90041, che e' Qui: 90000 =
// medaglia grigia col cuore di recon/tools/make_stock_medal.py (I-075).
const STOCK_IMAGE = 90000;
for (const m of medals) {
  if (m.medalId !== 1) continue;
  for (const k of ['imageId', 'thumbId', 'cutinId', 'artId', 'displayId']) m[k] = STOCK_IMAGE;
}

// 3000: oltre, l'HUD allunga l'arco dell'HP e carica texture (Avatar_Circle_01/06,
// Avatar_Side_0N) che non sono in nessun pacchetto: crash.
const hp = Number(process.env.KHUX_PLAYER_HP || 3000);

// enemy: alle righe della 5.0.1 (import-master.js, 12 nemici) si aggiungono i nemici veri
// che mancano (665; cinque livelli invece di sei, come gran parte delle righe 5.0.1).
// Molti non hanno grafica nelle risorse (HANDOFF, «Mappe generate»): conta solo per le
// mappe che li usano.
let enemies = null;
const enemyOltre = require('./make-enemy-oltre');
const realEnemies = realTable('enemy');
if (realEnemies) {
  enemies = JSON.parse(fs.readFileSync(path.join(OUT, 'enemy.json'), 'utf8'));
  // WW names of rows ours got wrong (enemy-name-fix.js: 11020 Mega-Shadow, 11021 Gigas Shadow), before any name lookup
  require('./enemy-name-fix').applyEnemyNameFix(enemies);
  const have = new Set(enemies.map((e) => e.enemyId));
  for (const r of realEnemies) if (!have.has(r.enemyId)) enemies.push(fromReal('enemy', r));
  // buff e stati iniziali delle righe gia' presenti come la riga vera (enemy-start-state.js, I-207)
  console.log(`enemy: buff/stati iniziali riallineati su ${require('./enemy-start-state').applyStartState(enemies, realEnemies)} righe`);
  // nemici degli stage JP delle missioni 526-979 (make-enemy-oltre.js): le righe di un giro precedente via, si
  // rigenerano sotto, dopo la scelta della grafica delle basi
  enemyOltre.strip(enemies, enemyOltre.defaultSources().missing);
}

// Grafica dei nemici: lwf/character/enemy/<displayId>/wait/ esiste solo per 6 nemici KHUX
// (1 Shadow, 6 Soldier, 8 Nosy Mole, 17 Armored Knight, 37 Dire Plant, 1020 Mega-Shadow)
// e per le serie di Dark Road (5001-5086, 7001-7005, 8001-8022, nomi non noti). Un nemico
// senza grafica fa andare in crash l'avvio della missione (missione 8, Large Body): gli si
// da' la grafica di un sostituto. Nome, statistiche, abilita' restano i suoi. Prima la
// tabella esplicita (sostituti somiglianti, da completare identificando le serie di Dark
// Road), poi per taglia. Il displayId originale resta in enemy_display_orig.json, cosi' la
// sostituzione si ricalcola quando arrivano grafiche nuove.
const DISPLAY_SUBSTITUTE = {
  // Yellow Opera: la grafica di Dark Road 5075 («TopOperaY») non ha l'animazione move e il campo
  // va in crash (missioni zoo); il Soldier come nella missione 7
  3: 6,
  7: 17, // Large Body -> Armored Knight (grande, a terra)
};
let displaysSubstituted = 0, showsSubstituted = 0, attacksAdded = 0, displaysDarkRoad = 0;
let displaysJp = 0, showsRestored = 0;
// grafiche originali recuperate (make_jp_enemies.py -> pacchetto statico enemy_gen,
// docs/notes/battaglia.md#nemici-jp): le cartelle lwf/character/enemy/<displayId>/ e gli effetti
// show_effect<N> di enemy_gen\files contano come serviti. Il pacchetto deve stare nella versione
// installata (build-resources.ps1 senza -NoEnemies); senza: KHUX_NO_ENEMY_GEN=1
const ENEMY_GEN = process.env.KHUX_NO_ENEMY_GEN ? null
  : path.join(process.env.KHUX_ENEMY_GEN || 'D:\\Progetto_Restauro_KH_UX\\enemy_gen\\files', 'lwf', 'character', 'enemy');
const enemyGenDir = (sub) => (ENEMY_GEN && fs.existsSync(path.join(ENEMY_GEN, sub)) ? fs.readdirSync(path.join(ENEMY_GEN, sub)) : []);
const drawnJp = new Set(enemyGenDir('').filter((n) => /^\d+$/.test(n) && fs.existsSync(path.join(ENEMY_GEN, n, 'wait', 'wait.lwf'))).map(Number));
const showsJp = new Set(enemyGenDir('show_effect_fla').map((n) => /^show_effect(\d+)$/.exec(n))
  .filter((m) => m && fs.existsSync(path.join(ENEMY_GEN, 'show_effect_fla', m[0], m[0] + '.lwf'))).map((m) => Number(m[1])));
const DR_MAP_PATH = path.join(ROOT, 'recon', 'tools', 'enemy_display_map.json');
const DR_MAP = process.env.KHUX_NO_DARKROAD || !fs.existsSync(DR_MAP_PATH) ? {} : JSON.parse(fs.readFileSync(DR_MAP_PATH, 'utf8'));
const namesFile = process.env.KHUX_RESOURCE_NAMES || 'D:\\Progetto_Restauro_KH_UX\\resource_data\\names_v4.tsv';
if (enemies && fs.existsSync(namesFile)) {
  // grafiche servite: nomi delle risorse + enemy_gen (make-enemy-oltre.js drawnDisplays, la usa anche lui)
  const drawn = enemyOltre.drawnDisplays(namesFile, drawnJp);
  const origPath = path.join(OUT, 'enemy_display_orig.json');
  const orig = fs.existsSync(origPath) ? JSON.parse(fs.readFileSync(origPath, 'utf8')) : {};
  for (const e of enemies) {
    if (!(e.enemyId in orig)) orig[e.enemyId] = e.displayId;
    const d = orig[e.enemyId];
    // solo la grafica dei nemici KHUX: le serie di Dark Road (5001+) hanno altre animazioni
    if (drawn.has(d) && d < 5000) { e.displayId = d; if (drawnJp.has(d)) displaysJp++; continue; }
    // grafica equivalente di Dark Road riconosciuta per nome (recon/tools/enemy_display_map.json,
    // confronto visivo; confidenza alta o media). Dark Road non ha l'animazione move: la
    // ricostruisce make_enemy_moves.py (copia di wait) nel pacchetto generato
    const dr = DR_MAP[e.name];
    if (dr && dr.confidence !== 'bassa' && drawn.has(dr.displayId)) { e.displayId = dr.displayId; displaysDarkRoad++; continue; }
    const sub = DISPLAY_SUBSTITUTE[d];
    e.displayId = sub && drawn.has(sub) ? sub : (e.height >= 200 ? 17 : 1);
    displaysSubstituted++;
  }
  fs.writeFileSync(origPath, JSON.stringify(orig));
  // nemici delle missioni 526-979 (make-enemy-oltre.js): cloni delle basi, ora col displayId servito, o grafica della
  // famiglia se servita; prima di abilita', comparsa e make-story-oltre.js (obiettivi «Defeat X»)
  enemyOltre.addRows(enemies, { ...enemyOltre.defaultSources(), drawn, sourcesOut: enemyOltre.SOURCES_PATH });
  // original moves of the rows copied from another creature (guest allies, family clones; private file, I-261)
  const motion = require('./enemy-motion-fix');
  const movesSrc = motion.readOriginalMoves();
  const movesRestored = motion.applyOriginalMoves(enemies, movesSrc);
  // abilita' dei nemici: enemyAttack della 5.0.1 ha 13 righe, i nemici veri ne citano centinaia (skillId,
  // urgencySkillId): le mancanti da enemy-attack-fix.js addMissing
  const attPath = path.join(OUT, 'enemyAttack.json');
  const attBasePath = path.join(OUT, 'enemyAttack_base.json');
  const atkFix = require('./enemy-attack-fix');
  if (fs.existsSync(attPath)) {
    if (!fs.existsSync(attBasePath)) fs.copyFileSync(attPath, attBasePath);
    const atts = JSON.parse(fs.readFileSync(attBasePath, 'utf8'));
    attacksAdded += atkFix.addMissing(atts, enemies);
    // righe originali (stati alterati, potenza, buff) dai dati di thethiny: enemy-attack-fix.js
    const origAtt = atkFix.readOrig(undefined, [...require('./make-event-enemies').attackRows(), ...motion.attackRows(movesSrc)]);
    atkFix.applyEnemyAttacks(atts, origAtt, undefined, motion.motionOkAttacks(enemies, movesSrc));
    fs.writeFileSync(attPath, JSON.stringify(atts));
    // contatori e assorbimento dei nemici 526-979 (enemy-mechanics.js, I-207), con gli attacchi gia' completi
    const mech = require('./enemy-mechanics');
    console.log('enemy-mechanics:', JSON.stringify(mech.applyMechanics(enemies, atts, mech.readTable())));
    // the original rows win over the counters rebuilt from the wiki (donor 10249/10271/160110233: same values, real moves)
    motion.applyOriginalMoves(enemies, movesSrc);
    // story 526-979 counters and their moves from the donated 2021 WW master (enemy-counters-2021.js, I-207, user 27-11):
    // leading elements only; a move whose animation is not served stays suspended; private donor folder, absent = no change
    const c21 = require('./enemy-counters-2021');
    console.log(c21.summary(c21.applyDonorCounters(enemies, atts, c21.readDonor(),
      c21.defaultOptions(enemies, [...origAtt, ...(mech.readTable().rows || [])]))));
    // special-attack moves (attackMotion 2) of models without atkSp: own moves or plain copies (enemy-motion-fix.js, I-261)
    // safety net only on request (KHUX_ENEMY_PLAIN_SP=1): the real fix is the missing atkSp textures (I-261)
    const plainOn = /^(1|on|true|yes)$/i.test(String(process.env.KHUX_ENEMY_PLAIN_SP || ''));
    const atkSp = motion.atkSpModels(namesFile, ENEMY_GEN);
    console.log(motion.summary(movesRestored, plainOn ? motion.applyMotionFix(enemies, atts, atkSp) : { plain: [], added: [] }),
      `; rows with a special attack their model lacks: ${motion.missingMotions(enemies, atts, atkSp).length}`);
    fs.writeFileSync(attPath, JSON.stringify(atts)); // con le righe nuove delle mosse a 0
  }
  // status ailment rows (the WW master has none: paralysis on the player crashed the client, I-273): badstatus-fix.js
  console.log('badstatus-fix:', JSON.stringify(require('./badstatus-fix').fixFolder(OUT)));
  // effetto di comparsa: lwf/character/enemy/show_effect_fla/show_effect<showSwf>/ (nelle
  // risorse 1-4, 100, 501-506, 1000). Se manca (es. 5, 8, 15, 103) il campo va in crash
  // all'avvio della missione (missioni zoo): quello dello Shadow (show, showSwf, frame)
  const shows = new Set();
  for (const line of fs.readFileSync(namesFile, 'utf8').split('\n')) {
    const m = /^lwf\/character\/enemy\/show_effect_fla\/show_effect(\d+)\//.exec(line);
    if (m) shows.add(Number(m[1]));
  }
  for (const n of showsJp) shows.add(n);
  const shadow = enemies.find((e) => e.enemyId === 80001);
  // enemy.json e' anche l'ingresso: le righe vere sostituite in una corsa precedente hanno gia' i
  // valori dello Shadow. Se l'effetto originale (riga vera) ora c'e' (enemy_gen), torna quello
  const SHOW_KEYS = ['show', 'showSwf', 'showFrame', 'hideFrame'];
  const realById = new Map((realEnemies || []).map((r) => [r.enemyId, r]));
  for (const e of enemies) {
    const r = realById.get(e.enemyId);
    if (r && shadow && e !== shadow && r.showSwf !== e.showSwf && shows.has(r.showSwf) &&
        SHOW_KEYS.every((k) => e[k] === shadow[k])) {
      for (const k of SHOW_KEYS) e[k] = r[k];
      showsRestored++;
    }
    if (!shows.has(e.showSwf) && shadow) {
      Object.assign(e, { show: shadow.show, showSwf: shadow.showSwf, showFrame: shadow.showFrame, hideFrame: shadow.hideFrame });
      showsSubstituted++;
    }
  }
} else if (enemies) {
  // senza i nomi delle risorse niente scelta della grafica: i cloni tengono il displayId della base
  enemyOltre.addRows(enemies, { ...enemyOltre.defaultSources(), drawn: new Set(), sourcesOut: enemyOltre.SOURCES_PATH });
}

const players = [];
const realPlayers = realTable('player');
if (realPlayers) {
  // livelli veri (soglie di Lux cumulative, AP, costo del deck, Lux medal, HP 3000-3530: le texture dell'arco
  // dell'HP oltre 3000, Avatar_Circle_01/06 e Avatar_Side_01-04, sono nel pacchetto dal 19-10, I-032).
  // rewardId a 0: le righe di premio dei livelli non sono nella nostra tabella reward.
  for (const r of realPlayers) players.push(Object.assign(blank('player'), r, { rewardId: 0 }));
  // anche il livello 0 (vedi sotto)
  players.unshift(Object.assign(blank('player'), players[0], { lv: 0, needExp: 0 }));
} else {
  // anche il livello 0: la barra dell'EXP dopo /stage/clear legge le righe
  // lv e lv+1 della tabella e va in crash se una manca.
  for (let lv = 0; lv <= 99; lv++) {
    players.push(Object.assign(blank('player'), {
      lv, needExp: Math.max(lv - 1, 0) * 100, luxMedal: 0, ap: 10 + lv, cost: 5 + lv, hp: hp + Math.max(lv - 1, 0) * 20, rewardId: 0,
    }));
  }
}

// reward: premi dei forzieri e dei nemici. Una riga ha fino a 4 premi (type/id/num/
// odds); il client tiene quelli il cui tipo compare, nella stessa posizione, in
// dropItemTypeIds di /stage/start (server.js). Tipi: 4 monete,
// 8 CP (Attack Prize: barra degli speciali), 9 HP; 5 = materiale (id della tabella
// material: nel forziere non funziona, resta vuoto; dal nemico e' il sacchetto argento).
// Le righe usate vengono dalle mappe (server/game_data/stage_poi.json, generato da
// recon/tools/stage_poi.py): per i forzieri la terza colonna del record, per i nemici
// la settima (di solito 1; il primo nemico di ogni mappa ne ha una sua, es. 80002, e
// senza riga il client va in crash). Contenuti e quantita' sono nostri, per riga del forziere:
// CHEST_PRIZES (KHUX_CHEST_TYPE/KHUX_CHEST_CP cambiano il premio predefinito).
const rewardRow = (rewardId, prizes) => Object.assign(blank('reward'), {
  rewardId, validReward: 1,
  display: prizes.map((p) => p.display || 1), type: prizes.map((p) => p.type), id: prizes.map((p) => p.id || 0),
  assignSkillType: prizes.map(() => 0), assignSkillId: prizes.map(() => 0), assignSkillLv: prizes.map(() => 0),
  num: prizes.map((p) => p.num), odds: prizes.map((p) => p.odds || 10000),
});
const CHEST_DEFAULT = { type: Number(process.env.KHUX_CHEST_TYPE || 8), num: Number(process.env.KHUX_CHEST_CP || 10000) };
// Righe dei forzieri riconosciute confrontando le mappe con i tesori di khuxwiki
// (InfoQuestKHUX, {{TC|codice}}) nelle missioni 1-6: 81 = Attack Prize medio (a2), 80 =
// Attack Prize piccolo (a1, o barile «ba»), 90 = barile con HP (bh), 1 = barile vuoto (b;
// la 1 e' anche la riga predefinita dei nemici). Le quantita' sono nostre.
const CHEST_PRIZES = {
  81: CHEST_DEFAULT,              // a2
  80: { type: 8, num: Math.round(CHEST_DEFAULT.num / 2) }, // a1
  90: { type: 9, num: 500 },      // bh
  1: null,                        // b: vuoto
};
const ENEMY_PRIZE = {
  type: Number(process.env.KHUX_ENEMY_DROP_TYPE || 5),
  id: Number(process.env.KHUX_ENEMY_DROP_ITEM || 13), num: Number(process.env.KHUX_ENEMY_DROP_NUM || 1),
};
// KHUX_STAGE_POI_EXTRA: altri file nello stesso formato (separati da ';'), es. il POI degli stage
// originali importati (D:\Progetto_Restauro_KH_UX\stage_gen\orig_stages\stage_poi_orig.json, da
// recon/tools/stage_poi.py --dir): per ogni stage sostituiscono stage_poi.json, cosi' le righe reward
// dei loro nemici e forzieri esistono prima ancora di unire quel file a server/game_data (senza riga
// il client va in crash dopo /stage/start). Le righe in piu' non danno fastidio agli altri stage.
let poi = {};
try {
  poi = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'stage_poi.json'), 'utf8'));
} catch {
  console.warn('stage_poi.json assente: solo le righe del Prologue');
  poi = { 1010: { chests: [{ uid: 18, reward: 81 }], enemies: [{ reward: 80001 }] } };
}
for (const extra of (process.env.KHUX_STAGE_POI_EXTRA || '').split(';').filter(Boolean)) {
  Object.assign(poi, JSON.parse(fs.readFileSync(extra, 'utf8')));
}
// the event maps' POI keys and reward rows belong to make-events.js (game_data/events.json `own.poi` / `own.reward` of its last
// run): it writes the original drop rows and merges the POI itself later in this run, so they are left out here (no generic rows)
let eventOwn = {};
try { eventOwn = JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'events.json'), 'utf8')).own || {}; } catch { /* no events yet */ }
for (const k of eventOwn.poi || []) delete poi[k];
const eventRewardIds = new Set(eventOwn.reward || []);
// Events Part 10b: the drop rows of the generated event maps (game_data/event_gen_maps.json member reward / targetReward, genDrops)
// are make-events.js's too, also before its first run that serves them (the POI of a just-built map names them already)
try {
  for (const e of JSON.parse(fs.readFileSync(path.join(__dirname, 'game_data', 'event_gen_maps.json'), 'utf8'))) {
    // only the calibrated-drop band (2316000+, build_hole.py): a story row id named there is never taken away from the story POI
    for (const m of [...(e.enemies || []).flat(), ...(e.targetWith || [])]) if (m.reward >= 2316000) eventRewardIds.add(m.reward);
    if (e.targetReward >= 2316000) eventRewardIds.add(e.targetReward);
  }
} catch { /* no generated event maps */ }
// I-344 Part G (30-11): a generated event map's POI (written into stage_poi.json by gen_story_maps.py at the resources build) can name
// ORIGINAL drop rows (genDrops.original, below the calibrated band) before make-events.js serves the quest: a row named only by
// event stage keys (event_config.json stageBase and up) is make-events.js's, never a generic row here (a generic row there made the
// next run hold the October 2016 quests: «reward rows missing, held by other contents»)
try {
  const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'event_config.json'), 'utf8')).stageBase;
  if (Number.isInteger(base)) {
    const byEvent = new Set(), byOther = new Set();
    for (const [k, s] of Object.entries(poi)) {
      const ids = [...(s.enemies || []).map((e) => e.reward), ...(s.chests || []).map((c) => c.reward)];
      for (const r of ids) (Number(k) >= base ? byEvent : byOther).add(r);
    }
    for (const r of byEvent) if (r !== 1 && !byOther.has(r)) eventRewardIds.add(r);
  }
} catch { /* no event config */ }
// rows 970000-979999 are the drops of the Special quests (enemies and the CP chests of the training map):
// make-special.js writes them (at the end), not here; the event rows (eventRewardIds) are make-events.js's
const specialRow = (r) => (r >= 970000 && r <= 979999) || eventRewardIds.has(r);
const chestRewards = new Set(Object.values(poi).flatMap((s) => s.chests.map((c) => c.reward)).filter((r) => !specialRow(r)));
const enemyRewards = new Set([1, ...Object.values(poi).flatMap((s) => s.enemies.map((e) => e.reward))
  .filter((r) => !specialRow(r))]);
const realRewards = new Map((realTable('reward') || []).map((r) => [r.rewardId, r]));
// The 1.1.3 rows above are the 2016 drops (Mythril Stone/Gem/Crystal, then still in use). The live master of ~mid-2021 (donated by
// the ReLux Team, verified 22-11: 1055 rows identical to 1.1.3, the Mythril prizes replaced by Moogle 3/Moogle 5/Louie 6, community
// sheet «Medal Farming Locations» agrees) holds the end-of-service drops: its story enemy and chest rows win (private extract,
// KHUX_REWARD_2021; without it the 2016 rows stay). Credited to the ReLux Team.
const REWARD_2021 = process.env.KHUX_REWARD_2021 || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\reward_story_2021.json';
try {
  for (const r of JSON.parse(fs.readFileSync(REWARD_2021, 'utf8')).rows) realRewards.set(r.rewardId, r);
} catch { console.warn(`reward: ${REWARD_2021} not readable, story drops from the 1.1.3 master (2016)`); }
const rewards = [];
for (const id of [...new Set([...chestRewards, ...enemyRewards])].sort((a, b) => a - b)) {
  // posizione 0 il premio del nemico, posizione 1 quello del forziere (se la riga e'
  // di entrambi, come la 1): server.js manda a ciascuno il tipo nella sua posizione
  const prizes = [];
  // enemies: the ORIGINAL drop row when the master has one (user 22-11: 414 story rows drop medals and Mythril materials with
  // their odds and display, e.g. 10110 = four 1-2★ medals at 1.5-3.2%); the generic material only where no row survived
  // a row named by enemies AND chests (45 rows 900xxx of the JP story maps, 06-12-2026: Q121's large chest gave nothing) is the same
  // original row for both: the enemy drops it, the chest holds it (server.js keeps a material out of a chest)
  const realEnemy = enemyRewards.has(id) && id !== 1 ? realRewards.get(id) : null;
  const realDrops = realEnemy && realEnemy.validReward > 0
    ? realEnemy.type.slice(0, realEnemy.validReward).map((t, i) => ({ type: t, id: realEnemy.id[i], num: realEnemy.num[i], odds: realEnemy.odds[i], display: realEnemy.display[i] }))
    : null;
  if (realDrops && realDrops.length && realDrops.every((p) => [3, 5].includes(p.type))) { rewards.push(rewardRow(id, realDrops)); continue; }
  if (enemyRewards.has(id)) prizes.push(ENEMY_PRIZE);
  // forzieri: la riga vera se c'e' ed e' valida (es. 80 = CP 15.000, 81 = CP 30.000,
  // 90 = HP 1.400; la 1 non e' valida: barile vuoto). I-283 (tester 16-11): the original prize boxes of the story hold
  // medals (173 rows, e.g. 120 = 1★ 90011 always, 90021 at 64.75%, Mythril Stone 15%): the whole original row is kept, with
  // its odds and display, when it has a medal (3) or a Munny/CP/HP prize; the server rolls the odds at /stage/start and pays
  // the medals of the opened chests (a material, type 5, stays empty in a chest: server.js chestDropTypes)
  const real = realRewards.get(id);
  const realAll = real && real.validReward > 0 && !enemyRewards.has(id)
    ? real.type.slice(0, real.validReward).map((t, i) => ({ type: t, id: real.id[i], num: real.num[i], odds: real.odds[i], display: real.display[i] }))
    : null;
  const realChest = realAll && realAll.some((p) => [3, 4, 8, 9].includes(p.type))
    ? (realAll.some((p) => p.type === 3) ? realAll : realAll.filter((p) => [4, 8, 9].includes(p.type)))
    : null;
  if (chestRewards.has(id) && realChest && realChest.length) prizes.push(...realChest);
  else if (chestRewards.has(id) && CHEST_PRIZES[id] !== null) prizes.push(CHEST_PRIZES[id] || CHEST_DEFAULT);
  rewards.push(rewardRow(id, prizes));
}

// mypageBackground: sfondo della schermata principale. Il client cerca
// la riga del backgroundId di /mypage, o 150911 di default, e senza riga va
// in crash. La tabella non c'e' nella 5.0.1: una riga per ogni sfondo che ha grafica
// nelle risorse. La grafica si disegna SOLO dalle parti (validParts = quante, poi
// partsId/dataType/xPostion/yPostion/zSort): dataType 1 = lwf/home/<id>/<id>.png,
// 2 = lwf/home/<id>/<id>.lwf, 3 = img/home/<id>/<id>.plist. Con validParts 0 la home
// resta nera. Qui due parti: l'immagine di fondo (png, sotto) e l'animazione lwf
// (sopra: per 150911 l'acqua della fontana). Posizioni nostre (KHUX_BG_X/Y).
const bgX = Number(process.env.KHUX_BG_X || 0);
const bgY = Number(process.env.KHUX_BG_Y || 0);
// Seasonal plazas (I-233, docs/notes/home_profilo.md#seasonal-backgrounds): JP 4.3.1 folders lwf/home/<id>/
// (originals.tsv section 50); an id with a LWF-only layer (..12/..22) gets it as a third part above the plaza.
// The Dark Road world backgrounds 2-6/99 have only the LWF (no <id>.png): one part, dataType 2.
// /mypage chooses the id by date (server/home-plaza.js); startTime/endTime are not read by the client.
const plazaLayers = { 150911: [], 160211: [], 160311: [], 160911: [160912], 170911: [170912], 180911: [180912], 190911: [190912],
  200911: [200912], 161011: [], 161211: [], 161221: [161222], 161231: [], 170111: [] };
const backgrounds = [
  ...Object.entries(plazaLayers).map(([id, layers]) => ({ id: Number(id), parts: [Number(id), Number(id), ...layers], types: [1, 2, ...layers.map(() => 2)] })),
  ...[2, 3, 4, 5, 6, 99].map((id) => ({ id, parts: [id], types: [2] })),
].map(({ id, parts, types }, i) => Object.assign(blank('mypageBackground'), {
  id, backgroundId: id, sortId: i + 1,
  startTime: '2015-01-01 00:00:00', endTime: '2099-12-31 23:59:59',
  validParts: parts.length, partsId: parts, dataType: types,
  xPostion: parts.map(() => bgX), yPostion: parts.map(() => bgY), zSort: parts.map((_, k) => k),
}));

// burst: attacchi speciali. La 5.0.1 (e thethiny) ne ha 11 righe, mentre le medaglie ne
// citano 480 in piu': senza riga il dettaglio di una medaglia va in crash (Donald 6★,
// burst 10146). Le righe importate restano la base (burst_base.json, copiata la prima
// volta); per ogni burstId mancante (famiglia = burstId / 10, livello = burstId % 10):
// - se la famiglia ha una riga, la si clona: nome «+k» (k = livello - 1) e +300 di potenza
//   per livello (come 10141 -> 10142); dal +2 maxEnhanceCount = livello - 2 e
//   basePowerPerEnforce come 10363/10364 (+300, +900, ...);
// - altrimenti modello per attributo della medaglia (animazione ed effetto di una riga
//   esistente: 1 Power 10091, 2 Speed 10363, 3 Magic 10141) con nome, gauge, bersaglio,
//   descrizione e moltiplicatore a 6★ (dmg6) dalla pagina khuxwiki della medaglia
//   (InfoMedal), se c'e'; altrimenti nome «Special Attack» e i valori del modello.
const burstBasePath = path.join(OUT, 'burst_base.json');
if (!fs.existsSync(burstBasePath)) fs.copyFileSync(path.join(OUT, 'burst.json'), burstBasePath);
const bursts = JSON.parse(fs.readFileSync(burstBasePath, 'utf8'));
const burstById = new Map(bursts.map((b) => [b.burstId, b]));
const wikiInfo = new Map();
try {
  const wiki = JSON.parse(fs.readFileSync(process.env.KHUX_WIKI_ALL || 'D:\\Progetto_Restauro_KH_UX\\wiki\\wiki_all.json', 'utf8'));
  for (const [title, text] of Object.entries(wiki)) {
    for (const m of text.matchAll(/\{\{InfoMedal([\s\S]*?)\n?\}\}/g)) {
      const f = Object.fromEntries([...m[1].matchAll(/\|(\w+)=([^|]*)/g)].map((x) => [x[1], x[2].trim()]));
      wikiInfo.set(f.name || title, f);
    }
  }
} catch { console.warn('wiki_all.json assente: attacchi speciali senza nomi'); }
const BURST_TEMPLATE = { 1: 10091, 2: 10363, 3: 10141 };
const tierPower = (b, p) => {
  const enh = Math.max(0, (b % 10) - 2);
  const per = [0, 1, 2, 3, 4].map((i) => (i < enh ? p + 300 * ((i + 1) * (i + 2) / 2) : 1));
  return { maxEnhanceCount: enh, displayPower: p, basePower: p, displayPowerPerEnforce: per, basePowerPerEnforce: per };
};
let burstsAdded = 0;
for (const m of medals) {
  const id = m.burstId;
  if (!m.validBurst || !id || burstById.has(id)) continue;
  const tier = id % 10;
  const kin = bursts.filter((b) => Math.floor(b.burstId / 10) === Math.floor(id / 10))
    .sort((a, b) => Math.abs(a.burstId - id) - Math.abs(b.burstId - id))[0];
  let row;
  if (kin) {
    const base = kin.name.replace(/ \+\d+$/, '');
    row = Object.assign({}, kin, { burstId: id, name: tier > 1 ? `${base} +${tier - 1}` : base },
      tierPower(id, kin.basePower + 300 * (tier - (kin.burstId % 10))));
  } else {
    const w = medals.filter((x) => x.burstId && Math.floor(x.burstId / 10) === Math.floor(id / 10))
      .map((x) => wikiInfo.get(x.name)).find(Boolean);
    const tpl = burstById.get(BURST_TEMPLATE[m.attribute] || 10141);
    const dmg6 = w && parseFloat(w.dmg6);
    const name = (w && w.spatk) || 'Special Attack';
    row = Object.assign({}, tpl, {
      burstId: id, motionId: tpl.motionId, effectId: tpl.effectId,
      name: tier > 1 ? `${name} +${tier - 1}` : name,
      description: (w && (w.spdesc6 || w.spdesc)) || tpl.description,
      gauge: w && w.gauge !== undefined && w.gauge !== '' && Number.isFinite(Number(w.gauge)) ? Number(w.gauge) : tpl.gauge,
      ...(attributeRule(w && (w.spdesc6 || w.spdesc)) ? { attribute: attributeRule(w && (w.spdesc6 || w.spdesc)) } : {}),
      target: w && /single/i.test(w.tar || '') ? 1 : tpl.target,
    }, tierPower(id, dmg6 ? Math.round(dmg6 * 10000) - 300 * (6 - tier) : tpl.basePower + 300 * (tier - 1)));
  }
  bursts.push(row);
  burstById.set(id, row);
  burstsAdded++;
}

// attacchi speciali delle medaglie di Roboloid: copia della riga del modello (animazioni,
// effetti) con nome, gauge, bersaglio e potenza propri
// gauge cost per special name from the khuxwiki «Special Attack» table (|'''[[Name]]''' then |gauge): Roboloid writes 0
// also when the cost is missing, so a 0 the table contradicts takes the table's value (bug report 21-12: 72 of 78
// families confirmed 0; Mighty STR P/S/M 4, Strength Boost S/M 2, Imitation Cost↓ I 1 were not 0)
const wikiGauge = new Map();
try {
  const page = JSON.parse(fs.readFileSync(process.env.KHUX_WIKI_ALL || 'D:\\Progetto_Restauro_KH_UX\\wiki\\wiki_all.json', 'utf8'))['Special Attack'] || '';
  for (const m of page.matchAll(/\|'''\[\[([^\]|]+)(?:\|[^\]]*)?\]\]'''\s*\n\|\s*(?:rowspan="\d+"\|)?\s*(\d+)\s*\n/g)) {
    if (!wikiGauge.has(m[1].trim())) wikiGauge.set(m[1].trim(), Number(m[2]));
  }
} catch { /* no wiki: Roboloid values as they are */ }
let gaugeFromWiki = 0;
for (const nb of newBursts) {
  const { _tpl, ...own } = nb;
  const wg = wikiGauge.get(String(own.name || '').replace(/ \+\d+$/, ''));
  if (own.gauge === 0 && wg > 0) { own.gauge = wg; gaugeFromWiki++; }
  const row = Object.assign({}, burstById.get(_tpl) || bursts[0], own);
  const at = bursts.findIndex((b) => b.burstId === own.burstId);   // gia' generata sopra: si sostituisce
  if (at >= 0) bursts[at] = row; else bursts.push(row);
}

// pallini dell'attacco speciale (userMedal.burstUpperNumber): le burst di Roboloid hanno
// maxEnhanceCount 0 e le 6★ di thethiny 4; khuxwiki per rarita' (3★ 1, 4★ 2, 5★ 3, 6★/7★ 5).
// Le potenze per pallino (basePowerPerEnforce/displayPowerPerEnforce, valori assoluti) si
// ricalcolano dalla potenza della riga come tierPower (+300, +900, ...): quelle copiate dal
// modello sono di un'altra medaglia (Roboloid: 68300 di base, 15000 per pallino).
const dotFix = guilt.burstDotFixes(medals, bursts);
for (const b of bursts) {
  const want = dotFix[b.burstId];
  if (want === undefined) continue;
  const per = (p) => [0, 1, 2, 3, 4].map((i) => (i < want ? p + 300 * ((i + 1) * (i + 2) / 2) : 1));
  Object.assign(b, { maxEnhanceCount: want, basePowerPerEnforce: per(b.basePower), displayPowerPerEnforce: per(b.displayPower) });
}

// buff/debuff degli speciali da Roboloid (burst-buffs.js, I-124); valori originali dalle righe
// burst di thethiny (data/burst.json, gia' in chiaro) dove la descrizione coincide
const ORIG_BURST = process.env.KHUX_ORIG_BURST || 'D:\\Progetto_Restauro_KH_UX\\external\\thethiny_2026-10-13\\KHUx-Server\\data\\burst.json';
const origBursts = fs.existsSync(ORIG_BURST) ? new Map(JSON.parse(fs.readFileSync(ORIG_BURST, 'utf8')).map((b) => [b.burstId, b])) : new Map();
const targetStats = require('./burst-target').applyBurstTargets(medals, bursts,
  (m) => ROBO_BY_ID.get(m.medalId >= 300000 ? m.medalId - 300000 : MEDAL_MAP[m.medalId]), origBursts);
console.log(`special attack targets: ${targetStats.orig} rows from the originals, ${targetStats.robo} from Roboloid, split ${JSON.stringify(targetStats.split)}`);
const buffStats = require('./burst-buffs').applyBurstBuffs(medals, bursts,
  (m) => ROBO_BY_ID.get(m.medalId >= 300000 ? m.medalId - 300000 : MEDAL_MAP[m.medalId]), origBursts);
// danno fisso (fixed-damage.js): Beast, KH II Yuffie, ... damageType 2 come le righe di thethiny
const fixedStats = require('./fixed-damage').applyFixedDamage(medals, bursts,
  (m) => ROBO_BY_ID.get(m.medalId >= 300000 ? m.medalId - 300000 : MEDAL_MAP[m.medalId]), origBursts);
console.log(`danno fisso: ${fixedStats.orig} righe da thethiny, ${fixedStats.robo} da Roboloid`);
// attacchi Supernova (supernova.js): una riga burst per medaglia SN, superBurstId sulla medaglia
const snBursts = supernova.supernovaBursts(medals, bursts, ROBO, require('./burst-buffs').buffFields);
bursts.push(...snBursts);
for (const b of snBursts) burstById.set(b.burstId, b);

// burst 0: le medaglie senza attacco speciale (supporto: Dewey, Fata Smemorina, validBurst 0)
// hanno burstId 0, e Optimize (valore di ogni medaglia posseduta per gli slot del
// keyblade) cerca la riga burst del burstId senza guardare validBurst: riga nulla, crash
// (banco 11 ottobre, Optimize su Treasure Trove). Riga vuota, tutti i campi a 0.
if (!burstById.has(0)) {
  const zero = (v) => (Array.isArray(v) ? v.map(zero) : typeof v === 'string' ? '' : 0);
  const row = Object.fromEntries(Object.entries(bursts[0]).map(([k, v]) => [k, zero(v)]));
  bursts.push(row);
  burstById.set(0, row);
}

// stage: i filmati prima/dopo la missione (beforeDramaId/afterDramaId) sono script
// img/light/SEQ/<id>.l o animazioni lwf/drama/<id>/. Se mancano dalle risorse il client va
// in crash avviando la missione (missione 8, filmati
// 1010201/1010301): si disattivano. Base intatta in stage_base.json (copiata al primo giro).
const stagePath = path.join(OUT, 'stage.json');
const stageBasePath = path.join(OUT, 'stage_base.json');
let servedDramas = new Set(); // dramas the resources serve (WW names + generated pack), for the 2021 split below
let stagesOut = null, dramasOff = 0, dramasTheater = 0, storyAdded = 0, submissionsFixed = 0;
const namesPath = process.env.KHUX_RESOURCE_NAMES || 'D:\\Progetto_Restauro_KH_UX\\resource_data\\names_v4.tsv';
if (fs.existsSync(stagePath) && fs.existsSync(namesPath)) {
  if (!fs.existsSync(stageBasePath)) fs.copyFileSync(stagePath, stageBasePath);
  const dramas = new Set();
  for (const line of fs.readFileSync(namesPath, 'utf8').split('\n')) {
    const m = /^(?:img\/light\/SEQ\/(\d+)\.l|lwf\/drama\/(\d+)\/)/.exec(line);
    if (m) dramas.add(Number(m[1] || m[2]));
  }
  // I-014: plus the generated pack (build-resources.ps1 -> stage_gen\files): the 1-525 SEQ dialogues and lwf cutscenes
  // import_story_dramas.py takes from the 2016 package. KHUX_GEN_PACK=<folder>, or 0 = WW names only
  const GEN_PACK = process.env.KHUX_GEN_PACK || 'D:\\Progetto_Restauro_KH_UX\\stage_gen\\files';
  const packIds = GEN_PACK === '0' ? new Set() : require('./story-drama-closing').packDramas(GEN_PACK);
  const packNew = [...packIds].filter((id) => !dramas.has(id)).length;
  for (const id of packIds) dramas.add(id);
  servedDramas = dramas;
  console.log(`stage: ${packNew} dramas served by the generated pack ${GEN_PACK === '0' ? '(off)' : GEN_PACK}`);
  stagesOut = JSON.parse(fs.readFileSync(stageBasePath, 'utf8'));
  // Missioni di storia di thethiny (stageBinId 1..525 = numero della missione) che la
  // 5.0.1 non ha. Campi assenti dal formato vecchio: id = numero, stageKind 1, gli altri
  // come le righe vere (hardmodeName strDummy, hardmodeComparison 1). Gli array a lunghezza
  // valida come nelle righe 5.0.1; stageBinId 0 come quelle. Mappe: gen_story_maps.py.
  const realStages = realTable('stage') || [];
  const have = new Set(stagesOut.map((s) => s.stageId));
  const theater = fs.existsSync(path.join(OUT, 'theater.json'))
    ? JSON.parse(fs.readFileSync(path.join(OUT, 'theater.json'), 'utf8')) : [];
  const maxMission = Number(process.env.KHUX_STORY_MAX || 525);
  for (const r of realStages) {
    if (!(r.stageBinId >= 1 && r.stageBinId <= maxMission) || r.stageId >= 100000 || have.has(r.stageId)) continue;
    const row = Object.assign(fromReal('stage', r), {
      id: r.stageBinId, stageBinId: 0, stageKind: 1, onlyDrama: 0, showIcon: 0, hideIcon: 0, noPartner: 0,
      validStopStage: 0, branchType: 0, disableContinue: 0, addLevel: 0, holdKeyblade: 0, hardmodeRequire: 0,
      hardmodeName: 'strDummy', hardmodeComparison: 1, hardmodeNum: 0, combinedSubmissionFlag: 0,
    });
    for (const [n, arrs] of [['validBeforeDrama', ['beforeDramaId', 'beforeDramaType']],
      ['validAfterDrama', ['afterDramaId', 'afterDramaType']]]) {
      for (const a of arrs) row[a] = (r[a] || []).slice(0, r[n]);
    }
    for (const a of ['clearGetItemType', 'clearGetItemId', 'clearGetAssignSkillType', 'clearGetAssignSkillId',
      'clearGetAssignSkillLv', 'clearGetItemNum']) row[a] = (r[a] || []).slice(0, r.validClearGetItem);
    // obiettivi «Defeat <nemico>» (submissionIdType 1) su nemici assenti dalla tabella enemy
    // (es. 99 nella 2170, 138 nella 2090): il client cerca la riga e va in crash.
    // Si ripuntano sullo Shadow (id 1) finche' quei nemici non si ricostruiscono
    if (enemies) {
      const known = new Set(enemies.map((e) => e.enemyId));
      row.submissionId = row.submissionId.map((id, i) => {
        if (row.submissionIdType[i] === 1 && id && !known.has(id)) { submissionsFixed++; return 1; }
        return id;
      });
    }
    stagesOut.push(row);
    storyAdded++;
  }
  // missioni «zoo» per provare i nemici (gen_story_maps.py, zoo_enemies): copie della 1050
  if (process.env.KHUX_ZOO === '1') {
    const tpl = stagesOut.find((s) => s.stageId === 1050);
    for (let n = 1; n <= Number(process.env.KHUX_ZOO_COUNT || 4); n++) {
      stagesOut.push(Object.assign(JSON.parse(JSON.stringify(tpl)), {
        stageId: 990000 + n, id: 9000 + n, name: `Zoo ${n}`, mapName: 'Fountain Square', worldId: 1,
        validBeforeDrama: 0, beforeDramaId: [], beforeDramaType: [], validAfterDrama: 0, afterDramaId: [],
        afterDramaType: [],
      }));
    }
  }
  // missioni «giro del mondo» (gen_story_maps.py, worldtour + recon/tools/world_links.json): una per
  // mondo con tutte le stanze del mondo nelle risorse collegate come nel grafo, stage 991000 + worldId.
  // Copie della 1050 (come le zoo); mondo, miniatura e musica dalla prima missione di storia del
  // mondo, se c'e'. Si avviano con save/smoke.json {"stageId": 99100N} (docs/notes/mappe_storia.md).
  if (process.env.KHUX_WORLDTOUR === '1') {
    const tpl = stagesOut.find((s) => s.stageId === 1050);
    const tours = [[1, 'Daybreak Town', 'Fountain Square'], [2, 'Dwarf Woodlands', 'Flower Glade'],
      [3, 'Wonderland', 'Fork in the Road'], [4, 'Agrabah', 'Bazaar'], [5, 'Olympus Coliseum', 'Coliseum Entrance'],
      [6, "Beast's Castle", 'Library: 1st Floor'], [7, 'Castle of Dreams', 'Path to the Chateau'],
      [8, 'Enchanted Dominion', 'Forest Depths']];
    for (const [w, name, mapName] of tours) {
      const ref = stagesOut.filter((s) => s.stageKind === 1 && s.worldId === w && s.stageId < 100000)
        .sort((a, b) => a.id - b.id)[0];
      const row = Object.assign(JSON.parse(JSON.stringify(tpl)), {
        stageId: 991000 + w, id: 9100 + w, name: `Tour ${name}`, mapName, useAp: 0,
        validBeforeDrama: 0, beforeDramaId: [], beforeDramaType: [], validAfterDrama: 0, afterDramaId: [],
        afterDramaType: [],
      });
      if (ref) {
        for (const k of ['worldId', 'thumbId', 'bgmField', 'bgmBattle', 'bgmBoss']) if (k in ref) row[k] = ref[k];
      }
      stagesOut.push(row);
    }
  }
  // tour v2 (I-116, recon/tools/gen_tours_v2.py, docs/notes/mappe_storia.md#tour-v2): un giro per zona sulle
  // porte originali dello schema dei mondi v2, stage 992000 + indice del mondo * 100 + zona. Righe dall'indice
  // tours.json del generatore: KHUX_TOURS_V2=1 (D:\Progetto_Restauro_KH_UX\stage_gen\tours_v2\tours.json) o
  // KHUX_TOURS_V2=<percorso>. Copie della 1050 come i tour 99100N; worldId dal tour (mondi di Ralph -> 1, non
  // sono nella tabella world), musica dalla prima missione del mondo; miniatura della stanza di partenza solo se
  // una missione della master ha lo stesso thumbId (immagine presente), altrimenti quella della prima missione.
  if (process.env.KHUX_TOURS_V2) {
    const p = process.env.KHUX_TOURS_V2 === '1'
      ? 'D:\\Progetto_Restauro_KH_UX\\stage_gen\\tours_v2\\tours.json' : process.env.KHUX_TOURS_V2;
    const tpl = stagesOut.find((s) => s.stageId === 1050);
    const index = JSON.parse(fs.readFileSync(p, 'utf8'));
    for (const t of index.tours) {
      if (have.has(t.stageId) || stagesOut.some((s) => s.stageId === t.stageId)) continue;
      const story = stagesOut.filter((s) => s.stageKind === 1 && s.worldId === t.worldId && s.stageId < 100000)
        .sort((a, b) => a.id - b.id);
      const ref = story[0];
      const row = Object.assign(JSON.parse(JSON.stringify(tpl)), {
        stageId: t.stageId, id: t.id, name: t.name, mapName: t.mapName, worldId: t.worldId, useAp: 0,
        validBeforeDrama: 0, beforeDramaId: [], beforeDramaType: [], validAfterDrama: 0, afterDramaId: [],
        afterDramaType: [],
      });
      if (ref) {
        for (const k of ['thumbId', 'bgmField', 'bgmBattle', 'bgmBoss']) if (k in ref) row[k] = ref[k];
      }
      if (story.some((s) => s.thumbId === t.thumbId)) row.thumbId = t.thumbId;
      stagesOut.push(row);
    }
  }
  // filmati: quelli assenti dalle risorse si cercano nel theater della versione finale
  // (righe con lo stesso stageId: i filmati della storia rifatti come lwf/drama/<id>)
  const storyClosing = require('./story-drama-closing');
  const overlayClosing = storyClosing.closingByStage();
  const theaterBy = new Map();
  for (const t of theater) {
    if (!t.validTheater || !t.stageId) continue;
    if (!theaterBy.has(t.stageId)) theaterBy.set(t.stageId, []);
    theaterBy.get(t.stageId).push(t);
  }
  for (const s of stagesOut) {
    for (const [flag, ids] of [['validBeforeDrama', 'beforeDramaId'], ['validAfterDrama', 'afterDramaId']]) {
      if (s[flag] && (s[ids] || []).some((id) => id && !dramas.has(id))) {
        // si tolgono solo gli id assenti: di solito i dialoghi (script SEQ 1xxxxxx), mentre i
        // filmati veri (lwf/drama 2xxxxxx, le missioni con la pellicola) ci sono quasi tutti
        const types = ids.replace('Id', 'Type');
        const keep = s[ids].map((id, i) => [id, (s[types] || [])[i] || 0]).filter(([id]) => id && dramas.has(id));
        // theater fallback for the openings only with cutscenes the row does not play after the clear: the theater
        // lists a quest's opening and closing cutscenes together (16-11-2026 tester report: Quests 34, 51, 73 played
        // their closing cutscene before the map, 51 and 73 twice)
        const closing = new Set((s.afterDramaId || []).slice(0, s.validAfterDrama));
        // I-333: nor with a cutscene the original overlay (drama_per_quest.json) lists as closing (Quest 34 played 2101101 first);
        // such a cutscene is served once, after the clear
        let rows = [];
        if (flag === 'validBeforeDrama' && !keep.length) {
          const op = storyClosing.theaterOpenings(s, theaterBy.get(s.stageId) || [], dramas, closing, overlayClosing.get(s.stageId));
          rows = op.rows;
          storyClosing.addClosing(s, op.closing);
        }
        if (keep.length) {
          s[ids] = keep.map((k) => k[0]);
          s[types] = keep.map((k) => k[1]);
          s[flag] = keep.length;
          dramasOff++;
        } else if (rows.length) {
          s[ids] = rows.flatMap((t) => t.dramaId);
          s[types] = rows.flatMap((t) => t.dramaType);
          s[flag] = s[ids].length;
          dramasTheater++;
        } else {
          s[flag] = 0;
          dramasOff++;
        }
      }
    }
    // I-333 on the openings kept (the restored I-014 dialogues too): never one the overlay lists as the quest's closing
    storyClosing.moveClosingAfter(s, overlayClosing.get(s.stageId));
  }
}

// tier solo sulle 6★/7★ e potenza degli speciali di Roboloid a pallini pieni (medal-power-fix.js)
const powerFix = require('./medal-power-fix');
const tiersOff = powerFix.tierFix(medals);
const powerStats = powerFix.burstPowerFix(bursts, { origBursts, medals,
  wikiInfo: powerFix.readWikiInfo(process.env.KHUX_WIKI_ALL || 'D:\\Progetto_Restauro_KH_UX\\wiki\\wiki_all.json'),
  multiOf: (id) => ROBO_BY_ID.get(id)?.Multi || ROBO_BY_ID.get(id)?.LowMulti });
console.log(`medal-power-fix: tier tolto a ${tiersOff} medaglie sotto le 6★; burst ${JSON.stringify(powerStats)}`);
// speciali a danno variabile «x a - b»: tipo, sp1/sp2 e displayMaxPower da thethiny o da Low/HighMulti (variable-power.js, I-189)
const varPower = require('./variable-power');
console.log('variable-power:', varPower.summary(varPower.variablePower(bursts, { origBursts, robo: ROBO_BY_ID, medals })));
// animazioni originali degli speciali, colpi = testo (burst-anim-fix.js)
const animFix = require('./burst-anim-fix');
console.log('burst-anim-fix:', JSON.stringify(animFix.applyBurstAnim(bursts, animFix.readMapping(), { origBursts, texts: true })));

fs.mkdirSync(OUT, { recursive: true });
if (stagesOut) fs.writeFileSync(stagePath, JSON.stringify(stagesOut));
// Imitation Medals (I-437): the deck position of the copied Medal, read from the attack's text
for (const b of bursts) b.imitation = require('./burst-imitation').imitationOffset(b.description);
for (const b of bursts) b.attributeChange = require('./burst-next-medal').nextMedalChange(b.description); // I-464
fs.writeFileSync(path.join(OUT, 'burst.json'), JSON.stringify(bursts));
fs.writeFileSync(path.join(OUT, 'mypageBackground.json'), JSON.stringify(backgrounds));
fs.writeFileSync(path.join(OUT, 'reward.json'), JSON.stringify(rewards));
// I-033 / I-169 (22-11): Puppies, Sea-Salt Ice Cream and Kyroo [SAB LV 7-10] were served as battle medals (type 1, stats,
// cost 12, a generated «Special Attack»); the 2021 live master (ReLux extract) has them as support medals: 120 type 6 (LV 1,
// no stats, cost 0, burst 0, the real flavor text; «Puppy #a - b» is «Puppies #a - b») and the 24 Kyroo type 10, the
// Subslot Medals of the Medal List filter. Its fields replace ours; ids, images and evolution materials stay ours
{
  const SUPPORT_2021 = process.env.KHUX_SUPPORT_MEDALS_2021
    || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\support_medals_2021.json';
  let rows = {};
  try { ({ rows } = JSON.parse(fs.readFileSync(SUPPORT_2021, 'utf8'))); } catch { console.warn(`medal: ${SUPPORT_2021} not readable, support medals stay generated`); }
  let n = 0;
  for (const m of medals) {
    const r = rows[`${m.name}|${m.rare}`]; // keyed by our name and rarity: some ids are renumbered after this step
    if (!r) continue;
    const { sourceId, ...fields } = r;
    Object.assign(m, fields);
    // I-169 (user 03-12): the Subslot Medals stack up to 99 as in the 2021 master (validPack 1; ver 3.4.3, notice 57832)
    if (m.type === 10) m.validPack = 1;
    n++;
  }
  console.log(`medal: ${n} support medals (Puppies, Sea-Salt Ice Cream, Kyroo SAB 7-10) from the 2021 master`);
}
// I-270 (tester 12-11, user 22-11): the Album card shows `flavor` under the picture; the medals added from Roboloid carried
// their special attack description there (2527 rows). The 2021 live master (ReLux extract) gives the real text («KINGDOM
// HEARTS (2002)» + the character line) by name, rarity and attribute: it replaces a flavor equal to the burst description
{
  const FLAVOR_2021 = process.env.KHUX_MEDAL_FLAVOR_2021
    || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\medal_flavor_2021.json';
  let rows = {};
  try { ({ rows } = JSON.parse(fs.readFileSync(FLAVOR_2021, 'utf8'))); } catch { console.warn(`medal: ${FLAVOR_2021} not readable, flavors stay`); }
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const burstDesc = new Map(bursts.map((b) => [b.burstId, norm(b.description)]));
  let n = 0, left = 0;
  for (const m of medals) {
    if (!norm(m.flavor) || norm(m.flavor) !== burstDesc.get(m.burstId)) continue;
    const f = rows[`${norm(m.name).toLowerCase()}|${m.rare}|${m.attribute}`];
    if (f) { m.flavor = f; n++; } else left++;
  }
  console.log(`medal: Album flavor of ${n} medals from the 2021 master (${left} still showing their special attack text)`);
}
// Evolve cost of the 6★ (user 22-11): the 2021 live master (ReLux extract, by SE id) where it has the medal (Cid 5000, KH 3D
// Sora/Riku/Meow Wow 80000), otherwise 160000 for every 6★ -> 7★ (the 2021 value of all of them); the 2017 rows had 99999
{
  const EVOLVE_MONEY_2021 = process.env.KHUX_EVOLVE_MONEY_2021
    || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\evolve_money_2021.json';
  let money2021 = {}, byName2021 = {};
  try { ({ rows: money2021, byName: byName2021 = {} } = JSON.parse(fs.readFileSync(EVOLVE_MONEY_2021, 'utf8'))); } catch { console.warn(`evolve: ${EVOLVE_MONEY_2021} not readable`); }
  const rareOf = new Map(medals.map((m) => [m.medalId, m.rare]));
  let n = 0;
  for (const m of medals) {
    if (m.rare !== 6 || !m.validEvolve) continue;
    // by SE id, else by exact name (Blue Fairy chain 3000..320000, Pence/Hayner/Olette B 80000: other ids in ours), else 6★ -> 7★
    const money = money2021[m.medalId % 1000000] ?? byName2021[m.name] ?? (rareOf.get(m.evolveId) === 7 ? 160000 : undefined);
    if (money !== undefined && m.evolveMoney !== money) { m.evolveMoney = money; n++; }
  }
  console.log(`evolve: cost of ${n} 6★ rows from the 2021 master`);
}
fs.writeFileSync(path.join(OUT, 'medal.json'), JSON.stringify(medals));
fs.writeFileSync(path.join(OUT, 'player.json'), JSON.stringify(players));
// Union Cross chat phrases (I-299, tester 22-11: «Chat Phrases» empty and the screen cannot be left): the MultiTalk table was
// removed from the 5.0.1 master, so it was empty here. The 280 worldwide phrases of the live master donated by the ReLux Team
// (private verified extract, KHUX_MULTITALK_2021; without it the table stays as it is). Credited to the ReLux Team.
{
  const MULTITALK_2021 = process.env.KHUX_MULTITALK_2021 || 'D:/Progetto_Restauro_KH_UX/private/donations/relux_2026-11/verified/multi_talk_2021.json';
  try {
    const rows = JSON.parse(fs.readFileSync(MULTITALK_2021, 'utf8')).rows;
    fs.writeFileSync(path.join(OUT, 'multiTalk.json'), JSON.stringify(rows));
    console.log(`multiTalk: ${rows.length} chat phrases (ReLux Team donation)`);
  } catch { console.warn(`multiTalk: ${MULTITALK_2021} not readable, chat phrases left as they are`); }
}
// adesivi della chat del party (stamp-table.js, I-210)
fs.writeFileSync(path.join(OUT, 'stamp.json'), JSON.stringify(require('./stamp-table').stampRows()));
// guiltProb (guilt della copia, «Special Attack Bonus»): intervalli della khuxwiki per tier, un
// valore ogni 1%, peso uniforme (medal-guilt.js guiltProbRows; prima vuota)
const guiltProb = guilt.guiltProbRows();
fs.writeFileSync(path.join(OUT, 'guiltProb.json'), JSON.stringify(guiltProb));
if (enemies) { require('./enemy-name-fix').applyEnemyNameFix(enemies); fs.writeFileSync(path.join(OUT, 'enemy.json'), JSON.stringify(enemies)); }
// Moogle Shop: moogleshop + shuffleskill 1-13 and the row windows (I-164, make-moogleshop.js); the patches below add the rest
require('./make-moogleshop').main(OUT);
// x3 [ex tres]: lsiGame (Classic Kingdom) + xtresMisc (I-391, make-xtres.js)
require('./make-xtres').main(OUT);
// Burst: medal 2, burst 11, shuffleskill 901/902 (make-guilt-burst.js)
require('./make-guilt-burst').patch(OUT);
// Pet: petRank, petSkill, medal.addPetPt (make-pet-tables.js)
require('./make-pet-tables').patch(OUT);
// Skill: tabella skill (25 vere di thethiny + le altre del wiki) e skillExp vera (make-skill-table.js, I-146)
require('./make-skill-table').patch(OUT);
// Base buff: addBase* della tabella burst dalle descrizioni «Medal STR/DEF ±N» (make-base-buff.js, I-155)
require('./make-base-buff').patch(OUT);
// effects missing in rows with the original text, from the 2021 table (burst-effects-2021.js, I-466)
require('./burst-effects-2021').patch(OUT);
// Renumbered medals (I-225, medal-renumber.js): the ids ending in 2/4 whose cut-in row id-1 is another medal take
// medal_renumber.json's id from here on (the patches below see the new ids; the banner catalogue is mapped when read)
const medalRenumber = require('./medal-renumber');
console.log('medal-renumber (medal rows):', JSON.stringify(medalRenumber.patch(OUT)));
// Boosted: righe a parte del master medal (groupId = normale) dalle voci enhance.boosted del catalogo
// dei banner (make-boosted-medals.js); dopo supernova, blue-fairy, guilt-burst e pet, che non le vedono
const gachaCatalog = path.join(__dirname, 'game_data', 'gacha_catalog.json');
if (fs.existsSync(gachaCatalog)) require('./make-boosted-medals').patch(OUT, gachaCatalog);
// Nova: addGuiltBurstLv/Max 1/5 sulle righe (e boosted) che un preset «guilt: max» puo' consegnare (I-149)
if (fs.existsSync(gachaCatalog)) require('./make-nova-rows').patch(OUT, gachaCatalog);
// Trait dalla fusione (I-084 A): shuffleSkillGroupId per nome (dopo le boosted) e ruota sugli 11 trait originali
// (dopo make-pet-tables, che ha i Special Trait da cui si copiano le righe 14-17)
require('./make-trait-groups').patch(OUT);
// Trait Medal (I-084 parte B): righe type 9 9.000.000+N e legame del pallino sulle linee (make-trait-medals.js)
require('./make-trait-medals').patch(OUT);
// Campaign Medals missing from the tables: 302016 Sora & Moogle B (Raid Board reward) and the four Moogle Jewel Medals (make-campaign-medals.js)
require('./make-campaign-medals').patch(OUT);
// Cost 999 on the non-battle Medals (EXP, sell, Boost, Cost, Evolve, Fantasia Mickey B; I-211, support-medal-cost.js)
require('./support-medal-cost').patch(OUT);
// Draw Points from selling (user decision 03-11): sellTicket = Tier on the Attack Medals of Tier >= 2, boosted copies included
// (make-sell-ticket.js); after every generator that adds medal rows
require('./make-sell-ticket').patch(OUT);
// Full artwork «Inspect» (I-237): imageCategory 2 + JP artId on the 55 art families and their boosted copies (medal-art.js);
// the pictures come from recon/tools/originals.tsv, so the resource build must carry them before this master is served
require('./medal-art').patch(OUT);
// Original LV 1 stats and max levels (7★ = LV 120) of the rows built with their maximum only (medal-level.js, I-476)
require('./medal-level').patch(OUT);
// Subslot bonus of a Tier 10 Medal (make-subslot-tier.js, I-475)
require('./make-subslot-tier').patch(OUT);
// Livelli Lux 302-999 ricostruiti e misc 100 = 999 (make-lux-levels.js, richiesta dell'utente 19-10)
require('./make-lux-levels').patch(OUT);
// Login bonus (I-176): Daily 100/100/200/200/300 e Total della 1.1.3 (make-login-bonus.js)
require('./make-login-bonus').patch(OUT);
// Special login bonuses (Events Part 9b): dated rows of the 2021 master + server-only login_specials.json (make-login-specials.js)
require('./make-login-specials').patch(OUT);
// Cut-in dello speciale (I-187): righe alias id-1 per le medaglie che finiscono in 2/4 senza la riga 1★/3★ (make-cutin-alias.js)
require('./make-cutin-alias').patch(OUT);
// Trofei di Bad Guy Breaker (I-009): material 61-63 Trophy NI/CS/CK, premi delle 880-915 qui sotto (make-trophy-materials.js)
require('./make-trophy-materials').patch(OUT);
// Missioni di storia 526-979 (I-009): 1.1.3 per 526-555, wiki + stage JP per le altre, 978 solo filmato (onlyDrama);
// dopo la tabella enemy (obiettivi «Defeat X») e stage.json scritti sopra. KHUX_STORY_OLTRE=0 lo spegne (make-story-oltre.js)
require('./make-story-oltre').patch(OUT);
// First-clear items of the story quests 1-979 from the 2021 live master (ReLux extract, I-281): late service raised the
// Jewels/munny and replaced the obsolete materials (Quest 25 Orichalcum -> Huey + Cid 10) with medals, as in the drop rows
// (REWARD_2021); 556-979 had them from the wiki. Only the clear item fields, matched on stageId and quest number; after the
// whole story (make-story-oltre), before Proud Mode, which sets its own. Credited to the ReLux Team.
{
  const STAGE_CLEAR_2021 = process.env.KHUX_STAGE_CLEAR_2021
    || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\stage_clear_2021.json';
  try {
    const by = new Map(JSON.parse(fs.readFileSync(STAGE_CLEAR_2021, 'utf8')).rows.map((r) => [r.stageId, r]));
    const p = path.join(OUT, 'stage.json');
    const stages = JSON.parse(fs.readFileSync(p, 'utf8'));
    let n = 0;
    for (const s of stages) {
      const r = s.stageKind === 1 && by.get(s.stageId);
      if (!r || r.id !== s.id) continue;
      for (const f of ['validClearGetItem', 'clearGetItemType', 'clearGetItemId', 'clearGetItemNum', 'clearGetAssignSkillType',
        'clearGetAssignSkillId', 'clearGetAssignSkillLv']) s[f] = Array.isArray(r[f]) ? [...r[f]] : r[f];
      n++;
    }
    fs.writeFileSync(p, JSON.stringify(stages));
    console.log(`stage: first-clear items of ${n} of ${by.size} story quests from the 2021 master`);
  } catch (e) { console.warn(`stage: ${STAGE_CLEAR_2021} not applied (${e.message}), first-clear items from the 2016 master / wiki`); }
  // The other story fields of the 2021 master (user 22-11): AP 0 on every story quest, names (Q183, Q351-362, Q434),
  // objectives, raidBoss, addLevel (quest level - 1), world/chapter/thumbnail/map name/hideIcon, holdKeyblade (Q920), no
  // title row on Q978 (its title is a first-clear item). Dramas: ours plus the 2021 ids our resources serve. The extract
  // (KHUX_STAGE_STORY_2021) already keeps ours where 2021 names a thumbnail we do not serve or an enemy we lack.
  // Worlds 9 and 109 (Cy-Bug Sector in 2021: Q941-942 and Q871-875, which we had under 13): rows copied from our row 13
  // (same CS prefix, bg_DB1 as the other Ralph worlds); row 13 stays, used by no story quest, for the original wipe_13.
  const STAGE_STORY_2021 = process.env.KHUX_STAGE_STORY_2021
    || 'D:\\Progetto_Restauro_KH_UX\\private\\donations\\relux_2026-11\\verified\\stage_story_2021.json';
  try {
    const src = JSON.parse(fs.readFileSync(STAGE_STORY_2021, 'utf8'));
    const by = new Map(src.rows.map((r) => [r.stageId, r]));
    const p = path.join(OUT, 'stage.json');
    const stages = JSON.parse(fs.readFileSync(p, 'utf8'));
    let n = 0;
    const split = [];
    for (const s of stages) {
      const r = s.stageKind === 1 && by.get(s.stageId);
      if (!r || r.id !== s.id) continue;
      for (const [k, v] of Object.entries(r)) {
        if (k !== 'stageId' && k !== 'id' && !/afterDrama/i.test(k)) s[k] = Array.isArray(v) ? [...v] : v;
      }
      // closing lists (34, 200, 350) merged with ours: the dialogues restored by I-014 stay (story-drama-closing.js)
      if (r.afterDramaId) require('./story-drama-closing').mergeAfter(s, r);
      // user 27-11: Quests 34, 200, 201 take the 2021 scene split of the overlay (drama_per_quest.json) when all its ids are served
      if (require('./story-drama-closing').applySplit2021(s, undefined, servedDramas)) split.push(s.id);
      n++;
    }
    fs.writeFileSync(p, JSON.stringify(stages));
    const wp = path.join(OUT, 'world.json');
    const worlds = JSON.parse(fs.readFileSync(wp, 'utf8'));
    const cs = worlds.find((w) => w.worldId === 13);
    for (const id of [9, 109]) if (cs && !worlds.some((w) => w.worldId === id)) worlds.push({ ...JSON.parse(JSON.stringify(cs)), worldId: id });
    fs.writeFileSync(wp, JSON.stringify(worlds));
    console.log(`stage: 2021 story fields on ${n} of ${by.size} quests (${JSON.stringify(src.stats)}); world rows ${worlds.map((w) => w.worldId).join(',')}; 2021 scene split on quests ${split.join(', ') || 'none'}`);
  } catch (e) { console.warn(`stage: ${STAGE_STORY_2021} not applied (${e.message})`); }
}
// Proud Mode (I-200): righe stageKind 4 1 000 000 + stageId della storia 1-979, dopo la storia completa (make-proud.js);
// la 1001010 del 5.0.1 resta. KHUX_PROUD=0 lo spegne
require('./make-proud').patch(OUT);
// Special tab (Quests > Special): stage rows 970000-979999 (stageKind 2), evStage 7000+, drop rows 970000+ and
// game_data/special.json from server/special_periods.json and the private catalogue (make-special.js)
require('./make-special').patch(OUT);
// tabelle ricostruite da noi (server/tables: mission = missioni giornaliere/settimanali dalla
// khuxwiki, vedi le note in testa a ciascun generatore): copiate cosi' come sono
const TABLES = path.join(__dirname, 'tables');
for (const f of fs.existsSync(TABLES) ? fs.readdirSync(TABLES) : []) {
  if (f.endsWith('.json')) fs.copyFileSync(path.join(TABLES, f), path.join(OUT, f));
}
// Boosters (Events Part 6 Task 3): master emblem rows, game_data/boosters.json and the medal Booster-group codes from the private
// Booster records (KHUX_BOOSTERS, make-emblems.js); after every medal patch (the records name the final medal ids) and before
// make-raid / make-events, which pay Boosters through game_data/boosters.json
require('./make-emblems').patch(OUT);
// Raids: stage rows 980000-989999, evStage 8001+, raidEnemy 2000000+, raidSetting 30000+, raidReward, Raid Boards (sphere 3000000+), game_data/raids.json and
// raid_maps.json from server/raid_config.json, raid_stats.json and the private sources (make-raid.js). KHUX_RAID=0 turns it off.
// After the copy of server/tables: the Raid Boards are appended to the sphere tables copied from there
require('./make-raid').patch(OUT);
// Event quests: stage rows 4000000+, evStage 20000+, game_data/events.json and event_maps.json from server/event_config.json and the
// private event quest records (KHUX_EVENT_SRC; without it nothing is written). KHUX_EVENTS=0 turns it off (make-events.js)
// Union Cross: multi, multiStage, multiTimemission, multiTalk and game_data/multi_events.json from the donated 2021 master (make-multi.js, I-056)
require('./make-multi').patch(OUT);
require('./make-events').patch(OUT);
// the original notices of the events (Details of a card) follow the event index just written (git-ignored, private texts)
require('./make-event-notices').write();
// Raid «AP 0» campaign: evCampaign rows type 7 power 0 over the raid quest stages written just above (make-ev-campaign.js)
require('./make-ev-campaign').patch(OUT);
// Bonus Times of the story day (Events Part 9a, make-campaigns.js): evCampaign rows 96000-97999 and campaign_days.json from the
// private campaign calendar (KHUX_CAMPAIGN_CALENDAR; without it no Bonus Time row)
require('./make-campaigns').patch(OUT);
// Coliseum (Coliseum Part 1, make-colosseum.js): the seasons 2016-04 .. 2016-07 from the 1.1.3 master (KHUX_COLOSSEUM_SRC):
// colosseumStage, colosseum, stage kind 3 (id 81001+), ranking 4009-4012 + rankingReward, Coliseum boards (sphere 2200001+).
// KHUX_COLOSSEUM=0 turns it off
// The enemies of the served Coliseum stages are checked only when the stage enemy lists are on disk (make-colosseum enemyCheck);
// an unchecked run is not a stop (the stage files are written later by build-resources.ps1) but is shown as a banner
{
  const coli = require('./make-colosseum').patch(OUT, { artFile: path.join(__dirname, 'game_data', 'colosseum_board_art.tsv') });
  if (coli && !coli.enemyCheck.checked) {
    console.warn(['', '#'.repeat(78), `# COLISEUM: stage enemies NOT checked (${coli.enemyCheck.reason}).`,
      '# Run build-resources.ps1 (stage files + reports), then make-game-tables again.', '#'.repeat(78), ''].join('\n'));
  }
  // Coliseum Catalog cards (game_data/colosseum_img, git-ignored, make_special_banners.py --section colosseum, also run by
  // build-resources.ps1): a served season without its card shows an empty frame in the Catalog
  if (coli) {
    const imgDir = process.env.KHUX_COLOSSEUM_IMG || path.join(__dirname, 'game_data', 'colosseum_img');
    const noCard = JSON.parse(fs.readFileSync(path.join(OUT, 'colosseumStage.json'), 'utf8')).map((r) => r.colosseumStageId).filter((id) => !fs.existsSync(path.join(imgDir, `${id}.png`)));
    if (noCard.length) {
      console.warn(['', '#'.repeat(78), `# COLISEUM: no Catalog card for season(s) ${noCard.join(', ')}.`,
        '# Run: python -I recon/tools/make_special_banners.py --section colosseum', '#'.repeat(78), ''].join('\n'));
    }
  }
}
// Coliseum PvP (PvP Part 1, make-pvp.js): pvp, pvpScoreReward, rankingPvp, the PvP rankingReward brackets and stage 78610 / 78620
// from the private PvP week record (KHUX_PVP_SRC; without it nothing is written, and the PVP card stays as before). KHUX_PVP=0: off
if (process.env.KHUX_PVP !== '0') {
  const pvp = require('./make-pvp').patch(OUT, { src: process.env.KHUX_PVP_SRC });
  if (!pvp.weeks) console.warn('[pvp] KHUX_PVP_SRC not set: no PvP week written (the PVP card crashes after GET /pvp)');
}
// Game Catalog banner (user 26-11, make-game-catalog.js): evStage 5000, the one catalogue banner of the Events tab (Training Grounds
// of make-special, Details -> /web/catalog, the hub of the Coliseum / Raid / Event / Avatar Board / Special Catalogs); its picture
// game_data/catalog_img/5000.png is written by make_special_banners.py --section game (build-resources.ps1). KHUX_GAME_CATALOG=0: off
require('./make-game-catalog').patch(OUT);
// Limited, returning and level avatar boards (Events Part 7, avatar-boards.js): the 6 skills of the donated master (KHUX_DONOR_MASTER,
// label skillFromDonor) into skill.json, then the rows of the private board records (KHUX_AVATAR_BOARDS; without it no board)
// after the Raid and Event Boards: sphere 5000000+ (event_ids.json avatarBoards) and the level boards 2100119-2100126;
// game_data/avatar_boards.json (index of the server). After make-emblems (Booster cells) and before the reward renumbering below
require('./avatar-boards').patch(OUT);
// Cross Boards (Union Cross Part 2, make-multi-boards.js): the original type-9 rows sphere 2900001..2911102 of the donated 2021
// master (KHUX_MULTI_BOARDS_SRC) for the boards of the private board -> coin table (KHUX_CROSS_BOARDS), and
// game_data/multi_boards.json; without them a warning and no Cross Board. After make-emblems (Booster cells) and the other boards,
// before the reward renumbering below. A reward with no item of ours stops the build (multi_boards_config.json standIn)
require('./make-multi-boards').patch(OUT);
// rewards written above by the generators that read Roboloid-numbered sources (special, raid, story): medal ids mapped (I-225)
console.log('medal-renumber (rewards):', JSON.stringify(medalRenumber.patch(OUT)));
console.log(`medal: ${medals.length} righe (+${roboAdded} da Roboloid, ${tiersFromRobo} tier da Roboloid); player: ${players.length} livelli (HP lv1 = ${hp})` +
  (enemies ? `; enemy: ${enemies.length} righe (${displaysJp} con grafica originale di enemy_gen, ${displaysDarkRoad} con grafica di Dark Road, ${displaysSubstituted} con grafica sostitutiva, ${showsRestored} con effetto di comparsa originale ripristinato, ${showsSubstituted} con effetto di comparsa sostitutivo; enemyAttack +${attacksAdded})` : '') + `; burst: ${bursts.length} righe (+${burstsAdded}, ${buffStats.rows} con buff/debuff, ${buffStats.fromOrig} da thethiny, ${buffStats.conflicts} conflitti)` +
  `; supernova: ${snBursts.length} attacchi, +${meowAdded} Dual Meow Wow, ${snEvolve.applied} Evolve con medaglie richieste (${snEvolve.missing} regole senza medaglie); +${fairyAdded} Blue Fairy, ${fairyEvolve} Evolve 6★->7★ con Blue Fairy (${orgEvolve} dell'Organizzazione XIII verso la 7★ «X A»); ${wikiEvolve.changes.length} Evolve with khuxwiki required medals (I-205); bgm: ${bgmRows} righe` +
  `; guilt: +${guiltExtra} medaglie speciali, ${Object.keys(dotFix).length} burst con pallini corretti, guiltProb ${guiltProb.length} righe` +
  `; stage: +${storyAdded} missioni di storia (${submissionsFixed} obiettivi su nemici assenti), filmati: ${dramasTheater} dal theater, ${dramasOff} disattivati`);
