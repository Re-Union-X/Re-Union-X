#!/usr/bin/env node
// Genera server/master_data/moogleshop.json: gli articoli del Moogle Shop (scheda Items e
// scheda Traits), assenti dai master serviti. Righe dalla khuxwiki (pagina «Moogle Shop»,
// tabelle 2020-2021) e dagli screenshot in reference\moogle_shop\ (Rainbow Gem x10 = 100
// jewel, x100 = 1.000; Attack Boost XV Max x1 = 100).
//
// Campi (recon/out/master_types_ww431.json): moogleshopId,
// type, sortId, shuffleSkillId, itemType, itemId, skillType, skillId, skillLv,
// burstUpperNumber, itemNum, flavor, benefitId, payType, price, count, cpTitle, frameType,
// display, startDate, endDate. Ipotesi da verificare sul banco: type = scheda (1 Traits,
// 2 Items), itemType come i premi (3 medaglia, 5 materiale), payType 1 = jewel,
// count = scambi possibili (0 senza limite), frameType 1 = riga blu
// (Panel; altrimenti Panel_Rare dorata, changeRowItem). Verificati: type 2 = Items,
// payType 1 = jewel; display 1 = mostra Txt_Limit «N days left» fino a endDate (0 per gli
// articoli permanenti).
//
//   node server/make-moogleshop.js

const fs = require('fs');
const path = require('path');

const OUT = process.env.KHUX_MASTER_DIR || path.join(__dirname, 'master_data');
const WINDOWS = process.env.KHUX_MOOGLESHOP_WINDOWS || path.join(__dirname, 'game_data', 'moogleshop_windows.json');
const schema = JSON.parse(fs.readFileSync(
  path.join(__dirname, '..', 'recon', 'out', 'master_types_ww431.json'), 'utf8'));

function blank(table) {
  const row = {};
  for (const [f, t] of schema[table]) row[f] = t.startsWith('string') ? '' : 0;
  return row;
}

const TAB_TRAITS = 1;
const TAB_ITEMS = 2;
const END = '2099-12-31';

// I-164: rows from server/moogleshop_source.json (original sources, user decisions 09-12), in source order.
// -> {rows (master moogleshop, moogleshopId 1..N), windows ({moogleshopId: [fromDay, toDay]}, story days, moogleshop-window.js)}
function buildRows(source) {
  const rows = [];
  const windows = {};
  for (const s of source.rows) {
    const id = rows.length + 1;
    const it = s.item || {};
    rows.push(Object.assign(blank('moogleshop'), {
      // sortId = the client's order: the universal Trait Medal first in Items (user 09-12), the others in source order
      moogleshopId: id, sortId: s.item?.itemId === 9000999 ? 1 : id + 1, type: s.tab === 'traits' ? TAB_TRAITS : TAB_ITEMS,
      shuffleSkillId: s.trait || 0, itemType: it.itemType || 0, itemId: it.itemId || 0, itemNum: it.itemNum || 0,
      // skill medal (6★ Scrooge + skill): skillType 3 as the WW rows of that kind
      ...(it.skillId ? { skillType: 3, skillId: it.skillId, skillLv: it.skillLv || 1 } : {}),
      payType: s.payType, price: s.price, count: s.count,
      // timed offer: gold row, «N days left» (the served master sets endDate to next Monday), exchanges reset each real week
      frameType: s.weekly ? 0 : 1, display: s.weekly ? 1 : 0,
      startDate: '2015-01-01 00:00:00', endDate: `${END} 23:59:59`,
    }));
    windows[id] = s.vip ? [...s.window, s.vip] : s.window; // I-164: 'only' / 'not' = VIP benefit rule (moogleshop-window.js)
  }
  return { rows, windows };
}

// Traits (tabella shuffleskill, anch'essa assente): i trait della khuxwiki. Icona
// img/kakusei/Kakusei_Icon%04d.png = category (type x 10 (0010 gauge, 0020 HP, 0030-0050
// resistenze a veleno/paralisi/sonno, 0060/0061 nemici di terra/aria, 0070 raid,
// 0080 attacco extra, 0090 STR, 0100 DEF, dalle immagini). Campi del valore: ability
// (gauge), hp, poison/paralyze/sleep, enemyKind (1 terra, 2 aria) + enemyKindRate,
// raidKindRate, addDamage, attack, defense. I campi in percentuale sono decimillesimi, come nel
// client (5000 = 50%; I-219); ability, hp, attack e defense sono valori interi.
const traits = [];
function trait(type, name, fields) {
  // il client passa il nome per un formato printf: «%» va raddoppiato (senza, «DEF -60»)
  name = name.replace(/%/g, '%%');
  traits.push(Object.assign(blank('shuffleskill'), {
    // category = numero dell'icona (il client carica
    // img/kakusei/Kakusei_Icon%04d.png; un'icona inesistente lo manda in crash)
    // type 1 per tutti: con altri valori il client non mostra la riga (dei 13 compariva
    // solo quello con type 1); l'effetto lo danno category e i campi del valore
    shuffleSkillId: traits.length + 1, category: type * 10, type: 1, name, sortId: traits.length + 1,
  }, fields));
  return traits.length;
}
const T = {
  gauge2: trait(1, 'Max Gauges +2', { ability: 2 }),
  hp300: trait(2, 'Max HP +300', { hp: 300 }),
  ground70: trait(6, 'Ground Enemy DEF -70%', { enemyKind: 1, enemyKindRate: 7000 }),
  aerial70: trait(6, 'Aerial Enemy DEF -70%', { enemyKind: 2, enemyKindRate: 7000, category: 61 }),
  extra50: trait(8, 'Extra Attack: 50% Power', { addDamage: 5000 }),
  str1500: trait(9, 'STR +1500', { attack: 1500 }),
  raid50: trait(7, 'Damage in Raids +50%', { raidKindRate: 5000 }),
  ground60: trait(6, 'Ground Enemy DEF -60%', { enemyKind: 1, enemyKindRate: 6000 }),
  aerial60: trait(6, 'Aerial Enemy DEF -60%', { enemyKind: 2, enemyKindRate: 6000, category: 61 }),
  extra40: trait(8, 'Extra Attack: 40% Power', { addDamage: 4000 }),
  str1000: trait(9, 'STR +1000', { attack: 1000 }),
  raid40: trait(7, 'Damage in Raids +40%', { raidKindRate: 4000 }),
  def2000: trait(10, 'DEF +2000', { defense: 2000 }),
};
function main(out = OUT) {
  const { rows, windows } = buildRows(JSON.parse(fs.readFileSync(path.join(__dirname, 'moogleshop_source.json'), 'utf8')));
  fs.mkdirSync(out, { recursive: true });
  // written in sortId order (the client lists the rows in table order, not by sortId: user 09-12); ids unchanged
  fs.writeFileSync(path.join(out, 'moogleshop.json'), JSON.stringify([...rows].sort((a, b) => a.sortId - b.sortId)));
  fs.writeFileSync(path.join(out, 'shuffleskill.json'), JSON.stringify(traits));
  fs.writeFileSync(WINDOWS, JSON.stringify(windows));
  // righe 901/902 del Burst (il client le legge senza controllo del null)
  require('./make-guilt-burst').patch(out);
  console.log(`moogleshop: ${rows.length} righe (Traits ${rows.filter((r) => r.type === TAB_TRAITS).length}), finestre in ${WINDOWS}`);
}

module.exports = { buildRows, main };
if (require.main === module) main();
