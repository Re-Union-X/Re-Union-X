// I-327: Dark Road state and battles by the 5.0.1 offline rules (dark-battle.js) on small fake masters (node server/test-dark-battle.js)
'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'darkbattle-'));
process.env.KHUX_DARK_MASTER_DIR = tmp;
const w = (n, rows) => fs.writeFileSync(path.join(tmp, n + '.json'), JSON.stringify(rows));
w('darkInitItem', [{ id: 1, category: 201, equipType: 3, equipNo: 1, param: 1, itemId: 1001 }, { id: 2, category: 201, equipType: 3, equipNo: 6, param: 1, itemId: 1002 }]);
w('darkMisc', [{ miscId: 10501, value: 118 }]);
w('darkBossStage', [{ openId: 1, bossStageId: 1, validEnemyId: 1, enemyListCount: 2, enemyListLeadId: 10, enemyListType: 2, validBossId: 1, bossId: 99 },
  { openId: 2, bossStageId: 90001001, scenarioType: 2, validEnemyId: 0, enemyListCount: 0, enemyListLeadId: 10, enemyListType: 2, validBossId: 0, bossId: 0 },
  { openId: 3, bossStageId: 2, validEnemyId: 1, enemyListCount: 1, enemyListLeadId: 10, enemyListType: 2, validBossId: 0, bossId: 0 }]);
w('darkEnemyEncountlist', [{ enemyEncountlistId: 10, listId: 5, enemyId: 7, weight: 100 }, { enemyEncountlistId: 11, listId: 6, enemyId: 8, weight: 100 }]);
w('darkEnemy', [{ enemyId: 7, enemyDisplayId: 70, droplistLeadId: 100 }, { enemyId: 99, enemyDisplayId: 99, droplistLeadId: 100 }]);
w('darkEnemyDropList', [{ rewardDropId: 100, tableId: 1, rewardType: 301, itemId: 55, itemNum: 2, weight: 100, isDeleted: 0 }]);
w('darkWorldStage', []); w('darkPlayer', [{ lv: 1, needBp: 0, hp: 0, attack: 0, defense: 0, magicAttack: 0, magicDefense: 0 },
  { lv: 2, needBp: 5, hp: 10, attack: 3, defense: 0, magicAttack: 0, magicDefense: 0 }]);
w('darkItemshop', [{ itemshopId: 30001, itemType: 201, itemId: 1001, itemNum: 1, benefitId: 0, payType: 11, price: 2, count: 1 },
  { itemshopId: 30002, itemType: 301, itemId: 55, itemNum: 1, benefitId: 0, payType: 11, price: 2, count: 1 },
  { itemshopId: 30009, itemType: 201, itemId: 1009, itemNum: 1, benefitId: 0, payType: 11, price: 2 }]);
w('darkBook', [{ bookId: 1001, category: 1, targetId: 70, validRank: 2, rankNum: [1, 10], rewardType: [231, 231], rewardId: [2, 1], rewardNum: [1, 1] },
  { bookId: 3001, category: 2, targetId: 1001, validRank: 2, rankNum: [1, 3], rewardType: [231, 231], rewardId: [1, 3], rewardNum: [1, 1] }]);
