#!/usr/bin/env node
// Campaign Medals missing from the medal table (2 Nov 2026, Raid Boards: user decision «add them, do not skip»).
//
// 302016 Sora & Moogle B, 6★: JP 5th anniversary Medal, reward of the «JP 5th Anniv. Entry Medal Board» Raid Board
// (Sept 2020, 10 cells) and bonus of the SN++ Illustrated KH III Falling Price Deals (B0718-B0724). Roboloid
// (external/roboloid/medal_db.json, id 2016, album 1879): rarity 6, no attribute, ability text «JP 5th anniversary
// Medal! Increases strength and defense by 100.». Id = 300000 + Roboloid id, as the other added rows (Magic Broom
// 300948, medal-guilt.js); medal_gen/medal_map.json already maps 302016 -> Roboloid 2016 and the served medal_gen
// pack already has img/medal/Medal_L_302016.png and Medal_S_302016.png (the Roboloid art).
// Reconstructed row (no original row): a copy of Chip 6★ (90056, type 4 Boost, cost 999) with enhanceAttack and
// enhanceDefense 100 (the ability text: medal-guilt.js applyEnhance adds them up to addMaxAttack/addMaxDefense),
// sortId = album number 1879, advantage = the ability text, flavor empty (no source), sell 800 and the other fields
// of the template (not sourced). attribute 4 and darklight 3 are the template's and match Roboloid's «no attribute»
// (Fantasia Mickey A, also «None» there, has 4 too). Cut-in/art/display ids stay the template's (as Fantasia Mickey B;
// a Boost Medal never fights): the bench should check the Medal detail and the Album entry for Chip's picture.
// The four 2017-2018 «1,000 Jewels for each one you own» Medals (user 02-12; notices 35148, 38663, 39482, 44153), 6★ Evolve
// Medals with no effect: 301246 Sora & Moogle (New Year's Draw B0219), 301445 Illustrated Moogle (2nd Anniversary Draw
// B0272), 301464 Toon Moogle (login bonus of Apr 16, 23 and 30, 2018), 301589 KH II Sora & Moogle (Thank You Draw B0385).
// Id = 300000 + Roboloid id (1246, 1445, 1464, 1589), as 302016; medal_gen/medal_map.json maps them and the served medal_gen
// pack already has their Medal_L/Medal_S (the Roboloid art: the original medal pictures). Name, rarity, «Evolve» class,
// ability text and Album text (flavor) from the khuxwiki pages and Roboloid; the rest is the template's (Chip 6★) with
// type 6 (the Evolve Medals of the master), no enhance effect, autoEnhance 0 and materialExp 400 (the other Evolve rows).
// No special attack (validBurst 0), so 301464 (ends in 4) never reads the cut-in row 301463.
// Idempotent; make-game-tables.js applies it before support-medal-cost.js. On its own (then raise the master revision):
//   node server/make-campaign-medals.js [master folder]
'use strict';
const fs = require('fs');
const path = require('path');

const TEMPLATE_ID = 90056; // Chip 6★, type 4
const SORA_MOOGLE_B = 302016;

// [id, album number, name, ability text, Album text]: khuxwiki InfoMedal (effect6, desc), line breaks as the client wraps them
const MOOGLE_JEWEL_MEDALS = [
  [301246, 834, 'Sora & Moogle', 'A Medal for a campaign that ends\non 1/10. Check Notices for details.',
    'KINGDOM HEARTS (2002)\nThe Keyblade-wielding hero, and\na mysterious yet adorable moogle.'],
  [301445, 995, 'Illustrated Moogle', 'A 2nd anniv. celebration Medal.\nCheck Notices for more information!',
    'KINGDOM HEARTS (2002)\nA strange race that pops up in even\nstranger places to open shop.'],
  [301464, 1005, 'Toon Moogle', 'A Medal for the Make a Mark in KHIII\ncampaign. Check Notices for details.',
    'KINGDOM HEARTS (2002)\nA strange race that pops up in even\nstranger places to open shop.'],
  [301589, 1541, 'KH II Sora & Moogle', 'Gigantic Gifts campaign Medal!\nCheck Notices for details.',
    'KINGDOM HEARTS II (2005)\nThe Keyblade-wielding hero, and a member\nof the cute and mysterious moogle race.'],
];

function campaignRows(medals) {
  const tpl = medals.find((m) => m.medalId === TEMPLATE_ID);
  if (!tpl) throw new Error(`make-campaign-medals: template row ${TEMPLATE_ID} (Chip 6★) missing`);
  const moogles = MOOGLE_JEWEL_MEDALS.map(([id, album, name, advantage, flavor]) => ({
    ...tpl, medalId: id, imageId: id, thumbId: id, sortId: album, listSortId: album, name, flavor, advantage,
    rare: 6, type: 6, autoEnhance: 0, materialExp: 400, validBurst: 0, burstId: 0, enhanceAttack: 0, enhanceDefense: 0, enhanceCost: 0, enhanceGuilt: 0,
    validEvolve: 0, evolveId: 0, validEvolveNeed: 0, evolveNeedId: [0, 0, 0, 0, 0],
  }));
  return [{
    ...tpl, medalId: SORA_MOOGLE_B, imageId: SORA_MOOGLE_B, thumbId: SORA_MOOGLE_B, sortId: 1879, listSortId: 1879,
    name: 'Sora & Moogle B', flavor: '',
    advantage: 'JP 5th anniversary Medal! Increases\nstrength and defense by 100.',
    rare: 6, type: 4, enhanceAttack: 100, enhanceDefense: 100, enhanceCost: 0, enhanceGuilt: 0,
    validEvolve: 0, evolveId: 0, validEvolveNeed: 0, evolveNeedId: [0, 0, 0, 0, 0],
  }, ...moogles];
}

// -> rows added (0 when already there)
function addCampaignMedals(medals) {
  const have = new Set(medals.map((m) => m.medalId));
  const add = campaignRows(medals).filter((r) => !have.has(r.medalId));
  medals.push(...add);
  return add.length;
}

function patch(masterDir) {
  const file = path.join(masterDir, 'medal.json');
  const medals = JSON.parse(fs.readFileSync(file, 'utf8'));
  const n = addCampaignMedals(medals);
  if (n) fs.writeFileSync(file, JSON.stringify(medals));
  console.log(`campaign medals: +${n} (${SORA_MOOGLE_B} Sora & Moogle B, ${MOOGLE_JEWEL_MEDALS.map((m) => m[0]).join(' ')} Moogle Jewel Medals)`);
  return n;
}

if (require.main === module) patch(process.argv[2] || path.join(__dirname, 'master_data'));

module.exports = { campaignRows, addCampaignMedals, patch, SORA_MOOGLE_B, MOOGLE_JEWEL_MEDALS };
