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
w('darkEnemy', [{ enemyId: 7, droplistLeadId: 100 }, { enemyId: 99, droplistLeadId: 100 }]);
w('darkEnemyDropList', [{ rewardDropId: 100, tableId: 1, rewardType: 301, itemId: 55, itemNum: 2, weight: 100, isDeleted: 0 }]);
w('darkWorldStage', []); w('darkPlayer', [{ lv: 1, hp: 0, attack: 0, defense: 0, magicAttack: 0, magicDefense: 0 }]);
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
assert.deepStrictEqual(b.respond('GET', '/dark/material/equip', {}, ctx).darkUserMaterialEquips, [{ userMaterialEquipId: 1, darkUserMaterialEquipSlots: [] }], 'one equip set: the battle reads the first with no check');
fs.rmSync(tmp, { recursive: true, force: true });
console.log('test-dark-battle: OK');