w('darkMaterialRecipe', [{ recipeId: 1, materialId: 2001, needBp: 1, validNeedMaterial: 1, needMaterialId: [55, 0], needMaterialNum: [3, 9] }]);
const b = require('./dark-battle');
const d = {};
const ctx = { dark: d, save() {}, serverTime: () => '2021-05-15 10:00:00' };
assert.deepStrictEqual(b.respond('GET', '/dark/user/deck', {}, ctx).darkUserDecks[0].deckCards.slice(0, 7), [1001, 0, 0, 0, 0, 1002, 0], 'starter deck, slot equipNo');
assert.deepStrictEqual(b.respond('GET', '/dark/user/card', {}, ctx).darkUserCards.map((c) => [c.userCardId, c.cardId]), [[1001, 1001], [1002, 1002]]);
const s = b.respond('POST', '/dark/stage/boss/start', {}, ctx);
assert.deepStrictEqual(s.darkEnemyData.map((e) => e.enemyId), [7, 99], 'list enemies, the last one the boss');
assert.deepStrictEqual(s.darkEnemyData[0].darkRewardItem, { rewardType: 301, rewardId: 55, rewardNum: 2 }, 'drop rolled at spawn');
const c = b.respond('POST', '/dark/stage/boss/clear', { bp: 11, darkEnemyGroupHash: 'DummyGroupHash' }, ctx);
assert.strictEqual(c.killedEnemyBp, 11); assert.strictEqual(c.darkUserAsset.bp, 11);
assert.deepStrictEqual(c.darkUserMaterials.map((m) => [m.materialId, m.number, m.getDatetime]), [[55, 4, '2021-05-15 10:00:00']], 'two kills, two drops of 2, getDatetime');
assert.strictEqual(d.bossOpen, 3, 'next boss after a clear, past the main-mission step');
assert.strictEqual(d.books[7] + d.books[99], 2, 'enemy books');
const five = [1, 2, 3, 4, 5].map((n) => ({ slotNumber: n, userMaterialId: 0 }));
assert.deepStrictEqual(b.respond('GET', '/dark/material/equip', {}, ctx).darkUserMaterialEquips, [{ userMaterialEquipId: 1, darkUserMaterialEquipSlots: five }], 'one equip set with the 5.0.1 five empty slots (MAX = entries)');
// growth (5.0.1 local rules): BP 11 after the clear
const lv = b.respond('PUT', '/dark/user/level', {}, ctx);
assert.strictEqual(lv.darkUserStatus.level, 2); assert.strictEqual(lv.darkUserAsset.bp, 6, 'level 2 costs needBp 5');
assert.strictEqual(lv.darkUserStatus.hp, 100 + 10 + 1, 'base + level 2 row + card book 1001 rank 1 (hp)');
assert.strictEqual(lv.darkUserStatus.attack, 10 + 3 + 1, 'base + level 2 row + enemy book of display id 70 rank 1 (attack)');
assert.strictEqual(b.respond('PUT', '/dark/user/level', {}, ctx).darkUserStatus.level, 2, 'no level 3 row: unchanged');
const buy = b.respond('POST', '/dark/itemshop/buy', { itemshopId: 30009, num: 2 }, ctx);
assert.deepStrictEqual(buy.darkRewardItems, [{ rewardType: 201, rewardId: 1009, rewardNum: 2 }]); assert.strictEqual(buy.darkUserAsset.bp, 2);
assert.strictEqual(d.cards.find((x) => x.cardId === 1009).enhanceCount, 1, 'new card bought twice: enhance 1');
assert.deepStrictEqual(b.respond('POST', '/dark/itemshop/buy', { itemshopId: 30001, num: 2 }, ctx).darkRewardItems, [], 'not enough BP: nothing');
const bk = b.respond('PUT', '/dark/book', {}, ctx);
assert.deepStrictEqual(bk.receiveBookRewards, [{ bookId: 1001, ranks: [1] }, { bookId: 3001, ranks: [1] }], 'ranks as a list (4.3.1 DarkBook)');
assert.deepStrictEqual(b.respond('PUT', '/dark/book', {}, ctx).receiveBookRewards, [], 'ranks paid once');
const cr = b.respond('POST', '/dark/material', { recipeId: 1, num: 1 }, ctx);
assert.deepStrictEqual(d.materials.map((x) => [x.materialId, x.number]), [[55, 1], [2001, 1]], 'craft: 3 of material 55 used, 2001 made');
assert.strictEqual(cr.darkUserAsset.bp, 1); assert.strictEqual(cr.getUserMaterialId, 2);
b.respond('PUT', '/dark/user/deck', { deckCards: [1009, 4242].concat(new Array(28).fill(0)) }, ctx);
assert.deepStrictEqual(d.deck.slice(0, 3), [1009, 0, 0], 'deck update keeps owned cards only');
const eq = b.respond('PUT', '/dark/material/equip', { darkUserMaterialEquips: [{ userMaterialEquipId: 1, darkUserMaterialEquipSlots: [{ slotNumber: 2, userMaterialId: 2 }, { slotNumber: 3, userMaterialId: 99 }] }] }, ctx);
assert.deepStrictEqual(eq.darkUserMaterialEquips[0].darkUserMaterialEquipSlots.map((x) => x.userMaterialId), [0, 2, 0, 0, 0], 'owned accessory equipped, unknown id dropped, always 5 slots');
d.asset.bp = 100;
assert.strictEqual(b.respond('POST', '/dark/itemshop/buy', { itemshopId: 30001, num: 1 }, ctx).darkRewardItems.length, 1, 'limited row: one left');
// a card can always reach the cap (Train, 22-12: ten copies of a new card stopped at +9): one more copy when the card was not a start card
{
  const it = { itemshopId: 1, itemType: 201, itemId: 7, itemNum: 1, count: 10 };
  const left = (enh, bought) => b.shopLeft(it, { cards: enh === null ? [] : [{ cardId: 7, enhanceCount: enh }], shopBought: { 1: bought } }, 10);
  assert.strictEqual(left(null, 0), 11, 'card not owned: the first copy makes it +0');
  assert.strictEqual(left(9, 10), 1, 'ten copies bought, +9: one left');
  assert.strictEqual(left(0, 0), 10, 'start card +0');
  assert.strictEqual(left(10, 11), 0, 'at the cap');
  assert.strictEqual(b.shopLeft({ itemshopId: 2, itemType: 301, count: 3 }, { cards: [], shopBought: { 2: 1 } }, 10), 2, 'other limited rows as before');
  assert.strictEqual(b.shopLeft({ itemshopId: 3, itemType: 301, count: 0 }, { cards: [] }, 10), Infinity, 'no limit');
}
assert.deepStrictEqual(b.respond('POST', '/dark/itemshop/buy', { itemshopId: 30002, num: 2 }, ctx).darkRewardItems, [], 'limited material row: two of one refused');
b.respond('POST', '/dark/itemshop/buy', { itemshopId: 30002, num: 1 }, ctx);
assert.deepStrictEqual(b.respond('POST', '/dark/itemshop/buy', { itemshopId: 30002, num: 1 }, ctx).darkRewardItems, [], 'limited row: sold out');
assert.strictEqual(d.cards.find((x) => x.cardId === 1001).enhanceCount, 1, 'owned card bought: enhance + 1');
b.respond('PUT', '/dark/book', {}, ctx); assert.strictEqual(b.respond('GET', '/dark/notice', {}, ctx).darkUserNotice.bookRewardFlag, 0, 'no new rank: no Album badge');
assert.strictEqual(b.respond('GET', '/dark/notice', {}, ctx).darkUserNotice.isBookUpdate, 1, 'Album always reloads (no cached rank popup)');
d.cards.find((x) => x.cardId === 1001).enhanceCount = 10;
assert.strictEqual(b.respond('GET', '/dark/notice', {}, ctx).darkUserNotice.bookRewardFlag, 1, 'card bought past a book rank: Album badge');
assert.deepStrictEqual(b.respond('PUT', '/dark/book', { notUpdate: true }, ctx).receiveBookRewards, [], 'notUpdate: nothing paid');
b.respond('PUT', '/dark/book', {}, ctx);
assert.strictEqual(b.respond('GET', '/dark/notice', {}, ctx).darkUserNotice.bookRewardFlag, 0, 'rank paid: Album badge cleared');
const bpTap = b.respond('PUT', '/dark/user/bp', {}, ctx);
assert.strictEqual(bpTap.darkUserAsset.bp, d.asset.bp, 'BP counter tap keeps the real BP'); assert.strictEqual(bpTap.getBp, 0);
fs.rmSync(tmp, { recursive: true, force: true });
console.log('test-dark-battle: OK');
