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
assert.strictEqual(darkResponse('GET', '/dark/stage', ctx), null);
console.log('test-dark-save: OK');
