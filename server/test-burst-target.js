// node server/test-burst-target.js: burst.target from the original rows, then Roboloid (burst-target.js)
'use strict';
const assert = require('assert');
const { targetCode, applyBurstTargets } = require('./burst-target');

assert.deepStrictEqual(['Single', 'All', 'Random', '', undefined].map(targetCode), [1, 2, 3, 0, 0]);
const medals = [[1, 10], [2, 20], [3, 30], [4, 40], [5, 40], [6, 50]].map(([medalId, burstId]) => ({ medalId, burstId, validBurst: 1 }));
const robo = { 1: 'All', 2: 'Random', 3: 'Single', 4: 'Single', 5: 'All' };
const bursts = [10, 20, 30, 40, 50].map((burstId) => ({ burstId, target: 2 }));
const st = applyBurstTargets(medals, bursts, (m) => ({ Target: robo[m.medalId] }), new Map([[10, { target: 1 }]]));
assert.deepStrictEqual(bursts.map((b) => b.target), [1, 3, 1, 2, 2], 'original first, then Roboloid; disagreement and no data: kept');
assert.deepStrictEqual(st, { orig: 1, robo: 2, split: [40] });
console.log('OK');
