// I-018: the Dark Road responses of «Save User Data» carry every field the WW 4.3.1 client reads (node server/test-dark-save.js)
'use strict';
const assert = require('assert');
const { darkResponse } = require('./dark-save');
const ctx = { ret: () => ({ code: 0 }), serverTime: () => '2026-12-03 10:00:00', userName: 'Sora' };
const u = darkResponse('GET', '/dark/user?m=2', ctx);
assert.deepStrictEqual(Object.keys(u), ['ret', 'darkUser', 'darkUserStatus', 'darkUserAsset', 'darkUserGetBp', 'darkStageResumption']);
assert.strictEqual(u.darkUserGetBp.getBpDate, '2026-12-03 10:00:00', 'the datetime the client read as null');
assert.strictEqual(u.darkUser.userName, 'Sora');
assert.ok(['userId', 'userName', 'nativeTagName', 'isAdult'].every((k) => k in u.darkUser));
assert.deepStrictEqual(darkResponse('GET', '/dark/material', ctx).darkUserMaterials, [], 'an array, not an object');
assert.strictEqual(darkResponse('PUT', '/dark/user', ctx), null, 'PUT keeps the generic answer');

console.log('test-dark-save: OK');
// round 2 (03-12): every Dark Road step of the save has its own shape; the tutorial status is the Dark Road one (GET and PUT)
const t = darkResponse('PUT', '/dark/tutorial/status?m=2', ctx);
assert.deepStrictEqual(Object.keys(t), ['ret', 'phase', 'popupFlag', 'isFinished', 'acquireTutorialJewel']);
assert.ok(darkResponse('GET', '/dark/tutorial/status', ctx));
assert.strictEqual(darkResponse('PUT', '/dark/stage/pve', ctx), null);
const pve = darkResponse('GET', '/dark/stage/pve', ctx);
assert.strictEqual(pve.endDate, '2026-12-03 10:00:00');
assert.ok(Array.isArray(pve.rankRanges));
for (const [m, p, k] of [['GET', '/dark/user/option', 'darkUserOption'], ['GET', '/dark/user/card', 'darkUserCards'], ['GET', '/dark/material/equip', 'darkUserMaterialEquips'],
  ['GET', '/dark/user/deck', 'darkUserDecks'], ['PUT', '/dark/book', 'darkBooks'], ['GET', '/dark/stage', 'worldStageIds']]) assert.ok(k in darkResponse(m, p, ctx), `${m} ${p}`);
assert.strictEqual(darkResponse('GET', '/tutorial/status', ctx), null, 'the KHUX tutorial is not touched');
assert.deepStrictEqual(darkResponse('GET', '/dark/user/deck', ctx).darkUserDecks, [{ userDeckId: 1, deckCards: [] }], 'one deck: decks[0] is read with no check');
// I-327 (bench 11-12): the Dark resource update never reaches the KHUX resource handlers (state rewritten to revision 10)
assert.strictEqual(darkResponse('PUT', '/dark/system/resourcesize?m=2&i=1', ctx).size, 0, 'Dark 277: nothing to download');
assert.ok(darkResponse('GET', '/dark/system/resourceEv?m=2', ctx) && darkResponse('POST', '/dark/system/resource?m=2', ctx), 'Dark 257 / 258 answered here');
assert.strictEqual(darkResponse('PUT', '/system/resourcesize', ctx), null, 'the KHUX 242 is not touched');
console.log('test-dark-save round 3: OK');
